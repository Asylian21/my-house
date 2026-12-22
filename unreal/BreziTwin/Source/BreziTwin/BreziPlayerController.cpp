#include "BreziPlayerController.h"
#include "BreziGameUI.h"
#include "BreziPawn.h"
#include "BreziPresetKeyPolicy.h"
#include "BreziAtmosphere.h"
#include "BreziHome.h"
#include "BreziRuntimeDiagnostics.h"
#include "BreziWalkingTraversal.h"
#include "BreziMotionQA.h"
#include "BreziFlameStudy.h"
#include "BreziExteriorLighting.h"
#include "BreziGameViewportClient.h"
#include "BreziLoadingScreen.h"
#include "BreziDoors.h"
#include "BreziTouchpadPolicy.h"
#include "GenericPlatform/GenericPlatformInputDeviceMapper.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Components/InputComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/CapsuleComponent.h"
#include "Dom/JsonObject.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/UserInterfaceSettings.h"
#include "UnrealClient.h"
#include "Engine/StaticMesh.h"
#include "EngineUtils.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/IConsoleManager.h"
#include "GameFramework/PlayerInput.h"
#include "Materials/MaterialInterface.h"
#include "Misc/CommandLine.h"
#include "Misc/CoreDelegates.h"
#include "Misc/Parse.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "Styling/CoreStyle.h"
#include "SceneInterface.h"
#include "TimerManager.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SMenuAnchor.h"
#include "Widgets/Input/SCheckBox.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Accessibility/SlateWidgetAccessibleTypes.h"
#include "Widgets/Layout/SBackgroundBlur.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SDPIScaler.h"
#include "Widgets/Layout/SSpacer.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SCompoundWidget.h"
#include "Widgets/SOverlay.h"
#include "Widgets/SWindow.h"
#include "Widgets/SViewport.h"
#include "Widgets/Text/STextBlock.h"
#if WITH_ACCESSIBILITY
#include "Widgets/Accessibility/SlateAccessibleWidgetCache.h"
#include "Widgets/Accessibility/SlateAccessibleWidgets.h"
#endif
#if WITH_DEV_AUTOMATION_TESTS
#include "Misc/AutomationTest.h"
#if WITH_ACCESSIBILITY
#include "Widgets/Accessibility/SlateAccessibleWidgets.h"
#endif
#endif

#define LOCTEXT_NAMESPACE "BreziTwin"

namespace
{
    bool ShouldStartWalkingTour(bool& bPauseAfterStartup, bool& bDiagnostic)
    {
        const TCHAR* CLI = FCommandLine::Get();
        FString Value;
        bool bOwnsCameraScenario = false;
        for (const TCHAR* Flag : {TEXT("BreziProfileGPU"), TEXT("BreziMotionQA"), TEXT("BreziCausticsMotionQA"),
            TEXT("BreziWalk"), TEXT("BreziWalkAudit"), TEXT("BreziSolarVisibilityProbe"), TEXT("BreziCausticsProbe"),
            TEXT("BreziAXInitStress"), TEXT("BreziRealtimeOrbit"), TEXT("BreziHomeQA")})
            bOwnsCameraScenario |= FParse::Param(CLI, Flag);
        for (const TCHAR* Key : {TEXT("BreziWalkTraversal="), TEXT("BreziWalkthrough="),
            TEXT("BreziFlameStudyScale="), TEXT("BreziFlameShape=")})
            bOwnsCameraScenario |= FParse::Value(CLI, Key, Value);
        bDiagnostic = bOwnsCameraScenario || FParse::Param(CLI, TEXT("BreziCapture4K"))
            || FParse::Param(CLI, TEXT("BreziCaptureScene")) || FParse::Param(CLI, TEXT("BreziCaptureUI"))
            || FParse::Param(CLI, TEXT("BreziExitAfterCapture")) || FParse::Value(CLI, TEXT("BreziBenchmarkFrames="), Value);
        if (FParse::Value(CLI, TEXT("BreziGameplayUI="), Value))
        {
            const auto Requested = Value == TEXT("play") ? BreziNavigation::GameplayUICapture::Play
                : Value == TEXT("pause") ? BreziNavigation::GameplayUICapture::Pause : BreziNavigation::GameplayUICapture::Invalid;
            const bool bAllowed = BreziNavigation::AllowGameplayUICapture(FParse::Param(CLI, TEXT("BreziCaptureUI")),
                Requested, bOwnsCameraScenario || FParse::Param(CLI, TEXT("BreziCapture4K")) || FParse::Param(CLI, TEXT("BreziCaptureScene")));
            if (!bAllowed)
            {
                UE_LOG(LogTemp, Error, TEXT("BreziGameplayUI rejected: use play or pause with BreziCaptureUI and without traversal or other camera studies."));
                return false;
            }
            bPauseAfterStartup = Requested == BreziNavigation::GameplayUICapture::Pause;
            return true;
        }
        return BreziNavigation::StartTourOnLaunch(FParse::Value(CLI, TEXT("BreziView="), Value), bDiagnostic,
            FParse::Param(CLI, TEXT("BreziGameplay")));
    }

    void ApplyDeckNaniteFallback(UWorld* World)
    {
        check(IsInGameThread());
        if (!World || !World->IsGameWorld()) return;

        // DOM ordinals belong to one geometry export. The source-material
        // refresh reuses them for different objects, so never apply the old
        // deck correction to that profile, even if its mesh path still matches.
        for (TActorIterator<AActor> It(World); It; ++It)
        {
            if (!It->ActorHasTag(TEXT("BreziGenerated"))) continue;
            TArray<UStaticMeshComponent*> SourceComponents;
            It->GetComponents(SourceComponents);
            for (const UStaticMeshComponent* SourceComponent : SourceComponents)
            {
                const UStaticMesh* SourceMesh = SourceComponent->GetStaticMesh();
                if (!SourceMesh) continue;
                for (const FStaticMaterial& Slot : SourceMesh->GetStaticMaterials())
                {
                    const UMaterialInterface* Material = Slot.MaterialInterface;
                    if (Material && Material->GetPathName().StartsWith(
                        TEXT("/Game/Brezi/ModelRefresh/Materials/"), ESearchCase::CaseSensitive))
                    {
                        UE_LOG(LogTemp, Display, TEXT("BreziDeckNaniteFallback skipped reason=source-material-profile material=%s"), *Material->GetPathName());
                        return;
                    }
                }
            }
        }

        // The settled component-only A/B isolates the dark wedge to this deck's
        // Nanite representation. Keep its authored mesh/material/collision and
        // all other components unchanged; use the existing fallback at runtime.
        const FName SourceId(TEXT("DOM_01710"));
        const FString ExpectedMesh(TEXT("/Game/Brezi/Geometry/brezi-twin/StaticMeshes/DOM_01710.DOM_01710"));
        AActor* Target = nullptr;
        int32 Matches = 0;
        for (TActorIterator<AActor> It(World); It; ++It)
        {
            if (It->ActorHasTag(SourceId)) { Target = *It; ++Matches; }
        }
        if (Matches != 1 || !Target->ActorHasTag(TEXT("BreziGenerated")))
        {
            UE_LOG(LogTemp, Error, TEXT("BreziDeckNaniteFallback rejected source=DOM_01710 reason=source-identity matches=%d world=%s"), Matches, *World->GetPathName());
            return;
        }
        TArray<UStaticMeshComponent*> Components;
        Target->GetComponents(Components);
        UStaticMeshComponent* Component = Components.Num() == 1 ? Components[0] : nullptr;
        UStaticMesh* Mesh = Component ? Component->GetStaticMesh() : nullptr;
        if (!Component || Component->GetClass() != UStaticMeshComponent::StaticClass()
            || !Mesh || Mesh->GetPathName() != ExpectedMesh || !Component->IsRegistered() || !Component->GetScene())
        {
            UE_LOG(LogTemp, Error, TEXT("BreziDeckNaniteFallback rejected source=DOM_01710 reason=component-identity actor=%s components=%d mesh=%s"), *Target->GetPathName(), Components.Num(), *GetPathNameSafe(Mesh));
            return;
        }
        // Match the engine's fallback eligibility before changing the bit. A
        // forced fallback without cooked LOD data or allowed proxies can vanish.
        const int32 LODCount = Mesh->GetNumLODs();
        const int32 MinimumLOD = Component->GetOverrideMinLOD()
            ? FMath::Max(Component->GetMinLOD(), Mesh->GetMinLODIdx()) : Mesh->GetMinLODIdx();
        const int32 LOD = FMath::Clamp(MinimumLOD, 0, FMath::Max(0, LODCount - 1));
        const IConsoleVariable* ProxyMode = IConsoleManager::Get().FindConsoleVariable(TEXT("r.Nanite.ProxyRenderMode"));
        const bool bHasNanite = Mesh->HasValidNaniteData();
        const bool bFallbackAvailable = LODCount > 0 && Mesh->GetNumVertices(LOD) > 0 && Mesh->GetNumTriangles(LOD) > 0
            && (!bHasNanite || (ProxyMode && ProxyMode->GetInt() == 0
                && Mesh->HasNaniteFallbackMesh(Component->GetScene()->GetShaderPlatform())));
        if (!bFallbackAvailable)
        {
            UE_LOG(LogTemp, Error, TEXT("BreziDeckNaniteFallback rejected source=DOM_01710 reason=fallback-unavailable component=%s mesh=%s lod=%d proxyMode=%d"), *Component->GetPathName(), *Mesh->GetPathName(), LOD, ProxyMode ? ProxyMode->GetInt() : -1);
            return;
        }
        const bool bBefore = Component->IsForceDisableNanite();
        Component->SetForceDisableNanite(true); // The setter invalidates the render state when needed.
        if (!Component->IsForceDisableNanite())
        {
            UE_LOG(LogTemp, Error, TEXT("BreziDeckNaniteFallback rejected source=DOM_01710 reason=setter-readback component=%s"), *Component->GetPathName());
            return;
        }
        UE_LOG(LogTemp, Display, TEXT("BreziDeckNaniteFallback applied source=DOM_01710 actor=%s component=%s mesh=%s before=%d forceDisableNanite=%d fallbackLod=%d fallbackTriangles=%d renderedProxyObserved=0"),
            *Target->GetPathName(), *Component->GetPathName(), *Mesh->GetPathName(), bBefore, Component->IsForceDisableNanite(), LOD, Mesh->GetNumTriangles(LOD));
    }

    // The active control set owns its Tab cycle in preview; Enter/Space remain
    // native widget actions until they bubble here unconsumed.
    class SBreziInterface final : public SCompoundWidget
    {
    public:
        SLATE_BEGIN_ARGS(SBreziInterface) {}
            SLATE_DEFAULT_SLOT(FArguments, Content)
            SLATE_EVENT(FOnKeyDown, OnUnhandledKey)
            SLATE_EVENT(FOnKeyDown, OnPreviewTab)
        SLATE_END_ARGS()
        void Construct(const FArguments& Args)
        {
            OnUnhandledKey = Args._OnUnhandledKey;
            OnPreviewTab = Args._OnPreviewTab;
            ChildSlot[Args._Content.Widget];
        }
        virtual FReply OnPreviewKeyDown(const FGeometry& Geometry, const FKeyEvent& Event) override
        {
            // SWidget consumes Tab for default navigation in OnKeyDown. Handle the
            // toolbar/dock or open help cycle before that child-level consumption.
            return Event.GetKey() == EKeys::Tab && OnPreviewTab.IsBound()
                ? OnPreviewTab.Execute(Geometry, Event) : FReply::Unhandled();
        }
        virtual FReply OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event) override
        {
            return OnUnhandledKey.IsBound() ? OnUnhandledKey.Execute(Geometry, Event) : FReply::Unhandled();
        }
    private:
        FOnKeyDown OnUnhandledKey;
        FOnKeyDown OnPreviewTab;
    };

    const FLinearColor Ink = BreziUI::Ink;
    const FLinearColor Quiet = BreziUI::Quiet;
    const FLinearColor Accent = BreziUI::Accent;
    const FButtonStyle& QuietButtonStyle() { return BreziUI::ButtonStyle(); }
    const FCheckBoxStyle& QuietToggleStyle() { return BreziUI::ToggleStyle(); }

    FString RoomName(const FString& Id, const FString& Fallback)
    {
        static const TMap<FString, FString> Names = {
            {TEXT("interior"), TEXT("Kuchyňa")}, {TEXT("terrace"), TEXT("Záhradná terasa")},
            {TEXT("pool"), TEXT("Bazén")}, {TEXT("street"), TEXT("Pred domom")},
            {TEXT("room-1-01"), TEXT("Zádverie")}, {TEXT("room-1-02"), TEXT("Spoločná chodba")},
            {TEXT("room-1-03"), TEXT("Obývacia izba")}, {TEXT("room-1-04"), TEXT("Pracovňa")},
            {TEXT("room-1-05"), TEXT("Kúpeľňa a práčovňa")}, {TEXT("room-1-06"), TEXT("WC")},
            {TEXT("room-1-07"), TEXT("Technická miestnosť")}, {TEXT("room-1-08"), TEXT("Detská izba · ulica")},
            {TEXT("room-1-09"), TEXT("Detská izba · dvor")}, {TEXT("room-1-10"), TEXT("Spálňa")},
            {TEXT("room-1-11"), TEXT("Súkromná kúpeľňa")}, {TEXT("room-1-12"), TEXT("Garáž")},
            {TEXT("room-dressing"), TEXT("Šatník")}};
        const FString* Found = Names.Find(Id);
        return Found ? *Found : Fallback;
    }

    TSharedRef<SWidget> Hairline()
    {
        return SNew(SBox).HeightOverride(1)[SNew(SBorder).Padding(0)
            .BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush")).BorderBackgroundColor(BreziUI::Line)];
    }

    TSharedRef<SWidget> KeyHint(const TCHAR* Key, const TCHAR* Label)
    {
        return SNew(SHorizontalBox)
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[BreziUI::Keycap(FText::FromString(Key))]
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(8, 0, 0, 0)
            [SNew(STextBlock).Text(FText::FromString(Label)).Font(BreziUI::Font("Regular", 11)).ColorAndOpacity(Ink)];
    }

    FAccessibleWidgetData AccessibleControl(TAttribute<FText> Label)
    {
        FAccessibleWidgetData Data(EAccessibleBehavior::Custom, EAccessibleBehavior::Custom, false);
        Data.AccessibleText = Label;
        Data.AccessibleSummaryText = Label;
        return Data;
    }

    FSlateFontInfo Font(const char* Weight, int32 Size, int32 Tracking = 0)
    {
        FSlateFontInfo Result = FCoreStyle::GetDefaultFontStyle(Weight, Size);
        Result.LetterSpacing = Tracking;
        return Result;
    }

    TSharedRef<SButton> DestinationAction(FText Label, FText Accessible, FOnClicked Action)
    {
        // SComboButton deliberately hides its inner button from AX in UE 5.8.
        // Keep the real SButton as both the keyboard and accessible action.
        return SNew(BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(14, 10))
            .AccessibleParams(AccessibleControl(Accessible)).OnClicked(Action)
            [SNew(STextBlock).Text(Label).Font(Font("Regular", 12)).ColorAndOpacity(Ink)];
    }

    void ClearStoredMouseLook(UPlayerInput* Input)
    {
        if (!Input) return;
        // FlushPressedKeys does not clear Value, RawValueAccumulator or mouse
        // smoothing. Clear only these axes; held movement/interaction keys survive.
        for (const FKey Key : {EKeys::MouseX, EKeys::MouseY, EKeys::Mouse2D})
        {
            if (FKeyState* State = Input->GetKeyState(Key))
            {
                State->RawValue = State->Value = State->RawValueAccumulator = FVector::ZeroVector;
                State->SampleCountAccumulator = 0;
                State->PairSampledAxes = 0;
            }
        }
        Input->ClearSmoothing();
    }
}

ABreziPawn* ABreziPlayerController::TwinPawn() const { return Cast<ABreziPawn>(GetPawn()); }
UBreziDoors* ABreziPlayerController::GetDoorSystem() const { return Doors; }
UBreziHome* ABreziPlayerController::GetHomeSystem() const { return Home; }
UBreziAtmosphere* ABreziPlayerController::GetAtmosphere() const { return Atmosphere; }

ABreziPlayerController::ABreziPlayerController()
{
    Diagnostics = CreateDefaultSubobject<UBreziRuntimeDiagnostics>(TEXT("RuntimeDiagnostics"));
    WalkingTraversal = CreateDefaultSubobject<UBreziWalkingTraversal>(TEXT("WalkingTraversal"));
    MotionQA = CreateDefaultSubobject<UBreziMotionQA>(TEXT("MotionQA"));
    FlameStudy = CreateDefaultSubobject<UBreziFlameStudy>(TEXT("FlameStudy"));
    ExteriorLighting = CreateDefaultSubobject<UBreziExteriorLighting>(TEXT("ExteriorLighting"));
}

void ABreziPlayerController::BeginPlay()
{
    Super::BeginPlay();
    if (IsLocalController())
    {
        Doors = NewObject<UBreziDoors>(this);
        Doors->Initialize(GetWorld());
        ApplicationDeactivatedHandle = FCoreDelegates::ApplicationWillDeactivateDelegate.AddUObject(this, &ABreziPlayerController::OnApplicationDeactivated);
        ApplicationBackgroundHandle = FCoreDelegates::ApplicationWillEnterBackgroundDelegate.AddUObject(this, &ABreziPlayerController::OnApplicationDeactivated);
        bool bStartPaused = false;
        bool bDiagnostic = false;
        const bool bStartTour = ShouldStartWalkingTour(bStartPaused, bDiagnostic);
        const bool bTechnicalQA = FParse::Param(FCommandLine::Get(), TEXT("BreziTechnicalQA"));
        bTechnicalPanelEnabled = bTechnicalQA || (!bDiagnostic && !FParse::Param(FCommandLine::Get(), TEXT("BreziRealtimeWalk")));
        if (bTechnicalQA) FParse::Value(FCommandLine::Get(), TEXT("BreziTechnicalLayout="), TechnicalQALayout);
        bTestChimneySwitch = bTechnicalQA && FParse::Param(FCommandLine::Get(), TEXT("BreziChimneyCycle"));
        bTestChimneyWalk = bTestChimneySwitch && FParse::Param(FCommandLine::Get(), TEXT("BreziChimneyWalk"));
        if (FParse::Param(FCommandLine::Get(), TEXT("BreziAvatarHeightCaptureAutomation")))
        {
            FString Context, UserDirectory;
            const bool bAllowed = bStartTour && FParse::Param(FCommandLine::Get(), TEXT("BreziCaptureUI"))
                && FParse::Value(FCommandLine::Get(), TEXT("BreziGameplayUI="), Context)
                && (Context == TEXT("play") || Context == TEXT("pause"))
                && FParse::Value(FCommandLine::Get(), TEXT("UserDir="), UserDirectory)
                && !UserDirectory.IsEmpty() && !FPaths::IsRelative(UserDirectory);
            if (bAllowed)
            {
                bWalkthroughAutomation = true;
                UE_LOG(LogTemp, Display, TEXT("BreziAvatarHeightCaptureAutomation: engine-only capture context=%s; no native pointer capture or keyboard focus proof."), *Context);
            }
            else UE_LOG(LogTemp, Error, TEXT("BreziAvatarHeightCaptureAutomation rejected: requires accepted walking UI capture and explicit absolute UserDir."));
        }
        if (bStartTour && bStartPaused && FParse::Param(FCommandLine::Get(), TEXT("BreziCaptureUI"))
            && FParse::Param(FCommandLine::Get(), TEXT("BreziDashboardTest"))) DashboardPhase = 0;
        bWeatherCapture = bStartTour && !bStartPaused && !bWalkthroughAutomation
            && FParse::Param(FCommandLine::Get(), TEXT("BreziWeatherPanel"));
        if (bStartTour && !bStartPaused && !bDiagnostic && !bWalkthroughAutomation
            && !FApp::IsUnattended() && FParse::Param(FCommandLine::Get(), TEXT("BreziPointerProbe")))
        {
            FString Sandbox;
            const auto Saved = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir());
            if (FParse::Value(FCommandLine::Get(), TEXT("UserDir="), Sandbox)
                && !FPaths::IsRelative(Sandbox) && Sandbox.Contains(TEXT("/QA/PointerProbe-"))
                && FPaths::IsUnderDirectory(Saved, Sandbox))
            {
                PointerReport = MakeShared<FJsonObject>();
                PointerProbePhase = 0;
            }
            else FPlatformMisc::RequestExit(false);
        }
        InitialTour.Begin(bStartTour, bStartPaused);
        bControlsOpen = InitialTour.IsPending();
    }
    if (IsLocalController()) ApplyDeckNaniteFallback(GetWorld());
    InitializeRenderQuality();
    RestoreInputPreferences();
    ApplyDisplayPreferences(BreziNativeAccessibility::Read());
    const TWeakObjectPtr<ABreziPlayerController> WeakThis(this);
    AccessibilityObserver = BreziNativeAccessibility::Observe([WeakThis](FBreziDisplayPreferences Preferences)
    {
        if (ABreziPlayerController* Controller = WeakThis.Get()) Controller->ApplyDisplayPreferences(Preferences);
    });
    if (IsLocalController())
    {
        ExteriorLighting->Initialize();
        Atmosphere = NewObject<UBreziAtmosphere>(this);
        Atmosphere->Initialize(GetWorld(), ExteriorLighting);
        Home = NewObject<UBreziHome>(this);
        bHomeReady = Home->Initialize(GetWorld());
        if (bHomeReady && !FApp::IsUnattended()) Home->SetMusicVolume(MusicVolume);
        if (bHomeReady && Home->HasChimneyVariants())
        {
            // A camera change never changes the chimney. The optional shortcut
            // is an explicit comparison for this visit only.
            if (FParse::Param(FCommandLine::Get(), TEXT("BreziAmerican"))) Home->SetChimneyVariant(0);
            FString K1View;
            bTestCleanout = FParse::Param(FCommandLine::Get(), TEXT("BreziTechnicalQA")) &&
                FParse::Param(FCommandLine::Get(), TEXT("BreziCleanoutOpen")) &&
                FParse::Value(FCommandLine::Get(), TEXT("BreziView="), K1View) && K1View == TEXT("living-plewa-cleanout");
        }
        if (!bHomeReady) UE_LOG(LogTemp, Error, TEXT("BreziHome: equipment unavailable, check the scene inventory."));
        FString HourText;
        if (FParse::Value(FCommandLine::Get(), TEXT("BreziHour="), HourText))
        {
            double Hour = 0;
            if (HourText.IsNumeric() && LexTryParseString(Hour, *HourText) && FMath::IsFinite(Hour) && Hour >= 0. && Hour <= 24.)
                SetHour(Hour, true);
            else UE_LOG(LogTemp, Error, TEXT("BreziHour expects 0..24."));
        }
        else if (FParse::Param(FCommandLine::Get(), TEXT("BreziNight"))) SetHour(23., true);
    }
    BuildInterface();
    EndNavigation();
    RefreshWindowTitle();
    // During BeginPlay the game viewport can still be waiting for its Slate window.
    // Recheck briefly after creation and startup fullscreen/resolution changes, then stop.
    GetWorldTimerManager().SetTimer(WindowTitleRetry, this, &ABreziPlayerController::RefreshWindowTitle, 0.1f, true);
    BreziNativeAccessibility::EnableNativeWidgetAccess();
}

