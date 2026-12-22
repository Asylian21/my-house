#include "BreziAtmosphere.h"
#include "BreziAtmospherePolicy.h"
#include "BreziAtmospherePrecipitation.h"
#include "BreziAtmosphereRooms.h"
#include "BreziDoors.h"
#include "BreziDoubleGlassActor.h"
#include "BreziExteriorLighting.h"
#include "BreziPawn.h"
#include "BreziPlayerController.h"
#include "Camera/CameraComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/LightComponent.h"
#include "Components/RectLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/RectLight.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

namespace BreziDaylight
{
    static FLinearColor Direction(const FRotator& Rotation)
    {
        const FVector V = -Rotation.Vector();
        return FLinearColor(V.X,V.Y,V.Z,1.f);
    }

    // Match the native source tags, including clipped replacement meshes.
    // The tags survive cooking, while editor display labels do not.
    static const TMap<FName, FString>& LampTags()
    {
        static const TMap<FName, FString> Result = []
        {
            TMap<FName, FString> Map;
            const auto Bind = [&Map](const TCHAR* Room, std::initializer_list<int> Ids)
            {
                for (int I : Ids) Map.Add(FName(*FString::Printf(TEXT("DOM_%05d"), I)), FString(Room));
            };
            Bind(TEXT("ROOM-1-01"), {1118,1119,1173});
            Bind(TEXT("ROOM-1-02"), {1140,1141,1148,1149});
            Bind(TEXT("ROOM-1-03"), {729,731,1435,1436,1522,1525});
            Bind(TEXT("ROOM-1-04"), {1339,1421});
            Bind(TEXT("ROOM-1-05"), {907,930,937});
            Bind(TEXT("ROOM-1-08"), {1285,1293,1305});
            Bind(TEXT("ROOM-1-09"), {1218,1226,1238});
            Bind(TEXT("ROOM-1-10"), {1190,1194,1196});
            Bind(TEXT("ROOM-1-11"), {999,1002});
            Bind(TEXT("ROOM-DRESSING"), {1156,1163});
            Bind(TEXT("EXT-POOL"), {1903,1904,1905});
            return Map;
        }();
        return Result;
    }
}

UBreziAtmosphere* UBreziAtmosphere::FindForWorld(UWorld* InWorld)
{
    const ABreziPlayerController* PC = InWorld ? Cast<ABreziPlayerController>(InWorld->GetFirstPlayerController()) : nullptr;
    return PC ? PC->GetAtmosphere() : nullptr;
}

void UBreziAtmosphere::BindEnvironment(UWorld* World)
{
    for (TActorIterator<AExponentialHeightFog> It(World); It; ++It)
        if (It->ActorHasTag(TEXT("BreziRealism20260926"))) { Haze = It->GetComponent(); break; }

    for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
    {
        if (!It->ActorHasTag(TEXT("BreziPhotographedDaylight"))) continue;
        auto* Mesh = It->GetStaticMeshComponent();
        auto* Material = Mesh ? Mesh->GetMaterial(0) : nullptr;
        float Parameter = 0.f;
        if (Material && Material->GetScalarParameterValue(FHashedMaterialParameterInfo(FName(TEXT("DomNight"))), Parameter))
            SkyDome = Mesh->CreateDynamicMaterialInstance(0);
        break;
    }
    if (!SkyDome) return;
    SkyDome->SetVectorParameterValue(TEXT("DomMoon"), BreziDaylight::Direction(
        FRotator(-BreziAtmospherePolicy::MoonElevation, BreziAtmospherePolicy::MoonYaw, 0.)));
    // The old volume only rendered at low sun illuminance. Leaving both
    // passes active would obscure the stars and double cloud extinction.
    for (TActorIterator<AVolumetricCloud> It(World); It; ++It)
    {
        if (!It->ActorHasTag(TEXT("BreziRealism20260926"))) continue;
        auto* Cloud = It->FindComponentByClass<UVolumetricCloudComponent>();
        if (Cloud && Cloud->IsVisible())
        {
            LegacyCloud = Cloud;
            Cloud->SetVisibility(false);
        }
        break;
    }
}

