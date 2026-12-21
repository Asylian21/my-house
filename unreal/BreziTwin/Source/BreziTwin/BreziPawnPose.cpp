#include "BreziPawn.h"
#include "BreziHome.h"
#include "BreziPoseMesh.h"
#include "BreziPosePolicy.h"
#include "BreziCharacterMovementComponent.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

TArray<FBreziPoseTarget> ABreziPawn::GetHomePoseTargets() const
{
    // Contact anchors in workshop-r2 mesh coordinates, centimetres. The two
    // positions on a double bed use the two separate pillow centres.
    TArray<FBreziPoseTarget> Targets;
    const auto Add = [&Targets](const TCHAR* Id, const TCHAR* Kind, const TCHAR* Room, const TCHAR* Label, FVector Surface, double Yaw)
    {
        Targets.Add(FBreziPoseTarget{Id, Kind, Room, Label, Surface, Yaw});
    };
    Add(TEXT("seat-entry"), TEXT("sit"), TEXT("Zádverie"), TEXT("Lavica"), {588,682,47}, 0);
    Add(TEXT("seat-office"), TEXT("sit"), TEXT("Pracovňa"), TEXT("Pracovné kreslo"), {962,640,51}, 180);
    Add(TEXT("seat-reading"), TEXT("sit"), TEXT("Pracovňa"), TEXT("Ušiak s podnožkou"), {1156,515,45}, 168);
    Add(TEXT("seat-108"), TEXT("sit"), TEXT("Izba 1.08"), TEXT("Stolička"), {469,640,33.5}, 90);
    Add(TEXT("seat-109"), TEXT("sit"), TEXT("Izba 1.09"), TEXT("Stolička"), {469,100,33.5}, -90);
    Add(TEXT("seat-sofa-1"), TEXT("sit"), TEXT("Obývačka"), TEXT("Sedačka vľavo"), {980,-462,45}, -90);
    Add(TEXT("seat-sofa-2"), TEXT("sit"), TEXT("Obývačka"), TEXT("Sedačka vpravo"), {1058,-462,45}, -90);
    Add(TEXT("lie-chaise"), TEXT("lie"), TEXT("Obývačka"), TEXT("Ležadlo"), {1147,-537,45}, -90);
    for (int32 I=0; I<6; ++I)
    {
        const FString Id = FString::Printf(TEXT("dining-%d"), I);
        const FString Label = FString::Printf(TEXT("Jedálenská stolička %d"), I+1);
        Add(*Id, TEXT("sit"), TEXT("Jedáleň"), *Label, {I<3 ? 740. : 810., BreziPose::DiningSeatY(I), 50.5}, I<3 ? 0 : 180);
    }
    Add(TEXT("lie-110-a"), TEXT("lie"), TEXT("Spálňa"), TEXT("Posteľ vľavo"), {-293,111,60}, 0);
    Add(TEXT("lie-110-b"), TEXT("lie"), TEXT("Spálňa"), TEXT("Posteľ vpravo"), {-293,200,60}, 0);
    Add(TEXT("lie-108-a"), TEXT("lie"), TEXT("Izba 1.08"), TEXT("Posteľ vľavo"), {48,620,53}, -90);
    Add(TEXT("lie-108-b"), TEXT("lie"), TEXT("Izba 1.08"), TEXT("Posteľ vpravo"), {115,620,53}, -90);
    Add(TEXT("lie-109-a"), TEXT("lie"), TEXT("Izba 1.09"), TEXT("Posteľ vľavo"), {48,120,53}, 90);
    Add(TEXT("lie-109-b"), TEXT("lie"), TEXT("Izba 1.09"), TEXT("Posteľ vpravo"), {115,120,53}, 90);
    Add(TEXT("seat-terrace-1"), TEXT("sit"), TEXT("Terasa"), TEXT("Skladacia stolička vľavo"), {-690,-135,44}, 96.88);
    Add(TEXT("seat-terrace-2"), TEXT("sit"), TEXT("Terasa"), TEXT("Skladacia stolička vpravo"), {-570,-145,44}, 80.83);
    Add(TEXT("seat-lounge-1"), TEXT("sit"), TEXT("Terasa"), TEXT("Pohovka vľavo"), {1095,-969,44}, 90);
    Add(TEXT("seat-lounge-2"), TEXT("sit"), TEXT("Terasa"), TEXT("Pohovka vpravo"), {1175,-969,44}, 90);
    Add(TEXT("lie-lounge"), TEXT("lie"), TEXT("Terasa"), TEXT("Záhradné ležadlo"), {755,-962,38}, -90);
    Add(TEXT("pool-swim"), TEXT("swim"), TEXT("Záhrada"), TEXT("Bazén"), {-346,BreziPose::StairsY,BreziPose::WaterZ}, 0);
    Add(TEXT("shaft-ladder"), TEXT("ladder"), TEXT("Záhrada"), TEXT("Rebrík do šachty"), {BreziPose::HatchX,BreziPose::HatchY,0}, 90);
    return Targets;
}

