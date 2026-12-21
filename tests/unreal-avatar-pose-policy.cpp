#include "BreziPosePolicy.h"
#include <iostream>
#include <stdexcept>
#include <array>

int main()
{
    using namespace BreziPose;
    int Checks = 0;
    auto Check = [&](bool Pass, const char* What)
    {
        if (!Pass) throw std::runtime_error(What);
        ++Checks;
    };

    // Both rows of three seats move with the R25 table, 37 mm south.
    constexpr double DiningRows[] = {-491.3, -556.3, -621.3};
    for (int I=0; I<6; ++I)
        Check(std::abs(DiningSeatY(I)-DiningRows[I%3]) < 1e-8, "chair missed its seat centre");

    // C/B/B. The four risers match the actual DOM_01899 through DOM_01902
    // top surfaces. Returning retraces the same path including both endpoints.
    constexpr double Levels[] = {2, -25.2, -52.2, -79.2, -106.2, -141.2};
    for (int I=0; I<6; ++I)
    {
        const auto Point = Entry(I*.2);
        Check(std::abs(Point.Z-Levels[I]) < 1e-8, "wrong submerged riser height");
        if (I && I<5) Check(std::abs(Point.X - (-346 + (I-.5)*27.5)) < 1e-8, "missed physical tread");
    }
    for (int I=0; I<1000; ++I)
    {
        auto A = Entry(I*.001), B = Entry((I+1)*.001);
        Check(B.X>=A.X && B.Z<=A.Z && B.X-A.X<.25 && A.Z-B.Z < .28, "stair discontinuity");
    }
    Check(Entry(-10.).Z==DeckZ && Entry(2).Z==Levels[5], "transition must clamp outside time range");
    Check(HatchY >= -720+BodyRadius && HatchY <= -610-BodyRadius && HatchX > -366+BodyRadius && HatchX < -276-BodyRadius,
        "ladder and pool are separate entrances");
    Check(HandWeight(-1)==0 && HandWeight(.29)==1 && HandWeight(.68)==0 && HandWeight(1)==0,
        "hand must reach and subsequently release the handle");
    for (int Height = 100; Height<=230; ++Height)
    {
        const auto Bounds = Limits(Height);
        Check(Bounds.MinX < SwimStartX && SwimStartX < Bounds.MaxX &&
              Bounds.MinY < StairsY && StairsY < Bounds.MaxY, "unreachable pool entry");
        Check(Bounds.MinX > -346+BodyRadius && Bounds.MaxX < 254-BodyRadius &&
              Bounds.MinY > -530+BodyRadius && Bounds.MaxY < -260-BodyRadius, "swimmer crossed coping");
        const double Travel = ChairTravel(Height);
        Check(740 - Travel - 23 > 634 && 810 + Travel + 23 < 924, "chair crossed dining aisle");
        Check(740 - Travel + .215 * Height < 730 && 810 + Travel - .215 * Height > 820,
            "knee crossed the apron of the table");
        const double Study = StudyChairTravel(Height);
        const double KneeEnvelope = Height * (.215 + .061);
        Check(640 - Study + KneeEnvelope < 674.6 && 100 + Study - KneeEnvelope > 65.1,
            "knee crossed the edge of a low study desk");
    }
    // Imported mixamorig upper/lower limb lengths. Include a folded arm,
    // a far faucet, nearly straight legs, and unreachable end-effector targets.
    for (const auto& Pair : {std::array<double,2>{36.185,46.263}, std::array<double,2>{24.204,22.},
                        std::array<double,2>{37.,37.}})
    {
        for (double Target=0.; Target<220.; Target+=.25)
        {
            const auto Bend = Joint(Pair[0],Pair[1],Target);
            Check(std::isfinite(Bend.Along) && Bend.Out>=0 && Bend.Distance>0 &&
                Bend.Distance < Pair[0]+Pair[1], "singular chain");
            Check(std::abs(std::hypot(Bend.Along,Bend.Out)-Pair[0])<1e-7 &&
                std::abs(std::hypot(Bend.Distance-Bend.Along,Bend.Out)-Pair[1])<1e-7, "IK changed rig length");
        }
    }
    std::cout << Checks << " pose policy checks passed. Native bone validation runs in -BreziHomeQA.\n";
}
