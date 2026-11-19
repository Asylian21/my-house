#include "BreziFirewood.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "MeshDescription.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StaticMeshAttributes.h"

namespace
{
using FValues = TArray<TSharedPtr<FJsonValue>>;
const FName FirewoodTag(TEXT("BreziFirewoodRack"));

bool ReadVector(const FValues& Values, FVector& Result)
{
    if (Values.Num() != 3) return false;
    return Values[0]->TryGetNumber(Result.X) && Values[1]->TryGetNumber(Result.Y) &&
           Values[2]->TryGetNumber(Result.Z) && !Result.ContainsNaN();
}

bool ReadPoint(const FJsonObject& Json, const TCHAR* Key, FVector& Result)
{
    const FValues* Values = nullptr;
    return Json.TryGetArrayField(Key, Values) && ReadVector(*Values, Result);
}

UStaticMesh* BuildPart(AActor& Actor, const FJsonObject& Part, UMaterialInterface& BaseMaterial)
{
    const FValues* Points = nullptr;
    const FValues* Indices = nullptr;
    FVector Albedo;
    double Roughness = 0;
    if (!Part.TryGetArrayField(TEXT("verticesCm"), Points) || Points->IsEmpty() ||
        !Part.TryGetArrayField(TEXT("indices"), Indices) || Indices->IsEmpty() || Indices->Num() % 3 ||
        !ReadPoint(Part, TEXT("color"), Albedo) || !Part.TryGetNumberField(TEXT("roughness"), Roughness))
    {
        return nullptr;
    }
    FMeshDescription Mesh;
    FStaticMeshAttributes Attributes(Mesh);
    Attributes.Register();
    auto Positions = Attributes.GetVertexPositions();
    auto Normals = Attributes.GetVertexInstanceNormals();
    auto Tangents = Attributes.GetVertexInstanceTangents();
    auto Signs = Attributes.GetVertexInstanceBinormalSigns();
    auto UVs = Attributes.GetVertexInstanceUVs();
    UVs.SetNumChannels(1);
    TArray<FVertexID> Vertices;
    TArray<FVector3f> SmoothNormals;
    SmoothNormals.SetNumZeroed(Points->Num());
    for (const auto& Point : *Points)
    {
        const FValues* Coordinates = nullptr;
        FVector V;
        if (!Point->TryGetArray(Coordinates) || !ReadVector(*Coordinates, V)) return nullptr;
        const FVertexID Vertex = Mesh.CreateVertex();
        Positions[Vertex] = FVector3f(V);
        Vertices.Add(Vertex);
    }
    TArray<int32> Corners;
    Corners.Reserve(Indices->Num());
    for (const auto& Index : *Indices)
    {
        int32 Corner;
        if (!Index->TryGetNumber(Corner) || !Vertices.IsValidIndex(Corner)) return nullptr;
        Corners.Add(Corner);
    }
    for (int32 I = 0; I < Corners.Num(); I += 3)
    {
        const int32 A = Corners[I], B = Corners[I+1], C = Corners[I+2];
        const FVector3f Face = FVector3f::CrossProduct(
            Positions[Vertices[C]] - Positions[Vertices[A]], Positions[Vertices[B]] - Positions[Vertices[A]]);
        SmoothNormals[A] += Face;
        SmoothNormals[B] += Face;
        SmoothNormals[C] += Face;
    }
    const FPolygonGroupID Group = Mesh.CreatePolygonGroup();
    const FName SlotName(TEXT("FirewoodFinish"));
    Attributes.GetPolygonGroupMaterialSlotNames()[Group] = SlotName;
    TArray<FVertexInstanceID> Instances;
    for (int32 I = 0; I < Vertices.Num(); ++I)
    {
        const FVertexInstanceID Instance = Mesh.CreateVertexInstance(Vertices[I]);
        const FVector3f N = SmoothNormals[I].GetSafeNormal();
        const FVector3f Axis = FMath::Abs(N.Z) < .9f ? FVector3f::UpVector : FVector3f::RightVector;
        Normals[Instance] = N;
        Tangents[Instance] = FVector3f::CrossProduct(Axis, N).GetSafeNormal();
        Signs[Instance] = 1;
        const FVector3f P = Positions[Vertices[I]];
        UVs.Set(Instance, 0, FVector2f(P.X, P.Y) * .01f);
        Instances.Add(Instance);
    }
    for (int32 I = 0; I < Corners.Num(); I += 3)
    {
        const FVertexInstanceID Triangle[] = {Instances[Corners[I]], Instances[Corners[I+1]], Instances[Corners[I+2]]};
        Mesh.CreateTriangle(Group, Triangle);
    }
    UMaterialInstanceDynamic* Material = UMaterialInstanceDynamic::Create(&BaseMaterial, &Actor);
    Material->SetVectorParameterValue(TEXT("Color"), FLinearColor(Albedo.X, Albedo.Y, Albedo.Z));
    Material->SetScalarParameterValue(TEXT("Roughness"), Roughness);
    UStaticMesh* Result = NewObject<UStaticMesh>(&Actor, NAME_None, RF_Transient);
    Result->GetStaticMaterials().Emplace(Material, SlotName);
    UStaticMesh::FBuildMeshDescriptionsParams Params;
    Params.bFastBuild = true;
    Params.bCommitMeshDescription = false;
    Params.bMarkPackageDirty = false;
    return Result->BuildFromMeshDescriptions({&Mesh}, Params) ? Result : nullptr;
}
}