bool ABreziPawn::BeginHomePose(const FString& Kind, FVector SurfaceCm, double FacingYaw)
{
    if (!IsWalkingMode() || HasHomePose() || !bAvatarReady || !WalkingMovement()->IsMovingOnGround()
        || !CastChecked<UBreziPoseMesh>(GetMesh())->HasPoseRig() || SurfaceCm.ContainsNaN()
        || !FMath::IsFinite(FacingYaw) || FVector::Dist2D(GetActorLocation(), SurfaceCm) > BreziPose::MaxUseDistance) return false;
    const auto Targets = GetHomePoseTargets();
    const auto* Anchor = Targets.FindByPredicate([&](const FBreziPoseTarget& Item)
    {
        return Item.Kind == Kind && Item.SurfaceCm.Equals(SurfaceCm, .1)
            && FMath::Abs(FMath::FindDeltaAngleDegrees(Item.FacingYaw, FacingYaw)) < .1;
    });
    if (!Anchor) return false;
    const bool bStudy = Anchor->Id == TEXT("seat-108") || Anchor->Id == TEXT("seat-109");
    const double H = GetAvatarHeightCm();
    if (Anchor->Id.StartsWith(TEXT("dining-")) || bStudy)
    {
        const int32 Slot = bStudy ? (Anchor->Id == TEXT("seat-108") ? 6 : 7) : FCString::Atoi(*Anchor->Id.Right(1));
        for (auto It = SlidingChairs.CreateConstKeyIterator(Slot); It; ++It)
        {
            if (UStaticMeshComponent* Part = It.Value().Get())
            {
                if (Part->IsVisible() && !Part->GetOwner()->IsHidden())
                    Pose.Chair.Emplace(It.Value(), Part->GetComponentLocation());
            }
        }
        if (Pose.Chair.Num() < (bStudy ? 6 : 9)) { Pose.Chair.Reset(); return false; }
        Pose.ChairTravelCm = bStudy ? BreziPose::StudyChairTravel(H) : BreziPose::ChairTravel(H);
        for (const auto& Piece : Pose.Chair) Piece.Key->SetMobility(EComponentMobility::Movable);
    }
    // Reserve the validated standing capsule for the return. Sitting, lying
    // down and swimming may overlap a walk blocker, never disable that blocker.
    ClearMovementInput();
    ReachAge = 1;
    Pose.Target = *Anchor;
    const bool bBed = Kind == TEXT("lie") && Anchor->Id != TEXT("lie-lounge") && Anchor->Id != TEXT("lie-chaise");
    Pose.CushionBackCm = bBed ? H * .091 : Kind == TEXT("lie") ? H * .058 :
        Anchor->Id.StartsWith(TEXT("seat-lounge-")) ? 11. : Anchor->Id.StartsWith(TEXT("seat-sofa-")) ? 7. : 0.;
    Pose.CushionLiftCm = H * (bBed ? .049 : Kind == TEXT("lie") ? .06 : .094);
    // Shorter legs reach the padded top by sitting further forward.
    if (Anchor->Id == TEXT("seat-reading"))
        Pose.CushionBackCm = -FMath::Clamp(77. - H * .48, 3., 30.);
    Pose.StandEye = Pose.Eye = Camera->GetComponentLocation();
    Pose.Face = Pose.StandYaw = GetActorRotation().Yaw;
    Pose.StandPitch = Camera->GetComponentRotation().Pitch;
    Pose.Pelvis = Pose.StandEye + FVector::UpVector * (.613 * GetAvatarHeightCm() - GetAvatarEyeHeightCm());
    if (Kind == TEXT("sit") || Kind == TEXT("lie")) ChooseFurnitureView();
    UE_LOG(LogTemp, Display, TEXT("BreziPose: enter %s at %s"), *Pose.Target.Id, *SurfaceCm.ToString());
    return true;
}

