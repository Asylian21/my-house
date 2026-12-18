#include "BreziPlayerController.h"

#include "BreziAtmosphere.h"
#include "BreziGameUI.h"
#include "BreziPawn.h"
#include "GenericPlatform/GenericPlatformInputDeviceMapper.h"
#include "Widgets/Accessibility/SlateWidgetAccessibleTypes.h"
#include "Widgets/Input/SMenuAnchor.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"

#define LOCTEXT_NAMESPACE "BreziWeatherPanel"

namespace BreziWeatherUI
{
    constexpr int32 ModeCount = 6;

    FText WeatherName(int32 Mode)
    {
        switch (Mode)
        {
        case 1: return LOCTEXT("Cloudy", "Oblačno");
        case 2: return LOCTEXT("Rain", "Dážď");
        case 3: return LOCTEXT("Storm", "Búrka");
        case 4: return LOCTEXT("Fog", "Hmla");
        case 5: return LOCTEXT("Snow", "Sneh");
        default: return LOCTEXT("Clear", "Jasno");
        }
    }

    BreziUI::Icon WeatherGlyph(int32 Mode)
    {
        using BreziUI::Icon;
        switch (Mode)
        {
        case 1: return Icon::Cloud;
        case 2: return Icon::Rain;
        case 3: return Icon::Thunder;
        case 4: return Icon::Fog;
        case 5: return Icon::Snow;
        default: return Icon::Sun;
        }
    }

    FAccessibleWidgetData Accessible(TAttribute<FText> Text)
    {
        FAccessibleWidgetData Data(EAccessibleBehavior::Custom, EAccessibleBehavior::Custom, false);
        Data.AccessibleText = Text;
        Data.AccessibleSummaryText = Text;
        return Data;
    }
}

void ABreziPlayerController::ToggleWeatherShortcut()
{
    if (IsInputKeyDown(EKeys::LeftCommand) || IsInputKeyDown(EKeys::RightCommand)
        || IsInputKeyDown(EKeys::LeftControl) || IsInputKeyDown(EKeys::RightControl)
        || IsInputKeyDown(EKeys::LeftAlt) || IsInputKeyDown(EKeys::RightAlt)) return;
    ToggleWeatherPanel();
}

void ABreziPlayerController::ToggleWeatherPanel()
{
    if (!Atmosphere || !IsGameplayActive() || IsEditingText() || WeatherControls.IsEmpty()
        || (DestinationAnchor && DestinationAnchor->IsOpen())) return;
    if (bWeatherPanelOpen)
    {
        const bool bReturn = bWeatherReturnToCursor;
        bWeatherPanelOpen = false;
        bWeatherReturnToCursor = false;
        if (!bReturn) ResumeGameplay();
        else
        {
            UpdateAccessibleSubtrees();
            FocusControl(WeatherChip);
        }
        return;
    }

    // Borrow the existing HUD cursor without pausing time or changing the
    // camera mode. Clear held widget keys before removing their release targets.
    const bool bWasCursor = bHudCursor;
    if (!bWasCursor) ToggleHudCursor();
    else StopHudMovement();
    if (!bHudCursor) return;
    InteractionHold.Cancel();
    HeldTarget.Reset();
    bHudCursorDoor = false;
    bWeatherReturnToCursor = bWasCursor;
    bWeatherPanelOpen = true;
    UpdateAccessibleSubtrees();
    if (WeatherScroll) WeatherScroll->ScrollToStart();
    FocusControl(WeatherControls[0]);
}

