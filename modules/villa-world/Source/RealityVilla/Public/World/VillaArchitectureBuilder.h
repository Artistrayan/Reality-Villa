#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "World/VillaWorldTypes.h"
#include "VillaArchitectureBuilder.generated.h"

class AVillaDoorActor;
class AVillaInteractableProp;
class AVillaLightingController;
class AVillaPoolWaterActor;
class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UStaticMesh;

/**
 * Coherent architectural builder constructing the complete 7-zone Reality Villa
 * environment in Unreal Engine 5.9 with connected walkable thresholds, PBR materials,
 * collision, furniture, recessed pool, instanced vegetation, and day/night lighting.
 */
UCLASS(Blueprintable)
class REALITYVILLA_API AVillaArchitectureBuilder : public AActor
{
	GENERATED_BODY()

public:
	AVillaArchitectureBuilder();

	virtual void BeginPlay() override;

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Architecture")
	void BuildCompleteVillaIfNeeded();

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Architecture")
	static FTransform GetMainEntranceSpawnTransform();

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Architecture")
	static EVillaArchitecturalRoom GetArchitecturalRoomForLocation(const FVector& WorldLocation);

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Architecture")
	static FString GetRoomDisplayName(EVillaArchitecturalRoom Room);

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Architecture")
	static EVillaZoneId MapRoomToApiZone(EVillaArchitecturalRoom Room);

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "RealityVilla|Architecture")
	bool bBuiltOnConstruct = false;

protected:
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Architecture")
	TObjectPtr<USceneComponent> VillaRoot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Architecture")
	TObjectPtr<UInstancedStaticMeshComponent> FoliageTrunkISM;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Architecture")
	TObjectPtr<UInstancedStaticMeshComponent> FoliageCanopyISM;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Architecture")
	TObjectPtr<UInstancedStaticMeshComponent> HedgeAndPlanterISM;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Architecture")
	TObjectPtr<UInstancedStaticMeshComponent> TimberSlatISM;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Architecture")
	TObjectPtr<UInstancedStaticMeshComponent> GardenSteppingStoneISM;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Architecture")
	TObjectPtr<UInstancedStaticMeshComponent> BollardPostISM;

private:
	UPROPERTY(Transient)
	TMap<FName, TObjectPtr<UMaterialInstanceDynamic>> MaterialPalette;

	UPROPERTY(Transient)
	TObjectPtr<UStaticMesh> CubeMesh;

	UPROPERTY(Transient)
	TObjectPtr<UStaticMesh> CylinderMesh;

	UPROPERTY(Transient)
	TObjectPtr<UStaticMesh> SphereMesh;

	UPROPERTY(Transient)
	TObjectPtr<AVillaLightingController> LightingController;

	void InitializeMaterialsAndMeshes();
	void RegisterPaletteMaterial(FName Key, const TCHAR* OptionalAssetPath, const FLinearColor& Color, float Roughness, float Metallic = 0.0f);
	UMaterialInterface* GetPaletteMaterial(FName Key) const;

	UStaticMeshComponent* SpawnBoxBlock(
		const FName& Name,
		const FVector& CenterCm,
		const FVector& SizeCm,
		FName MaterialKey,
		bool bCastShadow = true,
		const FRotator& Rotation = FRotator::ZeroRotator);

	UStaticMeshComponent* SpawnCylinderBlock(
		const FName& Name,
		const FVector& CenterCm,
		const FVector& SizeCm,
		FName MaterialKey,
		bool bCastShadow = true);

	void BuildSiteSlabsAndPerimeter();
	void BuildStructuralWallsAndOpenings();
	void BuildZone1_MainEntranceAndReception();
	void BuildZone2_MainLivingRoom();
	void BuildZone3_KitchenAndDining();
	void BuildZone4_GardenAndSwimmingPool();
	void BuildZone5_BedroomsAndPrivateSuites();
	void BuildZone6_ConversationAndSocialLounge();
	void BuildZone7_OutdoorRecreationArea();
	void BuildDoorsLightingAndZoneVolumes();

	void SpawnDoor(const FVector& Location, const FRotator& Rotation, const FString& Label, EVillaDoorStyle Style, float WidthCm, float HeightCm, bool bStartOpen);
	void SpawnProp(const FVector& Location, const FRotator& Rotation, EVillaPropKind Kind, const FString& Title, bool bInitialActive);
	void SpawnZoneTrigger(EVillaZoneId ZoneId, const FVector& CenterCm, const FVector& ExtentCm);
	void AddWallSegment(const FName& Name, const FVector& MinCm, const FVector& MaxCm, FName MaterialKey = TEXT("Plaster"));
	void AddSofaAssembly(const FName& Prefix, const FVector& CenterCm, float YawDeg, float LengthCm, float DepthCm);
	void AddDiningChair(const FName& Prefix, const FVector& PosCm, float YawDeg);
	void AddCypressTree(const FVector& BaseLocationCm, float HeightScale);
};