bool ABreziPawn::EndHomePose()
{
    if (!HasHomePose()) return false;
    if (Pose.bReturning) return true;
    Pose.bReturning = true;
    Pose.StartingYaw = GetActorRotation().Yaw;
    Pose.StartingPitch = Camera->GetComponentRotation().Pitch;
    if (GetHomePose() == TEXT("swim") && Pose.Progress >= 1)
    {
        Pose.SwimStart = Pose.Pelvis;
        Pose.SwimDuration = FVector::Dist2D(Pose.SwimStart, FVector(BreziPose::SwimStartX, BreziPose::StairsY, 0)) / 112.;
    }
    ClearMovementInput();
    return true;
}

void ABreziPawn::SlideChair(double Distance)
{
    if (Pose.Chair.IsEmpty() || Distance == Pose.ChairSlide) return;
    Pose.ChairSlide = Distance;
    const FVector Offset = FRotator(0, Pose.Target.FacingYaw, 0).Vector() * -Distance;
    for (const auto& Piece : Pose.Chair)
        if (UStaticMeshComponent* Part = Piece.Key.Get()) Part->SetWorldLocation(Piece.Value + Offset);
}

void ABreziPawn::ResetHomePose()
{
    ReachAge = 1;
    if (!HasHomePose()) return;
    UE_LOG(LogTemp, Display, TEXT("BreziPose: finish %s"), *Pose.Target.Id);
    SlideChair(0);
    SetActorRotation(FRotator(0, Pose.StandYaw, 0));
    Camera->SetRelativeRotation(FRotator(Pose.StandPitch, 0, 0));
    AvatarFacingYaw = Pose.StandYaw;
    Pose = FBreziPoseState{};
    bHomePoseQA = false;
    ClearMovementInput();
    UpdateWalkingCamera(0);
}

void ABreziPawn::ReachHomeTarget(FVector PositionCm)
{
    if (!IsWalkingMode() || !bAvatarReady || PositionCm.ContainsNaN()) return;
    ReachPoint = PositionCm;
    ReachAge = 0;
}

bool ABreziPawn::IsInPool() const
{
    return Pose.Target.Kind == TEXT("swim") && Pose.Progress > .2;
}

