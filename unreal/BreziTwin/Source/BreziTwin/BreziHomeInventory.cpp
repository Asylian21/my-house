#include "BreziHome.h"
#include "BreziAtmosphere.h"
#include "BreziHomeEffects.h"
#include "BreziPawn.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

namespace BreziHomeInventory
{
    TArray<TWeakObjectPtr<UBreziHome>> Homes;

    bool ReadVector(const TSharedPtr<FJsonObject>& Object, const TCHAR* Key, FVector& Result, bool bRequired = false)
    {
        if (!Object->HasField(Key)) return !bRequired;
        const TArray<TSharedPtr<FJsonValue>>* Values = nullptr;
        if (!Object->TryGetArrayField(Key, Values) || Values->Num() != 3) return false;
        for (int32 I = 0; I < 3; ++I)
            if (!(*Values)[I]->TryGetNumber(Result[I]) || !FMath::IsFinite(Result[I])) return false;
        return true;
    }

    FBreziHomePart Bind(UStaticMeshComponent* Mesh)
    {
        FBreziHomePart Part;
        Part.Mesh = Mesh;
        Part.Rest = Mesh->GetComponentTransform();
        Part.LocalBox = Mesh->GetStaticMesh()->GetBoundingBox();
        Part.bBlocks = Mesh->IsQueryCollisionEnabled() && Mesh->GetCollisionResponseToChannel(ECC_Pawn) == ECR_Block;
        return Part;
    }
}

UBreziHome* UBreziHome::FindForWorld(const UWorld* World)
{
    for (const auto& Home : BreziHomeInventory::Homes)
        if (Home.IsValid() && Home->Scene.Get() == World) return Home.Get();
    return nullptr;
}

bool UBreziHome::GetClosedBounds(const UPrimitiveComponent* Component, FBox& OutBounds) const
{
    if (const FBox* Original = ClosedBounds.Find(Component)) { OutBounds = *Original; return true; }
    return false;
}

int32 UBreziHome::Add(const FBreziHomeItem& Item, FVector Position, double Radius)
{
    if (Item.Id.IsEmpty() || Index.Contains(Item.Id) || Position.ContainsNaN())
    {
        Problems.Add(TEXT("Invalid or duplicate item ") + Item.Id);
        return INDEX_NONE;
    }
    const int32 I = Items.Add(Item);
    FBreziHomeState& Entry = State.AddDefaulted_GetRef();
    Entry.Point = Entry.EffectPoint = Position;
    Entry.Radius = Radius;
    Index.Add(Item.Id, I);
    return I;
}