void UBreziAtmosphere::Initialize(UWorld* InWorld, UBreziExteriorLighting* InExterior)
{
    if (!InWorld || Scene.IsValid()) return;
    Scene = InWorld;
    Exterior = InExterior;
    // The dry controller owns no actor, mesh or material until Update sees
    // rain or snow. Its readback still reports an explicit dry state.
    Precipitation = NewObject<UBreziAtmospherePrecipitation>(this);
    for (TActorIterator<ADirectionalLight> It(InWorld); It; ++It)
        if (It->ActorHasTag(TEXT("BreziSun")))
        {
            Sun = *It;
            DaySun = It->GetLightComponent()->Intensity;
            if (const auto* Beam = Cast<UDirectionalLightComponent>(It->GetLightComponent()))
                ClearSourceAngle = Beam->LightSourceAngle;
            break;
        }
    for (TActorIterator<ASkyLight> It(InWorld); It; ++It)
        if (It->ActorHasTag(TEXT("BreziSky"))) { Sky = *It; SkyIntensity = It->GetLightComponent()->Intensity; break; }
    BindEnvironment(InWorld);

    int32 Count = 0;
    for (TActorIterator<ARectLight> It(InWorld); It; ++It)
    {
        if (!It->ActorHasTag(TEXT("BreziArchvizInteriorLighting"))) continue;
        URectLightComponent* Light = Cast<URectLightComponent>(It->GetLightComponent());
        if (!Light || !Light->IsRegistered()) continue;
        for (const FName& Tag : It->Tags)
        {
            const FString Id = Tag.ToString();
            if (!Id.StartsWith(TEXT("ROOM-"))) continue;
            FBreziCircuit& Group = Circuits.FindOrAdd(Id);
            Group.bNeedsDayFill = Id == TEXT("ROOM-1-01") || Id == TEXT("ROOM-1-02") || Id == TEXT("ROOM-1-06")
                || Id == TEXT("ROOM-1-05") || Id == TEXT("ROOM-1-07") || Id == TEXT("ROOM-1-11")
                || Id == TEXT("ROOM-1-12") || Id == TEXT("ROOM-DRESSING");
            FBreziRoomLamp& Lamp = Group.Lamps.AddDefaulted_GetRef();
            Lamp.Light = Light;
            Lamp.Lumens = Light->Intensity;
            Group.Center += Light->GetComponentLocation();
            Group.Room = BreziAtmosphereRooms::Index(TCHAR_TO_ANSI(*Id));
            ++Count;
            break;
        }
    }
    for (auto& Pair : Circuits) Pair.Value.Center /= Pair.Value.Lamps.Num();
    if (Exterior.IsValid())
    {
        FBreziCircuit& Garden = Circuits.FindOrAdd(TEXT("EXT-TERRACE"));
        Garden.bExterior = true;
        Garden.Center = FVector(930, -881, 382.8);
        FBreziCircuit& Pool = Circuits.FindOrAdd(TEXT("EXT-POOL"));
        Pool.bExterior = true;
        Pool.Center = FVector(-46, -522.4, -65.2);
    }

    UMaterialInterface* Led = LoadObject<UMaterialInterface>(nullptr,
        TEXT("/Game/Brezi/VisualUpgrade/Dom2/Atmosphere/M_DomLed.M_DomLed"));
    int32 Diffusers = 0;
    if (Led)
    {
        const auto& Tags = BreziDaylight::LampTags();
        for (TActorIterator<AStaticMeshActor> It(InWorld); It; ++It)
        {
            UStaticMeshComponent* Mesh = It->GetStaticMeshComponent();
            if (!Mesh || !Mesh->IsVisible() || It->IsHidden()) continue;
            for (const FName& Tag : It->Tags)
            {
                const FString* GroupId = Tags.Find(Tag);
                if (!GroupId) continue;
                FBreziCircuit* Group = Circuits.Find(*GroupId);
                if (!Group) continue;
                if (auto* Mat = Mesh->CreateDynamicMaterialInstance(0, Led))
                {
                    const bool Cool = Group->bExterior || *GroupId == TEXT("ROOM-1-05") || *GroupId == TEXT("ROOM-1-11");
                    Mat->SetVectorParameterValue(TEXT("Tint"), Cool ? FLinearColor(.73f,.88f,1.f) : FLinearColor(1.f,.72f,.42f));
                    Group->Diffusers.Add(Mat);
                    ++Diffusers;
                }
                break;
            }
        }
    }
    UE_LOG(LogTemp, Display, TEXT("BreziAtmosphere: interior=%d circuits=%d diffusers=%d sun=%d sky=%d"),
        Count, Circuits.Num(), Diffusers, Sun.IsValid(), Sky.IsValid());
    if (Count != 40 || Circuits.Num() != 15 || !Led || !Sun.IsValid() || !Sky.IsValid())
        UE_LOG(LogTemp, Warning, TEXT("BreziAtmosphere: incomplete C/B/B bindings"));
    FString ModeArg, StrengthArg;
    if (FParse::Value(FCommandLine::Get(), TEXT("BreziWeather="), ModeArg))
    {
        if (ModeArg.Len() == 1 && ModeArg[0] >= TEXT('0') && ModeArg[0] <= TEXT('5'))
            WeatherMode = ModeArg[0] - TEXT('0');
        else UE_LOG(LogTemp, Warning, TEXT("BreziWeather expects 0..5."));
    }
    if (FParse::Value(FCommandLine::Get(), TEXT("BreziWeatherStrength="), StrengthArg))
    {
        float Value = 0.f;
        if (StrengthArg.IsNumeric() && LexTryParseString(Value, *StrengthArg) && FMath::IsFinite(Value)
            && Value >= 0.f && Value <= 1.f) WeatherStrength = Value;
        else UE_LOG(LogTemp, Warning, TEXT("BreziWeatherStrength expects 0..1."));
    }
    ApplyWeather();
    UE_LOG(LogTemp, Display, TEXT("BreziAtmosphere: weather=%d strength=%.3f skyDome=%d fog=%d"),
        WeatherMode, WeatherStrength, SkyDome != nullptr, Haze.IsValid());
}