void ABreziPlayerController::RefreshWindowTitle()
{
    ++WindowTitleAttempts;
    if (GEngine && GEngine->GameViewport)
    {
        if (TSharedPtr<SWindow> Window = GEngine->GameViewport->GetWindow())
        {
            const FText Title = LOCTEXT("WindowTitle", "Březí 6012/26");
            if (!Window->GetTitle().EqualTo(Title)) Window->SetTitle(Title);
        }
    }
    if (WindowTitleAttempts >= 50) GetWorldTimerManager().ClearTimer(WindowTitleRetry);
}

void ABreziPlayerController::EndPlay(const EEndPlayReason::Type Reason)
{
    EndWalkthroughAutomation();
    if (SaveInputAfter > 0) SaveInputPreferences();
    if (Home) Home->Shutdown();
    if (Atmosphere) Atmosphere->Shutdown();
    bHomeReady = false;
    GetWorldTimerManager().ClearTimer(WindowTitleRetry);
    ExteriorLighting->Shutdown();
    if (Doors) Doors->Shutdown();
    FCoreDelegates::ApplicationWillDeactivateDelegate.Remove(ApplicationDeactivatedHandle);
    FCoreDelegates::ApplicationWillEnterBackgroundDelegate.Remove(ApplicationBackgroundHandle);
    BreziNativeAccessibility::StopObserving(AccessibilityObserver);
    AccessibilityObserver = nullptr;
    if (InterfaceHost.IsValid() && GEngine && GEngine->GameViewport) GEngine->GameViewport->RemoveViewportWidgetContent(InterfaceHost.ToSharedRef());
    InterfaceHost.Reset();
    Interface.Reset();
    ControlsAXContainer.Reset();
    FeedbackAXContainer.Reset();
    GameplayAXContainer.Reset(); RoomsAXContainer.Reset(); AtmosphereAXContainer.Reset(); InputAXContainer.Reset();
    InteractionAXContainer.Reset(); MovementAXContainer.Reset(); InteractionButton.Reset();
    FlightMovementAXContainer.Reset();
    ToolbarAXContainer.Reset();
    TechnicalPanel.Reset(); TechnicalControls.Reset();
    ChimneyPanel.Reset(); ChimneyControls.Reset();
    WeatherChip.Reset(); WeatherPanel.Reset(); WeatherScroll.Reset(); WeatherControls.Reset();
    HomeAXContainer.Reset();
    SceneControls.Reset(); SavedSceneControls.Reset(); ItemControls.Reset(); GroupControls.Reset();
    SceneNameInput.Reset(); HomeItems.Reset(); SavedScenes.Reset();
    MenuSectionControls.Empty(); AtmosphereControls.Empty(); InputControls.Empty();
    AvatarHeightControls.Empty(); AvatarHeightInput.Reset();
    ViewButtons.Reset();
    ControlsButton.Reset();
    NavigationButton.Reset();
    WalkingModeControl.Reset();
    NavigationFeedback.Reset();
    ControlsScrollBox.Reset();
    if (DestinationAnchor.IsValid()) DestinationAnchor->SetIsOpen(false);
    DestinationAnchor.Reset();
    DestinationButton.Reset();
    DestinationScrollBox.Reset();
    DestinationControls.Empty();
    ToolbarControls.Empty();
    ViewControls.Empty();
    PanelControls.Empty();
    RenderQualityControls.Empty();
    RenderQualityView.Reset();
    RenderQualityRoomLights.Empty();
    RenderQualityRoomLightShadows.Empty();
    FocusBeforeNavigation.Reset();
    Super::EndPlay(Reason);
}

void ABreziPlayerController::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    const bool bHomeQa = Home && Home->HasQA();
    if (!bWalkthroughAutomation && !bHomeQa && TwinPawn() && TwinPawn()->IsNavigating() && !HasForegroundWindow()) PauseGameplay(false);
    TArray<FKey> DueReleases;
    for (const auto& Entry : HudReleaseTimes)
        if (FPlatformTime::Seconds() >= Entry.Value) DueReleases.Add(Entry.Key);
    for (const FKey& Key : DueReleases)
    {
        SendHudKey(Key, false);
        HudReleaseTimes.Remove(Key);
        HudPressTimes.Remove(Key);
        HudMovementKeys.Remove(Key);
    }
    if (bHudCursor && IsGameplayActive() && TwinPawn())
    {
        // Slate moves keyboard focus after SButton::OnPressed and the scene
        // viewport flushes PlayerInput on focus loss. Reassert only our held
        // screen keys after that transition; releases still have one owner.
        for (const FKey& Key : {EKeys::W, EKeys::S, EKeys::E, EKeys::Q})
            if (HudMovementKeys.Contains(Key) && !IsInputKeyDown(Key)) SendHudKey(Key, true);
        const float Direction = float(HudMovementKeys.Contains(EKeys::Right)) - float(HudMovementKeys.Contains(EKeys::Left));
        if (Direction != 0) TwinPawn()->TurnFromScreen(Direction * FMath::Min(DeltaSeconds, 0.05f) * 80.0f);
    }
    TryCompleteInitialTour();
    if (!bWalkthroughAutomation && !bHomeQa && !GIsEditor) CheckPointerMode();
    UpdateTechnicalRoom(DeltaSeconds);
    TickAvatarHeightRegression();
    if (DashboardPhase != INDEX_NONE) TickDashboardRegression();
    if (WeatherPhase != INDEX_NONE) TickWeatherRegression();
    const bool bWalking = IsNavigationInputActive() && TwinPawn() && TwinPawn()->IsWalkingMode();
    // Dashboard commands also animate while camera input is suspended.
    if (Doors && (bWalking || bHomeQa || (!bWalkthroughAutomation && (bControlsOpen || IsGameplayActive()))))
        Doors->Tick(DeltaSeconds, this);
    if (Atmosphere) Atmosphere->Tick(DeltaSeconds);
    if (bHomeReady) Home->Tick(DeltaSeconds, this, bWalking && !bWalkthroughAutomation && !bHudCursor);
    if (PointerProbePhase != INDEX_NONE) TickPointerProbe(DeltaSeconds);
    // Home binds the walker in Tick. Both the placement check and a first-frame
    // interaction need that binding before changing the chimney or the hatch.
    UpdateChimneyPanel();
    if (bWalking && bHudCursor) UpdateCursorTarget();
    ObserveInteraction(false);
    if (SaveInputAfter > 0 && FPlatformTime::Seconds() >= SaveInputAfter) SaveInputPreferences();
    UpdateBackgroundPower();
    TickAdaptiveRenderQuality();
    RefreshRenderQualityScenePolicy();
    UpdateAccessibleSubtrees();
}

void ABreziPlayerController::TryCompleteInitialTour()
{
    if (!InitialTour.IsPending()) return;
    const UBreziGameViewportClient* Presentation = GEngine ? Cast<UBreziGameViewportClient>(GEngine->GameViewport) : nullptr;
    // The Mac inner viewport registers and fits the window after initial ticks.
    // Capturing earlier can bind the pointer before its final input host exists.
    const bool bPresentationReady = !Presentation || GIsEditor || Presentation->IsPresentationReadyForCurrentOutput();
    const bool bReady = TwinPawn() && TwinPawn()->HasViewpoints() && bPresentationReady
        && GEngine && GEngine->GameViewport && GEngine->GameViewport->GetWindow().IsValid();
    // Do not race Cocoa's transition or turn the release of a launch click into
    // a game gesture. A held button times out into a usable, unlocked menu.
    const bool bForeground = HasForegroundWindow();
    const bool bBlocked = bForeground && (!FSlateApplication::Get().GetPressedMouseButtons().IsEmpty()
        || FSlateApplication::Get().IsDragDropping() || FSlateApplication::Get().GetActiveModalWindow().IsValid());
    ReadyTicks = bReady && !bBlocked ? ReadyTicks + 1 : 0;
    ++PendingTicks;
    if (!bWalkthroughAutomation && ReadyTicks < 3)
    {
        if (PendingTicks < 300) return;
        InitialTour.Pause();
        if (!bReady)
        {
            // A resized drawable can temporarily fail the exact pixel check.
            // Keep the menu accessible, and let a later resume retry entry.
            if (PendingTicks == 300) PauseGameplay(false);
            return;
        }
    }
    const BreziNavigation::TourStartupAction Action = InitialTour.CompleteIfReady(bReady, bWalkthroughAutomation || bForeground);
    if (Action == BreziNavigation::TourStartupAction::Wait) return;
    const bool bEntered = TwinPawn()->StartWalkingTour();
    if (bEntered)
    {
        FString Weather, ViewId;
        const bool bWeatherView = Action == BreziNavigation::TourStartupAction::EnterAndResume
            && FParse::Param(FCommandLine::Get(), TEXT("BreziCaptureUI"))
            && (bWeatherCapture || FParse::Value(FCommandLine::Get(), TEXT("BreziWeather="), Weather)
                || FParse::Value(FCommandLine::Get(), TEXT("BreziWeatherStrength="), Weather));
        if (FParse::Value(FCommandLine::Get(), TEXT("BreziView="), ViewId) && ViewId != TEXT("interior")
            && (bWeatherView || FParse::Param(FCommandLine::Get(), TEXT("BreziTechnicalQA"))
                || (bTechnicalPanelEnabled && (ViewId == TEXT("room-1-07") || ViewId == TEXT("boiler")
                    || ViewId.StartsWith(TEXT("living-"))))))
        {
            if (const auto* View = TwinPawn()->GetViewpoints().FindByPredicate(
                [&ViewId](const FBreziViewpoint& Entry) { return Entry.Id == ViewId; }))
            {
                if (View->bWalking) TwinPawn()->SelectWalkingView(ViewId);
                else TwinPawn()->SelectView(ViewId, true);
            }
        }
    }
    if (bEntered && Action == BreziNavigation::TourStartupAction::EnterAndResume)
    {
        ResumeGameplay();
        if (bWeatherCapture && IsGameplayActive())
        {
            ToggleWeatherPanel();
            if (FParse::Param(FCommandLine::Get(), TEXT("BreziCaptureUI"))
                && FParse::Param(FCommandLine::Get(), TEXT("BreziWeatherPanelTest"))) WeatherPhase = 0;
        }
    }
    else PauseGameplay(HasForegroundWindow());
}

void ABreziPlayerController::UpdateAccessibleSubtrees()
{
    // Visibility alone does not filter UE's Mac accessibleChildren list. These stable,
    // nonaccessible container widgets exclude whole inactive subtrees without rebuilding UI.
    const bool bShowFeedback = bControlsOpen && TwinPawn() && !TwinPawn()->GetNavigationMessage().IsEmpty();
    if (!bShowFeedback && bControlsOpen && HasForegroundWindow() && NavigationFeedback.IsValid() && FSlateApplication::IsInitialized()
        && FSlateApplication::Get().GetKeyboardFocusedWidget() == NavigationFeedback)
        FocusControl(WalkingModeControl);
    if (ControlsAXContainer.IsValid()) ControlsAXContainer->SetCanChildrenBeAccessible(bControlsOpen);
    if (FeedbackAXContainer.IsValid()) FeedbackAXContainer->SetCanChildrenBeAccessible(bShowFeedback);
    if (GameplayAXContainer.IsValid()) GameplayAXContainer->SetCanChildrenBeAccessible(!bControlsOpen);
    if (TechnicalPanel) TechnicalPanel->SetCanChildrenBeAccessible(IsTechnicalRoomPanelVisible());
    if (ChimneyPanel) ChimneyPanel->SetCanChildrenBeAccessible(IsChimneyPanelVisible());
    if (WeatherPanel) WeatherPanel->SetCanChildrenBeAccessible(!bControlsOpen && bWeatherPanelOpen);
    if (ToolbarAXContainer.IsValid()) ToolbarAXContainer->SetCanChildrenBeAccessible(!bControlsOpen && bHudCursor && !bWeatherPanelOpen);
    if (HomeAXContainer.IsValid()) HomeAXContainer->SetCanChildrenBeAccessible(bControlsOpen && MenuSection == 3);
    if (InteractionAXContainer.IsValid()) InteractionAXContainer->SetCanChildrenBeAccessible(!InteractionPrompt().IsEmpty());
    if (MovementAXContainer.IsValid()) MovementAXContainer->SetCanChildrenBeAccessible(!bControlsOpen && bHudCursor && TwinPawn() && (TwinPawn()->IsWalkingMode() || TwinPawn()->IsFlightMode()));
    if (FlightMovementAXContainer.IsValid()) FlightMovementAXContainer->SetCanChildrenBeAccessible(!bControlsOpen && bHudCursor && TwinPawn() && TwinPawn()->IsFlightMode());
    if (RoomsAXContainer.IsValid()) RoomsAXContainer->SetCanChildrenBeAccessible(bControlsOpen && MenuSection == 0);
    if (AtmosphereAXContainer.IsValid()) AtmosphereAXContainer->SetCanChildrenBeAccessible(bControlsOpen && MenuSection == 1);
    if (InputAXContainer.IsValid()) InputAXContainer->SetCanChildrenBeAccessible(bControlsOpen && MenuSection == 2);
}

void ABreziPlayerController::OnPossess(APawn* InPawn)
{
    Super::OnPossess(InPawn);
    if (HasActorBegunPlay() && InPawn && InPawn->HasActorBegunPlay()) RefreshInterface();
}

void ABreziPlayerController::RefreshInterface()
{
    if (ABreziPawn* Pawn = TwinPawn()) { Pawn->SetReducedMotion(bReducedMotion); Pawn->SetLookSensitivity(MouseSensitivity); }
    if (IsLocalController() && HasActorBegunPlay())
    {
        if (Interface.IsValid()) UpdateViewButtons();
        else BuildInterface();
    }
}

void ABreziPlayerController::SetupInputComponent()
{
    Super::SetupInputComponent();
    InputComponent->BindKey(EKeys::RightMouseButton, IE_Pressed, this, &ABreziPlayerController::BeginPointerNavigation);
    InputComponent->BindKey(EKeys::RightMouseButton, IE_Released, this, &ABreziPlayerController::EndPointerNavigation);
    InputComponent->BindKey(EKeys::Escape, IE_Pressed, this, &ABreziPlayerController::HandleEscape);
    InputComponent->BindKey(EKeys::T, IE_Pressed, this, &ABreziPlayerController::ToggleWeatherShortcut);
    InputComponent->BindKey(EKeys::K, IE_Pressed, this, &ABreziPlayerController::CycleNearbyLayout).bConsumeInput = false;
    InputComponent->BindKey(EKeys::Tab, IE_Pressed, this, &ABreziPlayerController::ToggleHudCursor);
    InputComponent->BindKey(EKeys::F1, IE_Pressed, this, &ABreziPlayerController::ToggleControls);
    InputComponent->BindKey(EKeys::F2, IE_Pressed, this, &ABreziPlayerController::ToggleNavigation);
    // E also drives the pawn's flight-height axis. Interaction is walking-only;
    // let that key reach the pawn input component in both modes.
    InputComponent->BindKey(EKeys::E, IE_Pressed, this, &ABreziPlayerController::PressInteract).bConsumeInput = false;
    InputComponent->BindKey(EKeys::E, IE_Released, this, &ABreziPlayerController::ReleaseInteract).bConsumeInput = false;
    InputComponent->BindKey(EKeys::LeftMouseButton, IE_Pressed, this, &ABreziPlayerController::ClickInteract);
    InputComponent->BindKey(EKeys::V, IE_Pressed, this, &ABreziPlayerController::TogglePersonCamera);
    InputComponent->BindKey(EKeys::R, IE_Pressed, this, &ABreziPlayerController::RecenterPersonCamera);
    InputComponent->BindKey(EKeys::MouseScrollUp, IE_Pressed, this, &ABreziPlayerController::ZoomIn);
    InputComponent->BindKey(EKeys::MouseScrollDown, IE_Pressed, this, &ABreziPlayerController::ZoomOut);
    // Keyboard zoom uses the same bounded orbit radius as the wheel. The extra
    // Shift chord covers the main + key; keypad +/- have native Mac key mappings.
    InputComponent->BindKey(EKeys::Equals, IE_Pressed, this, &ABreziPlayerController::ZoomIn);
    InputComponent->BindKey(FInputChord(EKeys::Equals, true, false, false, false), IE_Pressed, this, &ABreziPlayerController::ZoomIn);
    InputComponent->BindKey(EKeys::Hyphen, IE_Pressed, this, &ABreziPlayerController::ZoomOut);
    // Layout-independent fallback: macOS Fn + Up/Down emits PageUp/PageDown.
    InputComponent->BindKey(EKeys::PageUp, IE_Pressed, this, &ABreziPlayerController::ZoomIn);
    InputComponent->BindKey(EKeys::PageDown, IE_Pressed, this, &ABreziPlayerController::ZoomOut);
    InputComponent->BindKey(EKeys::Add, IE_Pressed, this, &ABreziPlayerController::ZoomIn);
    InputComponent->BindKey(EKeys::Subtract, IE_Pressed, this, &ABreziPlayerController::ZoomOut);
    InputComponent->BindKey(EKeys::N, IE_Pressed, this, &ABreziPlayerController::ToggleTimeOfDay);
#if PLATFORM_MAC
    // The packaged/standalone inner viewport preserves raw key codes. PIE keeps
    // its existing engine viewport and legacy bindings; it is a separate route.
    // Never bind this fallback in the app: BindKey permits extra Command modifiers.
    if (GIsEditor)
#endif
    {
        InputComponent->BindKey(EKeys::One, IE_Pressed, this, &ABreziPlayerController::SelectViewKey);
        InputComponent->BindKey(EKeys::Two, IE_Pressed, this, &ABreziPlayerController::SelectViewKey);
        InputComponent->BindKey(EKeys::Three, IE_Pressed, this, &ABreziPlayerController::SelectViewKey);
        InputComponent->BindKey(EKeys::Four, IE_Pressed, this, &ABreziPlayerController::SelectViewKey);
    }
    InputComponent->BindKey(EKeys::M, IE_Pressed, this, &ABreziPlayerController::ToggleCameraMode);
    InputComponent->BindKey(EKeys::H, IE_Pressed, this, &ABreziPlayerController::ToggleFreeFlightShortcut);
}

void ABreziPlayerController::BeginNavigation()
{
    StartNavigation(BreziNavigation::CaptureSource::Latched);
}

void ABreziPlayerController::BeginPointerNavigation()
{
    if (TwinPawn() && !TwinPawn()->IsWalkingMode()) StartNavigation(BreziNavigation::CaptureSource::PointerHold);
}

void ABreziPlayerController::EndPointerNavigation()
{
    if (NavigationCapture.ReleasePointer()) PauseGameplay();
}

void ABreziPlayerController::StartNavigation(BreziNavigation::CaptureSource Source)
{
    ABreziPawn* Pawn = TwinPawn();
    // Repeated pointer presses must not replace the control we return to on Escape.
    if (bControlsOpen || !Pawn || !Pawn->HasViewpoints() || Pawn->IsNavigating()) return;
    if (bWalkthroughAutomation)
    {
        if (!NavigationCapture.BeginAutomation(Source, true)) return;
        Pawn->SetNavigating(true);
        if (PlayerInput) PlayerInput->FlushPressedKeys();
        return; // Synthetic engine input never changes native cursor, capture or focus.
    }
    if (!NavigationCapture.Begin(Source, true, HasForegroundWindow())) return;
    if (FSlateApplication::IsInitialized()) FocusBeforeNavigation = FSlateApplication::Get().GetKeyboardFocusedWidget();
    Pawn->SetNavigating(true);
    Pawn->SetMouseLookEnabled(true);
    ShowHudHints();
    bHudCursor = false;
    if (PlayerInput) PlayerInput->FlushPressedKeys();
    PointerGuard.Reset();
    ApplyPointerMode(true);
}

void ABreziPlayerController::ToggleNavigation()
{
    if (TwinPawn() && TwinPawn()->IsNavigating()) PauseGameplay();
    else ResumeGameplay();
}

void ABreziPlayerController::EndNavigation()
{
    bWeatherPanelOpen = false;
    bWeatherReturnToCursor = false;
    InteractionHold.Cancel();
    HeldTarget.Reset();
    bHudCursorDoor = false;
    StopHudMovement();
    bHudCursor = false;
    NavigationCapture.Stop();
    if (ABreziPawn* Pawn = TwinPawn()) { Pawn->SetNavigating(false); Pawn->SetMouseLookEnabled(false); }
    if (PlayerInput) PlayerInput->FlushPressedKeys();
    if (bWalkthroughAutomation) return;
    PointerGuard.Reset();
    ApplyPointerMode(false);
    FocusBeforeNavigation.Reset();
}

void ABreziPlayerController::ApplyPointerMode(bool bLook)
{
    bShowMouseCursor = !bLook;
    UGameViewportClient* Viewport = GetWorld() ? GetWorld()->GetGameViewport() : nullptr;
    if (!Viewport) return;
    if (bLook)
    {
        FInputModeGameOnly Mode;
        Mode.SetConsumeCaptureMouseDown(false);
        SetInputMode(Mode);
        Viewport->SetMouseLockMode(EMouseLockMode::LockAlways);
    }
    else
    {
        FInputModeGameAndUI Mode;
        Mode.SetHideCursorDuringCapture(false);
        Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
        SetInputMode(Mode);
        Viewport->SetMouseCaptureMode(bHudCursor ? EMouseCaptureMode::CaptureDuringMouseDown : EMouseCaptureMode::NoCapture);
    }
    ClearMouseLookTransition();
}

