#include "BreziHome.h"
#include "BreziHomePolicy.h"
#include "BreziHomeEffects.h"
#include "BreziAtmosphere.h"
#include "BreziDoors.h"
#include "BreziDoubleGlassActor.h"
#include "BreziPawn.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace BreziHomeMotion
{
    FTransform Pose(const FBreziHomePart& P, float Travel, float Tilt, bool bWindow)
    {
        const float WindowPhase = FMath::Max(Travel, Tilt);
        const float Handle = BreziHomePolicy::Cubic(FMath::Min(1.f, WindowPhase * 5.f));
        const auto Stage = [&](float X)
        {
            return bWindow ? FMath::Max(0.f,(X-.2f)*1.25f) : X;
        };
        const bool bRetract = !P.SlideAfter.IsNearlyZero();
        const float Open = BreziHomePolicy::Cubic(bRetract ? FMath::Min(1.f,Travel/.6f) : Stage(Travel));
        const float Slide = bRetract ? BreziHomePolicy::Cubic(FMath::Max(0.f,(Travel-.6f)*2.5f)) : 0.f;
        // The same tilt-and-turn handle goes through 90° for swing and 180°
        // for ventilation. Slats rotate only as the stack extends.
        const double HandleScale = bWindow && Tilt>0 && P.TiltAngle!=0 ? 2. : 1.;
        const FQuat Grip(P.HandleAxis, FMath::DegreesToRadians(P.HandleAngle * Handle * HandleScale));
        const float SlatLevel = bWindow ? Stage(Tilt) : Tilt*Open;
        const FQuat Slat(P.TiltAxis, FMath::DegreesToRadians(P.TiltAngle * BreziHomePolicy::Cubic(SlatLevel)));
        // The wing clears the folded sheer at the measured 40 cm reveal.
        const double Swing = bWindow && P.TiltAngle!=0 ? FMath::Clamp(P.Angle,-49.,49.) : P.Angle;
        const FQuat Turn(P.Axis, FMath::DegreesToRadians(Swing * Open));
        const FVector Scale = FMath::Lerp(FVector::OneVector, P.Scale, double(Open));
        FVector Location = P.Rest.GetLocation();
        Location = P.HandlePivot + Grip.RotateVector(Location - P.HandlePivot);
        Location = P.TiltPivot + Slat.RotateVector(Location - P.TiltPivot);
        Location = P.Pivot + Turn.RotateVector(Scale * (Location - P.Pivot)) + P.Move * Open + P.SlideAfter * Slide;
        return FTransform(Turn * Slat * Grip * P.Rest.GetRotation(), Location, P.Rest.GetScale3D() * Scale);
    }

    bool OverlapsPlayer(const UCapsuleComponent* Capsule, const FBox& Local, const FTransform& Next)
    {
        const double Radius = Capsule->GetScaledCapsuleRadius() + 1.;
        const FVector Center = Capsule->GetComponentLocation();
        const FVector Axis = Capsule->GetUpVector() * FMath::Max(0.,double(Capsule->GetScaledCapsuleHalfHeight())-Radius);
        const FVector Size = Next.GetScale3D().GetAbs().ComponentMax(FVector(.0001));
        const FBox Envelope = Local.ExpandBy(FVector(Radius)/Size);
        const FVector A = Next.InverseTransformPosition(Center - Axis);
        const FVector B = Next.InverseTransformPosition(Center + Axis);
        return Envelope.IsInsideOrOn(A) || Envelope.IsInsideOrOn(B) || FMath::LineBoxIntersection(Envelope,A,B,B-A);
    }
}

UBreziAtmosphere* UBreziHome::Sky() const { return UBreziAtmosphere::FindForWorld(Scene.Get()); }
UBreziDoors* UBreziHome::Doors() const { return UBreziDoors::FindForWorld(Scene.Get()); }

void UBreziHome::Note(const FString& Message)
{
    Feedback = FText::FromString(Message);
    FeedbackSeconds = 2.8f;
}

void UBreziHome::DoorEvent(FVector Position, bool bOpen)
{
    if (Effects && !bRestoring) Effects->Apply(TEXT("DOOR"),TEXT("door"),Position,bOpen ? 1.f : 0.f);
}