void UBreziAtmosphere::SetWeather(int32 Mode, float Strength)
{
    if (!Scene.IsValid() || Mode < 0 || Mode > 5 || !FMath::IsFinite(Strength)) return;
    Strength = FMath::Clamp(Strength, 0.f, 1.f);
    if (WeatherMode == Mode && WeatherStrength == Strength) return;
    const bool bWasClear = WeatherMode == 0;
    WeatherMode = Mode;
    WeatherStrength = Strength;
    if (bWasClear && Mode == 0) return; // Remember the next preset's intensity.
    AdaptSeconds = .8;
    AdaptExposure();
    ApplyWeather();
}

void UBreziAtmosphere::ApplyWeather()
{
    const auto Weather = BreziAtmospherePolicy::Conditions(WeatherMode, WeatherStrength);
    CloudCover = static_cast<float>(Weather.Clouds);
    if (Sun.IsValid())
    {
        if (auto* Beam = Cast<UDirectionalLightComponent>(Sun->GetLightComponent()))
            Beam->SetLightSourceAngle(FMath::Lerp(ClearSourceAngle, 5.f,
                static_cast<float>(BreziAtmospherePolicy::CloudSoftness(CloudCover))));
    }
    if (SkyDome)
    {
        SkyDome->SetScalarParameterValue(TEXT("DomCloud"), CloudCover);
        SkyDome->SetScalarParameterValue(TEXT("DomMist"), static_cast<float>(Weather.Mist));
        SkyDome->SetScalarParameterValue(TEXT("DomSnow"), static_cast<float>(Weather.Snow));
    }
    if (Haze.IsValid())
    {
        Haze->SetFogDensity(static_cast<float>(Weather.Density));
        Haze->SetStartDistance(static_cast<float>(Weather.StartCm));
        Haze->SetFogMaxOpacity(static_cast<float>(Weather.Opacity));
    }
    if (WeatherMode != 3 || WeatherStrength <= 0.f)
    {
        Lightning = 0.f;
        StormClock = -6.f;
    }
    if (Precipitation) Precipitation->Update(Scene.Get(), WeatherMode, WeatherStrength);
    ApplySky();
}