bool UBreziHome::Initialize(UWorld* InWorld)
{
    if (!InWorld || Scene.IsValid()) return false;
    Scene = InWorld;
    BreziHomeInventory::Homes.AddUnique(this);
    Effects = NewObject<UBreziHomeEffects>(this);
    Effects->Initialize(InWorld);
    FBindings Bindings;
    for (TActorIterator<AActor> It(InWorld); It; ++It)
    {
        TInlineComponentArray<UStaticMeshComponent*> Meshes;
        It->GetComponents(Meshes);
        for (UStaticMeshComponent* Mesh : Meshes)
        {
            if (!Mesh->GetStaticMesh()) continue;
            // Skip the high-cardinality shared scene tags. Re-inserting every
            // vegetation actor in the same multi-map bucket is quadratic.
            const auto BindTag = [&](FName Tag)
            {
                const FString Text = Tag.ToString();
                if (Text.StartsWith(TEXT("DOM_")) || Text.StartsWith(TEXT("BreziFitting=")) || Text.StartsWith(TEXT("BreziTechMove="))
                    || Text.StartsWith(TEXT("BreziK1=")) || Text.StartsWith(TEXT("DomGate")) || Text==TEXT("DomGreenhouseDoor"))
                    Bindings.AddUnique(Tag, Mesh);
            };
            for (const auto& Tag : It->Tags) BindTag(Tag);
            for (const auto& Tag : Mesh->ComponentTags) BindTag(Tag);
        }
    }
    AddFittings(Bindings);
    // A tilt-and-turn casement swings through the curtain plane. Transoms
    // and ventilation-only modes stay within the depth of the reveal.
    for (int32 I=0; I<Items.Num(); ++I)
    {
        if (Items[I].Kind!=TEXT("window") || State[I].Tilt==INDEX_NONE) continue;
        int32 Last = 0;
        if (!Items[I].Id.FindLastChar(TEXT('-'),Last)) continue;
        const FString Curtain = TEXT("CURTAIN-")+Items[I].Id.Mid(4,Last-4);
        if (const int32* J = Index.Find(Curtain))
        {
            State[*J].Clearance.Add(I);
            State[I].Clearance.Add(*J);
        }
        else Problems.Add(TEXT("Curtain missing for ")+Items[I].Id);
    }
    AddGates(Bindings);
    AddEquipment(Bindings);
    BindTechnicalLayouts(Bindings);
    BindChimney(Bindings);
    if (UBreziAtmosphere* Atmosphere = Sky())
    {
        for (const FString& Id : Atmosphere->GetLightIds())
        {
            if (Index.Contains(Id)) continue;
            const bool bOutside = Id.StartsWith(TEXT("EXT-"));
            const FString Title = Id == TEXT("EXT-POOL") ? TEXT("Bazén") :
                Id == TEXT("EXT-TERRACE") ? TEXT("Terasa") : Id == TEXT("ROOM-DRESSING") ? TEXT("Šatník") : Id.Mid(5).Replace(TEXT("-"),TEXT("."));
            const int32 I = Add({Id, bOutside ? FString(TEXT("Záhrada")) : Title, TEXT("Svetlo · ") + Title, TEXT("light"), true},
                                Atmosphere->GetLightPosition(Id), 18);
            if (I != INDEX_NONE) State[I].Level = State[I].Initial = -1;
        }
    }
    for (const FString& Issue : Problems) UE_LOG(LogTemp, Warning, TEXT("Dom Home binding: %s"), *Issue);
    UE_LOG(LogTemp, Display, TEXT("Dom Home: %d devices registered, %d binding problems"), Items.Num(), Problems.Num());
    StartQA();
    return !Items.IsEmpty();
}

