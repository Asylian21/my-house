#pragma once

#include "BreziRenderQualityPolicy.h"

// Independent of Unreal so timing, overload and recovery can be exercised on the CPU.
namespace BreziAdaptiveQuality
{
using BreziRenderQuality::Profile;
using BreziRenderQuality::Settings;
inline constexpr int MinimumScreen = 50;
inline constexpr bool IsAdaptive(Profile Value)
{
    return Value == Profile::Automatic || Value == Profile::Performance;
}

// These are control targets for the active drawable, not frame-rate promises.
// SM5 and devices without a modern tracing RHI start on the lighter path.
inline int TargetFor(int Width, int Height, bool ModestDevice)
{
    const double Pixels = double(Width) * Height;
    if (ModestDevice || Pixels >= BreziRenderQuality::LinePixels(2100)) return 30;
    return Pixels > BreziRenderQuality::LinePixels(1500) ? 40 : 60;
}

struct Controller
{
    int Screen = 65;
    int OutputLines = 0;
    int Changes = 0;
    int Tier = 1;
    int TargetFps = 60;
    double SmoothedMs = 0;
    double GameThreadMs = 0;
    bool CpuLimited = false;

    // 50% is a 720p budget in a 1440p window. Raise both together so
    // increased sampling is not nullified by the old fixed 720p cap.
    int RenderLines() const { return (1440 * Screen + 50) / 100; }

    Settings Recipe() const
    {
        Settings S = BreziRenderQuality::Values(Mode);
        S.ScreenPercentage = Screen;
        S.RenderLines = RenderLines();
        S.OutputLines = OutputLines;
        // Only vary direct budgets when crossing tiers. In particular keep
        // geometry density, Lumen backend and scalability groups stable.
        S.DoubleGlass = Tier <= 1;
        S.LocalLightShadows = Tier <= 1;
        S.ReflectionDownsample = Tier == 0 ? 1 : 2;
        S.RadianceProbeBudget = Tier == 3 ? 64 : 100;
        S.FinalGather = S.ReflectionQuality = Tier == 0 ? 1.f : Tier == 1 ? .75f : Tier == 2 ? .5f : .375f;
        S.SceneLighting = S.SceneDetail = Tier <= 1 ? 1.f : .5f;
        S.SceneDistanceCm = S.TraceDistanceCm = Tier == 0 ? 15000.f : Tier == 1 ? 10000.f : 6000.f;
        return S;
    }

    void Reset(double Now, Profile Selected = Profile::Automatic, bool ModestDevice = false)
    {
        *this = Controller{};
        Mode = Selected;
        Modest = ModestDevice;
        const Settings Initial = BreziRenderQuality::Values(Mode);
        Screen = Initial.ScreenPercentage;
        OutputLines = Initial.OutputLines;
        if (Modest || Mode == Profile::Performance) Tier = 2;
        if (Modest) { Screen = 55; TargetFps = 30; }
        Last = Now;
        ReadyAfter = Now + 2.5;
    }

    void SetViewport(int Width, int Height, double FrameCap)
    {
        if (Width <= 0 || Height <= 0) return;
        const int Target = TargetFor(Width, Height, Modest);
        const int Next = FrameCap >= 30 && FrameCap < Target ? int(FrameCap) : Target;
        if (TargetFps != Next)
        {
            ClearSamples();
            ReadyAfter = std::max(ReadyAfter, Last + .75);
            TargetFps = Next;
        }
        LargeViewport = double(Width) * Height > BreziRenderQuality::LinePixels(1440);
        AboveHD = double(Width) * Height > BreziRenderQuality::LinePixels(1080);
    }

