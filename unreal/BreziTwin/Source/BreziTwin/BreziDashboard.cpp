#include "BreziPlayerController.h"

#include "BreziAtmosphere.h"
#include "BreziGameUI.h"
#include "BreziHome.h"
#include "Widgets/Accessibility/SlateWidgetAccessibleTypes.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"

#define LOCTEXT_NAMESPACE "BreziDashboard"

namespace BreziDashboard
{
    FAccessibleWidgetData Control(TAttribute<FText> Text)
    {
        FAccessibleWidgetData Data(EAccessibleBehavior::Custom, EAccessibleBehavior::Custom, false);
        Data.AccessibleText = Text;
        Data.AccessibleSummaryText = Text;
        return Data;
    }

    TSharedRef<SWidget> Heading(const FText& Title)
    {
        return SNew(STextBlock).Text(Title).Font(BreziUI::Font("Bold", 10, 80)).ColorAndOpacity(BreziUI::Ink);
    }

    TSharedRef<SWidget> Action(const FText& Text, const FText& Accessible, TArray<TSharedPtr<SWidget>>& Controls,
        TFunction<void()> Callback, bool bPrimary = false)
    {
        const auto Button = SNew(BreziUI::SGameButton).ButtonStyle(&BreziUI::ButtonStyle(bPrimary))
            .ContentPadding(FMargin(13, 9)).AccessibleParams(Control(Accessible)).ToolTipText(Accessible)
            .OnClicked_Lambda([Callback = MoveTemp(Callback)] { Callback(); return FReply::Handled(); })
            [SNew(STextBlock).Text(Text).Font(BreziUI::Font("Medium", 11)).AutoWrapText(true)
                .ColorAndOpacity(bPrimary ? BreziUI::Inset : BreziUI::Ink)];
        Controls.Add(Button);
        return Button;
    }

    // The hour thumb travels from midnight to midnight, above an unlit
    // gradient with its endpoints inset by half the diameter of the thumb.
    class SDayRail final : public SLeafWidget
    {
    public:
        SLATE_BEGIN_ARGS(SDayRail) {}
        SLATE_END_ARGS()
        void Construct(const FArguments&) { SetVisibility(EVisibility::HitTestInvisible); }
        FVector2D ComputeDesiredSize(float) const override { return FVector2D(80, 6); }
        int32 OnPaint(const FPaintArgs&, const FGeometry& Geometry, const FSlateRect&,
            FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle&, bool) const override
        {
            const auto Size = Geometry.GetLocalSize();
            TArray<FSlateGradientStop> Stops;
            Stops.Reserve(8);
            const auto Add = [&](float Hour, FLinearColor Color)
            {
                Stops.Emplace(FVector2f(Size.X, Size.Y) * (Hour / 24.f), Color);
            };
            using BreziUI::SRGB;
            Add(0, SRGB(73, 83, 151)); Add(5, SRGB(131, 123, 177)); Add(6.5, SRGB(248, 177, 115));
            Add(9, SRGB(149, 203, 232)); Add(14, SRGB(199, 224, 238)); Add(18.5, SRGB(248, 180, 95));
            Add(20, SRGB(175, 115, 156)); Add(24, SRGB(73, 83, 151));
            FSlateDrawElement::MakeGradient(Out, Layer, Geometry.ToPaintGeometry(), MoveTemp(Stops),
                Orient_Vertical, ESlateDrawEffect::None, FVector4f(3.f));
            return Layer;
        }
    };

    FText Clock(double Hour)
    {
        const int32 Minutes = BreziInterface::Minutes(Hour);
        return FText::FromString(FString::Printf(TEXT("%02d:%02d"), Minutes / 60, Minutes % 60));
    }
}

FText ABreziPlayerController::TimeLabel() const
{
    return Atmosphere ? BreziDashboard::Clock(Atmosphere->GetHour()) : FText::GetEmpty();
}

