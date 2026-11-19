#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "BreziGameMode.generated.h"

UCLASS()
class ABreziGameMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    ABreziGameMode();
    virtual void StartPlay() override;
};