void UBreziHome::AddFittings(const FBindings& Bindings)
{
    FString Text;
    TArray<TSharedPtr<FJsonValue>> Rows;
    if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/dom-fittings.json")))
        || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Rows) || Rows.IsEmpty())
    {
        Problems.Add(TEXT("Missing or invalid dom-fittings.json"));
        return;
    }
    TSet<FName> Bound;
    for (const auto& Row : Rows)
    {
        const auto O = Row->AsObject();
        FBreziHomeItem Item;
        FVector Point;
        if (!O || !O->TryGetStringField(TEXT("id"), Item.Id) || !O->TryGetStringField(TEXT("label"), Item.Label)
            || !O->TryGetStringField(TEXT("group"), Item.Group) || !O->TryGetStringField(TEXT("kind"), Item.Kind)
            || !BreziHomeInventory::ReadVector(O,TEXT("point"),Point,true))
        {
            Problems.Add(TEXT("Invalid fitting ") + Item.Id);
            continue;
        }
        O->TryGetBoolField(TEXT("remote"), Item.bRemote);
        if (Item.Kind == TEXT("switch") || Item.Kind == TEXT("light"))
        {
            Item.Kind = TEXT("light");
            Item.bRemote = true;
            const int32 I = Add(Item, Point);
            if (I != INDEX_NONE) State[I].Level = State[I].Initial = -1;
            continue;
        }
        const TArray<TSharedPtr<FJsonValue>>* Parts = nullptr;
        if (!O->TryGetArrayField(TEXT("parts"), Parts) || Parts->IsEmpty())
        {
            Problems.Add(TEXT("Empty fitting ") + Item.Id);
            continue;
        }
        TArray<FBreziHomePart> Movable;
        TSet<FName> Keys;
        bool bTilt = false;
        for (const auto& Value : *Parts)
        {
            const auto M = Value->AsObject();
            FString Tag;
            if (!M || !M->TryGetStringField(TEXT("tag"), Tag)) break;
            const FName Key(*Tag);
            TArray<UStaticMeshComponent*> Matches;
            Bindings.MultiFind(Key, Matches);
            if (Matches.Num()!=1 || Bound.Contains(Key) || Keys.Contains(Key)) break;
            Keys.Add(Key);
            auto P = BreziHomeInventory::Bind(Matches[0]);
            if (!BreziHomeInventory::ReadVector(M,TEXT("pivot"),P.Pivot)
                || !BreziHomeInventory::ReadVector(M,TEXT("axis"),P.Axis)
                || !BreziHomeInventory::ReadVector(M,TEXT("move"),P.Move)
                || !BreziHomeInventory::ReadVector(M,TEXT("scale"),P.Scale)
                || !BreziHomeInventory::ReadVector(M,TEXT("tiltAxis"),P.TiltAxis)
                || !BreziHomeInventory::ReadVector(M,TEXT("tiltPivot"),P.TiltPivot)
                || !BreziHomeInventory::ReadVector(M,TEXT("slideAfter"),P.SlideAfter)
                || !BreziHomeInventory::ReadVector(M,TEXT("handlePivot"),P.HandlePivot)
                || !BreziHomeInventory::ReadVector(M,TEXT("handleAxis"),P.HandleAxis)
                || P.Scale.GetMin() <= 0.) break;
            M->TryGetNumberField(TEXT("angle"), P.Angle);
            M->TryGetNumberField(TEXT("tiltAngle"), P.TiltAngle);
            M->TryGetNumberField(TEXT("handleAngle"), P.HandleAngle);
            if ((P.Angle != 0. && !P.Axis.Normalize()) || (P.TiltAngle != 0. && !P.TiltAxis.Normalize())
                || (P.HandleAngle != 0. && !P.HandleAxis.Normalize())) break;
            bTilt |= P.TiltAngle != 0;
            Movable.Add(MoveTemp(P));
        }
        if (Movable.Num() != Parts->Num())
        {
            Problems.Add(TEXT("Missing or ambiguous fitting member ") + Item.Id);
            continue;
        }
        const int32 I = Add(Item, Point, 10);
        if (I == INDEX_NONE) continue;
        Bound.Append(Keys);
        for (auto& P : Movable)
        {
            if (P.bBlocks) ClosedBounds.Add(P.Mesh.Get(), P.Mesh->CalcBounds(P.Rest).GetBox());
            if (P.Mesh->Mobility != EComponentMobility::Movable) P.Mesh->SetMobility(EComponentMobility::Movable);
        }
        State[I].Parts = MoveTemp(Movable);
        if (Item.Id.StartsWith(TEXT("WARD-")))
        {
            int32 End = 0;
            if (Item.Id.FindLastChar(TEXT('-'),End)) State[I].SharedTrack = FName(*Item.Id.Left(End));
        }
        if (Item.Kind == TEXT("blind") || Item.Kind == TEXT("curtain"))
        {
            State[I].Duration = 1.65f;
            Items[I].bRemote = true;
        }
        if (bTilt)
        {
            const int32 Tilt = Add({Item.Id + TEXT("-TILT"), Item.Group, Item.Label + TEXT(" · náklon"), TEXT("tilt"), Item.Kind == TEXT("blind")}, Point);
            if (Tilt != INDEX_NONE) { State[I].Tilt = Tilt; State[Tilt].Parent = I; }
        }
    }
}

