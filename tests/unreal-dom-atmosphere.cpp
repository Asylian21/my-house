#include "../unreal/BreziTwin/Source/BreziTwin/BreziAtmospherePolicy.h"
#include <cassert>
#include <iomanip>
#include <iostream>
#include <limits>

static void WeatherChecks()
{
    using namespace BreziAtmospherePolicy;
    const auto Clear = Conditions(0, .65);
    assert(Clear.Direct == 1. && Clear.Diffuse == 1. && Clear.Density == .0015);
    assert(Clear.Clouds == 0. && Clear.Mist == 0. && Clear.StartCm == 6000.);
    assert(Conditions(-1, .9).Direct == Clear.Direct);
    assert(Conditions(6, .9).Clouds == 0.);
    assert(Conditions(3, std::numeric_limits<double>::quiet_NaN()).Mist == 0.);
    assert(Conditions(5, 1.8).Snow == 1.);
    for (int Mode = 1; Mode <= 5; ++Mode)
    {
        auto Previous = Conditions(Mode, 0.);
        assert(Previous.Direct == Clear.Direct && Previous.Clouds == Clear.Clouds);
        assert(Previous.StartCm == Clear.StartCm && Previous.Density == Clear.Density);
        for (int Percent = 1; Percent <= 100; ++Percent)
        {
            const double Power = Percent/100.;
            auto State = Conditions(Mode, Power);
            assert(State.Direct > 0. && State.Direct < Previous.Direct);
            assert(State.Diffuse >= 1. && State.Direct*State.Diffuse < 1.);
            assert(State.Clouds > Previous.Clouds && State.Clouds <= 1.);
            assert(State.Density > Previous.Density && State.Opacity < 1.);
            assert(State.StartCm < Previous.StartCm && State.StartCm >= 475.);
            assert(State.Snow == (Mode == 5 ? Power : 0.));
            Previous = State;
        }
    }
    assert(Conditions(4, 1.).Density > Conditions(5, 1.).Density);
    assert(Conditions(4, .8).Density > 1.7 && Conditions(4, .2).Density < .12);
    assert(CloudSoftness(Clear.Clouds) == 0.);
    assert(CloudSoftness(Conditions(1, .9).Clouds) > .7);
    assert(CloudSoftness(1.) == 1.);
    assert(Conditions(3, .65).Clouds > Conditions(1, .65).Clouds);
    assert(Conditions(3, .8).Direct < Conditions(2, .8).Direct);

    // At most one broad, continuous peak. Reduced motion suppresses the
    // entire pulse, even if it is enabled in the middle of a flash.
    double Last = 0.;
    for (int Ms = -100; Ms < 1300; ++Ms)
    {
        const double Age = Ms / 1000.;
        const double Pulse = StormPulse(Age, 1., false);
        assert(StormPulse(Age, 1., true) == 0.);
        assert(StormPulse(Age, 0., false) == 0.);
        assert(Pulse >= 0. && Pulse <= .55);
        assert(Ms <= 180 ? Pulse >= Last : Pulse <= Last);
        assert(std::abs(Pulse - Last) < .005);
        Last = Pulse;
    }
    assert(Last == 0. && StormPulse(.18, 1., false) == .55);
    assert(Starlight(Evaluate(23.).Elevation) == 1.);
    assert(Starlight(Evaluate(16.5).Elevation) == 0.);
    assert(Starlight(-7.) > 0. && Starlight(-7.) < 1.);
    assert(Evaluate(23.).Pitch == -MoonElevation);
}

int main()
{
    using namespace BreziAtmospherePolicy;
    WeatherChecks();
    std::cout << std::setprecision(14);
    for (int Minute = 0; Minute < 1440; ++Minute)
    {
        const auto Sample = Evaluate(Minute/60.);
        assert(std::isfinite(Sample.Yaw) && std::isfinite(Sample.Elevation));
        assert(Sample.Pitch <= 0. && Sample.Pitch > -90.);
        assert(Sample.Lux >= .149 && Sample.Lux <= 96000.);
        assert(Sample.Night >= 0. && Sample.Night <= 1.);
        assert(Sample.Kelvin >= 2700. && Sample.Kelvin <= 8000.);
        assert(Sample.SkyScale >= .013 && Sample.SkyScale <= 1.);
        assert(Circuit(.4,Sample.Night,false,true) == .4);
        assert(Circuit(0.,Sample.Night,true,true) == 0.);
        assert(Circuit(1.,Sample.Night,true,false) == 1.);
        assert(Circuit(-1.,Sample.Night,true,false) == .55 * Sample.Night);
        assert(Circuit(-1.,Sample.Night,false,true) >= Circuit(-1.,Sample.Night,false,false));
        std::cout << Sample.Elevation << ' ' << Sample.Yaw << '\n';
    }
    assert(Evaluate(23.).Night == 1.);
    assert(Evaluate(0.).Night == Evaluate(24.).Night);
    assert(Evaluate(16.5).Night == 0.);
    assert(Evaluate(12.).Lux > Evaluate(16.5).Lux);
    assert(Evaluate(18.5).Kelvin < Evaluate(16.5).Kelvin);
    assert(Evaluate(std::numeric_limits<double>::quiet_NaN()).Lux == Evaluate(DefaultHour).Lux);
    assert(BlendHour(23.,1.,1.5) == 0.);
    assert(BlendHour(1.,23.,1.5) == 0.);
    assert(BlendHour(23.,1.,TransitionSeconds) == 1.);
    assert(BlendHour(0.,24.,TransitionSeconds) == 24.);
}