void UBreziHome::ApplyMotion(int32 I, float Delta)
{
    auto& S = State[I];
    if (S.Level>0)
        for (const int32 J : S.Clearance) if (State[J].Actual>0) return;
    if (S.Level>0 && !S.SharedTrack.IsNone())
        for (int32 J=0; J<State.Num(); ++J)
            if (J!=I && State[J].SharedTrack == S.SharedTrack && State[J].Actual>0) return;
    const bool bWindow = Items[I].Kind == TEXT("window");
    auto* Tilt = State.IsValidIndex(S.Tilt) ? &State[S.Tilt] : nullptr;
    // A tilt-and-turn sash changes axes only at its closed position.
    float Goal = S.Level;
    float TiltGoal = Tilt ? Tilt->Level : 0;
    if (bWindow && Tilt)
    {
        if (S.Actual > 0) TiltGoal = 0;
        if (Tilt->Actual > 0) Goal = 0;
    }
    const float Next = BreziHomePolicy::Approach(S.Actual,Goal,Delta/S.Duration);
    const float NextTilt = Tilt ? BreziHomePolicy::Approach(Tilt->Actual,TiltGoal,Delta/Tilt->Duration) : 0.f;
    if (const auto* Capsule = Player.IsValid() && Player->IsWalkingMode() ? Player->GetCapsuleComponent() : nullptr)
    {
        for (const auto& Part : S.Parts)
        {
            if (!Part.bBlocks) continue;
            const auto Future = BreziHomeMotion::Pose(Part,Next,NextTilt,bWindow);
            if (!BreziHomeMotion::OverlapsPlayer(Capsule, Part.LocalBox, Future)) continue;
            // Do not trap a player already touching a closed panel that is moving away.
            const auto Current = BreziHomeMotion::Pose(Part,S.Actual,Tilt ? Tilt->Actual : 0.f,bWindow);
            const auto Distance = [&](const FTransform& Pose)
            {
                return Part.LocalBox.ComputeSquaredDistanceToPoint(Pose.InverseTransformPosition(Capsule->GetComponentLocation()));
            };
            if (Distance(Future) > Distance(Current) && BreziHomeMotion::OverlapsPlayer(Capsule, Part.LocalBox, Current)) continue;
            if (!S.bBlocked) Note(TEXT("Ustúpte z dráhy · ") + Items[I].Label);
            S.bBlocked = true;
            return;
        }
    }
    S.bBlocked = false;
    S.Actual = Next;
    if (Tilt) Tilt->Actual = NextTilt;
    for (auto& Part : S.Parts)
        if (Part.Mesh.IsValid()) Part.Mesh->SetWorldTransform(BreziHomeMotion::Pose(Part,Next,NextTilt,bWindow),
            false,nullptr,ETeleportType::TeleportPhysics);
    ABreziDoubleGlassActor::InvalidateScene(Scene.Get());
}

bool UBreziHome::HasLineOfSight(FVector Eye, FVector Aim) const
{
    return IsVisible(INDEX_NONE,Eye,Aim);
}

bool UBreziHome::IsVisible(int32 I, FVector Eye, FVector Aim) const
{
    if (!Scene.IsValid() || Eye.ContainsNaN() || Aim.ContainsNaN()) return false;
    FCollisionQueryParams Params(SCENE_QUERY_STAT(BreziHomeSight), true, Player.Get());
    // The source walking contract extrudes selected furniture to 600 cm for
    // capsule navigation. Trace again past these volumes, retaining every
    // physical door, pane and wall. No collision settings are changed.
    for (int32 Attempt=0; Attempt<8; ++Attempt)
    {
        FHitResult Hit;
        if (!Scene->LineTraceSingleByChannel(Hit,Eye,Aim,ECC_Visibility,Params)) return true;
        if (State.IsValidIndex(I))
        {
            const auto& S = State[I];
            if (Hit.GetActor() && !S.SourceTag.IsNone() && Hit.GetActor()->ActorHasTag(S.SourceTag)) return true;
            if (S.Parts.ContainsByPredicate([&](const auto& P){return P.Mesh.Get() == Hit.GetComponent();})) return true;
        }
        const auto* Blocker = Hit.GetComponent();
        if (Blocker && Blocker->ComponentHasTag(TEXT("BreziHiddenCollision")))
        {
            const FBox Bounds = Blocker->Bounds.GetBox();
            const bool bWalkOnly = Bounds.GetSize().Z > 590.;
            const bool bAtFixture = Bounds.ExpandBy(3.).IsInsideOrOn(Aim);
            if (bWalkOnly || bAtFixture) { Params.AddIgnoredComponent(Blocker); continue; }
        }
        return FVector::DistSquared(Hit.ImpactPoint,Aim) <= FMath::Square(3.0);
    }
    return false;
}