TSharedRef<SWidget> ABreziPlayerController::BuildWeatherChip()
{
    using namespace BreziWeatherUI;
    using namespace BreziUI;
    const auto Current = [this] { return Atmosphere ? Atmosphere->GetWeatherMode() : 0; };
    const auto Symbols = SNew(SOverlay);
    for (int32 Mode = 0; Mode <= ModeCount; ++Mode)
    {
        Symbols->AddSlot()
            [SNew(SBox).Visibility_Lambda([this, Current, Mode]
            {
                const int32 Selected = Current() == 0 && Atmosphere && Atmosphere->IsNight() ? ModeCount : Current();
                return Mode == Selected ? EVisibility::HitTestInvisible : EVisibility::Collapsed;
            })[Glyph(Mode == ModeCount ? Icon::Moon : WeatherGlyph(Mode), 21, Accent)]];
    }
    const auto Title = TAttribute<FText>::CreateLambda([this, Current]
    {
        return FText::Format(LOCTEXT("ChipAX", "Čas a počasie · {0} · {1} · T"), TimeLabel(), WeatherName(Current()));
    });
    const auto Main = SAssignNew(WeatherChip, SGameButton)
        .ButtonStyle(&ButtonStyle()).ContentPadding(FMargin(12, 8))
        .Visibility_Lambda([this]
        {
            if (bWeatherPanelOpen || HintOpacity() <= 0.f) return EVisibility::Collapsed;
            return bHudCursor ? EVisibility::Visible : EVisibility::HitTestInvisible;
        })
        .AccessibleParams(Accessible(Title)).ToolTipText(Title)
        .OnClicked_Lambda([this] { ToggleWeatherPanel(); return FReply::Handled(); })
        [SNew(SHorizontalBox)
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Symbols]
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(8,0)
                [SNew(STextBlock).Text_Lambda([this] { return TimeLabel(); }).Font(Font("Bold",12)).ColorAndOpacity(Ink)]
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                [SNew(STextBlock).Text_Lambda([Current] { return WeatherName(Current()); }).Font(Font("Medium",11))
                    .Visibility_Lambda([this] { return bHudCursor && Interface && Interface->GetCachedGeometry().GetLocalSize().X < 405
                        ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
                    .ColorAndOpacity_Lambda([this] { return FSlateColor(bIncreaseContrast ? Ink : Quiet); })]
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(10,0,0,0)
                [Keycap(FText::FromString(TEXT("T")),true)]];
    return Main;
}

TSharedRef<SWidget> ABreziPlayerController::BuildWeatherPanel()
{
    using namespace BreziWeatherUI;
    using namespace BreziUI;
    WeatherControls.Reset();
    const auto TimePicker = BuildDayPicker(true);
    const auto Current = [this] { return Atmosphere ? Atmosphere->GetWeatherMode() : 0; };
    const auto Strength = [this] { return Atmosphere ? Atmosphere->GetWeatherStrength() : 0.f; };
    const auto StrengthLabel = [Current, Strength]
    {
        return Current() == 0 ? LOCTEXT("NoStrength", "—")
            : FText::FromString(FString::Printf(TEXT("%d %%"), FMath::RoundToInt(Strength() * 100.f)));
    };
    const auto Grid = SNew(SVerticalBox);
    for (int32 Row = 0; Row < 2; ++Row)
    {
        const auto LineBox = SNew(SHorizontalBox);
        for (int32 Column = 0; Column < 3; ++Column)
        {
            const int32 Mode = Row * 3 + Column;
            const auto Name = WeatherName(Mode);
            TSharedPtr<SGameCheckBox> Choice;
            LineBox->AddSlot().FillWidth(1).Padding(Column ? 6.f : 0.f, 0, 0, 0)
                [SAssignNew(Choice, SGameCheckBox).Style(&ToggleStyle()).Padding(FMargin(3,8))
                    .AccessibleParams(Accessible(FText::Format(LOCTEXT("ModeAX", "Počasie · {0}"), Name)))
                    .IsChecked_Lambda([Current, Mode] { return Current() == Mode ? ECheckBoxState::Checked : ECheckBoxState::Unchecked; })
                    .OnCheckStateChanged_Lambda([this, Mode, Strength](ECheckBoxState)
                    {
                        if (Atmosphere) Atmosphere->SetWeather(Mode, Mode && Strength() <= 0.f ? .65f : Strength());
                    })
                    [SNew(SBox).HAlign(HAlign_Center).VAlign(VAlign_Center)
                        [SNew(SHorizontalBox)
                            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                            [SNew(SBox).Padding(FMargin(0,0,7,0))
                                .Visibility_Lambda([this] { return Interface && Interface->GetCachedGeometry().GetLocalSize().X < 360
                                    ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
                                [Glyph(WeatherGlyph(Mode), 20, Accent)]]
                            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                            [SNew(STextBlock).Text(Name).Font(Font("Medium",11))
                                .ColorAndOpacity_Lambda([Current, Mode] { return FSlateColor(Current() == Mode ? Accent : Ink); })]]]];
            WeatherControls.Add(Choice);
        }
        Grid->AddSlot().AutoHeight().Padding(0, Row ? 6 : 0, 0, 0)[LineBox];
    }
    TSharedPtr<SGameSlider> Intensity;
    TSharedPtr<SGameButton> Close;
    const FText CloseTitle = LOCTEXT("CloseAX", "Zbaliť čas a počasie · T alebo Escape");
    const auto Panel = SAssignNew(WeatherPanel, SBox)
        .Visibility_Lambda([this] { return bWeatherPanelOpen ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
        .WidthOverride_Lambda([this]
        {
            const float Width = Interface ? Interface->GetCachedGeometry().GetLocalSize().X : 0;
            return Width > 0 ? FMath::Clamp(Width - 32.f, 218.f, 386.f) : 386.f;
        })
        .MaxDesiredHeight_Lambda([this]
        {
            const float Height = Interface ? Interface->GetCachedGeometry().GetLocalSize().Y : 0;
            return Height > 0 ? FMath::Max(120.f, Height - 32.f) : 410.f;
        })
        [SNew(SBorder).BorderImage_Lambda([this] { return &PanelBrush(bIncreaseContrast); }).Padding(FMargin(16, 12, 16, 8))
            .OnMouseButtonDown_Lambda([](const FGeometry&, const FPointerEvent&) { return FReply::Handled(); })
            [SNew(SVerticalBox)
                + SVerticalBox::Slot().AutoHeight()
                [SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                    [SNew(STextBlock).Text_Lambda([this] { return TimeLabel(); }).Font(Font("Medium",22)).ColorAndOpacity(Accent)]
                    + SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(12,0,6,0)
                    [SNew(STextBlock).Text(LOCTEXT("Panel", "Čas a počasie")).Font(Font("Medium",12)).ColorAndOpacity(Ink).AutoWrapText(true)]
                    + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0,0,8,0)[Keycap(FText::FromString(TEXT("T")))]
                    + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                    [SAssignNew(Close,SGameButton).ButtonStyle(&ButtonStyle()).ContentPadding(8)
                        .AccessibleParams(Accessible(CloseTitle)).ToolTipText(CloseTitle)
                        .OnClicked_Lambda([this] { ToggleWeatherPanel(); return FReply::Handled(); })
                        [Glyph(Icon::Close, 20, Ink)]]]
                + SVerticalBox::Slot().FillHeight(1)
                [SAssignNew(WeatherScroll, SScrollBox).ConsumeMouseWheel(EConsumeMouseWheel::Always)
                    .ScrollWhenFocusChanges(EScrollWhenFocusChanges::InstantScroll)
                    + SScrollBox::Slot()
                    [SNew(SVerticalBox)
                        + SVerticalBox::Slot().AutoHeight()[TimePicker]
                        + SVerticalBox::Slot().AutoHeight().Padding(0,16,0,14)
                        [SNew(SBox).HeightOverride(1)[SNew(SBorder).Padding(0)
                            .BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush")).BorderBackgroundColor(Line)]]
                        + SVerticalBox::Slot().AutoHeight()[Grid]
                        + SVerticalBox::Slot().AutoHeight().Padding(2,15,2,0)
                        [SNew(SHorizontalBox)
                            + SHorizontalBox::Slot().FillWidth(1)
                            [SNew(STextBlock).Text(LOCTEXT("Intensity","Intenzita")).Font(Font("Medium",11))
                                .ColorAndOpacity_Lambda([this, Current] { return FSlateColor(Current() || bIncreaseContrast ? Ink : Quiet); })]
                            + SHorizontalBox::Slot().AutoWidth()
                            [SNew(STextBlock).Text_Lambda(StrengthLabel).Font(Font("Medium",11)).ColorAndOpacity(Accent)]]
                        + SVerticalBox::Slot().AutoHeight()
                        [SNew(SBox).HeightOverride(44)
                            [SAssignNew(Intensity,SGameSlider).Style(&SliderStyle()).RequiresControllerLock(false)
                                .MinValue(0.f).MaxValue(1.f).StepSize(.05f)
                                .IsEnabled_Lambda([Current] { return Current() != 0; })
                                .Value_Lambda([Current,Strength] { return Current() ? Strength() : 0.f; })
                                .SliderBarColor_Lambda([this] { return SliderRailColor(bIncreaseContrast); }).SliderHandleColor(Accent)
                                .AccessibleParams(Accessible(TAttribute<FText>::CreateLambda([Current, StrengthLabel]
                                    { return FText::Format(LOCTEXT("StrengthAX", "Intenzita · {0} · {1}"), WeatherName(Current()), StrengthLabel()); })))
                                .OnValueChanged_Lambda([this,Current](float Value)
                                    { if (Atmosphere && Current()) Atmosphere->SetWeather(Current(),Value); })]]]]]];
    WeatherControls.Add(Intensity);
    WeatherControls.Add(Close);
    return Panel;
}

void ABreziPlayerController::TickWeatherRegression()
{
    if (!HasForegroundWindow() || !Atmosphere) return;
    if (WeatherPhase == 0)
    {
        InitialWeatherMode = Atmosphere->GetWeatherMode();
        InitialWeatherStrength = Atmosphere->GetWeatherStrength();
        InitialWeatherHour = Atmosphere->GetRequestedHour();
        ++WeatherPhase;
        return;
    }
    const auto Restore = [this]
    {
        Atmosphere->SetHour(InitialWeatherHour, false);
        Atmosphere->SetWeather(InitialWeatherMode, InitialWeatherStrength);
    };
    const auto Check = [&](bool bOk, const TCHAR* Error)
    {
        if (!bOk)
        {
            WeatherFailure = Error;
            WeatherPhase = INDEX_NONE;
            Restore();
        }
        return bOk;
    };
    const auto Press = [](const TSharedPtr<SWidget>& Target)
    {
#if WITH_ACCESSIBILITY
        if (!Target || !Target->IsEnabled()) return false;
        const auto Widget = FSlateAccessibleWidgetCache::GetAccessibleWidgetChecked(Target);
        auto* Action = Widget.IsValid() ? Widget->AsActivatable() : nullptr;
        if (!Action) return false;
        Action->Activate();
        return true;
#else
        return false;
#endif
    };
    const auto Nudge = [](const TSharedPtr<SWidget>& Slider, EUINavigation Direction)
    {
        Slider->OnNavigation(Slider->GetCachedGeometry(), FNavigationEvent(FModifierKeysState(),
            IPlatformInputDeviceMapper::Get().GetDefaultInputDevice(), Direction, ENavigationGenesis::Keyboard));
    };
    if (!Check(IsGameplayActive() && !bControlsOpen && WeatherControls.Num() == 16, TEXT("gameplay"))) return;
    const int32 Phase = WeatherPhase++;
    switch (Phase)
    {
    case 1:
        Check(bWeatherPanelOpen && bHudCursor && InteractionPrompt().IsEmpty() && Press(WeatherControls[5])
            && FMath::IsNearlyEqual(Atmosphere->GetRequestedHour(),18.5,.001), TEXT("preset"));
        break;
    case 3:
        Nudge(WeatherControls[0], EUINavigation::Right);
        Check(FMath::IsNearlyEqual(Atmosphere->GetHour(),18.5 + 1./12.,.001), TEXT("hour"));
        break;
    case 4: case 5: case 6: case 7: case 8: case 9:
        Check(Press(WeatherControls[8 + Phase - 4]) && Atmosphere->GetWeatherMode() == Phase - 4, TEXT("mode"));
        break;
    case 11:
    {
        const float Old = Atmosphere->GetWeatherStrength();
        Nudge(WeatherControls[14], Old > .5f ? EUINavigation::Left : EUINavigation::Right);
        Check(FMath::IsNearlyEqual(Atmosphere->GetWeatherStrength(), Old + (Old > .5f ? -.05f : .05f), .001f), TEXT("strength"));
        break;
    }
    case 12:
        Restore();
        Check(Press(WeatherControls[15]) && !bWeatherPanelOpen && !bHudCursor, TEXT("close"));
        break;
    case 13:
        ToggleHudCursor();
        break;
    case 14:
        Check(Press(WeatherChip) && bWeatherPanelOpen && bHudCursor, TEXT("chip"));
        break;
    case 15:
        HandleEscape();
        Check(!bWeatherPanelOpen && bHudCursor, TEXT("escape"));
        break;
    case 16:
        bWeatherPassed = Check(Press(WeatherChip) && bWeatherPanelOpen && bHudCursor
            && Atmosphere->GetWeatherMode() == InitialWeatherMode
            && FMath::IsNearlyEqual(Atmosphere->GetWeatherStrength(), InitialWeatherStrength, .001f)
            && FMath::IsNearlyEqual(Atmosphere->GetRequestedHour(), InitialWeatherHour, .001), TEXT("return"));
        WeatherPhase = INDEX_NONE;
        break;
    }
}

#undef LOCTEXT_NAMESPACE
