#pragma once

#include <cmath>

namespace BreziAvatarHeight
{
enum class Mode { Tall198, Short161, Custom };

constexpr double MinimumHeightCm = 100.0;
constexpr double MaximumHeightCm = 230.0;
constexpr double DefaultCustomHeightCm = 170.0;
// Architectural viewing estimate: the eye is 11 cm below the crown.
constexpr double EyeBelowCrownCm = 11.0;

inline Mode NormalizeMode(Mode Value)
{
    switch (Value)
    {
        case Mode::Tall198:
        case Mode::Short161:
        case Mode::Custom: return Value;
        default: return Mode::Tall198;
    }
}

inline bool IsValidHeight(double HeightCm)
{
    return std::isfinite(HeightCm) && HeightCm >= MinimumHeightCm && HeightCm <= MaximumHeightCm;
}

struct Dimensions
{
    double BodyHeightCm;
    double EyeHeightCm;
    double CapsuleHalfHeightCm;
};

inline Dimensions Resolve(Mode Value, double CustomHeightCm = DefaultCustomHeightCm)
{
    const Mode SafeMode = NormalizeMode(Value);
    const double Body = SafeMode == Mode::Short161 ? 161.0
        : SafeMode == Mode::Custom ? (IsValidHeight(CustomHeightCm) ? CustomHeightCm : DefaultCustomHeightCm)
        : 198.0;
    return {Body, Body - EyeBelowCrownCm, Body * 0.5};
}
}
