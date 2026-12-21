#include "BreziPawn.h"
#include "BreziAvatarPolicy.h"
#include "BreziPoseMesh.h"
#include "BreziPosePolicy.h"
#include "Animation/AnimSingleNodeInstance.h"
#include "Animation/BlendSpace1D.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/PrimitiveComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

void ABreziPawn::InitializeAvatar()
{
    // Navigation hulls can deliberately extend far above visible furniture.
    // Ignore only the authored, hidden source proxies in CAMERA queries. Their
    // Pawn collision profile and every visible mesh remain untouched.
    CameraNavigationProxies.Empty();
    SlidingChairs.Empty();
    for (TActorIterator<AActor> It(GetWorld()); It; ++It)
    {
        // The shipping mesh names survive cooking even when editor-only
        // actor labels do not. Cache matching parts once for chair pull-out.
        if (UStaticMeshComponent* Part = Cast<UStaticMeshComponent>(It->GetRootComponent()))
        {
            if (Part->IsVisible() && !It->IsHidden() && Part->GetStaticMesh())
            {
                const FString Suffix = Part->GetStaticMesh()->GetName().Right(9);
                if (Suffix.StartsWith(TEXT("DOM_")))
                {
                    const int32 Number = FCString::Atoi(*Suffix.Right(5));
                    int32 Slot = INDEX_NONE;
                    if (Number >= 1466 && Number < 1520) Slot = (Number - 1466) / 9;
                    else if (Number >= 1294 && Number <= 1299) Slot = 6;
                    else if (Number >= 1227 && Number <= 1232) Slot = 7;
                    if (Slot != INDEX_NONE && Part->GetCollisionEnabled() == ECollisionEnabled::NoCollision)
                        SlidingChairs.Add(Slot, TWeakObjectPtr<UStaticMeshComponent>(Part));
                }
            }
        }
        if (!It->ActorHasTag(TEXT("BreziHiddenCollision"))) continue;
        TInlineComponentArray<UPrimitiveComponent*> Components(*It);
        for (UPrimitiveComponent* Component : Components)
        {
            bool bSourceObject = false, bSource = false;
            for (const FName& Tag : Component->ComponentTags)
            {
                const FString Value = Tag.ToString();
                if (Value.StartsWith(TEXT("BreziSourceObjectId=COLL_")) && Value.Len() > 25 && It->ActorHasTag(Tag)) bSourceObject = true;
                if (Value.StartsWith(TEXT("BreziSourceId=")) && Value.Len() > 14 && It->ActorHasTag(Tag)) bSource = true;
            }
            if (BreziAvatar::IsNavigationProxy(true, Component->ComponentHasTag(TEXT("BreziHiddenCollision")),
                It->IsHidden() && Component->bHiddenInGame && !Component->IsVisible(), bSourceObject, bSource,
                Component->ComponentHasTag(TEXT("BreziWalkSurface")))) CameraNavigationProxies.Add(Component);
        }
    }
    bThirdPersonPreferred = !FParse::Param(FCommandLine::Get(), TEXT("BreziFirstPerson"));
    USkeletalMesh* Mesh = LoadObject<USkeletalMesh>(nullptr, TEXT("/Game/Brezi/Avatar/Michelle/SK_Michelle.SK_Michelle"));
    AvatarLocomotion = LoadObject<UBlendSpace1D>(nullptr, TEXT("/Game/Brezi/Avatar/Michelle/BS_Locomotion.BS_Locomotion"));
    if (!Mesh || !AvatarLocomotion || Mesh->GetSkeleton() != AvatarLocomotion->GetSkeleton())
    {
        AvatarStatus = TEXT("source-rig-or-locomotion-asset-missing");
        UE_LOG(LogTemp, Warning, TEXT("BreziAvatar: %s; physical walking remains available"), *AvatarStatus);
        return;
    }
    const FBoxSphereBounds Bounds = Mesh->GetBounds();
    const double Height = Bounds.BoxExtent.Z * 2;
    if (!FMath::IsFinite(Height) || Height < 80 || Height > 250)
    {
        AvatarStatus = TEXT("imported-rig-height-invalid");
        return;
    }
    const double Scale = GetAvatarHeightCm() / Height;
    AvatarFloorOffsetCm = -(Bounds.Origin.Z - Bounds.BoxExtent.Z) * Scale;
    GetMesh()->SetSkeletalMeshAsset(Mesh);
    if (!CastChecked<UBreziPoseMesh>(GetMesh())->HasPoseRig())
        UE_LOG(LogTemp, Warning, TEXT("BreziPose: standing locomotion only"));
    GetMesh()->SetRelativeScale3D(FVector(Scale));
    GetMesh()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    GetMesh()->SetGenerateOverlapEvents(false);
    GetMesh()->SetCanEverAffectNavigation(false);
    GetMesh()->SetCastShadow(true);
    GetMesh()->SetCastHiddenShadow(false);
    GetMesh()->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones;
    GetMesh()->SetAnimationMode(EAnimationMode::AnimationSingleNode);
    GetMesh()->PlayAnimation(AvatarLocomotion, true);
    AvatarMaterial = GetMesh()->CreateDynamicMaterialInstance(0);
    bAvatarReady = true;
    AvatarStatus = TEXT("source-skeletal-rig-and-three-clips-ready");
    UE_LOG(LogTemp, Display, TEXT("BreziAvatar: Michelle ready importedHeightCm=%.3f visualHeightCm=%.3f scale=%.6f collision=disabled"), Height, GetAvatarHeightCm(), Scale);
}