bool UBreziHome::AimAt(FVector Origin, FVector Direction)
{
    Selected = INDEX_NONE;
    if (!Player.IsValid() || !Scene.IsValid() || !Player->IsWalkingMode() || Origin.ContainsNaN() || Direction.ContainsNaN() || !Direction.Normalize()) return false;
    const bool bShaft = Player->GetHomePose() == TEXT("ladder");
    if (HasExit() && !bShaft) return false;
    FVector Eye; FRotator Look;
    Player->GetInteractionView(Eye, Look);
    const FVector Position = bShaft ? Eye : Player->GetActorLocation();
    double Best = BreziHomePolicy::Rejected;
    for (int32 I=0; I<Items.Num(); ++I)
    {
        const auto& S = State[I];
        const auto& Item = Items[I];
        if (!S.bAvailable || S.Parent != INDEX_NONE || Item.Kind == TEXT("garage")) continue;
        if (FVector::DistSquared2D(S.Point,Position)>FMath::Square(310.) && Item.Kind!=TEXT("gate")) continue;
        if (bShaft && Item.Kind != TEXT("pool") && Item.Kind != TEXT("pump")) continue;
        if (Item.Kind == TEXT("ladder") && (!Doors() || !Doors()->IsFullyOpen(TEXT("POOL-SHAFT-HATCH")))) continue;
        const auto Consider = [&](FVector Point, double Radius)
        {
            const FVector Offset = Point - Position;
            const FVector Sight = Point - Origin;
            const double Along = FVector::DotProduct(Direction,Sight);
            const double Score = BreziHomePolicy::Score(Offset.SizeSquared2D(),Offset.Z,Along,
                (Sight-Direction*Along).SizeSquared(),Radius);
            if (Score < Best && IsVisible(I,Eye,Point)) { Best=Score; Selected=I; FocusPoint=Point; }
        };
        Consider(S.Point, S.Radius);
        if (!S.Parts.IsEmpty() && (S.Actual > 0 || Item.Kind==TEXT("gate")))
        {
            // Moving handles and the sections of long gates remain operable from
            // both sides while their original wall switch stays reachable.
            for (const auto& P : S.Parts)
                if (P.bBlocks && P.Mesh.IsValid()) Consider(P.Mesh->Bounds.Origin, S.Radius);
        }
    }
    return Selected != INDEX_NONE;
}

void UBreziHome::SetMusicVolume(float Volume)
{
    if (Effects) Effects->SetMusicVolume(Volume);
}

