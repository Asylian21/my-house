#include "BreziHomeEffects.h"
#include "BreziHome.h"
#include "BreziPawn.h"
#include "BreziDoubleGlassActor.h"
#include "Components/AudioComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Sound/SoundAttenuation.h"
#include "Sound/SoundWave.h"

namespace BreziEffects
{
    template<typename T>
    T* Asset(const FString& Name)
    {
        const FString Path = TEXT("/Game/Brezi/VisualUpgrade/Dom2/Atmosphere/") + Name + TEXT(".") + Name;
        return LoadObject<T>(nullptr, *Path);
    }
    const FLinearColor Signal(.06f,.64f,1.f);
    const FLinearColor Heat(1.f,.10f,.025f);
    const FLinearColor Flame(1.f,.25f,.055f);
    constexpr float FireSpillLumens = 110.f;

    float Sink(const FString& Id)
    {
        // Interior-review-service bowls sit below the retired flat caps.
        // Match the sloped liner at each spout, just above the wet surface.
        if (Id == TEXT("KITCHEN-TAP")) return 70.34f;
        if (Id == TEXT("WC-TAP")) return 70.35f;
        if (Id == TEXT("BATH-TAP")) return 94.62f;
        if (Id == TEXT("VANITY-TAP")) return 83.13f;
        if (Id == TEXT("GARAGE-TAP")) return 69.64f;
        return 13.72f;
    }

    FName Trigger(const FString& Kind)
    {
        if (Kind == TEXT("hinged") || Kind == TEXT("door") || Kind == TEXT("window")
            || Kind == TEXT("tilt") || Kind == TEXT("appliance")) return TEXT("Latch");
        if (Kind == TEXT("light") || Kind == TEXT("faucet") || Kind == TEXT("shower")) return TEXT("Switch");
        if (Kind == TEXT("slide") || Kind == TEXT("drawer")) return TEXT("Slide");
        if (Kind == TEXT("blind") || Kind == TEXT("gate") || Kind == TEXT("slats")) return TEXT("Motor");
        if (Kind == TEXT("curtain")) return TEXT("Rustle");
        if (Kind == TEXT("flush")) return TEXT("Flush");
        if (Kind == TEXT("tub")) return NAME_None;
        return TEXT("Button");
    }
}

void UBreziHomeEffects::Initialize(UWorld* InWorld)
{
    if (!InWorld || IsValid(Carrier)) return;
    FActorSpawnParameters Params;
    Params.ObjectFlags |= RF_Transient;
    Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
    Carrier = InWorld->SpawnActor<AActor>(AActor::StaticClass(), FVector::ZeroVector, FRotator::ZeroRotator, Params);
    if (!Carrier) return;
    Carrier->SetActorEnableCollision(false);
    Carrier->SetActorTickEnabled(false);
    Carrier->Tags.Add(TEXT("BreziHomeEffects"));
    auto* Root = NewObject<USceneComponent>(Carrier, TEXT("HomeEffectRoot"), RF_Transient);
    Carrier->SetRootComponent(Root);
    Carrier->AddInstanceComponent(Root);
    Root->SetMobility(EComponentMobility::Movable);
    Root->RegisterComponent();
    Sphere = BreziEffects::Asset<UStaticMesh>(TEXT("SM_DomSphere"));
    Cylinder = BreziEffects::Asset<UStaticMesh>(TEXT("SM_DomCylinder"));
    Cube = BreziEffects::Asset<UStaticMesh>(TEXT("SM_DomCube"));
    Led = BreziEffects::Asset<UMaterialInterface>(TEXT("M_DomLed"));
    Water = BreziEffects::Asset<UMaterialInterface>(TEXT("M_DomWater"));
    Wet = BreziEffects::Asset<UMaterialInterface>(TEXT("M_DomWet"));
    Attenuation = NewObject<USoundAttenuation>(this);
    Attenuation->Attenuation.bAttenuate = true;
    Attenuation->Attenuation.bSpatialize = true;
    Attenuation->Attenuation.bAttenuateWithLPF = true;
    Attenuation->Attenuation.AttenuationShapeExtents = FVector(95., 0., 0.);
    Attenuation->Attenuation.FalloffDistance = 650.f;
    for (const TCHAR* Name : {TEXT("Switch"),TEXT("Latch"),TEXT("Slide"),TEXT("Motor"),TEXT("Rustle"),
        TEXT("Button"),TEXT("Step"),TEXT("Swim"),TEXT("Flush"),TEXT("Splash"),TEXT("Water"),TEXT("Shower"),
        TEXT("Fan"),TEXT("Drum"),TEXT("Fire"),TEXT("Pump"),TEXT("Hum"),TEXT("Television")})
        if (auto* Wave = BreziEffects::Asset<USoundWave>(FString(TEXT("S_Dom")) + Name)) Sounds.Add(FName(Name), Wave);

    for (TActorIterator<AStaticMeshActor> It(InWorld); It; ++It)
    {
        auto* Mesh = It->GetStaticMeshComponent();
        if (!Mesh) continue;
        if (It->ActorHasTag(TEXT("DOM_01869"))) Pool = Mesh->CreateDynamicMaterialInstance(0);
        if (!It->ActorHasTag(TEXT("BreziEffectsFireR9")) || !Mesh->GetMaterial(0)) continue;
        const FString Name = Mesh->GetMaterial(0)->GetName();
        if (Name == TEXT("M_FireR9_Flames") || Name == TEXT("M_FireR9_Embers")) Flames.Add(Mesh);
        if (Name == TEXT("M_FireR9_Logs")) { Logs = Mesh; LitLog = Mesh->GetMaterial(0); }
    }
    UE_LOG(LogTemp, Display, TEXT("BreziHomeEffects: sounds=%d pool=%d flames=%d logs=%d materials=%d"),
        Sounds.Num(), Pool != nullptr, Flames.Num(), Logs.IsValid(), Led && Water && Wet && Cube && Sphere && Cylinder);
}

