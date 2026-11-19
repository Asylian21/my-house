#include "../unreal/BreziTwin/Source/BreziTwin/BreziAdaptiveQualityPolicy.h"
#include "../unreal/BreziTwin/Source/BreziTwin/BreziRenderQualityPolicy.h"
#include <iostream>
#include <limits>
#include <stdexcept>

using BreziAdaptiveQuality::Controller;
int Checks = 0;
void Check(bool Value, const char* Message) { ++Checks; if (!Value) throw std::runtime_error(Message); }
void Run(Controller& Policy, double& Clock, double Seconds, double FrameMs, bool Eligible = true, double GameThreadMs = 0)
{
    const int Frames = int(Seconds * 1000 / FrameMs);
    for (int I = 0; I < Frames; ++I)
    {
        Clock += FrameMs / 1000;
        Policy.Observe(Clock, Eligible, GameThreadMs);
        Check(Policy.Screen >= 50 && Policy.Screen <= 83, "Sampling always stays inside the supported bounds");
        Check(Policy.OutputLines == 0 || Policy.OutputLines == 1440 || Policy.OutputLines == 1080, "Temporal output has only the three validated budgets");
    }
}
int main()
{
    using namespace BreziRenderQuality;
    static_assert(static_cast<int>(Profile::Automatic) == 5 && NativeProfileSchemaVersion == 1 && RecipeRevision == 8);
    const auto Full = Values(Profile::RealtimeFull), Auto = Values(Profile::Automatic);
    Check(Full.ScreenPercentage == 83 && Full.RenderLines == 1080 && Full.ReflectionDownsample == 1,
        "Installed Full revision 6 must survive the Automatic addition");
    Check(Auto.ScreenPercentage == Full.ScreenPercentage && Auto.RenderLines == Full.RenderLines
        && Auto.HistoryPercentage == Full.HistoryPercentage && Auto.OutputLines == 0
        && Auto.GlobalIllumination == Full.GlobalIllumination && Auto.Shadows == Full.Shadows
        && Auto.Reflections == Full.Reflections && Auto.Foliage == Full.Foliage && Auto.PostProcess == Full.PostProcess
        && Auto.Effects == Full.Effects && Auto.ReflectionDownsample == Full.ReflectionDownsample
        && Auto.FinalGather == Full.FinalGather && Auto.ReflectionQuality == Full.ReflectionQuality
        && Auto.SceneLighting == Full.SceneLighting && Auto.SceneDetail == Full.SceneDetail
        && Auto.SceneDistanceCm == Full.SceneDistanceCm && Auto.TraceDistanceCm == Full.TraceDistanceCm
        && Auto.FoliageDensity == Full.FoliageDensity && Auto.LocalShadowLodBias == Full.LocalShadowLodBias
        && Auto.PreferHardwareRayTracing == Full.PreferHardwareRayTracing && Auto.DoubleGlass == Full.DoubleGlass
        && Auto.LocalLightShadows == Full.LocalLightShadows && Auto.DetailLighting == Full.DetailLighting,
        "Automatic begins with every exact installed Full setting");
    Check(BreziAdaptiveQuality::RenderLines(50) == 720 && BreziAdaptiveQuality::RenderLines(83) == 1080,
        "Render pixel budgets reach their exact endpoints");
    Controller P; double Now = 0; P.Reset(Now);
    Run(P, Now, 20, 33.333);
    Check(P.Screen == 83 && P.OutputLines == 0 && P.Changes == 0, "A stable 30fps scene keeps the best quality");
    P.Reset(Now);
    Run(P, Now, 40, 50, true, 45);
    Check(P.CpuLimited && P.Screen == 83 && P.OutputLines == 0 && P.Changes == 0,
        "CPU-dominated slow frames must not lose image sampling without a GPU benefit");
    P.Reset(Now);
    Run(P, Now, 3.9, 50, true, 5);
    Check(P.Screen == 83, "Startup and sustained overload must precede the first reduction");
    Run(P, Now, .3, 50);
    Check(P.Screen == 78 && P.OutputLines == 0, "Overload takes one small primary step without capping output");
    while (P.Screen > 50) { Now += .05; P.Observe(Now, true); }
    Check(P.OutputLines == 0, "Reaching minimum primary sampling alone must not cap output");
    Run(P, Now, 2.9, 50);
    Check(P.OutputLines == 0, "The output fallback requires a further three seconds of eligible overload");
    Run(P, Now, 1, 50);
    Check(P.OutputLines == 1440, "Persistent overload at the floor permits the last-resort temporal cap");
    Run(P, Now, 20, 50);
    Check(P.Screen == 50 && P.OutputLines == 1080, "Continuous overload reaches the bounded final output tier");
    Run(P, Now, 130, 15);
    Check(P.Screen == 83 && P.OutputLines == 0, "Long sustained headroom slowly restores primary quality and full output");
    const int Changes = P.Changes;
    for (int I = 0; I < 40; ++I) { Now += I % 2 ? .034 : .028; P.Observe(Now, true); }
    Check(P.Changes == Changes, "Ordinary frame jitter does not cause oscillation");
    Run(P, Now, 60, 100, false);
    Check(P.Screen == 83 && P.OutputLines == 0, "Paused or unfocused frames never lower sampling");
    Now += 8; P.Observe(Now, true);
    Check(P.Screen == 83 && P.SmoothedMs == 0, "A long loading hitch is rejected without fake frame feedback");
    P.Observe(std::numeric_limits<double>::quiet_NaN(), true);
    P.Observe(Now - 1, true);
    Check(P.Screen == 83, "Invalid or backwards clock samples cannot change quality");
    Run(P, Now, 6, 60);
    Check(P.Screen < 83, "Real sustained low performance resumes adapting after excluded frames");
    const int BeforeResize = P.Screen;
    Run(P, Now, 2, 16, false);
    Check(P.Screen == BeforeResize, "Resize readiness interruptions preserve the adapted quality");
    P.Reset(Now);
    Run(P, Now, 6, 16);
    Now += .5; P.Observe(Now, true, 5);
    Check(P.Changes == 0 && P.Screen == 83, "One isolated 500ms hitch must not lower quality");
    Run(P, Now, 1, 16);
    Check(P.Changes == 0, "Normal frames after an isolated hitch must not inherit overload feedback");
    P.Reset(Now);
    Run(P, Now, 40, 500, true, 5);
    Check(P.Screen == 50 && P.OutputLines == 1080,
        "A sustained 2fps GPU must eventually reach the minimum sampling and final output tier");
    Run(P, Now, 120, 25, true, 5);
    Check(P.Screen == 83 && P.OutputLines == 1080,
        "Stable 25ms at 1080 output restores primary quality without an unsafe temporal-output upgrade");
    int LastOutput = P.OutputLines, OutputRecoveries = 0;
    for (int I = 0; I < 2000; ++I)
    {
        Now += .015; P.Observe(Now, true, 5);
        if (P.OutputLines != LastOutput)
        {
            Check(LastOutput == 1080 ? P.OutputLines == 1440 : LastOutput == 1440 && P.OutputLines == 0,
                "Temporal-output recovery must visit 1080, then1440, then full in order");
            LastOutput = P.OutputLines; ++OutputRecoveries;
        }
    }
    Check(OutputRecoveries == 2 && P.OutputLines == 0, "Strong sustained headroom restores both output tiers separately");
    P.Reset(Now);
    Run(P, Now, 40, 500, true, 450);
    Check(P.Screen == 83 && P.OutputLines == 0 && P.CpuLimited,
        "Sustained 2fps CPU overload must never reduce GPU sampling");
    P.Reset(Now); Run(P, Now, 6, 16);
    Now += .5; P.Observe(Now, true, 5);
    Now += .5; P.Observe(Now, true, 5);
    Now += 8; P.Observe(Now, true, 5);
    Now += .5; P.Observe(Now, true, 5);
    Now += .5; P.Observe(Now, true, 5);
    Check(P.SmoothedMs == 0 && P.Changes == 0,
        "A large inactive gap resets the consecutive slow-frame evidence");
    Now += .5; P.Observe(Now, false, 5);
    Now += .5; P.Observe(Now, true, 5);
    Now += .5; P.Observe(Now, true, 5);
    Check(P.SmoothedMs == 0 && P.Changes == 0,
        "An ineligible focus or load frame also resets the consecutive slow-frame evidence");
    const auto Named = Startup(true, false, true, Profile::Automatic, Profile::Cinematic, true);
    Check(Named.Apply && Named.Locked && Named.Requested == Profile::Automatic && !Persist(true, true, Named.Locked),
        "Named Automatic diagnostics are explicit and cannot persist a benchmark choice");
    Check(Startup(false, true, true, Profile::Automatic, Profile::Native, true).Requested == Profile::Unknown,
        "Raw render overrides retain ownership over Automatic");
    std::cout << Checks << " adaptive quality checks passed; CPU policy only, native frame/visual QA required\n";
}