TSharedRef<SWidget> ABreziPlayerController::BuildDayPicker(bool bCompact)
{
    using namespace BreziDashboard;
    using namespace BreziUI;
    auto& Controls = bCompact ? WeatherControls : AtmosphereControls;
    const auto Requested = [this] { return Atmosphere ? Atmosphere->GetRequestedHour() : 16.5; };
    const auto Presets = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(bCompact ? 4 : 6, 6));
    TSharedPtr<BreziUI::SGameSlider> Slider;
    const auto Picker = SNew(SVerticalBox)
        + SVerticalBox::Slot().AutoHeight()
        [SNew(SHorizontalBox).Visibility(bCompact ? EVisibility::Collapsed : EVisibility::SelfHitTestInvisible)
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 10, 0)[Glyph(Icon::Sun, 20, Accent)]
            + SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)[Heading(LOCTEXT("HourTitle", "DENNÁ DOBA"))]
            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
            [SNew(STextBlock).Text_Lambda([this] { return TimeLabel(); }).Font(BreziUI::Font("Medium", 17)).ColorAndOpacity(Accent)]]
        + SVerticalBox::Slot().AutoHeight().Padding(2, 0, 2, 6)
        [SNew(SBox).HeightOverride(44)
            [SNew(SOverlay)
            + SOverlay::Slot().VAlign(VAlign_Center).Padding(8, 0)
            [SNew(SBox).Visibility(bCompact ? EVisibility::HitTestInvisible : EVisibility::Collapsed)[SNew(SDayRail)]]
            + SOverlay::Slot()
            [SAssignNew(Slider, BreziUI::SGameSlider).Style(&SliderStyle())
                .MinValue(0.f).MaxValue(24.f).StepSize(1.f / 12.f).RequiresControllerLock(false)
                .IsEnabled_Lambda([this] { return Atmosphere != nullptr; })
                .Value_Lambda([Requested] { return float(Requested()); })
                .SliderBarColor_Lambda([this, bCompact] { return bCompact && !bIncreaseContrast ? FLinearColor::Transparent : SliderRailColor(bIncreaseContrast); }).SliderHandleColor(bCompact ? Ink : Accent)
                .AccessibleParams(Control(TAttribute<FText>::CreateLambda([Requested]
                    { return FText::Format(LOCTEXT("ClockAX", "Denná doba {0}. Šípky menia čas o päť minút."), Clock(Requested())); })))
                .OnValueChanged_Lambda([this](float Value) { SetHour(Value, true); })]]]
        + SVerticalBox::Slot().AutoHeight()[Presets];
    Controls.Add(Slider);
    for (const auto& Entry : TArray<TPair<double, FText>>{
        {6., LOCTEXT("Dawn", "Svitanie")}, {9., LOCTEXT("Morning", "Ráno")}, {12., LOCTEXT("Noon", "Poludnie")},
        {16.5, LOCTEXT("Afternoon", "Popoludnie")}, {18.5, LOCTEXT("GoldenHour", "Zlatá hodina")},
        {19.75, LOCTEXT("Dusk", "Súmrak")}, {23., LOCTEXT("Night", "Noc")}})
    {
        const double Hour = Entry.Key;
        const FText Title = FText::Format(LOCTEXT("PresetAX", "{0} · {1}"), Entry.Value, Clock(Hour));
        TSharedPtr<SGameCheckBox> Choice;
        Presets->AddSlot()
            [SAssignNew(Choice, SGameCheckBox).Style(&ToggleStyle()).Padding(bCompact ? FMargin(2, 6) : FMargin(11, 8))
                .IsEnabled_Lambda([this] { return Atmosphere != nullptr; })
                .IsChecked_Lambda([Requested, Hour] { return BreziInterface::Minutes(Requested()) == BreziInterface::Minutes(Hour)
                    ? ECheckBoxState::Checked : ECheckBoxState::Unchecked; })
                .AccessibleParams(Control(Title)).ToolTipText(Title)
                .OnCheckStateChanged_Lambda([this, Hour](ECheckBoxState) { SetHour(Hour, false); })
                [SNew(STextBlock).Text(bCompact ? Clock(Hour) : Entry.Value).Justification(ETextJustify::Center)
                    .Font(BreziUI::Font("Medium", bCompact ? 10 : 11)).ColorAndOpacity(Ink)]];
        Controls.Add(Choice);
    }
    return Picker;
}

void ABreziPlayerController::RefreshSavedScenes()
{
    using namespace BreziDashboard;
    SavedSceneControls.Reset();
    if (!SavedScenes) return;
    SavedScenes->ClearChildren();
    if (!bHomeReady) return;
    for (const FString& Name : Home->SavedNames())
    {
        const FText Label = FText::FromString(Name);
        SavedScenes->AddSlot()
            [SNew(SBox).MaxDesiredWidth_Lambda([this] { return FMath::Max(120.f, GetViewDockWidth() - 88.f); })
            [Action(Label, FText::Format(LOCTEXT("LoadAX", "Načítať scénu {0}"), Label), SavedSceneControls, [this, Name, Label]
                {
                    ConfirmSaveName.Reset();
                    if (Home->Load(Name))
                    {
                        SceneName = Label;
                        SceneNotice = FText::Format(LOCTEXT("Loaded", "Načítaná scéna · {0}"), Label);
                    }
                    else SceneNotice = LOCTEXT("LoadFailure", "Scénu sa nepodarilo načítať.");
                })]];
    }
}