void AddBreziFirewoodRack(UWorld& World)
{
    for (TActorIterator<AActor> It(&World); It; ++It)
    {
        if (It->ActorHasTag(FirewoodTag)) return;
    }
    const FString Path = FPaths::ProjectContentDir() / TEXT("Data/firewood.json");
    FString Source;
    if (!FFileHelper::LoadFileToString(Source, *Path))
    {
        return;
    }
    TSharedPtr<FJsonObject> Data;
    if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Source), Data) || !Data.IsValid()) return;
    FString Id;
    FVector Origin, Center, Size;
    double Yaw;
    const FValues* Parts = nullptr;
    const TSharedPtr<FJsonObject>* Hull = nullptr;
    if (!Data->TryGetStringField(TEXT("rackId"), Id) || Id != TEXT("SITE-FIREWOOD-RACK") ||
        !ReadPoint(*Data, TEXT("origin"), Origin) || !Data->TryGetArrayField(TEXT("parts"), Parts) || Parts->IsEmpty() ||
        !Data->TryGetObjectField(TEXT("hull"), Hull) || !ReadPoint(**Hull, TEXT("center"), Center) ||
        !ReadPoint(**Hull, TEXT("size"), Size) || Size.GetMin() <= 0 || !(*Hull)->TryGetNumberField(TEXT("yaw"), Yaw)) return;
    UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr,
        TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    if (!Base) return;
    FActorSpawnParameters Spawn;
    Spawn.ObjectFlags |= RF_Transient;
    AActor* Actor = World.SpawnActor<AActor>(Spawn);
    if (!Actor) return;
    Actor->Tags.Add(FirewoodTag);
    USceneComponent* Root = NewObject<USceneComponent>(Actor);
    Root->SetMobility(EComponentMobility::Movable);
    Actor->SetRootComponent(Root);
    Actor->AddInstanceComponent(Root);
    Root->SetWorldLocation(Origin);
    Root->RegisterComponent();
    for (const auto& PartValue : *Parts)
    {
        const TSharedPtr<FJsonObject>* Part = nullptr;
        UStaticMesh* Mesh = PartValue->TryGetObject(Part) ? BuildPart(*Actor, **Part, *Base) : nullptr;
        if (!Mesh)
        {
            Actor->Destroy();
            return;
        }
        UStaticMeshComponent* Component = NewObject<UStaticMeshComponent>(Actor);
        Component->SetupAttachment(Root);
        Component->SetStaticMesh(Mesh);
        Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Component->SetCanEverAffectNavigation(false);
        Actor->AddInstanceComponent(Component);
        Component->RegisterComponent();
    }
    UBoxComponent* Collider = NewObject<UBoxComponent>(Actor);
    Collider->SetupAttachment(Root);
    Collider->SetBoxExtent(Size / 2);
    Collider->SetRelativeLocationAndRotation(Center - Origin, FRotator(0, Yaw, 0));
    Collider->SetCanEverAffectNavigation(false);
    Collider->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
    Collider->SetCollisionObjectType(ECC_WorldStatic);
    Collider->SetCollisionResponseToAllChannels(ECR_Ignore);
    Collider->SetCollisionResponseToChannel(ECC_Pawn, ECR_Block);
    Collider->SetGenerateOverlapEvents(false);
    Collider->CanCharacterStepUpOn = ECB_No;
    Actor->AddInstanceComponent(Collider);
    Collider->RegisterComponent();
}

UPrimitiveComponent* FindBreziFirewoodHull(UWorld& World)
{
    for (TActorIterator<AActor> It(&World); It; ++It)
    {
        if (!It->ActorHasTag(FirewoodTag)) continue;
        TInlineComponentArray<UPrimitiveComponent*> Components;
        It->GetComponents(Components);
        for (UPrimitiveComponent* Component : Components)
        {
            if (Component->GetCollisionEnabled() == ECollisionEnabled::QueryOnly
                && Component->GetCollisionResponseToChannel(ECC_Pawn) == ECR_Block)
            {
                return Component;
            }
        }
    }
    return nullptr;
}
