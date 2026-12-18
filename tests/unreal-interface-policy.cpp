#include "BreziInterfacePolicy.h"
#include <cstdio>
#include <limits>

#define CHECK(expr) do { if (!(expr)) { std::fprintf(stderr, "%s:%d %s\n", __FILE__, __LINE__, #expr); return 1; } } while (false)

int main()
{
    using namespace BreziInterface;
    const auto Invalid = std::numeric_limits<double>::quiet_NaN();
    Hold Button;
    CHECK(Button.Begin(false, 0.) == Gesture::Primary);
    CHECK(Button.Observe(1., true, true) == Gesture::None);
    CHECK(Button.Begin(true, 1.) == Gesture::None);
    CHECK(Button.Begin(true, 1.1) == Gesture::None);
    CHECK(Button.Observe(1.44, true, true) == Gesture::Primary);
    CHECK(Button.Observe(1.5, true, true) == Gesture::None);
    for (const int Fps : {15, 30, 40, 60, 120})
    {
        Button.Begin(true, 0.);
        int Actions = 0;
        for (int Frame = 0; Frame <= Fps; ++Frame)
        {
            const auto Action = Button.Observe(double(Frame) / Fps, true, Frame == Fps);
            CHECK(Action != Gesture::Primary);
            if (Action == Gesture::Alternate) ++Actions;
        }
        CHECK(Actions == 1 && !Button.IsArmed());
    }
    Button.Begin(true, 0.);
    CHECK(Button.Observe(Hold::Threshold, true, true) == Gesture::Alternate);
    Button.Begin(true, 0.);
    CHECK(Button.Observe(.1, false, false) == Gesture::None);
    CHECK(Button.Observe(.2, true, true) == Gesture::None);
    Button.Begin(true, 1.);
    Button.Cancel();
    CHECK(Button.Observe(2., true, true) == Gesture::None);
    CHECK(Button.Begin(true, Invalid) == Gesture::None && !Button.IsArmed());
    Button.Begin(true, 1.);
    CHECK(Button.Observe(0., true, true) == Gesture::None && !Button.IsArmed());

    CHECK(Minutes(0.) == 0 && Minutes(24.) == 0 && Minutes(Invalid) == 0);
    CHECK(Minutes(16.5) == 990 && Minutes(19.75) == 1185 && Minutes(23.999) == 0);
    for (int Minute = 0; Minute < 1440; ++Minute) CHECK(Minutes(double(Minute) / 60.) == Minute);

    CHECK(HintOpacity(0., false, false) == 1 && HintOpacity(5., false, true) == 1);
    CHECK(HintOpacity(5.2, false, false) > .5f && HintOpacity(5.2, false, false) < .6f);
    CHECK(HintOpacity(5.2, false, true) == 0 && HintOpacity(6., false, false) == 0);
    CHECK(HintOpacity(Invalid, false, false) == 0 && HintOpacity(600., true, true) == 1);
    std::puts("Context press/hold, cancellations, clock and HUD checks passed.");
}
