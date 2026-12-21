#include "BreziHome.h"
#include "BreziHomePolicy.h"
#include "BreziHomeEffects.h"
#include "BreziAtmosphere.h"
#include "BreziDoors.h"
#include "BreziPawn.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/SecureHash.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

namespace BreziHomeScenes
{
    constexpr int32 SceneVersion = 2;
    struct FWeather
    {
        int32 Mode = 0;
        float Strength = .65f;
    };

    bool ReadWeather(const FJsonObject& Object, FWeather& Out)
    {
        // Slots written before weather existed always start clear. New slots
        // must contain both values, including the remembered clear-sky strength.
        double Version, Mode, Strength;
        if (!Object.HasTypedField<EJson::Number>(TEXT("version")) ||
            !Object.TryGetNumberField(TEXT("version"),Version)) return false;
        if (Version == 1.)
        {
            if (Object.HasField(TEXT("weatherMode")) || Object.HasField(TEXT("weatherStrength"))) return false;
            Out = FWeather{};
            return true;
        }
        if (Version != SceneVersion ||
            !Object.HasTypedField<EJson::Number>(TEXT("weatherMode")) ||
            !Object.HasTypedField<EJson::Number>(TEXT("weatherStrength")) ||
            !Object.TryGetNumberField(TEXT("weatherMode"),Mode) ||
            !Object.TryGetNumberField(TEXT("weatherStrength"),Strength) ||
            !(Mode >= 0. && Mode <= 5. && Mode == int32(Mode)) ||
            !(Strength >= 0. && Strength <= 1.)) return false;
        Out = {int32(Mode),float(Strength)};
        return true;
    }

    FString Folder() { return FPaths::ProjectSavedDir() / TEXT("DomScenes"); }
    FString Filename(const FString& Name)
    {
        const FTCHARToUTF8 Bytes(*Name.ToLower());
        return FMD5::HashBytes(reinterpret_cast<const uint8*>(Bytes.Get()), Bytes.Length()) + TEXT(".json");
    }
    bool ValidName(const FString& Name)
    {
        return !Name.IsEmpty() && Name.Len()<=80 && !Name.Contains(TEXT("\n")) && !Name.Contains(TEXT("\r"));
    }

    TSharedPtr<FJsonObject> Read(const FString& File)
    {
        const FString Path = Folder() / File;
        const int64 Size = IFileManager::Get().FileSize(*Path);
        if (Size < 2 || Size > 1024*1024) return nullptr;
        TSharedPtr<FJsonObject> Object;
        FString Text, Name, Design;
        FWeather Weather;
        if (!FFileHelper::LoadFileToString(Text,*Path)
            || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Object) || !Object
            || !ReadWeather(*Object,Weather)
            || !Object->TryGetStringField(TEXT("design"),Design) || Design != TEXT("C/B/B")
            || !Object->TryGetStringField(TEXT("name"),Name) || !ValidName(Name)
            || Filename(Name) != File) return nullptr;
        return Object;
    }

    bool IsSceneItem(const FBreziHomeItem& Item, const FBreziHomeState& S)
    {
        return !S.bPose && Item.Id!=TEXT("K1-CLEANOUT") && Item.Kind!=TEXT("garage") && Item.Kind!=TEXT("flush");
    }
}

TArray<FString> UBreziHome::SavedNames() const
{
    using namespace BreziHomeScenes;
    TArray<FString> Files, Names;
    IFileManager::Get().FindFiles(Files,*(Folder()/TEXT("*.json")),true,false);
    for (const auto& File : Files)
        if (const auto Object = Read(File)) Names.Add(Object->GetStringField(TEXT("name")));
    Names.Sort();
    return Names;
}