void UBreziHome::AddGates(const FBindings& Bindings)
{
    const auto Gate = [&](const TCHAR* Id, const TCHAR* Label, FVector Point, FVector Pivot, double Angle,
                          const TArray<TPair<FName,double>>& Tags, bool bOpen = false)
    {
        TArray<FBreziHomePart> Parts;
        for (const auto& Tag : Tags)
        {
            TArray<UStaticMeshComponent*> Meshes;
            Bindings.MultiFind(Tag.Key, Meshes);
            if (Meshes.IsEmpty()) { Problems.Add(TEXT("Gate missing: ") + Tag.Key.ToString()); return; }
            for (auto* Mesh : Meshes)
            {
                auto P = BreziHomeInventory::Bind(Mesh);
                P.Pivot = Pivot;
                P.Angle = Angle;
                P.Move = FVector(Tag.Value,0.,0.);
                Parts.Add(MoveTemp(P));
            }
        }
        const int32 I = Add({Id,TEXT("Záhrada"),Label,TEXT("gate"),true}, Point, 28);
        if (I==INDEX_NONE) return;
        auto& S = State[I];
        S.Parts = MoveTemp(Parts);
        S.Duration = Tags.Num() > 1 ? 4.2f : 1.1f;
        S.Level = S.Initial = bOpen ? 1.f : 0.f;
        if (bOpen) ApplyMotion(I, S.Duration);
    };
    Gate(TEXT("GARDEN-GATE"),TEXT("Teleskopická brána"),{-1086,769,102},{},0.,
         {{TEXT("DomGateTrack0"),-174.16667},{TEXT("DomGateTrack1"),-311.},{TEXT("DomGateTrack2"),-447.83333}});
    Gate(TEXT("SIDE-GATE"),TEXT("Bočná bránka"),{1573.04298,123.07438,102},{1575.16484,25.65729,80},96.,{{TEXT("DomGatePedestrian"),0.}});
    Gate(TEXT("GREENHOUSE"),TEXT("Dvere skleníka"),{-1362,-855.4,50.8},{-1320.0348,-857.1245,50.8},84.,{{TEXT("DomGreenhouseDoor"),0.}},true);
    Add({TEXT("GARAGE-DOOR"),TEXT("Garáž"),TEXT("Garážová brána"),TEXT("garage"),true},{-661,783.6,122});
}