UStaticMeshComponent* UBreziHomeEffects::Shape(FBreziEffectItem& Item, UStaticMesh* Mesh, UMaterialInterface* Material,
    const FVector& Center, const FVector& Size, float Strength, FLinearColor Tint)
{
    if (!Mesh || !Material || !IsValid(Carrier)) return nullptr;
    auto* C = NewObject<UStaticMeshComponent>(Carrier, NAME_None, RF_Transient);
    Carrier->AddInstanceComponent(C);
    C->SetupAttachment(Carrier->GetRootComponent());
    C->SetMobility(EComponentMobility::Movable);
    C->SetCanEverAffectNavigation(false);
    C->SetStaticMesh(Mesh);
    C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    C->SetGenerateOverlapEvents(false);
    C->SetCastShadow(false);
    C->SetAffectDistanceFieldLighting(false);
    C->SetVisibleInRayTracing(false);
    C->SetRelativeLocation(Center);
    C->SetRelativeScale3D(Size * .01);
    if (Strength >= 0.f)
    {
        auto* Dynamic = UMaterialInstanceDynamic::Create(Material, C);
        Dynamic->SetScalarParameterValue(Material == Led.Get() ? TEXT("Flux") : TEXT("Coverage"), Strength);
        if (Material == Led.Get()) Dynamic->SetVectorParameterValue(TEXT("Tint"), Tint);
        C->SetMaterial(0, Dynamic);
    }
    else C->SetMaterial(0, Material);
    C->RegisterComponent();
    Item.Meshes.Add(C);
    return C;
}

UPointLightComponent* UBreziHomeEffects::Glow(FBreziEffectItem& Item, const FVector& At, FLinearColor Color, float Lumens, float Radius)
{
    auto* L = NewObject<UPointLightComponent>(Carrier, NAME_None, RF_Transient);
    Carrier->AddInstanceComponent(L);
    L->SetupAttachment(Carrier->GetRootComponent());
    L->SetMobility(EComponentMobility::Movable);
    L->SetRelativeLocation(At);
    L->SetCastShadows(false);
    L->SetIntensityUnits(ELightUnits::Lumens);
    L->SetLightColor(Color, false);
    // This light models reflected room spill. The emissive flame and
    // display geometry already supply their own visible reflections.
    L->SetSpecularScale(0.f);
    L->SetSourceRadius(8.f);
    L->SetAttenuationRadius(Radius);
    L->SetIntensity(Lumens);
    L->RegisterComponent();
    Item.Light = L;
    return L;
}