void UBreziHome::Tick(float DeltaSeconds, APlayerController* Controller, bool bAllowTarget)
{
    if (!Controller || !Scene.IsValid()) return;
    Player = Cast<ABreziPawn>(Controller->GetPawn());
    AddPoses();
    if (FeedbackSeconds > 0 && (FeedbackSeconds -= DeltaSeconds) <= 0) Feedback = FText::GetEmpty();
    const float Step = FMath::Clamp(DeltaSeconds,0.f,.05f);
    for (int32 N = Active.Num()-1; N >= 0; --N)
    {
        const int32 I = Active[N];
        auto& S = State[I];
        if (!S.Parts.IsEmpty())
        {
            ApplyMotion(I,Step);
            if (S.Actual != S.Level || (S.Tilt!=INDEX_NONE && State[S.Tilt].Actual != State[S.Tilt].Level)) continue;
        }
        else if (Items[I].Kind == TEXT("tub"))
        {
            const bool bFilling = GetLevel(TEXT("TUB-TAP")) > 0;
            if (bFilling || bDraining)
                S.Level = S.Actual = BreziHomePolicy::Approach(S.Actual,bFilling ? 1.f : 0.f,Step/(bFilling ? 30.f : 16.f));
            Effects->Apply(Items[I].Id,Items[I].Kind,S.EffectPoint,S.Actual,true);
            if (bFilling && S.Level >= 1.f) ApplyState(Index.FindChecked(TEXT("TUB-TAP")),0);
            else if (bFilling || (bDraining && S.Level > 0)) continue;
            bDraining = false;
        }
        else if (S.Timer > 0.f)
        {
            S.Timer -= Step;
            if (S.Timer > 0.f) continue;
            S.Timer = 0;
            ApplyState(I,0);
        }
        Active.RemoveAtSwap(N,1,EAllowShrinking::No);
    }
    Effects->Tick(DeltaSeconds, Controller);
    Selected = INDEX_NONE;
    if (bAllowTarget && Player.IsValid())
    {
        const auto* Camera = Player->GetPresentationCamera();
        if (Camera) AimAt(Camera->GetComponentLocation(),Camera->GetForwardVector());
    }
    if (QA) TickQA(Step);
}

bool UBreziHome::HasExit() const { return Player.IsValid() && Player->HasHomePose(); }
bool UBreziHome::FinishPose() { return HasExit() && Player->EndHomePose(); }
FString UBreziHome::GetTargetId() const { return Items.IsValidIndex(Selected) ? Items[Selected].Id : FString(); }

bool UBreziHome::InteractAt(FVector Origin, FVector Direction, bool bAlternate)
{
    const bool bFound = AimAt(Origin,Direction);
    return (bFound || HasExit()) && Interact(bAlternate);
}

bool UBreziHome::Interact(bool bAlternate)
{
    if (!Items.IsValidIndex(Selected)) return FinishPose();
    return Activate(Items[Selected].Id, bAlternate);
}

float UBreziHome::GetLevel(const FString& Id) const
{
    const int32* Found = Index.Find(Id);
    if (!Found) return 0.f;
    if (Items[*Found].Kind == TEXT("garage")) return Doors() && Doors()->GetOpenTarget(Id) ? 1.f : 0.f;
    return State[*Found].Level;
}

bool UBreziHome::SetLevel(const FString& Id, float Value)
{
    const int32* Found = Index.Find(Id);
    if (!Found || !Items[*Found].bRemote || !BreziHomePolicy::ValidLevel(Value,Items[*Found].Kind == TEXT("light"))) return false;
    return ApplyState(*Found,Value);
}

bool UBreziHome::SetGroupState(const FString& Group, const FString& Kind, float Value)
{
    if (!BreziHomePolicy::ValidLevel(Value,Kind == TEXT("light"))) return false;
    bool bAny = false;
    for (int32 I=0; I<Items.Num(); ++I)
    {
        const auto& Item = Items[I];
        if (!Item.bRemote || (!Group.IsEmpty() && Item.Group != Group)) continue;
        if (Kind == TEXT("shade") ? (Item.Kind == TEXT("blind") || Item.Kind == TEXT("curtain")) : Item.Kind == Kind)
            bAny |= ApplyState(I,Value);
    }
    return bAny;
}

