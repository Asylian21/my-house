#include "BreziHome.h"
#include "BreziAtmosphere.h"
#include "BreziDoors.h"
#include "BreziHomeEffects.h"
#include "BreziPawn.h"
#include "BreziWalkingContract.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "HAL/PlatformMisc.h"
#include "HAL/FileManager.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "UnrealClient.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

namespace BreziDeviceQA
{
    struct FCommand { const TCHAR* Id; float Value; };
    struct FShot
    {
        const TCHAR* Name;
        FVector Eye, Aim;
        float Fov;
        double Hour;
        TArray<FCommand> Commands;
        float Settle = 1.65f;
    };

    // Paired views keep the lens and clock fixed. The same real components
    // used in play are advanced by regular ticks before viewport readback.
    const TArray<FShot>& Views()
    {
        static const TArray<FShot> Shots{
            {TEXT("oven-closed"), {886,-194,141},{851,-77,112}, 67, 14., {{TEXT("KITCHEN-OVEN"),0}}},
            {TEXT("oven-open"), {886,-194,141},{851,-77,112}, 67, 14., {{TEXT("KITCHEN-OVEN"),1}}},
            {TEXT("storage"), {888,-202,146},{905,-81,116}, 88, 14.,
                {{TEXT("KITCHEN-FRIDGE"),1},{TEXT("KITCHEN-COOK-1-2"),1},{TEXT("KITCHEN-HOOD-1"),1}}},
            {TEXT("dishwasher-closed"), {1009,-93,99},{1048,-197,48}, 83, 14.,
                {{TEXT("KITCHEN-DISHWASHER"),0},{TEXT("KITCHEN-OVEN"),0},{TEXT("KITCHEN-COOK-1-2"),0}}},
            {TEXT("dishwasher-open"), {1009,-93,99},{1048,-197,48}, 83, 14.,
                {{TEXT("KITCHEN-DISHWASHER"),1},{TEXT("KITCHEN-ISLAND-747-3"),1}}},
            {TEXT("faucet"), {934,-165,148},{919,-242,99}, 55, 14.,
                {{TEXT("KITCHEN-TAP"),1},{TEXT("KITCHEN-DISHWASHER"),0},{TEXT("KITCHEN-ISLAND-747-3"),0}}},
            {TEXT("shower"), {998,347,148},{1182,331.6,116}, 89, 14.,
                {{TEXT("SHOWER"),1},{TEXT("KITCHEN-TAP"),0},{TEXT("ROOM-1-05"),1}}},
            {TEXT("bath"), {-130,590,150},{-150,691,68}, 82, 14.,
                {{TEXT("SHOWER"),0},{TEXT("TUB-TAP"),1},{TEXT("ROOM-1-11"),1}}},
            {TEXT("shutter-up"), {1020,-155,155},{1224,-150,153}, 66, 14.,
                {{TEXT("BLIND-EAST-04"),0},{TEXT("TUB-TAP"),0}}},
            {TEXT("shutter-down"), {1020,-155,155},{1224,-150,153}, 66, 14.,
                {{TEXT("BLIND-EAST-04"),1},{TEXT("BLIND-EAST-04-TILT"),.75f}},2.3f},
            {TEXT("curtain"), {1020,-155,155},{1224,-150,153}, 66, 14.,
                {{TEXT("CURTAIN-EAST-04"),1}},2.3f},
            {TEXT("gate-closed"), {-1110,1192,157},{-1110,768,86}, 80, 16., {{TEXT("GARDEN-GATE"),0}}},
            {TEXT("gate-open"), {-1110,1192,157},{-1110,768,86}, 80, 16., {{TEXT("GARDEN-GATE"),1}},4.9f},
            {TEXT("side-gate"), {1840.07443,72.8865,156},{1566.07743,82.9673,92}, 72, 16., {{TEXT("SIDE-GATE"),1}}},
            {TEXT("greenhouse"), {-1282,-600,153},{-1362,-860,68}, 73, 16., {{TEXT("GREENHOUSE"),1}}},
            {TEXT("living-dawn"), {849,-340,165},{919,-734,105}, 79, 6.25, {{TEXT("TV"),1},{TEXT("STOVE"),1}},2.4f},
            {TEXT("living-dusk"), {849,-340,165},{919,-734,105}, 79, 19.5, {{TEXT("TV"),1},{TEXT("STOVE"),1}},2.4f},
            {TEXT("living-night"), {849,-340,165},{919,-734,105}, 79, 23., {{TEXT("TV"),1},{TEXT("STOVE"),1}},2.4f},
            {TEXT("tv"), {1038,-550,142},{1069,-772,119}, 65, 23., {{TEXT("TV"),.5f}}},
            {TEXT("fire"), {785,-688,97},{685,-762,74}, 51, 23., {{TEXT("STOVE"),1}},2.4f},
            {TEXT("terrace-night"), {-912,-928,185},{156,-79,124}, 79, 23.,
                {{TEXT("EXT-TERRACE"),1},{TEXT("EXT-POOL"),1},{TEXT("POOL-JETS"),1}},2.4f}
        };
        return Shots;
    }

    TArray<TSharedPtr<FJsonValue>> Coordinates(const FVector& V)
    {
        return {MakeShared<FJsonValueNumber>(V.X),MakeShared<FJsonValueNumber>(V.Y),MakeShared<FJsonValueNumber>(V.Z)};
    }
}

