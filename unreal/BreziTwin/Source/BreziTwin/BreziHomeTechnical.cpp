#include "BreziHome.h"
#include "BreziDoubleGlassActor.h"
#include "BreziHomeEffects.h"
#include "BreziPawn.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"

// R25: the 40 cm shaft stays in place. The finished face at plan Y 18598
// puts the stove axis at 18298 mm, 322 mm forward of the straight assembly.
namespace { const FVector MasonryOffset(0.,32.2,0.); }

FVector UBreziHome::GetStovePoint() const
{
    return ChimneyVariant == 1 ? StoveTarget + MasonryOffset : StoveTarget;
}

bool UBreziHome::IsChimneyVisible(int32 Variant) const
{
    if (!HasChimneyVariants() || (Variant != 0 && Variant != 1)) return false;
    const auto& Parts = Variant == 0 ? AmericanChimney : MasonryChimney;
    return !Parts.ContainsByPredicate([](const auto& Part) { return !Part.IsValid() || Part->IsHidden(); });
}

bool UBreziHome::SetChimneyVariant(int32 Variant)
{
    if (!HasChimneyVariants() || (Variant != 0 && Variant != 1)) return false;
    if (ChimneyVariant == Variant) return true;
    const auto Missing = [](const auto& Part) { return !Part.IsValid(); };
    if (AmericanChimney.ContainsByPredicate(Missing) || MasonryChimney.ContainsByPredicate(Missing))
        return false;
    const bool bMasonry = Variant == 1;
    if (!ChimneyPier.IsValid() || !StoveBlocker.IsValid() ||
        State[Cleanout].Parts.ContainsByPredicate([](const auto& Part){return !Part.Mesh.IsValid();}) ||
        StoveAssembly.ContainsByPredicate([](const auto& Part){return !Part.Mesh.IsValid();})) return false;
    const FVector Offset = bMasonry ? MasonryOffset : FVector::ZeroVector;
    const FBox Next = StoveFootprint.ShiftBy(Offset);
    const FString Blocked = TEXT("Ustúpte od kachlí, aby sa dal vymeniť komín.");
    if (Player.IsValid() && Player->IsWalkingMode())
    {
        const auto* Capsule = Player->GetCapsuleComponent();
        const double R = Capsule->GetScaledCapsuleRadius() + 1.;
        const FVector Padding(0.,0.,FMath::Max(0.,Capsule->GetScaledCapsuleHalfHeight()-R));
        const auto Overlaps = [&](const FBox& Box) {
            return Box.ExpandBy(Padding).ComputeSquaredDistanceToPoint(Capsule->GetComponentLocation()) < R*R;
        };
        if (Overlaps(Next) || (bMasonry && Overlaps(ChimneyPier->Bounds.GetBox())))
        {
            Note(Blocked);
            return false;
        }
    }
    const auto MoveStove = [&](const FVector& Delta)
    {
        for (const auto& Part : StoveAssembly)
        {
            auto* Mesh = Part.Mesh.Get();
            if (Mesh->Mobility!=EComponentMobility::Movable) Mesh->SetMobility(EComponentMobility::Movable);
            Mesh->SetWorldLocation(Part.Rest.GetLocation()+Delta,false,nullptr,ETeleportType::TeleportPhysics);
        }
    };
    MoveStove(Offset);
    const FBox Placed = StoveBlocker->CalcBounds(StoveBlocker->GetComponentTransform()).GetBox();
    if (!Placed.Min.Equals(Next.Min,.02) || !Placed.Max.Equals(Next.Max,.02) ||
        !StoveBlocker->IsQueryCollisionEnabled() || StoveBlocker->GetCollisionResponseToChannel(ECC_Pawn)!=ECR_Block)
    {
        MoveStove(bMasonry ? FVector::ZeroVector : MasonryOffset);
        return false;
    }
    if (Feedback.ToString()==Blocked) { Feedback = FText::GetEmpty(); FeedbackSeconds = 0.f; }
    Selected = INDEX_NONE;
    auto& Stove = State[Index.FindChecked(TEXT("STOVE"))];
    Stove.Point = StoveTarget + Offset;
    Stove.EffectPoint = StoveEmitter + Offset;
    if (Effects && Stove.Level>0.f)
        Effects->Apply(TEXT("STOVE"),TEXT("stove"),Stove.EffectPoint,Stove.Level,true);
    auto& Door = State[Cleanout];
    if (!bMasonry)
    {
        Active.Remove(Cleanout);
        Door.Level = Door.Actual = Door.Initial;
        ApplyMotion(Cleanout,0.f);
        Door.bBlocked = false;
    }
    Door.bAvailable = bMasonry;
    const auto SetPhysical = [bMasonry](UStaticMeshComponent* Mesh)
    {
        if (bMasonry) Mesh->SetCollisionProfileName(TEXT("BlockAll"));
        Mesh->SetCollisionEnabled(bMasonry ? ECollisionEnabled::QueryOnly : ECollisionEnabled::NoCollision);
    };
    SetPhysical(ChimneyPier.Get());
    for (const auto& Part : Door.Parts) SetPhysical(Part.Mesh.Get());
    for (const auto& Part : AmericanChimney) Part->SetActorHiddenInGame(bMasonry);
    for (const auto& Part : MasonryChimney) Part->SetActorHiddenInGame(!bMasonry);
    ChimneyVariant = Variant;
    ABreziDoubleGlassActor::InvalidateScene(Scene.Get());
    return true;
}