UAudioComponent* UBreziHomeEffects::Play(FName Name, const FVector& At, float Gain, float Pitch)
{
    auto* Sound = Sounds.Find(Name);
    if (!Sound || !IsValid(Carrier)) return nullptr;
    UAudioComponent* Voice = UGameplayStatics::SpawnSoundAtLocation(Carrier.Get(), Sound->Get(), At, FRotator::ZeroRotator,
        Gain, Pitch, 0.f, Attenuation.Get());
    if (Voice && Music && !Sound->Get()->IsLooping())
    {
        if (Name == TEXT("Step") || Name == TEXT("Swim")) StepSeconds = .44f;
        else DuckSeconds = FMath::Max(DuckSeconds, Sound->Get()->GetDuration() / FMath::Max(Pitch,.5f) + .18f);
    }
    return Voice;
}

void UBreziHomeEffects::SetMusicVolume(float Volume)
{
    if (!IsValid(Carrier) || !FMath::IsFinite(Volume)) return;
    MusicVolume = FMath::Clamp(Volume, 0.f, 1.f);
    if (!Music && MusicVolume > 0.f)
    {
        if (auto* Score = BreziEffects::Asset<USoundWave>(TEXT("S_DomGarden")))
        {
            Music = UGameplayStatics::CreateSound2D(Carrier.Get(), Score, .0001f, 1.f, 0.f, nullptr, false, false);
            if (Music)
            {
                Music->bIsUISound = true;
                Music->Play();
            }
        }
        else UE_LOG(LogTemp, Warning, TEXT("Dom: missing ambient score"));
    }
    else if (Music && !Music->IsPlaying() && MusicVolume > 0.f) Music->Play();
}

void UBreziHomeEffects::UpdateMusic(float DeltaSeconds)
{
    if (!Music) return;
    // Keep the music out of the way of short mechanisms and impacts. Sustained
    // loops (e.g. the fire) and remote room sounds must not cause pumping.
    const float Target = .30f * MusicVolume * (DuckSeconds > 0 ? .22f : StepSeconds > 0 ? .64f : 1.f);
    const float Speed = Target < MusicGain ? 62.f : 1.65f;
    const float Next = FMath::IsNearlyEqual(MusicGain, Target, .0001f) ? Target
        : FMath::Lerp(MusicGain, Target, 1.f - FMath::Exp(-Speed * DeltaSeconds));
    if (Next != MusicGain)
    {
        MusicGain = Next;
        Music->SetVolumeMultiplier(Next);
        if (Next == 0.f) Music->Stop();
    }
    DuckSeconds = FMath::Max(0.f, DuckSeconds - DeltaSeconds);
    StepSeconds = FMath::Max(0.f, StepSeconds - DeltaSeconds);
}

void UBreziHomeEffects::SetFire(float Level)
{
    for (auto& Weak : Flames)
        if (auto* C = Weak.Get()) C->SetVisibility(Level > 0.f);
    if (Logs.IsValid() && LitLog && Led)
    {
        if (Level > 0.f) Logs->SetMaterial(0, LitLog.Get());
        else
        {
            auto* Charcoal = Logs->CreateDynamicMaterialInstance(0, Led);
            if (Charcoal)
            {
                Charcoal->SetScalarParameterValue(TEXT("Flux"), 0.f);
                Charcoal->SetVectorParameterValue(TEXT("Body"), FLinearColor(.015f,.011f,.008f));
            }
        }
    }
}

