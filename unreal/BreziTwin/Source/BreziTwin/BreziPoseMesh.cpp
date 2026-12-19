#include "BreziPoseMesh.h"
#include "BreziPosePolicy.h"
#include "Engine/SkeletalMesh.h"
#include "ReferenceSkeleton.h"

bool UBreziPoseMesh::HasPoseRig()
{
    USkeletalMesh* Asset = GetSkeletalMeshAsset();
    if (!Asset) return false;
    if (Rig.Asset.Get() == Asset) return Rig.bValid;
    Rig.Asset = Asset;
    Rig.bValid = true;
    const auto Find = [this](const FString& Suffix)
    {
        const int32 Index = GetBoneIndex(FName(*(TEXT("mixamorig_") + Suffix)));
        Rig.bValid &= Index != INDEX_NONE;
        return Index;
    };
    Rig.Hips = Find(TEXT("Hips"));
    Rig.Spine = Find(TEXT("Spine"));
    Rig.Neck = Find(TEXT("Neck"));
    Rig.Head = Find(TEXT("Head"));
    for (int32 I = 0; I < 2; ++I)
    {
        const FString Side = I ? TEXT("Right") : TEXT("Left");
        Rig.Arms[I] = { Find(Side + TEXT("Arm")), Find(Side + TEXT("ForeArm")),
                        Find(Side + TEXT("Hand")), Find(Side + TEXT("HandMiddle1")) };
        Rig.Legs[I] = { Find(Side + TEXT("UpLeg")), Find(Side + TEXT("Leg")),
                        Find(Side + TEXT("Foot")), Find(Side + TEXT("ToeBase")) };
    }
    const FReferenceSkeleton& Skeleton = Asset->GetRefSkeleton();
    Rig.Branch.Empty();
    Rig.Branch.SetNum(Skeleton.GetNum());
    for (int32 Bone = 0; Bone < Skeleton.GetNum(); ++Bone)
        for (int32 Parent = Bone; Parent != INDEX_NONE; Parent = Skeleton.GetParentIndex(Parent))
            Rig.Branch[Parent].Add(Bone);
    if (!Rig.bValid) UE_LOG(LogTemp, Error, TEXT("BreziPose: Michelle's locomotion skeleton is incomplete."));
    return Rig.bValid;
}

void UBreziPoseMesh::FinalizeBoneTransform()
{
    // Do not touch the pose in the parallel animation task, nor a previously
    // completed pose. Finalize runs on the game thread before buffer swap.
    if (bNeedToFlipSpaceBaseBuffers && IsInGameThread() && HasPoseRig()
        && GetEditableComponentSpaceTransforms().Num() == Rig.Branch.Num())
    {
        TArray<FTransform>& Evaluated = GetEditableComponentSpaceTransforms();
        ApplyTargets(Evaluated);
        ContactBounds.Init();
        if (PoseFrame.Mode != FBreziPoseFrame::EMode::Stand || PoseFrame.Reach > 0)
        {
            for (const FTransform& Bone : Evaluated) ContactBounds += Bone.GetLocation();
            ContactBounds = ContactBounds.ExpandBy(16.);
        }
    }
    Super::FinalizeBoneTransform();
}

FBoxSphereBounds UBreziPoseMesh::CalcBounds(const FTransform& LocalToWorld) const
{
    // The source mesh intentionally has no physics bodies. Its narrow bind
    // pose box does not include prone legs, bent knees or outstretched hands.
    const FBoxSphereBounds Base = Super::CalcBounds(LocalToWorld);
    return ContactBounds.IsValid ? Base + FBoxSphereBounds(ContactBounds).TransformBy(LocalToWorld) : Base;
}