// This probe uses real game ticks, components and scene IO. Batch operations
// exercise devices directly. The pose cases additionally require actual sight,
// physical reach and an unobstructed return point. No desktop key injection.
struct FBreziHomeQA
{
    enum class EPhase { Start, SlideOpen, SlideClosed, Curtains, Opening, Tilting, Closing, Power, Reload, Prepare, Aim, Pose, Photograph, Exit, Finish, Device, Settle, Develop };
    EPhase Phase = EPhase::Start;
    FString Path, Shot;
    bool bAllPoses = false;
    bool bDevicePhotos = false;
    bool bTechnicalQA = false;
    bool bReadingQA = false;
    TSharedRef<FJsonObject> Reading = MakeShared<FJsonObject>();
    TArray<TSharedPtr<FJsonValue>> TechnicalChecks;
    int32 ShotIndex = 0;
    TWeakObjectPtr<ACameraActor> Camera;
    TWeakObjectPtr<AActor> PriorView;
    TArray<TSharedPtr<FJsonValue>> DeviceShots;
    TSharedRef<FJsonObject> Photos = MakeShared<FJsonObject>();
    TSharedRef<FJsonObject> Weather = MakeShared<FJsonObject>();
    TSharedRef<FJsonObject> Curtains = MakeShared<FJsonObject>();
    float Age = 0, Settled = 0, Total = 0;
    int32 Frames = 0, PoseIndex = 0, StableFrames = 0, TrackSlot = 1;
    FVector Before = FVector::ZeroVector;
    TArray<FString> Poses{TEXT("seat-entry"),TEXT("lie-110-b"),TEXT("pool-swim"),TEXT("shaft-ladder")};
    TArray<TSharedPtr<FJsonValue>> Failures, Evidence, Results;
    TSet<FString> Changed;
    TSharedRef<FJsonObject> Tracks = MakeShared<FJsonObject>();
    void Enter(EPhase Next)
    {
        Phase = Next; Age = 0; Settled = 0; StableFrames = 0;
        UE_LOG(LogTemp, Display, TEXT("HomeQA phase %d / %d"), int32(Phase), PoseIndex);
    }
    void Check(bool bPass, const FString& Message)
    {
        if (!bPass)
        {
            Failures.Add(MakeShared<FJsonValueString>(Message));
            UE_LOG(LogTemp, Warning, TEXT("HomeQA: %s"), *Message);
        }
    }
};

void UBreziHome::StartQA()
{
    const TCHAR* Args = FCommandLine::Get();
    if (!FParse::Param(Args, TEXT("BreziHomeQA"))) return;
    FString UserDir;
    const auto Saved = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir());
    if (!FParse::Value(Args,TEXT("UserDir="),UserDir) || FPaths::IsRelative(UserDir) ||
        !UserDir.Contains(TEXT("HomeQA")) || !FPaths::IsUnderDirectory(Saved,UserDir))
    {
        UE_LOG(LogTemp, Error, TEXT("HomeQA needs isolated absolute -UserDir=.../HomeQA/ (Saved=%s)"), *Saved);
        FPlatformMisc::RequestExit(false);
        return;
    }
    QA = MakeShared<FBreziHomeQA>();
    QA->Path = Saved / TEXT("HomeQA.json");
    QA->bAllPoses = FParse::Param(Args,TEXT("BreziAllPoses"));
    QA->bDevicePhotos = FParse::Param(Args,TEXT("BreziDevicePhotos"));
    QA->bTechnicalQA = FParse::Param(Args,TEXT("BreziTechnicalQA"));
    QA->bReadingQA = FParse::Param(Args,TEXT("BreziReadingQA"));
    UE_LOG(LogTemp, Display, TEXT("HomeQA output: %s"), *QA->Path);
}