void ABreziPlayerController::CheckPointerMode()
{
#if PLATFORM_MAC
    if (InitialTour.IsPending() || !HasForegroundWindow() || !TwinPawn()
        || FApp::IsUnattended() || NavigationCapture.GetSource() == BreziNavigation::CaptureSource::PointerHold) return;
    auto& Slate = FSlateApplication::Get();
    const TSharedPtr<SViewport> Scene = GEngine->GameViewport->GetGameViewportWidget();
    if (!Scene || Slate.GetActiveModalWindow().IsValid() || Slate.IsDragDropping()
        || Slate.AnyMenusVisible() || IsEditingText()) return;
    const bool bLooking = NavigationCapture.GetSource() == BreziNavigation::CaptureSource::Latched
        && TwinPawn()->IsNavigating() && !bControlsOpen && !bHudCursor;
    if (!bLooking && !bControlsOpen && !bHudCursor) return;
    const bool bCaptured = Scene->HasMouseCapture();
    const bool bRaw = Slate.IsUsingHighPrecisionMouseMovment();
    // An ordinary Slate button/slider can own capture, too. Do not steal it.
    const bool bAvailable = Slate.GetPressedMouseButtons().IsEmpty()
        && (!Slate.HasAnyMouseCaptor() || bCaptured || bRaw);
    const auto Action = PointerGuard.Observe(bAvailable, bLooking, bCaptured, Scene->HasKeyboardFocus(), bRaw);
    if (Action == BreziNavigation::Repair::None) return;
    if (Action == BreziNavigation::Repair::Pause) { PauseGameplay(); return; }
    ApplyPointerMode(Action == BreziNavigation::Repair::Capture);
    Slate.QueryCursor();
#endif
}

void ABreziPlayerController::ClearMouseLookTransition()
{
    ClearStoredMouseLook(PlayerInput);
    bDiscardMouseLookOnNextInput = true;
}

void ABreziPlayerController::PreProcessInput(float DeltaTime, bool bGamePaused)
{
    Super::PreProcessInput(DeltaTime, bGamePaused);
    if (bDiscardMouseLookOnNextInput) ClearStoredMouseLook(PlayerInput);
}

void ABreziPlayerController::PostProcessInput(float DeltaTime, bool bGamePaused)
{
    Super::PostProcessInput(DeltaTime, bGamePaused);
    if (!bDiscardMouseLookOnNextInput) return;
    // A capture-mode bind can run inside this very input pass, after axis
    // delegates were gathered. Drop that pass's queued look as well as any
    // cursor-warp samples. WASD is processed normally, with no timer or focus change.
    bDiscardMouseLookOnNextInput = false;
    ClearStoredMouseLook(PlayerInput);
    if (ABreziPawn* Pawn = TwinPawn())
        Pawn->SetMouseLookEnabled(!bControlsOpen && !bHudCursor && Pawn->IsNavigating());
}

bool ABreziPlayerController::HasForegroundWindow() const
{
    if (!IsLocalController() || !FSlateApplication::IsInitialized() || !FSlateApplication::Get().IsActive()
        || !GEngine || !GEngine->GameViewport) return false;
    const TSharedPtr<SWindow> Window = GEngine->GameViewport->GetWindow();
    return Window.IsValid() && Window->IsActive();
}

bool ABreziPlayerController::IsGameplayActive() const
{
    return !bWalkthroughAutomation && IsNavigationInputActive();
}

bool ABreziPlayerController::IsInTechnicalRoom() const
{
    const ABreziPawn* Pawn = TwinPawn();
    if (!Pawn || !Pawn->HasViewpoints()) return false;
    // ROOM-1-07 in the C/B/B walking contract, in centimetres. The actor is
    // the walking capsule (even in third person) or the eye of a fixed view.
    static const FBox Room(FVector(969.1, 8.8, 0), FVector(1231, 279.9, 260));
    const FVector Position = Pawn->GetActorLocation();
    if (Room.IsInsideOrOn(Position)) return true;
    // The clear floor stops at the inner wall face. Both door leaves sit
    // further out in their reveals. Walking up to a closed door and backing
    // away is still the same visit. Use the door centres and a small deadband.
    if (Position.Z < Room.Min.Z || Position.Z > Room.Max.Z) return false;
    const double Margin = bInTechnicalRoom ? 3.0 : -3.0;
    const bool bSideDoor = Position.Y >= 48.1 && Position.Y <= 121.9
        && Position.X >= Room.Max.X && Position.X <= 1269.0 + Margin;
    const bool bKitchenDoor = Position.X >= 1092.1 && Position.X <= 1162.1
        && Position.Y <= Room.Min.Y && Position.Y >= -24.6 - Margin;
    return bSideDoor || bKitchenDoor;
}

bool ABreziPlayerController::IsTechnicalRoomPanelVisible() const
{
    return bTechnicalPanelEnabled && bInTechnicalRoom && bHomeReady && Home->HasTechnicalLayouts()
        && !bControlsOpen && !bWeatherPanelOpen && (!DestinationAnchor || !DestinationAnchor->IsOpen());
}

void ABreziPlayerController::UpdateTechnicalRoom(float DeltaSeconds)
{
    if (!bTechnicalPanelEnabled || !bHomeReady || !Home->HasTechnicalLayouts()
        || InitialTour.IsPending() || !TwinPawn() || !TwinPawn()->HasViewpoints()) return;

    // Only physical entry starts a new visit. The selected exterior chimney
    // stays visible after leaving, and menus never change the selection.
    const bool bInside = IsInTechnicalRoom();
    if (bInTechnicalRoom != bInside)
    {
        bInTechnicalRoom = bInside;
        TechnicalResetDelay = bInside && Home->GetTechnicalLayout() != 0 ? 0.f : -1.f;
        if (!bInside && bHudCursor && TechnicalPanel && TechnicalPanel->HasFocusedDescendants())
            FocusControl(DestinationButton);
    }
    // If the default would intersect the player, wait for a clear spot.
    if (TechnicalResetDelay >= 0.f && (TechnicalResetDelay -= DeltaSeconds) <= 0.f)
        TechnicalResetDelay = Home->SetTechnicalLayout(0) ? -1.f : 0.35f;

    if (TechnicalQALayout != INDEX_NONE && (IsTechnicalRoomPanelVisible() || !bInside))
    {
        // Explicit QA also photographs the outside stack with the HUD hidden.
        const int32 Layout = TechnicalQALayout;
        TechnicalQALayout = INDEX_NONE;
        if (Layout >= 0 && Layout < Home->GetTechnicalLayoutCount())
        {
            if (bInside) ChooseTechnicalLayout(Layout);
            else Home->SetTechnicalLayout(Layout);
        }
    }
}

bool ABreziPlayerController::ChooseTechnicalLayout(int32 Layout)
{
    if (!IsTechnicalRoomPanelVisible() || !IsInTechnicalRoom()
        || Layout < 0 || Layout >= Home->GetTechnicalLayoutCount()) return false;
    TechnicalResetDelay = -1.f;
    if (Layout == Home->GetTechnicalLayout()) return true;
    InteractionHold.Cancel();
    HeldTarget.Reset();
    return Home->SetTechnicalLayout(Layout);
}

bool ABreziPlayerController::IsNearStove() const
{
    const ABreziPawn* Pawn = TwinPawn();
    if (!Pawn || !Pawn->HasViewpoints()) return false;
    // Use the walker, not the third-person camera. Clip to the actual room
    // faces: the terrace and the other side of the west wall are very close.
    const FVector P = Pawn->GetActorLocation();
    if (P.X < 634.3 || P.Y < -823.5 || P.Z < 0 || P.Z > 250.) return false;
    // Both stacks use the same camera. Its distance to the straight stove
    // is 218 cm, so an explicit view of either choice must show the panel.
    constexpr double ApproachCm = 222.;
    const double Range = ApproachCm + (bNearStove ? 34. : 0.);
    return bHomeReady && Home->HasChimneyVariants()
        && FVector::DistSquared2D(P,Home->GetStovePoint()) <= Range*Range;
}

bool ABreziPlayerController::IsChimneyPanelVisible() const
{
    return bTechnicalPanelEnabled && bNearStove && bHomeReady && Home->HasChimneyVariants()
        && !bControlsOpen && !bWeatherPanelOpen && (!DestinationAnchor || !DestinationAnchor->IsOpen());
}

void ABreziPlayerController::UpdateChimneyPanel()
{
    if (!bTechnicalPanelEnabled || !bHomeReady || !Home->HasChimneyVariants() || InitialTour.IsPending()) return;
    if (bTestChimneyWalk && TwinPawn() && TwinPawn()->HasViewpoints())
    {
        bTestChimneyWalk = false;
        bTestChimneySwitch = TwinPawn()->SelectWalkingView(TEXT("living-k1-angle"));
    }
    // Test the same scoped interaction as E. A close-up is an orbit view,
    // so stand at the validated deck point before aiming, then restore it.
    if (bTestCleanout && TwinPawn() && TwinPawn()->HasViewpoints())
    {
        bTestCleanout = false;
        const FString Id = TEXT("living-plewa-cleanout");
        CleanoutProbe = TEXT("no deck support");
        if (TwinPawn()->SelectWalkingView(Id))
        {
            FVector Eye; FRotator Look;
            TwinPawn()->GetInteractionView(Eye, Look);
            const FVector Handle(663.6,-882.7,67.);
            if (!Home->AimAt(Eye,Handle-Eye)) CleanoutProbe = TEXT("no target");
            else if (Home->GetTargetId()!=TEXT("K1-CLEANOUT")) CleanoutProbe = Home->GetTargetId();
            else CleanoutProbe = Home->Interact() ? TEXT("opened") : TEXT("blocked");
            TwinPawn()->SelectView(Id,true);
        }
    }
    const bool bHere = IsNearStove();
    if (bHere != bNearStove)
    {
        bNearStove = bHere;
        if (!bHere && bHudCursor && ChimneyPanel && ChimneyPanel->HasFocusedDescendants())
            FocusControl(DestinationButton);
        UpdateAccessibleSubtrees();
    }
    // Keep the chosen cap and inspection door when the resident goes outside.
    if (bTestChimneySwitch && IsChimneyPanelVisible())
    {
        bTestChimneySwitch = false;
        CycleNearbyLayout();
    }
}

bool ABreziPlayerController::ChooseChimneyVariant(int32 Variant)
{
    if (!IsChimneyPanelVisible() || !IsNearStove()) return false;
    if (Variant == Home->GetChimneyVariant()) return true;
    InteractionHold.Cancel();
    HeldTarget.Reset();
    return Home->SetChimneyVariant(Variant);
}

void ABreziPlayerController::CycleNearbyLayout()
{
    if ((!IsTechnicalRoomPanelVisible() && !IsChimneyPanelVisible()) || IsEditingText()) return;
    if (IsInputKeyDown(EKeys::LeftCommand) || IsInputKeyDown(EKeys::RightCommand)
        || IsInputKeyDown(EKeys::LeftControl) || IsInputKeyDown(EKeys::RightControl)
        || IsInputKeyDown(EKeys::LeftAlt) || IsInputKeyDown(EKeys::RightAlt)) return;
    if (IsChimneyPanelVisible()) ChooseChimneyVariant(1 - Home->GetChimneyVariant());
    else ChooseTechnicalLayout(Home->GetTechnicalLayout() == 0 ? 1 : 0);
}

TSharedRef<FJsonObject> ABreziPlayerController::GetGameplayUIDiagnostics() const
{
    TSharedRef<FJsonObject> Result = MakeShared<FJsonObject>();
    Result->SetStringField(TEXT("context"), bControlsOpen ? TEXT("pause") : TEXT("play"));
    Result->SetBoolField(TEXT("controlsOpen"), bControlsOpen);
    Result->SetNumberField(TEXT("menuSection"), MenuSection);
    Result->SetBoolField(TEXT("automationActive"), bWalkthroughAutomation);
    Result->SetBoolField(TEXT("navigationActive"), TwinPawn() && TwinPawn()->IsNavigating());
    Result->SetBoolField(TEXT("gameplayActive"), IsGameplayActive());
    Result->SetBoolField(TEXT("applicationForeground"), HasForegroundWindow());
    auto Adaptive = MakeShared<FJsonObject>();
    Adaptive->SetBoolField(TEXT("active"), IsRenderQualitySelected(BreziRenderQuality::Profile::Automatic));
    Adaptive->SetNumberField(TEXT("screenPercentage"), AdaptiveQuality.Screen);
    Adaptive->SetNumberField(TEXT("renderLines"), AdaptiveQuality.RenderLines());
    Adaptive->SetNumberField(TEXT("outputLines"), AdaptiveQuality.OutputLines);
    Adaptive->SetNumberField(TEXT("changes"), AdaptiveQuality.Changes);
    Adaptive->SetNumberField(TEXT("smoothedFrameMs"), AdaptiveQuality.SmoothedMs);
    Adaptive->SetNumberField(TEXT("gameThreadMs"), AdaptiveQuality.GameThreadMs);
    Adaptive->SetBoolField(TEXT("cpuLimited"), AdaptiveQuality.CpuLimited);
    Adaptive->SetBoolField(TEXT("performanceActive"), IsRenderQualitySelected(BreziRenderQuality::Profile::Performance));
    Adaptive->SetNumberField(TEXT("tier"), AdaptiveQuality.Tier);
    Adaptive->SetNumberField(TEXT("targetFps"), AdaptiveQuality.TargetFps);
    Adaptive->SetNumberField(TEXT("recipeRevision"), BreziRenderQuality::RecipeRevision);
    Result->SetObjectField(TEXT("automaticQuality"), Adaptive);
    Result->SetBoolField(TEXT("homeReady"), bHomeReady);
    Result->SetBoolField(TEXT("nearStove"), IsNearStove());
    Result->SetBoolField(TEXT("chimneyPanelVisible"), IsChimneyPanelVisible());
    Result->SetNumberField(TEXT("chimneyVariant"), bHomeReady ? Home->GetChimneyVariant() : INDEX_NONE);
    Result->SetBoolField(TEXT("verticalFlueVisible"), bHomeReady && Home->IsChimneyVisible(0));
    Result->SetBoolField(TEXT("masonryStackVisible"), bHomeReady && Home->IsChimneyVisible(1));
    if (!CleanoutProbe.IsEmpty()) Result->SetStringField(TEXT("cleanoutProbe"),CleanoutProbe);
    Result->SetNumberField(TEXT("cleanoutLevel"), bHomeReady ? Home->GetLevel(TEXT("K1-CLEANOUT")) : 0.);
    Result->SetBoolField(TEXT("technicalInRoom"), IsInTechnicalRoom());
    Result->SetBoolField(TEXT("technicalPanelVisible"), IsTechnicalRoomPanelVisible());
    Result->SetNumberField(TEXT("technicalLayout"), bHomeReady ? Home->GetTechnicalLayout() : INDEX_NONE);
    Result->SetNumberField(TEXT("technicalLayoutCount"), bHomeReady ? Home->GetTechnicalLayoutCount() : 0);
    if (!DashboardChecks.IsEmpty())
    {
        Result->SetBoolField(TEXT("dashboardPassed"), bDashboardPassed);
        Result->SetArrayField(TEXT("dashboardSteps"), DashboardChecks);
    }
    Result->SetBoolField(TEXT("hudCursor"), bHudCursor);
    Result->SetBoolField(TEXT("weatherPanelOpen"), bWeatherPanelOpen);
    Result->SetNumberField(TEXT("weatherControlCount"), WeatherControls.Num());
    if (bWeatherPanelOpen && WeatherPanel)
    {
        const auto Size = WeatherPanel->GetCachedGeometry().GetLocalSize();
        Result->SetNumberField(TEXT("weatherPanelWidth"), Size.X);
        Result->SetNumberField(TEXT("weatherPanelHeight"), Size.Y);
    }
    Result->SetBoolField(TEXT("weatherPanelPassed"), bWeatherPassed);
    Result->SetStringField(TEXT("weatherPanelFailure"), WeatherFailure);
    Result->SetBoolField(TEXT("hintVisible"), !bControlsOpen && HintOpacity() > 0);
    if (Home) Result->SetObjectField(TEXT("home"), Home->GetDiagnostics());
    if (Atmosphere)
    {
        Result->SetObjectField(TEXT("atmosphere"), Atmosphere->Readback());
        Result->SetNumberField(TEXT("weatherMode"), Atmosphere->GetWeatherMode());
        Result->SetNumberField(TEXT("weatherStrength"), Atmosphere->GetWeatherStrength());
        Result->SetNumberField(TEXT("hour"), Atmosphere->GetHour());
        Result->SetNumberField(TEXT("requestedHour"), Atmosphere->GetRequestedHour());
        Result->SetNumberField(TEXT("nightAlpha"), Atmosphere->GetNightAlpha());
        Result->SetBoolField(TEXT("lightingTransition"), Atmosphere->IsTransitioning());
    }
    return Result;
}

bool ABreziPlayerController::IsNavigationInputActive() const
{
    return BreziNavigation::NavigationInputActive(TwinPawn() && TwinPawn()->IsNavigating(), bControlsOpen,
        bWalkthroughAutomation ? false : HasForegroundWindow(), bWalkthroughAutomation);
}

bool ABreziPlayerController::BeginWalkthroughAutomation()
{
    FString Fixture;
    if (bWalkthroughAutomation || !IsLocalController() || !GetWorld() || !GetWorld()->IsGameWorld()
        || !TwinPawn() || !PlayerInput || TwinPawn()->IsNavigating()
        || NavigationCapture.GetSource() != BreziNavigation::CaptureSource::None
        || !FParse::Value(FCommandLine::Get(), TEXT("BreziWalkthrough="), Fixture) || Fixture.IsEmpty()) return false;
    bWalkthroughAutomation = true;
    InitialTour.Cancel();
    bControlsOpen = false;
    TwinPawn()->SetNavigating(false);
    PlayerInput->FlushPressedKeys();
    UE_LOG(LogTemp, Display, TEXT("BreziWalkthroughAutomation started engineInputOnly=1 nativeMouseCapture=0 nativeKeyboardFocusVerified=0"));
    return true;
}

void ABreziPlayerController::EndWalkthroughAutomation()
{
    if (!bWalkthroughAutomation) return;
    EndNavigation(); // Clear synthetic input while the no-focus branch is still active.
    bWalkthroughAutomation = false;
    bControlsOpen = true;
    InitialTour.Cancel();
    UE_LOG(LogTemp, Display, TEXT("BreziWalkthroughAutomation ended engineInputCleared=1 nativeMouseCapture=0"));
}

void ABreziPlayerController::PauseGameplay(bool bFocusMenu)
{
    if (DestinationAnchor.IsValid()) DestinationAnchor->SetIsOpen(false);
    InitialTour.Pause();
    EndNavigation();
    bControlsOpen = true;
    UpdateAccessibleSubtrees();
    if (!bWalkthroughAutomation && bFocusMenu && HasForegroundWindow()) FocusControl(NavigationButton);
}

void ABreziPlayerController::ResumeGameplay()
{
    if (!bWalkthroughAutomation && !HasForegroundWindow()) return;
    if (InitialTour.IsPending())
    {
        InitialTour.RequestResume(HasForegroundWindow());
        TryCompleteInitialTour();
        return;
    }
    if (bHudCursor) EndNavigation();
    ConfirmSaveName.Reset();
    bControlsOpen = false;
    BeginNavigation();
    if (!TwinPawn() || !TwinPawn()->IsNavigating()) bControlsOpen = true;
    UpdateAccessibleSubtrees();
}

void ABreziPlayerController::OnApplicationDeactivated()
{
    if (bWalkthroughAutomation || (Home && Home->HasQA())) return;
    NavigationCapture.LoseForeground();
    PauseGameplay(false);
}

void ABreziPlayerController::Interact()
{
    ABreziPawn* Pawn = TwinPawn();
    if (bWeatherPanelOpen || !IsNavigationInputActive() || !Pawn || !Pawn->IsWalkingMode()) return;
    if (!bWalkthroughAutomation && bHomeReady && (!Home->GetPrompt().IsEmpty() || Pawn->HasHomePose()))
    {
        Home->Interact();
        return;
    }
    if (Doors && !Pawn->HasHomePose())
    {
        if (!bHudCursor) Doors->Interact();
        else if (bHudCursorDoor) Doors->InteractSelected();
    }
}

void ABreziPlayerController::UpdateCursorTarget()
{
    bHudCursorDoor = false;
    if (bWeatherPanelOpen || !bHudCursor || !IsGameplayActive() || !TwinPawn()->IsWalkingMode()
        || (DestinationAnchor && DestinationAnchor->IsOpen())) return;
    FVector Origin, Direction;
    if (!DeprojectMousePositionToWorld(Origin, Direction)) return;
    if (bHomeReady && Home->AimAt(Origin, Direction)) return;
    if (Doors && !TwinPawn()->HasHomePose()) bHudCursorDoor = Doors->AimAt(Origin, Direction);
}

void ABreziPlayerController::ClickInteract()
{
    if (bWeatherPanelOpen || !IsGameplayActive() || !TwinPawn()->IsWalkingMode() || InteractionHold.IsArmed()) return;
    if (bHudCursor)
    {
        if (DestinationAnchor.IsValid() && DestinationAnchor->IsOpen()) return;
        UpdateCursorTarget();
        if (!TwinPawn()->HasHomePose() && !bHudCursorDoor && (!bHomeReady || Home->GetPrompt().IsEmpty())) return;
    }
    Interact();
}

void ABreziPlayerController::PressInteract()
{
    if (bWeatherPanelOpen || !IsNavigationInputActive() || !TwinPawn()->IsWalkingMode()) return;
    if (bHudCursor)
    {
        if (DestinationAnchor && DestinationAnchor->IsOpen()) return;
        UpdateCursorTarget();
    }
    if (bWalkthroughAutomation || !bHomeReady) { Interact(); return; }
    if (InteractionHold.IsArmed()) return;
    HeldTarget = Home->GetTargetId();
    if (InteractionHold.Begin(!HeldTarget.IsEmpty() && !SecondaryPrompt().IsEmpty(), FPlatformTime::Seconds())
        == BreziInterface::Gesture::Primary) Interact();
}

