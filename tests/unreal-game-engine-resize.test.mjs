import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

// Compile the production callback against a small engine boundary. This checks
// actual subscription and dispatch behavior; native Cocoa/Metal QA is separate.
test('nested adaptive scene resize cannot request a native window resize', () => {
  const directory = mkdtempSync(join(tmpdir(), 'brezi-engine-resize-'));
  try {
    const put = (name, text) => writeFileSync(join(directory, name), text);
    mkdirSync(join(directory, 'Engine'));
    mkdirSync(join(directory, 'Slate'));
    for (const name of ['BreziGameEngine.cpp', 'BreziGameEngine.h']) {
      put(name, readFileSync(new URL('../unreal/BreziTwin/Source/BreziTwin/' + name, import.meta.url)));
    }
    put('BreziGameEngine.generated.h', '');
    put('BreziLoadingScreen.h', '#pragma once\nnamespace BreziLoading { inline void Prepare() {} }');
    put('CoreMinimal.h', `#pragma once
#include <algorithm>
#include <cstdint>
#include <functional>
#include <vector>
using uint32 = uint32_t;
#define UCLASS()
#define GENERATED_BODY() public: using Super = UGameEngine;
class IEngineLoop {};
class FViewport;
struct FResizeEvent {
    struct Subscription { void* Owner; std::function<void(FViewport*, uint32)> Callback; };
    std::vector<Subscription> Subscriptions;
    void RemoveAll(void* Owner) {
        Subscriptions.erase(std::remove_if(Subscriptions.begin(), Subscriptions.end(),
            [Owner](const Subscription& S) { return S.Owner == Owner; }), Subscriptions.end());
    }
    template<class T> void AddUObject(T* Owner, void (T::*Method)(FViewport*, uint32)) {
        Subscriptions.push_back({Owner, [Owner, Method](FViewport* V, uint32 U) { (Owner->*Method)(V, U); }});
    }
    void Broadcast(FViewport* V) { for (const Subscription& S : Subscriptions) S.Callback(V, 0); }
};
class FViewport {
public:
    virtual ~FViewport() = default;
    inline static FResizeEvent ViewportResizedEvent;
};
template<class T, class U> T* Cast(U* Value) { return dynamic_cast<T*>(Value); }
`);
    put('Engine/GameEngine.h', `#pragma once
#include "CoreMinimal.h"
class UGameViewportClient { public: virtual ~UGameViewportClient() = default; };
class UGameEngine {
public:
    virtual ~UGameEngine() = default;
    virtual void Init(IEngineLoop*) { FViewport::ViewportResizedEvent.AddUObject(this, &UGameEngine::OnViewportResized); }
    void OnViewportResized(FViewport* V, uint32) { ++BaseCalls; LastViewport = V; }
    UGameViewportClient* GameViewport = nullptr;
    int BaseCalls = 0;
    FViewport* LastViewport = nullptr;
};
`);
    put('Slate/SceneViewport.h', `#pragma once
#include "CoreMinimal.h"
class ISlateViewport { public: virtual bool UseSeparateRenderTarget() const = 0; };
class FSceneViewport : public FViewport, public ISlateViewport {
public:
    bool Separate = true, Fixed = false;
    bool UseSeparateRenderTarget() const override { return Separate; }
    bool HasFixedSize() const { return Fixed; }
};
`);
    put('BreziGameViewportClient.h', `#pragma once
#include "Engine/GameEngine.h"
#include "Slate/SceneViewport.h"
class UBreziGameViewportClient : public UGameViewportClient {
public:
    FSceneViewport* Scene = nullptr;
    FSceneViewport* GetGameViewport() const { return Scene; }
};
`);
    put('harness.cpp', `#include "BreziGameEngine.h"
#include "BreziGameViewportClient.h"
#include <iostream>
#include <stdexcept>
static void Check(bool V, const char* Why) { if (!V) throw std::runtime_error(Why); }
struct FUnrelatedOwner { int Calls = 0; void Resized(FViewport*, uint32) { ++Calls; } };
int main() {
    FUnrelatedOwner Other;
    FViewport::ViewportResizedEvent.AddUObject(&Other, &FUnrelatedOwner::Resized);
    UBreziGameEngine Engine;
    UBreziGameViewportClient Client;
    FSceneViewport Scene, Foreign;
    Client.Scene = &Scene; Engine.GameViewport = &Client;
    Engine.Init(nullptr);
    Check(FViewport::ViewportResizedEvent.Subscriptions.size() == 2, "replace only engine subscription");
    // Retina -> external non-Retina -> fullscreen -> Retina: every scene pixel
    // change must be owned by Slate, irrespective of whether scene size is fixed.
    for (bool Fixed : {false, false, true, false}) {
        Scene.Fixed = Fixed;
        FViewport::ViewportResizedEvent.Broadcast(&Scene);
        Check(Engine.BaseCalls == 0, "nested adaptive/fixed target must not resize native window");
    }
    Check(Other.Calls == 4, "unrelated resize observers must retain all events");
    FViewport::ViewportResizedEvent.Broadcast(&Foreign);
    Check(Engine.BaseCalls == 1 && Engine.LastViewport == &Foreign, "foreign viewport follows stock engine");
    Scene.Separate = false;
    FViewport::ViewportResizedEvent.Broadcast(&Scene);
    Check(Engine.BaseCalls == 2 && Engine.LastViewport == &Scene, "direct rendering follows stock engine");
    UGameViewportClient Stock;
    Engine.GameViewport = &Stock;
    FViewport::ViewportResizedEvent.Broadcast(&Scene);
    Check(Engine.BaseCalls == 3, "stock viewport client behavior retained");
    Engine.GameViewport = nullptr;
    FViewport::ViewportResizedEvent.Broadcast(nullptr);
    Check(Engine.BaseCalls == 4, "uninitialized window follows stock handler");
    std::cout << "Production resize dispatch passed adaptive, fixed, foreign, direct and startup cases\\n";
}
`);
    const executable = join(directory, 'resize-regression');
    execFileSync('c++', ['-std=c++17', '-I', directory,
      join(directory, 'BreziGameEngine.cpp'), join(directory, 'harness.cpp'), '-o', executable], { timeout: 30_000 });
    assert.match(execFileSync(executable, { encoding: 'utf8', timeout: 10_000 }), /Production resize dispatch passed/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
