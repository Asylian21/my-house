#pragma once

// Units are world centimetres and seconds. Use floor distance for low controls
// such as the shaft ladder, with a separate height and visibility test.
namespace BreziHomePolicy
{
    constexpr double ReachCm = 190.0;
    constexpr double Rejected = 1.e12;
    inline double Score(double HorizontalSq, double Height, double Along, double LateralSq, double Radius)
    {
        if (HorizontalSq > ReachCm * ReachCm || Height < -215 || Height > 215 || Along <= 0.) return Rejected;
        const double Cone = Radius + Along * .045;
        if (LateralSq > Cone * Cone) return Rejected;
        return LateralSq / (Cone * Cone) + HorizontalSq / (ReachCm * ReachCm) * .17;
    }

    inline float Approach(float Current, float Goal, float Step)
    {
        if (Goal > Current + Step) return Current + Step;
        if (Goal < Current - Step) return Current - Step;
        return Goal;
    }

    inline float Cubic(float X) { return X * X * (3.f - 2.f * X); }

    inline bool ValidLevel(double Value, bool IsLight)
    {
        return (IsLight && Value == -1.) || (Value >= 0. && Value <= 1.);
    }

    inline float NextBrightness(float Level)
    {
        return Level < 0.f ? 1.f : Level > .75f ? .5f : Level > 0.f ? 0.f : -1.f;
    }

    // Keep saved states compatible with other dual-mode equipment. Full
    // power shows the mountain lake, the alternate action shows the artwork.
    constexpr int TVChannel(float Level)
    {
        return Level <= 0.f ? 0 : Level > .75f ? 1 : 2;
    }
}