void UBreziAtmosphere::SetHour(double Hour, bool bAnimate)
{
    if (!FMath::IsFinite(Hour) || !Scene.IsValid()) return;
    RequestedHour = FMath::Clamp(Hour, 0., 24.);
    StartHour = CurrentHour;
    Elapsed = 0.;
    bInTransition = bAnimate && FMath::Abs(BreziAtmospherePolicy::ShortestArc(StartHour, RequestedHour)) > .001;
    AdaptSeconds = .8;
    AdaptExposure();
    if (!bInTransition)
    {
        CurrentHour = RequestedHour;
        ApplySky();
    }
}

bool UBreziAtmosphere::IsNight() const
{
    return BreziAtmospherePolicy::Evaluate(RequestedHour).Night > .5;
}

void UBreziAtmosphere::AdaptExposure()
{
    const auto* Controller = Scene.IsValid() ? Scene->GetFirstPlayerController() : nullptr;
    const auto* Pawn = Controller ? Cast<ABreziPawn>(Controller->GetPawn()) : nullptr;
    UCameraComponent* Camera = Pawn ? Pawn->GetPresentationCamera() : nullptr;
    if (Camera == AdaptingCamera.Get()) return;
    RestoreExposure();
    if (!Camera) return;
    AdaptingCamera = Camera;
    auto& Settings = Camera->PostProcessSettings;
    PriorUp = Settings.AutoExposureSpeedUp;
    PriorDown = Settings.AutoExposureSpeedDown;
    bPriorUp = Settings.bOverride_AutoExposureSpeedUp;
    bPriorDown = Settings.bOverride_AutoExposureSpeedDown;
    Settings.bOverride_AutoExposureSpeedUp = true;
    Settings.bOverride_AutoExposureSpeedDown = true;
    Settings.AutoExposureSpeedUp = 14.f;
    Settings.AutoExposureSpeedDown = 14.f;
}

void UBreziAtmosphere::RestoreExposure()
{
    if (UCameraComponent* Camera = AdaptingCamera.Get())
    {
        auto& Settings = Camera->PostProcessSettings;
        Settings.bOverride_AutoExposureSpeedUp = bPriorUp;
        Settings.bOverride_AutoExposureSpeedDown = bPriorDown;
        Settings.AutoExposureSpeedUp = PriorUp;
        Settings.AutoExposureSpeedDown = PriorDown;
    }
    AdaptingCamera.Reset();
}

void UBreziAtmosphere::Tick(float DeltaSeconds)
{
    if (!Scene.IsValid() || !FMath::IsFinite(DeltaSeconds) || DeltaSeconds <= 0.f) return;
    if (WeatherMode == 3 && WeatherStrength > 0.f) UpdateStorm(DeltaSeconds);
    if (bInTransition)
    {
        AdaptExposure();
        Elapsed += DeltaSeconds;
        CurrentHour = BreziAtmospherePolicy::BlendHour(StartHour, RequestedHour, Elapsed);
        bInTransition = Elapsed < BreziAtmospherePolicy::TransitionSeconds;
        ApplySky();
    }
    else if (AdaptSeconds > 0.)
    {
        AdaptExposure();
        AdaptSeconds -= DeltaSeconds;
        if (AdaptSeconds <= 0.)
        {
            RestoreExposure();
            if (Sky.IsValid() && !Sky->GetLightComponent()->IsRealTimeCaptureEnabled()) Sky->GetLightComponent()->RecaptureSky();
        }
    }
}