void ABreziPawn::ResizeAvatarMesh()
{
    if (!bAvatarReady || !GetMesh()->GetSkeletalMeshAsset()) return;
    const FBoxSphereBounds Bounds = GetMesh()->GetSkeletalMeshAsset()->GetBounds();
    const double Scale = GetAvatarHeightCm() / (Bounds.BoxExtent.Z * 2);
    AvatarFloorOffsetCm = -(Bounds.Origin.Z - Bounds.BoxExtent.Z) * Scale;
    GetMesh()->SetRelativeScale3D(FVector(Scale));
}

UCameraComponent* ABreziPawn::GetPresentationCamera() const
{
    return AvatarCamera && AvatarCamera->IsActive() ? AvatarCamera : Camera;
}

FVector ABreziPawn::GetPawnViewLocation() const
{
    return Camera ? Camera->GetComponentLocation() : Super::GetPawnViewLocation();
}

void ABreziPawn::GetInteractionView(FVector& Eye, FRotator& Look) const
{
    Eye = Camera->GetComponentLocation();
    Look = GetPresentationCamera()->GetComponentRotation();
}

void ABreziPawn::SetMouseLookEnabled(bool bEnabled)
{
    bMouseLookEnabled = bEnabled;
    LookInput = FVector2D::ZeroVector;
}

void ABreziPawn::ZoomCamera(float SignedSteps)
{
    if (!IsWalkingMode()) { Zoom(SignedSteps); return; }
    if (!FMath::IsFinite(SignedSteps) || SignedSteps == 0) return;
    if (!bThirdPersonPreferred && SignedSteps < 0)
    {
        bThirdPersonPreferred = true;
        DesiredBoomCm = ZoomBoomCm = EffectiveBoomCm = 0;
    }
    DesiredBoomCm = BreziAvatar::ZoomDistance(DesiredBoomCm, SignedSteps);
    if (bReducedMotion) UpdateAvatarCamera(0);
}

void ABreziPawn::TogglePersonCamera()
{
    bThirdPersonPreferred = !bThirdPersonPreferred;
    if (bThirdPersonPreferred && DesiredBoomCm < 65) DesiredBoomCm = BreziAvatar::DefaultBoomCm;
    UpdateAvatarCamera(0);
}