void ABreziPlayerController::ReleaseInteract()
{
    ObserveInteraction(true);
}

void ABreziPlayerController::ObserveInteraction(bool bReleased)
{
    if (!InteractionHold.IsArmed()) return;
    const bool bSame = bHomeReady && IsGameplayActive() && TwinPawn()->IsWalkingMode() && HeldTarget == Home->GetTargetId();
    const auto Action = InteractionHold.Observe(FPlatformTime::Seconds(), bSame, bReleased);
    if (Action == BreziInterface::Gesture::Primary) Home->Interact();
    if (Action == BreziInterface::Gesture::Alternate) Home->Interact(true);
}

FText ABreziPlayerController::InteractionPrompt() const
{
    if (bWeatherPanelOpen || !IsGameplayActive() || !TwinPawn()->IsWalkingMode()) return FText::GetEmpty();
    if (bHomeReady && !Home->GetPrompt().IsEmpty()) return Home->GetPrompt();
    return Doors && !TwinPawn()->HasHomePose() && (!bHudCursor || bHudCursorDoor) ? Doors->GetPrompt() : FText::GetEmpty();
}

FText ABreziPlayerController::SecondaryPrompt() const
{
    return bHomeReady && !InteractionPrompt().IsEmpty() && !TwinPawn()->HasHomePose() ? Home->GetAlternatePrompt() : FText::GetEmpty();
}

bool ABreziPlayerController::IsEditingText() const
{
    const auto HasFocus = [](const TSharedPtr<SEditableTextBox>& Input)
        { return Input.IsValid() && (Input->HasKeyboardFocus() || Input->HasFocusedDescendants()); };
    return HasFocus(AvatarHeightInput) || HasFocus(SceneNameInput);
}

void ABreziPlayerController::FocusControl(const TSharedPtr<SWidget>& Widget)
{
    if (bWalkthroughAutomation || !Widget.IsValid() || !FSlateApplication::IsInitialized()) return;
    FSlateApplication::Get().SetKeyboardFocus(Widget, EFocusCause::Navigation);
    if (bWeatherPanelOpen && WeatherScroll && WeatherControls.Contains(Widget) && Widget != WeatherControls.Last())
        WeatherScroll->ScrollDescendantIntoView(Widget, false, EDescendantScrollDestination::IntoView, 4.f);
    if (bControlsOpen && ControlsScrollBox.IsValid() && (ViewControls.Contains(Widget) || AtmosphereControls.Contains(Widget) || InputControls.Contains(Widget)
        || SceneControls.Contains(Widget) || SavedSceneControls.Contains(Widget) || GroupControls.Contains(Widget) || ItemControls.Contains(Widget)))
    {
        // Keep the slider's adjacent label and numeric value visible in short windows.
        const int32 SensitivityIndex = AvatarHeightControls.Num();
        const bool bSensitivity = InputControls.IsValidIndex(SensitivityIndex) && InputControls[SensitivityIndex] == Widget;
        ControlsScrollBox->ScrollDescendantIntoView(Widget, false,
            bSensitivity ? EDescendantScrollDestination::Center : EDescendantScrollDestination::IntoView, 8.0f);
    }
}

void ABreziPlayerController::FocusFirstControl()
{
    PauseGameplay();
}

void ABreziPlayerController::ToggleControls()
{
    if (bControlsOpen) ResumeGameplay();
    else PauseGameplay();
}

void ABreziPlayerController::HandleEscape()
{
    if (bWeatherPanelOpen) { ToggleWeatherPanel(); return; }
    if (bControlsOpen) ResumeGameplay();
    else PauseGameplay();
}

FReply ABreziPlayerController::HandleInterfaceKey(const FKeyEvent& Event)
{
    // The popup shares our native window. Its parent preview must not steal
    // Tab for the underlying toolbar before the destination list sees it.
    if (DestinationAnchor.IsValid() && DestinationAnchor->IsOpen()) return HandleDestinationKey(Event);
    const FReply PresetReply = HandlePresetShortcut(Event);
    if (PresetReply.IsEventHandled()) return PresetReply;
    // Preserve VoiceOver's Control/Option chords and native macOS Command shortcuts.
    if (Event.IsControlDown() || Event.IsAltDown() || Event.IsCommandDown()) return FReply::Unhandled();
    const FKey Key = Event.GetKey();
    if (Key == EKeys::Tab)
    {
        if (!bControlsOpen && !bHudCursor) { ToggleHudCursor(); return FReply::Handled(); }
        TArray<TSharedPtr<SWidget>> Controls = bControlsOpen ? MenuSectionControls : bWeatherPanelOpen ? WeatherControls : ToolbarControls;
        if (bControlsOpen)
        {
            if (MenuSection == 3)
            {
                Controls.Append(SceneControls);
                Controls.Append(SavedSceneControls);
                Controls.Append(GroupControls);
                Controls.Append(ItemControls);
            }
            else Controls.Append(MenuSection == 0 ? ViewControls : MenuSection == 1 ? AtmosphereControls : InputControls);
            Controls.Append(PanelControls);
            if (NavigationFeedback.IsValid() && TwinPawn() && !TwinPawn()->GetNavigationMessage().IsEmpty()) Controls.Add(NavigationFeedback);
        }
        else if (IsTechnicalRoomPanelVisible()) Controls.Append(TechnicalControls);
        else if (IsChimneyPanelVisible()) Controls.Append(ChimneyControls);
        Controls.RemoveAll([](const TSharedPtr<SWidget>& Widget) { return !Widget.IsValid() || !Widget->IsEnabled()
            || !Widget->GetVisibility().IsVisible() || !Widget->SupportsKeyboardFocus(); });
        if (!Controls.IsEmpty())
        {
            const auto Focused = FSlateApplication::Get().GetKeyboardFocusedWidget();
            const int32 Current = Controls.IndexOfByPredicate([&](const TSharedPtr<SWidget>& Widget)
                { return Widget == Focused || Widget->HasFocusedDescendants(); });
            const int32 Next = Current == INDEX_NONE ? (Event.IsShiftDown() ? Controls.Num() - 1 : 0)
                : (Current + (Event.IsShiftDown() ? -1 : 1) + Controls.Num()) % Controls.Num();
            FocusControl(Controls[Next]);
            // Opt-in, bounded diagnostics of this known control key only. This
            // records the delivered Slate modifier; it never fabricates Shift.
            static const bool bTraceControlKeys = FParse::Param(FCommandLine::Get(), TEXT("BreziTraceControlKeys"));
            static int32 TracedHelpTabs = 0;
            if (bControlsOpen && bTraceControlKeys && TracedHelpTabs < 64)
            {
                ++TracedHelpTabs;
                const int32 Actual = Controls.IndexOfByKey(FSlateApplication::Get().GetKeyboardFocusedWidget());
                UE_LOG(LogTemp, Display, TEXT("BreziControlKey: help Tab sample=%d shift=%d repeat=%d direction=%s current=%d next=%d actual=%d controlCount=%d"),
                    TracedHelpTabs, Event.IsShiftDown(), Event.IsRepeat(), Event.IsShiftDown() ? TEXT("previous") : TEXT("next"),
                    Current, Next, Actual, Controls.Num());
            }
        }
        return FReply::Handled();
    }
    if (Key == EKeys::Escape) { HandleEscape(); return FReply::Handled(); }
    if (IsEditingText())
        return FReply::Unhandled();
    if (Event.IsRepeat()) return FReply::Unhandled();
    if (Key == EKeys::F1) { ToggleControls(); return FReply::Handled(); }
    if (Key == EKeys::F2) { ToggleNavigation(); return FReply::Handled(); }
    if (Key == EKeys::T) { ToggleWeatherPanel(); return FReply::Handled(); }
    if (Key == EKeys::K && (IsTechnicalRoomPanelVisible() || IsChimneyPanelVisible())) { CycleNearbyLayout(); return FReply::Handled(); }
    if (Key == EKeys::N) { ToggleTimeOfDay(); return FReply::Handled(); }
    if (Key == EKeys::M) { ToggleCameraMode(); return FReply::Handled(); }
    if (Key == EKeys::H) { ToggleFreeFlight(); return FReply::Handled(); }
    if (Key == EKeys::V) { TogglePersonCamera(); return FReply::Handled(); }
    if (Key == EKeys::R) { RecenterPersonCamera(); return FReply::Handled(); }
    if (Key == EKeys::Equals || ((Key == EKeys::Add || Key == EKeys::PageUp) && !Event.IsShiftDown()))
    { ZoomIn(); return FReply::Handled(); }
    if ((Key == EKeys::Hyphen || Key == EKeys::Subtract || Key == EKeys::PageDown) && !Event.IsShiftDown())
    { ZoomOut(); return FReply::Handled(); }
    return FReply::Unhandled();
}

FReply ABreziPlayerController::HandlePresetShortcut(const FKeyEvent& Event, bool* OutRecognized)
{
    if (IsEditingText())
    {
        if (OutRecognized) *OutRecognized = false;
        return FReply::Unhandled();
    }
    const FKey Key = Event.GetKey();
    const int32 LogicalIndex = Key == EKeys::One || Key == EKeys::NumPadOne ? 0
        : Key == EKeys::Two || Key == EKeys::NumPadTwo ? 1
        : Key == EKeys::Three || Key == EKeys::NumPadThree ? 2
        : Key == EKeys::Four || Key == EKeys::NumPadFour ? 3 : INDEX_NONE;
    const int32 Index = BreziPresetKeys::Resolve(PLATFORM_MAC != 0, Event.GetKeyCode(), LogicalIndex);
    if (OutRecognized) *OutRecognized = Index != INDEX_NONE;
    if (Index == INDEX_NONE) return FReply::Unhandled();
    const auto Action = BreziPresetKeys::Decide(Index, Event.IsControlDown(), Event.IsAltDown(), Event.IsCommandDown(), Event.IsRepeat());
    const ABreziPawn* Pawn = TwinPawn();
    const bool bAvailable = IsLocalController() && Pawn && Pawn->GetViewpoints().IsValidIndex(Index);
    const bool bSelect = Action == BreziPresetKeys::Action::Select && bAvailable;
    if (bSelect) SelectNumberedView(Index);

    static const bool bTrace = FParse::Param(FCommandLine::Get(), TEXT("BreziTraceControlKeys"));
    static int32 Samples = 0;
    if (bTrace && Samples < 64)
    {
        const bool bPanelFocus = bControlsOpen && PanelControls.ContainsByPredicate([](const TSharedPtr<SWidget>& Widget)
        { return Widget.IsValid() && (Widget->HasKeyboardFocus() || Widget->HasFocusedDescendants()); });
        const TCHAR* Result = Action == BreziPresetKeys::Action::Unhandled ? TEXT("modifier-unhandled")
            : !bAvailable ? TEXT("unavailable") : bSelect ? TEXT("select") : TEXT("repeat-consumed");
        UE_LOG(LogTemp, Display, TEXT("BreziPresetKey: sample=%d index=%d key=%s keyCode=%u character=%u shift=%d control=%d alt=%d command=%d repeat=%d action=%s panelOpen=%d panelFocus=%d"),
            ++Samples, Index, *Key.GetFName().ToString(), Event.GetKeyCode(), Event.GetCharacter(), Event.IsShiftDown(), Event.IsControlDown(),
            Event.IsAltDown(), Event.IsCommandDown(), Event.IsRepeat(), Result, bControlsOpen, bPanelFocus);
    }
    return Action != BreziPresetKeys::Action::Unhandled && bAvailable ? FReply::Handled() : FReply::Unhandled();
}

void ABreziPlayerController::ZoomIn() { if (ABreziPawn* Pawn = TwinPawn(); Pawn && !bControlsOpen && !bWeatherPanelOpen) Pawn->ZoomCamera(1.0f); }
void ABreziPlayerController::ZoomOut() { if (ABreziPawn* Pawn = TwinPawn(); Pawn && !bControlsOpen && !bWeatherPanelOpen) Pawn->ZoomCamera(-1.0f); }

bool ABreziPlayerController::HandleCameraWheel(const FPointerEvent& Event)
{
    if (bControlsOpen || bWeatherPanelOpen || (!HasForegroundWindow() && !bWalkthroughAutomation) || !TwinPawn() || Event.IsCommandDown() || Event.IsAltDown()) return false;
    TwinPawn()->ZoomCamera(BreziTouchpad::WheelSteps(Event.GetWheelDelta()));
    return true;
}

bool ABreziPlayerController::HandleCameraGesture(const FPointerEvent& Event)
{
    if (bControlsOpen || bWeatherPanelOpen || (!HasForegroundWindow() && !bWalkthroughAutomation) || !TwinPawn() || Event.IsCommandDown() || Event.IsAltDown()) return false;
    double Steps = 0;
    if (Event.GetGestureType() == EGestureEvent::Magnify) Steps = BreziTouchpad::MagnifySteps(Event.GetGestureDelta().X);
    else if (Event.GetGestureType() == EGestureEvent::Scroll) Steps = BreziTouchpad::ScrollSteps(Event.GetGestureDelta().Y);
    else return false;
    TwinPawn()->ZoomCamera(Steps);
    return true;
}

void ABreziPlayerController::TogglePersonCamera()
{
    if (ABreziPawn* Pawn = TwinPawn(); Pawn && Pawn->IsWalkingMode() && !bControlsOpen) Pawn->TogglePersonCamera();
}

void ABreziPlayerController::RecenterPersonCamera()
{
    if (ABreziPawn* Pawn = TwinPawn(); Pawn && !bControlsOpen) Pawn->RecenterCamera();
}

void ABreziPlayerController::ToggleHudCursor()
{
    if (bWalkthroughAutomation || !HasForegroundWindow() || IsEditingText()) return;
    if (InitialTour.IsPending()) { PauseGameplay(); return; }
    if (bWeatherPanelOpen) { ToggleWeatherPanel(); return; }
    if (bHudCursor) { ResumeGameplay(); return; }
    EndNavigation();
    bControlsOpen = false;
    bHudCursor = true;
    // EndNavigation releases capture for the pause menu. In a game viewport
    // NoCapture also suppresses IE_Pressed. Capture just the mouse-down so
    // scene clicks reach ClickInteract while the pointer stays visible and free.
    if (GEngine && GEngine->GameViewport)
        GEngine->GameViewport->SetMouseCaptureMode(EMouseCaptureMode::CaptureDuringMouseDown);
    if (ABreziPawn* Pawn = TwinPawn()) { Pawn->SetNavigating(true); Pawn->SetMouseLookEnabled(false); }
    UpdateAccessibleSubtrees();
    if (IsTechnicalRoomPanelVisible() && !TechnicalControls.IsEmpty()) FocusControl(TechnicalControls[0]);
    else if (IsChimneyPanelVisible() && ChimneyControls.Num()==2)
        FocusControl(ChimneyControls[Home->GetChimneyVariant()==UBreziHome::MainChimneyVariant ? 0 : 1]);
    else FocusControl(DestinationButton);
}

void ABreziPlayerController::SendHudKey(FKey Key, bool bDown)
{
    if (Key == EKeys::Left || Key == EKeys::Right) return; // HUD arrows rotate; physical arrows retain native WASD parity.
    const FInputDeviceId Device = IPlatformInputDeviceMapper::Get().GetDefaultInputDevice();
    FViewport* Viewport = GEngine && GEngine->GameViewport ? GEngine->GameViewport->Viewport : nullptr;
    InputKey(FInputKeyEventArgs(Viewport, Device, Key, bDown ? IE_Pressed : IE_Released,
        bDown ? 1.0f : 0.0f, false, FPlatformTime::Cycles64()));
}

void ABreziPlayerController::BeginHudMovement(FKey Key)
{
    if (!bHudCursor || bControlsOpen || !IsGameplayActive()
        || !(TwinPawn()->IsWalkingMode() || TwinPawn()->IsFlightMode())) return;
    HudReleaseTimes.Remove(Key);
    HudPressTimes.Add(Key, FPlatformTime::Seconds());
    HudMovementKeys.Add(Key);
    SendHudKey(Key, true);
}

void ABreziPlayerController::EndHudMovement(FKey Key)
{
    if (const double* Started = HudPressTimes.Find(Key))
        HudReleaseTimes.Add(Key, FMath::Max(FPlatformTime::Seconds(), *Started + 0.12));
}

void ABreziPlayerController::StopHudMovement()
{
    for (FKey Key : HudMovementKeys) SendHudKey(Key, false);
    HudMovementKeys.Empty();
    HudPressTimes.Empty();
    HudReleaseTimes.Empty();
    if (ABreziPawn* Pawn = TwinPawn()) Pawn->StopWalkingInput();
    if (PlayerInput) PlayerInput->FlushPressedKeys();
}

void ABreziPlayerController::SelectNumberedView(int32 Index, bool bInstant)
{
    if (ABreziPawn* Pawn = TwinPawn(); Pawn && Pawn->GetViewpoints().IsValidIndex(Index))
    {
        InitialTour.Cancel(); // An explicit destination supersedes the default arrival.
        PauseGameplay();
        const FBreziViewpoint& View = Pawn->GetViewpoints()[Index];
        if (View.bWalking) Pawn->SelectWalkingView(View.Id);
        else Pawn->SelectView(View.Id, bInstant);
        if (bControlsOpen)
        {
            // A global preset does not move keyboard focus behind the open panel.
            const auto Usable = [](const TSharedPtr<SWidget>& Widget)
            { return Widget.IsValid() && Widget->IsEnabled() && Widget->GetVisibility().IsVisible(); };
            const bool bInsidePanel = PanelControls.ContainsByPredicate([&Usable](const TSharedPtr<SWidget>& Widget)
            { return Usable(Widget) && (Widget->HasKeyboardFocus() || Widget->HasFocusedDescendants()); });
            if (!bInsidePanel)
                if (const TSharedPtr<SWidget>* First = PanelControls.FindByPredicate(Usable)) FocusControl(*First);
        }
        else if (ViewControls.IsValidIndex(Index)) FocusControl(ViewControls[Index]);
    }
}

void ABreziPlayerController::SelectViewKey(FKey Key)
{
    if (Key == EKeys::One) SelectNumberedView(0);
    else if (Key == EKeys::Two) SelectNumberedView(1);
    else if (Key == EKeys::Three) SelectNumberedView(2);
    else if (Key == EKeys::Four) SelectNumberedView(3);
}

void ABreziPlayerController::ToggleCameraMode()
{
    if (InitialTour.IsPending()) { ResumeGameplay(); return; }
    if (ABreziPawn* Pawn = TwinPawn())
    {
        FString Traversal;
        if (FParse::Value(FCommandLine::Get(), TEXT("BreziWalkTraversal="), Traversal)
            || FParse::Value(FCommandLine::Get(), TEXT("BreziWalkthrough="), Traversal))
        {
            // Opt-in traversal owns its one initial fixture placement. Its
            // next F2 input separately proves capture through the engine route.
            EndNavigation();
            Pawn->ToggleMovementMode();
            return;
        }
        if (Pawn->IsWalkingMode()) SelectNumberedView(0);
        else
        {
            PauseGameplay();
            if (Pawn->StartWalkingTour()) ResumeGameplay();
            else FocusControl(NavigationFeedback);
        }
    }
}

void ABreziPlayerController::ToggleFreeFlightShortcut()
{
    // Legacy BindKey accepts additional modifiers; leave native Cmd+H and
    // accessibility Control/Option chords to macOS even with viewport focus.
    if (IsInputKeyDown(EKeys::LeftCommand) || IsInputKeyDown(EKeys::RightCommand)
        || IsInputKeyDown(EKeys::LeftControl) || IsInputKeyDown(EKeys::RightControl)
        || IsInputKeyDown(EKeys::LeftAlt) || IsInputKeyDown(EKeys::RightAlt)) return;
    ToggleFreeFlight();
}

void ABreziPlayerController::ToggleFreeFlight()
{
    ABreziPawn* Pawn = TwinPawn();
    if (!Pawn || !Pawn->HasViewpoints() || (!bWalkthroughAutomation && !HasForegroundWindow())) return;
    InitialTour.Cancel();
    PauseGameplay(false);
    const bool bEntered = Pawn->IsFlightMode() ? Pawn->StartWalkingTour() : Pawn->StartFreeFlight();
    if (bEntered) ResumeGameplay();
    else FocusControl(NavigationFeedback);
}

TSharedRef<SWidget> ABreziPlayerController::BuildFlightControl(bool bMenu)
{
    const auto IsFlying = [this] { return TwinPawn() && TwinPawn()->IsFlightMode(); };
    const TAttribute<FText> Hint = TAttribute<FText>::CreateLambda([IsFlying]
    {
        return IsFlying() ? LOCTEXT("FlightReturnAX", "Vrátiť sa do prechádzky v obývačke · H")
            : LOCTEXT("FlightStartAX", "Spustiť voľný prelet okolo domu · H. WASD pohyb, E nahor, Q nadol.");
    });
    TSharedRef<BreziUI::SGameButton> Button = SNew(BreziUI::SGameButton)
        .ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(12, 8))
        .IsEnabled_Lambda([this] { return TwinPawn() && TwinPawn()->HasViewpoints(); })
        .AccessibleParams(AccessibleControl(Hint)).ToolTipText(Hint)
        .OnClicked_Lambda([this] { ToggleFreeFlight(); return FReply::Handled(); })
        [SNew(SHorizontalBox)
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[BreziUI::Glyph(BreziUI::Icon::Flight, 20, Accent)]
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(9, 0, 9, 0)
            [SNew(STextBlock).Text_Lambda([IsFlying, bMenu]
                { return IsFlying() ? LOCTEXT("FlightReturn", "Prechádzka")
                    : bMenu ? LOCTEXT("FlightStartMenu", "Prelet okolo domu") : LOCTEXT("FlightStart", "Prelet"); })
                .Font(Font("Medium", 12)).ColorAndOpacity(Ink)]
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[BreziUI::Keycap(FText::FromString(TEXT("H")))]];
    if (bMenu) PanelControls.Add(Button);
    else ToolbarControls.Add(Button);
    return Button;
}

void ABreziPlayerController::ToggleReducedMotion()
{
    bUseSystemMotion = false;
    bReducedMotion = !bReducedMotion;
    SaveInputPreferences();
    if (bReducedMotion && Atmosphere && Atmosphere->IsTransitioning()) SetHour(Atmosphere->GetRequestedHour(), true);
    if (ABreziPawn* Pawn = TwinPawn()) Pawn->SetReducedMotion(bReducedMotion);
}

