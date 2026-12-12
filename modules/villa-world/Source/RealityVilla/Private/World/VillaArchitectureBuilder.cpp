#include "World/VillaArchitectureBuilder.h"
#include "World/VillaDoorActor.h"
#include "World/VillaInteractableProp.h"
#include "World/VillaLightingController.h"
#include "World/VillaPoolWaterActor.h"
#include "World/VillaZoneVolume.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"

AVillaArchitectureBuilder::AVillaArchitectureBuilder()
{
	PrimaryActorTick.bCanEverTick = false;
	bReplicates = false;

	VillaRoot = CreateDefaultSubobject<USceneComponent>(TEXT("VillaRoot"));
	VillaRoot->SetMobility(EComponentMobility::Static);
	RootComponent = VillaRoot;

	FoliageTrunkISM = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("FoliageTrunkISM"));
	FoliageTrunkISM->SetupAttachment(VillaRoot);
	FoliageTrunkISM->SetMobility(EComponentMobility::Static);
	FoliageTrunkISM->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	FoliageTrunkISM->SetCollisionProfileName(TEXT("BlockAll"));
	FoliageTrunkISM->SetCullDistances(2500, 6500);

	FoliageCanopyISM = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("FoliageCanopyISM"));
	FoliageCanopyISM->SetupAttachment(VillaRoot);
	FoliageCanopyISM->SetMobility(EComponentMobility::Static);
	FoliageCanopyISM->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	FoliageCanopyISM->SetCullDistances(2500, 6500);

	HedgeAndPlanterISM = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("HedgeAndPlanterISM"));
	HedgeAndPlanterISM->SetupAttachment(VillaRoot);
	HedgeAndPlanterISM->SetMobility(EComponentMobility::Static);
	HedgeAndPlanterISM->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	HedgeAndPlanterISM->SetCollisionProfileName(TEXT("BlockAll"));
	HedgeAndPlanterISM->SetCullDistances(2500, 6500);

	TimberSlatISM = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("TimberSlatISM"));
	TimberSlatISM->SetupAttachment(VillaRoot);
	TimberSlatISM->SetMobility(EComponentMobility::Static);
	TimberSlatISM->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	TimberSlatISM->SetCollisionProfileName(TEXT("BlockAll"));
	TimberSlatISM->SetCullDistances(3000, 7000);

	GardenSteppingStoneISM = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("GardenSteppingStoneISM"));
	GardenSteppingStoneISM->SetupAttachment(VillaRoot);
	GardenSteppingStoneISM->SetMobility(EComponentMobility::Static);
	GardenSteppingStoneISM->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	GardenSteppingStoneISM->SetCollisionProfileName(TEXT("BlockAll"));

	BollardPostISM = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("BollardPostISM"));
	BollardPostISM->SetupAttachment(VillaRoot);
	BollardPostISM->SetMobility(EComponentMobility::Static);
	BollardPostISM->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	BollardPostISM->SetCollisionProfileName(TEXT("BlockAll"));
	BollardPostISM->SetCullDistances(2000, 5500);
}

void AVillaArchitectureBuilder::BeginPlay()
{
	Super::BeginPlay();
	BuildCompleteVillaIfNeeded();
}

FTransform AVillaArchitectureBuilder::GetMainEntranceSpawnTransform()
{
	return FTransform(FRotator(0.0f, 0.0f, 0.0f), FVector(-1240.0f, 0.0f, 96.0f), FVector::OneVector);
}

EVillaArchitecturalRoom AVillaArchitectureBuilder::GetArchitecturalRoomForLocation(const FVector& WorldLocation)
{
	const float X = WorldLocation.X;
	const float Y = WorldLocation.Y;

	if (X >= 600.0f)
	{
		return (Y < -650.0f)
			? EVillaArchitecturalRoom::OutdoorRecreationArea
			: EVillaArchitecturalRoom::GardenAndSwimmingPool;
	}

	if (Y <= -550.0f)
	{
		return EVillaArchitecturalRoom::BedroomsAndPrivateSuites;
	}

	if (Y >= 550.0f)
	{
		return (X < -400.0f)
			? EVillaArchitecturalRoom::ConversationAndSocialLounge
			: EVillaArchitecturalRoom::KitchenAndDining;
	}

	if (X < -400.0f)
	{
		return EVillaArchitecturalRoom::MainEntranceAndReception;
	}

	return EVillaArchitecturalRoom::MainLivingRoom;
}

FString AVillaArchitectureBuilder::GetRoomDisplayName(EVillaArchitecturalRoom Room)
{
	switch (Room)
	{
	case EVillaArchitecturalRoom::MainEntranceAndReception: return TEXT("1. Main Entrance & Reception");
	case EVillaArchitecturalRoom::MainLivingRoom: return TEXT("2. Main Living Room");
	case EVillaArchitecturalRoom::KitchenAndDining: return TEXT("3. Kitchen & Dining Area");
	case EVillaArchitecturalRoom::GardenAndSwimmingPool: return TEXT("4. Garden & Swimming Pool");
	case EVillaArchitecturalRoom::BedroomsAndPrivateSuites: return TEXT("5. Bedrooms & Private Suites");
	case EVillaArchitecturalRoom::ConversationAndSocialLounge: return TEXT("6. Conversation & Social Lounge");
	case EVillaArchitecturalRoom::OutdoorRecreationArea: return TEXT("7. Outdoor Recreation Area");
	default: return TEXT("Reality Villa");
	}
}

EVillaZoneId AVillaArchitectureBuilder::MapRoomToApiZone(EVillaArchitecturalRoom Room)
{
	switch (Room)
	{
	case EVillaArchitecturalRoom::MainEntranceAndReception: return EVillaZoneId::LivingLounge;
	case EVillaArchitecturalRoom::MainLivingRoom: return EVillaZoneId::LivingLounge;
	case EVillaArchitecturalRoom::KitchenAndDining: return EVillaZoneId::OpenKitchen;
	case EVillaArchitecturalRoom::GardenAndSwimmingPool: return EVillaZoneId::PoolDeck;
	case EVillaArchitecturalRoom::BedroomsAndPrivateSuites: return EVillaZoneId::Terrace;
	case EVillaArchitecturalRoom::ConversationAndSocialLounge: return EVillaZoneId::EntertainmentLounge;
	case EVillaArchitecturalRoom::OutdoorRecreationArea: return EVillaZoneId::Garden;
	default: return EVillaZoneId::LivingLounge;
	}
}