bool UBreziHome::ApplyState(int32 I, float Value)
{
    const auto& Item = Items[I];
    auto& S = State[I];
    if (!S.bAvailable) return false;
    const auto& Id = Item.Id;
    const auto& Kind = Item.Kind;
    if (Kind == TEXT("garage")) return Doors() && Doors()->SetOpen(Id, Value > 0.f);
    if (!S.SharedTrack.IsNone() && Value>0 && !bRestoring)
    {
        for (int32 J=0; J<State.Num(); ++J)
            if (J!=I && State[J].SharedTrack == S.SharedTrack && (State[J].Level>0 || State[J].Actual>0))
            {
                Note(TEXT("Najprv zatvorte · ") + Items[J].Label);
                return false;
            }
    }
    // Retract linked fabric before opening a casement. Conversely, first
    // close all swinging leaves when a local or group curtain command arrives.
    if (Value>0 && !bRestoring)
        for (const int32 J : S.Clearance)
            if (State[J].Level>0 && !ApplyState(J,0.f)) return false;
    if (Kind == TEXT("light") && (!Sky() || !Sky()->SetLight(Id,Value))) return false;
    if (Kind == TEXT("tv"))
    {
        if (!Display.IsValid() || !TVScreen || !OffScreen) return false;
        TVScreen->SetScalarParameterValue(TEXT("Channel"),float(BreziHomePolicy::TVChannel(Value)));
        Display->SetMaterial(0,Value > 0 ? static_cast<UMaterialInterface*>(TVScreen.Get()) : OffScreen.Get());
    }
    if (Kind == TEXT("tub"))
    {
        S.Actual = Value;
        bDraining = false;
    }
    if (Id == TEXT("TUB-TAP") && Value > 0 && Index.Contains(TEXT("TUB")))
    {
        bDraining = false;
        Active.AddUnique(Index.FindChecked(TEXT("TUB")));
    }
    const float Previous = S.Level;
    S.Level = Value;
    if (S.Parent != INDEX_NONE || !S.Parts.IsEmpty())
    {
        const int32 Main = S.Parent == INDEX_NONE ? I : S.Parent;
        if (Items[Main].Kind==TEXT("blind") && S.Parent!=INDEX_NONE && Value>0 && State[Main].Level==0 && !bRestoring)
            State[Main].Level = 1.f;
        if (Items[Main].Kind == TEXT("window") && Value > 0)
        {
            if (S.Parent != INDEX_NONE) State[Main].Level = 0;
            else if (S.Tilt!=INDEX_NONE) State[S.Tilt].Level = 0;
        }
        Active.AddUnique(Main);
    }
    if (Kind==TEXT("flush") || Kind==TEXT("dryer") || Kind==TEXT("washer") || Kind==TEXT("dishwasher"))
    {
        S.Timer = Value > 0.f ? (Kind==TEXT("flush") ? 2.8f : 90.f*Value) : 0.f;
        if (S.Timer > 0) Active.AddUnique(I);
    }
    if (Effects && (Previous != Value || bRestoring))
        Effects->Apply(Id, Kind, S.EffectPoint, Kind==TEXT("light") ? Sky()->GetEffectiveLight(Id) : Value,bRestoring);
    if (Previous != Value) ABreziDoubleGlassActor::InvalidateScene(Scene.Get());
    return true;
}