void ABreziPawn::UpdatePose(float DeltaSeconds, FVector Desired)
{
    using namespace BreziPose;
    if (!HasHomePose() || !bNavigating) return;
    const double Dt = FMath::Clamp(double(DeltaSeconds), 0., .08);
    Pose.Time += Dt;
    const bool bSwim = Pose.Target.Kind == TEXT("swim");
    const bool bClimb = Pose.Target.Kind == TEXT("ladder");
    const bool bLie = Pose.Target.Kind == TEXT("lie");
    const bool bReading = Pose.Target.Id == TEXT("seat-reading");
    const bool bPullChair = !Pose.Chair.IsEmpty();
    const double Duration = bSwim ? 3.6 : bClimb ? 3.7 : (bLie || bReading) ? 1.75 : bPullChair ? 1.55 : 1.15;
    if (Pose.SwimReturn < Pose.SwimDuration) Pose.SwimReturn += Dt;
    else Pose.Progress = FMath::Clamp(Pose.Progress + (Pose.bReturning ? -Dt : Dt) / Duration, 0., 1.);
    if (Pose.bReturning && Pose.Progress <= 0.) { ResetHomePose(); return; }
    const double T = Pose.Progress;
    const double H = GetAvatarHeightCm();
    const FVector Up = FVector::UpVector;
    const FVector Stand = Pose.StandEye + Up * (H * .613 - GetAvatarEyeHeightCm());
    const FVector Facing = FRotator(0, Pose.Target.FacingYaw, 0).Vector();
    double Pitch = -8;
    Pose.Face = Pose.StandYaw + FMath::FindDeltaAngleDegrees(Pose.StandYaw, Pose.Target.FacingYaw) * Window(T, 0, .48);
    if (bSwim)
    {
        // Tread elevations come from DOM_01899 through DOM_01902. The turn
        // into a prone position begins only once past the shallowest steps.
        const double StepPhase = FMath::Clamp((T - .2) / .6, 0., 1.);
        const auto StepPoint = Entry(StepPhase);
        const double Walk = Window(T, 0, .2);
        Pose.Step = T >= .2 && T < .88 ? StepPhase : -1;
        Pose.Blend = Window(T, .64, .88);
        const double Glide = Window(T, .72, 1.);
        const FVector Station(SwimStartX, StairsY, WaterZ - .046 * H);
        const FVector Upright(StepPoint.X, StairsY, StepPoint.Z + .613 * H);
        if (T < 1)
        {
            Pose.Pelvis = FMath::Lerp(Stand, Upright, Walk);
            Pose.Pelvis.X = FMath::Lerp(Pose.Pelvis.X, Station.X, Glide);
            Pose.Pelvis.Z = FMath::Lerp(Pose.Pelvis.Z, Station.Z, Pose.Blend);
            Pose.Effort = Pose.Blend;
            Pose.Face = Pose.StandYaw + FMath::FindDeltaAngleDegrees(Pose.StandYaw, 0.) * Walk;
        }
        else
        {
            if (Pose.bReturning)
            {
                const double Alpha = Ease(Pose.SwimReturn / FMath::Max(.001, Pose.SwimDuration));
                Pose.Pelvis = FMath::Lerp(Pose.SwimStart, Station, Alpha);
                Desired = (Station - Pose.SwimStart).GetSafeNormal2D();
            }
            else
            {
                if (bHomePoseQA && Pose.Time < Duration + 1.) Desired = FVector::ForwardVector;
                Pose.SwimVelocity = FMath::Lerp(Pose.SwimVelocity, FVector2D(Desired.X, Desired.Y) * 112., 1. - FMath::Exp(-5. * Dt));
                const SwimLimits Area = Limits(H);
                Pose.Pelvis.X = FMath::Clamp(Pose.Pelvis.X + Pose.SwimVelocity.X * Dt, Area.MinX, Area.MaxX);
                Pose.Pelvis.Y = FMath::Clamp(Pose.Pelvis.Y + Pose.SwimVelocity.Y * Dt, Area.MinY, Area.MaxY);
            }
            const double TargetYaw = Desired.IsNearlyZero() ? GetActorRotation().Yaw : Desired.Rotation().Yaw;
            const double Rest = Pose.bReturning ? Window(Pose.SwimReturn, Pose.SwimDuration - .55, Pose.SwimDuration) : 0.;
            const double Face = TargetYaw + FMath::FindDeltaAngleDegrees(TargetYaw, 0.) * Rest;
            Pose.Face = AvatarFacingYaw + FMath::Clamp(FMath::FindDeltaAngleDegrees(AvatarFacingYaw, Face), -230.*Dt, 230.*Dt);
            Pose.Effort = Pose.bReturning ? 1. : Pose.SwimVelocity.Size() / 112.;
            Pose.Pelvis.Z = Station.Z + (bReducedMotion ? 0. : FMath::Sin(Pose.Stroke) * 1.6);
        }
        Pose.Stroke += Dt * (2.1 + Pose.Effort * 3.4);
        const FVector Swimmer = FRotator(0, Pose.Face, 0).Vector();
        const FVector Eyes = FVector(Pose.Pelvis.X, Pose.Pelvis.Y, WaterZ + 21) + Swimmer * (.197 * H);
        Pose.Eye = FMath::Lerp(Pose.Pelvis + Up * (GetAvatarEyeHeightCm() - H*.613), Eyes, Pose.Blend);
    }
    else if (bClimb)
    {
        Pose.Climb = FMath::Clamp((T - .18) / .68, 0., 1.);
        Pose.Blend = Window(T, .14, .3) * (1.-Window(T, .75, .94));
        const double Descent = Pose.Climb;
        const double HipZ = FMath::Min(.613 * H, 119.);
        const FVector Landing(HatchX, LadderY - 41, DeckZ + HipZ + Descent * (HatchFloorZ - DeckZ));
        Pose.Pelvis = FMath::Lerp(Stand, Landing, Window(T, 0, .18));
        Pose.Pelvis.Y = FMath::Lerp(Pose.Pelvis.Y, HatchY, Window(T, .86, 1));
        Pose.Eye = Pose.Pelvis + Up * FMath::Min(GetAvatarEyeHeightCm() - H*.613, 68.);
        Pitch = -18;
        // After the last rung turn toward the filter controls. Leave the
        // user free to look around once both feet reach the landing.
        const double Turn = Window(T, .86, 1.);
        Pose.Face += 90. * Turn;
        if (!bReducedMotion && T > .86 && T < 1.)
        {
            SetActorRotation(FRotator(0, Pose.Face, 0));
            Camera->SetRelativeRotation(FRotator(-18. - 5. * Turn, 0, 0));
        }
    }
    else
    {
        const double A = bPullChair ? .27 : 0.;
        const double Initial = Window(T, A, .74);
        const double Settle = Window(T, A + .21, 1.);
        Pose.Blend = Settle;
        if (bPullChair) SlideChair(Pose.ChairTravelCm * Window(T, 0, A));
        const FVector Center = Pose.Target.SurfaceCm - Facing * Pose.ChairSlide;
        const FVector Contact = Center + Up * Pose.CushionLiftCm - Facing * Pose.CushionBackCm;
        Pose.Pelvis = FMath::Lerp(Stand, Contact, Initial);
        Pose.Pelvis.Z = FMath::Lerp(Stand.Z, Contact.Z, Settle);
        const FVector Look = bLie ? -Facing * (.225 * H) + Up * (.101 * H)
                                  : bReading ? -Facing * (.064 * H) + Up * (.273 * H)
                                  : -Facing * 3. + Up * (.28 * H);
        Pose.Eye = Pose.Pelvis + FMath::Lerp(Up * (GetAvatarEyeHeightCm() - .613 * H), Look, Settle);
        Pitch = bLie ? 25 : -9;
    }
    if (!bReducedMotion)
    {
        const double A = Window(T, 0, bLie ? .85 : .55);
        if (!Pose.bReturning && A < 1.)
        {
            SetActorRotation(FRotator(0, Pose.StandYaw + FMath::FindDeltaAngleDegrees(Pose.StandYaw, Pose.Target.FacingYaw) * A, 0));
            Camera->SetRelativeRotation(FRotator(FMath::Lerp(Pose.StandPitch, Pitch, A), 0, 0));
        }
        else if (Pose.bReturning && T < .55)
        {
            const double R = Window(T, 0, .55);
            SetActorRotation(FRotator(0, Pose.StandYaw + FMath::FindDeltaAngleDegrees(Pose.StandYaw, Pose.StartingYaw)*R, 0));
            Camera->SetRelativeRotation(FRotator(FMath::Lerp(Pose.StandPitch, Pose.StartingPitch, R), 0, 0));
        }
    }
}