void AVillaArchitectureBuilder::BuildCompleteVillaIfNeeded()
{
	if (bBuiltOnConstruct)
	{
		return;
	}
	bBuiltOnConstruct = true;

	InitializeMaterialsAndMeshes();
	BuildSiteSlabsAndPerimeter();
	BuildStructuralWallsAndOpenings();
	BuildZone1_MainEntranceAndReception();
	BuildZone2_MainLivingRoom();
	BuildZone3_KitchenAndDining();
	BuildZone4_GardenAndSwimmingPool();
	BuildZone5_BedroomsAndPrivateSuites();
	BuildZone6_ConversationAndSocialLounge();
	BuildZone7_OutdoorRecreationArea();
	BuildDoorsLightingAndZoneVolumes();
}

void AVillaArchitectureBuilder::InitializeMaterialsAndMeshes()
{
	CubeMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	CylinderMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	SphereMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));

	RegisterPaletteMaterial(TEXT("Travertine"), TEXT("/Game/Materials/M_VillaTravertine.M_VillaTravertine"), FLinearColor(0.84f, 0.80f, 0.72f, 1.0f), 0.55f);
	RegisterPaletteMaterial(TEXT("Plaster"), TEXT("/Game/Materials/M_VillaPlaster.M_VillaPlaster"), FLinearColor(0.92f, 0.90f, 0.86f, 1.0f), 0.78f);
	RegisterPaletteMaterial(TEXT("Walnut"), TEXT("/Game/Materials/M_VillaWalnut.M_VillaWalnut"), FLinearColor(0.24f, 0.15f, 0.09f, 1.0f), 0.42f);
	RegisterPaletteMaterial(TEXT("Marble"), TEXT("/Game/Materials/M_VillaTravertine.M_VillaTravertine"), FLinearColor(0.93f, 0.92f, 0.90f, 1.0f), 0.25f);
	RegisterPaletteMaterial(TEXT("Slate"), TEXT("/Game/Materials/M_VillaPlaster.M_VillaPlaster"), FLinearColor(0.16f, 0.17f, 0.19f, 1.0f), 0.58f);
	RegisterPaletteMaterial(TEXT("Brass"), TEXT("/Game/Materials/M_VillaMetalBrass.M_VillaMetalBrass"), FLinearColor(0.76f, 0.60f, 0.28f, 1.0f), 0.28f, 0.85f);
	RegisterPaletteMaterial(TEXT("Fabric"), TEXT("/Game/Materials/M_VillaFabric.M_VillaFabric"), FLinearColor(0.72f, 0.70f, 0.66f, 1.0f), 0.88f);
	RegisterPaletteMaterial(TEXT("AccentFabric"), TEXT("/Game/Materials/M_VillaFabric.M_VillaFabric"), FLinearColor(0.22f, 0.30f, 0.36f, 1.0f), 0.85f);
	RegisterPaletteMaterial(TEXT("Glass"), TEXT("/Game/Materials/M_VillaGlass.M_VillaGlass"), FLinearColor(0.36f, 0.54f, 0.62f, 1.0f), 0.10f);
	RegisterPaletteMaterial(TEXT("Lawn"), TEXT("/Game/Materials/M_VillaFoliage.M_VillaFoliage"), FLinearColor(0.16f, 0.34f, 0.14f, 1.0f), 0.90f);
	RegisterPaletteMaterial(TEXT("Bark"), TEXT("/Game/Materials/M_VillaWalnut.M_VillaWalnut"), FLinearColor(0.22f, 0.16f, 0.11f, 1.0f), 0.85f);
	RegisterPaletteMaterial(TEXT("Canopy"), TEXT("/Game/Materials/M_VillaFoliage.M_VillaFoliage"), FLinearColor(0.14f, 0.30f, 0.12f, 1.0f), 0.82f);

	if (FoliageTrunkISM && CylinderMesh)
	{
		FoliageTrunkISM->SetStaticMesh(CylinderMesh);
		if (UMaterialInterface* Mat = GetPaletteMaterial(TEXT("Bark"))) { FoliageTrunkISM->SetMaterial(0, Mat); }
	}
	if (FoliageCanopyISM && SphereMesh)
	{
		FoliageCanopyISM->SetStaticMesh(SphereMesh);
		if (UMaterialInterface* Mat = GetPaletteMaterial(TEXT("Canopy"))) { FoliageCanopyISM->SetMaterial(0, Mat); }
	}
	if (HedgeAndPlanterISM && CubeMesh)
	{
		HedgeAndPlanterISM->SetStaticMesh(CubeMesh);
		if (UMaterialInterface* Mat = GetPaletteMaterial(TEXT("Canopy"))) { HedgeAndPlanterISM->SetMaterial(0, Mat); }
	}
	if (TimberSlatISM && CubeMesh)
	{
		TimberSlatISM->SetStaticMesh(CubeMesh);
		if (UMaterialInterface* Mat = GetPaletteMaterial(TEXT("Walnut"))) { TimberSlatISM->SetMaterial(0, Mat); }
	}
	if (GardenSteppingStoneISM && CubeMesh)
	{
		GardenSteppingStoneISM->SetStaticMesh(CubeMesh);
		if (UMaterialInterface* Mat = GetPaletteMaterial(TEXT("Travertine"))) { GardenSteppingStoneISM->SetMaterial(0, Mat); }
	}
	if (BollardPostISM && CylinderMesh)
	{
		BollardPostISM->SetStaticMesh(CylinderMesh);
		if (UMaterialInterface* Mat = GetPaletteMaterial(TEXT("Slate"))) { BollardPostISM->SetMaterial(0, Mat); }
	}
}

