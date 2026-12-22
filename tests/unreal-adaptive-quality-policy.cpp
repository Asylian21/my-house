#include "../unreal/BreziTwin/Source/BreziTwin/BreziAdaptiveQualityPolicy.h"
#include <iostream>
#include <limits>
#include <stdexcept>

using BreziAdaptiveQuality::Controller;
int Checks = 0;
void Check(bool Value, const char* Message) { ++Checks; if (!Value) throw std::runtime_error(Message); }
void Run(Controller& Policy, double& Clock, double Seconds, double FrameMs, bool Eligible = true,
    double GT = 0, double RT = 0, double GPU = 0, bool Still = false)
{
    const int Frames = int(Seconds * 1000 / FrameMs);
    for (int I = 0; I < Frames; ++I)
    {
        Clock += FrameMs / 1000;
        Policy.Observe(Clock, Eligible, GT, RT, GPU, Still);
        Check(Policy.Screen >= 50 && Policy.Screen <= 100, "Sampling always stays inside the supported bounds");
        Check(Policy.OutputLines == 0 || Policy.OutputLines == 1440 || Policy.OutputLines == 1080, "Temporal output stays bounded");
        const auto Recipe = Policy.Recipe();
        Check(Recipe.RenderLines == Policy.RenderLines() && Recipe.OutputLines == Policy.OutputLines
            && Recipe.ScreenPercentage == Policy.Screen, "Live recipe agrees with the controller");
        Check(Policy.Tier >= 0 && Policy.Tier <= 3 && Recipe.LocalLightShadows == (Policy.Tier <= 1)
            && Recipe.DoubleGlass == (Policy.Tier <= 1) && Recipe.GlobalIllumination >= 2 && Recipe.Reflections >= 2,
            "Adaptive budgets retain GI and reflections");
    }
}
int main()
{
    using namespace BreziRenderQuality;
    using BreziAdaptiveQuality::TargetFor;
    static_assert(static_cast<int>(Profile::Automatic) == 5 && NativeProfileSchemaVersion == 1 && RecipeRevision == 10);
    Check(TargetFor(2560, 1440, false) == 60 && TargetFor(3456, 2234, false) == 40
        && TargetFor(3840, 2160, false) == 30 && TargetFor(1920, 1080, true) == 30,
        "Targets follow actual drawable size and runtime capability");
    Check(!BreziAdaptiveQuality::IsAdaptive(Profile::RealtimeFull) && !BreziAdaptiveQuality::IsAdaptive(Profile::Balanced)
        && !BreziAdaptiveQuality::IsAdaptive(Profile::Native) && !BreziAdaptiveQuality::IsAdaptive(Profile::Cinematic),
        "Four fixed choices stay fixed");
    Controller P; double Now = 0; P.Reset(Now);
    P.SetViewport(2560, 1440, 0);
    Run(P, Now, 20, 16.6667);
    Check(P.Screen == 65 && P.RenderLines() == 936 && P.OutputLines == 0 && P.Changes == 0, "Stable 60fps keeps initial quality");
    P.SetViewport(2560, 1440, 30);
    Run(P, Now, 20, 33.333);
    Check(P.TargetFps == 30 && P.Changes == 0, "Explicit cap is not an overload");
    P.SetViewport(2560, 1440, 0);
    Run(P, Now, 40, 50, true, 45);
    Check(P.CpuLimited && P.Changes == 0, "Game-thread pressure cannot trigger a GPU downgrade");
    Run(P, Now, 40, 50, true, 1, 45);
    Check(P.CpuLimited && P.Changes == 0, "Render-thread pressure cannot trigger a GPU downgrade");
    P.Reset(Now);
    P.SetViewport(3840, 2160, 0);
    Run(P, Now, 3, 50, true, 5);
    Check(P.Screen == 65 && P.Tier == 1, "Warmup and sustained overload are required before the first reduction");
    Run(P, Now, .4, 50);
    Check(P.Screen == 65 && P.Tier == 2 && !P.Recipe().DoubleGlass,
        "Initial reduction preserves sharpness while reducing supplemental effects");
    Run(P, Now, 5.5, 50);
    Check(P.Screen == 50 && P.OutputLines == 0 && P.Tier == 3 && P.RenderLines() == 720,
        "Minimum sampling is tried before the temporal output fallback");
    Run(P, Now, 3.5, 50);
    Check(P.OutputLines == 1440, "Persistent overload permits a 1440p temporal cap in a large viewport");
    Run(P, Now, 20, 50);
    Check(P.OutputLines == 1080, "Continuous overload reaches the final output tier");
    int LastOutput = P.OutputLines, Recoveries = 0;
    for (int I = 0; I < 9900; ++I)
    {
        Now += .015; P.Observe(Now, true, 5);
        if (P.OutputLines != LastOutput)
        {
            Check(LastOutput == 1080 ? P.OutputLines == 1440 : LastOutput == 1440 && P.OutputLines == 0,
                "Recovery visits temporal tiers individually");
            LastOutput = P.OutputLines; ++Recoveries;
        }
    }
    Check(P.Screen == 100 && P.OutputLines == 0 && P.Tier == 0 && Recoveries == 2, "Sustained headroom restores sharpness and full effects");
    const int Changes = P.Changes;
    for (int I = 0; I < 800; ++I) { Now += I % 2 ? .036 : .030; P.Observe(Now, true); }
    Check(P.Changes == Changes, "Ordinary frame jitter does not cause oscillation");
    Run(P, Now, 60, 100, false);
    Check(P.Screen == 100 && P.OutputLines == 0, "Paused or unfocused frames never lower sampling");
    Now += 8; P.Observe(Now, true);
    Check(P.Screen == 100 && P.SmoothedMs == 0, "A long loading hitch is rejected without fake frame feedback");
    P.Observe(std::numeric_limits<double>::quiet_NaN(), true);
    P.Observe(Now - 1, true);
    Check(P.Screen == 100, "Invalid or backwards clock samples cannot change quality");
    Run(P, Now, 6, 60);
    Check(P.Screen < 100, "Real sustained low performance resumes adapting after excluded frames");
    const int BeforeResize = P.Screen;
    Run(P, Now, 2, 16, false);
    Check(P.Screen == BeforeResize, "Resize readiness interruptions preserve the adapted quality");
    P.Reset(Now);
    Run(P, Now, 6, 16);
    Now += .5; P.Observe(Now, true, 5);
    Check(P.Changes == 0, "One isolated 500ms hitch must not lower quality");
    Run(P, Now, 1, 16);
    Check(P.Changes == 0, "Normal frames after an isolated hitch must not inherit overload feedback");
    P.Reset(Now);
    Run(P, Now, 40, 500, true, 5);
    Check(P.Screen == 50 && P.OutputLines == 1080, "A sustained 2fps GPU must reach the minimum tier");
    P.Reset(Now);
    Run(P, Now, 40, 500, true, 450);
    Check(P.Changes == 0 && P.CpuLimited, "Sustained CPU overload preserves GPU sampling");
    P.Reset(Now, Profile::Automatic, true);
    P.SetViewport(1920, 1080, 0);
    Run(P, Now, 25, 50);
    Check(P.Screen == 50 && P.OutputLines == 0 && P.Tier == 3 && P.TargetFps == 30,
        "SM5 avoids unnecessary output transitions in a 1080p window");
    P.Reset(Now, Profile::Performance);
    P.SetViewport(2560, 1440, 0);
    Check(P.Screen == 60 && P.RenderLines() == 864 && P.Tier == 2 && P.OutputLines == 1440,
        "Saved performance starts sharper than 720p at 1440p");
    Run(P, Now, 6, 16.667, true, 2, 2, 3e7, true);
    Check(P.Screen == 60, "Timestamp outliers do not create headroom under VSync");
    Run(P, Now, 3, 16.667, true, 2, 2, 12, true);
    Check(P.Screen == 64, "Stationary camera recovers resolution with sustained GPU headroom behind VSync");
    Run(P, Now, 40, 10, true, 2, 2, 8, true);
    Check(P.Screen == 83 && P.Tier == 2 && P.OutputLines == 1440 && !P.Recipe().LocalLightShadows,
        "Performance stays distinct even with abundant headroom");
    const int BeforeWalking = P.Changes;
    Run(P, Now, 60, 10, true, 1, 2, 8);
    Check(P.Changes == BeforeWalking + 1 && P.Screen == 50 && P.RenderLines() == 720 && P.OutputLines == 1440
        && P.Tier == 3 && P.Recipe().RadianceProbeBudget == 64,
        "Plynulosť reserves a stable 720p input and full 1440p TSR output throughout a walk");
    Run(P, Now, 8, 25);
    Check(P.Screen == 50 && P.OutputLines == 1440 && P.Changes == BeforeWalking + 1,
        "Overload at 1440p cannot silently cut motion detail below 720p");
    Run(P, Now, 4.5, 14, true, 2, 3, 12, true);
    Check(P.Screen >= 60 && P.RenderLines() >= 864, "Standing still quickly restores detail with GPU headroom");
    Run(P, Now, 1, 11);
    Check(P.Screen == 50 && P.Tier == 3, "Motion returns to the fixed cost ceiling");
    const int BeforePauses = P.Changes;
    for (int Stop = 0; Stop < 10; ++Stop)
    {
        Run(P, Now, 1, 10, true, 2, 4, 9, true);
        Run(P, Now, 1, 10);
    }
    Check(P.Changes == BeforePauses, "Short pauses at camera turns cannot pump resolution");
    P.SetViewport(3840, 2160, 0);
    Run(P, Now, 12, 45);
    Check(P.Screen == 50 && P.OutputLines == 1080 && P.TargetFps == 30, "Weak GPUs can still relieve 4K overload");
    Run(P, Now, 10, 15);
    Check(P.OutputLines == 1440 && P.Screen == 50, "4K recovers a temporal output step while moving");
    Run(P, Now, 12, 45);
    P.SetViewport(2560, 1440, 0);
    Run(P, Now, 2, 40);
    Check(P.OutputLines == 1440 && P.Screen == 50, "A resized 1440p window cannot inherit the 4K emergency cap");
    Run(P, Now, 65, 10, true, 1, 2, 9, true);
    Check(P.OutputLines == 1440 && P.Screen == 83 && P.Tier == 2, "Performance recovers its intended maximum");
    P.Reset(Now, Profile::Performance, true);
    P.SetViewport(1920, 1080, 0);
    Run(P, Now, 12, 25);
    Check(P.Screen == 55 && P.Tier == 3 && P.TargetFps == 30, "Modest HD devices retain the initial motion sampling");
    Run(P, Now, 14, 43);
    Check(P.Screen == 50 && P.OutputLines == 1440, "Modest HD overload only reduces the primary percentage");
    const auto Named = Startup(true, false, true, Profile::Automatic, Profile::Cinematic, true);
    Check(Named.Apply && Named.Locked && Named.Requested == Profile::Automatic && !Persist(true, true, Named.Locked),
        "Named diagnostics cannot persist benchmark choices");
    Check(Startup(false, true, true, Profile::Automatic, Profile::Native, true).Requested == Profile::Unknown,
        "Raw render overrides retain ownership over Automatic");
    std::cout << Checks << " adaptive quality checks passed; CPU policy only, native frame/visual QA required\n";
}