// Most original meshes have their world coordinates baked in. The shared
// shelf/chimney blocker also needs the narrower shelf pose at the new doorway.
struct FBreziTechnicalLayouts
{
    struct FPart
    {
        TWeakObjectPtr<UStaticMeshComponent> Mesh;
        FTransform Wall, Original;
    };
    struct FProxy
    {
        TWeakObjectPtr<UStaticMeshComponent> Mesh;
        FBox Wall, Original;
    };
    TArray<FPart> Parts;
    TArray<FProxy> Proxies;
    TArray<TWeakObjectPtr<UStaticMeshComponent>> ServiceBoxes;
    TWeakObjectPtr<UStaticMeshComponent> CabinetBox;
    TArray<TWeakObjectPtr<AActor>> WallOnly, OriginalOnly;
    FVector WallControl, WallEmitter;
    int32 Current = 0;
};

void UBreziHome::BindTechnicalLayouts(const FBindings& Bindings)
{
    using FMeshes = TArray<UStaticMeshComponent*>;
    FMeshes Units, Cabinets, CabinetBoxes, Proxies, Old, Wall, Buffer, Service, ServiceBoxes;
    Bindings.MultiFind(TEXT("BreziTechMove=Unit"), Units);
    Bindings.MultiFind(TEXT("BreziTechMove=Cabinet"), Cabinets);
    Bindings.MultiFind(TEXT("BreziTechMove=CabinetBox"), CabinetBoxes);
    Bindings.MultiFind(TEXT("BreziTechMove=Proxy"), Proxies);
    Bindings.MultiFind(TEXT("BreziTechMove=Old"), Old);
    Bindings.MultiFind(TEXT("BreziTechMove=Wall"), Wall);
    Bindings.MultiFind(TEXT("BreziTechMove=Buffer"), Buffer);
    Bindings.MultiFind(TEXT("BreziTechMove=Service"), Service);
    Bindings.MultiFind(TEXT("BreziTechMove=ServiceBox"), ServiceBoxes);
    if (Units.IsEmpty() && Cabinets.IsEmpty() && Proxies.IsEmpty() && Old.IsEmpty() && Wall.IsEmpty()) return;
    const auto* Boiler = Index.Find(TEXT("BOILER"));
    const auto* Store = Index.Find(TEXT("TECH-STORE"));
    if (!Boiler || !Store || Units.Num()!=49 || Cabinets.Num()!=42 || Proxies.Num()!=4 ||
        CabinetBoxes.Num()!=1 || Items[*Store].bRemote ||
        Old.Num()!=27 || Wall.Num()!=9 || State[*Store].Parts.Num()!=18 ||
        Buffer.Num()!=13 || Service.IsEmpty() || ServiceBoxes.Num()!=1)
    {
        Problems.Add(TEXT("Incomplete technical room layouts"));
        return;
    }

    auto Layouts = MakeShared<FBreziTechnicalLayouts>();
    auto& Cabinet = State[*Store];
    Layouts->WallControl = State[*Boiler].Point;
    Layouts->WallEmitter = State[*Boiler].EffectPoint;
    if (CabinetBoxes[0]->GetCollisionEnabled()!=ECollisionEnabled::NoCollision ||
        CabinetBoxes[0]->GetCollisionResponseToChannel(ECC_Pawn)!=ECR_Block)
    {
        Problems.Add(TEXT("Invalid original cabinet collision"));
        return;
    }
    Layouts->CabinetBox = CabinetBoxes[0];
    Cabinet.bAvailable = false;
    for (auto* Mesh : Cabinets)
    {
        if (!Mesh->GetOwner()->IsHidden() || Mesh->IsQueryCollisionEnabled())
        {
            Problems.Add(TEXT("Original cabinet must start hidden and nonblocking"));
            return;
        }
        Layouts->OriginalOnly.Add(Mesh->GetOwner());
    }
    for (const auto& Slat : Cabinet.Parts)
    {
        if (Slat.bBlocks || Cabinets.RemoveSingle(Slat.Mesh.Get()) != 1 ||
            !Slat.Rest.Equals(FTransform(FVector(0, -26, 0)),.01))
        {
            Problems.Add(TEXT("Unbound technical cabinet shutter"));
            return;
        }
    }
    for (auto* Mesh : Old) Layouts->OriginalOnly.Add(Mesh->GetOwner());
    Wall.Append(Service);
    for (auto* Mesh : Wall) Layouts->WallOnly.Add(Mesh->GetOwner());
    for (auto* Mesh : ServiceBoxes)
    {
        if (!Mesh->IsQueryCollisionEnabled() || Mesh->GetCollisionResponseToChannel(ECC_Pawn)!=ECR_Block)
        {
            Problems.Add(TEXT("Missing service equipment collision"));
            return;
        }
        Layouts->ServiceBoxes.Add(Mesh);
    }
    // The buffer jacket is both the visible tank and its walking collider.
    const int32 AuxiliaryCount = Proxies.Num();
    for (auto* Mesh : Buffer) if (Mesh->IsQueryCollisionEnabled()) Proxies.Add(Mesh);
    if (Proxies.Num()!=AuxiliaryCount+1)
    {
        Problems.Add(TEXT("Missing buffer tank collision"));
        return;
    }
    UStaticMeshComponent* Shelf = nullptr;
    for (auto* Mesh : Proxies)
    {
        if (!Mesh->IsQueryCollisionEnabled() || (!Buffer.Contains(Mesh) && !Mesh->ComponentHasTag(TEXT("BreziHiddenCollision"))))
        {
            Problems.Add(TEXT("Missing technical room collision"));
            return;
        }
        if (Mesh->ComponentHasTag(TEXT("BreziSourceObjectId=COLL_3bd96fa0a2e3cd88f0fa"))) Shelf = Mesh;
    }
    if (!Shelf)
    {
        Problems.Add(TEXT("Missing original shelf collision"));
        return;
    }
    // Keep the kitchen end at Y=10.8 cm. The 25 cm shelf ends 4.2 cm
    // before the shifted EAST-03 reveal at Y=40 cm.
    constexpr double ShelfScale = 25. / 75.;
    const FTransform ShelfPose(FQuat::Identity,FVector(0,10.8*(1.-ShelfScale),0),FVector(1,ShelfScale,1));
    Units.Append(Proxies);
    for (auto* Mesh : Buffer) Units.AddUnique(Mesh);
    for (auto* Mesh : Units)
    {
        // Preserve the original handedness while keeping the rear clear of both
        // new partitions. The tank stays at the kitchen end of the room.
        const FTransform Original = Mesh==Shelf ? ShelfPose :
            FTransform(FVector(7, Buffer.Contains(Mesh) ? 0 : -26, 0));
        const FTransform WallPose = Mesh->GetComponentTransform();
        Layouts->Parts.Add({Mesh, WallPose, Original});
        if (Proxies.Contains(Mesh))
            Layouts->Proxies.Add({Mesh, Mesh->CalcBounds(WallPose).GetBox(), Mesh->CalcBounds(Original).GetBox()});
    }
    Technical = MoveTemp(Layouts);
}