bool UBreziHome::Activate(const FString& Id, bool bAlternate)
{
    const int32* Found = Index.Find(Id);
    if (!Found || !State[*Found].bAvailable) return false;
    const int32 I = *Found;
    const auto& Item = Items[I];
    const auto& S = State[I];
    const auto& Kind = Item.Kind;
    if (!Item.bRemote && Selected != I) return false;
    if (Selected == I && Player.IsValid())
    {
        FVector Eye; FRotator Rotation;
        Player->GetInteractionView(Eye,Rotation);
        const FVector Origin = Player->GetHomePose()==TEXT("ladder") ? Eye : Player->GetActorLocation();
        if (FVector::DistSquared2D(FocusPoint,Origin) > FMath::Square(BreziHomePolicy::ReachCm)
            || !IsVisible(I,Eye,FocusPoint)) return false;
        if (S.bPose)
        {
            if (Kind==TEXT("ladder"))
            {
                if (!Doors() || !Doors()->IsFullyOpen(TEXT("POOL-SHAFT-HATCH"))) return false;
                if (bAlternate) return Doors()->SetOpen(TEXT("POOL-SHAFT-HATCH"),false);
            }
            return Player->BeginHomePose(Kind,S.Contact,S.Yaw);
        }
        Player->ReachHomeTarget(FocusPoint);
    }
    else if (!Item.bRemote) return false;

    const float Level = GetLevel(Id);
    if (Kind == TEXT("light"))
    {
        const float Next = bAlternate ? BreziHomePolicy::NextBrightness(Level)
            : ((Level < 0 && Sky() ? Sky()->GetEffectiveLight(Id) : Level) > .05f ? 0.f : 1.f);
        return ApplyState(I,Next);
    }
    if (Kind == TEXT("tub") || (bAlternate && Id == TEXT("TUB-TAP")))
    {
        const int32* Tub = Index.Find(TEXT("TUB"));
        if (!Tub) return false;
        if (const int32* Tap = Index.Find(TEXT("TUB-TAP"))) ApplyState(*Tap,0);
        bDraining = !bDraining;
        if (bDraining) Active.AddUnique(*Tub);
        Note(bDraining ? TEXT("Vaňa · vypúšťanie") : TEXT("Vaňa · uzavretý odtok"));
        return true;
    }
    if (S.Tilt!=INDEX_NONE && bAlternate)
        return ApplyState(S.Tilt,State[S.Tilt].Level > 0 ? 0 : 1);
    if (S.Tilt!=INDEX_NONE && Kind==TEXT("window") && State[S.Tilt].Level > 0) return ApplyState(S.Tilt,0);

    const auto* Cycle = Id == TEXT("KITCHEN-OVEN") ? TEXT("OVEN") :
                        Id == TEXT("KITCHEN-DISHWASHER") ? TEXT("DISHWASHER") : TEXT("");
    if (*Cycle)
    {
        if (bAlternate)
        {
            if (const int32* Program = Index.Find(Cycle))
            {
                if (State[*Program].Level <= 0 && (S.Level > 0 || S.Actual > 0))
                {
                    Note(TEXT("Zatvorte dvierka spotrebiča"));
                    return false;
                }
                const bool bStarted = ApplyState(*Program, State[*Program].Level > 0 ? 0 : 1);
                if (bStarted) Note(Items[*Program].Label + TEXT(" · ") + GetStatus(Cycle).ToString());
                return bStarted;
            }
            return false;
        }
        if (Level <= 0 && GetLevel(Cycle) > 0) { Note(TEXT("Najprv zastavte program")); return false; }
    }
    const bool bAppliance = Kind == TEXT("dryer") || Kind == TEXT("washer") || Kind == TEXT("dishwasher") || Kind == TEXT("oven");
    if (bAppliance && Level <= 0)
    {
        const bool bLaundry = Kind==TEXT("washer") || Kind==TEXT("dryer");
        const auto* DoorId = Kind==TEXT("washer") ? TEXT("BATH-105-WASHER-DOOR") : TEXT("BATH-105-DRYER-DOOR");
        const auto* Panel = Index.Find(Kind==TEXT("oven") ? TEXT("KITCHEN-OVEN") : TEXT("KITCHEN-DISHWASHER"));
        const bool bClosed = bLaundry ? Doors() && Doors()->IsFullyClosed(DoorId) :
            Panel && State[*Panel].Actual == 0 && State[*Panel].Level == 0;
        if (!bClosed) { Note(TEXT("Zatvorte dvierka spotrebiča")); return false; }
    }
    const float Target = Kind == TEXT("flush") ? 1.f : bAlternate ? (Level == .5f ? 1.f : .5f) : (Level > 0 ? 0.f : 1.f);
    if (!ApplyState(I,Target)) return false;
    if (S.Parts.IsEmpty()) Note(Item.Label + TEXT(" · ") + GetStatus(Id).ToString());
    return true;
}

FText UBreziHome::GetStatus(const FString& Id) const
{
    const int32* Found = Index.Find(Id);
    if (!Found || !State[*Found].bAvailable) return FText::GetEmpty();
    const auto& S = State[*Found];
    const auto& Kind = Items[*Found].Kind;
    const float Value = GetLevel(Id);
    if (S.bBlocked) return FText::FromString(TEXT("Prekážka"));
    if (Value < 0) return FText::FromString(TEXT("Automaticky"));
    if (Kind==TEXT("light") || Kind==TEXT("tilt") || Kind==TEXT("blind") || Kind==TEXT("curtain") || Kind==TEXT("tub"))
        return FText::FromString(FString::Printf(TEXT("%d %%"), FMath::RoundToInt(Value*100.f)));
    if (!S.Parts.IsEmpty() || Kind==TEXT("garage")) return FText::FromString(Value>0 ? TEXT("Otvorené") : TEXT("Zatvorené"));
    if (Kind == TEXT("tv") && Value > 0) return FText::FromString(BreziHomePolicy::TVChannel(Value)==1 ? TEXT("Príroda") : TEXT("Umenie"));
    if (Kind == TEXT("boiler") && Value > 0) return FText::FromString(Value > .75f ? TEXT("Komfort · 22 °C") : TEXT("Útlm · 18 °C"));
    return FText::FromString(Value <= 0 ? TEXT("Vypnuté") : Value < 1.f ? TEXT("Polovičný výkon") : TEXT("Zapnuté"));
}