void AVillaArchitectureBuilder::RegisterPaletteMaterial(
	FName Key,
	const TCHAR* OptionalAssetPath,
	const FLinearColor& Color,
	float Roughness,
	float Metallic)
{
	UMaterialInterface* BaseMat = OptionalAssetPath ? LoadObject<UMaterialInterface>(nullptr, OptionalAssetPath) : nullptr;
	if (!BaseMat)
	{
		BaseMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	}
	if (!BaseMat)
	{
		return;
	}

	if (UMaterialInstanceDynamic* Dyn = UMaterialInstanceDynamic::Create(BaseMat, this))
	{
		Dyn->SetVectorParameterValue(TEXT("Color"), Color);
		Dyn->SetVectorParameterValue(TEXT("BaseColor"), Color);
		Dyn->SetScalarParameterValue(TEXT("Roughness"), Roughness);
		Dyn->SetScalarParameterValue(TEXT("Metallic"), Metallic);
		MaterialPalette.Add(Key, Dyn);
	}
}

UMaterialInterface* AVillaArchitectureBuilder::GetPaletteMaterial(FName Key) const
{
	if (const TObjectPtr<UMaterialInstanceDynamic>* Found = MaterialPalette.Find(Key))
	{
		return Found->Get();
	}
	return nullptr;
}

UStaticMeshComponent* AVillaArchitectureBuilder::SpawnBoxBlock(
	const FName& Name,
	const FVector& CenterCm,
	const FVector& SizeCm,
	FName MaterialKey,
	bool bCastShadow,
	const FRotator& Rotation)
{
	UStaticMeshComponent* Comp = NewObject<UStaticMeshComponent>(this, Name);
	if (!Comp)
	{
		return nullptr;
	}
	Comp->RegisterComponent();
	Comp->AttachToComponent(VillaRoot, FAttachmentTransformRules::KeepWorldTransform);
	if (CubeMesh)
	{
		Comp->SetStaticMesh(CubeMesh);
	}
	Comp->SetWorldLocation(CenterCm);
	Comp->SetWorldRotation(Rotation);
	Comp->SetWorldScale3D(SizeCm / 100.0f);
	Comp->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	Comp->SetCollisionProfileName(TEXT("BlockAll"));
	Comp->SetCastShadow(bCastShadow);
	Comp->SetMobility(EComponentMobility::Static);

	if (UMaterialInterface* Mat = GetPaletteMaterial(MaterialKey))
	{
		Comp->SetMaterial(0, Mat);
	}
	return Comp;
}

UStaticMeshComponent* AVillaArchitectureBuilder::SpawnCylinderBlock(
	const FName& Name,
	const FVector& CenterCm,
	const FVector& SizeCm,
	FName MaterialKey,
	bool bCastShadow)
{
	UStaticMeshComponent* Comp = NewObject<UStaticMeshComponent>(this, Name);
	if (!Comp)
	{
		return nullptr;
	}
	Comp->RegisterComponent();
	Comp->AttachToComponent(VillaRoot, FAttachmentTransformRules::KeepWorldTransform);
	if (CylinderMesh)
	{
		Comp->SetStaticMesh(CylinderMesh);
	}
	Comp->SetWorldLocation(CenterCm);
	Comp->SetWorldScale3D(SizeCm / 100.0f);
	Comp->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	Comp->SetCollisionProfileName(TEXT("BlockAll"));
	Comp->SetCastShadow(bCastShadow);
	Comp->SetMobility(EComponentMobility::Static);

	if (UMaterialInterface* Mat = GetPaletteMaterial(MaterialKey))
	{
		Comp->SetMaterial(0, Mat);
	}
	return Comp;
}

void AVillaArchitectureBuilder::AddWallSegment(const FName& Name, const FVector& MinCm, const FVector& MaxCm, FName MaterialKey)
{
	const FVector Center = (MinCm + MaxCm) * 0.5f;
	const FVector Size = (MaxCm - MinCm).GetAbs();
	SpawnBoxBlock(Name, Center, Size, MaterialKey, true);
}

void AVillaArchitectureBuilder::BuildSiteSlabsAndPerimeter()
{
	// Continuous interior floor slab: X[-1400..600], Y[-1550..1500], Z[-20..0]
	AddWallSegment(TEXT("Floor_MainInterior"), FVector(-1400, -1550, -24), FVector(600, 1500, 0), TEXT("Travertine"));

	// Arrival portico slab: X[-1700..-1400], Y[-450..450]
	AddWallSegment(TEXT("Floor_ArrivalPortico"), FVector(-1700, -450, -24), FVector(-1400, 450, -1), TEXT("Travertine"));

	// Pool deck surrounding pool cutout X[1050..1800], Y[-200..600]
	AddWallSegment(TEXT("Floor_PoolDeck_West"), FVector(600, -1650, -24), FVector(1050, 1500, -2), TEXT("Travertine"));
	AddWallSegment(TEXT("Floor_PoolDeck_East"), FVector(1800, -1650, -24), FVector(1960, 1500, -2), TEXT("Travertine"));
	AddWallSegment(TEXT("Floor_PoolDeck_North"), FVector(1050, 600, -24), FVector(1800, 1500, -2), TEXT("Travertine"));
	AddWallSegment(TEXT("Floor_PoolDeck_South"), FVector(1050, -1650, -24), FVector(1800, -200, -2), TEXT("Travertine"));

	// Exterior lawn compound base (Garden + West Courtyard)
	AddWallSegment(TEXT("Ground_GardenEast"), FVector(1960, -1750, -28), FVector(2800, 1650, -4), TEXT("Lawn"));
	AddWallSegment(TEXT("Ground_NorthCourt"), FVector(-1750, 1500, -28), FVector(2800, 1650, -4), TEXT("Lawn"));
	AddWallSegment(TEXT("Ground_SouthCourt"), FVector(-1750, -1750, -28), FVector(2800, -1550, -4), TEXT("Lawn"));
	AddWallSegment(TEXT("Ground_WestCourt"), FVector(-1750, -1550, -28), FVector(-1400, 1500, -4), TEXT("Lawn"));

	// Architectural compound roofs/ceilings (high soffits so 3P camera sits comfortably indoors too)
	AddWallSegment(TEXT("Roof_LivingAndKitchen"), FVector(-420, -570, 380), FVector(620, 1520, 405), TEXT("Plaster"));
	AddWallSegment(TEXT("Roof_EntrancePortico"), FVector(-1680, -470, 340), FVector(-400, 470, 365), TEXT("Walnut"));
	AddWallSegment(TEXT("Roof_Suites"), FVector(-1420, -1570, 340), FVector(-180, -550, 365), TEXT("Plaster"));
	AddWallSegment(TEXT("Roof_SocialLounge"), FVector(-1420, 550, 340), FVector(-400, 1520, 365), TEXT("Walnut"));

	// Outer perimeter boundary walls (height 145cm) so player stays inside playable estate
	AddWallSegment(TEXT("Perimeter_North"), FVector(-1750, 1620, -20), FVector(2800, 1660, 145), TEXT("Slate"));
	AddWallSegment(TEXT("Perimeter_South"), FVector(-1750, -1790, -20), FVector(2800, -1750, 145), TEXT("Slate"));
	AddWallSegment(TEXT("Perimeter_East"), FVector(2760, -1750, -20), FVector(2800, 1650, 145), TEXT("Slate"));
	AddWallSegment(TEXT("Perimeter_West"), FVector(-1790, -1750, -20), FVector(-1750, 1650, 145), TEXT("Slate"));
}