void ABreziPawn::RecenterCamera()
{
    if (!IsWalkingMode()) return;
    if (bAvatarReady) SetActorRotation(FRotator(0, AvatarFacingYaw, 0));
    Camera->SetRelativeRotation(FRotator::ZeroRotator);
    LookInput = FVector2D::ZeroVector;
    UpdateAvatarCamera(0);
}

void ABreziPawn::TurnFromScreen(float DeltaDegrees)
{
    if ((!IsWalkingMode() && !IsFlightMode()) || !FMath::IsFinite(DeltaDegrees)) return;
    if (IsFlightMode())
    {
        FRotator Look = GetActorRotation();
        Look.Yaw += DeltaDegrees;
        SetActorRotation(Look);
        return;
    }
    const double Yaw = GetActorRotation().Yaw + FMath::Clamp(DeltaDegrees, -180.0f, 180.0f);
    SetActorRotation(FRotator(0, Yaw, 0));
}

void ABreziPawn::ChooseFurnitureView()
{
    // Sample both sides of the final seated/reclined posture once. Prefer a
    // three-quarter view with room for the legs, away from the backrest,
    // monitor or headboard. The regular swept boom still guards every frame.
    const bool bLie = Pose.Target.Kind == TEXT("lie");
    const bool bReading = Pose.Target.Id == TEXT("seat-reading");
    const bool bDesk = Pose.Target.Id == TEXT("seat-office") || Pose.Target.Id == TEXT("seat-108")
        || Pose.Target.Id == TEXT("seat-109");
    const double H = GetAvatarHeightCm();
    const FVector Facing = FRotator(0, Pose.Target.FacingYaw, 0).Vector();
    const FVector Eye = Pose.Target.SurfaceCm - Facing * (Pose.ChairTravelCm + Pose.CushionBackCm
        + (bLie ? .225 * H : bReading ? .064 * H : 3.))
        + FVector::UpVector * (Pose.CushionLiftCm + (bLie ? .101 : bReading ? .273 : .28) * H);
    const double Preferred = bReading ? 39. : bDesk ? 90. : bLie ? 56. : !Pose.Chair.IsEmpty() ? 75. : 48.;
    const double Elevation = bReading ? 1. : bLie ? 35. : bDesk || !Pose.Chair.IsEmpty() ? 25. : 15.;
    FCollisionQueryParams Params(SCENE_QUERY_STAT(BreziFurnitureView), true, this);
    Params.AddIgnoredComponents(CameraNavigationProxies);
    double Best = -1.e6;
    for (double Angle : {Preferred, 34., 71., 95., 116., 12.})
    for (double Sign : {1., -1.})
    for (double Pitch : {Elevation, Elevation + 16.})
    {
        const double Yaw = Pose.Target.FacingYaw + Angle * Sign;
        const FVector Axis = FRotator(Pitch, Yaw, 0).Vector();
        FHitResult Hit;
        const bool bHit = GetWorld()->SweepSingleByChannel(Hit, Eye, Eye + Axis * 265., FQuat::Identity,
            ECC_Camera, FCollisionShape::MakeSphere(10.f), Params);
        const double Room = bHit ? Hit.Distance - BreziAvatar::CollisionPaddingCm : 265.;
        const double Score = FMath::Min(Room, bLie ? 255. : 220.) - FMath::Abs(Angle - Preferred) * .53
            - (Pitch - Elevation) * .65 - FMath::Abs(FMath::FindDeltaAngleDegrees(Pose.StandYaw + 180., Yaw)) * .055;
        if (Score > Best)
        {
            Best = Score;
            Pose.ViewYaw = Yaw;
            Pose.ViewElevation = Pitch;
        }
    }
}