bool UBreziHome::Save(const FString& Name)
{
    using namespace BreziHomeScenes;
    const auto Title = Name.TrimStartAndEnd();
    if (!ValidName(Title) || !Sky() || !Doors()) return false;
    auto Object = MakeShared<FJsonObject>();
    Object->SetStringField(TEXT("name"), Title);
    Object->SetNumberField(TEXT("version"), SceneVersion);
    Object->SetStringField(TEXT("design"), TEXT("C/B/B"));
    Object->SetNumberField(TEXT("hour"), Sky()->GetRequestedHour());
    Object->SetNumberField(TEXT("weatherMode"), Sky()->GetWeatherMode());
    Object->SetNumberField(TEXT("weatherStrength"), Sky()->GetWeatherStrength());
    FWeather Weather;
    if (!ReadWeather(*Object,Weather)) return false;
    auto Values = MakeShared<FJsonObject>();
    for (int32 I=0; I<Items.Num(); ++I)
        if (IsSceneItem(Items[I],State[I])) Values->SetNumberField(Items[I].Id, State[I].Level);
    Object->SetObjectField(TEXT("settings"),Values);
    auto Panels = MakeShared<FJsonObject>();
    for (const auto& Id : Doors()->ListDoorIds()) Panels->SetBoolField(Id, Doors()->GetOpenTarget(Id));
    Object->SetObjectField(TEXT("doors"),Panels);
    FString Text;
    const FString Path = Folder()/Filename(Title);
    const FString Temp = Path + TEXT(".tmp");
    if (!FJsonSerializer::Serialize(Object,TJsonWriterFactory<>::Create(&Text))
        || !IFileManager::Get().MakeDirectory(*Folder(),true)
        || !FFileHelper::SaveStringToFile(Text,*Temp,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM)
        || !IFileManager::Get().Move(*Path,*Temp,true,true)) return false;
    return Read(Filename(Title)).IsValid();
}

bool UBreziHome::Restore(const TSharedPtr<FJsonObject>& Record)
{
    if (!Sky() || !Doors()) return false;
    const auto DoorIds = Doors()->ListDoorIds();
    double Hour = 16.5;
    BreziHomeScenes::FWeather Weather;
    const TSharedPtr<FJsonObject>* Settings = nullptr;
    const TSharedPtr<FJsonObject>* Panels = nullptr;
    if (Record && (!BreziHomeScenes::ReadWeather(*Record,Weather)
        || !Record->TryGetNumberField(TEXT("hour"),Hour) || !(Hour >= 0. && Hour <= 24.)
        || !Record->TryGetObjectField(TEXT("settings"),Settings)
        || !Record->TryGetObjectField(TEXT("doors"),Panels))) return false;

    // Validate the entire scene before altering the first light, shutter or door.
    TArray<float> NewLevels;
    TSet<FName> Occupied;
    TArray<FString> Open;
    for (const auto& Id : DoorIds)
    {
        bool bOpen = false;
        if (Panels && !(*Panels)->TryGetBoolField(Id,bOpen)) return false;
        if (bOpen) Open.Add(Id);
    }
    for (int32 I=0; I<Items.Num(); ++I)
    {
        double Value = State[I].Initial;
        if (Settings && BreziHomeScenes::IsSceneItem(Items[I],State[I])
            && (!(*Settings)->TryGetNumberField(Items[I].Id,Value)
            || !BreziHomePolicy::ValidLevel(Value,Items[I].Kind==TEXT("light")))) return false;
        if (Value>0 && !State[I].SharedTrack.IsNone())
        {
            if (Occupied.Contains(State[I].SharedTrack)) return false;
            Occupied.Add(State[I].SharedTrack);
        }
        NewLevels.Add(float(Value));
    }
    const auto IsOn = [&](const TCHAR* Id)
    {
        const int32* Found = Index.Find(Id);
        return Found && NewLevels[*Found] > 0;
    };
    if ((IsOn(TEXT("WASHER")) && Open.Contains(TEXT("BATH-105-WASHER-DOOR")))
        || (IsOn(TEXT("DRYER")) && Open.Contains(TEXT("BATH-105-DRYER-DOOR")))
        || (IsOn(TEXT("OVEN")) && IsOn(TEXT("KITCHEN-OVEN")))
        || (IsOn(TEXT("DISHWASHER")) && IsOn(TEXT("KITCHEN-DISHWASHER")))) return false;
    for (int32 I=0; I<Items.Num(); ++I)
        if (Items[I].Kind==TEXT("window") && NewLevels[I]>0 && State[I].Tilt!=INDEX_NONE && NewLevels[State[I].Tilt]>0)
            return false;

    for (int32 I=0; I<Items.Num(); ++I)
        if (NewLevels[I]>0)
            for (const int32 J : State[I].Clearance)
                if (NewLevels[J]>0) return false;

    TGuardValue<bool> Guard(bRestoring,true);
    if (HasExit()) Player->ResetHomePose();
    Active.Reset();
    bDraining = false;
    Sky()->SetWeather(Weather.Mode,Weather.Strength);
    Sky()->SetHour(Hour,false);
    bool bSuccess = true;
    for (int32 I=0; I<Items.Num(); ++I)
    {
        const auto& Item = Items[I];
        // Keep the complete saved key set for older slots and either layout.
        // A shutter absent from this layout must not move on load or reset.
        if (!State[I].bAvailable || State[I].bPose || Item.Kind == TEXT("garage")) continue;
        if (State[I].Level == NewLevels[I] && State[I].Parts.IsEmpty() && State[I].Parent==INDEX_NONE
            && Item.Id != TEXT("TUB-TAP") && State[I].Timer <= 0) continue;
        bSuccess &= ApplyState(I,NewLevels[I]);
    }
    for (const auto& Id : DoorIds) bSuccess &= Doors()->SetOpen(Id, Open.Contains(Id));
    return bSuccess;
}