void UBreziAtmosphere::UpdateStorm(float DeltaSeconds)
{
    const auto* PC = Cast<ABreziPlayerController>(Scene->GetFirstPlayerController());
    const bool bSuppress = !PC || PC->IsReducedMotion();
    if (bSuppress) StormClock = -6.f;
    else StormClock += DeltaSeconds;
    if (StormClock >= BreziAtmospherePolicy::StormPulseSeconds)
        StormClock = -StormSequence.FRandRange(13.f, 27.f) - 7.f*(1.f-WeatherStrength);
    const float Pulse = static_cast<float>(BreziAtmospherePolicy::StormPulse(StormClock, WeatherStrength, bSuppress));
    if (Pulse == Lightning) return;
    Lightning = Pulse;
    // Change only the radiance during a pulse. No per-frame recaptures,
    // group overrides, shadow direction changes or glass invalidations.
    ApplyRadiance();
}

void UBreziAtmosphere::ApplyRadiance()
{
    if (SkyDome) SkyDome->SetScalarParameterValue(TEXT("DomFlash"), Lightning);
    if (Sun.IsValid())
    {
        ULightComponent* Component = Sun->GetLightComponent();
        Component->SetTemperature(FMath::Lerp(BaseTemperature, 9000.f, Lightning));
        Component->SetIntensity(BaseLux * (1.f + .63f*Lightning) + .21f*Lightning*Stars);
    }
    if (Sky.IsValid()) Sky->GetLightComponent()->SetIntensity(BaseSky * (1.f + .30f*Lightning));
}

void UBreziAtmosphere::ApplySky()
{
    const auto Light = BreziAtmospherePolicy::Evaluate(CurrentHour);
    const auto Weather = BreziAtmospherePolicy::Conditions(WeatherMode, WeatherStrength);
    const FRotator Rotation(Light.Pitch, Light.Yaw, 0.);
    Stars = static_cast<float>(BreziAtmospherePolicy::Starlight(Light.Elevation));
    NightAlpha = Light.Night;
    BaseLux = static_cast<float>(DaySun * (Light.Lux / 80000.) * Weather.Direct);
    if (SkyDome)
    {
        SkyDome->SetScalarParameterValue(TEXT("DomHour"), static_cast<float>(CurrentHour));
        SkyDome->SetScalarParameterValue(TEXT("DomNight"), static_cast<float>(NightAlpha));
        SkyDome->SetScalarParameterValue(TEXT("DomStars"), Stars);
        SkyDome->SetVectorParameterValue(TEXT("DomSun"), BreziDaylight::Direction(Rotation));
    }
    if (Haze.IsValid())
    {
        // Avoid washing out the horizon with blue daytime scattering when
        // camera adaptation approaches its maximum after civil twilight.
        // The archive uses a clear-sky blue lookup. Under thick clouds
        // replace it with neutral diffuse light at the current exposure.
        const float Scatter = FMath::Clamp(float(Weather.Mist)*2.65f,0.f,1.f);
        const float Glow = (1.f - .78f*Stars)*(1.f - .95f*Scatter);
        Haze->SetSkyAtmosphereAmbientContributionColorScale(FLinearColor(Glow,Glow,Glow,1.f));
        const float Luminance = BaseLux * Scatter * FMath::Lerp(.086f,.021f,Stars);
        Haze->SetFogInscatteringColor(FLinearColor(.91f*Luminance,.965f*Luminance,Luminance,1.f));
    }
    if (Sun.IsValid())
    {
        Sun->SetActorRotation(Rotation);
        Sun->GetLightComponent()->SetUseTemperature(true);
    }
    BaseTemperature = static_cast<float>(Light.Kelvin + Weather.KelvinOffset * (1. - NightAlpha));
    BaseSky = static_cast<float>(SkyIntensity * Light.SkyScale * Weather.Diffuse);
    ApplyRadiance();
    ApplyLights();
    ABreziDoubleGlassActor::InvalidateScene(Scene.Get());
}

