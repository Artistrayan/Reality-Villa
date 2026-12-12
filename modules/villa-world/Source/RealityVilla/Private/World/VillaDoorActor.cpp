#include "World/VillaDoorActor.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Net/UnrealNetwork.h"

AVillaDoorActor::AVillaDoorActor()
{
	PrimaryActorTick.bCanEverTick = true;
	bReplicates = true;

	RootPivot = CreateDefaultSubobject<USceneComponent>(TEXT("RootPivot"));
	RootComponent = RootPivot;

	LeftJambMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LeftJambMesh"));
	LeftJambMesh->SetupAttachment(RootPivot);

	RightJambMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("RightJambMesh"));
	RightJambMesh->SetupAttachment(RootPivot);

	TopLintelMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("TopLintelMesh"));
	TopLintelMesh->SetupAttachment(RootPivot);

	LeafPivotA = CreateDefaultSubobject<USceneComponent>(TEXT("LeafPivotA"));
	LeafPivotA->SetupAttachment(RootPivot);

	LeafPivotB = CreateDefaultSubobject<USceneComponent>(TEXT("LeafPivotB"));
	LeafPivotB->SetupAttachment(RootPivot);

	LeafMeshA = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LeafMeshA"));
	LeafMeshA->SetupAttachment(LeafPivotA);

	LeafMeshB = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LeafMeshB"));
	LeafMeshB->SetupAttachment(LeafPivotB);

	InteractionVolume = CreateDefaultSubobject<UBoxComponent>(TEXT("InteractionVolume"));
	InteractionVolume->SetupAttachment(RootPivot);
	InteractionVolume->SetBoxExtent(FVector(150.0, 150.0, 130.0));
	InteractionVolume->SetRelativeLocation(FVector(0.0, 0.0, 130.0));
	InteractionVolume->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
	InteractionVolume->SetCollisionResponseToAllChannels(ECR_Ignore);
	InteractionVolume->SetCollisionResponseToChannel(ECC_Visibility, ECR_Block);
	InteractionVolume->SetCollisionResponseToChannel(ECC_Pawn, ECR_Overlap);
}

void AVillaDoorActor::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);
	DOREPLIFETIME(AVillaDoorActor, bIsOpen);
}

void AVillaDoorActor::BeginPlay()
{
	Super::BeginPlay();
	OpenAlpha = bIsOpen ? 1.0f : 0.0f;
	if (!bVisualsBuilt)
	{
		RebuildDoorGeometry();
	}
	ApplyDoorTransform(OpenAlpha);
}

void AVillaDoorActor::ConfigureDoor(
	const FString& InDoorLabel,
	EVillaDoorStyle InStyle,
	float InOpeningWidthCm,
	float InOpeningHeightCm,
	bool bStartOpen)
{
	DoorLabel = InDoorLabel;
	DoorStyle = InStyle;
	OpeningWidthCm = FMath::Max(120.0f, InOpeningWidthCm);
	OpeningHeightCm = FMath::Max(210.0f, InOpeningHeightCm);
	bIsOpen = bStartOpen;
	OpenAlpha = bIsOpen ? 1.0f : 0.0f;

	RebuildDoorGeometry();
	ApplyDoorTransform(OpenAlpha);
}

