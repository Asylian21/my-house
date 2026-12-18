#pragma once

#include <algorithm>
#include <cmath>

namespace BreziAtmospherePolicy
{
// C/B/B, 4 September, CEST. Coefficients from scripts/archviz/solar.py.
// Within the authored day, the solar declination and equation of time are
// nearly linear. The survey projection's north angle already includes Y-up.
// Inputs are the geographic lighting reference, not a site survey.
constexpr double Latitude = 48.817586536136474;
constexpr double Longitude = 16.55278484849011;
constexpr double NorthAngle = .9540149367281967;
constexpr double Radians = .017453292519943295;
constexpr double DefaultHour = 16.5;
constexpr double NightHour = 23.0;
constexpr double TransitionSeconds = 3.0;
constexpr double MoonYaw = 180.870904918;
constexpr double MoonElevation = 25.;

inline double Smooth(double A, double B, double X)
{
    const double T = std::clamp((X - A) / (B - A), 0., 1.);
    return T * T * (3. - 2. * T);
}

struct Solar
{
    double Elevation, Yaw, Pitch, Lux, SkyScale, Kelvin, Night;
};

inline Solar Evaluate(double Hour)
{
    Hour = std::isfinite(Hour) ? std::clamp(Hour, 0., 24.) : DefaultHour;
    const double Lat = Latitude * Radians;
    const double Dec = .12388309 - .0002683 * (Hour - 12.);
    const double EquationMinutes = .92554 + .01376 * (Hour - 12.);
    const double H = ((Hour - 14.) * 15. + EquationMinutes * .25 + Longitude) * Radians;
    const double Alt = std::asin(std::sin(Lat)*std::sin(Dec) + std::cos(Lat)*std::cos(Dec)*std::cos(H)) / Radians;
    const double A = std::atan2(std::sin(H), std::cos(H)*std::sin(Lat) - std::tan(Dec)*std::cos(Lat))
        + 180. * Radians + NorthAngle;
    // Plan (+X east of the local frame, +Y garden) maps to Unreal (+X,-Y).
    const double SunYaw = std::atan2(std::cos(A), -std::sin(A)) / Radians;
    const double Moon = 1. - Smooth(-10., -4., Alt);
    // Keep a single atmospheric light. Below civil twilight use the authored
    // moon direction, never cast a directional light up through the floor.
    const double Yaw = SunYaw + std::remainder(MoonYaw - SunYaw, 360.) * Moon;
    const double Pitch = -(std::max(Alt, .1) * (1.-Moon) + MoonElevation * Moon);
    const double Night = 1. - Smooth(-3.5, 6., Alt);
    const double SkyScale = .013 + .987 * Smooth(-9., 7., Alt);
    const double Kelvin = 2750. + 3750. * Smooth(-1., 28., Alt) + 5150. * Moon;
    // Log interpolation provides a continuous twilight ramp across the
    // photographed hemisphere shader's 128–8192 lux crossover.
    const double DuskLux = .15 * std::pow(2200. / .15, Smooth(-8., .5, Alt));
    const double Lux = DuskLux + 77800. * Smooth(.5, 28.25, Alt) + 16000. * Smooth(28.25, 48., Alt);
    return {Alt, Yaw, Pitch, Lux, SkyScale, Kelvin, Night};
}

// Physical sky capture is lit by the directional source. Under cloud, dim
// the beam and recover some of its energy as softer indirect illumination.
// The haze values at zero intensity match realism-environment.py.
struct Weather
{
    double Clouds = 0., Mist = 0., Snow = 0.;
    double Direct = 1., Diffuse = 1., KelvinOffset = 0.;
    double Density = .0015, StartCm = 6000., Opacity = .7;
};

inline Weather Conditions(int Mode, double Strength)
{
    if (Mode < 1 || Mode > 5 || !std::isfinite(Strength) || Strength <= 0.) return {};
    const double S = std::min(Strength, 1.);
    const double Cover = 1. - (1.-S)*(1.-S);
    // At full intensity: cloud cover, mist, beam transmission, indirect gain,
    // colour temperature shift, fog density, clear foreground (cm), opacity.
    struct Preset { double Cloud, Mist, Beam, Gain, Kelvin, Density, Start, Opacity; };
    constexpr Preset Presets[] = {
        {.80, .04, .180, 2.4,  650., .008, 3200., .74}, // overcast
        {.93, .26, .080, 2.6, 1000., .057,  850., .83}, // rain
        {1.0, .39, .035, 2.2, 1250., .102,  600., .91}, // storm
        {.91, 1.0, .055, 3.1,  470., 2.85,  475., .985}, // fog
        {.91, .46, .135, 2.8,  750., .141,  710., .93}  // snow
    };
    const auto& P = Presets[Mode-1];
    Weather W;
    W.Clouds = Cover * P.Cloud;
    W.Mist = P.Mist * S;
    W.Snow = Mode == 5 ? S : 0.;
    W.Direct = std::pow(P.Beam, S);
    W.Diffuse = std::pow(P.Gain, S);
    W.KelvinOffset = P.Kelvin * S;
    // At 80% fog the optical depth over the last 5 m to the facade
    // should remove roughly half the contrast. Keep low values delicate.
    W.Density += (P.Density - W.Density)*(Mode == 4 ? S*S : S);
    W.StartCm += (P.Start - W.StartCm)*(1.-std::pow(1.-S, 4.));
    W.Opacity += (P.Opacity - W.Opacity)*S;
    return W;
}

inline double CloudSoftness(double Cover)
{
    return Smooth(.28, .95, Cover);
}

inline double Starlight(double Elevation) { return 1. - Smooth(-11., -4., Elevation); }

// A single broad glow behind the cloud deck, without rapid secondary pulses.
constexpr double StormPulseSeconds = 1.15;
inline double StormPulse(double Age, double Strength, bool ReducedMotion)
{
    if (ReducedMotion || Age <= 0. || Age >= StormPulseSeconds) return 0.;
    return .55 * std::clamp(Strength, 0., 1.) * Smooth(0., .18, Age)
        * (1. - Smooth(.18, StormPulseSeconds, Age));
}

inline double Circuit(double Manual, double Night, bool Exterior, bool NeedsFill)
{
    if (Manual >= 0.) return std::clamp(Manual, 0., 1.);
    if (Exterior) return .55 * Night;
    // Interior halls, dressing, service rooms and baths have limited daylight.
    const double Day = NeedsFill ? .72 : .17;
    return Day + (1.-Day)*Night;
}

inline double ShortestArc(double Start, double End)
{
    return std::remainder(End - Start, 24.);
}
inline double BlendHour(double Start, double End, double Seconds)
{
    if (Seconds >= TransitionSeconds) return End;
    const double Raw = Start + ShortestArc(Start, End) * Smooth(0., TransitionSeconds, Seconds);
    return std::fmod(Raw + 24., 24.);
}
}
