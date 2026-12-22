#pragma once

#include "CoreMinimal.h"
#include "BreziHomeEffects.generated.h"

class APlayerController;
class ABreziPawn;
class UStaticMesh;
class UStaticMeshComponent;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class UAudioComponent;
class USoundWave;
class USoundAttenuation;
class UPointLightComponent;
class FJsonObject;

struct FBreziEffectItem
{
    TArray<TWeakObjectPtr<UStaticMeshComponent>> Meshes;
    TWeakObjectPtr<UPointLightComponent> Light;
    TWeakObjectPtr<UAudioComponent> Sound;
    FVector Origin = FVector::ZeroVector;
    FString Kind;
    float Level = 0.f;
    float Time = 0.f;
    float Floor = 0.f;
};

UCLASS()
class UBreziHomeEffects : public UObject
{
    GENERATED_BODY()
public:
    void Initialize(UWorld* InWorld);
    void Tick(float DeltaSeconds, APlayerController* Controller);
    void Shutdown();
    void SetMusicVolume(float Volume);
    void Apply(const FString& Id, const FString& Kind, const FVector& Position, float Level, bool bSilent = false);
    TSharedRef<FJsonObject> Readback() const;
private:
    void SetFire(float Level);
    void UpdateMusic(float DeltaSeconds);
    UPROPERTY() TObjectPtr<UAudioComponent> Music;
    float MusicVolume = 0.f;
    float MusicGain = 0.f;
    float DuckSeconds = 0.f;
    float StepSeconds = 0.f;
    void Remove(const FString& Id);
    UStaticMeshComponent* Shape(FBreziEffectItem& Item, UStaticMesh* Mesh, UMaterialInterface* Material,
        const FVector& Center, const FVector& Size, float Strength = -1.f, FLinearColor Tint = FLinearColor::White);
    UPointLightComponent* Glow(FBreziEffectItem& Item, const FVector& At, FLinearColor Color, float Lumens, float Radius);
    UAudioComponent* Play(FName Name, const FVector& At, float Gain, float Pitch = 1.f);
    void SpawnDevice(FBreziEffectItem& Item, const FString& Id);
    void AnimateWater(FBreziEffectItem& Item);
    void Move(float DeltaSeconds, ABreziPawn* Pawn);
    UPROPERTY() TObjectPtr<AActor> Carrier;
    UPROPERTY() TObjectPtr<UStaticMesh> Sphere;
    UPROPERTY() TObjectPtr<UStaticMesh> Cylinder;
    UPROPERTY() TObjectPtr<UStaticMesh> Cube;
    UPROPERTY() TObjectPtr<UMaterialInterface> Led;
    UPROPERTY() TObjectPtr<UMaterialInterface> Water;
    UPROPERTY() TObjectPtr<UMaterialInterface> Wet;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Pool;
    UPROPERTY() TObjectPtr<USoundAttenuation> Attenuation;
    UPROPERTY() TMap<FName, TObjectPtr<USoundWave>> Sounds;
    UPROPERTY() TObjectPtr<UMaterialInterface> LitLog;
    TWeakObjectPtr<UStaticMeshComponent> Logs;
    TArray<TWeakObjectPtr<UStaticMeshComponent>> Flames;
    TMap<FString, FBreziEffectItem> Active;
    TMap<FName, double> LastTriggered;
    FVector LastPosition = FVector::ZeroVector, LastRipple = FVector::ZeroVector;
    float RippleAge = 3.f, RipplePower = 0.f, Walked = 0.f;
    bool bWalking = false, bSwimming = false;
};
