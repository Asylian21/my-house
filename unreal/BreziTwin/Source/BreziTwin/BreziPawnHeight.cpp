#include "BreziPawn.h"
#include "BreziCharacterMovementComponent.h"
#include "Camera/CameraComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/CapsuleComponent.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "Misc/CommandLine.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"

#define LOCTEXT_NAMESPACE "BreziAvatarHeight"

namespace
{
    const TCHAR* Section = TEXT("Brezi.AvatarHeight");
    FString PreferencePath() { return FPaths::Combine(FPaths::GeneratedConfigDir(), TEXT("BreziAvatarHeight.ini")); }
}

void ABreziPawn::LoadAvatarHeight()
{
    FConfigFile File;
    File.Read(PreferencePath());
    int32 SavedMode = 0;
    double CustomCm = BreziAvatarHeight::DefaultCustomHeightCm;
    FString SavedModeText, CustomText;
    if (File.GetString(Section, TEXT("ModeV1"), SavedModeText)
        && (SavedModeText == TEXT("0") || SavedModeText == TEXT("1") || SavedModeText == TEXT("2")))
        LexTryParseString(SavedMode, *SavedModeText);
    if (File.GetString(Section, TEXT("CustomCmV1"), CustomText) && CustomText.IsNumeric())
        LexTryParseString(CustomCm, *CustomText);
    if (!BreziAvatarHeight::IsValidHeight(CustomCm)) CustomCm = BreziAvatarHeight::DefaultCustomHeightCm;
    auto Mode = BreziAvatarHeight::NormalizeMode(static_cast<BreziAvatarHeight::Mode>(SavedMode));
    // Explicit capture/QA overrides are session-only and never rewrite a preference.
    double RequestedCm;
    if (FParse::Value(FCommandLine::Get(), TEXT("BreziAvatarHeight="), RequestedCm)
        && BreziAvatarHeight::IsValidHeight(RequestedCm))
    {
        CustomCm = RequestedCm;
        Mode = RequestedCm == 198 ? BreziAvatarHeight::Mode::Tall198
            : RequestedCm == 161 ? BreziAvatarHeight::Mode::Short161 : BreziAvatarHeight::Mode::Custom;
    }
    SetAvatarHeight(Mode, CustomCm, false);
}

bool ABreziPawn::SaveAvatarHeight()
{
    const FString Path = PreferencePath();
    FConfigFile File;
    File.SetString(Section, TEXT("ModeV1"), *FString::FromInt(static_cast<int32>(AvatarHeightMode)));
    File.SetDouble(Section, TEXT("CustomCmV1"), CustomAvatarHeightCm);
    if (!IFileManager::Get().MakeDirectory(*FPaths::GetPath(Path), true) || !File.Write(Path)) return false;
    FConfigFile Disk;
    Disk.Read(Path);
    int32 Mode = -1;
    double Custom = 0;
    return Disk.GetInt(Section, TEXT("ModeV1"), Mode) && Mode == static_cast<int32>(AvatarHeightMode)
        && Disk.GetDouble(Section, TEXT("CustomCmV1"), Custom)
        && FMath::IsNearlyEqual(Custom, CustomAvatarHeightCm, 0.001);
}