void ABreziPawn::ApplySkeletalTargets(const FVector& Floor, float DeltaSeconds)
{
    using EMode = FBreziPoseFrame::EMode;
    UBreziPoseMesh* Rig = CastChecked<UBreziPoseMesh>(GetMesh());
    FBreziPoseFrame& F = Rig->PoseFrame;
    F.Mode = EMode::Stand;
    F.Step = -1;
    F.Weight = 0;
    F.Floor = Floor.Z;
    F.FootOffset[0] = F.FootOffset[1] = 0;
    if (bNavigating) ReachAge += FMath::Clamp(double(DeltaSeconds), 0., .1);
    F.Reach = BreziPose::HandWeight(ReachAge);
    F.Hand = ReachPoint;
    if (HasHomePose())
    {
        F.Mode = Pose.Target.Kind == TEXT("swim") ? EMode::Swim : Pose.Target.Kind == TEXT("ladder") ? EMode::Ladder
            : Pose.Target.Kind == TEXT("lie") ? EMode::Bed
            : Pose.Target.Id == TEXT("seat-reading") ? EMode::Reading : EMode::Seat;
        F.BackrestDegrees = Pose.Target.Id == TEXT("lie-lounge") ? 31. : Pose.Target.Id == TEXT("lie-chaise") ? 13. : 4.;
        F.Weight = Pose.Blend;
        F.Hips = Pose.Pelvis;
        F.SurfaceZ = Pose.Target.SurfaceCm.Z;
        F.Step = Pose.Step;
        F.Stroke = Pose.Stroke;
        F.Effort = Pose.Effort;
        F.Time = Pose.Time;
        F.Climb = Pose.Climb;
    }
    else if (SmoothedSpeed > 2 && Rig->HasPoseRig())
    {
        // Adjust the planted foot on ramps and thresholds only. Toe swing
        // remains the original walk/run clip on a level floor.
        FCollisionQueryParams Params(SCENE_QUERY_STAT(BreziFootContact), true, this);
        static const FName Feet[] = { TEXT("mixamorig_LeftFoot"), TEXT("mixamorig_RightFoot") };
        for (int I = 0; I < 2; ++I)
        {
            FVector Foot = Rig->GetSocketLocation(Feet[I]);
            const double Lift = Foot.Z - Floor.Z;
            Foot.Z = Floor.Z;
            FHitResult Hit;
            if (GetWorld()->LineTraceSingleByChannel(Hit, Foot + FVector::UpVector * 20., Foot - FVector::UpVector * 20., ECC_Pawn, Params)
                && WalkingMovement()->IsWalkable(Hit))
            {
                const double Contact = 1. - BreziPose::Window(Lift / Rig->GetComponentScale().Z, 12., 23.);
                F.FootOffset[I] = FMath::Clamp(Hit.ImpactPoint.Z - Floor.Z, -8., 10.) * Contact;
                if (FMath::Abs(F.FootOffset[I]) < .2) F.FootOffset[I] = 0;
            }
        }
    }
}