void UBreziAtmosphere::ApplyLights()
{
    for (auto& Pair : Circuits)
    {
        FBreziCircuit& Group = Pair.Value;
        const float Level = static_cast<float>(BreziAtmospherePolicy::Circuit(
            Group.Manual, NightAlpha, Group.bExterior, Group.bNeedsDayFill));
        if (FMath::IsNearlyEqual(Level, Group.Effective, 1.e-5f)) continue;
        Group.Effective = Level;
        for (const auto& Lamp : Group.Lamps)
            if (URectLightComponent* Light = Lamp.Light.Get())
            {
                Light->SetIntensity(Lamp.Lumens * Level);
                Light->SetVisibility(Level > 0.f && Group.bInView);
            }
        for (const auto& Weak : Group.Diffusers)
            if (auto* Mat = Weak.Get()) Mat->SetScalarParameterValue(TEXT("Flux"), Level * 44.f);
    }
    if (Exterior.IsValid()) Exterior->SetCircuitLevels(NightAlpha, GetLight(TEXT("EXT-TERRACE")), GetLight(TEXT("EXT-POOL")));
}

bool UBreziAtmosphere::UpdateRoomLights(const FVector& Eye, const UBreziDoors* Doors)
{
    if (!Scene.IsValid() || Eye.ContainsNaN()) return bEyeInside;
    const double Outside = BreziAtmosphereRooms::DistanceOutside(Eye.X, Eye.Y, Eye.Z);
    bEyeInside = BreziAtmosphereRooms::Inside(Outside, bEyeInside);
    bFillHidden = !bEyeInside && BreziAtmosphereRooms::FillHidden(Outside, bFillHidden);
    // Mirrors, curtains and indirect light can show any room to an indoor eye.
    unsigned Rooms = BreziAtmosphereRooms::All;
    if (!bEyeInside)
        Rooms = BreziAtmosphereRooms::Reach(BreziAtmosphereRooms::Exposed(Eye.X, Eye.Y),
            [Doors](const char* Id) { return Doors && Doors->IsFullyClosed(Id); });
    // Windows visibly glow at night and in dark weather, never in full sun.
    const bool bFullSun = WeatherMode == 0 && NightAlpha <= 0. && BaseLux >= .5f * DaySun;
    for (auto& Pair : Circuits)
    {
        FBreziCircuit& Group = Pair.Value;
        if (Group.Room == INDEX_NONE) continue;
        const bool bOnlyFill = bFullSun && bFillHidden && Group.Manual < 0.f;
        const bool bInView = !bOnlyFill && (Rooms & (1u << Group.Room)) != 0;
        if (Group.bInView == bInView) continue;
        Group.bInView = bInView;
        for (const auto& Lamp : Group.Lamps)
            if (URectLightComponent* Light = Lamp.Light.Get()) Light->SetVisibility(Group.Effective > 0.f && bInView);
    }
    return bEyeInside;
}

TArray<FString> UBreziAtmosphere::GetLightIds() const
{
    TArray<FString> Ids;
    Circuits.GetKeys(Ids);
    Ids.Sort();
    return Ids;
}

FVector UBreziAtmosphere::GetLightPosition(const FString& Id) const
{
    const FBreziCircuit* Group = Circuits.Find(Id);
    return Group ? Group->Center : FVector::ZeroVector;
}

float UBreziAtmosphere::GetLight(const FString& Id) const
{
    const FBreziCircuit* Group = Circuits.Find(Id);
    return Group ? Group->Manual : -1.f;
}

float UBreziAtmosphere::GetEffectiveLight(const FString& Id) const
{
    const FBreziCircuit* Group = Circuits.Find(Id);
    return Group ? Group->Effective : 0.f;
}