void UBreziHomeEffects::SpawnDevice(FBreziEffectItem& Item, const FString& Id)
{
    using namespace BreziEffects;
    const auto& K = Item.Kind;
    const auto& P = Item.Origin;
    const float F = Item.Level;
    FName Loop = NAME_None;
    float Gain = .18f;
    if (K == TEXT("faucet") || K == TEXT("shower"))
    {
        const bool Shower = K == TEXT("shower");
        Item.Floor = Shower ? 1.45f : Sink(Id);
        const double Height = FMath::Max(1., P.Z - Item.Floor);
        const FVector Center(P.X, P.Y, Item.Floor + Height*.5);
        const int32 Count = Shower ? 17 : 1;
        for (int32 I = 0; I < Count; ++I)
        {
            const double Phi = 2.399963*I, Radius = FMath::Sqrt(double(I))*2.4;
            const double Width = (Shower ? .31 : 1.27) * FMath::Sqrt(double(F));
            const FVector Offset = FVector(FMath::Cos(Phi),FMath::Sin(Phi),0.)*Radius;
            const FVector Spread = Shower ? Offset*.85 : FVector::ZeroVector;
            if (auto* Jet = Shape(Item, Cylinder, Water, Center + Offset + Spread*.5,
                FVector(Width, Width, FMath::Sqrt(Height*Height + Spread.SizeSquared()) + .36),
                Shower ? .23f : .32f))
            {
                if (Shower)
                    Jet->SetRelativeRotation(FRotationMatrix::MakeFromZ(FVector::UpVector*Height - Spread).Rotator());
                else if (auto* Mat = Cast<UMaterialInstanceDynamic>(Jet->GetMaterial(0)))
                    Mat->SetVectorParameterValue(TEXT("Nozzle"), FLinearColor(P.X,P.Y,P.Z,1.f));
            }
        }
        const double Area = Shower ? 47. : 12.;
        if (auto* Impact = Shape(Item, Sphere, Wet, FVector(P.X,P.Y,Item.Floor), FVector(Area,Area,.18), .24f))
            if (auto* Mat = Cast<UMaterialInstanceDynamic>(Impact->GetMaterial(0)))
                Mat->SetVectorParameterValue(TEXT("Impact"), FLinearColor(P.X,P.Y,Area*.5,1.f));
        for (int I = 0; I < 7; ++I)
            Shape(Item, Sphere, Water, FVector(P.X,P.Y,Item.Floor), FVector(.32,.32,.61));
        Loop = Shower ? TEXT("Shower") : TEXT("Water");
        Gain = Shower ? .15f : .115f;
    }
    else if (K == TEXT("tub"))
    {
        // The opaque superellipse of FamilyBath clips this thin surface to
        // the actual interior at every height. Keep the edges inside the shell.
        Shape(Item, Cube, Wet, P, FVector(173.,66.,.065), .35f);
    }
    else if (K == TEXT("flush"))
    {
        Item.Origin = P.X > 0. ? FVector(P.X,159.,29.2) : FVector(-61.75,579.6,29.2);
        Shape(Item, Sphere, Water, Item.Origin, FVector(12.,11.,1.), .74f);
    }
    else if (K == TEXT("pool"))
    {
        for (int I=0; I<12; ++I) Shape(Item, Sphere, Water, P, FVector(1.2,1.2,1.45), .87f);
        Loop = TEXT("Water"); Gain = .09f;
    }
    else if (K == TEXT("pump")) Loop = TEXT("Pump");
    else if (K == TEXT("tv"))
    {
        Glow(Item, FVector(1069.,-755.,126.), FLinearColor(.49f,.65f,.91f), 67.f*F, 146.f);
        Loop = TEXT("Television"); Gain = .1f;
    }
    else if (K == TEXT("stove"))
    {
        // Keep the spill on the door normal, 25 cm ahead of the flat glass.
        Glow(Item, P + FVector(28.4,28.4,4.), Flame, FireSpillLumens*F, 240.f);
        Loop = TEXT("Fire"); Gain = .27f;
    }
    else if (K == TEXT("hob"))
    {
        for (int I=0; I<4; ++I)
            Shape(Item, Cube, Led, FVector(973.+4.4*I,-83.,90.56), FVector(2.9,.26,.08), 81.f, Heat);
        Loop = TEXT("Hum"); Gain = .055f;
    }
    else if (K == TEXT("hood"))
    {
        Shape(Item, Cube, Led, P + FVector(0.,-.18,0.), FVector(1.,.11,.22), 90.f, Signal);
        Glow(Item, FVector(976.,-61.,148.), FLinearColor(1.f,.86f,.69f), 176.f*F, 134.f);
        Loop = TEXT("Fan"); Gain = .13f;
    }
    else if (K == TEXT("oven"))
    {
        Shape(Item, Cube, Led, P, FVector(4.,.14,.28), 70.f, Heat);
        Glow(Item, P + FVector(0.,-7.,-24.3), Flame, 55.f*F, 52.f);
        Loop = TEXT("Fan"); Gain = .075f;
    }
    else if (K == TEXT("washer") || K == TEXT("dryer") || K == TEXT("dishwasher"))
    {
        Shape(Item, Cube, Led, P, FVector(3.2,.19,.42), 52.f, Signal);
        Loop = K == TEXT("dryer") ? TEXT("Fan") : TEXT("Drum");
        Gain = .15f;
    }
    else if (K == TEXT("boiler"))
    {
        const auto* Home = GetTypedOuter<UBreziHome>();
        // The two control panels now face opposite directions along X.
        const double AlongPanel = Home && Home->GetTechnicalLayout() == 1 ? 1. : -1.;
        for (int I=0; I<4; ++I)
        {
            const double Offset = 1.8*I-2.7;
            const FVector Shift(0.,AlongPanel*Offset,.22*I);
            const FVector Size(.22,.96,.44*(1+I));
            Shape(Item, Cube, Led, P+Shift, Size, 75.f, Signal);
        }
        Loop = TEXT("Hum"); Gain = .1f;
    }
    if (!Loop.IsNone()) Item.Sound = Play(Loop, P, Gain * F);
}