void AVillaArchitectureBuilder::BuildStructuralWallsAndOpenings()
{
	const float T = 24.0f; // Wall thickness 24cm
	const float H = 360.0f;

	// Outer West facade (X = -1400) with open Portico entry at Y[-160..160]
	AddWallSegment(TEXT("Wall_West_EntranceNorth"), FVector(-1400, 160, 0), FVector(-1400 + T, 450, H));
	AddWallSegment(TEXT("Wall_West_EntranceSouth"), FVector(-1400, -450, 0), FVector(-1400 + T, -160, H));
	AddWallSegment(TEXT("Wall_West_PorticoLintel"), FVector(-1400, -160, 270), FVector(-1400 + T, 160, H));
	AddWallSegment(TEXT("Wall_West_Suites"), FVector(-1400, -1550, 0), FVector(-1400 + T, -550, H));
	AddWallSegment(TEXT("Wall_West_Lounge"), FVector(-1400, 550, 0), FVector(-1400 + T, 1500, H));

	// North exterior wall (Y = 1500)
	AddWallSegment(TEXT("Wall_North_Full"), FVector(-1400, 1500 - T, 0), FVector(600, 1500, H));

	// South exterior wall (Y = -1550)
	AddWallSegment(TEXT("Wall_South_Suites"), FVector(-1400, -1550, 0), FVector(-200, -1550 + T, H));
	AddWallSegment(TEXT("Wall_South_LivingTerrace"), FVector(-200, -1550, 0), FVector(600, -1550 + T, 105), TEXT("Glass"));

	// Wall X = -400 dividing Entrance/Lounge (West) from Living/Kitchen (East)
	// Opening 1: Entrance <-> Living at Y[-130..130]
	// Opening 2: Lounge <-> Kitchen at Y[880..1140]
	AddWallSegment(TEXT("Wall_MidWest_South"), FVector(-400, -550, 0), FVector(-400 + T, -130, H));
	AddWallSegment(TEXT("Wall_MidWest_Middle"), FVector(-400, 130, 0), FVector(-400 + T, 880, H));
	AddWallSegment(TEXT("Wall_MidWest_North"), FVector(-400, 1140, 0), FVector(-400 + T, 1500, H));
	AddWallSegment(TEXT("Wall_MidWest_Lintel1"), FVector(-400, -130, 260), FVector(-400 + T, 130, H));
	AddWallSegment(TEXT("Wall_MidWest_Lintel2"), FVector(-400, 880, 260), FVector(-400 + T, 1140, H));

	// Wall Y = 550 dividing Entrance/Living (South) from Lounge/Kitchen (North)
	// Opening 1: Entrance <-> Social Lounge portal at X[-950..-710]
	// Opening 2: Wide open Arch Living <-> Kitchen & Dining at X[-220..420]
	AddWallSegment(TEXT("Wall_NorthSplit_West1"), FVector(-1400, 550, 0), FVector(-950, 550 + T, H));
	AddWallSegment(TEXT("Wall_NorthSplit_West2"), FVector(-710, 550, 0), FVector(-220, 550 + T, H));
	AddWallSegment(TEXT("Wall_NorthSplit_EastPier"), FVector(420, 550, 0), FVector(600, 550 + T, H));
	AddWallSegment(TEXT("Wall_NorthSplit_Lintel1"), FVector(-950, 550, 260), FVector(-710, 550 + T, H));
	AddWallSegment(TEXT("Wall_NorthSplit_LintelArch"), FVector(-220, 550, 290), FVector(420, 550 + T, H));

	// Wall Y = -550 dividing Entrance/Living (North) from Suites (South)
	// Opening: Privacy Suite door at X[-390..-190]
	AddWallSegment(TEXT("Wall_SuiteSplit_West"), FVector(-1400, -550, 0), FVector(-390, -550 + T, H));
	AddWallSegment(TEXT("Wall_SuiteSplit_East"), FVector(-190, -550, 0), FVector(600, -550 + T, H));
	AddWallSegment(TEXT("Wall_SuiteSplit_Lintel"), FVector(-390, -550, 260), FVector(-190, -550 + T, H));

	// East Suite divider wall X = -200 (South of Y=-550, opening at Y[-900..-680] to South Terrace)
	AddWallSegment(TEXT("Wall_SuiteEast_North"), FVector(-200, -680, 0), FVector(-200 + T, -550, H));
	AddWallSegment(TEXT("Wall_SuiteEast_South"), FVector(-200, -1550, 0), FVector(-200 + T, -900, H));

	// East glass facade X = 600 facing Pool & Garden
	// Opening 1: Living <-> Pool Deck at Y[-220..220]
	// Opening 2: Kitchen/Dining <-> Pool Deck at Y[820..1120]
	// Opening 3: South Terrace <-> Outdoor Recreation at Y[-1150..-850]
	AddWallSegment(TEXT("Wall_East_North"), FVector(600 - T, 1120, 0), FVector(600, 1500, H));
	AddWallSegment(TEXT("Wall_East_MidNorth"), FVector(600 - T, 220, 0), FVector(600, 820, H));
	AddWallSegment(TEXT("Wall_East_MidSouth"), FVector(600 - T, -850, 0), FVector(600, -220, H));
	AddWallSegment(TEXT("Wall_East_South"), FVector(600 - T, -1550, 0), FVector(600, -1150, H));
	AddWallSegment(TEXT("Wall_East_Lintel1"), FVector(600 - T, -220, 260), FVector(600, 220, H));
	AddWallSegment(TEXT("Wall_East_Lintel2"), FVector(600 - T, 820, 260), FVector(600, 1120, H));
	AddWallSegment(TEXT("Wall_East_Lintel3"), FVector(600 - T, -1150, 260), FVector(600, -850, H));
}

