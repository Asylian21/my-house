#include "BreziLoadingScreen.h"
#include "BreziGameUI.h"
#include "BreziNativeAccessibility.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "MoviePlayer.h"
#include "Widgets/SBoxPanel.h"

namespace BreziLoading
{
    // One screen during map streaming, one while the Mac swaps the content
    // of its native window to the inner scene viewport. No world dependency.
    static TAtomic<bool> MapPainted{false}, EntryPainted{false};

    bool Painted(bool bEntering)
    {
        return bEntering ? EntryPainted.Load() : MapPainted.Load();
    }

    class SLoadingLine final : public SLeafWidget
    {
    public:
        SLATE_BEGIN_ARGS(SLoadingLine) {}
            SLATE_ARGUMENT(bool, Entering)
            SLATE_ARGUMENT(bool, ReduceMotion)
        SLATE_END_ARGS()

        void Construct(const FArguments& Args)
        {
            bEntering = Args._Entering;
            bReduceMotion = Args._ReduceMotion;
        }

        virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(210, 4); }
        virtual bool ComputeVolatility() const override { return !bReduceMotion; }

        virtual int32 OnPaint(const FPaintArgs&, const FGeometry& Geometry, const FSlateRect&,
            FSlateWindowElementList& Elements, int32 Layer, const FWidgetStyle&, bool) const override
        {
            const double Width = Geometry.GetLocalSize().X;
            if (Width < 1.) return Layer;
            if (bEntering) EntryPainted.Store(true);
            else MapPainted.Store(true);
            const auto Segment = [&](int32 Z, double Start, double End, FLinearColor Color)
            {
                const TArray<FVector2D> Points{{Start,2.}, {End,2.}};
                FSlateDrawElement::MakeLines(Elements, Z, Geometry.ToPaintGeometry(), Points,
                    ESlateDrawEffect::None, Color, true, 1.65f);
            };
            // Indeterminate activity, never a fictitious loading percentage.
            const double Offset = bReduceMotion ? .5 : .5 - .5 * FMath::Cos(3.1 * FPlatformTime::Seconds());
            Segment(Layer, 0., Width, BreziUI::Line);
            Segment(Layer+1, Width*.72*Offset, Width*(.28+.72*Offset), BreziUI::Accent);
            return Layer+1;
        }

    private:
        bool bEntering = false;
        bool bReduceMotion = false;
    };

    TSharedRef<SWidget> Screen(bool bEntering)
    {
        using namespace BreziUI;
        const bool bReducedMotion = BreziNativeAccessibility::Read().bReduceMotion;
        return SNew(SBorder)
            .BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush"))
            .BorderBackgroundColor(Surface)
            .HAlign(HAlign_Center).VAlign(VAlign_Center)
            .OnMouseButtonDown_Lambda([](const FGeometry&, const FPointerEvent&) { return FReply::Handled(); })
            [SNew(SVerticalBox)
                + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
                [SNew(SGameGlyph).Symbol(Icon::Home).Size(32.f).Tint(Accent)]
                + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 15, 0, 0)
                [SNew(STextBlock).Text(FText::FromString(TEXT("BŘEZÍ")))
                    .Font(Font("Medium", 12, 340)).ColorAndOpacity(Accent)]
                + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 3, 0, 25)
                [SNew(STextBlock).Text(FText::FromString(TEXT("Dom")))
                    .Font(Font("Light", 44)).ColorAndOpacity(Ink)]
                + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
                [SNew(SLoadingLine).Entering(bEntering).ReduceMotion(bReducedMotion)]
                + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 14, 0, 0)
                [SNew(STextBlock).Text(bEntering
                    ? NSLOCTEXT("Brezi", "Entering", "Pripravujem prechádzku…")
                    : NSLOCTEXT("Brezi", "Loading", "Načítavam dom…"))
                    .Font(Font("Regular", 12)).ColorAndOpacity(Quiet)]
            ];
    }

    void Prepare()
    {
        if (GIsEditor || IsRunningCommandlet() || FApp::IsUnattended() ||
            !FParse::Param(FCommandLine::Get(), TEXT("BreziGameplay")) || !IsMoviePlayerEnabled()) return;
        FLoadingScreenAttributes Loading;
        Loading.bAutoCompleteWhenLoadingCompletes = true;
        Loading.bMoviesAreSkippable = false;
        Loading.WidgetLoadingScreen = Screen(false);
        GetMoviePlayer()->SetupLoadingScreen(Loading);
    }
}