void ABreziPawn::UpdateAvatarCamera(float DeltaSeconds)
{
    if (!IsWalkingMode()) return;
    const FVector StandingEye = HasHomePose() ? Pose.StandEye : Camera->GetComponentLocation();
    if (HasHomePose()) Camera->SetWorldLocation(Pose.Eye);
    const FVector Eye = Camera->GetComponentLocation();
    const FRotator Look = Camera->GetComponentRotation();
    const FVector Velocity = GetVelocity();
    if (bAvatarReady)
    {
        GetMesh()->SetCastHiddenShadow(true);
        GetMesh()->SetComponentTickEnabled(true);
        const double TargetYaw = Velocity.SizeSquared2D() > 9 ? Velocity.Rotation().Yaw : GetActorRotation().Yaw;
        const double Blend = DeltaSeconds > 0 ? 1 - FMath::Exp(-FMath::Min(DeltaSeconds, 0.1f) / 0.075f) : 1;
        AvatarFacingYaw = HasHomePose() ? Pose.Face : AvatarFacingYaw + FMath::FindDeltaAngleDegrees(AvatarFacingYaw, TargetYaw) * Blend;
        SmoothedSpeed = HasHomePose() ? 0 : FMath::Lerp(SmoothedSpeed, Velocity.Size2D(), Blend);
        // glTF +Z forward becomes Unreal +Y. This visual offset has no effect on the capsule.
        GetMesh()->SetWorldRotation(FRotator(0, AvatarFacingYaw - 90, 0));
        const FVector Floor = StandingEye - FVector::UpVector * WalkingContract.EyeHeightCm;
        const FVector Feet = HasHomePose() ? Pose.Pelvis - FVector::UpVector * (.613 * GetAvatarHeightCm()) : Floor;
        GetMesh()->SetWorldLocation(Feet + FVector::UpVector * AvatarFloorOffsetCm);
        ApplySkeletalTargets(Floor, DeltaSeconds);
        if (UAnimSingleNodeInstance* Animation = GetMesh()->GetSingleNodeInstance())
        {
            const double Gait = Pose.Step >= 0 ? 88 * (1.-Pose.Blend) : SmoothedSpeed;
            Animation->SetBlendSpacePosition(FVector(Gait, 0, 0));
            Animation->SetPlayRate(FMath::Lerp(1., FMath::Clamp(166.4 / GetAvatarHeightCm(), .78, 1.26),
                FMath::Clamp(Gait / 100., 0., 1.)));
            ++AvatarAnimatedSamples;
        }
    }
    const bool bUseBoom = bThirdPersonPreferred && bAvatarReady;
    Camera->SetActive(!bUseBoom);
    AvatarCamera->SetActive(bUseBoom);
    if (!bUseBoom)
    {
        bAvatarVisibilityTarget = false;
        AvatarOpacity = 0;
        GetMesh()->SetVisibility(false);
        if (AvatarMaterial) AvatarMaterial->SetScalarParameterValue(TEXT("AvatarOpacity"), 0);
        return;
    }
    ZoomBoomCm = BreziAvatar::SmoothDistance(ZoomBoomCm, DesiredBoomCm, DeltaSeconds, bReducedMotion);
    const double ShoulderBlend = FMath::Clamp(ZoomBoomCm / 130.0, 0.0, 1.0);
    const double Space = FMath::Clamp(EffectiveBoomCm / 210., .25, 1.);
    const double ShoulderTarget = (HasHomePose() ? 18. : 28.) * Space;
    ShoulderOffset = BreziAvatar::SmoothDistance(ShoulderOffset, ShoulderTarget, DeltaSeconds, bReducedMotion);
    const FVector Right = FRotationMatrix(Look).GetUnitAxis(EAxis::Y);
    FVector Offset = -Look.Vector() * ZoomBoomCm + Right * (ShoulderOffset * ShoulderBlend)
        + FVector(0, 0, -20 * ShoulderBlend);
    // The dining shades (DOM_01521 and DOM_01524, radius 24 cm) are visual
    // meshes without walk collision. A regular sphere sweep can miss them
    // while their projected edges still cover the avatar. Test the unmodified
    // lens, so a successful correction cannot oscillate on subsequent frames.
    FVector Clearance = FVector::ZeroVector;
    if (!HasHomePose() && ZoomBoomCm > 145.)
    {
        double Amount = 0.;
        for (const double Y : {BreziPose::DiningCenterY + 50., BreziPose::DiningCenterY - 50.})
        {
            const FVector ToShade = FVector(775., Y, 207.) - (Eye + Offset);
            if (ToShade.SizeSquared() > FMath::Square(235.)) continue;
            const double Depth = FVector::DotProduct(ToShade, Look.Vector());
            const double Side = FVector::DotProduct(ToShade, Right);
            const double Height = FVector::DotProduct(ToShade, FRotationMatrix(Look).GetUnitAxis(EAxis::Z));
            const double Near = BreziPose::Window(Depth, -50., -10.) * (1.-BreziPose::Window(Depth, 87., 170.));
            const double Across = 1.-BreziPose::Window(FMath::Abs(Side + 16.), 24., 96.);
            const double Vertical = 1.-BreziPose::Window(FMath::Abs(Height), 36., 95.);
            Amount = FMath::Max(Amount, Near * Across * Vertical);
        }
        Clearance = (Right * 60. + Look.Vector() * 28.) * (Amount * BreziPose::Window(ZoomBoomCm, 145., 225.));
        Offset += Clearance;
    }
    if (IsInPool()) Offset.Z = FMath::Max(Offset.Z, 8. + 124. * ShoulderBlend - Eye.Z);
    const bool bService = Pose.Target.Kind == TEXT("ladder") && Pose.Progress >= .86;
    if (bService) Offset.Z = FMath::Min(Offset.Z, -29. - Eye.Z);
    const bool bLie = Pose.Target.Kind == TEXT("lie");
    const bool bFurniture = bLie || Pose.Target.Kind == TEXT("sit");
    const double Frame = bFurniture ? BreziPose::Window(Pose.Progress, .05, .86) : 0.;
    if (Frame > 0)
    {
        // Orbit from the approach angle without inheriting the avatar's
        // automatic turn. Look input can still rotate the shot afterwards.
        const double Start = Pose.StandYaw + 180.;
        const double Turn = bReducedMotion ? 0. : BreziPose::Window(Pose.Progress, 0., bLie ? .85 : .55);
        const double AutoYaw = Pose.StandYaw + FMath::FindDeltaAngleDegrees(Pose.StandYaw, Pose.Target.FacingYaw) * Turn;
        const double AutoPitch = FMath::Lerp(Pose.StandPitch, bLie ? 25. : -9., Turn);
        const double Yaw = Start + FMath::FindDeltaAngleDegrees(Start, Pose.ViewYaw) * Frame
            + FMath::FindDeltaAngleDegrees(AutoYaw, Look.Yaw);
        const double Pitch = FMath::Clamp(FMath::Lerp(-Pose.StandPitch, Pose.ViewElevation, Frame)
            + AutoPitch - Look.Pitch, -55., 75.);
        // Keep the taller avatar's head and both feet in frame at the ottoman.
        const double SeatDistance = Pose.Target.Id == TEXT("seat-reading") ? 1. : .84;
        const double Length = ZoomBoomCm * FMath::Lerp(1., bLie ? 1. : SeatDistance, Frame);
        Offset = FRotator(Pitch, Yaw, 0).Vector() * Length
            + FRotationMatrix(Look).GetUnitAxis(EAxis::Y) * (ShoulderOffset * ShoulderBlend * (1.-Frame))
            - FVector::UpVector * (20. * ShoulderBlend * (1.-Frame));
    }
    const double RequestedDistance = Offset.Size();
    double Limit = RequestedDistance;
    FHitResult Hit;
    FCollisionQueryParams Params(SCENE_QUERY_STAT(BreziAvatarCamera), true, this);
    Params.AddIgnoredComponents(CameraNavigationProxies);
    BoomObstacleId.Empty();
    bBoomOccluded = GetWorld()->SweepSingleByChannel(Hit, Eye, Eye + Offset, FQuat::Identity,
        ECC_Camera, FCollisionShape::MakeSphere(FMath::Lerp(BreziAvatar::ProbeRadiusCm, 10., Frame)), Params);
    if (bBoomOccluded)
    {
        Limit = Hit.bStartPenetrating ? 0 : FMath::Max(0.0, Hit.Distance - BreziAvatar::CollisionPaddingCm);
        BoomObstacleId = FBreziWalkingContract::ObjectId(Hit.GetComponent());
        ++BoomOccludedSamples;
    }
    ++BoomSamples;
    LastBoomLimitCm = Limit;
    EffectiveBoomCm = BreziAvatar::SafeBoom(EffectiveBoomCm, RequestedDistance, Limit, DeltaSeconds, bReducedMotion);
    const FVector Lens = Eye + Offset.GetSafeNormal() * EffectiveBoomCm;
    FRotator LensLook = Look;
    if (!Clearance.IsNearlyZero() && RequestedDistance > 0.)
    {
        // Retain the centre ray's original point on the kitchen frontage,
        // 260 cm past the player. The physical eye still governs reach and
        // visibility, and the final, swept camera ray drives the crosshair.
        const double Fraction = EffectiveBoomCm / RequestedDistance;
        const FVector Aim = Look.Vector() * (260. + ZoomBoomCm * Fraction) - Clearance * Fraction;
        LensLook = Aim.Rotation();
    }
    if (HasHomePose() && EffectiveBoomCm > 1)
    {
        // Follow the character from above water and when reclining. Keep
        // the eye direction independent so the first-person view can turn.
        const FVector Aim = Eye + Look.Vector() * (IsInPool() ? 25. : 35.);
        LensLook = FQuat::Slerp(Look.Quaternion(), (Aim - Lens).Rotation().Quaternion(),
            FMath::Clamp(EffectiveBoomCm / 155., 0., 1.) * FMath::Clamp(Pose.Progress * 4., 0., 1.)).Rotator();
        if (Frame > 0.)
        {
            const FVector Front = FRotator(0, Pose.Face, 0).Vector();
            const bool bReading = Pose.Target.Id == TEXT("seat-reading");
            const FVector Center = Pose.Pelvis + Front * (bReading ? 33. : bLie ? 17. : 12.)
                + FVector::UpVector * (bLie ? 4. : 9.);
            LensLook = FQuat::Slerp(LensLook.Quaternion(), (Center-Lens).Rotation().Quaternion(),
                Frame * BreziPose::Window(EffectiveBoomCm, 45., 98.)).Rotator();
        }
    }
    AvatarCamera->SetWorldLocationAndRotation(Lens, LensLook);
    // Day/night and image-quality policy still has one authoritative lens. Copy
    // its current composed camera settings to the active presentation lens.
    AvatarCamera->FieldOfView = Camera->FieldOfView;
    AvatarCamera->PostProcessSettings = Camera->PostProcessSettings;
    AvatarCamera->PostProcessBlendWeight = Camera->PostProcessBlendWeight;
    const double ViewScale = bService ? 1.65 : 1. + Frame * .6;
    bAvatarVisibilityTarget = BreziAvatar::AvatarVisibilityTarget(EffectiveBoomCm * ViewScale, bAvatarVisibilityTarget);
    AvatarOpacity = BreziAvatar::StepAvatarOpacity(AvatarOpacity, bAvatarVisibilityTarget, DeltaSeconds, bReducedMotion,
        EffectiveBoomCm <= BreziAvatar::FirstPersonCm);
    GetMesh()->SetVisibility(AvatarOpacity > 0.001);
    if (AvatarMaterial) AvatarMaterial->SetScalarParameterValue(TEXT("AvatarOpacity"), AvatarOpacity);
}
