#pragma once

#include "CoreMinimal.h"
#include "BreziAtmospherePrecipitation.generated.h"

class AActor;
class FJsonObject;
class UMaterialInstanceDynamic;
class UStaticMeshComponent;
class UWorld;

// One depth-tested world mesh. Vertex animation uses game time, so neither the
// controller nor individual drops need a game-thread animation tick.
UCLASS()
class UBreziAtmospherePrecipitation : public UObject
{
    GENERATED_BODY()
public:
    void Update(UWorld* InWorld, int32 WeatherMode, float Strength);
    void Shutdown();
    TSharedRef<FJsonObject> Readback() const;

private:
    bool CreateField(UWorld* InWorld);
    UPROPERTY(Transient) TObjectPtr<AActor> Carrier;
    UPROPERTY(Transient) TObjectPtr<UStaticMeshComponent> Field;
    UPROPERTY(Transient) TObjectPtr<UMaterialInstanceDynamic> Material;
    float Amount = 0.f;
    int32 Mode = 0;
};
