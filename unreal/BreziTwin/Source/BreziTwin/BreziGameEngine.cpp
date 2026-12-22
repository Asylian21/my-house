#include "BreziGameEngine.h"
#include "BreziGameViewportClient.h"
#include "Slate/SceneViewport.h"
#include "BreziLoadingScreen.h"

void UBreziGameEngine::Init(IEngineLoop* InEngineLoop)
{
    Super::Init(InEngineLoop);
    BreziLoading::Prepare();
    // UE 5.8 CreateGameViewport registers this engine object's OnViewportResized.
    // That handler copies scene texture dimensions into GSystemResolution and
    // requests a matching OS window. Our nested scene follows the native window
    // instead: a Retina backing-scale change must never request a second native
    // resize while Cocoa is moving the window or entering fullscreen.
    FViewport::ViewportResizedEvent.RemoveAll(this);
    FViewport::ViewportResizedEvent.AddUObject(this, &UBreziGameEngine::OnPresentationViewportResized);
}

void UBreziGameEngine::OnPresentationViewportResized(FViewport* Viewport, uint32 Unused)
{
    if (const UBreziGameViewportClient* Presentation = Cast<UBreziGameViewportClient>(GameViewport))
    {
        const FSceneViewport* Scene = Presentation->GetGameViewport();
        if (Viewport == Scene && Scene
            && static_cast<const ISlateViewport*>(Scene)->UseSeparateRenderTarget()) return;
    }
    OnViewportResized(Viewport, Unused);
}