void ABreziPlayerController::UseSystemMotionPreference()
{
    bUseSystemMotion = true;
    ApplyDisplayPreferences(SystemPreferences);
    SaveInputPreferences();
}

void ABreziPlayerController::ApplyDisplayPreferences(FBreziDisplayPreferences Preferences)
{
    SystemPreferences = Preferences;
    bIncreaseContrast = Preferences.bIncreaseContrast;
    bReduceTransparency = Preferences.bReduceTransparency;
    if (bUseSystemMotion) bReducedMotion = Preferences.bReduceMotion;
    if (bReducedMotion && Atmosphere && Atmosphere->IsTransitioning()) SetHour(Atmosphere->GetRequestedHour(), true);
    if (ABreziPawn* Pawn = TwinPawn()) Pawn->SetReducedMotion(bReducedMotion);
    // Slate attributes read these values in-place; changing accessibility never rebuilds or steals focus.
}

void ABreziPlayerController::RestoreInputPreferences()
{
    if (!IsLocalController() || !GConfig || GGameUserSettingsIni.IsEmpty()) return;
    constexpr auto Section = TEXT("Brezi.Controls");
    float Value = MouseSensitivity;
    if (GConfig->GetFloat(Section, TEXT("SensitivityV1"), Value, GGameUserSettingsIni) && FMath::IsFinite(Value))
        MouseSensitivity = BreziNavigation::Sensitivity(Value);
    if (GConfig->GetFloat(Section, TEXT("MusicVolume"), Value, GGameUserSettingsIni) && FMath::IsFinite(Value))
        MusicVolume = FMath::Clamp(Value, 0.f, 1.f);
    GConfig->GetBool(Section, TEXT("SystemMotionV1"), bUseSystemMotion, GGameUserSettingsIni);
    if (!bUseSystemMotion) GConfig->GetBool(Section, TEXT("ReducedMotionV1"), bReducedMotion, GGameUserSettingsIni);
    if (TwinPawn()) TwinPawn()->SetLookSensitivity(MouseSensitivity);
}

void ABreziPlayerController::SaveInputPreferences()
{
    SaveInputAfter = 0;
    if (!IsLocalController() || bWalkthroughAutomation || !GConfig || GGameUserSettingsIni.IsEmpty()) return;
    constexpr auto Section = TEXT("Brezi.Controls");
    GConfig->SetFloat(Section, TEXT("SensitivityV1"), MouseSensitivity, GGameUserSettingsIni);
    GConfig->SetFloat(Section, TEXT("MusicVolume"), MusicVolume, GGameUserSettingsIni);
    GConfig->SetBool(Section, TEXT("SystemMotionV1"), bUseSystemMotion, GGameUserSettingsIni);
    GConfig->SetBool(Section, TEXT("ReducedMotionV1"), bReducedMotion, GGameUserSettingsIni);
    if (!GConfig->Flush(false, GGameUserSettingsIni)) UE_LOG(LogTemp, Warning, TEXT("BreziControls: cannot persist preferences."));
}

void ABreziPlayerController::ShowHudHints()
{
    HudHintStart = FPlatformTime::Seconds();
}

float ABreziPlayerController::HintOpacity() const
{
    return BreziInterface::HintOpacity(FPlatformTime::Seconds() - HudHintStart, bHudCursor, bReducedMotion);
}

void ABreziPlayerController::SetHour(double Hour, bool bInstant)
{
    if (Atmosphere) Atmosphere->SetHour(Hour, !bInstant && !bReducedMotion);
}

void ABreziPlayerController::ToggleTimeOfDay()
{
    if (Atmosphere) SetHour(Atmosphere->IsNight() ? 16.5 : 23., false);
}

float ABreziPlayerController::GetViewDockWidth() const
{
    // The root overlay fills the viewport. Read its independent Slate-space geometry,
    // not the dock's desired size or pixel backbuffer, so Retina scaling stays correct.
    const float ViewportWidth = Interface.IsValid() ? Interface->GetCachedGeometry().GetLocalSize().X : 0.0f;
    constexpr float HorizontalSafeInsets = 28.0f * 2.0f;
    return ViewportWidth > 0.0f ? FMath::Min(760.0f, FMath::Max(240.0f, ViewportWidth - HorizontalSafeInsets)) : 760.0f;
}

void ABreziPlayerController::SetMenuSection(int32 Section)
{
    MenuSection = FMath::Clamp(Section, 0, 3);
    if (MenuSection != 3) ConfirmSaveName.Reset();
    if (bControlsOpen && MenuSectionControls.IsValidIndex(MenuSection)) FocusControl(MenuSectionControls[MenuSection]);
    if (ControlsScrollBox.IsValid()) ControlsScrollBox->ScrollToStart();
    UpdateAccessibleSubtrees();
}

void ABreziPlayerController::UpdateViewButtons()
{
    if (!ViewButtons.IsValid() || !TwinPawn()) return;
    TArray<FString> NewIds;
    for (const FBreziViewpoint& View : TwinPawn()->GetViewpoints()) NewIds.Add(View.Id + TEXT("|") + View.Label);
    if (NewIds == InterfaceViewIds) return;
    InterfaceViewIds = MoveTemp(NewIds);
    ViewButtons->ClearChildren();
    ViewControls.Empty();
    int32 Index = 0;
    for (const FBreziViewpoint& View : TwinPawn()->GetViewpoints())
    {
        const FString Id = View.Id;
        const int32 Choice = Index++;
        const FText Label = FText::FromString(RoomName(Id, View.Label));
        const FText Detail = FText::FromString(Id.StartsWith(TEXT("room-1-")) ? TEXT("1.") + Id.Right(2)
            : Id == TEXT("room-dressing") ? TEXT("1.14") : Choice == 0 ? TEXT("OBĽÚBENÝ POHĽAD") : TEXT("EXTERIÉR"));
        TSharedPtr<BreziUI::SGameButton> Button;
        ViewButtons->AddSlot()[SNew(SBox)
            .WidthOverride_Lambda([this] { return FMath::Max(120.0f, (GetViewDockWidth() - 80.0f) / 2.0f); })
            [SAssignNew(Button, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(14, 11))
                .Visibility_Lambda([this] { return bControlsOpen && MenuSection == 0 ? EVisibility::Visible : EVisibility::Collapsed; })
                .AccessibleParams(AccessibleControl(FText::FromString(View.Label))).ToolTipText(FText::FromString(View.Label))
                .OnClicked_Lambda([this, Choice] { SelectNumberedView(Choice, true); ResumeGameplay(); return FReply::Handled(); })
                [SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 12, 0)
                    [BreziUI::Glyph(Choice > 0 && Choice < 4 ? BreziUI::Icon::Sun : BreziUI::Icon::Rooms, 20, Quiet)]
                    + SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)
                    [SNew(SVerticalBox)
                        + SVerticalBox::Slot().AutoHeight()[SNew(STextBlock).Text(Detail).Font(Font("Bold", 8, 100)).ColorAndOpacity(Quiet)]
                        + SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 0)
                        [SNew(STextBlock).Text(Label).Font(Font("Medium", 12)).ColorAndOpacity(Ink).AutoWrapText(true)]]
                    + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(8, 0, 0, 0)
                    [SNew(SBox).Visibility_Lambda([this, Id] { return TwinPawn() && TwinPawn()->GetActiveViewId() == Id ? EVisibility::HitTestInvisible : EVisibility::Hidden; })
                        [BreziUI::Glyph(BreziUI::Icon::Check, 16, Accent)]]]]];
        ViewControls.Add(Button);
    }
}

TSharedRef<SWidget> ABreziPlayerController::BuildRenderQualityChoices()
{
    using BreziRenderQuality::Profile;
    RenderQualityControls.Empty();
    const auto Visible = [this] { return bControlsOpen ? EVisibility::Visible : EVisibility::Collapsed; };
    TSharedRef<SVerticalBox> Choices = SNew(SVerticalBox);
    Choices->AddSlot().AutoHeight().Padding(0, 0, 0, 10)
    [SNew(STextBlock).Visibility_Lambda(Visible).Text(LOCTEXT("QualityTitle", "KVALITA OBRAZU"))
        .Font(Font("Bold", 10, 80)).ColorAndOpacity(Ink)];
    TSharedRef<SWrapBox> Cards = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(8, 8));
    Choices->AddSlot().AutoHeight()[Cards];
    const TWeakPtr<SWrapBox> WeakCards = Cards;
    const auto QualityCardWidth = [this, WeakCards]
    {
        // The scroll box consumes part of the dock width. Use the actual card
        // container after layout so two columns fit even with its scrollbar.
        const TSharedPtr<SWrapBox> CardContainer = WeakCards.Pin();
        const float AllottedWidth = CardContainer.IsValid()
            ? CardContainer->GetCachedGeometry().GetLocalSize().X : 0.0f;
        const float Width = FMath::Max(220.0f,
            AllottedWidth > 0.0f ? AllottedWidth : GetViewDockWidth() - 64.0f);
        return Width < 520.0f ? Width : (Width - 9.0f) / 2.0f;
    };
    for (Profile Value : {Profile::Automatic, Profile::RealtimeFull, Profile::Cinematic, Profile::Native, Profile::Balanced, Profile::Performance})
    {
        const FText Label = Value == Profile::Automatic ? LOCTEXT("QualityAutomatic", "Automaticky · odporúčané")
            : Value == Profile::RealtimeFull ? LOCTEXT("QualityFull", "Plný model")
            : Value == Profile::Cinematic ? LOCTEXT("QualityCinematic", "Fotoreal")
            : Value == Profile::Native ? LOCTEXT("QualityNative", "Natívne rozlíšenie")
            : Value == Profile::Balanced ? LOCTEXT("QualityBalanced", "Vyvážené") : LOCTEXT("QualityPerformance", "Plynulosť");
        const FText Detail = Value == Profile::Automatic ? LOCTEXT("QualityAutomaticDetail", "Priebežne vyvažuje ostrosť, svetlo a výkon")
            : Value == Profile::RealtimeFull ? LOCTEXT("QualityFullDetail", "Celá scéna s plnou hustotou vegetácie")
            : Value == Profile::Cinematic ? LOCTEXT("QualityCinematicDetail", "Najvyššia kvalita svetla, odrazov a detailov")
            : Value == Profile::Native ? LOCTEXT("QualityNativeDetail", "Plné rozlíšenie obrazu bez zväčšovania")
            : Value == Profile::Balanced ? LOCTEXT("QualityBalancedDetail", "Rovnováha detailov a plynulosti")
            : LOCTEXT("QualityPerformanceDetail", "Rýchla odozva s adaptívnou ostrosťou");
        TSharedPtr<SCheckBox> Choice;
        Cards->AddSlot()
        [SNew(SBox).WidthOverride_Lambda(QualityCardWidth)
        [SAssignNew(Choice, BreziUI::SGameCheckBox).Style(&QuietToggleStyle()).Padding(FMargin(14, 12)).Visibility_Lambda(Visible)
            .IsEnabled_Lambda([this] { return CanChangeRenderQuality(); })
            .AccessibleParams(AccessibleControl(TAttribute<FText>::CreateLambda([this, Value, Label, Detail]
            { return FText::Format(IsRenderQualitySelected(Value) ? LOCTEXT("QualitySelectedAX", "{0}, vybrané. {1}")
                : LOCTEXT("QualityChoiceAX", "{0}. {1}"), Label, Detail); })))
            .IsChecked_Lambda([this, Value] { return IsRenderQualitySelected(Value) ? ECheckBoxState::Checked : ECheckBoxState::Unchecked; })
            .OnCheckStateChanged_Lambda([this, Value](ECheckBoxState)
            {
                // A deliberate click on the already-selected launch/default choice must save it too.
                // The actual-value binding keeps this radio-like group selected after an Unchecked event.
                SelectRenderQuality(Value);
            })
            [SNew(SVerticalBox)
                + SVerticalBox::Slot().AutoHeight()
                [SNew(STextBlock).Text(Label).Font(Font("Medium", 12)).AutoWrapText(true).ColorAndOpacity(Ink)]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)
                [SNew(STextBlock).Text(Detail).Font(Font("Regular", 10)).AutoWrapText(true)
                    .ColorAndOpacity_Lambda([this] { return FSlateColor(bIncreaseContrast ? Ink : Quiet); })]]]];
        RenderQualityControls.Add(Choice);
    }
    Choices->AddSlot().AutoHeight().Padding(0, 10, 0, 4)
    [SNew(STextBlock).Visibility_Lambda(Visible).Text_Lambda([this] { return RenderQualityStatus(); })
        .Font(Font("Regular", 10)).AutoWrapText(true)
        .ColorAndOpacity_Lambda([this] { return FSlateColor(bIncreaseContrast ? Ink : Quiet); })];
    return Choices;
}

// Only the opt-in Shipping capture in a fresh QA UserDir exercises these live
// Slate controls. The normal native screenshot and its single report are kept.
void ABreziPlayerController::TickDashboardRegression()
{
    if (InitialTour.IsPending() || !HasForegroundWindow()) return;
    const UGameViewportClient* Viewport = GEngine ? GEngine->GameViewport : nullptr;
    const auto Check = [&](const TCHAR* Name, bool bPassed)
    {
        auto Step = MakeShared<FJsonObject>();
        Step->SetStringField(TEXT("name"), Name);
        Step->SetBoolField(TEXT("passed"), bPassed);
        Step->SetNumberField(TEXT("frame"), double(GFrameCounter));
        Step->SetNumberField(TEXT("section"), MenuSection);
        Step->SetNumberField(TEXT("hour"), Atmosphere ? Atmosphere->GetRequestedHour() : -1.);
        Step->SetBoolField(TEXT("cursor"), bHudCursor);
        if (Viewport)
        {
            Step->SetBoolField(TEXT("captureDuringMouseDown"), Viewport->GetMouseCaptureMode() == EMouseCaptureMode::CaptureDuringMouseDown);
            Step->SetBoolField(TEXT("cursorVisibleAndFree"), ShouldShowMouseCursor() && !Viewport->HideCursorDuringCapture()
                && Viewport->GetMouseLockMode() == EMouseLockMode::DoNotLock);
        }
        Step->SetBoolField(TEXT("paused"), bControlsOpen);
        DashboardChecks.Add(MakeShared<FJsonValueObject>(Step));
        if (!bPassed) DashboardPhase = INDEX_NONE;
        return bPassed;
    };
    const auto Press = [](const TArray<TSharedPtr<SWidget>>& Controls, int32 Choice)
    {
#if WITH_ACCESSIBILITY
        if (!Controls.IsValidIndex(Choice) || !Controls[Choice] || !Controls[Choice]->IsEnabled()) return false;
        const auto Widget = FSlateAccessibleWidgetCache::GetAccessibleWidgetChecked(Controls[Choice]);
        auto* Action = Widget.IsValid() ? Widget->AsActivatable() : nullptr;
        if (!Action) return false;
        Action->Activate();
        return true;
#else
        return false;
#endif
    };
    const auto AllLevels = [this](const TCHAR* Kind, float Target)
    {
        int32 Count = 0;
        for (const auto& Item : Home->GetItems())
        {
            if (!Item.bRemote || Item.Kind != Kind) continue;
            if (!FMath::IsNearlyEqual(Home->GetLevel(Item.Id), Target)) return false;
            ++Count;
        }
        return Count > 0;
    };
    const FString Name(TEXT("Podvečer"));
    constexpr double Adjusted = 18.5 + 5. / 60.;
    // Separate frames let bound Slate attributes refresh after each command.
    switch (DashboardPhase++)
    {
    case 0:
    {
        FString Path;
        const FString Saved = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir());
        if (!Check(TEXT("fresh-user-dir"), !bWalkthroughAutomation && bHomeReady && Atmosphere && TwinPawn()
            && TwinPawn()->IsWalkingMode() && bControlsOpen && MenuSection == 3 && SceneNameInput
            && FParse::Value(FCommandLine::Get(), TEXT("UserDir="), Path)
            && !FPaths::IsRelative(Path) && Path.Contains(TEXT("/QA/visual-upgrade-interactive-"))
            && FPaths::IsUnderDirectory(Saved, Path)
            && !IFileManager::Get().DirectoryExists(*(Saved / TEXT("DomScenes"))))) return;
        ToggleHudCursor();
        break;
    }
    case 1:
        if (!Check(TEXT("hud"), bHudCursor && IsGameplayActive() && !bControlsOpen && ToolbarControls.Num() > 2
            && Viewport && Viewport->GetMouseCaptureMode() == EMouseCaptureMode::CaptureDuringMouseDown
            && ShouldShowMouseCursor() && !Viewport->HideCursorDuringCapture()
            && Viewport->GetMouseLockMode() == EMouseLockMode::DoNotLock)) return;
        Check(TEXT("open-home"), Press(ToolbarControls, 1) && bControlsOpen && !bHudCursor && MenuSection == 3
            && Viewport->GetMouseCaptureMode() == EMouseCaptureMode::NoCapture);
        break;
    case 2:
        Check(TEXT("rooms"), Press(MenuSectionControls, 0) && MenuSection == 0 && !ViewControls.IsEmpty());
        break;
    case 3:
        Check(TEXT("controls"), Press(MenuSectionControls, 2) && MenuSection == 2 && AvatarHeightControls.Num() == 5 && !InputControls.IsEmpty());
        break;
    case 4:
        Check(TEXT("atmosphere"), Press(MenuSectionControls, 1) && MenuSection == 1 && AtmosphereControls.Num() >= 8);
        break;
    case 5:
        Check(TEXT("golden-hour"), Press(AtmosphereControls, 5) && FMath::IsNearlyEqual(Atmosphere->GetRequestedHour(), 18.5));
        break;
    case 6:
        break;
    case 7:
    {
        auto& Slider = AtmosphereControls[0];
        Slider->OnNavigation(Slider->GetCachedGeometry(), FNavigationEvent(FModifierKeysState(),
            IPlatformInputDeviceMapper::Get().GetDefaultInputDevice(), EUINavigation::Right, ENavigationGenesis::Keyboard));
        Check(TEXT("slider"), FMath::IsNearlyEqual(Atmosphere->GetHour(), Adjusted, .001));
        break;
    }
    case 8:
        Check(TEXT("home"), Press(MenuSectionControls, 3) && MenuSection == 3);
        break;
    case 9:
        Check(TEXT("room-filter"), Press(GroupControls, 1) && !SelectedRoom.IsEmpty() && !ItemControls.IsEmpty());
        break;
    case 10:
        Check(TEXT("whole-house"), Press(GroupControls, 0) && SelectedRoom.IsEmpty());
        break;
    case 11:
        Check(TEXT("lights"), Press(ItemControls, 0) && AllLevels(TEXT("light"), 1.f));
        break;
    case 12:
        if (!Check(TEXT("blinds"), Press(ItemControls, 3) && AllLevels(TEXT("blind"), 1.f))) return;
        SceneNameInput->SetText(FText::FromString(Name));
        break;
    case 13:
        Check(TEXT("save"), SceneName.ToString() == Name && Press(SceneControls, 1)
            && SavedSceneControls.Num() == 1 && Home->SavedNames().Contains(Name));
        break;
    case 14:
        Check(TEXT("overwrite-confirmation"), Press(SceneControls, 1) && ConfirmSaveName == Name);
        break;
    case 15:
        Check(TEXT("reset"), Press(SceneControls, 2) && AllLevels(TEXT("light"), -1.f)
            && FMath::IsNearlyEqual(Atmosphere->GetRequestedHour(), 16.5) && SceneName.IsEmpty());
        break;
    case 16:
        bDashboardPassed = Check(TEXT("load"), Press(SavedSceneControls, 0) && SceneName.ToString() == Name
            && AllLevels(TEXT("light"), 1.f) && AllLevels(TEXT("blind"), 1.f)
            && FMath::IsNearlyEqual(Atmosphere->GetRequestedHour(), Adjusted, .001));
        DashboardPhase = INDEX_NONE;
        break;
    }
}