// Keep a fixed reference transform for every part of the appliance, including
// the guard, hearth and fire. Swapping the flues must never accumulate drift.
void UBreziHome::BindChimney(const FBindings& Bindings)
{
    TArray<UStaticMeshComponent*> Vertical, Stack, Leaf, Stove;
    Bindings.MultiFind(TEXT("BreziK1=Stove"), Stove);
    Bindings.MultiFind(TEXT("BreziK1=Vertical"), Vertical);
    Bindings.MultiFind(TEXT("BreziK1=Stack"), Stack);
    Bindings.MultiFind(TEXT("BreziK1=Leaf"), Leaf);
    if (Vertical.IsEmpty() && Stack.IsEmpty() && Leaf.IsEmpty() && Stove.IsEmpty()) return;
    if (Vertical.Num()!=6 || Stack.Num()!=9 || Leaf.Num()!=2 || Stove.Num()!=23 || !Index.Contains(TEXT("STOVE")))
    {
        Problems.Add(TEXT("Incomplete K1 chimney kit"));
        return;
    }

    TSet<AActor*> Seen;
    const auto Register = [&](UStaticMeshComponent* Mesh, bool bMasonry)
    {
        AActor* Owner = Mesh->GetOwner();
        if (!Owner || Seen.Contains(Owner) || Mesh->IsQueryCollisionEnabled() ||
            Owner->IsHidden()!=bMasonry || !Mesh->IsVisible()) return false;
        Seen.Add(Owner);
        (bMasonry ? MasonryChimney : AmericanChimney).Add(Owner);
        return true;
    };
    for (auto* Mesh : Vertical)
        if (!Register(Mesh,false)) { Problems.Add(TEXT("Invalid vertical K1 pipe")); return; }
    for (auto* Mesh : Stack)
    {
        if (!Register(Mesh,true)) { Problems.Add(TEXT("Invalid masonry K1 stack")); return; }
        if (Mesh->GetOwner()->ActorHasTag(TEXT("K1Part=Chase"))) ChimneyPier = Mesh;
    }
    for (auto* Mesh : Stove)
    {
        if (!Mesh->GetOwner() || Seen.Contains(Mesh->GetOwner()))
        {
            Problems.Add(TEXT("Duplicate stove part"));
            return;
        }
        Seen.Add(Mesh->GetOwner());
        StoveAssembly.Add(BreziHomeInventory::Bind(Mesh));
        if (Mesh->GetOwner()->ActorHasTag(TEXT("DOM_00553")))
        {
            StoveBlocker = Mesh;
            StoveFootprint = Mesh->CalcBounds(Mesh->GetComponentTransform()).GetBox();
        }
    }
    if (!ChimneyPier.IsValid() || !StoveBlocker.IsValid() || !StoveBlocker->IsQueryCollisionEnabled())
    {
        Problems.Add(TEXT("Missing K1 pier or appliance guard"));
        return;
    }
    const auto& Item = State[Index.FindChecked(TEXT("STOVE"))];
    StoveTarget = Item.Point;
    StoveEmitter = Item.EffectPoint;
    TArray<FBreziHomePart> Pieces;
    for (auto* Mesh : Leaf)
    {
        if (!Register(Mesh,true) || Mesh->Mobility!=EComponentMobility::Movable)
        {
            Problems.Add(TEXT("Invalid K1 inspection door"));
            return;
        }
        auto Piece = BreziHomeInventory::Bind(Mesh);
        // Hinge axis is outside the north cladding. Opening sweeps toward
        // the terrace (-Y), away from the adjacent fixed window.
        Piece.Pivot = FVector(642.3,-882.3,67.);
        Piece.Angle = -98.;
        // Aim follows the open leaf. The sweep and its physical collision
        // are active only with the masonry stack.
        Piece.bBlocks = true;
        Pieces.Add(MoveTemp(Piece));
    }
    Cleanout = Add({TEXT("K1-CLEANOUT"),TEXT("Terasa"),TEXT("Čistiace dvierka komína"),
                    TEXT("hinged"),false}, FVector(663.6,-882.7,67.), 19.);
    if (Cleanout == INDEX_NONE) return;
    auto& Door = State[Cleanout];
    Door.Parts = MoveTemp(Pieces);
    Door.Duration = .55f;
    Door.bAvailable = false;
    // Apply the same move, collision and fire updates as a live switch.
    // Do this before the first walking contract check or rendered frame.
    if (!SetChimneyVariant(MainChimneyVariant))
        Problems.Add(TEXT("Could not place the main K1 masonry stack"));
}

void UBreziHome::AddPoses()
{
    if (bHavePoses || !Player.IsValid()) return;
    for (const FBreziPoseTarget& Pose : Player->GetHomePoseTargets())
    {
        FVector Point = Pose.SurfaceCm;
        const bool bReading = Pose.Id == TEXT("seat-reading");
        if (bReading) Point.Z += 25.; // include both the cushion and the high back
        if (Pose.Id.Contains(TEXT("DINING"))) Point.Z += 50.;
        const int32 I = Add({Pose.Id, Pose.Room, Pose.Label, Pose.Kind, false}, Point,
                            Pose.Kind == TEXT("swim") ? 62 : Pose.Kind == TEXT("lie") ? 52 : bReading ? 47 : 26);
        if (I == INDEX_NONE) continue;
        State[I].Contact = Pose.SurfaceCm;
        State[I].Yaw = Pose.FacingYaw;
        State[I].bPose = true;
    }
    bHavePoses = true;
}