void AVillaArchitectureBuilder::AddSofaAssembly(const FName& Prefix, const FVector& CenterCm, float YawDeg, float LengthCm, float DepthCm)
{
	const FRotator Rot(0.0f, YawDeg, 0.0f);
	const FVector Forward = Rot.Vector();
	const FVector Right = FRotationMatrix(Rot).GetScaledAxis(EAxis::Y);

	// Seat base
	SpawnBoxBlock(FName(*(Prefix.ToString() + TEXT("_Seat"))), CenterCm + FVector(0, 0, 22), FVector(DepthCm, LengthCm, 44), TEXT("Fabric"), true, Rot);
	// Backrest
	SpawnBoxBlock(FName(*(Prefix.ToString() + TEXT("_Back"))), CenterCm - Forward * (DepthCm * 0.40f) + FVector(0, 0, 56), FVector(DepthCm * 0.22f, LengthCm, 52), TEXT("AccentFabric"), true, Rot);
	// Left & Right Armrests
	SpawnBoxBlock(FName(*(Prefix.ToString() + TEXT("_ArmL"))), CenterCm - Right * (LengthCm * 0.45f) + FVector(0, 0, 44), FVector(DepthCm, 20.0f, 36.0f), TEXT("Fabric"), true, Rot);
	SpawnBoxBlock(FName(*(Prefix.ToString() + TEXT("_ArmR"))), CenterCm + Right * (LengthCm * 0.45f) + FVector(0, 0, 44), FVector(DepthCm, 20.0f, 36.0f), TEXT("Fabric"), true, Rot);
}

void AVillaArchitectureBuilder::AddDiningChair(const FName& Prefix, const FVector& PosCm, float YawDeg)
{
	const FRotator Rot(0.0f, YawDeg, 0.0f);
	const FVector Forward = Rot.Vector();
	SpawnBoxBlock(FName(*(Prefix.ToString() + TEXT("_Seat"))), PosCm + FVector(0, 0, 24), FVector(46, 46, 48), TEXT("Fabric"), false, Rot);
	SpawnBoxBlock(FName(*(Prefix.ToString() + TEXT("_Back"))), PosCm - Forward * 20.0f + FVector(0, 0, 66), FVector(8, 44, 46), TEXT("Walnut"), false, Rot);
}

void AVillaArchitectureBuilder::AddCypressTree(const FVector& BaseLocationCm, float HeightScale)
{
	if (FoliageTrunkISM)
	{
		FTransform TrunkTx(FRotator::ZeroRotator, BaseLocationCm + FVector(0, 0, 95.0f * HeightScale), FVector(0.24f, 0.24f, 1.9f * HeightScale));
		FoliageTrunkISM->AddInstance(TrunkTx, true);
	}
	if (FoliageCanopyISM)
	{
		FTransform CanopyA(FRotator::ZeroRotator, BaseLocationCm + FVector(0, 0, 260.0f * HeightScale), FVector(1.35f, 1.35f, 2.8f * HeightScale));
		FTransform CanopyB(FRotator::ZeroRotator, BaseLocationCm + FVector(0, 0, 390.0f * HeightScale), FVector(0.85f, 0.85f, 1.8f * HeightScale));
		FoliageCanopyISM->AddInstance(CanopyA, true);
		FoliageCanopyISM->AddInstance(CanopyB, true);
	}
}

void AVillaArchitectureBuilder::BuildZone1_MainEntranceAndReception()
{
	// Exterior portico architectural columns
	SpawnBoxBlock(TEXT("Portico_ColN"), FVector(-1620, 360, 170), FVector(45, 45, 340), TEXT("Travertine"));
	SpawnBoxBlock(TEXT("Portico_ColS"), FVector(-1620, -360, 170), FVector(45, 45, 340), TEXT("Travertine"));

	// Reception benches on south side (clear walking aisle down center X=-1350..-420)
	SpawnBoxBlock(TEXT("Entrance_Bench"), FVector(-880, -320, 24), FVector(190, 58, 48), TEXT("Walnut"));
	SpawnBoxBlock(TEXT("Entrance_PlanterNW"), FVector(-1280, 330, 32), FVector(110, 80, 64), TEXT("Slate"));

	// Interactive Reception Concierge Desk (north-center of reception)
	SpawnProp(FVector(-760, 260, 0), FRotator(0, -90, 0), EVillaPropKind::ConciergeKiosk, TEXT("Reception Concierge Desk"), true);
}

void AVillaArchitectureBuilder::BuildZone2_MainLivingRoom()
{
	// Area Rug (thin 2cm slab)
	SpawnBoxBlock(TEXT("Living_Rug"), FVector(110, -40, 1.0f), FVector(420, 360, 2.0f), TEXT("AccentFabric"), false);

	// L-Shaped Sectional Sofa
	AddSofaAssembly(TEXT("Living_SofaMain"), FVector(-60, -40, 0), 0.0f, 320.0f, 95.0f);
	AddSofaAssembly(TEXT("Living_SofaWing"), FVector(110, -230, 0), 90.0f, 240.0f, 90.0f);

	// Travertine Coffee Table
	SpawnBoxBlock(TEXT("Living_CoffeeTable"), FVector(110, -20, 22), FVector(115, 160, 44), TEXT("Marble"));

	// Interactive Architectural Fireplace Hearth on South-West Living Pier
	SpawnProp(FVector(290, -480, 0), FRotator(0, 90, 0), EVillaPropKind::FireplaceHearth, TEXT("Living Hearth"), true);
}

