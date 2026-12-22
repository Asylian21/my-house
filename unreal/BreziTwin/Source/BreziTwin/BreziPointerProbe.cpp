// Runs only in an explicitly isolated, foreground Mac QA session. These are
// real Slate capture and audio states following synthetic in-process requests.
#include "BreziPlayerController.h"
#include "BreziGameViewportClient.h"
#include "BreziHome.h"
#include "BreziLoadingScreen.h"
#include "BreziPawn.h"
#include "Engine/Engine.h"
#include "Framework/Application/SlateApplication.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "Widgets/SViewport.h"
#include "Widgets/SWindow.h"

void ABreziPlayerController::TickPointerProbe(float DeltaSeconds)
{
    PointerProbeTime += DeltaSeconds;
    ++PointerProbeFrames;
    const auto Finish = [this](const TCHAR* Status)
    {
        PointerReport->SetStringField(TEXT("status"), Status);
        PointerReport->SetNumberField(TEXT("phase"), PointerProbePhase);
        FString Json;
        FJsonSerializer::Serialize(PointerReport.ToSharedRef(), TJsonWriterFactory<>::Create(&Json));
        FFileHelper::SaveStringToFile(Json, *(FPaths::ProjectSavedDir() / TEXT("PointerProbe.json")),
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        PointerProbePhase = INDEX_NONE;
        FPlatformMisc::RequestExit(false);
    };
    if (PointerProbeTime > 30.f) { Finish(TEXT("timeout")); return; }
    auto* Viewport = GEngine ? Cast<UBreziGameViewportClient>(GEngine->GameViewport) : nullptr;
    if (!Viewport || !Viewport->GetWindow() || !Viewport->GetGameViewportWidget()
        || !bHomeReady || !TwinPawn() || InitialTour.IsPending()) return;
    if (!HasForegroundWindow() || !FSlateApplication::Get().GetPressedMouseButtons().IsEmpty()) return;
    const auto Record = [this, Viewport](const TCHAR* Stage)
    {
        const auto Widget = Viewport->GetGameViewportWidget();
        auto Row = MakeShared<FJsonObject>();
        Row->SetBoolField(TEXT("capture"), Widget->HasMouseCapture());
        Row->SetBoolField(TEXT("focus"), Widget->HasKeyboardFocus());
        Row->SetBoolField(TEXT("precision"), FSlateApplication::Get().IsUsingHighPrecisionMouseMovment());
        Row->SetBoolField(TEXT("cursor"), ShouldShowMouseCursor());
        Row->SetBoolField(TEXT("hud"), bHudCursor);
        Row->SetBoolField(TEXT("menu"), bControlsOpen);
        Row->SetBoolField(TEXT("walking"), TwinPawn()->IsNavigating() && TwinPawn()->IsWalkingMode());
        Row->SetBoolField(TEXT("fullscreen"), Viewport->GetWindow()->GetWindowMode() != EWindowMode::Windowed);
        Row->SetNumberField(TEXT("sensitivity"), MouseSensitivity);
        Row->SetObjectField(TEXT("audio"), Home->GetDiagnostics()->GetObjectField(TEXT("effects")).ToSharedRef());
        PointerReport->SetObjectField(Stage, Row);
        PointerProbeTime = 0.f;
        PointerProbeFrames = 0;
        ++PointerProbePhase;
    };

    switch (PointerProbePhase)
    {
    case 0:
        if (PointerProbeTime < 3.5f || PointerProbeFrames < 50) return;
        PointerReport->SetBoolField(TEXT("mapPainted"), BreziLoading::Painted(false));
        PointerReport->SetBoolField(TEXT("entryPainted"), BreziLoading::Painted(true));
        PointerReport->SetObjectField(TEXT("presentation"), Viewport->GetPresentationDiagnostics());
        Record(TEXT("entry"));
        SetInputMode(FInputModeGameAndUI()); // lose the capture without losing ownership
        break;
    case 1:
        Record(TEXT("lost"));
        break;
    case 2:
        if (PointerProbeFrames < 12) return;
        Record(TEXT("restored"));
        Home->DoorEvent(TwinPawn()->GetActorLocation(), true);
        break;
    case 3:
        if (PointerProbeTime < .095f) return;
        Record(TEXT("door"));
        ToggleHudCursor();
        break;
    case 4:
        if (PointerProbeFrames < 6) return;
        Record(TEXT("hud"));
        SetInputMode(FInputModeGameOnly()); // stale capture while the cursor is visible
        break;
    case 5:
        Record(TEXT("stale"));
        break;
    case 6:
        if (PointerProbeFrames < 12) return;
        Record(TEXT("released"));
        ResumeGameplay();
        break;
    case 7:
        if (PointerProbeFrames < 12 || PointerProbeTime < 3.6f) return;
        Record(TEXT("resumed"));
        OnApplicationDeactivated();
        break;
    case 8:
        if (PointerProbeFrames < 12) return;
        Record(TEXT("paused"));
        Home->SetMusicVolume(0.f);
        break;
    case 9:
        if (PointerProbeTime < .45f) return;
        Record(TEXT("muted"));
        Home->SetMusicVolume(MusicVolume);
        ResumeGameplay();
        break;
    case 10:
        if (PointerProbeFrames < 12 || PointerProbeTime < 2.5f) return;
        Record(TEXT("final"));
        Finish(TEXT("complete"));
        break;
    }
}