void ABreziPlayerController::TickAvatarHeightRegression()
{
    if (bAvatarHeightRegressionFinished || !FParse::Param(FCommandLine::Get(), TEXT("BreziAvatarHeightRegression"))) return;
    if (AvatarHeightRegressionStartedAt == 0) AvatarHeightRegressionStartedAt = FPlatformTime::Seconds();
    ABreziPawn* Pawn = TwinPawn();
    const FString PreferencePath = FPaths::Combine(FPaths::GeneratedConfigDir(), TEXT("BreziAvatarHeight.ini"));
    const auto Finish = [&](bool Passed)
    {
        TSharedRef<FJsonObject> Report = MakeShared<FJsonObject>();
        Report->SetNumberField(TEXT("schemaVersion"), 1);
        Report->SetNumberField(TEXT("processId"), FPlatformProcess::GetCurrentProcessId());
        Report->SetStringField(TEXT("status"), Passed ? TEXT("passed") : TEXT("failed"));
        Report->SetStringField(TEXT("error"), AvatarHeightRegressionError);
        Report->SetArrayField(TEXT("steps"), AvatarHeightRegressionSteps);
        Report->SetNumberField(TEXT("lastPhase"), AvatarHeightRegressionPhase);
        Report->SetStringField(TEXT("preferencePath"), PreferencePath);
        Report->SetObjectField(TEXT("gameplayUI"), GetGameplayUIDiagnostics());
        if (Pawn) Report->SetObjectField(TEXT("walking"), Pawn->GetWalkingDiagnostics());
        Report->SetStringField(TEXT("scope"), TEXT("Explicit opt-in Shipping Slate integration across actual frames. Existing controls, text-change and Apply callbacks, grounded dimensions, unchanged feet and saved preference bytes. No OS keyboard, pointer, VoiceOver or low-ceiling collision interaction proof; restart restoration is a separate process."));
        FString Json;
        FJsonSerializer::Serialize(Report, TJsonWriterFactory<>::Create(&Json));
        const FString Directory = FPaths::ProjectSavedDir() / TEXT("Diagnostics/AvatarHeight");
        const bool Saved = IFileManager::Get().MakeDirectory(*Directory, true)
            && FFileHelper::SaveStringToFile(Json, *(Directory / TEXT("regression.json")), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        bAvatarHeightRegressionFinished = true;
        UE_LOG(LogTemp, Display, TEXT("BreziAvatarHeightRegression status=%s saved=%d steps=%d error=%s"), Passed ? TEXT("passed") : TEXT("failed"), Saved, AvatarHeightRegressionSteps.Num(), *AvatarHeightRegressionError);
    };
    const auto Check = [&](bool Passed, const TCHAR* Name)
    {
        TSharedRef<FJsonObject> Step = MakeShared<FJsonObject>();
        Step->SetStringField(TEXT("name"), Name);
        Step->SetBoolField(TEXT("passed"), Passed);
        Step->SetNumberField(TEXT("phase"), AvatarHeightRegressionPhase);
        Step->SetNumberField(TEXT("frame"), double(GFrameCounter));
        AvatarHeightRegressionSteps.Add(MakeShared<FJsonValueObject>(Step));
        if (!Passed) { AvatarHeightRegressionError = Name; Finish(false); }
        return Passed;
    };
    if (FPlatformTime::Seconds() - AvatarHeightRegressionStartedAt > 120)
    { Check(false, TEXT("regression ready/frame phase timeout")); return; }
    if (AvatarHeightRegressionPhase == 0)
    {
        const UBreziGameViewportClient* Presentation = GEngine ? Cast<UBreziGameViewportClient>(GEngine->GameViewport) : nullptr;
        const bool Ready = IsLocalController() && Pawn && Pawn->IsWalkingMode()
            && Pawn->GetCharacterMovement()->IsMovingOnGround() && Pawn->GetCharacterMovement()->CurrentFloor.IsWalkableFloor()
            && AvatarHeightControls.Num() == 5 && AvatarHeightInput.IsValid()
            && Presentation && Presentation->IsPresentationReadyForCurrentOutput();
        if (!Ready) return;
        FString UserDirectory, HeightOverride;
        if (!Check(FParse::Value(FCommandLine::Get(), TEXT("UserDir="), UserDirectory) && !UserDirectory.IsEmpty()
            && !FPaths::IsRelative(UserDirectory) && FPaths::IsUnderDirectory(PreferencePath, UserDirectory)
            && !FParse::Value(FCommandLine::Get(), TEXT("BreziAvatarHeight="), HeightOverride)
            && !IFileManager::Get().FileExists(*PreferencePath), TEXT("fresh isolated UserDir without existing height preference or override"))) return;
        AvatarHeightRegressionCenter = Pawn->GetActorLocation();
        AvatarHeightRegressionFeetZ = AvatarHeightRegressionCenter.Z - Pawn->GetCapsuleComponent()->GetScaledCapsuleHalfHeight();
        PauseGameplay(false);
        SetMenuSection(2);
        UpdateAccessibleSubtrees();
        AvatarHeightRegressionPhase = 1;
        return; // Let Slate's cached bound attributes observe the actual menu state.
    }
    if (!Check(Pawn && Pawn->IsWalkingMode() && AvatarHeightInput.IsValid() && AvatarHeightControls.Num() == 5,
        TEXT("walking and actual Slate controls remain available during regression"))) return;
    const auto FeetPreserved = [&]()
    {
        return FVector::DistSquared2D(AvatarHeightRegressionCenter, Pawn->GetActorLocation()) < 0.000001
            && FMath::Abs(Pawn->GetActorLocation().Z - Pawn->GetCapsuleComponent()->GetScaledCapsuleHalfHeight() - AvatarHeightRegressionFeetZ) < 0.002;
    };
    const auto SizeMatches = [&](BreziAvatarHeight::Mode Mode, double Body, double Eye, double Half)
    {
        const TSharedRef<FJsonObject> Walking = Pawn->GetWalkingDiagnostics();
        return Pawn->GetAvatarHeightMode() == Mode && FMath::IsNearlyEqual(Pawn->GetAvatarHeightCm(), Body, 0.002)
            && FMath::IsNearlyEqual(Pawn->GetAvatarEyeHeightCm(), Eye, 0.002)
            && FMath::IsNearlyEqual(double(Pawn->GetCapsuleComponent()->GetScaledCapsuleHalfHeight()), Half, 0.002)
            && FMath::IsNearlyEqual(Walking->GetNumberField(TEXT("lastMeasuredEyeHeightCm")), Eye, 0.002) && FeetPreserved();
    };
    const auto Activate = [&](int32 Index)
    {
#if WITH_ACCESSIBILITY
        if (!AvatarHeightControls.IsValidIndex(Index) || !AvatarHeightControls[Index].IsValid()
            || !AvatarHeightControls[Index]->IsEnabled()) return false;
        const TSharedPtr<FSlateAccessibleWidget> Widget = FSlateAccessibleWidgetCache::GetAccessibleWidgetChecked(AvatarHeightControls[Index]);
        IAccessibleActivatable* Action = Widget.IsValid() ? Widget->AsActivatable() : nullptr;
        if (!Action) return false;
        Action->Activate(); // Existing Slate checkbox/apply callback; no pawn mutation shortcut.
        return true;
#else
        return false;
#endif
    };
    const auto InvalidUnchanged = [&]()
    {
        FString Saved;
        return !AvatarHeightInputError.IsEmpty() && SizeMatches(BreziAvatarHeight::Mode::Custom, 170, 159, 85)
            && FFileHelper::LoadFileToString(Saved, *PreferencePath) && Saved == AvatarHeightRegressionPreference;
    };
    // Each activation is followed by a later Tick before observing the state or
    // activating a dependent control. Never override cached Slate attributes.
    switch (AvatarHeightRegressionPhase)
    {
    case 1:
        if (!Check(Activate(1), TEXT("activate actual 161 cm preset callback"))) return;
        break;
    case 2:
        if (!Check(SizeMatches(BreziAvatarHeight::Mode::Short161, 161, 150, 80.5), TEXT("161 cm preset dimensions and feet after next frame"))) return;
        if (!Check(Activate(0), TEXT("activate actual 198 cm preset callback"))) return;
        break;
    case 3:
        if (!Check(SizeMatches(BreziAvatarHeight::Mode::Tall198, 198, 187, 99), TEXT("198 cm preset dimensions and feet after next frame"))) return;
        if (!Check(Activate(2), TEXT("activate actual custom height choice callback"))) return;
        break;
    case 4:
        if (!Check(AvatarHeightInput->IsEnabled() && SizeMatches(BreziAvatarHeight::Mode::Custom, 170, 159, 85),
            TEXT("custom field actually enabled with remembered default 170 cm after next frame"))) return;
        if (!Check(FFileHelper::LoadFileToString(AvatarHeightRegressionPreference, *PreferencePath), TEXT("custom choice wrote readable preference bytes"))) return;
        AvatarHeightInput->SetText(FText::FromString(TEXT("198abc")));
        break;
    case 5:
        if (!Check(AvatarHeightDraft.ToString() == TEXT("198abc") && Activate(4), TEXT("actual field callback and Apply for malformed 198abc"))) return;
        break;
    case 6:
        if (!Check(InvalidUnchanged(), TEXT("malformed 198abc rejected without body or preference change after next frame"))) return;
        AvatarHeightInput->SetText(FText::FromString(TEXT("99")));
        break;
    case 7:
        if (!Check(AvatarHeightDraft.ToString() == TEXT("99") && Activate(4), TEXT("actual field callback and Apply for out-of-range 99"))) return;
        break;
    case 8:
        if (!Check(InvalidUnchanged(), TEXT("out-of-range 99 rejected without body or preference change after next frame"))) return;
        AvatarHeightInput->SetText(FText::FromString(TEXT("183,5")));
        break;
    case 9:
        if (!Check(AvatarHeightDraft.ToString() == TEXT("183,5") && Activate(4), TEXT("actual decimal-comma field callback and Apply activation"))) return;
        break;
    case 10:
        if (!Check(AvatarHeightInputError.IsEmpty() && SizeMatches(BreziAvatarHeight::Mode::Custom, 183.5, 172.5, 91.75),
            TEXT("custom 183.5 cm body, 172.5 cm eyes and 91.75 cm capsule with unchanged feet after next frame"))) return;
        {
            FConfigFile Disk;
            Disk.Read(PreferencePath);
            int32 SavedMode = -1;
            double SavedCustom = 0;
            if (!Check(Disk.GetInt(TEXT("Brezi.AvatarHeight"), TEXT("ModeV1"), SavedMode) && SavedMode == 2
                && Disk.GetDouble(TEXT("Brezi.AvatarHeight"), TEXT("CustomCmV1"), SavedCustom)
                && FMath::IsNearlyEqual(SavedCustom, 183.5, 0.001), TEXT("disk preference stores mode 2 and custom 183.5 cm"))) return;
        }
        Finish(true);
        return;
    default:
        Check(false, TEXT("unknown regression phase"));
        return;
    }
    ++AvatarHeightRegressionPhase;
}

void ABreziPlayerController::ApplyCustomAvatarHeight()
{
    FString Value = AvatarHeightDraft.ToString().TrimStartAndEnd().Replace(TEXT(","), TEXT("."));
    double Height = 0;
    if (!Value.IsNumeric() || !LexTryParseString(Height, *Value) || !BreziAvatarHeight::IsValidHeight(Height))
    {
        AvatarHeightInputError = LOCTEXT("AvatarHeightInvalid", "Zadajte číslo od 100 do 230 cm.");
        return;
    }
    AvatarHeightInputError = FText::GetEmpty();
    if (TwinPawn() && TwinPawn()->SetAvatarHeight(BreziAvatarHeight::Mode::Custom, Height))
        AvatarHeightDraft = FText::AsNumber(Height);
}

TSharedRef<SWidget> ABreziPlayerController::BuildAvatarHeightChoices()
{
    using BreziAvatarHeight::Mode;
    AvatarHeightControls.Empty();
    AvatarHeightDraft = FText::AsNumber(TwinPawn() ? TwinPawn()->GetCustomAvatarHeightCm() : BreziAvatarHeight::DefaultCustomHeightCm);
    TSharedRef<SVerticalBox> Content = SNew(SVerticalBox);
    Content->AddSlot().AutoHeight().Padding(0, 0, 0, 6)
        [SNew(STextBlock).Text(LOCTEXT("AvatarHeightTitle", "Výška postavy")).Font(Font("Medium", 13)).ColorAndOpacity(Ink)];
    Content->AddSlot().AutoHeight().Padding(0, 0, 0, 12)
        [SNew(STextBlock).Text(LOCTEXT("AvatarHeightHelp", "Postava aj pohľad z očí sa prispôsobia vašej výške."))
            .Font(Font("Regular", 11)).ColorAndOpacity(Quiet).AutoWrapText(true)];
    TSharedRef<SWrapBox> Choices = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(8, 8));
    for (const auto& Choice : TArray<TPair<Mode, FText>>{
        {Mode::Tall198, LOCTEXT("Height198", "198 cm")}, {Mode::Short161, LOCTEXT("Height161", "161 cm")},
        {Mode::Custom, LOCTEXT("HeightCustom", "Vlastná")}})
    {
        TSharedPtr<SCheckBox> Button;
        const Mode HeightMode = Choice.Key;
        Choices->AddSlot()
            [SAssignNew(Button, BreziUI::SGameCheckBox).Style(&QuietToggleStyle()).Padding(FMargin(14, 12))
                .IsEnabled_Lambda([this] { return TwinPawn() != nullptr; })
                .AccessibleParams(AccessibleControl(FText::Format(LOCTEXT("HeightChoiceAX", "Výška postavy: {0}"), Choice.Value)))
                .IsChecked_Lambda([this, HeightMode] { return TwinPawn() && TwinPawn()->GetAvatarHeightMode() == HeightMode
                    ? ECheckBoxState::Checked : ECheckBoxState::Unchecked; })
                .OnCheckStateChanged_Lambda([this, HeightMode](ECheckBoxState State)
                {
                    if (State != ECheckBoxState::Checked || !TwinPawn()) return;
                    AvatarHeightInputError = FText::GetEmpty();
                    TwinPawn()->SetAvatarHeight(HeightMode, TwinPawn()->GetCustomAvatarHeightCm());
                    if (HeightMode == Mode::Custom && TwinPawn()->GetAvatarHeightMode() == Mode::Custom)
                    {
                        AvatarHeightDraft = FText::AsNumber(TwinPawn()->GetCustomAvatarHeightCm());
                        FocusControl(AvatarHeightInput);
                    }
                })
                [SNew(STextBlock).Text(Choice.Value).Font(Font("Medium", 12)).ColorAndOpacity(Ink)]];
        AvatarHeightControls.Add(Button);
    }
    Content->AddSlot().AutoHeight().Padding(0, 0, 0, 10)[Choices];
    TSharedPtr<BreziUI::SGameButton> Apply;
    Content->AddSlot().AutoHeight().Padding(0, 0, 0, 8)
        [SNew(SHorizontalBox)
            + SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)
            [SNew(SBox).MinDesiredHeight(44)
                [SAssignNew(AvatarHeightInput, SEditableTextBox).Font(Font("Regular", 13))
                    .ForegroundColor(Ink).BackgroundColor(BreziUI::Inset).Padding(FMargin(10, 10))
                    .Text_Lambda([this] { return AvatarHeightDraft; }).SelectAllTextWhenFocused(true).ClearKeyboardFocusOnCommit(false)
                    .IsEnabled_Lambda([this] { return TwinPawn() && TwinPawn()->GetAvatarHeightMode() == Mode::Custom; })
                    .AccessibleParams(AccessibleControl(LOCTEXT("HeightInputAX", "Vlastná výška v centimetroch, od 100 do 230")))
                    .OnTextChanged_Lambda([this](const FText& Text) { AvatarHeightDraft = Text; AvatarHeightInputError = FText::GetEmpty(); })
                    .OnTextCommitted_Lambda([this](const FText&, ETextCommit::Type Type) { if (Type == ETextCommit::OnEnter) ApplyCustomAvatarHeight(); })]]
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(8, 0)[SNew(STextBlock).Text(FText::FromString(TEXT("cm"))).ColorAndOpacity(Quiet)]
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
            [SAssignNew(Apply, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(14, 12))
                .IsEnabled_Lambda([this] { return TwinPawn() && TwinPawn()->GetAvatarHeightMode() == Mode::Custom; })
                .AccessibleParams(AccessibleControl(LOCTEXT("ApplyHeightAX", "Použiť vlastnú výšku")))
                .OnClicked_Lambda([this] { ApplyCustomAvatarHeight(); return FReply::Handled(); })
                [SNew(STextBlock).Text(LOCTEXT("ApplyHeight", "Použiť")).Font(Font("Medium", 12)).ColorAndOpacity(Ink)]]];
    AvatarHeightControls.Add(AvatarHeightInput);
    AvatarHeightControls.Add(Apply);
    Content->AddSlot().AutoHeight()
        [SNew(STextBlock).Text_Lambda([this]
            {
                if (!AvatarHeightInputError.IsEmpty()) return AvatarHeightInputError;
                if (TwinPawn() && !TwinPawn()->GetAvatarHeightMessage().IsEmpty()) return TwinPawn()->GetAvatarHeightMessage();
                return TwinPawn() ? FText::Format(LOCTEXT("HeightStatus", "Pohľad z očí: {0} cm nad podlahou · vlastná výška 100–230 cm"),
                    FText::AsNumber(TwinPawn()->GetAvatarEyeHeightCm())) : FText::GetEmpty();
            }).Font(Font("Regular", 10)).ColorAndOpacity(Quiet).AutoWrapText(true)];
    return Content;
}