int32 UBreziHome::GetTechnicalLayout() const
{
    return Technical ? Technical->Current : 0;
}

// Keep checking actual collision against an independently captured pose. Every
// other collider still uses the original exported walking contract.
bool UBreziHome::GetTechnicalBounds(const UPrimitiveComponent* Component, FBox& Expected) const
{
    if (ChimneyVariant==1 && StoveBlocker.Get()==Component)
    {
        Expected = StoveFootprint.ShiftBy(MasonryOffset);
        return true;
    }
    if (GetTechnicalLayout()!=1) return false;
    for (const auto& Proxy : Technical->Proxies)
        if (Proxy.Mesh.Get()==Component)
        {
            Expected = Proxy.Original;
            return true;
        }
    return false;
}

bool UBreziHome::SetTechnicalLayout(int32 Layout)
{
    if (!Technical || !Scene.IsValid() || Layout<0 || Layout>=GetTechnicalLayoutCount()) return false;
    auto& T = *Technical;
    if (Layout==T.Current) return true;
    const bool bOld = Layout==1;
    const FString BlockedMessage = TEXT("Ustúpte ku dverám, aby sa dalo zmeniť rozloženie.");
    const int32 Store = Index.FindChecked(TEXT("TECH-STORE"));
    auto& Cabinet = State[Store];
    auto& Boiler = State[Index.FindChecked(TEXT("BOILER"))];
    const auto Missing = [](const auto& Actor) { return !Actor.IsValid(); };
    if (!T.CabinetBox.IsValid() || T.WallOnly.ContainsByPredicate(Missing) || T.OriginalOnly.ContainsByPredicate(Missing) ||
        T.ServiceBoxes.ContainsByPredicate(Missing) ||
        T.Parts.ContainsByPredicate([](const auto& P){return !P.Mesh.IsValid();}) ||
        Cabinet.Parts.ContainsByPredicate([](const auto& P){return !P.Mesh.IsValid();})) return false;

    const auto* Controller = Scene->GetFirstPlayerController();
    const auto* Character = Controller ? Cast<ABreziPawn>(Controller->GetPawn()) : nullptr;
    if (Character && Character->IsWalkingMode())
    {
        const auto* Capsule = Character->GetCapsuleComponent();
        const FVector Center = Capsule->GetComponentLocation();
        const double Radius = Capsule->GetScaledCapsuleRadius() + 1.;
        const double Axis = FMath::Max(0.,Capsule->GetScaledCapsuleHalfHeight()-Radius);
        const auto Overlaps = [&](const UStaticMeshComponent* Box)
        {
            const FBox Target = Box->CalcBounds(Box->GetComponentTransform()).GetBox().ExpandBy(FVector(0,0,Axis));
            return Target.ComputeSquaredDistanceToPoint(Center) < Radius*Radius;
        };
        if (bOld ? Overlaps(T.CabinetBox.Get()) :
            T.ServiceBoxes.ContainsByPredicate([&](const auto& Box) { return Overlaps(Box.Get()); }))
        {
            Note(BlockedMessage);
            return false;
        }
        for (const auto& Proxy : T.Proxies)
        {
            const FBox Target = (bOld ? Proxy.Original : Proxy.Wall).ExpandBy(FVector(0,0,Axis));
            if (Target.ComputeSquaredDistanceToPoint(Center) < Radius*Radius)
            {
                Note(BlockedMessage);
                return false;
            }
        }
    }
    // Always use absolute transforms so repeated switches cannot accumulate rounding error.
    const auto Move = [&](bool bToOriginal)
    {
        for (const auto& Part : T.Parts)
        {
            auto* Mesh = Part.Mesh.Get();
            if (Mesh->Mobility!=EComponentMobility::Movable) Mesh->SetMobility(EComponentMobility::Movable);
            Mesh->SetWorldTransform(bToOriginal ? Part.Original : Part.Wall,
                                    false,nullptr,ETeleportType::TeleportPhysics);
        }
    };
    Move(bOld);
    for (const auto& Proxy : T.Proxies)
    {
        const FBox& Target = bOld ? Proxy.Original : Proxy.Wall;
        const auto* Mesh = Proxy.Mesh.Get();
        const FBox Actual = Mesh->CalcBounds(Mesh->GetComponentTransform()).GetBox();
        if (!Actual.Min.Equals(Target.Min,.02) || !Actual.Max.Equals(Target.Max,.02) ||
            !Mesh->IsQueryCollisionEnabled() || Mesh->GetCollisionResponseToChannel(ECC_Pawn)!=ECR_Block)
        {
            Move(!bOld);
            Note(TEXT("Nepodarilo sa zmeniť rozloženie technickej miestnosti."));
            return false;
        }
    }

    for (const auto& Box : T.ServiceBoxes)
        Box->SetCollisionEnabled(bOld ? ECollisionEnabled::NoCollision : ECollisionEnabled::QueryAndPhysics);
    T.CabinetBox->SetCollisionEnabled(bOld ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision);
    for (const auto& Actor : T.WallOnly) Actor->SetActorHiddenInGame(bOld);
    for (const auto& Actor : T.OriginalOnly) Actor->SetActorHiddenInGame(!bOld);
    T.Current = Layout;
    if (Feedback.ToString() == BlockedMessage)
    {
        Feedback = FText::GetEmpty();
        FeedbackSeconds = 0.f;
    }
    Selected = INDEX_NONE;
    Cabinet.bAvailable = bOld;
    if (!bOld)
    {
        Active.Remove(Store);
        Cabinet.Level = Cabinet.Actual = Cabinet.Initial;
        ApplyMotion(Store,0.f);
    }
    Boiler.Point = bOld ? FVector(1082,174,137) : T.WallControl;
    Boiler.EffectPoint = bOld ? FVector(1082.2,174.5,137) : T.WallEmitter;
    if (Effects && Boiler.Level>0.f)
        Effects->Apply(TEXT("BOILER"),TEXT("boiler"),Boiler.EffectPoint,Boiler.Level,true);
    ABreziDoubleGlassActor::InvalidateScene(Scene.Get());
    return true;
}