FText UBreziHome::GetPrompt() const
{
    if (!Items.IsValidIndex(Selected))
    {
        if (!HasExit()) return FText::GetEmpty();
        const auto Kind = Player->GetHomePose();
        return FText::FromString(Kind == TEXT("swim") ? TEXT("E · Vyjsť z bazéna") :
                                 Kind == TEXT("ladder") ? TEXT("E · Vystúpiť zo šachty") : TEXT("E · Vstať"));
    }
    const auto& Item = Items[Selected];
    const auto& S = State[Selected];
    const auto& Kind = Item.Kind;
    const bool bOn = S.Level < 0 && Sky() ? Sky()->GetEffectiveLight(Item.Id) > .05f : S.Level > 0;
    const TCHAR* Verb = bOn ? TEXT("Vypnúť") : TEXT("Zapnúť");
    if (!S.Parts.IsEmpty()) Verb = bOn || (S.Tilt!=INDEX_NONE && Kind==TEXT("window") && State[S.Tilt].Level>0)
                                   ? TEXT("Zavrieť") : TEXT("Otvoriť");
    if (Kind==TEXT("blind")) Verb = bOn ? TEXT("Vytiahnuť") : TEXT("Spustiť");
    if (Kind==TEXT("curtain")) Verb = bOn ? TEXT("Roztiahnuť") : TEXT("Zatiahnuť");
    if (Kind==TEXT("sit")) Verb = TEXT("Sadnúť si");
    if (Kind==TEXT("lie")) Verb = TEXT("Ľahnúť si");
    if (Kind==TEXT("swim")) Verb = TEXT("Plávať");
    if (Kind==TEXT("ladder")) Verb = TEXT("Zostúpiť");
    if (Kind==TEXT("flush")) Verb = TEXT("Spláchnuť");
    if (Kind==TEXT("faucet") || Kind==TEXT("shower")) Verb = bOn ? TEXT("Zastaviť vodu") : TEXT("Pustiť vodu");
    if (Kind==TEXT("tub")) Verb = bDraining ? TEXT("Uzavrieť odtok") : TEXT("Vypustiť");
    if (Kind==TEXT("stove")) Verb = bOn ? TEXT("Zahasiť") : TEXT("Rozkúriť");
    return FText::FromString(FString::Printf(TEXT("E · %s · %s"),Verb,*Item.Label));
}

FText UBreziHome::GetAlternatePrompt() const
{
    if (!Items.IsValidIndex(Selected)) return FText::GetEmpty();
    const auto& Item = Items[Selected];
    const auto& Kind = Item.Kind;
    const auto& S = State[Selected];
    const auto* Action = TEXT("");
    if (Kind==TEXT("window") && S.Tilt!=INDEX_NONE) Action = TEXT("Sklopiť okno");
    if (Kind==TEXT("blind") && S.Tilt!=INDEX_NONE) Action = TEXT("Natočiť lamely");
    if (Kind==TEXT("light")) Action = TEXT("Zmeniť jas");
    if (Kind==TEXT("tv")) Action = TEXT("Prepnúť program");
    if (Kind==TEXT("boiler")) Action = TEXT("Komfort / útlm");
    if (Kind==TEXT("ladder")) Action = TEXT("Zavrieť poklop");
    if (Kind==TEXT("hood") || Kind==TEXT("hob") || Kind==TEXT("faucet") || Kind==TEXT("shower") || Kind==TEXT("stove"))
        Action = TEXT("Upraviť výkon");
    if (Item.Id==TEXT("TUB-TAP")) Action = TEXT("Ovládať odtok");
    if (Item.Id==TEXT("KITCHEN-OVEN") || Item.Id==TEXT("KITCHEN-DISHWASHER")) Action = TEXT("Spustiť / zastaviť program");
    return FText::FromString(Action);
}