void ABreziPlayerController::SaveHomeScene()
{
    if (!bHomeReady) return;
    const FString Name = SceneName.ToString().TrimStartAndEnd();
    if (Name.IsEmpty())
    {
        SceneNotice = LOCTEXT("MissingName", "Pomenujte scénu.");
        FocusControl(SceneNameInput);
        return;
    }
    if (ConfirmSaveName != Name && Home->SavedNames().ContainsByPredicate([&Name](const FString& Existing)
        { return Name.Equals(Existing, ESearchCase::IgnoreCase); }))
    {
        ConfirmSaveName = Name;
        SceneNotice = LOCTEXT("Overwrite", "Táto scéna už existuje. Opätovným uložením ju prepíšete.");
        return;
    }
    ConfirmSaveName.Reset();
    if (Home->Save(Name))
    {
        SceneNotice = FText::Format(LOCTEXT("Saved", "Uložená scéna · {0}"), FText::FromString(Name));
        RefreshSavedScenes();
    }
    else SceneNotice = LOCTEXT("SaveFailure", "Scénu sa nepodarilo uložiť. Skontrolujte názov a skúste to znova.");
}

TSharedRef<SWidget> ABreziPlayerController::BuildHomeDashboard()
{
    using namespace BreziDashboard;
    using namespace BreziUI;
    SceneControls.Reset();
    GroupControls.Reset();
    if (!bHomeReady)
        return SNew(STextBlock).Text(LOCTEXT("Unavailable", "Vybavenie domu sa nepodarilo načítať."))
            .AutoWrapText(true).ColorAndOpacity(Ink).Font(BreziUI::Font("Regular", 12));

    TSharedPtr<SGameButton> Save;
    const auto Bar = SNew(SHorizontalBox)
        + SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)
        [SNew(SBox).MinDesiredHeight(44)
            [SAssignNew(SceneNameInput, SEditableTextBox).Font(BreziUI::Font("Regular", 12))
                .ForegroundColor(Ink).BackgroundColor(Inset).Padding(FMargin(10, 10)).SelectAllTextWhenFocused(true)
                .HintText(LOCTEXT("ScenePlaceholder", "Názov scény")).ClearKeyboardFocusOnCommit(false)
                .AccessibleParams(Control(LOCTEXT("SceneNameAX", "Názov vlastnej scény")))
                .Text_Lambda([this] { return SceneName; })
                .OnTextChanged_Lambda([this](const FText& Text)
                    {
                        // Slate also reports bound text refreshes after a load or reset.
                        // Only user edits should dismiss the resulting confirmation.
                        if (SceneName.ToString() == Text.ToString()) return;
                        SceneName = Text;
                        ConfirmSaveName.Reset();
                        SceneNotice = FText::GetEmpty();
                    })
                .OnTextCommitted_Lambda([this](const FText&, ETextCommit::Type Type)
                    { if (Type == ETextCommit::OnEnter) SaveHomeScene(); })]]
        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(8, 0, 0, 0)
        [SAssignNew(Save, SGameButton).ButtonStyle(&ButtonStyle(true)).ContentPadding(FMargin(14, 9))
            .AccessibleParams(Control(LOCTEXT("SceneSaveAX", "Uložiť scénu vrátane času a stavu zariadení")))
            .OnClicked_Lambda([this] { SaveHomeScene(); return FReply::Handled(); })
            [SNew(STextBlock).Text_Lambda([this] { return ConfirmSaveName.IsEmpty() ? LOCTEXT("Save", "Uložiť") : LOCTEXT("Replace", "Prepísať"); })
                .Font(BreziUI::Font("Bold", 11)).ColorAndOpacity(Inset)]];
    SceneControls.Add(SceneNameInput);
    SceneControls.Add(Save);
    Bar->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(8, 0, 0, 0)
        [Action(LOCTEXT("Reset", "Obnoviť dom"), LOCTEXT("ResetAX", "Obnoviť pôvodný stav domu. Uložené scény zostanú zachované."),
            SceneControls, [this]
            {
                ConfirmSaveName.Reset();
                if (Home->Reset())
                {
                    SceneName = FText::GetEmpty();
                    SceneNotice = LOCTEXT("ResetDone", "Dom je opäť vo východiskovom stave.");
                }
                else SceneNotice = LOCTEXT("ResetFailure", "Dom sa nepodarilo obnoviť.");
            })];
    SAssignNew(SavedScenes, SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(6, 6));
    RefreshSavedScenes();

    TArray<FString> Rooms;
    for (const FBreziHomeItem& Item : Home->GetItems())
        if (Item.bRemote && !Item.Group.IsEmpty()) Rooms.AddUnique(Item.Group);
    Rooms.Sort();
    Rooms.Insert(FString(), 0);
    const auto Groups = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(6, 6));
    for (const FString& Room : Rooms)
    {
        TSharedPtr<SGameCheckBox> Choice;
        const FText Label = Room.IsEmpty() ? LOCTEXT("All", "Celý dom") : FText::FromString(Room);
        Groups->AddSlot()
            [SAssignNew(Choice, SGameCheckBox).Style(&ToggleStyle()).Padding(FMargin(11, 9))
                .IsChecked_Lambda([this, Room] { return SelectedRoom == Room ? ECheckBoxState::Checked : ECheckBoxState::Unchecked; })
                .AccessibleParams(Control(FText::Format(LOCTEXT("Devices", "Zobraziť zariadenia · {0}"), Label)))
                .OnCheckStateChanged_Lambda([this, Room](ECheckBoxState)
                    {
                        if (Room != SelectedRoom) { SelectedRoom = Room; RefreshHomeItems(); }
                    })
                [SNew(STextBlock).Text(Label).Font(BreziUI::Font("Medium", 11)).ColorAndOpacity(Ink)]];
        GroupControls.Add(Choice);
    }
    SAssignNew(HomeItems, SVerticalBox);
    RefreshHomeItems();
    return SNew(SVerticalBox)
        + SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 10)[Heading(LOCTEXT("Scenes", "MOJE SCÉNY"))]
        + SVerticalBox::Slot().AutoHeight()[Bar]
        + SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 6)
        [SNew(STextBlock).Text_Lambda([this] { return !SceneNotice.IsEmpty() ? SceneNotice
            : LOCTEXT("SceneHelp", "Kliknutím na uloženú scénu ju načítate. Dom pri spustení vždy začína v pôvodnom stave."); })
            .AutoWrapText(true).Font(BreziUI::Font("Regular", 10))
            .ColorAndOpacity_Lambda([this] { return FSlateColor(!SceneNotice.IsEmpty() ? Accent : bIncreaseContrast ? Ink : Quiet); })]
        + SVerticalBox::Slot().AutoHeight()[SavedScenes.ToSharedRef()]
        + SVerticalBox::Slot().AutoHeight().Padding(0, 20, 0, 10)[Heading(LOCTEXT("Remote", "OVLÁDANIE MIESTNOSTÍ"))]
        + SVerticalBox::Slot().AutoHeight()[Groups]
        + SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 0)[HomeItems.ToSharedRef()];
}