void AVillaArchitectureBuilder::BuildZone3_KitchenAndDining()
{
	// Monolithic Marble Kitchen Island (West side of Kitchen/Dining)
	SpawnBoxBlock(TEXT("Kitchen_IslandBase"), FVector(-130, 1080, 46), FVector(105, 290, 92), TEXT("Marble"));
	SpawnBoxBlock(TEXT("Kitchen_BackCounter"), FVector(-290, 1380, 46), FVector(280, 72, 92), TEXT("Walnut"));
	SpawnBoxBlock(TEXT("Kitchen_UpperCab"), FVector(-290, 1410, 235), FVector(280, 46, 95), TEXT("Walnut"));

	// Bar stools along east side of island
	for (int32 i = 0; i < 3; ++i)
	{
		const float YPos = 980.0f + i * 95.0f;
		SpawnCylinderBlock(FName(*FString::Printf(TEXT("Kitchen_Stool_%d"), i)), FVector(-45, YPos, 33), FVector(38, 38, 66), TEXT("Brass"), false);
	}

	// Interactive Kitchen Espresso Bar on island
	SpawnProp(FVector(-130, 980, 92), FRotator::ZeroRotator, EVillaPropKind::KitchenEspressoBar, TEXT("Espresso Bar"), true);

	// 8-Seat Walnut Dining Table (East side of Kitchen/Dining)
	SpawnBoxBlock(TEXT("Dining_TableTop"), FVector(300, 1060, 76), FVector(120, 260, 10), TEXT("Walnut"));
	SpawnBoxBlock(TEXT("Dining_PedestalA"), FVector(300, 975, 38), FVector(65, 28, 74), TEXT("Slate"));
	SpawnBoxBlock(TEXT("Dining_PedestalB"), FVector(300, 1145, 38), FVector(65, 28, 74), TEXT("Slate"));
	SpawnBoxBlock(TEXT("Dining_Pendant"), FVector(300, 1060, 245), FVector(16, 180, 12), TEXT("Brass"), false);

	for (int32 i = 0; i < 3; ++i)
	{
		const float YPos = 975.0f + i * 85.0f;
		AddDiningChair(FName(*FString::Printf(TEXT("Chair_W_%d"), i)), FVector(205, YPos, 0), 0.0f);
		AddDiningChair(FName(*FString::Printf(TEXT("Chair_E_%d"), i)), FVector(395, YPos, 0), 180.0f);
	}
}

void AVillaArchitectureBuilder::BuildZone4_GardenAndSwimmingPool()
{
	// Real Procedural Swimming Pool Basin + Water Surface at Center (1425, 200, 0)
	if (UWorld* World = GetWorld())
	{
		FActorSpawnParameters Params;
		Params.Owner = this;
		if (AVillaPoolWaterActor* Pool = World->SpawnActor<AVillaPoolWaterActor>(FVector(1425, 200, 0), FRotator::ZeroRotator, Params))
		{
			Pool->ConfigurePool(750.0f, 800.0f, 150.0f);
		}
	}

	// Poolside Loungers (2 West, 2 North)
	SpawnBoxBlock(TEXT("Pool_Lounger1"), FVector(840, 60, 20), FVector(205, 76, 36), TEXT("Fabric"));
	SpawnBoxBlock(TEXT("Pool_Lounger2"), FVector(840, 240, 20), FVector(205, 76, 36), TEXT("Fabric"));
	SpawnBoxBlock(TEXT("Pool_Lounger3"), FVector(840, 420, 20), FVector(205, 76, 36), TEXT("Fabric"));

	// Poolside Firepit Lounge (North Pool Terrace)
	SpawnProp(FVector(1400, 1080, -2), FRotator::ZeroRotator, EVillaPropKind::PoolFirepit, TEXT("Poolside Firepit"), true);
	AddSofaAssembly(TEXT("Pool_FireSofaN"), FVector(1400, 1270, -2), -90.0f, 220.0f, 80.0f);
	AddSofaAssembly(TEXT("Pool_FireSofaE"), FVector(1600, 1080, -2), 180.0f, 220.0f, 80.0f);

	// Instanced Garden Cypress Trees, Hedges, Stepping Stones, and Bollard Lights
	AddCypressTree(FVector(2160, 1180, -4), 1.15f);
	AddCypressTree(FVector(2440, 620, -4), 1.35f);
	AddCypressTree(FVector(2380, -40, -4), 1.25f);
	AddCypressTree(FVector(2460, -760, -4), 1.10f);
	AddCypressTree(FVector(2200, -1380, -4), 1.20f);
	AddCypressTree(FVector(-1560, 1120, -4), 1.05f);
	AddCypressTree(FVector(-1560, -1120, -4), 1.10f);

	if (HedgeAndPlanterISM)
	{
		HedgeAndPlanterISM->AddInstance(FTransform(FRotator::ZeroRotator, FVector(2620, 100, 52), FVector(0.9f, 22.0f, 1.1f)), true);
		HedgeAndPlanterISM->AddInstance(FTransform(FRotator::ZeroRotator, FVector(2180, 1460, 52), FVector(6.5f, 0.9f, 1.1f)), true);
		HedgeAndPlanterISM->AddInstance(FTransform(FRotator::ZeroRotator, FVector(2180, -1580, 52), FVector(6.5f, 0.9f, 1.1f)), true);
	}

	if (GardenSteppingStoneISM)
	{
		for (int32 s = 0; s < 6; ++s)
		{
			GardenSteppingStoneISM->AddInstance(
				FTransform(FRotator::ZeroRotator, FVector(2050.0f + s * 95.0f, 200.0f, -1.5f), FVector(0.70f, 1.15f, 0.05f)),
				true);
		}
	}

	if (BollardPostISM)
	{
		const TArray<FVector> Bollards = {
			FVector(920, -420, 36), FVector(920, 780, 36),
			FVector(1890, -420, 36), FVector(1890, 780, 36),
			FVector(1480, -720, 36), FVector(1480, -1320, 36),
			FVector(-1520, 260, 36), FVector(-1520, -260, 36)
		};
		for (const FVector& Pos : Bollards)
		{
			BollardPostISM->AddInstance(FTransform(FRotator::ZeroRotator, Pos, FVector(0.16f, 0.16f, 0.78f)), true);
		}
	}
}

