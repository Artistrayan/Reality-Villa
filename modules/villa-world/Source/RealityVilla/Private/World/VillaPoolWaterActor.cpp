#include "World/VillaPoolWaterActor.h"
#include "ProceduralMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"

AVillaPoolWaterActor::AVillaPoolWaterActor()
{
	PrimaryActorTick.bCanEverTick = true;
	bReplicates = false;

	PoolRoot = CreateDefaultSubobject<USceneComponent>(TEXT("PoolRoot"));
	RootComponent = PoolRoot;

	BasinMesh = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("BasinMesh"));
	BasinMesh->SetupAttachment(PoolRoot);
	BasinMesh->bUseComplexAsSimpleCollision = true;
	BasinMesh->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	BasinMesh->SetCollisionProfileName(TEXT("BlockAll"));

	StepsMesh = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("StepsMesh"));
	StepsMesh->SetupAttachment(PoolRoot);
	StepsMesh->bUseComplexAsSimpleCollision = true;
	StepsMesh->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	StepsMesh->SetCollisionProfileName(TEXT("BlockAll"));

	WaterSurfaceMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("WaterSurfaceMesh"));
	WaterSurfaceMesh->SetupAttachment(PoolRoot);
	WaterSurfaceMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	UnderwaterLightA = CreateDefaultSubobject<UPointLightComponent>(TEXT("UnderwaterLightA"));
	UnderwaterLightA->SetupAttachment(PoolRoot);
	UnderwaterLightA->SetLightColor(FLinearColor(0.18f, 0.78f, 0.96f, 1.0f));
	UnderwaterLightA->SetIntensity(2200.0f);
	UnderwaterLightA->SetAttenuationRadius(650.0f);
	UnderwaterLightA->SetCastShadows(false);

	UnderwaterLightB = CreateDefaultSubobject<UPointLightComponent>(TEXT("UnderwaterLightB"));
	UnderwaterLightB->SetupAttachment(PoolRoot);
	UnderwaterLightB->SetLightColor(FLinearColor(0.18f, 0.78f, 0.96f, 1.0f));
	UnderwaterLightB->SetIntensity(2200.0f);
	UnderwaterLightB->SetAttenuationRadius(650.0f);
	UnderwaterLightB->SetCastShadows(false);
}

void AVillaPoolWaterActor::BeginPlay()
{
	Super::BeginPlay();
	if (!bPoolBuilt)
	{
		BuildPoolGeometry();
	}
}

void AVillaPoolWaterActor::ConfigurePool(float InLengthXCm, float InWidthYCm, float InDepthCm)
{
	LengthXCm = FMath::Max(300.0f, InLengthXCm);
	WidthYCm = FMath::Max(300.0f, InWidthYCm);
	DepthCm = FMath::Clamp(InDepthCm, 80.0f, 240.0f);
	BuildPoolGeometry();
}

void AVillaPoolWaterActor::AppendQuad(
	TArray<FVector>& Verts,
	TArray<int32>& Tris,
	TArray<FVector>& Normals,
	TArray<FVector2D>& UVs,
	const FVector& A,
	const FVector& B,
	const FVector& C,
	const FVector& D,
	const FVector& Normal,
	float UVScale)
{
	const int32 BaseIdx = Verts.Num();
	Verts.Add(A);
	Verts.Add(B);
	Verts.Add(C);
	Verts.Add(D);

	for (int32 i = 0; i < 4; ++i)
	{
		Normals.Add(Normal);
	}

	const float Width = (B - A).Size() * UVScale;
	const float Height = (D - A).Size() * UVScale;
	UVs.Add(FVector2D(0.0f, 0.0f));
	UVs.Add(FVector2D(Width, 0.0f));
	UVs.Add(FVector2D(Width, Height));
	UVs.Add(FVector2D(0.0f, Height));

	Tris.Add(BaseIdx + 0);
	Tris.Add(BaseIdx + 1);
	Tris.Add(BaseIdx + 2);
	Tris.Add(BaseIdx + 0);
	Tris.Add(BaseIdx + 2);
	Tris.Add(BaseIdx + 3);
}

