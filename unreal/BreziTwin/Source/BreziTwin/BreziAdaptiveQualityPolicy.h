#pragma once

#include <algorithm>
#include <cmath>

// Changes sampling only. Scene features and every manually selected recipe stay fixed.
namespace BreziAdaptiveQuality
{
inline constexpr int MinimumScreen = 50, MaximumScreen = 83;
inline constexpr int MinimumRenderLines = 720, MaximumRenderLines = 1080;
inline int RenderLines(int Screen)
{
    return int(std::lround(MinimumRenderLines + (MaximumRenderLines - MinimumRenderLines)
        * double(std::clamp(Screen, MinimumScreen, MaximumScreen) - MinimumScreen) / (MaximumScreen - MinimumScreen)));
}

struct Controller
{
    int Screen = MaximumScreen;
    int OutputLines = 0;
    int Changes = 0;
    double SmoothedMs = 0;
    double GameThreadMs = 0;
    bool CpuLimited = false;

    void Reset(double Now)
    {
        Screen = MaximumScreen; OutputLines = 0; Changes = 0; SmoothedMs = GameThreadMs = 0; CpuLimited = false;
        Last = Now; ReadyAfter = Now + 2.5; LastChange = Now;
        SlowSeconds = FastSeconds = OutputHeadroomSeconds = 0;
        ConsecutiveSlowFrames = 0;
    }

    // Now comes from the monotonic platform clock, never simulated game delta
    // or delayed RHI GPU counters. Pauses and load hitches do not lower quality.
    bool Observe(double Now, bool Eligible, double ActiveGameThreadMs = 0)
    {
        if (!std::isfinite(Now)) { ConsecutiveSlowFrames = 0; return false; }
        const double Delta = Now - Last;
        Last = Now;
        if (!Eligible || !(Delta > 0) || Delta > 1)
        {
            ReadyAfter = std::max(ReadyAfter, Now + .75);
            ConsecutiveSlowFrames = 0;
            SmoothedMs = SlowSeconds = FastSeconds = OutputHeadroomSeconds = 0;
            GameThreadMs = 0; CpuLimited = false;
            return false;
        }
        // Ignore isolated long frames, but do not strand a genuinely weak GPU
        // at its initial quality forever. Three consecutive eligible slow frames
        // establish sustained overload; each contributes at most 250ms feedback.
        if (Delta > .25)
        {
            ConsecutiveSlowFrames = std::min(3, ConsecutiveSlowFrames + 1);
            if (ConsecutiveSlowFrames < 3)
            {
                SmoothedMs = SlowSeconds = FastSeconds = OutputHeadroomSeconds = 0;
                GameThreadMs = 0; CpuLimited = false;
                return false;
            }
        }
        else ConsecutiveSlowFrames = 0;
        if (Now < ReadyAfter) return false;
        const double FeedbackDelta = std::min(Delta, .25);
        const double FrameMs = Delta * 1000;
        GameThreadMs = std::isfinite(ActiveGameThreadMs) && ActiveGameThreadMs > 0 ? ActiveGameThreadMs : 0;
        CpuLimited = GameThreadMs >= FrameMs * .8;
        SmoothedMs = SmoothedMs > 0 ? SmoothedMs + (FrameMs - SmoothedMs) * (1 - std::exp(-FeedbackDelta)) : FrameMs;
        // Lower sampling cannot fix a CPU-dominated frame. Use the engine's
        // active GT counter, excluding idle; do not infer GPU cost from waits.
        SlowSeconds = SmoothedMs > 35 && !CpuLimited ? SlowSeconds + FeedbackDelta : 0;
        FastSeconds = SmoothedMs < 26 ? FastSeconds + FeedbackDelta : 0;
        OutputHeadroomSeconds = OutputLines && Screen == MaximumScreen && SmoothedMs < 20
            ? OutputHeadroomSeconds + FeedbackDelta : 0;
        int Next = Screen;
        int NextOutput = OutputLines;
        if (Screen == MinimumScreen && OutputLines != 1080 && SlowSeconds >= 3) NextOutput = OutputLines == 0 ? 1440 : 1080;
        else if (OutputHeadroomSeconds >= 8) NextOutput = OutputLines == 1080 ? 1440 : 0;
        else if (Now - LastChange >= 1.5 && SlowSeconds >= 1.5) Next = std::max(MinimumScreen, Screen - 5);
        else if (Now - LastChange >= 5 && FastSeconds >= 5) Next = std::min(MaximumScreen, Screen + 2);
        if (Next == Screen && NextOutput == OutputLines) return false;
        Screen = Next;
        OutputLines = NextOutput;
        ++Changes;
        LastChange = Now; ReadyAfter = Now + .75;
        SlowSeconds = FastSeconds = OutputHeadroomSeconds = 0;
        return true;
    }

private:
    int ConsecutiveSlowFrames = 0;
    double Last = 0, ReadyAfter = 0, LastChange = 0;
    double SlowSeconds = 0, FastSeconds = 0, OutputHeadroomSeconds = 0;
};
}