void AVillaArchitectureBuilder::BuildZone5_BedroomsAndPrivateSuites()
{
	// Suite partition wall at X = -820 with wide internal doorway Y[-1160..-920]
	AddWallSegment(TEXT("Suite_DividerN"), FVector(-820, -920, 0), FVector(-798, -550, 340));
	AddWallSegment(TEXT("Suite_DividerS"), FVector(-820, -1550, 0), FVector(-798, -1160, 340));

	// Master Suite Bed (West Suite)
	SpawnBoxBlock(TEXT("Suite_MasterFrame"), FVector(-1160, -1120, 22), FVector(230, 195, 44), TEXT("Walnut"));
	SpawnBoxBlock(TEXT("Suite_MasterMattress"), FVector(-1145, -1120, 52), FVector(205, 180, 24), TEXT("Fabric"));
	SpawnBoxBlock(TEXT("Suite_MasterHeadboard"), FVector(-1285, -1120, 78), FVector(18, 220, 156), TEXT("AccentFabric"));
	SpawnBoxBlock(TEXT("Suite_MasterWardrobe"), FVector(-1080, -1485, 115), FVector(220, 68, 230), TEXT("Walnut"));

	// Guest Suite Bed (East Suite)
	SpawnBoxBlock(TEXT("Suite_GuestFrame"), FVector(-500, -1240, 22), FVector(220, 175, 44), TEXT("Walnut"));
	SpawnBoxBlock(TEXT("Suite_GuestMattress"), FVector(-500, -1225, 52), FVector(195, 160, 24), TEXT("Fabric"));
	SpawnBoxBlock(TEXT("Suite_GuestHeadboard"), FVector(-500, -1355, 75), FVector(195, 18, 150), TEXT("AccentFabric"));
}

void AVillaArchitectureBuilder::BuildZone6_ConversationAndSocialLounge()
{
	// U-shaped social lounge sofas
	AddSofaAssembly(TEXT("Lounge_SofaN"), FVector(-900, 1260, 0), -90.0f, 300.0f, 92.0f);
	AddSofaAssembly(TEXT("Lounge_SofaW"), FVector(-1160, 980, 0), 0.0f, 240.0f, 92.0f);
	AddSofaAssembly(TEXT("Lounge_SofaS"), FVector(-900, 740, 0), 90.0f, 240.0f, 92.0f);

	// Central Lounge Table
	SpawnCylinderBlock(TEXT("Lounge_CenterTable"), FVector(-900, 1000, 20), FVector(140, 140, 40), TEXT("Walnut"), true);

	// Instanced Acoustic Vertical Timber Wall Slats along West Lounge Wall
	if (TimberSlatISM)
	{
		for (int32 i = 0; i < 14; ++i)
		{
			const float YPos = 640.0f + i * 58.0f;
			TimberSlatISM->AddInstance(FTransform(FRotator::ZeroRotator, FVector(-1365, YPos, 170), FVector(0.08f, 0.14f, 3.2f)), true);
		}
	}

	// Interactive Media / Conversation Screen on West Wall
	SpawnProp(FVector(-1355, 1000, 0), FRotator::ZeroRotator, EVillaPropKind::EntertainmentScreen, TEXT("Social Media Wall"), true);
}

void AVillaArchitectureBuilder::BuildZone7_OutdoorRecreationArea()
{
	// Louvered Architectural Pergola (X[920..1760], Y[-1420..-880]) using instanced timber louvers
	const TArray<FVector> PostPositions = {
		FVector(940, -1400, 155), FVector(1740, -1400, 155),
		FVector(940, -900, 155), FVector(1740, -900, 155)
	};
	for (int32 i = 0; i < PostPositions.Num(); ++i)
	{
		SpawnBoxBlock(FName(*FString::Printf(TEXT("Pergola_Post_%d"), i)), PostPositions[i], FVector(24, 24, 310), TEXT("Slate"));
	}
	SpawnBoxBlock(TEXT("Pergola_BeamN"), FVector(1340, -900, 315), FVector(840, 24, 24), TEXT("Slate"));
	SpawnBoxBlock(TEXT("Pergola_BeamS"), FVector(1340, -1400, 315), FVector(840, 24, 24), TEXT("Slate"));

	if (TimberSlatISM)
	{
		for (int32 i = 0; i < 12; ++i)
		{
			const float XPos = 970.0f + i * 68.0f;
			TimberSlatISM->AddInstance(FTransform(FRotator::ZeroRotator, FVector(XPos, -1150, 326), FVector(0.12f, 5.2f, 0.16f)), true);
		}
	}

	// Interactive Outdoor Recreation Table under Pergola
	SpawnProp(FVector(1280, -1150, -2), FRotator::ZeroRotator, EVillaPropKind::RecreationTable, TEXT("Recreation Court Table"), true);

	// Outdoor Beverage Counter & Lounge Seating
	SpawnBoxBlock(TEXT("Rec_OutdoorBar"), FVector(1640, -1150, 48), FVector(76, 220, 96), TEXT("Travertine"));
	AddSofaAssembly(TEXT("Rec_LoungeBench"), FVector(860, -1150, -2), 0.0f, 210.0f, 82.0f);
}