    // Use real wall time. GPU timers are delayed on Metal; they may confirm
    // spare capacity under VSync but never trigger a drop on their own.
    bool Observe(double Now, bool Eligible, double ActiveGameThreadMs = 0, double ActiveRenderThreadMs = 0,
        double GpuMs = 0, bool Still = false)
    {
        if (!std::isfinite(Now)) { ConsecutiveSlowFrames = 0; ClearSamples(); return false; }
        const double Delta = Now - Last;
        Last = Now;
        if (!Eligible || !(Delta > 0) || Delta > 1)
        {
            ReadyAfter = std::max(ReadyAfter, Now + .75);
            ConsecutiveSlowFrames = 0;
            ClearSamples();
            return false;
        }
        // Reject isolated load hitches without stranding a persistently overloaded GPU.
        if (Delta > .25)
        {
            ConsecutiveSlowFrames = std::min(3, ConsecutiveSlowFrames + 1);
            if (ConsecutiveSlowFrames < 3) { ClearSamples(); return false; }
        }
        else ConsecutiveSlowFrames = 0;
        if (Now < ReadyAfter) return false;
        const double Step = std::min(Delta, .25);
        const double FrameMs = Delta * 1000;
        const double Budget = 1000. / TargetFps;
        GameThreadMs = std::isfinite(ActiveGameThreadMs) && ActiveGameThreadMs > 0 ? ActiveGameThreadMs : 0;
        const double RenderMs = std::isfinite(ActiveRenderThreadMs) && ActiveRenderThreadMs > 0 ? ActiveRenderThreadMs : 0;
        CpuLimited = std::max(GameThreadMs, RenderMs) >= FrameMs * .8;
        const double Weight = 1 - std::exp(-Step / .6);
        SmoothedMs = SmoothedMs > 0 ? SmoothedMs + (FrameMs - SmoothedMs) * Weight : FrameMs;
        const bool ReliableGpu = GpuMs > .1 && GpuMs < FrameMs * 2;
        GpuAverage = !ReliableGpu ? 0 : GpuAverage > 0 ? GpuAverage + (GpuMs - GpuAverage) * Weight : GpuMs;
        // Plynulosť reserves the GPU for the next turn. Do not spend spare
        // capacity between nearby rooms raising the cost of the next frame.
        // Still already includes the camera quiet period from the view extension.
        const bool Moving = Mode == Profile::Performance && !Still;
        const int MotionCeiling = AboveHD ? MinimumScreen : (Modest ? 55 : 60);
        const bool ReserveForMotion = Moving && !CpuLimited && (Screen > MotionCeiling || Tier != 3);
        const bool RestoreAfterResize = Mode == Profile::Performance && !LargeViewport && OutputLines == 1080;
        if (ReserveForMotion || RestoreAfterResize)
        {
            if (ReserveForMotion)
            {
                Screen = std::min(Screen, MotionCeiling);
                Tier = 3;
            }
            if (RestoreAfterResize) OutputLines = 1440;
            ++Changes;
            ReadyAfter = Now + .6;
            ClearSamples();
            return true;
        }
        const bool Overloaded = SmoothedMs > Budget * 1.035 && !CpuLimited;
        const bool RecoverDetail = Mode == Profile::Performance && Still && Screen < 60;
        const double Headroom = RecoverDetail ? .91 : Still ? .85 : .76;
        const bool CanRaise = !CpuLimited && (SmoothedMs < Budget * Headroom
            || (SmoothedMs <= Budget * 1.01 && ReliableGpu && GpuAverage < Budget * Headroom));
        SlowSeconds = Overloaded ? SlowSeconds + Step : 0;
        // Moving headroom is useful only for the 4K emergency output step.
        // Do not bank it towards a primary increase at a short pause.
        FastSeconds = CanRaise && (!Moving || OutputLines == 1080) ? FastSeconds + Step : 0;
        if (SlowSeconds >= (SmoothedMs > Budget * 1.35 ? .65 : 1.2))
        {
            // Reserve a secondary spatial upscale for sustained overload at
            // minimum primary quality. Smaller windows already fit the budget.
            if (Tier == 0 || (Tier == 1 && Screen <= 70) || (Tier == 2 && Screen <= 56)) ++Tier;
            else if (Screen > MinimumScreen) Screen = std::max(MinimumScreen, Screen - 5);
            // At 1440p retain a real 720p input and 1440p TSR output even in
            // the slowest Plynulosť tier. Larger displays can fall back one
            // temporal step when a weak GPU misses budget for several seconds.
            else if (AboveHD && (Mode != Profile::Performance || LargeViewport)
                && OutputLines != 1080 && SlowSeconds >= 3)
                OutputLines = LargeViewport && !OutputLines ? 1440 : 1080;
            else return false;
            // Do not immediately undo an unsuccessful quality increase.
            UpgradeAfter = Now + 6;
        }
        else if (Moving)
        {
            // Recover from a previous Retina/4K overload without increasing
            // the primary percentage. Require extra headroom for 1080 -> 1440.
            if (OutputLines != 1080 || Now < UpgradeAfter || FastSeconds < 6 || SmoothedMs >= Budget * .6) return false;
            OutputLines = 1440;
        }
        else if (Now >= UpgradeAfter && FastSeconds >= (RecoverDetail ? 1.15 : Still ? 2 : 4))
        {
            const int MaxScreen = Mode == Profile::Performance ? 83 : 100;
            const int NominalOutput = Mode == Profile::Performance ? 1440 : 0;
            // Restore temporal output one step at a time. Never increase both
            // pixel counts in the same frame.
            if (OutputLines != NominalOutput && Screen >= 60 && FastSeconds >= 5)
                OutputLines = OutputLines == 1080 && (LargeViewport || NominalOutput) ? 1440 : NominalOutput;
            else if (OutputLines != NominalOutput && Screen >= 60) return false;
            else if (Tier == 3 && Screen >= 60) Tier = 2;
            else if (Mode == Profile::Automatic && Tier == 2 && Screen >= 72) Tier = 1;
            else if (Mode == Profile::Automatic && Tier == 1 && Screen >= 86) Tier = 0;
            else if (Screen < MaxScreen) Screen = std::min(MaxScreen, Screen + (RecoverDetail ? 5 : Still ? 4 : 2));
            else return false;
        }
        else return false;
        ++Changes;
        ReadyAfter = Now + .6;
        ClearSamples();
        return true;
    }

private:
    void ClearSamples()
    {
        SmoothedMs = GameThreadMs = GpuAverage = SlowSeconds = FastSeconds = 0;
        CpuLimited = false;
    }
    Profile Mode = Profile::Automatic;
    bool Modest = false, AboveHD = true, LargeViewport = true;
    int ConsecutiveSlowFrames = 0;
    double Last = 0, ReadyAfter = 0, UpgradeAfter = 0;
    double GpuAverage = 0, SlowSeconds = 0, FastSeconds = 0;
};
}