void UBreziHome::Shutdown()
{
    if (HasChimneyVariants()) SetChimneyVariant(0);
    AmericanChimney.Reset();
    MasonryChimney.Reset();
    Cleanout = INDEX_NONE;
    Technical.Reset();
    BreziHomeInventory::Homes.RemoveAll([this](const auto& Entry) { return !Entry.IsValid() || Entry.Get()==this; });
    if (Effects) Effects->Shutdown();
    if (Display.IsValid() && OffScreen) Display->SetMaterial(0, OffScreen);
    for (auto& S : State)
        for (auto& Part : S.Parts)
            if (Part.Mesh.IsValid() && !Part.Mesh->IsBeingDestroyed())
                Part.Mesh->SetWorldTransform(Part.Rest, false, nullptr, ETeleportType::TeleportPhysics);
    QA.Reset(); Items.Reset(); State.Reset(); Active.Reset(); Index.Reset(); ClosedBounds.Reset(); Problems.Reset();
    Effects = nullptr; TVScreen = nullptr; OffScreen = nullptr;
    Scene.Reset(); Player.Reset(); Display.Reset(); Selected = INDEX_NONE; bHavePoses = false;
}

void UBreziHome::AddEquipment(const FBindings& Bindings)
{
    // Markers are centimetres in the C/B/B map. Point is the control, Emit is
    // the actual spout, lamp or screen. Both are audited against the saved asset
    // (a tap or valve can be quite far from the water it controls).
    struct FEquipment
    {
        const TCHAR *Id, *Room, *Label, *Kind, *Source;
        FVector Point, Emit;
        double Radius;
        bool bRemote = false;
    };
    static const FEquipment Equipment[] = {
        {TEXT("KITCHEN-TAP"), TEXT("Obývačka a kuchyňa"), TEXT("Kuchynská batéria"), TEXT("faucet"), TEXT("DOM_00765"), {919,-256,107}, {919.1,-245,118.5}, 14},
        {TEXT("HOB"), TEXT("Obývačka a kuchyňa"), TEXT("Indukčná doska"), TEXT("hob"), TEXT("DOM_00720"), {980,-59,91}, {979.6,-53.2,90.5}, 24},
        {TEXT("HOOD"), TEXT("Obývačka a kuchyňa"), TEXT("Odsávač"), TEXT("hood"), TEXT("DOM_00708"), {1016,-68,156}, {1016,-68.3,155.7}, 20},
        {TEXT("OVEN"), TEXT("Obývačka a kuchyňa"), TEXT("Rúra"), TEXT("oven"), TEXT("DOM_00661"), {849,-83,116}, {849,-82.8,116.3}, 8},
        {TEXT("DISHWASHER"), TEXT("Obývačka a kuchyňa"), TEXT("Umývací program"), TEXT("dishwasher"), TEXT("DOM_00752"), {1070,-208,84}, {1049,-207.8,84}, 7},
        {TEXT("TV"), TEXT("Obývačka a kuchyňa"), TEXT("Televízor"), TEXT("tv"), TEXT("DOM_01433"), {1069,-772,118}, {1069,-772,118}, 60},
        {TEXT("STOVE"), TEXT("Obývačka a kuchyňa"), TEXT("Austroflamm Kylie Xtra 2.0"), TEXT("stove"), TEXT("DOM_00556"), {685.5,-761.8,74}, {674,-773.3,65}, 30},
        {TEXT("WC-TAP"), TEXT("WC"), TEXT("Batéria"), TEXT("faucet"), TEXT("DOM_00902"), {947,71,102}, {931.8,71,101}, 12},
        {TEXT("WC-FLUSH"), TEXT("WC"), TEXT("WC"), TEXT("flush"), TEXT("DOM_00891"), {833.3,176,90}, {833.3,157,46}, 14},
        {TEXT("BATH-TAP"), TEXT("Kúpeľňa a práčovňa"), TEXT("Umývadlo"), TEXT("faucet"), TEXT("DOM_00933"), {822.5,221,115}, {822.45,220.8,111.5}, 14},
        {TEXT("SHOWER"), TEXT("Kúpeľňa a práčovňa"), TEXT("Sprcha"), TEXT("shower"), TEXT("DOM_00923"), {1182,301.3,106.75}, {1182,331.6,202.3}, 23},
        {TEXT("WASHER"), TEXT("Kúpeľňa a práčovňa"), TEXT("Prací program"), TEXT("washer"), TEXT("DOM_00939"), {935,272,85}, {934.7,272.3,85.5}, 12},
        {TEXT("DRYER"), TEXT("Kúpeľňa a práčovňa"), TEXT("Sušenie"), TEXT("dryer"), TEXT("DOM_00945"), {935,272,174}, {934.7,272.3,174.5}, 12},
        {TEXT("VANITY-TAP"), TEXT("Kúpeľňa"), TEXT("Umývadlo"), TEXT("faucet"), TEXT("DOM_01001"), {-212,565,108}, {-205,564.6,107}, 16},
        {TEXT("VANITY-FLUSH"), TEXT("Kúpeľňa"), TEXT("WC"), TEXT("flush"), TEXT("DOM_00987"), {-46,580,89}, {-64,580,46}, 16},
        {TEXT("TUB-TAP"), TEXT("Kúpeľňa"), TEXT("Vaňová batéria"), TEXT("faucet"), TEXT("DOM_00984"), {-194,719,81}, {-193.8,710,80.2}, 12},
        {TEXT("TUB"), TEXT("Kúpeľňa"), TEXT("Vaňa"), TEXT("tub"), TEXT("DOM_00981"), {-199,692,59}, {-123.75,692.1,12.2}, 15},
        {TEXT("GARAGE-TAP"), TEXT("Garáž"), TEXT("Pracovné umývadlo"), TEXT("faucet"), TEXT("DOM_01037"), {-249,680,128}, {-259.2,679.6,127.6}, 18},
        {TEXT("BOILER"), TEXT("Technická miestnosť"), TEXT("Regulátor kúrenia"), TEXT("boiler"), TEXT("DOM_00793"), {1145.1,233.4,137}, {1144.9,232.9,137}, 15},
        {TEXT("POOL-FILTER"), TEXT("Záhrada"), TEXT("Filtrácia bazéna"), TEXT("pump"), TEXT("DOM_01940"), {-413,-665,-67}, {-219.5,-697.5,-186}, 24, true},
        {TEXT("POOL-JETS"), TEXT("Záhrada"), TEXT("Bazénové trysky"), TEXT("pool"), TEXT("DOM_01947"), {-447,-659,-111}, {-345.3,-343,-73.2}, 22, true}
    };
    for (const FEquipment& Device : Equipment)
    {
        const FName Key(Device.Source);
        TArray<UStaticMeshComponent*> Matches;
        Bindings.MultiFind(Key, Matches);
        auto** Match = Matches.FindByPredicate([&](UStaticMeshComponent* M)
        {
            return M->Bounds.GetBox().ExpandBy(8.).IsInsideOrOn(Device.Point);
        });
        if (!Match)
        {
            Problems.Add(FString::Printf(TEXT("Source missing or displaced: %s (%s)"), Device.Id, Device.Source));
            continue;
        }
        const int32 I = Add({Device.Id,Device.Room,Device.Label,Device.Kind,Device.bRemote}, Device.Point, Device.Radius);
        if (I == INDEX_NONE) continue;
        State[I].SourceTag = Key;
        State[I].EffectPoint = Device.Emit;
        if (Items[I].Id == TEXT("TV"))
        {
            Display = *Match;
            OffScreen = Display->GetMaterial(0);
            auto* Material = LoadObject<UMaterialInterface>(nullptr,
                TEXT("/Game/Brezi/VisualUpgrade/Dom2/Fittings/M_DomTV.M_DomTV"));
            if (Material) TVScreen = UMaterialInstanceDynamic::Create(Material,this);
            else Problems.Add(TEXT("Missing TV programme material"));
        }
        if (Items[I].Kind == TEXT("stove"))
        {
            State[I].Initial = State[I].Level = 1.f;
            Effects->Apply(Items[I].Id, Items[I].Kind, Device.Emit, 1.f, true);
        }
    }
}