bool ABreziPawn::PlaceForHomeQA(const FString& PoseId, FString& Error)
{
    if (!FParse::Param(FCommandLine::Get(), TEXT("BreziHomeQA")) || !HasViewpoints() || HasHomePose())
    {
        Error = TEXT("Pose probe requires a fresh -BreziHomeQA walk");
        return false;
    }
    const UBreziHome* Home = UBreziHome::FindForWorld(GetWorld());
    if (!Home) { Error = TEXT("Missing home interaction system"); return false; }
    const auto Targets = GetHomePoseTargets();
    const auto* Anchor = Targets.FindByPredicate([&](const FBreziPoseTarget& Target) { return Target.Id == PoseId; });
    if (!Anchor) { Error = TEXT("Missing pose anchor ") + PoseId; return false; }
    TArray<FVector> Probes;
    if (PoseId == TEXT("seat-reading")) Probes.Emplace(1108,597,0);
    if (PoseId == TEXT("seat-entry")) Probes.Emplace(680, 682, 0);
    if (PoseId == TEXT("pool-swim")) Probes.Emplace(-412,-395, 2);
    if (PoseId == TEXT("shaft-ladder")) Probes.Emplace(-246,-665, 2);
    if (PoseId.StartsWith(TEXT("lie-110-"))) Probes.Emplace(-143, Anchor->SurfaceCm.Y, 0);
    for (double Radius : {84., 118., 150., 54., 179.})
        for (int32 I=0; I<12; ++I)
            Probes.Add(Anchor->SurfaceCm + FRotator(0, Anchor->FacingYaw + I * 30, 0).Vector() * Radius);
    SetNavigating(false);
    ExitWalking();
    CameraMode = EBreziCameraMode::Orbit;
    InterruptTransition();
    Camera->SetRelativeLocationAndRotation(FVector::ZeroVector, FRotator::ZeroRotator);
    FVector Aim = Anchor->SurfaceCm;
    if (PoseId == TEXT("seat-reading")) Aim.Z += 25.;
    if (PoseId.StartsWith(TEXT("dining-"))) Aim.Z += 50.;
    for (FVector Candidate : Probes)
    {
        Candidate.Z = GetAvatarEyeHeightCm() + (Anchor->SurfaceCm.Y < -800 || Anchor->Room == TEXT("Záhrada") ? 2. : 0.);
        // Use the same visibility rules as the physical interaction. In
        // particular a bed's invisible navigation hull surrounds the pillow.
        if (!Home->HasLineOfSight(Candidate, Aim)) continue;
        SetActorLocationAndRotation(Candidate, (Aim-Candidate).Rotation(), false, nullptr, ETeleportType::TeleportPhysics);
        // Use the ordinary floor probe and capsule-clearance rules. This probe
        // does not change walls, blocker flags, activation range or visibility.
        if (!EnterWalking()) continue;
        SetNavigating(true);
        bHomePoseQA = true;
        return true;
    }
    Error = FString::Printf(TEXT("No walkable visible QA approach for %s (%s)"), *PoseId, *EntryQueryStatus);
    return false;
}

