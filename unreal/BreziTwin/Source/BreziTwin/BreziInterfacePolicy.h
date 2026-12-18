#pragma once

#include <algorithm>
#include <cmath>

namespace BreziInterface
{
// A press with a secondary action is resolved exactly once. Losing focus or
// looking away before release must never commit a different object's action.
enum class Gesture { None, Primary, Alternate };

class Hold
{
public:
    static constexpr double Threshold = 0.45;

    Gesture Begin(bool HasAlternate, double Now)
    {
        if (Armed || !std::isfinite(Now)) return Gesture::None;
        if (!HasAlternate) return Gesture::Primary;
        Armed = true;
        Start = Now;
        return Gesture::None;
    }
    Gesture Observe(double Now, bool SameTarget, bool Released)
    {
        if (!Armed) return Gesture::None;
        if (!SameTarget || !std::isfinite(Now) || Now < Start)
        {
            Cancel();
            return Gesture::None;
        }
        const bool Long = Now >= Start + Threshold;
        if (!Released && !Long) return Gesture::None;
        Cancel();
        return Long ? Gesture::Alternate : Gesture::Primary;
    }
    void Cancel() { Armed = false; }
    bool IsArmed() const { return Armed; }
private:
    bool Armed = false;
    double Start = 0;
};

inline int Minutes(double Hour)
{
    return std::isfinite(Hour) ? int(std::lround(std::clamp(Hour, 0., 24.) * 60.)) % 1440 : 0;
}

inline float HintOpacity(double Elapsed, bool Cursor, bool ReducedMotion)
{
    if (Cursor) return 1;
    if (!std::isfinite(Elapsed) || Elapsed < 0.) return 0;
    if (Elapsed <= 5.) return 1;
    return ReducedMotion ? 0.f : float(std::clamp(1. - (Elapsed - 5.) / .45, 0., 1.));
}
}
