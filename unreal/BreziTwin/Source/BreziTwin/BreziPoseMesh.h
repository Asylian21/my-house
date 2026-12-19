#pragma once

#include "CoreMinimal.h"
#include "Components/SkeletalMeshComponent.h"
#include "BreziPoseMesh.generated.h"

// Targets are written by the walking camera after movement, then consumed
// on the game thread after Michelle's ordinary blend-space evaluation.
struct FBreziPoseFrame
{
    enum class EMode : uint8 { Stand, Seat, Bed, Swim, Ladder, Reading };
    EMode Mode = EMode::Stand;
    FVector Hips = FVector::ZeroVector;
    FVector Hand = FVector::ZeroVector;
    double Weight = 0, Reach = 0, Time = 0, Stroke = 0, Effort = 0;
    double Floor = 0, SurfaceZ = 0, Step = -1, Climb = 0;
    double FootOffset[2] = {};
    double BackrestDegrees = 0;
    // R14 ottoman centre at the top of the cushion in Unreal centimetres.
    static FVector Ottoman() { return FVector(1071., 533.1, 41.); }
    static constexpr double HeelOffsetCm = 9.;
};

UCLASS()
class UBreziPoseMesh : public USkeletalMeshComponent
{
    GENERATED_BODY()
public:
    FBreziPoseFrame PoseFrame;
    virtual void FinalizeBoneTransform() override;
    virtual FBoxSphereBounds CalcBounds(const FTransform& LocalToWorld) const override;
    bool HasPoseRig();
    int64 AdjustedFrames = 0;
private:
    struct FLimb
    {
        int32 Upper, Joint, End, Tip;
    };
    struct FRig
    {
        int32 Hips, Neck, Head, Spine;
        FLimb Arms[2], Legs[2];
        TArray<TArray<int32>> Branch;
        TWeakObjectPtr<USkeletalMesh> Asset;
        bool bValid = false;
    } Rig;
    FBox ContactBounds{ForceInit};
    void ApplyTargets(TArray<FTransform>& Bones);
};