void UBreziHomeEffects::Remove(const FString& Id)
{
    auto* Item = Active.Find(Id);
    if (!Item) return;
    if (auto* Loop = Item->Sound.Get()) Loop->FadeOut(.09f, 0.f);
    if (Item->Light.IsValid()) Item->Light->DestroyComponent();
    for (auto& Part : Item->Meshes) if (Part.IsValid()) Part->DestroyComponent();
    Active.Remove(Id);
}

void UBreziHomeEffects::Apply(const FString& Id, const FString& Kind, const FVector& Position, float Level, bool bSilent)
{
    if (!IsValid(Carrier) || Position.ContainsNaN() || !FMath::IsFinite(Level)) return;
    Level = FMath::Clamp(Level, 0.f, 1.f);
    if (!bSilent && (Level > 0.f || Kind != TEXT("flush")))
    {
        const FName Cue = BreziEffects::Trigger(Kind);
        const double Now = FPlatformTime::Seconds();
        const double* Last = LastTriggered.Find(Cue);
        // A dashboard slider can issue many commands within a single frame,
        // especially for a whole room. Keep one audible motor/relay per gesture.
        const bool Start = !Last || Now - *Last > .13;
        if (!Cue.IsNone() && Start) Play(Cue, Position, .28f, Level > 0.f ? 1.f : .89f);
        LastTriggered.Add(Cue, Now);
    }
    if (Kind == TEXT("light") || Kind == TEXT("blind") || Kind == TEXT("gate") ||
        Kind == TEXT("curtain") || Kind == TEXT("door") || Kind == TEXT("window") ||
        Kind == TEXT("hinged") || Kind == TEXT("slide") || Kind == TEXT("tilt")) return;
    if (Kind == TEXT("pool") && Pool) Pool->SetScalarParameterValue(TEXT("DomJets"), Level);
    if (Kind == TEXT("stove")) SetFire(Level);
    if (Level <= 0.f) { Remove(Id); return; }
    if (Kind == TEXT("tub"))
    {
        FBreziEffectItem& Item = Active.FindOrAdd(Id);
        Item.Level = Level;
        Item.Kind = Kind;
        Item.Origin = Position;
        if (Item.Meshes.IsEmpty()) SpawnDevice(Item, Id);
        if (!Item.Meshes.IsEmpty() && Item.Meshes[0].IsValid())
        {
            // Stop 5.5 cm below the rim. From the drain the water rises
            // through the sculpted bowl instead of appearing above the rim.
            Item.Meshes[0]->SetRelativeLocation(FVector(-123.75,692.1,12.28 + 40.85*Level));
        }
        return;
    }
    Remove(Id);
    FBreziEffectItem& Item = Active.Add(Id);
    Item.Level = Level;
    Item.Kind = Kind;
    Item.Origin = Position;
    SpawnDevice(Item, Id);
    if (Item.Meshes.IsEmpty() && !Item.Light.IsValid() && !Item.Sound.IsValid()) Active.Remove(Id);
}