void AVillaArchitectureBuilder::SpawnDoor(
	const FVector& Location,
	const FRotator& Rotation,
	const FString& Label,
	EVillaDoorStyle Style,
	float WidthCm,
	float HeightCm,
	bool bStartOpen)
{
	if (!HasAuthority())
	{
		return;
	}
	if (UWorld* World = GetWorld())
	{
		FActorSpawnParameters Params;
		Params.Owner = this;
		if (AVillaDoorActor* Door = World->SpawnActor<AVillaDoorActor>(Location, Rotation, Params))
		{
			Door->ConfigureDoor(Label, Style, WidthCm, HeightCm, bStartOpen);
		}
	}
}

void AVillaArchitectureBuilder::SpawnProp(
	const FVector& Location,
	const FRotator& Rotation,
	EVillaPropKind Kind,
	const FString& Title,
	bool bInitialActive)
{
	if (!HasAuthority())
	{
		return;
	}
	if (UWorld* World = GetWorld())
	{
		FActorSpawnParameters Params;
		Params.Owner = this;
		if (AVillaInteractableProp* Prop = World->SpawnActor<AVillaInteractableProp>(Location, Rotation, Params))
		{
			Prop->ConfigureProp(Kind, Title, bInitialActive);
		}
	}
}

void AVillaArchitectureBuilder::SpawnZoneTrigger(EVillaZoneId ZoneId, const FVector& CenterCm, const FVector& ExtentCm)
{
	if (UWorld* World = GetWorld())
	{
		FActorSpawnParameters Params;
		Params.Owner = this;
		if (AVillaZoneVolume* Vol = World->SpawnActor<AVillaZoneVolume>(CenterCm, FRotator::ZeroRotator, Params))
		{
			Vol->ZoneId = ZoneId;
			Vol->VolumeExtentCm = ExtentCm;
		}
	}
}

void AVillaArchitectureBuilder::BuildDoorsLightingAndZoneVolumes()
{
	// Connected Doorways across the 7 Villa Zones
	SpawnDoor(FVector(-388, 0, 0), FRotator::ZeroRotator, TEXT("Main Living Glass Doors"), EVillaDoorStyle::DoubleSwingGlass, 260.0f, 260.0f, true);
	SpawnDoor(FVector(-388, 1010, 0), FRotator::ZeroRotator, TEXT("Social Lounge Acoustic Doors"), EVillaDoorStyle::SlidingDoubleGlass, 260.0f, 260.0f, false);
	SpawnDoor(FVector(-290, -538, 0), FRotator(0, 90, 0), TEXT("Private Suite Door"), EVillaDoorStyle::HingedSingle, 200.0f, 260.0f, false);
	SpawnDoor(FVector(588, 0, 0), FRotator::ZeroRotator, TEXT("Pool Terrace Glass Sliders"), EVillaDoorStyle::SlidingDoubleGlass, 440.0f, 260.0f, true);
	SpawnDoor(FVector(588, 970, 0), FRotator::ZeroRotator, TEXT("Dining Patio Sliders"), EVillaDoorStyle::SlidingDoubleGlass, 300.0f, 260.0f, false);

	// Locate or spawn AVillaLightingController and populate zoned non-shadowed warm lights
	UWorld* World = GetWorld();
	if (World)
	{
		for (TActorIterator<AVillaLightingController> It(World); It; ++It)
		{
			LightingController = *It;
			break;
		}
		if (!LightingController && HasAuthority())
		{
			FActorSpawnParameters Params;
			Params.Owner = this;
			LightingController = World->SpawnActor<AVillaLightingController>(FVector::ZeroVector, FRotator::ZeroRotator, Params);
		}
	}

	if (LightingController)
	{
		const FLinearColor Warm2700K(1.0f, 0.84f, 0.64f, 1.0f);
		const FLinearColor Neutral3500K(1.0f, 0.92f, 0.82f, 1.0f);

		// 1. Entrance & Reception
		LightingController->AddArchitecturalPointLight(FVector(-920, 0, 300), Warm2700K, 1400.0f, 4600.0f, 750.0f);
		// 2. Main Living Room
		LightingController->AddArchitecturalPointLight(FVector(100, 0, 350), Warm2700K, 1800.0f, 5400.0f, 950.0f);
		// 3. Kitchen & Dining
		LightingController->AddArchitecturalPointLight(FVector(110, 1060, 320), Neutral3500K, 1800.0f, 5200.0f, 900.0f);
		// 4. Garden & Pool Deck accent
		LightingController->AddArchitecturalPointLight(FVector(1400, 980, 220), Warm2700K, 400.0f, 4200.0f, 900.0f);
		// 5. Private Suites
		LightingController->AddArchitecturalPointLight(FVector(-1080, -1050, 290), Warm2700K, 1100.0f, 3800.0f, 780.0f);
		LightingController->AddArchitecturalPointLight(FVector(-520, -1050, 290), Warm2700K, 1100.0f, 3800.0f, 750.0f);
		// 6. Conversation & Social Lounge
		LightingController->AddArchitecturalPointLight(FVector(-900, 1020, 290), Warm2700K, 1200.0f, 4400.0f, 800.0f);
		// 7. Outdoor Recreation Pergola
		LightingController->AddArchitecturalPointLight(FVector(1340, -1150, 270), Warm2700K, 300.0f, 4400.0f, 880.0f);
	}

	// Zone Volume overlaps syncing UVillaZoneStreamingSubsystem + Backend presence
	SpawnZoneTrigger(EVillaZoneId::LivingLounge, FVector(100, 0, 160), FVector(500, 520, 180));
	SpawnZoneTrigger(EVillaZoneId::OpenKitchen, FVector(-140, 1020, 160), FVector(260, 440, 180));
	SpawnZoneTrigger(EVillaZoneId::Dining, FVector(320, 1020, 160), FVector(260, 440, 180));
	SpawnZoneTrigger(EVillaZoneId::PoolDeck, FVector(1320, 200, 160), FVector(650, 750, 220));
	SpawnZoneTrigger(EVillaZoneId::Garden, FVector(2300, 0, 160), FVector(450, 1400, 220));
	SpawnZoneTrigger(EVillaZoneId::Terrace, FVector(1320, -1150, 160), FVector(650, 480, 200));
	SpawnZoneTrigger(EVillaZoneId::EntertainmentLounge, FVector(-900, 1020, 160), FVector(480, 460, 180));
}
