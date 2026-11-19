#include "BreziGameMode.h"
#include "BreziFirewood.h"
#include "BreziPawn.h"
#include "BreziPlayerController.h"

ABreziGameMode::ABreziGameMode()
{
    DefaultPawnClass = ABreziPawn::StaticClass();
    PlayerControllerClass = ABreziPlayerController::StaticClass();
}

void ABreziGameMode::StartPlay()
{
    // Make the rack available when pawns collect their viewpoint destinations in BeginPlay.
    if (UWorld* World = GetWorld()) AddBreziFirewoodRack(*World);
    Super::StartPlay();
}