void UBreziHomeEffects::AnimateWater(FBreziEffectItem& Item)
{
    const float T = Item.Time;
    const auto& K = Item.Kind;
    if (K == TEXT("pool"))
    {
        for (int32 I=0; I<Item.Meshes.Num(); ++I)
            if (auto* Bubble = Item.Meshes[I].Get())
            {
                const double U = FMath::Frac(T*.62 + (I/2)/6.);
                Bubble->SetRelativeLocation(Item.Origin + FVector(3.+92.*U, -104.*(I%2)+3.6*FMath::Sin(T*6.+I), 71.*U*U));
            }
    }
    else if (K == TEXT("flush") && Item.Meshes.Num() && Item.Meshes[0].IsValid())
    {
        const double Height = FMath::Sin(PI*FMath::Min(1.f,T/2.5f));
        Item.Meshes[0]->SetRelativeScale3D(FVector(.12+.053*Height,.11+.054*Height,.01+.021*Height));
        Item.Meshes[0]->SetRelativeLocation(Item.Origin+FVector(0.,0.,Height*3.1));
    }
    else if (K == TEXT("shower") || K == TEXT("faucet"))
    {
        const bool Shower = K == TEXT("shower");
        if (&Item == Active.Find(TEXT("TUB-TAP")) && Item.Meshes.Num() >= 2)
        {
            const auto* Tub = Active.Find(TEXT("TUB"));
            const float Contact = FMath::Max(13.72f, Tub ? 12.35f + 40.85f*Tub->Level : 0.f);
            if (Contact != Item.Floor && Item.Meshes[0].IsValid() && Item.Meshes[1].IsValid())
            {
                Item.Floor = Contact;
                const double Width = .0127*FMath::Sqrt(double(Item.Level));
                const auto& P = Item.Origin;
                Item.Meshes[0]->SetRelativeScale3D(FVector(Width,Width,(P.Z-Contact+.36)*.01));
                Item.Meshes[0]->SetRelativeLocation(FVector(P.X,P.Y,(P.Z+Contact)*.5));
                Item.Meshes[1]->SetRelativeLocation(FVector(P.X,P.Y,Contact));
            }
        }
        for (int32 I=FMath::Max(0,Item.Meshes.Num()-7); I<Item.Meshes.Num(); ++I)
            if (auto* Drop = Item.Meshes[I].Get())
            {
                const double U = FMath::Frac(T*(4.4+.12*(I%7))+I*.618);
                const double Phi = I*2.39+T*1.83;
                const double R = (Shower ? 8. : .43) + U*(Shower ? 7.3 : 3.8);
                Drop->SetRelativeLocation(FVector(Item.Origin.X + FMath::Cos(Phi)*R,
                    Item.Origin.Y + FMath::Sin(Phi)*R, Item.Floor + 19.62*U*(1.-U)));
            }
    }
}

void UBreziHomeEffects::Move(float DeltaSeconds, ABreziPawn* Pawn)
{
    // The pawn keeps its physical pose even with the dashboard open. Pausing
    // navigation must not register as an exit and re-entry into the pool.
    const bool Walking = Pawn && Pawn->IsWalkingMode();
    const bool InWater = Walking && Pawn->IsInPool();
    if (Walking)
    {
        const FVector At = InWater ? Pawn->GetPoolContactCm() : Pawn->GetActorLocation();
        const double Delta = FVector::Dist2D(At, LastPosition);
        if (bWalking && bSwimming == InWater && Delta < 75.) Walked += static_cast<float>(Delta);
        else Walked = 0.f;
        if (InWater != bSwimming)
        {
            LastRipple = InWater ? At : LastPosition;
            RippleAge = 0.f;
            RipplePower = 1.f;
            Play(TEXT("Splash"), LastRipple, .34f);
        }
        if (InWater && Delta > .12)
        {
            LastRipple = At;
            RippleAge = 0.f;
            RipplePower = FMath::Max(.65f,RipplePower);
        }
        if (Walked >= (InWater ? 74.f : 59.f))
        {
            if (InWater) Play(TEXT("Swim"), At, .19f, FMath::FRandRange(.93f,1.08f));
            else if (!Pawn->HasHomePose())
                Play(TEXT("Step"), At - FVector(0.,0.,72.), .24f, FMath::FRandRange(.9f,1.13f));
            Walked = 0.f;
        }
        LastPosition = At;
    }
    bWalking = Walking;
    bSwimming = InWater;
    if (Pool && RippleAge < 2.5f)
    {
        RippleAge += DeltaSeconds;
        RipplePower = FMath::Max(0.f,RipplePower - DeltaSeconds*.4f);
        Pool->SetVectorParameterValue(TEXT("DomRipple"), FLinearColor(
            static_cast<float>(LastRipple.X), static_cast<float>(LastRipple.Y), RipplePower, RippleAge));
    }
}

