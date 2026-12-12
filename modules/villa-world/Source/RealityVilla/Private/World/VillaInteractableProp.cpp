#include "World/VillaInteractableProp.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Net/UnrealNetwork.h"

AVillaInteractableProp::AVillaInteractableProp()
{
	PrimaryActorTick.bCanEverTick = false;
	bReplicates = true;

	RootAnchor = CreateDefaultSubobject<USceneComponent>(TEXT("RootAnchor"));
	RootComponent = RootAnchor;

	BaseMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BaseMesh"));
	BaseMesh->SetupAttachment(RootAnchor);

	AccentMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("AccentMesh"));
	AccentMesh->SetupAttachment(RootAnchor);

	FeatureLight = CreateDefaultSubobject<UPointLightComponent>(TEXT("FeatureLight"));
	FeatureLight->SetupAttachment(RootAnchor);
	FeatureLight->SetCastShadows(false); // Mobile-safe non-shadowed fill light
	FeatureLight->SetAttenuationRadius(520.0f);
	FeatureLight->SetIntensity(3200.0f);
}

void AVillaInteractableProp::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);
	DOREPLIFETIME(AVillaInteractableProp, bIsActivated);
}

void AVillaInteractableProp::BeginPlay()
{
	Super::BeginPlay();
	RebuildVisuals();
	ApplyStateVisuals();
}

void AVillaInteractableProp::ConfigureProp(EVillaPropKind InKind, const FString& InTitle, bool bInitialActive)
{
	PropKind = InKind;
	PropTitle = InTitle;
	bIsActivated = bInitialActive;
	RebuildVisuals();
	ApplyStateVisuals();
}

