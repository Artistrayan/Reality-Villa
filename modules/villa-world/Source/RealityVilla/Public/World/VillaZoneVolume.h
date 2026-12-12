#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "World/VillaWorldTypes.h"
#include "VillaZoneVolume.generated.h"

class UBoxComponent;

/**
 * Spatial boundary actor representing one of the 7 Villa zones in /Game/Maps/VillaMaster.
 * Contains no placeholder 3D geometry; triggers real zone streaming and server notification.
 */
UCLASS(Blueprintable)
class REALITYVILLA_API AVillaZoneVolume : public AActor
{
	GENERATED_BODY()

public:
	AVillaZoneVolume();

	virtual void BeginPlay() override;

	UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "RealityVilla|Zone")
	EVillaZoneId ZoneId = EVillaZoneId::LivingLounge;

	UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "RealityVilla|Zone")
	FVector VolumeExtentCm = FVector(700.0, 700.0, 300.0);

protected:
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Zone")
	TObjectPtr<UBoxComponent> ZoneBounds;

	UFUNCTION()
	void HandleZoneBeginOverlap(
		UPrimitiveComponent* OverlappedComp,
		AActor* OtherActor,
		UPrimitiveComponent* OtherComp,
		int32 OtherBodyIndex,
		bool bFromSweep,
		const FHitResult& SweepResult);
};