void ABreziPlayerController::RefreshHomeItems()
{
    using namespace BreziDashboard;
    using namespace BreziUI;
    ItemControls.Reset();
    if (!HomeItems || !bHomeReady) return;
    HomeItems->ClearChildren();
    TArray<FBreziHomeItem> Remote;
    for (const auto& Item : Home->GetItems())
        if (Item.bRemote && (SelectedRoom.IsEmpty() || SelectedRoom == Item.Group)) Remote.Add(Item);
    Remote.Sort([](const FBreziHomeItem& A, const FBreziHomeItem& B)
        { return A.Group == B.Group ? A.Label < B.Label : A.Group < B.Group; });
    const auto Bulk = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(6, 6));
    const auto AddBulk = [this, Bulk](FText Title, FString Kind, float Value)
    {
        const FText Group = SelectedRoom.IsEmpty() ? LOCTEXT("All", "Celý dom") : FText::FromString(SelectedRoom);
        Bulk->AddSlot()[Action(Title, FText::Format(LOCTEXT("GroupAction", "{0} · {1}"), Group, Title),
            ItemControls, [this, Kind, Value] { Home->SetGroupState(SelectedRoom, Kind, Value); })];
    };
    if (Remote.ContainsByPredicate([](const auto& Item) { return Item.Kind == TEXT("light"); }))
    {
        AddBulk(LOCTEXT("AllOn", "Rozsvietiť"), TEXT("light"), 1.f);
        AddBulk(LOCTEXT("AllOff", "Zhasnúť"), TEXT("light"), 0.f);
        AddBulk(LOCTEXT("Auto", "Svetlá automaticky"), TEXT("light"), -1.f);
    }
    if (Remote.ContainsByPredicate([](const auto& Item) { return Item.Kind == TEXT("blind") || Item.Kind == TEXT("curtain"); }))
    {
        AddBulk(LOCTEXT("Shade", "Zatieniť"), TEXT("shade"), 1.f);
        AddBulk(LOCTEXT("Open", "Odtieniť"), TEXT("shade"), 0.f);
    }
    HomeItems->AddSlot().AutoHeight().Padding(0, 0, 0, 6)[Bulk];
    FString LastRoom;
    for (const auto& Item : Remote)
    {
        if (LastRoom != Item.Group)
        {
            LastRoom = Item.Group;
            HomeItems->AddSlot().AutoHeight().Padding(0, 10, 0, 7)
                [SNew(STextBlock).Text(FText::FromString(LastRoom)).Font(BreziUI::Font("Medium", 12)).ColorAndOpacity(Accent)];
        }
        const bool bLight = Item.Kind == TEXT("light");
        const bool bShade = Item.Kind == TEXT("blind") || Item.Kind == TEXT("curtain") || Item.Kind == TEXT("tilt");
        const FString Id = Item.Id;
        const FText Label = FText::FromString(Item.Label);
        const FText Group = FText::FromString(Item.Group);
        const auto Status = [this, Id] { return bHomeReady ? Home->GetStatus(Id) : FText::GetEmpty(); };
        const auto Button = SNew(SGameButton).ButtonStyle(&ButtonStyle()).ContentPadding(FMargin(12, 8))
            .AccessibleParams(Control(TAttribute<FText>::CreateLambda([Group, Label, Status]
                { return FText::Format(LOCTEXT("DeviceAX", "{0} · {1} · {2}"), Group, Label, Status()); })))
            .OnClicked_Lambda([this, Id] { Home->Activate(Id); return FReply::Handled(); })
            [SNew(SHorizontalBox)
                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 9, 0)
                [Glyph(bLight ? Icon::Lamp : bShade ? Icon::Shades : Icon::Door, 19, Quiet)]
                + SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)
                [SNew(STextBlock).Text(Label).AutoWrapText(true).Font(BreziUI::Font("Medium", 11)).ColorAndOpacity(Ink)]
                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(8, 0, 0, 0)
                [SNew(STextBlock).Text_Lambda(Status).Font(BreziUI::Font("Regular", 11)).ColorAndOpacity(Accent)]];
        ItemControls.Add(Button);
        const auto Row = SNew(SHorizontalBox);
        Row->AddSlot().FillWidth(1).VAlign(VAlign_Center)[Button];
        if (bLight || bShade)
        {
            const FText Predicate = bLight ? LOCTEXT("Brightness", "Jas")
                : Item.Kind == TEXT("tilt") ? LOCTEXT("Tilt", "Náklon lamiel") : LOCTEXT("Coverage", "Miera zatienenia");
            const FText Detail = FText::Format(LOCTEXT("LevelAX", "{0} · {1} · {2}"), Group, Label, Predicate);
            TSharedPtr<SGameSlider> Level;
            Row->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(10, 0, 8, 0)
                [SNew(SBox).HeightOverride(44).WidthOverride_Lambda([this] { return FMath::Clamp(GetViewDockWidth() * .24f, 62.f, 180.f); })
                    [SAssignNew(Level, SGameSlider).Style(&SliderStyle()).RequiresControllerLock(false)
                        .MinValue(0.f).MaxValue(1.f).StepSize(.05f)
                        .SliderBarColor_Lambda([this] { return SliderRailColor(bIncreaseContrast); }).SliderHandleColor(Accent)
                        .ToolTipText(Detail).AccessibleParams(Control(Detail))
                        .Value_Lambda([this, Id, bLight]
                            {
                                const float Manual = bHomeReady ? Home->GetLevel(Id) : 0.f;
                                return Manual < 0.f && bLight && Atmosphere ? Atmosphere->GetEffectiveLight(Id) : FMath::Clamp(Manual, 0.f, 1.f);
                            })
                        .OnValueChanged_Lambda([this, Id](float Value) { Home->SetLevel(Id, Value); })]];
            ItemControls.Add(Level);
            if (bLight)
                Row->AddSlot().AutoWidth().VAlign(VAlign_Center)
                    [Action(LOCTEXT("AutoShort", "Auto"), FText::Format(LOCTEXT("AutoAX", "{0} · {1} · automatické svetlo"), Group, Label),
                        ItemControls, [this, Id] { Home->SetLevel(Id, -1.f); })];
        }
        HomeItems->AddSlot().AutoHeight().Padding(0, 0, 0, 4)[Row];
    }
}

#undef LOCTEXT_NAMESPACE
