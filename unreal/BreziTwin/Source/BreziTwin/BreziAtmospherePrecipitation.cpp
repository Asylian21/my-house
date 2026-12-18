#include "BreziAtmospherePrecipitation.h"

#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"

bool UBreziAtmospherePrecipitation::CreateField(UWorld* InWorld)
{
    UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr,
        TEXT("/Game/Brezi/VisualUpgrade/Dom2/Weather/SM_DomPrecipitation.SM_DomPrecipitation"));
    UMaterialInterface* Surface = LoadObject<UMaterialInterface>(nullptr,
        TEXT("/Game/Brezi/VisualUpgrade/Dom2/Weather/M_DomPrecipitation.M_DomPrecipitation"));
    if (!Mesh || !Surface)
    {
        UE_LOG(LogTemp, Warning, TEXT("BreziWeather: missing precipitation geometry or shader"));
        return false;
    }

    FActorSpawnParameters Params;
    Params.ObjectFlags |= RF_Transient;
    Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
    Carrier = InWorld->SpawnActor<AActor>(AActor::StaticClass(), FVector::ZeroVector, FRotator::ZeroRotator, Params);
    if (!Carrier) return false;
    Carrier->SetActorEnableCollision(false);
    Carrier->SetActorTickEnabled(false);
    Carrier->Tags.Add(TEXT("BreziPrecipitation"));

    Field = NewObject<UStaticMeshComponent>(Carrier, TEXT("PrecipitationField"), RF_Transient);
    Carrier->SetRootComponent(Field);
    Carrier->AddInstanceComponent(Field);
    Field->SetMobility(EComponentMobility::Movable);
    Field->SetCanEverAffectNavigation(false);
    Field->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Field->SetGenerateOverlapEvents(false);
    Field->SetCastShadow(false);
    Field->SetAffectDistanceFieldLighting(false);
    Field->SetVisibleInRayTracing(false);
    Field->SetHiddenInSceneCapture(true);
    Field->SetReceivesDecals(false);
    Field->SetStaticMesh(Mesh);
    // The WPO lattice follows the view in 32 m cells. Include the distant
    // exterior cameras in the primitive bounds without moving it every frame.
    Field->SetBoundsScale(48.f);
    // Composite before the glass so the room sees the weather through the pane.
    Field->SetTranslucentSortPriority(-5);
    Material = Field->CreateDynamicMaterialInstance(0, Surface);
    if (!Material) return false;
    Field->RegisterComponent();
    return Field->IsRegistered();
}

void UBreziAtmospherePrecipitation::Update(UWorld* InWorld, int32 WeatherMode, float Strength)
{
    check(IsInGameThread());
    const float Value = FMath::IsFinite(Strength) ? FMath::Clamp(Strength, 0.f, 1.f) : 0.f;
    const bool bPrecipitating = WeatherMode == 2 || WeatherMode == 3 || WeatherMode == 5;
    if (!InWorld || InWorld->bIsTearingDown || !bPrecipitating || Value <= 0.f)
    {
        Shutdown();
        return;
    }
    if (!IsValid(Carrier) || Carrier->GetWorld() != InWorld || !IsValid(Field) || !IsValid(Material))
    {
        Shutdown();
        if (!CreateField(InWorld))
        {
            Shutdown();
            return;
        }
    }
    if (Mode != WeatherMode)
    {
        Material->SetScalarParameterValue(TEXT("Snow"), WeatherMode == 5 ? 1.f : 0.f);
        Material->SetScalarParameterValue(TEXT("Storm"), WeatherMode == 3 ? 1.f : 0.f);
        Mode = WeatherMode;
    }
    if (Amount != Value)
    {
        Material->SetScalarParameterValue(TEXT("Strength"), Value);
        Amount = Value;
    }
}

void UBreziAtmospherePrecipitation::Shutdown()
{
    if (IsValid(Carrier) && Carrier->GetWorld() && !Carrier->GetWorld()->bIsTearingDown)
        Carrier->Destroy();
    Carrier = nullptr;
    Field = nullptr;
    Material = nullptr;
    Mode = 0;
    Amount = 0.f;
}

TSharedRef<FJsonObject> UBreziAtmospherePrecipitation::Readback() const
{
    auto Result = MakeShared<FJsonObject>();
    const bool bRegistered = IsValid(Field) && Field->IsRegistered();
    const bool bReady = bRegistered && IsValid(Material) && Field->GetStaticMesh()
        && Field->GetMaterial(0) == Material.Get() && Field->IsVisible();
    Result->SetBoolField(TEXT("active"), bReady && Amount > 0.f);
    Result->SetBoolField(TEXT("registered"), bRegistered);
    Result->SetNumberField(TEXT("mode"), Mode);
    Result->SetNumberField(TEXT("strength"), Amount);
    Result->SetNumberField(TEXT("meshComponents"), bRegistered ? 1 : 0);
    Result->SetBoolField(TEXT("collisionFree"), !bRegistered || Field->GetCollisionEnabled() == ECollisionEnabled::NoCollision);
    Result->SetStringField(TEXT("mesh"), bReady ? Field->GetStaticMesh()->GetPathName() : FString());
    Result->SetStringField(TEXT("method"), TEXT("Game-time world-space vertex motion. Depth-tested against the scene with C/B/B cross-gable and glasshouse exclusion."));
    return Result;
}
