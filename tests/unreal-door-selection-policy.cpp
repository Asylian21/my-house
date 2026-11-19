#include "BreziDoorSelectionPolicy.h"
#include <iostream>
#include <limits>
#include <random>
#include <stdexcept>
#include <vector>
using BreziDoorSelection::Score;
void Check(bool Value, const char* Message) { if (!Value) throw std::runtime_error(Message); }

void CheckVisibilitySelection()
{
    std::mt19937 Random(20261018);
    for (int Trial = 0; Trial < 10000; ++Trial)
    {
        double OriginalBest = std::numeric_limits<double>::max(), OptimizedBest = OriginalBest;
        int OriginalSelected = -1, OptimizedSelected = -1, TraceCalls = 0;
        for (int Candidate = 0; Candidate < 64; ++Candidate)
        {
            // Repeated scores cover ties; invisible lower scores cover walls
            // and the fixed HS pane. Visibility must not improve the best.
            const double Rank = Random() % 40;
            const bool Visible = Random() % 3 != 0;
            if (Visible && Rank < OriginalBest) { OriginalBest = Rank; OriginalSelected = Candidate; }
            if (BreziDoorSelection::ImproveVisibleBest(Rank, OptimizedBest, [&] { ++TraceCalls; return Visible; }))
                OptimizedSelected = Candidate;
        }
        Check(OriginalSelected == OptimizedSelected && OriginalBest == OptimizedBest,
            "Visibility pruning must preserve hidden candidates and first-wins ties");
        Check(TraceCalls <= 64, "Selection must not add visibility queries");
    }
    double Best = std::numeric_limits<double>::max();
    int Queries = 0;
    for (int Candidate = 0; Candidate < 64; ++Candidate)
        BreziDoorSelection::ImproveVisibleBest(double(Candidate), Best, [&] { ++Queries; return true; });
    Check(Queries == 1, "A visible best-first list must need one visibility query instead of 64");
    Best = std::numeric_limits<double>::max(); Queries = 0;
    for (int Candidate = 0; Candidate < 64; ++Candidate)
        BreziDoorSelection::ImproveVisibleBest(double(64 - Candidate), Best, [&] { ++Queries; return true; });
    Check(Queries == 64 && Best == 1, "Every improving candidate must still be checked immediately");
}

void CheckPoseIntervals()
{
    std::mt19937 Random(20261018);
    for (const std::size_t Count : {129, 1024})
    {
        std::vector<double> Samples(Count);
        for (std::size_t I = 0; I < Count; ++I)
            Samples[I] = std::pow(double(I) / double(Count - 1), 1.7);
        const auto CheckInterval = [&](double Progress)
        {
            std::size_t Original = 1;
            while (Original < Count - 1 && Samples[Original] < Progress) ++Original;
            Check(BreziDoorSelection::PoseUpperIndex(Samples.data(), Count, Progress) == Original,
                "Binary pose search must preserve the original interpolation interval exactly");
        };
        for (double Sample : Samples)
        {
            CheckInterval(Sample);
            CheckInterval(std::nextafter(Sample, -std::numeric_limits<double>::infinity()));
            CheckInterval(std::nextafter(Sample, std::numeric_limits<double>::infinity()));
        }
        for (int Trial = 0; Trial < 10000; ++Trial) CheckInterval(double(Random()) / double(Random.max()));
        CheckInterval(-1); CheckInterval(2);
    }
}

int main()
{
    CheckVisibilitySelection();
    CheckPoseIntervals();
    // Actual stacked source points: shared XY913.2/272.3, dryerZ139,
    // washerZ50. Standing eyeZ165, first 82.3cm and then40cm in front.
    for (const double Distance : {82.3, 40.})
    {
        const std::array<double, 3> Dryer {0, Distance, 139 - 165};
        const std::array<double, 3> Washer {0, Distance, 50 - 165};
        Check(Score(Distance, 1, true, Washer, Washer) < Score(Distance, 1, true, Washer, Dryer), "Looking down must select washer");
        Check(Score(Distance, 1, true, Dryer, Dryer) < Score(Distance, 1, true, Dryer, Washer), "Looking higher must select dryer");
        Check(Score(Distance, 1, false, Washer, Dryer) == Distance, "Architectural door score must ignore vertical aim");
    }
    Check(Score(120, .5, false, {0, 1, 0}, {0, 120, -43}) == 144, "Normal door ranking unchanged");
    const std::array<double, 3> Hatch {0, 90, 10 - 165};
    Check(Score(90, 1, true, Hatch, Hatch) == 90, "Standing eye can aim at hatch below");
    Check(std::isfinite(Score(90, 1, true, {0, 1, 0}, Hatch)), "Horizontal hatch gaze only changes rank, not reach");
    std::cout << "Door selection: 10,000 randomized visibility-equivalence cases, 64-to-1 best-first ray queries, exact pose intervals, stacked appliance and architectural aim passed\n";
}
