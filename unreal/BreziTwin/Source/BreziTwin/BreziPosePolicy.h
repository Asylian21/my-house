#pragma once

#include <algorithm>
#include <cmath>

namespace BreziPose
{
    // Native C/B/B map space (cm). Each stage is bound to the four actual
    // submerged treads, not the nearby machinery hatch and its dry ladder.
    constexpr double WaterZ = -1.2;
    constexpr double StairsY = -395;
    constexpr double SwimStartX = -134;
    constexpr double DeckZ = 2;
    constexpr double HatchFloorZ = -220;
    constexpr double HatchX = -321;
    constexpr double HatchY = -665;
    constexpr double LadderY = -596.2;
    constexpr double BodyRadius = 21;
    constexpr double MaxUseDistance = 190;

    // R25 moves the table, both rows of seats and both pendant shades as one.
    constexpr double DiningCenterY = -556.3;
    constexpr double DiningSeatY(int Index) { return DiningCenterY + (1 - Index % 3) * 65.; }

    inline double ChairTravel(double Height)
    {
        // Dining chair pivots are stored inside the table perimeter. Account
        // for its 46 mm apron and clearance for the knees in the seated pose.
        return std::clamp(Height * .215 + 15., 48., 65.);
    }

    inline double StudyChairTravel(double Height)
    {
        // Desk edges are 34.6 and 34.9 cm from the resting chair centres.
        // Leave clearance for bent knees, clothing and the low drawer.
        return std::clamp(Height * .275 - 21., 10., 44.);
    }

    inline double Ease(double T)
    {
        const double X = std::clamp(T, 0., 1.);
        return X * X * (3 - 2 * X);
    }

    inline double Window(double T, double Start, double End)
    {
        return Ease((T - Start) / (End - Start));
    }

    inline double HandWeight(double Seconds)
    {
        return Window(Seconds, 0., .26) * (1. - Window(Seconds, .34, .68));
    }

    struct Step
    {
        double X, Z;
    };

    inline Step Entry(double Fraction)
    {
        constexpr Step Points[] = {{-370, DeckZ}, {-332.25, -25.2}, {-304.75, -52.2},
                                   {-277.25, -79.2}, {-249.75, -106.2}, {-218, -141.2}};
        const double Elapsed = std::clamp(Fraction, 0., 1.) * 5;
        const int Lower = std::min(int(Elapsed), 4);
        const double Alpha = Elapsed - Lower;
        const Step A = Points[Lower], B = Points[Lower + 1];
        return {A.X + (B.X - A.X) * Alpha, A.Z + (B.Z - A.Z) * Ease(Alpha)};
    }

    // Keep feet, head and outstretched hands within the coping even during
    // 180-degree turns. Avoid the shallow treads with the swimmer's feet.
    struct SwimLimits
    {
        double MinX, MaxX, MinY, MaxY;
    };
    inline SwimLimits Limits(double Height)
    {
        const double Front = std::clamp(Height * .55, 62., 128.);
        const double Lateral = std::clamp(Height * .47, 52., 112.);
        return {-346 + Front, 254 - Front, -530 + Lateral, -260 - Lateral};
    }

    // Project the bending joint onto the intersection circle of two spheres.
    // Clamp requested hand/ankle distance to avoid stretching the rig.
    struct Bend
    {
        double Distance, Along, Out;
    };
    inline Bend Joint(double Upper, double Lower, double Target)
    {
        const double D = std::clamp(Target, std::abs(Upper - Lower) + .01, Upper + Lower - .01);
        const double Along = (Upper * Upper - Lower * Lower + D * D) / (2 * D);
        return {D, Along, std::sqrt(std::max(0., Upper * Upper - Along * Along))};
    }
}