bool ABreziPawn::SetAvatarHeight(BreziAvatarHeight::Mode Mode, double CustomCm, bool bSave)
{
    using namespace BreziAvatarHeight;
    if (HasHomePose())
    {
        AvatarHeightMessage = LOCTEXT("LeavePoseFirst", "Výšku môžete zmeniť po návrate k chôdzi.");
        return false;
    }
    if (!bWalkingContractLoaded || !IsValidHeight(CustomCm))
    {
        AvatarHeightMessage = LOCTEXT("Invalid", "Zadajte výšku od 100 do 230 cm.");
        return false;
    }
    Mode = NormalizeMode(Mode);
    const Dimensions Size = Resolve(Mode, CustomCm);
    const double OldHalf = WalkingContract.CapsuleHalfHeightCm;
    const FVector OldCenter = GetActorLocation();
    FVector NewCenter = OldCenter;
    FFindFloorResult Floor;
    if (IsWalkingMode())
    {
        if (!WalkingMovement()->IsMovingOnGround() || !WalkingMovement()->CurrentFloor.IsWalkableFloor())
        {
            AvatarHeightMessage = LOCTEXT("GroundFirst", "Výšku zmeňte, keď postava stojí na podlahe.");
            return false;
        }
        NewCenter.Z += Size.CapsuleHalfHeightCm - OldHalf;
        FCollisionQueryParams Params(SCENE_QUERY_STAT(BreziHeightClearance), false, this);
        if (GetWorld()->OverlapBlockingTestByChannel(NewCenter, FQuat::Identity, ECC_Pawn,
            FCollisionShape::MakeCapsule(WalkingContract.CapsuleRadiusCm, Size.CapsuleHalfHeightCm), Params))
        {
            AvatarHeightMessage = LOCTEXT("Blocked", "Na túto výšku tu nie je dosť miesta. Presuňte sa na voľnú podlahu.");
            return false;
        }
        // Probe using the proposed body before committing any preference or moving the feet.
        GetCapsuleComponent()->SetCapsuleSize(WalkingContract.CapsuleRadiusCm, Size.CapsuleHalfHeightCm, false);
        const bool bSupported = WalkingMovement()->ProbeSupport(NewCenter,
            UCharacterMovementComponent::MAX_FLOOR_DIST + WalkingContract.ProbeHeadroomCm, Floor);
        GetCapsuleComponent()->SetCapsuleSize(WalkingContract.CapsuleRadiusCm, OldHalf, false);
        if (!bSupported)
        {
            AvatarHeightMessage = LOCTEXT("NoSupport", "Výšku sa tu nepodarilo bezpečne zmeniť. Presuňte sa na rovnú podlahu.");
            return false;
        }
    }
    ClearMovementInput();
    AvatarHeightMode = Mode;
    CustomAvatarHeightCm = CustomCm;
    WalkingContract.EyeHeightCm = Size.EyeHeightCm;
    WalkingContract.CapsuleHalfHeightCm = Size.CapsuleHalfHeightCm;
    GetCapsuleComponent()->SetCapsuleSize(WalkingContract.CapsuleRadiusCm, Size.CapsuleHalfHeightCm, false);
    if (IsWalkingMode())
    {
        SetActorLocation(NewCenter, false, nullptr, ETeleportType::TeleportPhysics);
        WalkingMovement()->AdoptValidatedFloor(Floor);
    }
    ResizeAvatarMesh();
    GroundedEyeSamples = UnsupportedEyeSamples = 0;
    MinMeasuredEyeHeight = TNumericLimits<double>::Max();
    MaxMeasuredEyeHeight = -TNumericLimits<double>::Max();
    MaxEyeHeightError = LastMeasuredEyeHeight = 0;
    UpdateWalkingCamera(0);
    if (IsWalkingMode())
        if (APlayerController* PC = Cast<APlayerController>(GetController()); PC && PC->PlayerCameraManager)
            PC->PlayerCameraManager->SetGameCameraCutThisFrame();
    const bool bSaved = !bSave || SaveAvatarHeight();
    AvatarHeightMessage = bSaved ? FText::GetEmpty()
        : LOCTEXT("SaveFailed", "Výška platí teraz, ale nepodarilo sa ju uložiť na ďalšie spustenie.");
    UE_LOG(LogTemp, Display, TEXT("BreziAvatarHeight mode=%d bodyCm=%.3f eyeCm=%.3f halfCm=%.3f customCm=%.3f persisted=%d walking=%d feetDeltaCm=%.6f"),
        static_cast<int32>(Mode), Size.BodyHeightCm, Size.EyeHeightCm, Size.CapsuleHalfHeightCm, CustomCm,
        bSave && bSaved, IsWalkingMode(), IsWalkingMode() ? (NewCenter.Z - Size.CapsuleHalfHeightCm) - (OldCenter.Z - OldHalf) : 0.0);
    return true;
}

#undef LOCTEXT_NAMESPACE