bool ABreziPawn::ValidateHomePose(FString& Error) const
{
    const auto Fail = [&](const TCHAR* Why)
    {
        Error = Pose.Target.Id + TEXT(": ") + Why;
        return false;
    };
    if (!IsHomePoseSettled()) return Fail(TEXT("pose not settled"));
    const UBreziPoseMesh* Rig = CastChecked<UBreziPoseMesh>(GetMesh());
    if (!Rig->IsRegistered() || !Rig->GetSkeletalMeshAsset() || Rig->AdjustedFrames <= 0 ||
        Rig->Bounds.SphereRadius <= 0 || !FMath::IsFinite(Rig->Bounds.SphereRadius))
        return Fail(TEXT("skeletal mesh or evaluated pose missing"));
    if (!WalkingMovement()->IsMovingOnGround() || !WalkingMovement()->CurrentFloor.IsWalkableFloor() ||
        !GetCapsuleComponent()->IsCollisionEnabled() || FVector::Dist2D(Pose.StandEye, GetActorLocation()) > .5)
        return Fail(TEXT("grounded return point changed"));
    const FVector Hip = Rig->GetSocketLocation(TEXT("mixamorig_Hips"));
    const FVector Head = Rig->GetSocketLocation(TEXT("mixamorig_Head"));
    const FVector Foot = Rig->GetSocketLocation(TEXT("mixamorig_LeftFoot"));
    const FVector Knee = Rig->GetSocketLocation(TEXT("mixamorig_LeftLeg"));
    const FVector Hand = Rig->GetSocketLocation(TEXT("mixamorig_RightHand"));
    for (const FVector& Bone : {Hip, Head, Foot, Knee, Hand})
        if (Bone.ContainsNaN() || !Rig->Bounds.GetBox().IsInsideOrOn(Bone)) return Fail(TEXT("bone outside finite render bounds"));
    if (FVector::Dist(Pose.Pelvis, Hip) > 4.) return Fail(TEXT("evaluated hip does not follow contact point"));
    if (FVector::Dist(Camera->GetComponentLocation(), Pose.Eye) > 4.) return Fail(TEXT("physical camera not following eyes"));
    const double H = GetAvatarHeightCm();
    if (Pose.Target.Kind == TEXT("sit"))
    {
        if (Head.Z <= Hip.Z + H * .12 || Foot.Z >= Hip.Z || FVector::Dist2D(Knee, Hip) < H * .11)
            return Fail(TEXT("sitting limbs did not bend"));
        if (Pose.Target.Id == TEXT("seat-reading"))
        {
            const FRotator Facing(0, Pose.Target.FacingYaw, 0);
            const double Scale = Rig->GetComponentScale().Z;
            for (const TCHAR* Side : {TEXT("Left"),TEXT("Right")})
            {
                const FString Prefix = FString(TEXT("mixamorig_")) + Side;
                const FVector Ankle = Rig->GetSocketLocation(FName(*(Prefix + TEXT("Foot"))));
                const FVector Toe = Rig->GetSocketLocation(FName(*(Prefix + TEXT("ToeBase"))));
                const FVector OnPad = Facing.UnrotateVector(Ankle - FBreziPoseFrame::Ottoman());
                if (Ankle.ContainsNaN() || Toe.ContainsNaN() || FMath::Abs(OnPad.X) > 18. ||
                    FMath::Abs(OnPad.Y) > 21. || FMath::Abs(OnPad.Z - FBreziPoseFrame::HeelOffsetCm * Scale) > 1. ||
                    Toe.Z < Ankle.Z + 5. * Scale || FVector::DotProduct(Toe - Ankle, Facing.Vector()) <= 0.)
                    return Fail(TEXT("reading chair heel or toe outside ottoman pose"));
            }
        }
        if (Pose.ChairTravelCm > 0)
        {
            const bool bStudy = Pose.Target.Id.StartsWith(TEXT("seat-"));
            if (Pose.Chair.Num() < (bStudy ? 6 : 9)) return Fail(TEXT("incomplete chair"));
            for (const auto& Piece : Pose.Chair)
                if (!Piece.Key.IsValid() || FMath::Abs(FVector::Dist(Piece.Key->GetComponentLocation(), Piece.Value)-Pose.ChairTravelCm) > .05)
                    return Fail(TEXT("chair not pulled out"));
            if (bStudy)
            {
                const FVector Front = FRotator(0, Pose.Target.FacingYaw, 0).Vector();
                for (const auto& Joint : {Knee, Rig->GetSocketLocation(TEXT("mixamorig_RightLeg"))})
                    if (FVector::DotProduct(Joint - Pose.Target.SurfaceCm, Front) + .061 * H >= 34.6)
                        return Fail(TEXT("knee overlaps study desk"));
            }
        }
    }
    else if (Pose.Target.Kind == TEXT("lie"))
    {
        if (FVector::Dist2D(Head, Foot) < H * .59 || FMath::Abs(Head.Z - Foot.Z) > H * .32)
            return Fail(TEXT("lying pose not horizontal"));
    }
    else if (Pose.Target.Kind == TEXT("swim"))
    {
        const auto Area = BreziPose::Limits(H);
        if (!IsInPool() || Pose.Eye.Z <= BreziPose::WaterZ || Hip.Z >= BreziPose::WaterZ ||
            !FMath::IsWithinInclusive(Hip.X, Area.MinX, Area.MaxX) || !FMath::IsWithinInclusive(Hip.Y, Area.MinY, Area.MaxY)
            || FVector::Dist2D(Head, Foot) < H * .26)
            return Fail(TEXT("swim body or water contact invalid"));
        if (bHomePoseQA && Hip.X <= BreziPose::SwimStartX + 30.) return Fail(TEXT("no forward swim displacement"));
    }
    else if (Pose.Target.Kind == TEXT("ladder"))
    {
        if (Head.Z >= -12. || Foot.Z <= BreziPose::HatchFloorZ - 2 || Foot.Z > BreziPose::HatchFloorZ + 30 ||
            FMath::Abs(Hip.X - BreziPose::HatchX) > 1 || FMath::Abs(Hip.Y - BreziPose::HatchY) > 1)
            return Fail(TEXT("ladder landing outside service shaft"));
    }
    return true;
}