void UBreziPoseMesh::ApplyTargets(TArray<FTransform>& Bones)
{
    using EMode = FBreziPoseFrame::EMode;
    const FBreziPoseFrame& F = PoseFrame;
    if (F.Mode == EMode::Stand && F.Reach <= 0. && F.FootOffset[0] == 0. && F.FootOffset[1] == 0.) return;

    // Solve in Michelle's mesh space (+Y forward, +X left, +Z up). Rotating
    // a branch rotates every child as a rigid unit, preserving wrist and toe
    // articulation and the bone lengths of the user's chosen avatar height.
    const FTransform MeshToWorld = GetComponentTransform();
    const double Scale = FMath::Max(.01, MeshToWorld.GetScale3D().Z);
    const auto Pos = [&Bones](int32 Bone) { return Bones[Bone].GetLocation(); };
    const auto Turn = [&](int32 Bone, const FQuat& Q)
    {
        const FVector Origin = Pos(Bone);
        for (int32 Child : Rig.Branch[Bone])
        {
            FTransform& T = Bones[Child];
            T.SetLocation(Origin + Q.RotateVector(T.GetLocation() - Origin));
            T.SetRotation((Q * T.GetRotation()).GetNormalized());
        }
    };
    const auto Tilt = [&](int32 Bone, double Degrees)
    {
        Turn(Bone, FQuat(FVector::ForwardVector, FMath::DegreesToRadians(Degrees)));
    };
    const auto Aim = [&](int32 From, int32 Child, FVector Direction, double Strength)
    {
        const FVector Old = Pos(Child) - Pos(From);
        if (Old.IsNearlyZero() || Direction.IsNearlyZero()) return;
        const FQuat Diff = FQuat::FindBetweenVectors(Old, Direction);
        Turn(From, FQuat::Slerp(FQuat::Identity, Diff, Strength).GetNormalized());
    };
    const auto IK = [&](const FLimb& Limb, FVector To, FVector Pole, double Weight, FVector Fingers)
    {
        if (Weight < .0001) return;
        const FVector Root = Pos(Limb.Upper);
        const FVector Target = FMath::Lerp(Pos(Limb.End), To, Weight);
        const FVector AimVector = (Target - Root).GetSafeNormal();
        const double A = (Pos(Limb.Joint) - Root).Size();
        const double B = (Pos(Limb.Joint) - Pos(Limb.End)).Size();
        if (AimVector.IsNearlyZero() || A < .01 || B < .01) return;
        const BreziPose::Bend Bend = BreziPose::Joint(A, B, (Target - Root).Size());
        const FVector Initial = (Pos(Limb.Joint) - Root).GetSafeNormal();
        Pole = FMath::Lerp(Initial, Pole, Weight);
        FVector Normal = FVector::VectorPlaneProject(Pole, AimVector).GetSafeNormal();
        if (Normal.IsNearlyZero()) Normal = FVector::VectorPlaneProject(FVector::UpVector, AimVector).GetSafeNormal();
        if (Normal.IsNearlyZero()) Normal = FVector::RightVector;
        Aim(Limb.Upper, Limb.Joint, AimVector * Bend.Along + Normal * Bend.Out, 1.);
        Aim(Limb.Joint, Limb.End, Root + AimVector * Bend.Distance - Pos(Limb.Joint), 1.);
        Aim(Limb.End, Limb.Tip, Fingers, Weight);
    };

    const double W = F.Weight;
    if (F.Mode != EMode::Stand)
    {
        const FVector Shift = MeshToWorld.InverseTransformPosition(F.Hips) - Pos(Rig.Hips);
        for (int32 Bone : Rig.Branch[Rig.Hips]) Bones[Bone].AddToTranslation(Shift);
    }
    const FVector Hip = Pos(Rig.Hips);
    const double Breath = FMath::Sin(2.2 * F.Time);
    if (F.Mode == EMode::Bed)
    {
        Tilt(Rig.Hips, 90 * W);
        Tilt(Rig.Spine, -F.BackrestDegrees * W);
        Tilt(Rig.Neck, -10 * W);
    }
    else if (F.Mode == EMode::Seat)
    {
        Tilt(Rig.Spine, (5 + Breath - 24 * (1 - W)) * W);
        Tilt(Rig.Neck, -5 * W);
    }
    else if (F.Mode == EMode::Reading)
    {
        // The idle clip stands with one hip forward. Square the pelvis to the
        // footstool and unwind the clip's opposite twist through the torso.
        const FVector Across = Pos(Rig.Legs[0].Upper) - Pos(Rig.Legs[1].Upper);
        const FQuat Square = FQuat::FindBetweenVectors(Across, FVector::ForwardVector);
        Turn(Rig.Hips, FQuat::Slerp(FQuat::Identity, Square, W).GetNormalized());
        Turn(Rig.Spine, FQuat::Slerp(FQuat::Identity, Square.Inverse(), .55 * W).GetNormalized());
        Turn(Rig.Neck, FQuat::Slerp(FQuat::Identity, Square.Inverse(), .45 * W).GetNormalized());
        Tilt(Rig.Spine, (16 + .6 * Breath - 35 * (1 - W)) * W);
        Tilt(Rig.Neck, -13 * W);
    }
    else if (F.Mode == EMode::Swim)
    {
        const double Lean = 64 + 14 * F.Effort;
        Tilt(Rig.Hips, -Lean * W);
        Tilt(Rig.Spine, 9 * W);
        Tilt(Rig.Neck, 36 * W);
        Tilt(Rig.Head, 13 * W);
    }
    else if (F.Mode == EMode::Ladder) Tilt(Rig.Spine, -9 * W);

    for (int32 I = 0; I < 2; ++I)
    {
        const double Side = I ? -1. : 1.;
        const FLimb& Leg = Rig.Legs[I];
        const FLimb& Arm = Rig.Arms[I];
        const FVector Knee(Side * .12, 1., .42);
        const FVector Elbow(Side * .43, -.40, -1.);
        const FVector Sole(0, 1, -.4);
        const FVector Fingers(0, 1, -.25);
        if (F.Mode == EMode::Seat)
        {
            const double Height = (F.SurfaceZ - F.Floor) / Scale;
            // Taller people place their feet slightly farther forward.
            const double AnkleZ = FMath::Max((F.Floor - F.Hips.Z) / Scale + 10., -58.);
            const double AnkleY = 37 + FMath::Clamp((46 - Height) * .8, -4., 13.);
            IK(Leg, Hip + FVector(12 * Side, AnkleY, AnkleZ), Knee, W, Sole);
            // The low study seats bring the knees above hip level. Follow
            // the solved thigh instead of aiming a wrist inside the trousers.
            const FVector Thigh = Pos(Leg.Joint) - Pos(Leg.Upper);
            FVector Rest = Pos(Leg.Upper) + Thigh * .61;
            Rest.X = Hip.X + Side * 15.;
            Rest.Z += 12.;
            const FVector Palm(-.14 * Side, 1., FMath::Clamp(Thigh.Z / 36. - .15, -.4, .45));
            IK(Arm, Rest, FVector(.84 * Side, -.4, -1), W, Palm);
        }
        else if (F.Mode == EMode::Reading)
        {
            // The heel, not the ankle joint, contacts the pad. Use the evaluated
            // chain lengths so shorter avatars reach the near half of the stool
            // and tall avatars bend their knees instead of overshooting it.
            const FVector Pad = MeshToWorld.InverseTransformPosition(FBreziPoseFrame::Ottoman());
            const FVector Root = Pos(Leg.Upper);
            const double Reach = .978 * (FVector::Dist(Root, Pos(Leg.Joint))
                                        + FVector::Dist(Pos(Leg.Joint), Pos(Leg.End)));
            const double AnkleX = Hip.X + Side * FMath::Min(11., 13. / Scale);
            // Idle boot roll changes the right heel's vertical projection by 6 mm.
            const double AnkleZ = Pad.Z + FBreziPoseFrame::HeelOffsetCm - (I ? .6 : 0.);
            const double Forward = FMath::Sqrt(FMath::Max(0., FMath::Square(Reach)
                - FMath::Square(AnkleX - Root.X) - FMath::Square(AnkleZ - Root.Z)));
            const double AnkleY = FMath::Min(Pad.Y + 9. / Scale, Root.Y + Forward);
            const double Lift = 36. * FMath::Sin(PI * W);
            IK(Leg, FVector(AnkleX, AnkleY, AnkleZ + Lift), FVector(.1 * Side, .08, 1.), W,
               FVector(.08 * Side, 1., .86));
            const FVector Thigh = Pos(Leg.Joint) - Root;
            FVector Wrist = Root + Thigh * .53;
            Wrist.X = Hip.X + Side * 13.5;
            Wrist.Z += 11.;
            IK(Arm, Wrist, FVector(.18 * Side, -.52, -1.), W,
               FVector(-.15 * Side, 1., FMath::Clamp(Thigh.Z / 38. - .18, -.35, .37)));
        }
        else if (F.Mode == EMode::Bed)
        {
            // Relax both knees on the mattress. Leave the heel just above
            // the cover and support the elbows beside the inclined backrest.
            const double Reach = F.BackrestDegrees > 20. ? 79. : F.BackrestDegrees > 8. ? 89. : 86.;
            IK(Leg, Hip + FVector(12 * Side, Reach, -2.), FVector(.1 * Side, 0, 1), W, FVector(0, .16, 1));
            IK(Arm, Hip + FVector(21 * Side, 17, -3), FVector(.8 * Side, -.1, -.22), W, Fingers);
        }
        else if (F.Mode == EMode::Swim)
        {
            // Breaststroke. Arms sweep as the knees recover. Feet kick back
            // during the glide so the head stays above the moving surface.
            const double Pull = .5 - .5 * FMath::Cos(F.Stroke);
            const double Spread = FMath::Max(0., FMath::Sin(F.Stroke));
            const double Kick = .5 - .5 * FMath::Cos(F.Stroke - 1.65);
            const double Drift = 1. - F.Effort;
            const FVector Wrist(Side * (12 + 39 * Spread + 13 * Drift), 70 - 45 * Pull - 18 * Drift, 6 - 13 * Pull);
            IK(Arm, Hip + Wrist, FVector(Side, -.2, -.55), W, Fingers);
            const FVector Foot(Side * (8 + 19 * Kick), -88 + 38 * Kick + 10 * Drift, -10 - 25 * Drift + 11 * Kick);
            IK(Leg, Hip + Foot, FVector(.7 * Side, 0, -1), W, FVector(.3 * Side, -1, -.55));
        }
        else if (F.Mode == EMode::Ladder)
        {
            // Opposite limbs advance independently by two rung spacings. The
            // contacts are held in world space for half of every stride.
            const double RungSpan = 29.;
            const auto Contact = [&](double Z, double Offset, double Forward)
            {
                const double Cycles = (F.Hips.Z + Z * Scale + 182.) / (2 * RungSpan) - Offset;
                const double N = FMath::FloorToDouble(Cycles);
                const double Slide = BreziPose::Window(Cycles - N, .28, .72);
                const double Rung = FMath::Clamp((N + Offset + Slide) * 2, 0., 6.);
                return Hip + FVector(Side * 16., (Forward - 8. * FMath::Sin(PI * Slide)) / Scale,
                                     (-182. + Rung * RungSpan - F.Hips.Z) / Scale);
            };
            IK(Leg, Contact(-78, .5 * I, 27), Knee, W, Sole);
            IK(Arm, Contact(35, .5 * (1-I), 39), Elbow, W, FVector(0, 1, .2));
        }
        if (F.Step >= 0)
        {
            const double T = F.Step * 5 + I;
            const double Swing = BreziPose::Window(T - 2*FMath::FloorToDouble(T / 2.), .88, 1.98);
            const double Station = 2*FMath::FloorToDouble(T / 2.) + 2 * Swing - I;
            const auto Tread = BreziPose::Entry(Station * .2);
            const FVector Foot = MeshToWorld.InverseTransformPosition(
                FVector(Tread.X - 5, BreziPose::StairsY - Side * 11., Tread.Z + 10. * Scale + 11 * FMath::Sin(PI * Swing)));
            IK(Leg, Foot, Knee, 1-W, Sole);
        }
        else if (F.Mode == EMode::Stand && FMath::Abs(F.FootOffset[I]) > .01)
        {
            const FVector Ankle = Pos(Leg.End) + FVector::UpVector * (F.FootOffset[I] / Scale);
            IK(Leg, Ankle, Knee, 1., Pos(Leg.Tip) - Pos(Leg.End));
        }
        if (F.Reach > 0)
        {
            const FVector Touch = MeshToWorld.InverseTransformPosition(F.Hand);
            if ((Touch.X < Hip.X) == bool(I))
            {
                const FVector Direction = (Touch - Pos(Arm.Upper)).GetSafeNormal();
                IK(Arm, Touch - Direction * 8., Elbow, F.Reach, Direction);
            }
        }
    }
    ++AdjustedFrames;
}