TSharedRef<SWidget> ABreziPlayerController::BuildControlsMenu()
{
    PanelControls.Empty();
    const auto Visible = [this] { return bControlsOpen ? EVisibility::Visible : EVisibility::Collapsed; };
    FString RequestedSection;
    if (FParse::Value(FCommandLine::Get(), TEXT("BreziMenuSection="), RequestedSection))
        MenuSection = RequestedSection == TEXT("atmosphere") ? 1 : RequestedSection == TEXT("controls") ? 2 : RequestedSection == TEXT("home") ? 3 : 0;
    TSharedPtr<BreziUI::SGameButton> LivingButton, SystemButton;
    TSharedPtr<SCheckBox> MotionToggle;
    TSharedPtr<SSlider> SensitivitySlider, MusicSlider;
    TSharedRef<SVerticalBox> Settings = SNew(SVerticalBox);
    AtmosphereControls.Reset();
    Settings->AddSlot().AutoHeight().Padding(0, 0, 0, 22)[BuildDayPicker()];
    Settings->AddSlot().AutoHeight()[BuildRenderQualityChoices()];
    AtmosphereControls.Append(RenderQualityControls);

    TSharedRef<SWrapBox> Inputs = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(24, 20));
    const auto InputColumnWidth = [this] { const float Width = GetViewDockWidth() - 72.0f;
        return GetViewDockWidth() < 600 ? Width : (Width - 24.0f) / 2.0f; };
    TSharedRef<SVerticalBox> Shortcuts = SNew(SVerticalBox);
    TSharedRef<SVerticalBox> Preferences = SNew(SVerticalBox);
    Preferences->AddSlot().AutoHeight().Padding(0, 0, 0, 22)[BuildAvatarHeightChoices()];
    Inputs->AddSlot()[SNew(SBox).WidthOverride_Lambda(InputColumnWidth)[Shortcuts]];
    Inputs->AddSlot()[SNew(SBox).WidthOverride_Lambda(InputColumnWidth)[Preferences]];
    TSharedRef<SWrapBox> Legend = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(24, 14));
    for (const auto& Pair : TArray<TPair<FString, FString>>{
        {TEXT("W A S D"), TEXT("Pohyb")}, {TEXT("SHIFT"), TEXT("Rýchlejšie")}, {TEXT("H"), TEXT("Prelet / prechádzka")},
        {TEXT("E / Q"), TEXT("Let: nahor / nadol")}, {TEXT("ALT"), TEXT("Let: pomalšie")},
        {TEXT("Q"), TEXT("Chôdza: pomalšie")}, {TEXT("E"), TEXT("Použiť predmet")},
        {TEXT("DRŽAŤ E"), TEXT("Ďalšia akcia")}, {TEXT("N"), TEXT("Deň / noc")},
        {TEXT("V"), TEXT("Postava / oči")}, {TEXT("R"), TEXT("Vystrediť")},
        {TEXT("T"), TEXT("Čas a počasie")}, {TEXT("TAB"), TEXT("Voľný kurzor")}, {TEXT("ESC"), TEXT("Pauza / návrat")}})
        Legend->AddSlot()[KeyHint(*Pair.Key, *Pair.Value)];
    Shortcuts->AddSlot().AutoHeight().Padding(0, 0, 0, 16)[Legend];
    Shortcuts->AddSlot().AutoHeight()
        [SNew(STextBlock).Text(LOCTEXT("LookAndZoom", "Myšou sa rozhliadate. Kliknutím použijete blízky predmet. Kolieskom alebo dvoma prstami približujete kameru."))
            .Font(Font("Regular", 11)).AutoWrapText(true).ColorAndOpacity(Quiet)];
    Preferences->AddSlot().AutoHeight().Padding(0, 0, 0, 4)
        [SNew(SHorizontalBox)
            + SHorizontalBox::Slot().FillWidth(1)[SNew(STextBlock).Text(LOCTEXT("LookSensitivity", "Citlivosť rozhliadania")).Font(Font("Medium", 13)).ColorAndOpacity(Ink)]
            + SHorizontalBox::Slot().AutoWidth()[SNew(STextBlock).Text_Lambda([this] { return FText::Format(LOCTEXT("LookSensitivityNumber", "{0}×"), FText::AsNumber(MouseSensitivity)); })
                .Font(Font("Bold", 12)).ColorAndOpacity(Accent)]];
    Preferences->AddSlot().AutoHeight().Padding(6, 0, 6, 12)
        [SNew(SBox).HeightOverride(44)
        [SAssignNew(SensitivitySlider, BreziUI::SGameSlider).Style(&BreziUI::SliderStyle())
            .RequiresControllerLock(false).MinValue(0.25f).MaxValue(3.0f).StepSize(0.05f)
            .SliderBarColor_Lambda([this] { return BreziUI::SliderRailColor(bIncreaseContrast); }).SliderHandleColor(Accent).Value_Lambda([this] { return MouseSensitivity; })
            .AccessibleParams(AccessibleControl(LOCTEXT("MouseSensitivity", "Citlivosť myši, od 0,25 po 3 násobok. Šípky menia hodnotu.")))
            .OnValueChanged_Lambda([this](float Value)
            { MouseSensitivity = BreziNavigation::Sensitivity(Value);
                if (TwinPawn()) TwinPawn()->SetLookSensitivity(MouseSensitivity);
                SaveInputAfter = FPlatformTime::Seconds() + .5; })]];
    Preferences->AddSlot().AutoHeight().Padding(0, 0, 0, 4)
        [SNew(SHorizontalBox)
            + SHorizontalBox::Slot().FillWidth(1)[SNew(STextBlock).Text(LOCTEXT("GardenMusic", "Hudba na pozadí")).Font(Font("Medium", 13)).ColorAndOpacity(Ink)]
            + SHorizontalBox::Slot().AutoWidth()[SNew(STextBlock).Text_Lambda([this] { return MusicVolume <= 0.f
                ? LOCTEXT("GardenMusicOff", "Vypnutá") : FText::AsPercent(MusicVolume); })
                .Font(Font("Bold", 12)).ColorAndOpacity(Accent)]];
    Preferences->AddSlot().AutoHeight().Padding(6, 0, 6, 12)
        [SNew(SBox).HeightOverride(32)
        [SAssignNew(MusicSlider, BreziUI::SGameSlider).Style(&BreziUI::SliderStyle())
            .RequiresControllerLock(false).MinValue(0.f).MaxValue(1.f).StepSize(.05f)
            .SliderBarColor_Lambda([this] { return BreziUI::SliderRailColor(bIncreaseContrast); }).SliderHandleColor(Accent)
            .Value_Lambda([this] { return MusicVolume; })
            .AccessibleParams(AccessibleControl(LOCTEXT("MusicVolume", "Hlasitosť hudby. Nula vypne iba hudbu.")))
            .OnValueChanged_Lambda([this](float Value)
            {
                MusicVolume = FMath::Clamp(Value, 0.f, 1.f);
                if (bHomeReady) Home->SetMusicVolume(MusicVolume);
                SaveInputAfter = FPlatformTime::Seconds() + .5;
            })]];
    Preferences->AddSlot().AutoHeight().Padding(0, 0, 0, 8)
        [SAssignNew(MotionToggle, BreziUI::SGameCheckBox).Style(&QuietToggleStyle()).Padding(FMargin(14, 14))
            .AccessibleParams(AccessibleControl(LOCTEXT("MotionLabel", "Obmedziť pohyb kamery")))
            .IsChecked_Lambda([this] { return bReducedMotion ? ECheckBoxState::Checked : ECheckBoxState::Unchecked; })
            .OnCheckStateChanged_Lambda([this](ECheckBoxState State) { if ((State == ECheckBoxState::Checked) != bReducedMotion) ToggleReducedMotion(); })
            [SNew(SHorizontalBox)
                + SHorizontalBox::Slot().FillWidth(1)[SNew(STextBlock).Text(LOCTEXT("ReducedMotionTitle", "Pokojnejšia kamera")).Font(Font("Medium", 12)).ColorAndOpacity(Ink)]
                + SHorizontalBox::Slot().AutoWidth()[SNew(STextBlock).Text_Lambda([this] { return bReducedMotion ? LOCTEXT("On", "Zapnuté") : LOCTEXT("Off", "Vypnuté"); })
                    .Font(Font("Regular", 11)).ColorAndOpacity(Accent)]]];
    Preferences->AddSlot().AutoHeight()
        [SAssignNew(SystemButton, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(14, 8))
            .AccessibleParams(AccessibleControl(LOCTEXT("SystemMotion", "Použiť nastavenie pohybu macOS")))
            .OnClicked_Lambda([this] { UseSystemMotionPreference(); return FReply::Handled(); })
            [SNew(STextBlock).Text_Lambda([this] { return bUseSystemMotion ? LOCTEXT("SystemFollowed", "Používa sa nastavenie pohybu macOS") : LOCTEXT("SystemResume", "Prevziať nastavenie z macOS"); })
                .Font(Font("Regular", 11)).ColorAndOpacity(Quiet).AutoWrapText(true)]];
    InputControls = AvatarHeightControls;
    InputControls.Append({SensitivitySlider, MusicSlider, MotionToggle, SystemButton});

    TSharedRef<SHorizontalBox> Tabs = SNew(SHorizontalBox);
    const TArray<FText> Names = {LOCTEXT("MenuRooms", "Miestnosti"), LOCTEXT("MenuAtmosphere", "Atmosféra"), LOCTEXT("MenuInputs", "Ovládanie"), LOCTEXT("HomeMenu", "Môj dom")};
    const TArray<BreziUI::Icon> Icons = {BreziUI::Icon::Rooms, BreziUI::Icon::Sun, BreziUI::Icon::Mouse, BreziUI::Icon::Home};
    MenuSectionControls.Empty();
    for (int32 Section = 0; Section < Names.Num(); ++Section)
    {
        TSharedPtr<BreziUI::SGameButton> Tab;
        Tabs->AddSlot().FillWidth(1).Padding(Section ? 6 : 0, 0, 0, 0)
            [SAssignNew(Tab, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(2, 9))
                .AccessibleParams(AccessibleControl(TAttribute<FText>::CreateLambda([this, Section, Names]
                { return MenuSection == Section ? FText::Format(LOCTEXT("SelectedSection", "{0}, vybraná sekcia"), Names[Section]) : Names[Section]; })))
                .OnClicked_Lambda([this, Section] { SetMenuSection(Section); return FReply::Handled(); })
                [SNew(SVerticalBox)
                    + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
                    [SNew(SHorizontalBox)
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SBox)
                            .Visibility_Lambda([this] { return GetViewDockWidth() < 610 ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
                            .Padding(FMargin(0, 0, 8, 0))[BreziUI::Glyph(Icons[Section], 18, Quiet)]]
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                        [SNew(STextBlock).Text(Names[Section]).Font(Font("Medium", 11)).ColorAndOpacity_Lambda([this, Section] { return MenuSection == Section ? Accent : Ink; })]]
                    + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 7, 0, 0)
                    [SNew(SBox).WidthOverride(24).HeightOverride(2)[SNew(SBorder).Padding(0)
                        .BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush")).BorderBackgroundColor_Lambda([this, Section] { return MenuSection == Section ? Accent : FLinearColor::Transparent; })]]]];
        MenuSectionControls.Add(Tab);
    }
    TSharedRef<SWidget> Panel = SNew(SBox)
        .WidthOverride_Lambda([this] { return GetViewDockWidth(); })
        .HeightOverride_Lambda([this] { const float H = Interface.IsValid() ? Interface->GetCachedGeometry().GetLocalSize().Y : 0;
            return H > 0 ? FMath::Clamp(H - (H < 360 ? 8.0f : H < 440 ? 32.0f : 56.0f), 200.0f, 650.0f) : 500.0f; })
        .Visibility_Lambda(Visible)
        [SNew(SBorder).BorderImage_Lambda([this] { return &BreziUI::PanelBrush(bIncreaseContrast); })
            .Padding_Lambda([this] { const float H = Interface.IsValid() ? Interface->GetCachedGeometry().GetLocalSize().Y : 540;
                return FMargin(H < 360 ? 4 : H < 440 ? 12 : 20); })
            [SNew(SVerticalBox)
                + SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)
                [SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().FillWidth(1)[SNew(STextBlock).Text(LOCTEXT("MenuBrand", "BŘEZÍ  /  HLAVNÝ NÁVRH C / B / B")).Font(Font("Bold", 9, 150)).ColorAndOpacity(Accent)]
                    + SHorizontalBox::Slot().AutoWidth()[SNew(STextBlock).Text(LOCTEXT("PauseState", "POZASTAVENÉ")).Font(Font("Bold", 8, 100)).ColorAndOpacity(Quiet)]]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 10)
                [SNew(STextBlock).Text_Lambda([this] { return MenuSection == 3 ? LOCTEXT("HomeTitle", "Môj dom")
                    : MenuSection == 1 ? LOCTEXT("AtmosphereTitle", "Svetlo a obraz")
                    : MenuSection == 2 ? LOCTEXT("ControlsTitle", "Pohyb a ovládanie")
                    : TwinPawn() && TwinPawn()->IsFlightMode()
                    ? LOCTEXT("FlightPauseTitle", "Voľný prelet okolo domu") : LOCTEXT("PauseTitle", "Prechádzka domom"); }).Font(Font("Light", 22)).ColorAndOpacity(Ink)
                    .Visibility_Lambda([this] { return Interface.IsValid() && Interface->GetCachedGeometry().GetLocalSize().Y < 440 ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 12)[Tabs]
                + SVerticalBox::Slot().FillHeight(1)
                [SAssignNew(ControlsScrollBox, SScrollBox).ScrollWhenFocusChanges(EScrollWhenFocusChanges::InstantScroll)
                    .NavigationDestination(EDescendantScrollDestination::IntoView).NavigationScrollPadding(8)
                    + SScrollBox::Slot()
                    [SNew(SVerticalBox)
                        + SVerticalBox::Slot().AutoHeight()
                        [SAssignNew(RoomsAXContainer, SBox).Visibility_Lambda([this] { return MenuSection == 0 ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
                            [SNew(SVerticalBox)
                                + SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 14)
                                [SNew(STextBlock).Text(LOCTEXT("RoomsIntro", "Vyberte si, kde chcete pokračovať."))
                                    .Font(Font("Regular", 12)).ColorAndOpacity(Quiet)]
                                + SVerticalBox::Slot().AutoHeight()[ViewButtons.ToSharedRef()]]]
                        + SVerticalBox::Slot().AutoHeight()
                        [SAssignNew(AtmosphereAXContainer, SBox).Visibility_Lambda([this] { return MenuSection == 1 ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })[Settings]]
                        + SVerticalBox::Slot().AutoHeight()
                        [SAssignNew(InputAXContainer, SBox).Visibility_Lambda([this] { return MenuSection == 2 ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })[Inputs]]
                        + SVerticalBox::Slot().AutoHeight()
                        [SAssignNew(HomeAXContainer, SBox).Visibility_Lambda([this] { return MenuSection == 3 ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })[BuildHomeDashboard()]]
                        + SVerticalBox::Slot().AutoHeight().Padding(0, 14, 0, 0)[BuildFlightControl(true)]
                    ]]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 10, 0, 10)[Hairline()]
                + SVerticalBox::Slot().AutoHeight()
                [SAssignNew(FeedbackAXContainer, SBox)
                    .Visibility_Lambda([this] { return bControlsOpen && TwinPawn() && !TwinPawn()->GetNavigationMessage().IsEmpty() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
                    [SAssignNew(NavigationFeedback, SButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(8, 10))
                        .AccessibleParams(AccessibleControl(TAttribute<FText>::CreateLambda([this] { return TwinPawn() ? TwinPawn()->GetNavigationMessage() : FText::GetEmpty(); })))
                        .OnClicked_Lambda([this] { if (TwinPawn()) TwinPawn()->DismissNavigationMessage(); FocusControl(NavigationButton); return FReply::Handled(); })
                        [SNew(STextBlock).Text_Lambda([this] { return TwinPawn() ? TwinPawn()->GetNavigationMessage() : FText::GetEmpty(); })
                            .AutoWrapText(true).Font(Font("Regular", 11)).ColorAndOpacity(Ink)]]]
                + SVerticalBox::Slot().AutoHeight()
                [SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().FillWidth(1).Padding(0, 0, 10, 0)
                    [SAssignNew(LivingButton, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(12, 10))
                        .AccessibleParams(AccessibleControl(LOCTEXT("LivingArrival", "Začať z obývačky")))
                        .OnClicked_Lambda([this]
                        { if (InitialTour.IsPending()) { ResumeGameplay(); return FReply::Handled(); }
                            EndNavigation(); if (TwinPawn() && TwinPawn()->StartWalkingTour()) ResumeGameplay(); else FocusControl(NavigationFeedback); return FReply::Handled(); })
                        [SNew(STextBlock).Text(LOCTEXT("LivingRestart", "Od začiatku")).Font(Font("Medium", 12)).ColorAndOpacity(Ink)]]
                    + SHorizontalBox::Slot().FillWidth(1.4f)
                    [SAssignNew(NavigationButton, BreziUI::SGameButton).ButtonStyle(&BreziUI::ButtonStyle(true)).ContentPadding(FMargin(16, 12))
                        .IsEnabled_Lambda([this] { return TwinPawn() && TwinPawn()->HasViewpoints(); })
                        .AccessibleParams(AccessibleControl(LOCTEXT("ResumeAX", "Pokračovať. Escape zatvorí menu a vráti herné ovládanie.")))
                        .OnClicked_Lambda([this] { ResumeGameplay(); return FReply::Handled(); })
                        [SNew(SHorizontalBox)
                            + SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)
                            [SNew(STextBlock).Text(LOCTEXT("ResumeShort", "Pokračovať")).Font(Font("Bold", 13)).ColorAndOpacity(BreziUI::Inset)]
                            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[BreziUI::Glyph(BreziUI::Icon::Play, 18, BreziUI::Inset)]]]]
            ]];
    ControlsAXContainer = Panel;
    WalkingModeControl = LivingButton;
    PanelControls.Add(LivingButton);
    PanelControls.Add(NavigationButton);
    return Panel;
}

FReply ABreziPlayerController::HandleDestinationKey(const FKeyEvent& Event)
{
    if (Event.IsControlDown() || Event.IsAltDown() || Event.IsCommandDown()) return FReply::Unhandled();
    if (Event.GetKey() == EKeys::Escape)
    {
        if (DestinationAnchor.IsValid()) DestinationAnchor->SetIsOpen(false);
        FocusControl(DestinationButton);
        return FReply::Handled();
    }
    if (Event.GetKey() != EKeys::Tab || DestinationControls.IsEmpty()) return FReply::Unhandled();
    const int32 Current = DestinationControls.IndexOfByKey(FSlateApplication::Get().GetKeyboardFocusedWidget());
    const int32 Next = Current == INDEX_NONE ? (Event.IsShiftDown() ? DestinationControls.Num() - 1 : 0)
        : (Current + (Event.IsShiftDown() ? -1 : 1) + DestinationControls.Num()) % DestinationControls.Num();
    FocusControl(DestinationControls[Next]);
    if (DestinationScrollBox.IsValid())
        DestinationScrollBox->ScrollDescendantIntoView(DestinationControls[Next], false, EDescendantScrollDestination::IntoView, 5.0f);
    return FReply::Handled();
}

TSharedRef<SWidget> ABreziPlayerController::BuildDestinationMenu()
{
    DestinationControls.Empty();
    TSharedRef<SVerticalBox> Items = SNew(SVerticalBox);
    if (const ABreziPawn* Pawn = TwinPawn())
    {
        int32 Index = 0;
        for (const FBreziViewpoint& View : Pawn->GetViewpoints())
        {
            const int32 Choice = Index++;
            TSharedRef<SButton> Button = DestinationAction(FText::FromString(RoomName(View.Id, View.Label)), FText::FromString(View.Label), FOnClicked::CreateLambda([this, Choice]
            {
                if (DestinationAnchor.IsValid()) DestinationAnchor->SetIsOpen(false);
                SelectNumberedView(Choice, true);
                ToggleHudCursor();
                return FReply::Handled();
            }));
            Items->AddSlot().AutoHeight().Padding(0, 0, 0, 4)[Button];
            DestinationControls.Add(Button);
        }
    }
    return SNew(SBreziInterface)
        .OnPreviewTab_Lambda([this](const FGeometry&, const FKeyEvent& Event) { return HandleDestinationKey(Event); })
        .OnUnhandledKey_Lambda([this](const FGeometry&, const FKeyEvent& Event) { return HandleDestinationKey(Event); })
        [SNew(SBorder).BorderImage_Lambda([this] { return &BreziUI::PanelBrush(bIncreaseContrast); }).Padding(12)
            [SNew(SBox).WidthOverride(272).MaxDesiredHeight_Lambda([this]
                { const float H = Interface.IsValid() ? Interface->GetCachedGeometry().GetLocalSize().Y : 540; return FMath::Max(100.0f, FMath::Min(440.0f, H - 160.0f)); })
                [SNew(SVerticalBox)
                    + SVerticalBox::Slot().AutoHeight().Padding(4, 2, 4, 12)
                    [SNew(STextBlock).Text(LOCTEXT("QuickRooms", "PRESKÚMAŤ DOM")).Font(Font("Bold", 9, 130)).ColorAndOpacity(Accent)]
                    + SVerticalBox::Slot().FillHeight(1)
                    [SAssignNew(DestinationScrollBox, SScrollBox) + SScrollBox::Slot()[Items]]]]];
}

TSharedRef<SWidget> ABreziPlayerController::BuildVisibleControls()
{
    using BreziUI::Icon;
    ToolbarControls.Empty();
    TSharedRef<SWrapBox> Dock = SNew(SWrapBox).UseAllottedSize(false)
        .PreferredSize_Lambda([this] { const float W = Interface.IsValid() ? Interface->GetCachedGeometry().GetLocalSize().X : 960;
            return FMath::Min(780.0f, FMath::Max(240.0f, W - 64.0f)); }).InnerSlotPadding(FVector2D(5, 5));
    const auto Add = [this, Dock](Icon Symbol, const TCHAR* Key, TAttribute<FText> Hint, TFunction<void()> Action)
    {
        TSharedPtr<BreziUI::SGameButton> Button;
        Dock->AddSlot()[SAssignNew(Button, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(12, 8))
            .IsEnabled_Lambda([this, Symbol] { return (Symbol != Icon::Person && Symbol != Icon::Recenter)
                || (TwinPawn() && TwinPawn()->IsWalkingMode()); })
            .AccessibleParams(AccessibleControl(Hint)).ToolTipText(Hint)
            .OnClicked_Lambda([Action] { Action(); return FReply::Handled(); })
            [SNew(SHorizontalBox)
                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[BreziUI::Glyph(Symbol, 20)]
                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(Key[0] ? 7 : 0, 0, 0, 0)
                [SNew(STextBlock).Text_Lambda([this, Symbol, Key] { return Symbol == Icon::Cursor && bHudCursor
                    ? LOCTEXT("HUDReturnGame", "HRA") : FText::FromString(Key); }).Font(Font("Bold", 9)).ColorAndOpacity(Quiet)]]];
        ToolbarControls.Add(Button);
    };
    DestinationButton = DestinationAction(LOCTEXT("HUDRoom", "Priestory"),
        LOCTEXT("HUDDestinationAX", "Vybrať miestnosť alebo pohľad na dom"), FOnClicked::CreateLambda([this]
        {
            FReply Reply = FReply::Handled();
            if (!DestinationAnchor.IsValid()) return Reply;
            StopHudMovement();
            DestinationAnchor->SetIsOpen(DestinationAnchor->ShouldOpenDueToClick(), false);
            if (DestinationAnchor->IsOpen() && !DestinationControls.IsEmpty())
            {
                FocusControl(DestinationControls[0]);
                Reply.SetUserFocus(DestinationControls[0].ToSharedRef(), EFocusCause::SetDirectly);
            }
            return Reply;
        }));
    DestinationButton->SetContent(SNew(SHorizontalBox)
        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[BreziUI::Glyph(Icon::Rooms, 20, Accent)]
        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(10, 0, 4, 0)
        [SNew(STextBlock).Text(LOCTEXT("HUDRoom", "Priestory")).Font(Font("Medium", 12)).ColorAndOpacity(Ink)]);
    Dock->AddSlot()[SAssignNew(DestinationAnchor, SMenuAnchor).Placement(MenuPlacement_AboveAnchor)
        .Method(EPopupMethod::UseCurrentWindow).OnGetMenuContent_Lambda([this] { return BuildDestinationMenu(); })[DestinationButton.ToSharedRef()]];
    ToolbarControls.Add(DestinationButton);
    Add(Icon::Home, TEXT(""), LOCTEXT("HUDHomeAX", "Môj dom · svetlá, tienenie, brány a scény"), [this] { SetMenuSection(3); PauseGameplay(); });
    Dock->AddSlot()[BuildFlightControl(false)];
    Add(Icon::Person, TEXT("V"), TAttribute<FText>::CreateLambda([this] { return TwinPawn() && TwinPawn()->IsThirdPersonCamera()
        ? LOCTEXT("HUDEyes", "Pohľad z očí · V") : LOCTEXT("HUDPerson", "Kamera za postavou · V"); }), [this] { TogglePersonCamera(); });
    Add(Icon::Recenter, TEXT("R"), LOCTEXT("HUDCenterAX", "Vystrediť kameru za postavou · R"), [this] { RecenterPersonCamera(); });
    Add(Icon::Minus, TEXT(""), LOCTEXT("HUDZoomOutAX", "Oddialiť kameru · koliesko alebo touchpad"), [this] { ZoomOut(); });
    Add(Icon::Plus, TEXT(""), LOCTEXT("HUDZoomInAX", "Priblížiť kameru · koliesko alebo touchpad"), [this] { ZoomIn(); });
    Add(Icon::Sun, TEXT("N"), TAttribute<FText>::CreateLambda([this] { return Atmosphere && Atmosphere->IsNight() ? LOCTEXT("HUDDay", "Denné svetlo · N") : LOCTEXT("HUDNight", "Nočná atmosféra · N"); }), [this] { ToggleTimeOfDay(); });
    Add(Icon::Settings, TEXT(""), LOCTEXT("HUDSettingsAX", "Atmosféra a kvalita obrazu"), [this] { SetMenuSection(1); PauseGameplay(); });
    Add(Icon::Cursor, TEXT("TAB"), TAttribute<FText>::CreateLambda([this] { return bHudCursor ? LOCTEXT("HUDGameMouse", "Vrátiť herné ovládanie") : LOCTEXT("HUDCursor", "Uvoľniť kurzor · Tab"); }), [this] { ToggleHudCursor(); });

    TSharedRef<SHorizontalBox> Movement = SNew(SHorizontalBox);
    for (const auto& Item : TArray<TPair<FKey, Icon>>{{EKeys::Left, Icon::ArrowLeft}, {EKeys::W, Icon::ArrowUp}, {EKeys::S, Icon::ArrowDown}, {EKeys::Right, Icon::ArrowRight}})
    {
        const FKey Key = Item.Key;
        const FText Name = Key == EKeys::W ? LOCTEXT("HUDForwardAX", "Pohyb dopredu. Podržte alebo kliknite pre krátky posun.")
            : Key == EKeys::S ? LOCTEXT("HUDBackAX", "Pohyb dozadu") : Key == EKeys::Left ? LOCTEXT("HUDLeftAX", "Otočiť doľava") : LOCTEXT("HUDRightAX", "Otočiť doprava");
        TSharedPtr<BreziUI::SGameButton> Button;
        Movement->AddSlot().AutoWidth().Padding(3, 0)
            [SAssignNew(Button, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(12, 10))
                .Visibility_Lambda([this] { return bHudCursor && TwinPawn() && (TwinPawn()->IsWalkingMode() || TwinPawn()->IsFlightMode()) ? EVisibility::Visible : EVisibility::Collapsed; })
                .AccessibleParams(AccessibleControl(Name)).ToolTipText(Name)
                .OnPressed_Lambda([this, Key] { BeginHudMovement(Key); }).OnReleased_Lambda([this, Key] { EndHudMovement(Key); })
                .OnClicked_Lambda([this, Key]
                {
                    // Native AX activation calls OnClicked without press/release.
                    // A real held button already owns its bounded release pulse.
                    if (!HudMovementKeys.Contains(Key)) { BeginHudMovement(Key); EndHudMovement(Key); }
                    return FReply::Handled();
                })
                [BreziUI::Glyph(Item.Value, 20)]];
        ToolbarControls.Add(Button);
    }
    TSharedRef<SHorizontalBox> Altitude = SNew(SHorizontalBox);
    for (const FKey Key : {EKeys::E, EKeys::Q})
    {
        const FText Name = Key == EKeys::E ? LOCTEXT("HUDAscendAX", "Letieť nahor · E") : LOCTEXT("HUDDescendAX", "Letieť nadol · Q");
        TSharedPtr<BreziUI::SGameButton> Button;
        Altitude->AddSlot().AutoWidth().Padding(3, 0)
            [SAssignNew(Button, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(12, 10))
                .Visibility_Lambda([this] { return bHudCursor && TwinPawn() && TwinPawn()->IsFlightMode() ? EVisibility::Visible : EVisibility::Collapsed; })
                .AccessibleParams(AccessibleControl(Name)).ToolTipText(Name)
                .OnPressed_Lambda([this, Key] { BeginHudMovement(Key); }).OnReleased_Lambda([this, Key] { EndHudMovement(Key); })
                .OnClicked_Lambda([this, Key]
                {
                    // Native AX activation calls OnClicked without press/release.
                    // A real held button already owns its bounded release pulse.
                    if (!HudMovementKeys.Contains(Key)) { BeginHudMovement(Key); EndHudMovement(Key); }
                    return FReply::Handled();
                })
                [SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[BreziUI::Glyph(Key == EKeys::E ? Icon::ArrowUp : Icon::ArrowDown, 20, Accent)]
                    + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(5, 0, 0, 0)
                    [SNew(STextBlock).Text(FText::FromString(Key == EKeys::E ? TEXT("E") : TEXT("Q"))).Font(Font("Bold", 9)).ColorAndOpacity(Quiet)]]];
        ToolbarControls.Add(Button);
    }
    Movement->AddSlot().AutoWidth()
        [SAssignNew(FlightMovementAXContainer, SBox)
            .Visibility_Lambda([this] { return bHudCursor && TwinPawn() && TwinPawn()->IsFlightMode() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })[Altitude]];
    TSharedPtr<BreziUI::SGameButton> Stop;
    Movement->AddSlot().AutoWidth().Padding(8, 0, 3, 0)
        [SAssignNew(Stop, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(12, 10))
            .Visibility_Lambda([this] { return bHudCursor && TwinPawn() && (TwinPawn()->IsWalkingMode() || TwinPawn()->IsFlightMode()) ? EVisibility::Visible : EVisibility::Collapsed; })
            .AccessibleParams(AccessibleControl(LOCTEXT("HUDStopAX", "Zastaviť pohyb"))).ToolTipText(LOCTEXT("HUDStopAX", "Zastaviť pohyb"))
            .OnClicked_Lambda([this] { StopHudMovement(); return FReply::Handled(); })[BreziUI::Glyph(Icon::Stop, 20, Accent)]];
    ToolbarControls.Add(Stop);
    return SNew(SVerticalBox)
        + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 0, 0, 10)
        [SAssignNew(MovementAXContainer, SBox).Visibility_Lambda([this] { return bHudCursor && TwinPawn() && (TwinPawn()->IsWalkingMode() || TwinPawn()->IsFlightMode()) ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
            [SNew(SBorder).BorderImage(&BreziUI::PanelBrush()).Padding(6)[Movement]]]
        + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
        [SNew(SBorder).BorderImage_Lambda([this] { return &BreziUI::PanelBrush(bIncreaseContrast); }).Padding(7)[Dock]]
        + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 9, 0, 0)
        [SNew(STextBlock).Text(LOCTEXT("HUDPointerHint", "TAB  VÝBER   ·   ENTER  POTVRDIŤ   ·   HRA  NÁVRAT KU KAMERE"))
            .Font(Font("Medium", 8, 90)).ColorAndOpacity(Ink).ShadowOffset(FVector2D(0, 1)).ShadowColorAndOpacity(FLinearColor::Black)];
}

TSharedRef<SWidget> ABreziPlayerController::BuildVariantPanel(bool bChimney)
{
    const auto Choices = SNew(SHorizontalBox);
    const auto AddChoice = [this, Choices, bChimney](int32 Layout, const FText& Label, const FText& Description)
    {
        const auto Selected = [this, Layout, bChimney]
        {
            return bHomeReady && (bChimney ? Home->GetChimneyVariant() : Home->GetTechnicalLayout()) == Layout;
        };
        TSharedPtr<SCheckBox> Choice;
        Choices->AddSlot().FillWidth(1).Padding(Layout == 0 ? FMargin(0, 0, 4, 0) : FMargin(4, 0, 0, 0))
        [SAssignNew(Choice, BreziUI::SGameCheckBox).Style(&QuietToggleStyle()).HAlign(HAlign_Center).Padding(FMargin(8, 6))
            .AccessibleParams(AccessibleControl(Description)).ToolTipText(Description)
            .IsChecked_Lambda([Selected] { return Selected() ? ECheckBoxState::Checked : ECheckBoxState::Unchecked; })
            .OnCheckStateChanged_Lambda([this, Layout, bChimney](ECheckBoxState)
            {
                if (bChimney) ChooseChimneyVariant(Layout);
                else ChooseTechnicalLayout(Layout);
            })
            [SNew(SHorizontalBox)
                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                [SNew(SBox).Padding(FMargin(0, 0, 6, 0))
                    .Visibility_Lambda([Selected] { return Selected() ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
                    [BreziUI::Glyph(BreziUI::Icon::Check, 16, Accent)]]
                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                [SNew(STextBlock).Text(Label).Font(Font("Medium", 11))
                    .ColorAndOpacity_Lambda([Selected] { return FSlateColor(Selected() ? Accent : Ink); })]]];
        (bChimney ? ChimneyControls : TechnicalControls).Add(Choice);
    };
    if (bChimney)
    {
        AddChoice(1, LOCTEXT("K1Masonry", "Murovaný"),
            LOCTEXT("K1MasonryAX", "Murovaný komín PLEWA. Hlavný návrh s čistiacimi dvierkami z terasy."));
        AddChoice(0, LOCTEXT("K1Straight", "Americký"),
            LOCTEXT("K1StraightAX", "Americký komín. Alternatíva s rovnou rúrou cez strechu."));
    }
    else
    {
        AddChoice(0, LOCTEXT("TechnicalWall", "Čelom k bojleru"),
            LOCTEXT("TechnicalWallAX", "Kotol čelom k bojleru, zásobník peliet pri bočných dverách a nádrž pri kuchyni. Predvolené rozloženie."));
        AddChoice(1, LOCTEXT("TechnicalOriginal", "Pôvodné"),
            LOCTEXT("TechnicalOriginalAX", "Pôvodné rozloženie kotla a zásobníka."));
    }
    auto& Panel = bChimney ? ChimneyPanel : TechnicalPanel;
    return SAssignNew(Panel, SBox).WidthOverride(344)
        .Visibility_Lambda([this, bChimney]
        {
            if (!(bChimney ? IsChimneyPanelVisible() : IsTechnicalRoomPanelVisible())) return EVisibility::Collapsed;
            return bShowMouseCursor ? EVisibility::SelfHitTestInvisible : EVisibility::HitTestInvisible;
        })
        [SNew(SBorder).BorderImage_Lambda([this] { return &BreziUI::PanelBrush(bIncreaseContrast); }).Padding(12)
            [SNew(SVerticalBox)
                + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
                [SNew(STextBlock).Text(bChimney ? LOCTEXT("K1Variants", "Krb · varianty komína") :
                    LOCTEXT("TechnicalVariants", "Technická miestnosť · varianty"))
                    .Font(Font("Medium", 12)).ColorAndOpacity(Ink)]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 10, 0, 9)[Choices]
                + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 0, 0, bChimney ? 8 : 0)
                [SNew(STextBlock).Visibility(bChimney ? EVisibility::HitTestInvisible : EVisibility::Collapsed)
                    .Text_Lambda([this] { return bHomeReady && Home->GetChimneyVariant()==1 ?
                        LOCTEXT("K1Terrace", "Hlavný návrh · čistenie z terasy") :
                        LOCTEXT("K1Alternative", "Alternatíva · rúra priamo cez strechu"); })
                    .Font(Font("Regular", 10)).ColorAndOpacity(Ink)]
                + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
                [SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().AutoWidth()[KeyHint(TEXT("K"), TEXT("Prepnúť"))]
                    + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(18, 0, 8, 0)
                    [BreziUI::Keycap(FText::FromString(TEXT("TAB")))]
                    + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                    [SNew(STextBlock).Font(Font("Regular", 11)).ColorAndOpacity(Ink)
                        .Text_Lambda([this] { return bHudCursor ? LOCTEXT("TechnicalNext", "Ďalej") : LOCTEXT("TechnicalCursor", "Kurzor"); })]]]];
}

void ABreziPlayerController::BuildInterface()
{
    if (!GEngine || !GEngine->GameViewport || Interface.IsValid()) return;
    SAssignNew(ViewButtons, SWrapBox).UseAllottedSize(false)
        .PreferredSize_Lambda([this] { return FMath::Max(1.0f, GetViewDockWidth() - 64.0f); })
        .InnerSlotPadding(FVector2D(8, 8));
    UpdateViewButtons();
    const auto HintVisible = [this] { return HintOpacity() > 0 ? EVisibility::HitTestInvisible : EVisibility::Collapsed; };
    const auto HintTint = [this] { return FLinearColor(1, 1, 1, HintOpacity()); };
    Interface = SNew(SBreziInterface)
        .OnPreviewTab_Lambda([this](const FGeometry&, const FKeyEvent& Event) { return HandleInterfaceKey(Event); })
        .OnUnhandledKey_Lambda([this](const FGeometry&, const FKeyEvent& Event) { return HandleInterfaceKey(Event); })
        [SNew(SOverlay)
            + SOverlay::Slot()
            [SAssignNew(GameplayAXContainer, SBox)
                .Visibility_Lambda([this] { return bControlsOpen ? EVisibility::Collapsed : EVisibility::SelfHitTestInvisible; })
                [SNew(SOverlay)
                    + SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Top).Padding(18, 16)
                    [BuildWeatherChip()]
                    + SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Top)
                        .Padding(TAttribute<FMargin>::CreateLambda([this]
                        { return FMargin(18, bHudCursor || GetViewDockWidth() < 510 ? 70.f : 16.f, 18, 0); }))
                    [SNew(SOverlay)
                        + SOverlay::Slot()[BuildVariantPanel(false)]
                        + SOverlay::Slot()[BuildVariantPanel(true)]]
                    + SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Top).Padding(18, 16)
                    [SAssignNew(ControlsButton, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(10, 7))
                        .Visibility_Lambda([this] { return bHudCursor && !bWeatherPanelOpen ? EVisibility::Visible : EVisibility::Collapsed; })
                        .AccessibleParams(AccessibleControl(LOCTEXT("PauseMenuAX", "Otvoriť menu a pozastaviť pohyb. Escape.")))
                        .OnClicked_Lambda([this] { SetMenuSection(0); PauseGameplay(); return FReply::Handled(); })
                        [SNew(SHorizontalBox)
                            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[BreziUI::Glyph(BreziUI::Icon::Menu, 18)]
                            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(9, 0)
                            [SNew(STextBlock).Text(LOCTEXT("MenuLabel", "Menu")).Font(Font("Medium", 11)).ColorAndOpacity(Ink)]
                            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[BreziUI::Keycap(FText::FromString(TEXT("ESC")))]]]
                    + SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)
                    [SNew(SBox).Visibility_Lambda([this] { return IsGameplayActive() && !bHudCursor && TwinPawn()->IsWalkingMode() ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
                        [SNew(SOverlay)
                            + SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)[BreziUI::Glyph(BreziUI::Icon::Plus, 9, FLinearColor(1, 1, 1, 0.7f))]
                            + SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)
                            [SNew(SBox).Visibility_Lambda([this] { return InteractionPrompt().IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
                                [BreziUI::Glyph(BreziUI::Icon::Recenter, 24, Accent)]]]]
                    + SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)
                        .Padding(TAttribute<FMargin>::CreateLambda([this]
                        {
                            if (!bHudCursor || !ToolbarAXContainer || !Interface) return FMargin(20, 100, 20, 0);
                            // The dock can wrap on small Retina windows. Reserve its
                            // measured height plus a full prompt line above the dock.
                            const float Dock = ToolbarAXContainer->GetDesiredSize().Y;
                            const float Height = Interface->GetCachedGeometry().GetLocalSize().Y;
                            return FMargin(16, 0, 16, FMath::Max(0.f, 2.f * Dock + 124.f - Height));
                        }))
                    [SAssignNew(InteractionAXContainer, SBox).MaxDesiredWidth(420)
                        .Visibility_Lambda([this] { return InteractionPrompt().IsEmpty() ? EVisibility::Collapsed : EVisibility::Visible; })
                        [SAssignNew(InteractionButton, BreziUI::SGameButton).ButtonStyle(&QuietButtonStyle()).ContentPadding(FMargin(12, 10))
                            .Visibility_Lambda([this] { return InteractionPrompt().IsEmpty() ? EVisibility::Collapsed : EVisibility::Visible; })
                            .AccessibleParams(AccessibleControl(TAttribute<FText>::CreateLambda([this] { return InteractionPrompt(); })))
                            .OnClicked_Lambda([this] { Interact(); return FReply::Handled(); })
                            [SNew(SHorizontalBox)
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 10, 0)[BreziUI::Keycap(FText::FromString(TEXT("E")), true)]
                                + SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)
                                [SNew(SVerticalBox)
                                    + SVerticalBox::Slot().AutoHeight()
                                    [SNew(STextBlock).Text_Lambda([this] { FString Prompt = InteractionPrompt().ToString(); Prompt.RemoveFromStart(TEXT("E · ")); return FText::FromString(Prompt); })
                                        .Font(Font("Medium", 11)).AutoWrapText(true).ColorAndOpacity(Ink)]
                                    + SVerticalBox::Slot().AutoHeight().Padding(0, 3, 0, 0)
                                    [SNew(STextBlock).Visibility_Lambda([this] { return SecondaryPrompt().IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
                                        .Text_Lambda([this] { return FText::Format(LOCTEXT("HoldHint", "Podržať E · {0}"), SecondaryPrompt()); })
                                        .Font(Font("Regular", 10)).AutoWrapText(true).ColorAndOpacity(Accent)]]]]]
                    + SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Top)
                        .Padding(TAttribute<FMargin>::CreateLambda([this]
                        {
                            const auto Panel = IsChimneyPanelVisible() ? ChimneyPanel :
                                (IsTechnicalRoomPanelVisible() ? TechnicalPanel : nullptr);
                            if (!Panel) return FMargin(20, 70, 20, 0);
                            const auto Size = Panel->GetDesiredSize();
                            return GetViewDockWidth() < 620 ? FMargin(20, 80 + Size.Y, 20, 0) : FMargin(20, 70, 30 + Size.X, 0);
                        }))
                    [SNew(SBorder).BorderImage(&BreziUI::InsetBrush()).Padding(FMargin(12, 7))
                        .Visibility_Lambda([this] { return !bWeatherPanelOpen && bHomeReady && !Home->GetFeedback().IsEmpty() ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
                        [SNew(STextBlock).Text_Lambda([this] { return bHomeReady ? Home->GetFeedback() : FText::GetEmpty(); })
                            .Font(Font("Medium", 11)).AutoWrapText(true).ColorAndOpacity(Ink)]]
                    + SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(16, 14)
                    [SNew(SBorder).BorderImage(&BreziUI::PanelBrush()).Padding(FMargin(14, 9))
                        .Visibility_Lambda([this, HintVisible] { return bHudCursor ? EVisibility::Collapsed : HintVisible(); })
                        .BorderBackgroundColor_Lambda(HintTint).ColorAndOpacity_Lambda(HintTint)
                        [SNew(STextBlock).Text_Lambda([this] { return TwinPawn() && TwinPawn()->IsFlightMode()
                            ? LOCTEXT("FlightHints", "WASD  Pohyb    ·    E / Q  Výška    ·    H  Prechádzka    ·    T  Počasie    ·    ESC  Menu")
                            : LOCTEXT("TourHints", "WASD  Pohyb    ·    E  Použiť    ·    TAB  Kurzor    ·    T  Počasie    ·    ESC  Menu"); })
                            .Font(Font("Medium", 10)).AutoWrapText(true).ColorAndOpacity(Ink)]]
                    + SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(16, 14)
                    [SAssignNew(ToolbarAXContainer, SBox).Visibility_Lambda([this] { return bHudCursor && !bWeatherPanelOpen ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
                        [BuildVisibleControls()]]
                    + SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Top).Padding(16)
                    [BuildWeatherPanel()]
                ]]
            + SOverlay::Slot()
            [SNew(SBorder).Padding(0).BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush"))
                .BorderBackgroundColor_Lambda([this] { return FLinearColor(0.006f, 0.009f, 0.012f, bReduceTransparency ? 1.0f : 0.70f); })
                .Visibility_Lambda([this] { return bControlsOpen ? EVisibility::Visible : EVisibility::Collapsed; })]
            + SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center).Padding(24)
            [BuildControlsMenu()]
            + SOverlay::Slot()
            [SNew(SBox).Visibility_Lambda([this] {
                return InitialTour.IsPending() && PendingTicks < 300 ? EVisibility::Visible : EVisibility::Collapsed;
            })[BreziLoading::Screen(true)]]
        ];
    ToolbarControls.Add(WeatherChip);
    ToolbarControls.Add(InteractionButton);
    ToolbarControls.Add(ControlsButton);
    UpdateAccessibleSubtrees();
    // GameLayerManager normalizes its pixel-based DPI curve by the platform
    // scale. Restore native point sizing so a 1080p Retina window does not
    // halve every label/control; keep the 3D render target independent.
    InterfaceHost = SNew(SDPIScaler).DPIScale_Lambda([]
    {
        const UGameViewportClient* Viewport = GEngine ? GEngine->GameViewport : nullptr;
        const TSharedPtr<SWindow> Window = Viewport ? Viewport->GetWindow() : nullptr;
        if (!Window.IsValid() || !Viewport->Viewport) return 1.0f;
        const float Curve = GetDefault<UUserInterfaceSettings>()->GetDPIScaleBasedOnSize(Viewport->Viewport->GetSizeXY());
        return FMath::Clamp(Window->GetDPIScaleFactor() / FMath::Max(0.1f, Curve), 0.25f, 4.0f);
    })[Interface.ToSharedRef()];
    GEngine->GameViewport->AddViewportWidgetContent(InterfaceHost.ToSharedRef(), 10);
}

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBreziMouseTransitionTest, "Brezi.Controls.Hud.MouseTransition",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::ClientContext | EAutomationTestFlags::EngineFilter)
bool FBreziMouseTransitionTest::RunTest(const FString& Parameters)
{
    UWorld* World = nullptr;
    if (GEngine)
        for (const FWorldContext& Context : GEngine->GetWorldContexts())
            if (Context.World()) { World = Context.World(); break; }
    if (!TestNotNull(TEXT("Input event timestamps have an initialized engine world"), World)) return false;
    // A separate world-owned input object exercises public event processing;
    // it has no live controller or input-component stack to move the player.
    UPlayerInput* Input = NewObject<UPlayerInput>(World);
    Input->DebugExecBindings.Empty();
    Input->InputKey(FInputKeyEventArgs::CreateSimulated(EKeys::W, IE_Pressed, 1.0f, 1));
    Input->InputKey(FInputKeyEventArgs::CreateSimulated(EKeys::MouseX, IE_Axis, 380.0f, 4));
    Input->InputKey(FInputKeyEventArgs::CreateSimulated(EKeys::MouseY, IE_Axis, -270.0f, 4));
    Input->ProcessInputStack(TArray<UInputComponent*>(), 1.0f / 60.0f, false);
    Input->InputKey(FInputKeyEventArgs::CreateSimulated(EKeys::W, IE_Repeat, 1.0f, 1));
    Input->InputKey(FInputKeyEventArgs::CreateSimulated(EKeys::MouseX, IE_Axis, 380.0f, 4));
    Input->InputKey(FInputKeyEventArgs::CreateSimulated(EKeys::MouseY, IE_Axis, -270.0f, 4));
    Input->SmoothedMouse[0] = 20;
    Input->SmoothedMouse[1] = -35;
    ClearStoredMouseLook(Input);
    for (const FKey Key : {EKeys::MouseX, EKeys::MouseY, EKeys::Mouse2D})
    {
        const FKeyState* Mouse = Input->GetKeyState(Key);
        if (!TestNotNull(TEXT("Real mouse events created this axis, including paired Mouse2D"), Mouse)) return false;
        TestTrue(TEXT("Pending and evaluated mouse values are discarded"), Mouse->RawValue.IsZero()
            && Mouse->Value.IsZero() && Mouse->RawValueAccumulator.IsZero());
        TestTrue(TEXT("Old capture samples cannot enter smoothing"), Mouse->SampleCountAccumulator == 0 && Mouse->PairSampledAxes == 0);
    }
    TestTrue(TEXT("Mouse smoothing is reset"), Input->SmoothedMouse[0] == 0 && Input->SmoothedMouse[1] == 0);
    const FKeyState* Preserved = Input->GetKeyState(EKeys::W);
    if (!TestNotNull(TEXT("Real W events created the walking key"), Preserved)) return false;
    TestTrue(TEXT("Held walking and its actual key event survive the mouse-only transition"), Preserved->bDown
        && Preserved->RawValueAccumulator.X == 1 && Preserved->EventCounts[IE_Pressed].Num() == 1
        && Preserved->EventAccumulator[IE_Repeat].Num() == 1);
    return true;
}