bool UBreziHome::Load(const FString& Name)
{
    const auto Title = Name.TrimStartAndEnd();
    if (!BreziHomeScenes::ValidName(Title)) return false;
    const auto Object = BreziHomeScenes::Read(BreziHomeScenes::Filename(Title));
    return Object && Restore(Object);
}

bool UBreziHome::Reset()
{
    // Respect the stove's collision guard before resetting other devices.
    if (HasChimneyVariants() && !SetChimneyVariant(MainChimneyVariant)) return false;
    return Restore(nullptr);
}

TSharedRef<FJsonObject> UBreziHome::GetDiagnostics() const
{
    auto Result = MakeShared<FJsonObject>();
    Result->SetBoolField(TEXT("ready"), Scene.IsValid() && !Items.IsEmpty());
    Result->SetNumberField(TEXT("chimneyVariant"),GetChimneyVariant());
    Result->SetBoolField(TEXT("verticalFlueVisible"),IsChimneyVisible(0));
    Result->SetBoolField(TEXT("masonryStackVisible"),IsChimneyVisible(1));
    Result->SetNumberField(TEXT("technicalLayout"),GetTechnicalLayout());
    Result->SetNumberField(TEXT("technicalLayoutCount"),GetTechnicalLayoutCount());
    Result->SetStringField(TEXT("selected"), GetTargetId());
    Result->SetNumberField(TEXT("count"),Items.Num());
    Result->SetNumberField(TEXT("animating"),Active.Num());
    Result->SetBoolField(TEXT("draining"),bDraining);
    TArray<TSharedPtr<FJsonValue>> Rows, Errors;
    for (const auto& Error : Problems) Errors.Add(MakeShared<FJsonValueString>(Error));
    Result->SetArrayField(TEXT("errors"),Errors);
    for (int32 I=0; I<Items.Num(); ++I)
    {
        const auto& Item = Items[I];
        const auto& S = State[I];
        auto Row = MakeShared<FJsonObject>();
        Row->SetStringField(TEXT("id"), Item.Id);
        Row->SetStringField(TEXT("kind"), Item.Kind);
        Row->SetStringField(TEXT("group"), Item.Group);
        Row->SetStringField(TEXT("label"), Item.Label);
        Row->SetBoolField(TEXT("remote"), Item.bRemote);
        Row->SetBoolField(TEXT("available"), S.bAvailable);
        Row->SetBoolField(TEXT("blocked"), S.bBlocked);
        Row->SetNumberField(TEXT("parts"), S.Parts.Num());
        Row->SetNumberField(TEXT("level"), GetLevel(Item.Id));
        Row->SetNumberField(TEXT("progress"), S.Parts.IsEmpty() && S.Parent==INDEX_NONE ? GetLevel(Item.Id) : S.Actual);
        Row->SetNumberField(TEXT("secondsRemaining"), S.Timer);
        Row->SetArrayField(TEXT("pointCm"), {MakeShared<FJsonValueNumber>(S.Point.X),
            MakeShared<FJsonValueNumber>(S.Point.Y),MakeShared<FJsonValueNumber>(S.Point.Z)});
        Rows.Add(MakeShared<FJsonValueObject>(Row));
    }
    Result->SetArrayField(TEXT("items"),Rows);
    if (Effects) Result->SetObjectField(TEXT("effects"),Effects->Readback());
    if (Sky()) Result->SetObjectField(TEXT("atmosphere"),Sky()->Readback());
    return Result;
}
