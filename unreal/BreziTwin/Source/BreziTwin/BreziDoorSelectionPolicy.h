#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>

namespace BreziDoorSelection
{
    // The contract is sorted and has at least two samples. Keep the original
    // interpolation interval at exact sample boundaries, including both ends.
    inline std::size_t PoseUpperIndex(const double* Samples, std::size_t Count, double Progress)
    {
        if (Count < 2) return 0;
        return std::lower_bound(Samples + 1, Samples + Count - 1, Progress) - Samples;
    }

    // Visibility is the expensive part of selection (complex scene traces).
    // A candidate that cannot improve the visible best never needs those rays.
    template <typename Visibility>
    inline bool ImproveVisibleBest(double Score, double& Best, Visibility&& IsVisible)
    {
        if (!(Score < Best) || !IsVisible()) return false;
        Best = Score;
        return true;
    }

    // Architectural doors keep their web planar selection. Closures stacked
    // at the same XY must respond to where the eye is pointing vertically.
    inline double Score(double DistanceCm, double HorizontalDot, bool bSpatialAim,
        const std::array<double, 3>& ViewDirection, const std::array<double, 3>& EyeToTarget)
    {
        double Alignment = HorizontalDot;
        if (bSpatialAim)
        {
            double Dot = 0, ViewSquared = 0, TargetSquared = 0;
            for (int I = 0; I < 3; ++I)
            {
                Dot += ViewDirection[I] * EyeToTarget[I];
                ViewSquared += ViewDirection[I] * ViewDirection[I];
                TargetSquared += EyeToTarget[I] * EyeToTarget[I];
            }
            const double LengthProduct = std::sqrt(ViewSquared * TargetSquared);
            Alignment = LengthProduct > 1.e-8 ? std::clamp(Dot / LengthProduct, -1., 1.) : 1.;
        }
        return DistanceCm + (1. - Alignment) * 48.;
    }
}