void AVillaDoorActor::RebuildDoorGeometry()
{
	bVisualsBuilt = true;

	UStaticMesh* CubeMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	UMaterialInterface* BaseMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Materials/M_VillaWalnut.M_VillaWalnut"));
	if (!BaseMat)
	{
		BaseMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	}

	auto SetupFramePart = [CubeMesh](UStaticMeshComponent* Comp, const FVector& RelLoc, const FVector& Scale, UMaterialInterface* Mat)
	{
		if (!Comp)
		{
			return;
		}
		if (CubeMesh)
		{
			Comp->SetStaticMesh(CubeMesh);
		}
		Comp->SetRelativeLocation(RelLoc);
		Comp->SetRelativeScale3D(Scale);
		Comp->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
		Comp->SetCollisionProfileName(TEXT("BlockAll"));
		Comp->SetMobility(EComponentMobility::Movable);
		if (Mat)
		{
			Comp->SetMaterial(0, Mat);
		}
	};

	UMaterialInstanceDynamic* FrameDyn = BaseMat ? UMaterialInstanceDynamic::Create(BaseMat, this) : nullptr;
	if (FrameDyn)
	{
		FrameDyn->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.11f, 0.08f, 0.06f, 1.0f));
		FrameDyn->SetVectorParameterValue(TEXT("BaseColor"), FLinearColor(0.11f, 0.08f, 0.06f, 1.0f));
		FrameDyn->SetScalarParameterValue(TEXT("Roughness"), 0.42f);
	}

	UMaterialInstanceDynamic* LeafDyn = BaseMat ? UMaterialInstanceDynamic::Create(BaseMat, this) : nullptr;
	if (LeafDyn)
	{
		const bool bGlass = (DoorStyle != EVillaDoorStyle::HingedSingle);
		const FLinearColor LeafColor = bGlass
			? FLinearColor(0.32f, 0.48f, 0.56f, 1.0f)
			: FLinearColor(0.24f, 0.16f, 0.10f, 1.0f);
		LeafDyn->SetVectorParameterValue(TEXT("Color"), LeafColor);
		LeafDyn->SetVectorParameterValue(TEXT("BaseColor"), LeafColor);
		LeafDyn->SetScalarParameterValue(TEXT("Roughness"), bGlass ? 0.14f : 0.45f);
	}

	const float HalfW = OpeningWidthCm * 0.5f;
	const float JambWidth = 14.0f;
	const float FrameDepth = 26.0f;

	SetupFramePart(
		LeftJambMesh,
		FVector(0.0f, -HalfW - (JambWidth * 0.5f), OpeningHeightCm * 0.5f),
		FVector(FrameDepth / 100.0f, JambWidth / 100.0f, OpeningHeightCm / 100.0f),
		FrameDyn);

	SetupFramePart(
		RightJambMesh,
		FVector(0.0f, HalfW + (JambWidth * 0.5f), OpeningHeightCm * 0.5f),
		FVector(FrameDepth / 100.0f, JambWidth / 100.0f, OpeningHeightCm / 100.0f),
		FrameDyn);

	SetupFramePart(
		TopLintelMesh,
		FVector(0.0f, 0.0f, OpeningHeightCm + 8.0f),
		FVector(FrameDepth / 100.0f, (OpeningWidthCm + JambWidth * 2.0f) / 100.0f, 16.0f / 100.0f),
		FrameDyn);

	if (DoorStyle == EVillaDoorStyle::HingedSingle)
	{
		LeafPivotA->SetRelativeLocation(FVector(0.0f, -HalfW, 0.0f));
		if (CubeMesh)
		{
			LeafMeshA->SetStaticMesh(CubeMesh);
		}
		LeafMeshA->SetRelativeLocation(FVector(0.0f, HalfW, OpeningHeightCm * 0.5f));
		LeafMeshA->SetRelativeScale3D(FVector(0.06f, OpeningWidthCm / 100.0f, OpeningHeightCm / 100.0f));
		LeafMeshA->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
		LeafMeshA->SetCollisionProfileName(TEXT("BlockAll"));
		LeafMeshA->SetMobility(EComponentMobility::Movable);
		if (LeafDyn)
		{
			LeafMeshA->SetMaterial(0, LeafDyn);
		}

		LeafMeshB->SetVisibility(false);
		LeafMeshB->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	}
	else
	{
		const float LeafW = OpeningWidthCm * 0.5f;
		LeafPivotA->SetRelativeLocation(FVector(0.0f, -HalfW, 0.0f));
		LeafPivotB->SetRelativeLocation(FVector(0.0f, HalfW, 0.0f));

		if (CubeMesh)
		{
			LeafMeshA->SetStaticMesh(CubeMesh);
			LeafMeshB->SetStaticMesh(CubeMesh);
		}

		LeafMeshA->SetRelativeLocation(FVector(0.0f, LeafW * 0.5f, OpeningHeightCm * 0.5f));
		LeafMeshA->SetRelativeScale3D(FVector(0.05f, LeafW / 100.0f, OpeningHeightCm / 100.0f));
		LeafMeshA->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
		LeafMeshA->SetCollisionProfileName(TEXT("BlockAll"));
		LeafMeshA->SetMobility(EComponentMobility::Movable);
		LeafMeshA->SetVisibility(true);

		LeafMeshB->SetRelativeLocation(FVector(0.0f, -LeafW * 0.5f, OpeningHeightCm * 0.5f));
		LeafMeshB->SetRelativeScale3D(FVector(0.05f, LeafW / 100.0f, OpeningHeightCm / 100.0f));
		LeafMeshB->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
		LeafMeshB->SetCollisionProfileName(TEXT("BlockAll"));
		LeafMeshB->SetMobility(EComponentMobility::Movable);
		LeafMeshB->SetVisibility(true);

		if (LeafDyn)
		{
			LeafMeshA->SetMaterial(0, LeafDyn);
			LeafMeshB->SetMaterial(0, LeafDyn);
		}
	}

	if (InteractionVolume)
	{
		InteractionVolume->SetBoxExtent(FVector(140.0f, HalfW + 40.0f, OpeningHeightCm * 0.5f));
		InteractionVolume->SetRelativeLocation(FVector(0.0f, 0.0f, OpeningHeightCm * 0.5f));
	}
}

