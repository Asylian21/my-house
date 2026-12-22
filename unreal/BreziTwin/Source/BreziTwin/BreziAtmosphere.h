#pragma once

#include "CoreMinimal.h"
#include "Math/RandomStream.h"
#include "BreziAtmosphere.generated.h"

class ARectLight;
class ADirectionalLight;
class ASkyLight;
class UBreziAtmospherePrecipitation;
class UBreziDoors;
class UBreziExteriorLighting;
class UCameraComponent;
class UExponentialHeightFogComponent;
class UMaterialInstanceDynamic;
class URectLightComponent;
class UStaticMeshComponent;
class UVolumetricCloudComponent;
class UWorld;
class FJsonObject;

struct FBreziRoomLamp
{
    TWeakObjectPtr<URectLightComponent> Light;
    float Lumens = 0;
};
struct FBreziCircuit
{
    TArray<FBreziRoomLamp> Lamps;
    TArray<TWeakObjectPtr<UMaterialInstanceDynamic>> Diffusers;
    FVector Center = FVector::ZeroVector;
    float Manual = -1;
    float Effective = -1;
    bool bExterior = false;
    bool bNeedsDayFill = false;
    // Rendering visibility only. Levels and lumens keep describing the lamps.
    int32 Room = INDEX_NONE;
    bool bInView = true;
};

UCLASS()
class UBreziAtmosphere : public UObject
{
    GENERATED_BODY()
public:
    void Initialize(UWorld* InWorld, UBreziExteriorLighting* InExterior);
    void Tick(float DeltaSeconds);
    void Shutdown();
    static UBreziAtmosphere* FindForWorld(UWorld* InWorld);
    void SetWeather(int32 Mode, float Strength);
    int32 GetWeatherMode() const { return WeatherMode; }
    float GetWeatherStrength() const { return WeatherStrength; }
    void SetHour(double Hour, bool bAnimate);
    double GetRequestedHour() const { return RequestedHour; }
    double GetHour() const { return CurrentHour; }
    double GetNightAlpha() const { return NightAlpha; }
    bool IsNight() const;
    bool IsTransitioning() const { return bInTransition; }
    TArray<FString> GetLightIds() const;
    FVector GetLightPosition(const FString& Id) const;
    float GetLight(const FString& Id) const;
    float GetEffectiveLight(const FString& Id) const;
    bool SetLight(const FString& Id, float Level);
    void ResetLights();
    // Runs for the main view right before drawing, so a teleport never shows a
    // room without its lamps. Returns whether the eye is inside the house.
    bool UpdateRoomLights(const FVector& Eye, const UBreziDoors* Doors);
    TSharedRef<FJsonObject> Readback() const;
private:
    void BindEnvironment(UWorld* World);
    void ApplyWeather();
    void UpdateStorm(float DeltaSeconds);
    void ApplyRadiance();
    void ApplySky();
    void ApplyLights();
    void AdaptExposure();
    void RestoreExposure();
    TMap<FString, FBreziCircuit> Circuits;
    TWeakObjectPtr<UWorld> Scene;
    TWeakObjectPtr<UBreziExteriorLighting> Exterior;
    TWeakObjectPtr<ADirectionalLight> Sun;
    TWeakObjectPtr<ASkyLight> Sky;
    TWeakObjectPtr<UExponentialHeightFogComponent> Haze;
    TWeakObjectPtr<UVolumetricCloudComponent> LegacyCloud;
    UPROPERTY(Transient) TObjectPtr<UMaterialInstanceDynamic> SkyDome;
    UPROPERTY(Transient) TObjectPtr<UBreziAtmospherePrecipitation> Precipitation;
    int32 WeatherMode = 0;
    float WeatherStrength = .65f;
    float BaseLux = 0.f, BaseSky = 0.f, BaseTemperature = 6500.f;
    float Lightning = 0.f, StormClock = -6.f;
    float CloudCover = 0.f, Stars = 0.f;
    FRandomStream StormSequence{852719};
    TWeakObjectPtr<UCameraComponent> AdaptingCamera;
    double RequestedHour = 16.5, CurrentHour = 16.5, StartHour = 16.5, Elapsed = 0., NightAlpha = 0.;
    double AdaptSeconds = 0.;
    float DaySun = 80000.f, SkyIntensity = 1.f, ClearSourceAngle = .5357f;
    float PriorUp = 0.f, PriorDown = 0.f;
    bool bPriorUp = false, bPriorDown = false, bInTransition = false;
    bool bEyeInside = false, bFillHidden = false;
};