void AVillaInteractableProp::RebuildVisuals()
{
	UStaticMesh* CubeMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	UStaticMesh* CylMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	UMaterialInterface* BaseMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));

	if (!BaseMesh || !AccentMesh)
	{
		return;
	}

	BaseMesh->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	BaseMesh->SetCollisionProfileName(TEXT("BlockAll"));
	AccentMesh->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	AccentMesh->SetCollisionProfileName(TEXT("BlockAll"));

	FLinearColor BaseColor(0.75f, 0.72f, 0.66f, 1.0f);
	FLinearColor AccentColor(0.95f, 0.52f, 0.16f, 1.0f);
	FLinearColor LightColor(1.0f, 0.62f, 0.28f, 1.0f);

	switch (PropKind)
	{
	case EVillaPropKind::ConciergeKiosk:
		if (CubeMesh) { BaseMesh->SetStaticMesh(CubeMesh); AccentMesh->SetStaticMesh(CubeMesh); }
		BaseMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 52.0f));
		BaseMesh->SetRelativeScale3D(FVector(0.75f, 2.2f, 1.04f));
		AccentMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 108.0f));
		AccentMesh->SetRelativeScale3D(FVector(0.82f, 2.28f, 0.08f));
		FeatureLight->SetRelativeLocation(FVector(0.0f, 0.0f, 145.0f));
		BaseColor = FLinearColor(0.26f, 0.19f, 0.13f, 1.0f);
		AccentColor = FLinearColor(0.84f, 0.80f, 0.72f, 1.0f);
		LightColor = FLinearColor(1.0f, 0.88f, 0.72f, 1.0f);
		break;

	case EVillaPropKind::FireplaceHearth:
		if (CubeMesh) { BaseMesh->SetStaticMesh(CubeMesh); AccentMesh->SetStaticMesh(CubeMesh); }
		BaseMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 30.0f));
		BaseMesh->SetRelativeScale3D(FVector(0.65f, 2.2f, 0.60f));
		AccentMesh->SetRelativeLocation(FVector(12.0f, 0.0f, 64.0f));
		AccentMesh->SetRelativeScale3D(FVector(0.28f, 1.55f, 0.22f));
		FeatureLight->SetRelativeLocation(FVector(45.0f, 0.0f, 90.0f));
		BaseColor = FLinearColor(0.22f, 0.23f, 0.25f, 1.0f);
		AccentColor = FLinearColor(0.98f, 0.42f, 0.10f, 1.0f);
		break;

	case EVillaPropKind::PoolFirepit:
		if (CylMesh) { BaseMesh->SetStaticMesh(CylMesh); AccentMesh->SetStaticMesh(CylMesh); }
		BaseMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 22.0f));
		BaseMesh->SetRelativeScale3D(FVector(1.5f, 1.5f, 0.44f));
		AccentMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 46.0f));
		AccentMesh->SetRelativeScale3D(FVector(0.75f, 0.75f, 0.14f));
		FeatureLight->SetRelativeLocation(FVector(0.0f, 0.0f, 95.0f));
		BaseColor = FLinearColor(0.66f, 0.63f, 0.57f, 1.0f);
		AccentColor = FLinearColor(1.0f, 0.46f, 0.12f, 1.0f);
		break;

	case EVillaPropKind::KitchenEspressoBar:
		if (CubeMesh) { BaseMesh->SetStaticMesh(CubeMesh); AccentMesh->SetStaticMesh(CylMesh ? CylMesh : CubeMesh); }
		BaseMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 16.0f));
		BaseMesh->SetRelativeScale3D(FVector(0.45f, 0.65f, 0.32f));
		AccentMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 38.0f));
		AccentMesh->SetRelativeScale3D(FVector(0.18f, 0.18f, 0.14f));
		FeatureLight->SetRelativeLocation(FVector(0.0f, 0.0f, 65.0f));
		BaseColor = FLinearColor(0.14f, 0.15f, 0.17f, 1.0f);
		AccentColor = FLinearColor(0.82f, 0.64f, 0.28f, 1.0f);
		LightColor = FLinearColor(1.0f, 0.85f, 0.62f, 1.0f);
		break;

	case EVillaPropKind::EntertainmentScreen:
		if (CubeMesh) { BaseMesh->SetStaticMesh(CubeMesh); AccentMesh->SetStaticMesh(CubeMesh); }
		BaseMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 165.0f));
		BaseMesh->SetRelativeScale3D(FVector(0.10f, 3.2f, 1.75f));
		AccentMesh->SetRelativeLocation(FVector(6.0f, 0.0f, 165.0f));
		AccentMesh->SetRelativeScale3D(FVector(0.04f, 3.02f, 1.58f));
		FeatureLight->SetRelativeLocation(FVector(85.0f, 0.0f, 165.0f));
		BaseColor = FLinearColor(0.07f, 0.08f, 0.09f, 1.0f);
		AccentColor = FLinearColor(0.24f, 0.56f, 0.88f, 1.0f);
		LightColor = FLinearColor(0.55f, 0.78f, 1.0f, 1.0f);
		break;

	case EVillaPropKind::RecreationTable:
		if (CubeMesh) { BaseMesh->SetStaticMesh(CubeMesh); AccentMesh->SetStaticMesh(CubeMesh); }
		BaseMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 38.0f));
		BaseMesh->SetRelativeScale3D(FVector(1.52f, 2.74f, 0.76f));
		AccentMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 82.0f));
		AccentMesh->SetRelativeScale3D(FVector(1.54f, 0.04f, 0.14f));
		FeatureLight->SetRelativeLocation(FVector(0.0f, 0.0f, 180.0f));
		BaseColor = FLinearColor(0.11f, 0.29f, 0.38f, 1.0f);
		AccentColor = FLinearColor(0.92f, 0.92f, 0.94f, 1.0f);
		LightColor = FLinearColor(1.0f, 0.92f, 0.80f, 1.0f);
		break;
	}

	if (BaseMat)
	{
		if (UMaterialInstanceDynamic* BaseDyn = UMaterialInstanceDynamic::Create(BaseMat, this))
		{
			BaseDyn->SetVectorParameterValue(TEXT("Color"), BaseColor);
			BaseDyn->SetVectorParameterValue(TEXT("BaseColor"), BaseColor);
			BaseMesh->SetMaterial(0, BaseDyn);
		}
		if (UMaterialInstanceDynamic* AccDyn = UMaterialInstanceDynamic::Create(BaseMat, this))
		{
			AccDyn->SetVectorParameterValue(TEXT("Color"), AccentColor);
			AccDyn->SetVectorParameterValue(TEXT("BaseColor"), AccentColor);
			AccentMesh->SetMaterial(0, AccDyn);
		}
	}

	if (FeatureLight)
	{
		FeatureLight->SetLightColor(LightColor);
	}
}

void AVillaInteractableProp::ApplyStateVisuals()
{
	if (FeatureLight)
	{
		FeatureLight->SetVisibility(bIsActivated);
	}
}

void AVillaInteractableProp::OnRep_Activated()
{
	ApplyStateVisuals();
}

FString AVillaInteractableProp::TriggerInteraction()
{
	bIsActivated = !bIsActivated;
	ApplyStateVisuals();

	if (PropKind == EVillaPropKind::ConciergeKiosk)
	{
		bIsActivated = true;
		ApplyStateVisuals();
		return TEXT("Welcome to Reality Villa: 7 connected architectural zones ready to explore. [V] Camera 1P/3P, [L] Day/Night, [H] Entrance.");
	}

	return FString::Printf(TEXT("%s: %s"), *PropTitle, bIsActivated ? TEXT("Activated") : TEXT("Turned Off"));
}

FString AVillaInteractableProp::GetInteractionPromptText() const
{
	if (PropKind == EVillaPropKind::ConciergeKiosk)
	{
		return TEXT("[E] Read Villa Reception Guide");
	}
	return FString::Printf(TEXT("[E] Toggle %s"), *PropTitle);
}