void UBreziHome::TickQA(float Delta)
{
    using Phase = FBreziHomeQA::EPhase;
    auto& Q = *QA;
    ++Q.Frames; Q.Age += Delta; Q.Total += Delta;
    const FString SceneName = TEXT("Dom · overenie 1");
    if (Q.Age > 14 || Q.Total > (Q.bAllPoses ? 360.f : 110.f) + (Q.bDevicePhotos ? 150.f : 0.f))
    {
        Q.Check(false,FString::Printf(TEXT("Timeout at phase %d"),int32(Q.Phase)));
        Q.Enter(Phase::Finish);
    }
    if (!Player.IsValid() && Q.Phase != Phase::Finish) return;
    // Keep the fire close-up at the same lens distance in both assemblies.
    const auto DeviceEye = [&](const BreziDeviceQA::FShot& View)
    {
        return HasChimneyVariants() && FCString::Strcmp(View.Name,TEXT("fire")) == 0
            ? View.Eye + (GetStovePoint() - StoveTarget) : View.Eye;
    };
    const auto CheckWeather = [&](const TCHAR* Step, int32 Mode, float Strength)
    {
        const auto Current = MakeShared<FJsonObject>();
        Current->SetNumberField(TEXT("mode"),Sky()->GetWeatherMode());
        Current->SetNumberField(TEXT("strength"),Sky()->GetWeatherStrength());
        Q.Weather->SetObjectField(Step,Current);
        Q.Check(Sky()->GetWeatherMode()==Mode && FMath::IsNearlyEqual(Sky()->GetWeatherStrength(),Strength),
            FString(TEXT("Weather: "))+Step);
    };
    const auto RestoreCamera = [&]
    {
        if (!Q.Camera.IsValid()) return;
        if (auto* PC = Scene->GetFirstPlayerController())
        {
            PC->SetViewTarget(Q.PriorView.IsValid() ? Q.PriorView.Get() : Player.Get());
            if (PC->PlayerCameraManager) PC->PlayerCameraManager->SetGameCameraCutThisFrame();
        }
        Q.Camera->Destroy();
        Q.Camera.Reset();
    };
    const auto Capture = [&](const TCHAR* Stage)
    {
        auto O = GetDiagnostics();
        O->SetStringField(TEXT("stage"),Stage);
        O->SetNumberField(TEXT("frame"),Q.Frames);
        if (Doors()) O->SetObjectField(TEXT("doors"),Doors()->GetDiagnostics());
        Q.Evidence.Add(MakeShared<FJsonValueObject>(O));
    };
    const auto NextPose = [&]
    {
        ++Q.PoseIndex;
        Q.Enter(Q.PoseIndex < Q.Poses.Num() ? Phase::Prepare : Phase::Finish);
    };
    const auto CheckMotion = [&](int32 I, float Expected)
    {
        const auto& S = State[I];
        bool bPass = !S.bBlocked && FMath::IsNearlyEqual(S.Actual,Expected);
        bool bMoved = false;
        for (const auto& Part : S.Parts)
        {
            if (!Part.Mesh.IsValid() || !Part.Mesh->IsRegistered()) { bPass=false; continue; }
            if (I == Cleanout)
            {
                bPass &= Part.bBlocks && Part.Mesh->IsQueryCollisionEnabled() == S.bAvailable;
                if (S.bAvailable) bPass &= Part.Mesh->GetCollisionResponseToChannel(ECC_Pawn)==ECR_Block;
            }
            else bPass &= Part.Mesh->IsQueryCollisionEnabled() || !Part.bBlocks;
            bMoved |= !Part.Mesh->GetComponentTransform().Equals(Part.Rest,.001);
        }
        if (S.Parent == INDEX_NONE && !S.Parts.IsEmpty()) bPass &= bMoved == (Expected>0);
        Q.Check(bPass,TEXT("Motion: ") + Items[I].Id);
        if (bPass) Q.Changed.Add(Items[I].Id);
    };
    const auto MoveSlidingDoors = [&](float Target)
    {
        const auto Suffix = FString::Printf(TEXT("-%d"),Q.TrackSlot);
        for (int32 I=0; I<Items.Num(); ++I)
            if (!State[I].SharedTrack.IsNone() && Items[I].Id.EndsWith(Suffix))
                Q.Check(ApplyState(I,Target),TEXT("Wardrobe command: ")+Items[I].Id);
    };
    const auto CheckTechnicalLayouts = [&](bool bPowered)
    {
        if (!Q.bTechnicalQA) return;
        const int32* StoreId = Index.Find(TEXT("TECH-STORE"));
        const int32* BoilerId = Index.Find(TEXT("BOILER"));
        if (!HasTechnicalLayouts() || GetTechnicalLayoutCount()!=2 || !StoreId || !BoilerId)
        {
            Q.Check(false,TEXT("Missing technical room layouts or controls"));
            return;
        }
        FBreziWalkingContract Contract;
        FString Error;
        if (!Contract.Load(Error)) { Q.Check(false,Error); return; }
        const auto& Store = State[*StoreId];
        const auto& Boiler = State[*BoilerId];
        const FVector NewEmitter(1144.9,232.9,137), OldEmitter(1082.2,174.5,137);
        const TCHAR* Stage = bPowered ? TEXT("devices") : TEXT("moved");
        // The movement test begins with an open shutter in the original room.
        // Returning to the main room must hide and reset it, including its blocker.
        for (int32 Step = 0; Step < 3; ++Step)
        {
            const bool bOld = bPowered ? Step==1 : Step!=1;
            const int32 Layout = bOld ? 1 : 0;
            const float Travel = !bPowered && Step==0 ? 1.f : 0.f;
            const FString Label = FString::Printf(TEXT("Technical %s step %d: "),Stage,Step);
            const int32 PriorFailures = Q.Failures.Num();
            if (Step > 0) Q.Check(SetTechnicalLayout(Layout),Label+TEXT("switch failed"));
            Q.Check(GetTechnicalLayout()==Layout,Label+TEXT("wrong selection"));
            const FVector StorePoint(1203,243,87);
            const FVector BoilerPoint = Layout ? FVector(1082,174,137) : FVector(1145.1,233.4,137);
            const FVector Emit = Layout ? OldEmitter : NewEmitter;
            Q.Check(Store.Point.Equals(StorePoint,.01) && Store.EffectPoint.Equals(StorePoint,.01)
                && Boiler.Point.Equals(BoilerPoint,.01) && Boiler.EffectPoint.Equals(Emit,.01),Label+TEXT("anchors"));
            Q.Check(!Store.bBlocked && Store.Level==Travel && Store.Actual==Travel
                && Boiler.Level==(bPowered ? 1.f : 0.f),Label+TEXT("device state"));
            Q.Check(Store.bAvailable==bOld && !Items[*StoreId].bRemote,Label+TEXT("shutter availability"));
            if (!bOld)
                Q.Check(!ApplyState(*StoreId,1.f) && !Activate(TEXT("TECH-STORE")) &&
                    GetStatus(TEXT("TECH-STORE")).IsEmpty(),Label+TEXT("hidden shutter control"));
            int32 MatchingSlats = 0, MatchingCabinet = 0, MatchingBoxes = 0;
            int32 SharedBlockers = 0;
            double SharedMinY = 0, SharedMaxY = 0;
            for (const auto& Part : Store.Parts)
            {
                if (Part.Mesh.IsValid() && Part.Mesh->IsRegistered() && (!bOld || Part.Mesh->IsVisible())
                    && Part.Mesh->GetOwner()->IsHidden()!=bOld
                    && Part.Pivot.Equals(FVector(1204,StorePoint.Y,175),.01)
                    && Part.Mesh->GetComponentTransform().Equals(Part.Rest,.001)==(Travel==0.f)) ++MatchingSlats;
            }
            Q.Check(Store.Parts.Num()==18 && MatchingSlats==18,Label+TEXT("shutter slats"));
            // Read the spawned effects rather than trusting only the controller's emitter point.
            TArray<TSharedPtr<FJsonValue>> Leds;
            int32 StaleLeds = 0;
            int32 LedMask = 0;
            for (TActorIterator<AActor> It(Scene.Get()); It; ++It)
            {
                if (It->ActorHasTag(TEXT("BreziTechMove=Cabinet")) && It->IsHidden()!=bOld) ++MatchingCabinet;
                if (It->ActorHasTag(TEXT("BreziTechMove=CabinetBox")))
                {
                    const auto* Box = It->FindComponentByClass<UStaticMeshComponent>();
                    if (Box && It->IsHidden() && Box->IsQueryCollisionEnabled()==bOld &&
                        Box->GetCollisionResponseToChannel(ECC_Pawn)==ECR_Block) ++MatchingBoxes;
                }
                // One source collision mesh serves the original shelf or the exterior flue.
                if (It->ActorHasTag(TEXT("BreziSourceObjectId=COLL_3bd96fa0a2e3cd88f0fa")))
                {
                    const auto* Box = It->FindComponentByClass<UStaticMeshComponent>();
                    if (Box && Box->IsQueryCollisionEnabled() && Box->GetCollisionResponseToChannel(ECC_Pawn)==ECR_Block)
                    {
                        const FBox Bounds = Box->CalcBounds(Box->GetComponentTransform()).GetBox();
                        SharedMinY = Bounds.Min.Y;
                        SharedMaxY = Bounds.Max.Y;
                        ++SharedBlockers;
                    }
                }
                if (!It->ActorHasTag(TEXT("BreziHomeEffects"))) continue;
                TArray<UStaticMeshComponent*> Meshes;
                It->GetComponents(Meshes);
                for (const auto* Mesh : Meshes)
                {
                    if (!Mesh->IsRegistered() || !Mesh->IsVisible()) continue;
                    const FVector P = Mesh->GetComponentLocation();
                    if (P.Equals(Layout ? NewEmitter : OldEmitter,3.)) ++StaleLeds;
                    if (!P.Equals(Emit,3.)) continue;
                    Leds.Add(MakeShared<FJsonValueArray>(BreziDeviceQA::Coordinates(P)));
                    const FVector Axis = Layout ? FVector::RightVector : -FVector::RightVector;
                    for (int32 I = 0; I < 4; ++I)
                        if (P.Equals(Emit + Axis*(1.8*I-2.7) + FVector::UpVector*(.22*I),.01))
                            LedMask |= 1 << I;
                }
            }
            Q.Check(MatchingCabinet==42 && MatchingBoxes==1,Label+TEXT("cabinet visibility and collision"));
            Q.Check(SharedBlockers==1 && FMath::Abs(SharedMinY-(bOld ? 10.8 : 214.9))<.02
                && FMath::Abs(SharedMaxY-(bOld ? 35.8 : 250.9))<.02,Label+TEXT("shelf or flue collision"));
            Q.Check(Leds.Num()==(bPowered ? 4 : 0) && LedMask==(bPowered ? 15 : 0) && !StaleLeds,
                Label+TEXT("boiler LEDs"));
            TArray<FString> Errors;
            const bool bValid = Contract.ValidateWorld(Scene.Get(),Errors);
            Q.Check(bValid,Label+FString::Join(Errors,TEXT(", ")));
            auto Row = MakeShared<FJsonObject>();
            Row->SetStringField(TEXT("stage"),Stage);
            Row->SetNumberField(TEXT("layout"),GetTechnicalLayout());
            Row->SetArrayField(TEXT("cabinetCm"),BreziDeviceQA::Coordinates(Store.Point));
            Row->SetNumberField(TEXT("shutter"),Store.Actual);
            Row->SetNumberField(TEXT("matchingSlats"),MatchingSlats);
            Row->SetBoolField(TEXT("cabinetAvailable"),Store.bAvailable);
            Row->SetNumberField(TEXT("matchingCabinet"),MatchingCabinet);
            Row->SetNumberField(TEXT("matchingBoxes"),MatchingBoxes);
            Row->SetNumberField(TEXT("shelfOrFlueMinYcm"),SharedMinY);
            Row->SetNumberField(TEXT("shelfOrFlueMaxYcm"),SharedMaxY);
            Row->SetArrayField(TEXT("boilerCm"),BreziDeviceQA::Coordinates(Boiler.Point));
            Row->SetNumberField(TEXT("power"),Boiler.Level);
            Row->SetArrayField(TEXT("emitterCm"),BreziDeviceQA::Coordinates(Boiler.EffectPoint));
            Row->SetArrayField(TEXT("ledsCm"),Leds);
            Row->SetNumberField(TEXT("staleLeds"),StaleLeds);
            Row->SetBoolField(TEXT("walkingWorldValid"),bValid);
            Row->SetBoolField(TEXT("passed"),Q.Failures.Num()==PriorFailures);
            Q.TechnicalChecks.Add(MakeShared<FJsonValueObject>(Row));
        }
    };
    switch (Q.Phase)
    {
    case Phase::Start:
        if (Q.Age < 1.f || !bHavePoses || !Doors() || !Sky()) break;
        Q.Check(Problems.IsEmpty(), TEXT("Binding errors in inventory"));
        if (Q.bReadingQA)
        {
            Q.Check(!Q.bAllPoses && !Q.bTechnicalQA && !Q.bDevicePhotos, TEXT("Reading QA must run separately"));
            Q.Poses = {TEXT("seat-reading"), TEXT("seat-office")};
            Q.Enter(Phase::Prepare);
            break;
        }
        if (Q.bAllPoses)
        {
            Q.Poses.Reset();
            for (int32 I=0; I<Items.Num(); ++I) if (State[I].bPose) Q.Poses.Add(Items[I].Id);
            Q.Check(Q.Poses.Num()==27,TEXT("Incomplete pose inventory"));
            if (Q.Poses.IsEmpty()) { Q.Enter(Phase::Finish); break; }
        }
        Q.Check(Doors()->ListDoorIds().Num()==19, TEXT("Missing original door members"));
        Q.Check(Items.Num() > 80 && Index.Contains(TEXT("GREENHOUSE")) && Index.Contains(TEXT("KITCHEN-OVEN"))
                && Index.Contains(TEXT("GARDEN-GATE")) && Index.Contains(TEXT("SIDE-GATE")),TEXT("Incomplete home inventory"));
        {
            FString Error;
            if (!Player->PlaceForHomeQA(TEXT("pool-swim"),Error)) Q.Check(false,Error);
        }
        if (HasChimneyVariants())
        {
            Q.Check(GetChimneyVariant()==1 && IsChimneyVisible(1) && !IsChimneyVisible(0) &&
                State[Cleanout].bAvailable && State[Cleanout].Actual==0.f, TEXT("K1 masonry startup"));
            FBreziWalkingContract Contract;
            FString Error;
            Q.Check(Contract.Load(Error), Error);
            for (int32 Cycle = 0; Cycle < 3; ++Cycle)
            {
                for (int32 Choice : {0,1})
                {
                    Q.Check(SetChimneyVariant(Choice) && IsChimneyVisible(Choice) && !IsChimneyVisible(1-Choice),
                        TEXT("K1 roof and chimney switch"));
                    Q.Check(State[Cleanout].bAvailable==bool(Choice) && State[Cleanout].Actual==0.f &&
                        (Choice || !Activate(TEXT("K1-CLEANOUT"))), TEXT("K1 terrace access follows the active stack"));
                    const FVector Shift(0., Choice ? 32.2 : 0., 0.);
                    Q.Check(ChimneyPier.IsValid() && ChimneyPier->IsQueryCollisionEnabled()==bool(Choice),
                        TEXT("K1 chase visibility and collision"));
                    for (const auto& Part : StoveAssembly)
                        Q.Check(Part.Mesh.IsValid() && Part.Mesh->GetComponentLocation().Equals(Part.Rest.GetLocation()+Shift,.01),
                            TEXT("Stove assembly drift"));
                    const auto& Fire = State[Index.FindChecked(TEXT("STOVE"))];
                    Q.Check(Fire.Point.Equals(StoveTarget+Shift,.01) && GetStovePoint().Equals(Fire.Point,.01)
                        && Fire.EffectPoint.Equals(StoveEmitter+Shift,.01),
                        TEXT("K1 control or light displacement"));
                    TArray<FString> Errors;
                    const bool Valid = Contract.ValidateWorld(Scene.Get(),Errors);
                    Q.Check(Valid,TEXT("K1 walk contract: ")+FString::Join(Errors,TEXT(", ")));
                }
            }
        }
        Capture(TEXT("initial"));
        MoveSlidingDoors(1);
        Q.Enter(Phase::SlideOpen);
        break;
    case Phase::SlideOpen:
        if (Q.Age < .7f) break;
        for (int32 I=0; I<Items.Num(); ++I)
            if (!State[I].SharedTrack.IsNone() && State[I].Level > 0)
            {
                CheckMotion(I,1.f);
                Q.Tracks->SetNumberField(Items[I].Id,State[I].Actual);
            }
        MoveSlidingDoors(0);
        Q.Enter(Phase::SlideClosed);
        break;
    case Phase::SlideClosed:
        if (Q.Age < .7f) break;
        if (++Q.TrackSlot <= 4)
        {
            MoveSlidingDoors(1);
            Q.Enter(Phase::SlideOpen);
            break;
        }
        Q.Check(SetGroupState(TEXT(""),TEXT("shade"),1.f),TEXT("Draw curtains"));
        Q.Enter(Phase::Curtains);
        break;
    case Phase::Curtains:
        if (Q.Age<1.8f) break;
        for (int32 I=0; I<Items.Num(); ++I)
        {
            if (Items[I].Kind!=TEXT("curtain")) continue;
            CheckMotion(I,1.f);
            Q.Curtains->SetNumberField(Items[I].Id,State[I].Actual);
        }
        if (HasChimneyVariants()) Q.Check(SetChimneyVariant(1),TEXT("Show terrace cleanout for motion test"));
        if (HasTechnicalLayouts()) Q.Check(SetTechnicalLayout(1),TEXT("Show original cabinet for motion test"));
        for (int32 I=0; I<Items.Num(); ++I)
            if (!State[I].Parts.IsEmpty() && State[I].SharedTrack.IsNone() && Items[I].Kind!=TEXT("curtain"))
                Q.Check(ApplyState(I,1-State[I].Initial),TEXT("Begin movement: ")+Items[I].Id);
        for (const auto& Id : Doors()->ListDoorIds()) Q.Check(Doors()->SetOpen(Id,true),TEXT("Open: ")+Id);
        Q.Enter(Phase::Opening);
        break;
    case Phase::Opening:
        for (int32 I=0; I<Items.Num(); ++I)
            if (Items[I].Kind==TEXT("window") && State[I].Actual>0)
                for (int32 J : State[I].Clearance)
                    Q.Check(State[J].Actual==0.f,TEXT("Fabric and sash overlap: ")+Items[I].Id);
        if (Q.Age < 5.f) break;
        Capture(TEXT("moved"));
        for (int32 I=0; I<Items.Num(); ++I)
        {
            if (!State[I].Parts.IsEmpty() && State[I].SharedTrack.IsNone())
                CheckMotion(I,Items[I].Kind==TEXT("curtain") && !State[I].Clearance.IsEmpty() ? 0.f : 1-State[I].Initial);
            if (State[I].Parent != INDEX_NONE) ApplyState(I,1);
        }
        if (HasChimneyVariants())
        {
            for (const auto& Part : State[Cleanout].Parts)
                Q.Check(Part.Mesh.IsValid() && Part.Mesh->Bounds.Origin.Y < -886., TEXT("Cleanout must open toward terrace"));
            Q.Check(SetChimneyVariant(0) && !State[Cleanout].bAvailable && State[Cleanout].Actual==0.f &&
                !Activate(TEXT("K1-CLEANOUT")), TEXT("Disable hidden cleanout"));
        }
        CheckTechnicalLayouts(false);
        if (HasTechnicalLayouts()) Q.Check(SetTechnicalLayout(0),TEXT("Restore main layout after motion test"));
        for (const auto& Id : Doors()->ListDoorIds())
        {
            Q.Check(Doors()->IsFullyOpen(Id),TEXT("Not opened: ")+Id);
            Doors()->SetOpen(Id,false);
        }
        Q.Enter(Phase::Tilting);
        break;
    case Phase::Tilting:
        if (Q.Age < 2.f) break;
        for (int32 I=0; I<Items.Num(); ++I)
            if (State[I].Parent != INDEX_NONE)
            {
                CheckMotion(I,1.f);
                const auto& Parent = State[State[I].Parent];
                if (Items[State[I].Parent].Kind==TEXT("window"))
                    Q.Check(Parent.Actual==0.f,TEXT("Tilt and swing overlap: ")+Items[I].Id);
            }
        Capture(TEXT("tilted"));
        Q.Check(Reset(),TEXT("Reset failed"));
        if (HasChimneyVariants()) Q.Check(GetChimneyVariant()==1 && IsChimneyVisible(1) && !IsChimneyVisible(0)
            && State[Cleanout].bAvailable, TEXT("K1 reset returns to masonry"));
        Q.Enter(Phase::Closing);
        break;
    case Phase::Closing:
        if (Q.Age < 5.f) break;
        for (const auto& Id : Doors()->ListDoorIds()) Q.Check(Doors()->IsFullyClosed(Id),TEXT("Not closed: ")+Id);
        for (int32 I=0; I<Items.Num(); ++I)
        {
            const auto& Item = Items[I];
            const auto& S = State[I];
            if (!S.Parts.IsEmpty()) CheckMotion(I,S.Initial);
            if (S.bPose || S.Parent!=INDEX_NONE || !S.Parts.IsEmpty() || Item.Kind==TEXT("garage") || Item.Kind==TEXT("tub")) continue;
            const float Expected = Item.Kind==TEXT("light") ? .375f : S.Initial==0.f ? 1.f : 0.f;
            const bool bApplied = ApplyState(I,Expected) && GetLevel(Item.Id)==Expected;
            Q.Check(bApplied,TEXT("Device: ")+Item.Id);
            if (bApplied) Q.Changed.Add(Item.Id);
            if (Item.Kind==TEXT("light")) Q.Check(Sky()->GetLight(Item.Id)==Expected,TEXT("Dimmer: ")+Item.Id);
        }
        Sky()->SetHour(19.75,false);
        Sky()->SetWeather(2,.375f);
        Q.Check(Doors()->SetOpen(TEXT("GARAGE-DOOR"),true),TEXT("Garage open command"));
        Q.Check(!Doors()->SetOpen(TEXT("BATH-105-WASHER-DOOR"),true),TEXT("Laundry interlock missing"));
        Q.Enter(Phase::Power);
        break;
    case Phase::Power:
        if (Q.Age < 1.8f) break;
        Capture(TEXT("devices"));
        CheckTechnicalLayouts(true);
        Q.Check(GetLevel(TEXT("TUB"))>0,TEXT("Tub did not fill"));
        CheckWeather(TEXT("saved"),2,.375f);
        Q.Check(Save(SceneName) && SavedNames().Contains(SceneName),TEXT("Named scene save"));
        Q.Check(Reset(),TEXT("Device reset"));
        Q.Enter(Phase::Reload);
        break;
    case Phase::Reload:
        if (Q.Age<.8f) break;
        Q.Check(GetLevel(TEXT("TV"))==0 && !Doors()->GetOpenTarget(TEXT("GARAGE-DOOR")),TEXT("Default state"));
        CheckWeather(TEXT("reset"),0,.65f);
        Q.Check(Load(SceneName) && GetLevel(TEXT("TV"))==1.f && Sky()->GetRequestedHour()==19.75
            && Doors()->GetOpenTarget(TEXT("GARAGE-DOOR")) && GetLevel(TEXT("ROOM-1-03"))==.375f,TEXT("Scene round trip"));
        Q.Check(TVScreen && TVScreen->K2_GetScalarParameterValue(TEXT("Channel"))==1.f
            && GetStatus(TEXT("TV")).ToString()==TEXT("Príroda"),TEXT("Default TV programme after reloading"));
        CheckWeather(TEXT("loaded"),2,.375f);
        Capture(TEXT("reloaded"));
        Q.Check(Reset(),TEXT("Post-load reset"));
        CheckWeather(TEXT("final"),0,.65f);
        if (Q.bDevicePhotos)
        {
            Q.Enter(Phase::Device);
            break;
        }
        Doors()->SetOpen(TEXT("POOL-SHAFT-HATCH"),true);
        Q.Enter(Phase::Prepare);
        break;
    case Phase::Device:
        {
            const auto& Views = BreziDeviceQA::Views();
            if (!Views.IsValidIndex(Q.ShotIndex))
            {
                RestoreCamera();
                Q.Check(Reset(),TEXT("Post-photo reset"));
                Doors()->SetOpen(TEXT("POOL-SHAFT-HATCH"),true);
                Q.Enter(Phase::Prepare);
                break;
            }
            auto* PC = Scene->GetFirstPlayerController();
            if (!PC) break;
            if (!Q.Camera.IsValid())
            {
                Q.PriorView = PC->GetViewTarget();
                Q.Camera = Scene->SpawnActor<ACameraActor>();
                if (!Q.Camera.IsValid())
                {
                    Q.Check(false,TEXT("Failed to spawn QA camera"));
                    Q.Enter(Phase::Finish);
                    break;
                }
                auto* Lens = Q.Camera->GetCameraComponent();
                Lens->bConstrainAspectRatio = false;
                Lens->bOverrideAspectRatioAxisConstraint = true;
                Lens->AspectRatioAxisConstraint = AspectRatio_MaintainYFOV;
                Lens->AspectRatio = 16.f/9.f;
                if (const auto* Original = Player->GetPresentationCamera())
                    Lens->PostProcessSettings = Original->PostProcessSettings;
                auto& Exposure = Lens->PostProcessSettings;
                Exposure.bOverride_AutoExposureSpeedUp = true;
                Exposure.bOverride_AutoExposureSpeedDown = true;
                Exposure.AutoExposureSpeedUp = Exposure.AutoExposureSpeedDown = 14.f;
            }
            const auto& V = Views[Q.ShotIndex];
            Sky()->SetHour(V.Hour,false);
            for (const auto& Cmd : V.Commands)
            {
                const int32* I = Index.Find(Cmd.Id);
                Q.Check(I && ApplyState(*I,Cmd.Value),FString(TEXT("Photo command: "))+Cmd.Id);
            }
            Q.Camera->SetActorLocationAndRotation(DeviceEye(V),(V.Aim-V.Eye).Rotation());
            Q.Camera->GetCameraComponent()->SetFieldOfView(V.Fov);
            PC->SetViewTarget(Q.Camera.Get());
            if (PC->PlayerCameraManager) PC->PlayerCameraManager->SetGameCameraCutThisFrame();
            Q.Shot = FPaths::GetPath(Q.Path) / (FString(TEXT("device-")) + V.Name + TEXT(".png"));
            UE_LOG(LogTemp, Display, TEXT("HomeQA device photo %s"),V.Name);
            Q.Enter(Phase::Settle);
        }
        break;
    case Phase::Settle:
        {
            const auto& V = BreziDeviceQA::Views()[Q.ShotIndex];
            if (++Q.StableFrames < 8 || Q.Age < V.Settle || FScreenshotRequest::IsScreenshotRequested()) break;
            auto* PC = Scene->GetFirstPlayerController();
            if (!PC || !Q.Camera.IsValid()) break;
            FVector Eye; FRotator Rotation;
            PC->GetPlayerViewPoint(Eye,Rotation);
            Q.Check(PC->GetViewTarget()==Q.Camera.Get() && Eye.Equals(DeviceEye(V),.25)
                    && FVector::DotProduct(Rotation.Vector(),(V.Aim-V.Eye).GetSafeNormal())>.999,
                    FString(TEXT("Incorrect viewport: "))+V.Name);
            auto Row = MakeShared<FJsonObject>();
            Row->SetStringField(TEXT("id"),V.Name);
            Row->SetStringField(TEXT("file"),FPaths::GetCleanFilename(Q.Shot));
            Row->SetNumberField(TEXT("frame"),Q.Frames);
            Row->SetNumberField(TEXT("settledFrames"),Q.StableFrames);
            Row->SetArrayField(TEXT("eyeCm"),BreziDeviceQA::Coordinates(Eye));
            Row->SetArrayField(TEXT("forward"),BreziDeviceQA::Coordinates(Rotation.Vector()));
            Row->SetNumberField(TEXT("fov"),Q.Camera->GetCameraComponent()->FieldOfView);
            Row->SetObjectField(TEXT("atmosphere"),Sky()->Readback());
            if (Effects) Row->SetObjectField(TEXT("effects"),Effects->Readback());
            auto Levels = MakeShared<FJsonObject>();
            for (const auto& Cmd : V.Commands)
            {
                const int32* I = Index.Find(Cmd.Id);
                if (!I) continue;
                const auto& S = State[*I];
                const float Observed = S.Parts.IsEmpty() && S.Parent==INDEX_NONE ? S.Level : S.Actual;
                Q.Check(!S.bBlocked && Observed==Cmd.Value,FString(TEXT("Device unsettled: "))+Cmd.Id);
                if (Items[*I].Kind==TEXT("tv"))
                {
                    Q.Check(Display.IsValid() && TVScreen && Display->GetMaterial(0)==TVScreen.Get(),TEXT("TV material inactive"));
                    const float Channel = TVScreen ? TVScreen->K2_GetScalarParameterValue(TEXT("Channel")) : 0.f;
                    const FString Label = GetStatus(Cmd.Id).ToString();
                    Q.Check(Cmd.Value==1.f ? Channel==1.f && Label==TEXT("Príroda") :
                        Channel==2.f && Label==TEXT("Umenie"),TEXT("Wrong TV programme"));
                    Row->SetNumberField(TEXT("tvChannel"),Channel);
                    Row->SetStringField(TEXT("tvLabel"),Label);
                }
                Levels->SetNumberField(Cmd.Id,Observed);
            }
            Row->SetObjectField(TEXT("observed"),Levels);
            Q.DeviceShots.Add(MakeShared<FJsonValueObject>(Row));
            if (IFileManager::Get().FileExists(*Q.Shot))
            {
                Q.Check(false,TEXT("Existing photo: ")+Q.Shot);
                Q.Enter(Phase::Finish);
                break;
            }
            FScreenshotRequest::RequestScreenshot(Q.Shot,false,false,false,FIntRect(),true);
            Q.Enter(Phase::Develop);
        }
        break;
    case Phase::Develop:
        if (FScreenshotRequest::IsScreenshotRequested() || IFileManager::Get().FileSize(*Q.Shot)<=128) break;
        ++Q.ShotIndex;
        Q.Enter(Phase::Device);
        break;
    case Phase::Prepare:
        if (Q.Age<.55f) break;
        {
            FString Error;
            const auto& PoseId = Q.Poses[Q.PoseIndex];
            if (!Index.Contains(PoseId) || !Player->PlaceForHomeQA(PoseId,Error))
            {
                Q.Check(false,TEXT("Placement: ")+PoseId+TEXT(" ")+Error);
                NextPose();
            }
            else Q.Enter(Phase::Aim);
        }
        break;
    case Phase::Aim:
        if (Q.Age<.3f) break;
        {
            const auto& PoseId = Q.Poses[Q.PoseIndex];
            const auto& S = State[Index.FindChecked(PoseId)];
            FVector Eye; FRotator Rotation;
            Player->GetInteractionView(Eye,Rotation);
            Q.Before = Player->GetActorLocation();
            if (!AimAt(Eye,(S.Point-Eye).GetSafeNormal()) || GetTargetId()!=PoseId || !Interact())
            {
                Q.Check(false,TEXT("Targeting: ")+PoseId+TEXT(" instead selected ")+GetTargetId());
                NextPose();
            }
            else Q.Enter(Phase::Pose);
        }
        break;
    case Phase::Pose:
        if (!Player->IsHomePoseSettled()) break;
        Q.Settled += Delta;
        if (++Q.StableFrames < 3 || Q.Settled < 1.2f) break;
        {
            FString Error;
            const bool bValid = Player->ValidateHomePose(Error);
            Q.Check(bValid,Error);
            if (bValid) Q.Changed.Add(Q.Poses[Q.PoseIndex]);
            Q.Results.Add(MakeShared<FJsonValueObject>(Player->GetWalkingDiagnostics()));
            if (Q.bReadingQA && Q.Poses[Q.PoseIndex] == TEXT("seat-reading"))
            {
                const auto* Rig = Player->GetMesh();
                Q.Reading->SetNumberField(TEXT("heightCm"),Player->GetAvatarHeightCm());
                Q.Reading->SetArrayField(TEXT("beforeCm"),BreziDeviceQA::Coordinates(Q.Before));
                for (const TCHAR* Bone : {TEXT("Hips"), TEXT("LeftLeg"), TEXT("RightLeg"),
                    TEXT("LeftFoot"), TEXT("RightFoot"), TEXT("LeftToeBase"), TEXT("RightToeBase")})
                {
                    const FName Socket(*(FString(TEXT("mixamorig_")) + Bone));
                    Q.Reading->SetArrayField(Bone,BreziDeviceQA::Coordinates(Rig->GetSocketLocation(Socket)));
                }
            }
            if (Player->GetHomePose()==TEXT("ladder"))
                Q.Check(!Doors()->SetOpen(TEXT("POOL-SHAFT-HATCH"),false),TEXT("Hatch interlock missing"));
            if (Q.bAllPoses || Q.bReadingQA)
            {
                Q.Shot = FPaths::GetPath(Q.Path) / (TEXT("pose-") + FPaths::MakeValidFileName(Q.Poses[Q.PoseIndex]) + TEXT(".png"));
                if (!FScreenshotRequest::IsScreenshotRequested() && !IFileManager::Get().FileExists(*Q.Shot))
                {
                    FScreenshotRequest::RequestScreenshot(Q.Shot,false,false,false,FIntRect(),true);
                    Q.Enter(Phase::Photograph);
                    break;
                }
                Q.Check(false,TEXT("Busy capture or existing PNG: ")+Q.Shot);
            }
            Q.Check(Player->EndHomePose(),TEXT("Exit: ")+Q.Poses[Q.PoseIndex]);
            Q.Enter(Phase::Exit);
        }
        break;
    case Phase::Photograph:
        if (FScreenshotRequest::IsScreenshotRequested() && Q.Age < 5.f) break;
        if (IFileManager::Get().FileSize(*Q.Shot)>128)
            Q.Photos->SetStringField(Q.Poses[Q.PoseIndex],FPaths::GetCleanFilename(Q.Shot));
        else Q.Check(false,TEXT("PNG missing: ")+Q.Shot);
        if (Q.bReadingQA)
        {
            FVector Eye; FRotator Rotation;
            Player->GetInteractionView(Eye,Rotation);
            Q.Check(InteractAt(Eye,Rotation.Vector(),false),TEXT("Exit through interaction: ")+Q.Poses[Q.PoseIndex]);
        }
        else Q.Check(Player->EndHomePose(),TEXT("Exit: ")+Q.Poses[Q.PoseIndex]);
        Q.Enter(Phase::Exit);
        break;
    case Phase::Exit:
        if (Player->HasHomePose()) break;
        Q.Check(FVector::Dist2D(Q.Before,Player->GetActorLocation())<=1.,TEXT("Capsule return: ")+Q.Poses[Q.PoseIndex]);
        if (Q.bReadingQA && Q.Poses[Q.PoseIndex] == TEXT("seat-reading"))
            Q.Reading->SetArrayField(TEXT("afterCm"),BreziDeviceQA::Coordinates(Player->GetActorLocation()));
        NextPose();
        break;
    case Phase::Finish:
        {
            RestoreCamera();
            auto Report = MakeShared<FJsonObject>();
            if (Q.bTechnicalQA)
            {
                Q.Check(Q.TechnicalChecks.Num()==6,TEXT("Incomplete technical room checks"));
                Report->SetArrayField(TEXT("technicalChecks"),Q.TechnicalChecks);
            }
            Report->SetBoolField(TEXT("passed"),Q.Failures.IsEmpty());
            Report->SetStringField(TEXT("scope"),TEXT("Native device commands, animation readback, scene IO and aimed pose interactions. No OS input assertions."));
            Report->SetBoolField(TEXT("allPoses"),Q.bAllPoses);
            Report->SetBoolField(TEXT("devicePhotos"),Q.bDevicePhotos);
            Report->SetArrayField(TEXT("deviceShots"),Q.DeviceShots);
            Report->SetObjectField(TEXT("poseScreenshots"),Q.Photos);
            if (Q.bReadingQA) Report->SetObjectField(TEXT("reading"),Q.Reading);
            Report->SetObjectField(TEXT("weatherRoundTrip"),Q.Weather);
            Report->SetObjectField(TEXT("curtainTravel"),Q.Curtains);
            Report->SetNumberField(TEXT("gameTicks"),Q.Frames);
            Report->SetArrayField(TEXT("failures"),Q.Failures);
            Report->SetArrayField(TEXT("stages"),Q.Evidence);
            Report->SetArrayField(TEXT("poses"),Q.Results);
            Report->SetObjectField(TEXT("wardrobeTravel"),Q.Tracks);
            TArray<TSharedPtr<FJsonValue>> Changed;
            for (const auto& Id : Q.Changed) Changed.Add(MakeShared<FJsonValueString>(Id));
            Report->SetArrayField(TEXT("exercised"),Changed);
            FString Text;
            const bool bSaved = FJsonSerializer::Serialize(Report,TJsonWriterFactory<>::Create(&Text))
                && FFileHelper::SaveStringToFile(Text,*Q.Path,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
            UE_LOG(LogTemp,Display,TEXT("HomeQA ended: %d failures, %d controls, report saved %d"),Q.Failures.Num(),Changed.Num(),bSaved);
            QA.Reset();
            FPlatformMisc::RequestExit(false);
        }
        break;
    }
}