#if WITH_ACCESSIBILITY
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBreziDestinationActionTest, "Brezi.Controls.Hud.DestinationAction",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::ClientContext | EAutomationTestFlags::EngineFilter)
bool FBreziDestinationActionTest::RunTest(const FString& Parameters)
{
    int32 Activations = 0;
    const FText Label = FText::FromString(TEXT("Miestnosť / pohľad"));
    const TSharedRef<SButton> Button = DestinationAction(Label, Label, FOnClicked::CreateLambda([&Activations]
    {
        ++Activations;
        return FReply::Handled();
    }));
    TestTrue(TEXT("The toolbar stores the actual keyboard focus target"), Button->SupportsKeyboardFocus());
    TestTrue(TEXT("The destination action is accessible"), Button->IsAccessible());
    const TSharedRef<FSlateAccessibleWidget> Accessible = Button->CreateAccessibleWidget();
    TestTrue(TEXT("AX exposes a real button rather than the unknown combo wrapper"), Accessible->GetWidgetType() == EAccessibleWidgetType::Button);
    TestTrue(TEXT("AX supports keyboard focus"), Accessible->SupportsFocus());
    IAccessibleActivatable* Action = Accessible->AsActivatable();
    if (!TestNotNull(TEXT("AX exposes the same real activation path as pointer and keyboard"), Action)) return false;
    Action->Activate();
    TestEqual(TEXT("Native accessibility activation reaches the destination delegate exactly once"), Activations, 1);
    return true;
}
#endif
#endif

#undef LOCTEXT_NAMESPACE