void AVillaDoorActor::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	const float Target = bIsOpen ? 1.0f : 0.0f;
	if (!FMath::IsNearlyEqual(OpenAlpha, Target, 0.005f))
	{
		OpenAlpha = FMath::FInterpTo(OpenAlpha, Target, DeltaSeconds, 5.5f);
		ApplyDoorTransform(OpenAlpha);
	}
}

void AVillaDoorActor::ApplyDoorTransform(float Alpha)
{
	const float Clamped = FMath::Clamp(Alpha, 0.0f, 1.0f);
	const float HalfW = OpeningWidthCm * 0.5f;

	if (DoorStyle == EVillaDoorStyle::HingedSingle)
	{
		LeafPivotA->SetRelativeRotation(FRotator(0.0f, Clamped * 92.0f, 0.0f));
	}
	else if (DoorStyle == EVillaDoorStyle::DoubleSwingGlass)
	{
		LeafPivotA->SetRelativeRotation(FRotator(0.0f, -Clamped * 90.0f, 0.0f));
		LeafPivotB->SetRelativeRotation(FRotator(0.0f, Clamped * 90.0f, 0.0f));
	}
	else
	{
		const float SlideDist = (OpeningWidthCm * 0.48f) * Clamped;
		LeafPivotA->SetRelativeLocation(FVector(0.0f, -HalfW - SlideDist, 0.0f));
		LeafPivotB->SetRelativeLocation(FVector(0.0f, HalfW + SlideDist, 0.0f));
	}
}

void AVillaDoorActor::ToggleDoor()
{
	SetDoorOpen(!bIsOpen);
}

void AVillaDoorActor::SetDoorOpen(bool bOpen)
{
	bIsOpen = bOpen;
	if (IsNetMode(NM_Standalone))
	{
		OnRep_IsOpen();
	}
}

void AVillaDoorActor::OnRep_IsOpen()
{
	// Tick smoothly interpolates OpenAlpha toward bIsOpen
}

FString AVillaDoorActor::GetInteractionPromptText() const
{
	return FString::Printf(TEXT("[E] %s %s"), bIsOpen ? TEXT("Close") : TEXT("Open"), *DoorLabel);
}
