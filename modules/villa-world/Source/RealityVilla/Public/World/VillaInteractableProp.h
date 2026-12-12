#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "VillaInteractableProp.generated.h"

class UPointLightComponent;
class UStaticMeshComponent;

UENUM(BlueprintType)
enum class EVillaPropKind : uint8
{
	ConciergeKiosk UMETA(DisplayName = "Main Entrance Concierge Desk"),
	FireplaceHearth UMETA(DisplayName = "Living Room Fireplace"),
	PoolFirepit UMETA(DisplayName = "Poolside Firepit"),
	KitchenEspressoBar UMETA(DisplayName = "Kitchen Island Espresso Bar"),
	EntertainmentScreen UMETA(DisplayName = "Social Lounge Media Wall"),
	RecreationTable UMETA(DisplayName = "Outdoor Recreation Table")
};

/**
 * Interactive environmental prop placed inside Villa zones.
 * Toggles warm lighting, fireplace flames, media screen illumination, or displays info.
 */
UCLASS(Blueprintable)
class REALITYVILLA_API AVillaInteractableProp : public AActor
{
	GENERATED_BODY()

public:
	AVillaInteractableProp();

	virtual void BeginPlay() override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Interaction")
	void ConfigureProp(EVillaPropKind InKind, const FString& InTitle, bool bInitialActive = true);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Interaction")
	FString TriggerInteraction();

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Interaction")
	FString GetInteractionPromptText() const;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "RealityVilla|Interaction")
	EVillaPropKind PropKind = EVillaPropKind::FireplaceHearth;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "RealityVilla|Interaction")
	FString PropTitle = TEXT("Villa Feature");

	UPROPERTY(ReplicatedUsing = OnRep_Activated, EditAnywhere, BlueprintReadOnly, Category = "RealityVilla|Interaction")
	bool bIsActivated = true;

protected:
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Interaction")
	TObjectPtr<USceneComponent> RootAnchor;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Interaction")
	TObjectPtr<UStaticMeshComponent> BaseMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Interaction")
	TObjectPtr<UStaticMeshComponent> AccentMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Interaction")
	TObjectPtr<UPointLightComponent> FeatureLight;

	UFUNCTION()
	void OnRep_Activated();

private:
	void RebuildVisuals();
	void ApplyStateVisuals();
};