bool UBreziAtmosphere::SetLight(const FString& Id, float Level)
{
    FBreziCircuit* Group = Circuits.Find(Id);
    if (!Group || !FMath::IsFinite(Level) || !Scene.IsValid()) return false;
    const float Target = Level < 0.f ? -1.f : FMath::Min(Level, 1.f);
    if (Group->Manual != Target)
    {
        Group->Manual = Target;
        ApplyLights();
        ABreziDoubleGlassActor::InvalidateScene(Scene.Get());
    }
    return true;
}

void UBreziAtmosphere::ResetLights()
{
    if (!Scene.IsValid()) return;
    for (auto& Pair : Circuits) Pair.Value.Manual = -1.f;
    ApplyLights();
    ABreziDoubleGlassActor::InvalidateScene(Scene.Get());
}

TSharedRef<FJsonObject> UBreziAtmosphere::Readback() const
{
    auto Result = MakeShared<FJsonObject>();
    Result->SetNumberField(TEXT("hour"), CurrentHour);
    Result->SetNumberField(TEXT("requestedHour"), RequestedHour);
    Result->SetNumberField(TEXT("nightAlpha"), NightAlpha);
    Result->SetBoolField(TEXT("inTransition"), bInTransition);
    Result->SetNumberField(TEXT("weatherMode"), WeatherMode);
    Result->SetNumberField(TEXT("weatherStrength"), WeatherStrength);
    Result->SetBoolField(TEXT("skyBound"), SkyDome != nullptr);
    Result->SetNumberField(TEXT("cloudCover"), SkyDome ? SkyDome->K2_GetScalarParameterValue(TEXT("DomCloud")) : 0.f);
    Result->SetNumberField(TEXT("stars"), SkyDome ? SkyDome->K2_GetScalarParameterValue(TEXT("DomStars")) : 0.f);
    Result->SetNumberField(TEXT("lightning"), Lightning);
    Result->SetNumberField(TEXT("sunLux"), Sun.IsValid() ? Sun->GetLightComponent()->Intensity : 0.f);
    Result->SetNumberField(TEXT("skyIntensity"), Sky.IsValid() ? Sky->GetLightComponent()->Intensity : 0.f);
    Result->SetBoolField(TEXT("fogBound"), Haze.IsValid() && Haze->IsRegistered() && Haze->IsVisible());
    Result->SetNumberField(TEXT("fogDensity"), Haze.IsValid() ? Haze->FogDensity : 0.f);
    Result->SetNumberField(TEXT("fogStartCm"), Haze.IsValid() ? Haze->StartDistance : 0.f);
    if (Precipitation) Result->SetObjectField(TEXT("precipitation"), Precipitation->Readback());
    auto Groups = MakeShared<FJsonObject>();
    for (const auto& Pair : Circuits)
    {
        auto Group = MakeShared<FJsonObject>();
        Group->SetNumberField(TEXT("manual"), Pair.Value.Manual);
        Group->SetNumberField(TEXT("effective"), Pair.Value.Effective);
        Group->SetNumberField(TEXT("diffusers"), Pair.Value.Diffusers.Num());
        Group->SetBoolField(TEXT("inView"), Pair.Value.bInView);
        TArray<TSharedPtr<FJsonValue>> Lumens;
        for (const auto& Lamp : Pair.Value.Lamps)
            if (const auto* L = Lamp.Light.Get()) Lumens.Add(MakeShared<FJsonValueNumber>(L->Intensity));
        Group->SetArrayField(TEXT("lumens"), Lumens);
        Groups->SetObjectField(Pair.Key, Group);
    }
    Result->SetObjectField(TEXT("circuits"), Groups);
    return Result;
}

void UBreziAtmosphere::Shutdown()
{
    RestoreExposure();
    if (Precipitation) Precipitation->Shutdown();
    Precipitation = nullptr;
    if (Scene.IsValid() && !Scene->bIsTearingDown && LegacyCloud.IsValid()) LegacyCloud->SetVisibility(true);
    LegacyCloud.Reset();
    Haze.Reset();
    SkyDome = nullptr;
    bInTransition = false;
    Circuits.Reset();
    Exterior.Reset(); Sky.Reset(); Sun.Reset(); Scene.Reset();
}