void AVillaPoolWaterActor::BuildPoolGeometry()
{
	bPoolBuilt = true;

	const float HalfX = LengthXCm * 0.5f;
	const float HalfY = WidthYCm * 0.5f;
	const float FloorZ = -DepthCm;
	const float TopZ = -2.0f;

	TArray<FVector> Verts;
	TArray<int32> Tris;
	TArray<FVector> Normals;
	TArray<FVector2D> UVs;

	// Basin bottom floor (normal +Z)
	AppendQuad(
		Verts, Tris, Normals, UVs,
		FVector(-HalfX, -HalfY, FloorZ),
		FVector(HalfX, -HalfY, FloorZ),
		FVector(HalfX, HalfY, FloorZ),
		FVector(-HalfX, HalfY, FloorZ),
		FVector::UpVector);

	// West wall (-HalfX, normal +X)
	AppendQuad(
		Verts, Tris, Normals, UVs,
		FVector(-HalfX, HalfY, FloorZ),
		FVector(-HalfX, -HalfY, FloorZ),
		FVector(-HalfX, -HalfY, TopZ),
		FVector(-HalfX, HalfY, TopZ),
		FVector::ForwardVector);

	// East wall (+HalfX, normal -X)
	AppendQuad(
		Verts, Tris, Normals, UVs,
		FVector(HalfX, -HalfY, FloorZ),
		FVector(HalfX, HalfY, FloorZ),
		FVector(HalfX, HalfY, TopZ),
		FVector(HalfX, -HalfY, TopZ),
		-FVector::ForwardVector);

	// South wall (-HalfY, normal +Y)
	AppendQuad(
		Verts, Tris, Normals, UVs,
		FVector(-HalfX, -HalfY, FloorZ),
		FVector(HalfX, -HalfY, FloorZ),
		FVector(HalfX, -HalfY, TopZ),
		FVector(-HalfX, -HalfY, TopZ),
		FVector::RightVector);

	// North wall (+HalfY, normal -Y)
	AppendQuad(
		Verts, Tris, Normals, UVs,
		FVector(HalfX, HalfY, FloorZ),
		FVector(-HalfX, HalfY, FloorZ),
		FVector(-HalfX, HalfY, TopZ),
		FVector(HalfX, HalfY, TopZ),
		-FVector::RightVector);

	BasinMesh->CreateMeshSection(0, Verts, Tris, Normals, UVs, TArray<FColor>(), TArray<FProcMeshTangent>(), true);

	// Entry steps on the west shallow side so player can walk down into the basin and back out cleanly
	TArray<FVector> StepVerts;
	TArray<int32> StepTris;
	TArray<FVector> StepNorms;
	TArray<FVector2D> StepUVs;

	const int32 NumSteps = 4;
	const float StepRunX = 55.0f;
	const float StepDropZ = (TopZ - FloorZ) / static_cast<float>(NumSteps + 1);
	const float StepMinY = -160.0f;
	const float StepMaxY = 160.0f;

	for (int32 s = 0; s < NumSteps; ++s)
	{
		const float X0 = -HalfX + s * StepRunX;
		const float X1 = X0 + StepRunX;
		const float ZTop = TopZ - (s + 1) * StepDropZ;

		AppendQuad(
			StepVerts, StepTris, StepNorms, StepUVs,
			FVector(X0, StepMinY, ZTop),
			FVector(X1, StepMinY, ZTop),
			FVector(X1, StepMaxY, ZTop),
			FVector(X0, StepMaxY, ZTop),
			FVector::UpVector);

		AppendQuad(
			StepVerts, StepTris, StepNorms, StepUVs,
			FVector(X1, StepMinY, FloorZ),
			FVector(X1, StepMaxY, FloorZ),
			FVector(X1, StepMaxY, ZTop),
			FVector(X1, StepMinY, ZTop),
			FVector::ForwardVector);
	}
	StepsMesh->CreateMeshSection(0, StepVerts, StepTris, StepNorms, StepUVs, TArray<FColor>(), TArray<FProcMeshTangent>(), true);

	UMaterialInterface* BaseMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	if (BaseMat)
	{
		if (UMaterialInstanceDynamic* TileDyn = UMaterialInstanceDynamic::Create(BaseMat, this))
		{
			TileDyn->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.11f, 0.34f, 0.44f, 1.0f));
			TileDyn->SetVectorParameterValue(TEXT("BaseColor"), FLinearColor(0.11f, 0.34f, 0.44f, 1.0f));
			BasinMesh->SetMaterial(0, TileDyn);
			StepsMesh->SetMaterial(0, TileDyn);
		}
	}

	// Water surface plane positioned 14cm below coping top
	if (WaterSurfaceMesh)
	{
		if (UStaticMesh* PlaneMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Plane.Plane")))
		{
			WaterSurfaceMesh->SetStaticMesh(PlaneMesh);
		}
		WaterSurfaceMesh->SetRelativeLocation(FVector(0.0f, 0.0f, TopZ - 14.0f));
		WaterSurfaceMesh->SetRelativeScale3D(FVector(LengthXCm / 100.0f, WidthYCm / 100.0f, 1.0f));

		UMaterialInterface* WaterMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Materials/M_VillaWater.M_VillaWater"));
		if (!WaterMat)
		{
			WaterMat = BaseMat;
		}
		if (WaterMat)
		{
			if (UMaterialInstanceDynamic* WaterDyn = UMaterialInstanceDynamic::Create(WaterMat, this))
			{
				WaterDyn->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.06f, 0.56f, 0.68f, 0.68f));
				WaterDyn->SetVectorParameterValue(TEXT("BaseColor"), FLinearColor(0.06f, 0.56f, 0.68f, 0.68f));
				WaterDyn->SetScalarParameterValue(TEXT("Opacity"), 0.68f);
				WaterDyn->SetScalarParameterValue(TEXT("Roughness"), 0.05f);
				WaterSurfaceMesh->SetMaterial(0, WaterDyn);
			}
		}
	}

	if (UnderwaterLightA && UnderwaterLightB)
	{
		UnderwaterLightA->SetRelativeLocation(FVector(0.0f, -HalfY * 0.45f, FloorZ + 55.0f));
		UnderwaterLightB->SetRelativeLocation(FVector(0.0f, HalfY * 0.45f, FloorZ + 55.0f));
	}
}

void AVillaPoolWaterActor::SetNightUnderwaterLights(bool bEnableNightGlow)
{
	const float Intensity = bEnableNightGlow ? 3400.0f : 650.0f;
	if (UnderwaterLightA) { UnderwaterLightA->SetIntensity(Intensity); }
	if (UnderwaterLightB) { UnderwaterLightB->SetIntensity(Intensity); }
}

void AVillaPoolWaterActor::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	if (IsRunningDedicatedServer() || !WaterSurfaceMesh)
	{
		return;
	}

	RippleTime += DeltaSeconds;
	const float SubtleBob = FMath::Sin(RippleTime * 1.4f) * 1.1f;
	WaterSurfaceMesh->SetRelativeLocation(FVector(0.0f, 0.0f, -16.0f + SubtleBob));
}
