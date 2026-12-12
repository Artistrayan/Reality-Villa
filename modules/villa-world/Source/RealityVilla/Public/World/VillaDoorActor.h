#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "VillaDoorActor.generated.h"

class UBoxComponent;
class UMaterialInstanceDynamic;
class UStaticMesh;
class UStaticMeshComponent;

UENUM(BlueprintType)
enum class EVillaDoorStyle : uint8
{
	HingedSingle UMETA(DisplayName = "Hinged Single Door"),
	SlidingDoubleGlass UMETA(DisplayName = "Sliding Double Glass Door"),
	DoubleSwingGlass UMETA(DisplayName = "Double Swing Entrance Door")
};

/**
 * Interactive architectural doorway with real frame + moving leaf collision,
 * network replication, and smooth open/close interpolation.
 */
UCLASS(Blueprintable)
class REALITYVILLA_API AVillaDoorActor : public AActor
{
	GENERATED_BODY()

public:
	AVillaDoorActor();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Door")
	void ConfigureDoor(
		const FString& InDoorLabel,
		EVillaDoorStyle InStyle,
		float InOpeningWidthCm = 240.0f,
		float InOpeningHeightCm = 260.0f,
		bool bStartOpen = false);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Door")
	void ToggleDoor();

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Door")
	void SetDoorOpen(bool bOpen);

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Door")
	bool IsDoorOpen() const { return bIsOpen; }

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Door")
	FString GetInteractionPromptText() const;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "RealityVilla|Door")
	FString DoorLabel = TEXT("Villa Door");

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "RealityVilla|Door")
	EVillaDoorStyle DoorStyle = EVillaDoorStyle::SlidingDoubleGlass;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "RealityVilla|Door")
	float OpeningWidthCm = 240.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "RealityVilla|Door")
	float OpeningHeightCm = 260.0f;

	UPROPERTY(ReplicatedUsing = OnRep_IsOpen, EditAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	bool bIsOpen = false;

protected:
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	TObjectPtr<USceneComponent> RootPivot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	TObjectPtr<UStaticMeshComponent> LeftJambMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	TObjectPtr<UStaticMeshComponent> RightJambMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	TObjectPtr<UStaticMeshComponent> TopLintelMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	TObjectPtr<USceneComponent> LeafPivotA;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	TObjectPtr<USceneComponent> LeafPivotB;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	TObjectPtr<UStaticMeshComponent> LeafMeshA;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	TObjectPtr<UStaticMeshComponent> LeafMeshB;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Door")
	TObjectPtr<UBoxComponent> InteractionVolume;

	UFUNCTION()
	void OnRep_IsOpen();

private:
	float OpenAlpha = 0.0f;
	bool bVisualsBuilt = false;

	void RebuildDoorGeometry();
	void ApplyDoorTransform(float Alpha);
};