void UBreziHomeEffects::Tick(float DeltaSeconds, APlayerController* Controller)
{
    if (!IsValid(Carrier) || !Controller || !FMath::IsFinite(DeltaSeconds) || DeltaSeconds <= 0.f) return;
    Move(DeltaSeconds, Cast<ABreziPawn>(Controller->GetPawn()));
    UpdateMusic(DeltaSeconds);
    for (auto& Pair : Active)
    {
        auto& Item = Pair.Value;
        Item.Time += DeltaSeconds;
        if (Item.Kind == TEXT("stove") && Item.Light.IsValid())
        {
            const float X = Item.Time;
            const float Flicker = .93f+.062f*FMath::Sin(X*10.1f)+.039f*FMath::Sin(X*25.8f)+.021f*FMath::Sin(X*32.1f);
            Item.Light->SetIntensity(BreziEffects::FireSpillLumens * Flicker * Item.Level);
        }
        else if (!Item.Meshes.IsEmpty()) AnimateWater(Item);
    }
}

TSharedRef<FJsonObject> UBreziHomeEffects::Readback() const
{
    auto Result = MakeShared<FJsonObject>();
    Result->SetBoolField(TEXT("poolBound"), Pool != nullptr);
    Result->SetBoolField(TEXT("swimming"), bSwimming);
    Result->SetNumberField(TEXT("ripple"), RipplePower);
    Result->SetNumberField(TEXT("fireBindings"), Flames.Num());
    Result->SetNumberField(TEXT("soundCount"), Sounds.Num());
    Result->SetBoolField(TEXT("musicPlaying"), Music && Music->IsPlaying());
    Result->SetNumberField(TEXT("musicVolume"), MusicVolume);
    Result->SetNumberField(TEXT("musicGain"), MusicGain);
    Result->SetNumberField(TEXT("duckSeconds"), DuckSeconds);
    Result->SetBoolField(TEXT("assetsLoaded"), Led && Water && Wet && Cube && Cylinder && Sphere);
    auto States = MakeShared<FJsonObject>();
    for (const auto& Pair : Active)
    {
        auto State = MakeShared<FJsonObject>();
        State->SetNumberField(TEXT("meshes"), Pair.Value.Meshes.Num());
        State->SetNumberField(TEXT("level"), Pair.Value.Level);
        State->SetBoolField(TEXT("playing"), Pair.Value.Sound.IsValid() && Pair.Value.Sound->IsPlaying());
        State->SetBoolField(TEXT("lit"), Pair.Value.Light.IsValid());
        States->SetObjectField(Pair.Key, State);
    }
    Result->SetObjectField(TEXT("active"), States);
    return Result;
}

void UBreziHomeEffects::Shutdown()
{
    TArray<FString> Keys;
    Active.GetKeys(Keys);
    for (const auto& Id : Keys) Remove(Id);
    if (Music)
    {
        Music->Stop();
        Music->DestroyComponent();
        Music = nullptr;
    }
    if (IsValid(Carrier)) Carrier->Destroy();
    Carrier = nullptr;
    Sounds.Reset();
    LastTriggered.Reset();
    Flames.Reset();
    Logs.Reset();
    LitLog = nullptr;
    Pool = nullptr;
}
