#pragma once

#include "CoreMinimal.h"
#include "UObject/Object.h"
#include "BreziHome.generated.h"

class APlayerController;
class ABreziPawn;
class UBreziDoors;
class UBreziAtmosphere;
class UBreziHomeEffects;
class UPrimitiveComponent;
class UStaticMeshComponent;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class FJsonObject;
struct FBreziHomeQA;
struct FBreziTechnicalLayouts;

struct FBreziHomeItem
{
    FString Id, Group, Label, Kind;
    bool bRemote = false;
};

struct FBreziHomePart
{
    TWeakObjectPtr<UStaticMeshComponent> Mesh;
    FTransform Rest;
    FBox LocalBox{ForceInit};
    FVector Pivot{}, Axis = FVector::UpVector, Move{}, Scale = FVector::OneVector;
    FVector TiltPivot{}, TiltAxis = FVector::RightVector;
    FVector HandlePivot{}, HandleAxis = FVector::ForwardVector, SlideAfter{};
    double Angle = 0, TiltAngle = 0, HandleAngle = 0;
    bool bBlocks = false;
};

struct FBreziHomeState
{
    FVector Point{}, EffectPoint{}, Contact{};
    FName SourceTag, SharedTrack;
    TArray<int32> Clearance;
    double Yaw = 0, Radius = 9;
    float Level = 0, Actual = 0, Initial = 0, Duration = .62f, Timer = 0;
    int32 Tilt = INDEX_NONE, Parent = INDEX_NONE;
    bool bPose = false, bBlocked = false, bAvailable = true;
    TArray<FBreziHomePart> Parts;
};

UCLASS()
class UBreziHome : public UObject
{
    GENERATED_BODY()
public:
    bool Initialize(UWorld* InWorld);
    bool HasQA() const { return QA.IsValid(); }
    static UBreziHome* FindForWorld(const UWorld* World);
    bool GetClosedBounds(const UPrimitiveComponent* Component, FBox& OutBounds) const;
    static constexpr int32 MainChimneyVariant = 1; // Masonry. Keep the existing IDs for diagnostics and controls.
    bool HasChimneyVariants() const { return Cleanout != INDEX_NONE; }
    int32 GetChimneyVariant() const { return ChimneyVariant; }
    FVector GetStovePoint() const;
    bool SetChimneyVariant(int32 Variant);
    bool IsChimneyVisible(int32 Variant) const;
    bool HasTechnicalLayouts() const { return Technical.IsValid(); }
    int32 GetTechnicalLayoutCount() const { return HasTechnicalLayouts() ? 2 : 0; }
    int32 GetTechnicalLayout() const;
    bool SetTechnicalLayout(int32 Layout);
    bool GetTechnicalBounds(const UPrimitiveComponent* Component, FBox& Expected) const;
    void Tick(float DeltaSeconds, APlayerController* Controller, bool bAllowTarget = true);
    void Shutdown();
    void SetMusicVolume(float Volume);
    bool HasLineOfSight(FVector Eye, FVector Aim) const;
    bool AimAt(FVector Origin, FVector Direction);
    bool Interact(bool bAlternate = false);
    bool InteractAt(FVector Origin, FVector Direction, bool bAlternate = false);
    bool Activate(const FString& Id, bool bAlternate = false);
    void DoorEvent(FVector Position, bool bOpen);
    FText GetPrompt() const;
    FText GetAlternatePrompt() const;
    FText GetFeedback() const { return Feedback; }
    FString GetTargetId() const;
    const TArray<FBreziHomeItem>& GetItems() const { return Items; }
    FText GetStatus(const FString& Id) const;
    bool SetLevel(const FString& Id, float Value);
    float GetLevel(const FString& Id) const;
    bool SetGroupState(const FString& Group, const FString& Kind, float Value);
    bool Save(const FString& Name);
    bool Load(const FString& Name);
    bool Reset();
    TArray<FString> SavedNames() const;
    TSharedRef<FJsonObject> GetDiagnostics() const;

private:
    using FBindings = TMultiMap<FName, UStaticMeshComponent*>;
    void BindChimney(const FBindings& Bindings);
    TArray<TWeakObjectPtr<AActor>> AmericanChimney, MasonryChimney;
    TArray<FBreziHomePart> StoveAssembly;
    TWeakObjectPtr<UStaticMeshComponent> StoveBlocker, ChimneyPier;
    FBox StoveFootprint{ForceInit};
    FVector StoveTarget{}, StoveEmitter{};
    int32 ChimneyVariant = 0; // Rest transforms in the map, before BindChimney applies the main layout.
    int32 Cleanout = INDEX_NONE;
    void BindTechnicalLayouts(const FBindings& Bindings);
    TSharedPtr<FBreziTechnicalLayouts> Technical;
    UPROPERTY() TObjectPtr<UBreziHomeEffects> Effects;
    UPROPERTY() TObjectPtr<UMaterialInterface> OffScreen;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> TVScreen;
    TWeakObjectPtr<UStaticMeshComponent> Display;
    TWeakObjectPtr<UWorld> Scene;
    TWeakObjectPtr<ABreziPawn> Player;
    TArray<FBreziHomeItem> Items;
    TArray<FBreziHomeState> State;
    TMap<FString, int32> Index;
    TArray<int32> Active;
    TMap<const UPrimitiveComponent*, FBox> ClosedBounds;
    TArray<FString> Problems;
    int32 Selected = INDEX_NONE;
    float FeedbackSeconds = 0;
    bool bHavePoses = false, bRestoring = false, bDraining = false;
    FText Feedback;
    void Note(const FString& Message);
    UBreziDoors* Doors() const;
    UBreziAtmosphere* Sky() const;
    int32 Add(const FBreziHomeItem& Item, FVector Position, double Radius = 9);
    void AddFittings(const FBindings& Bindings);
    void AddEquipment(const FBindings& Bindings);
    void AddGates(const FBindings& Bindings);
    void AddPoses();
    bool ApplyState(int32 I, float Value);
    void ApplyMotion(int32 I, float Delta);
    bool IsVisible(int32 I, FVector Eye, FVector Aim) const;
    bool Restore(const TSharedPtr<FJsonObject>& Record);
    FVector FocusPoint;
    bool HasExit() const;
    bool FinishPose();
    TSharedPtr<FBreziHomeQA> QA;
    void StartQA();
    void TickQA(float Delta);
};
