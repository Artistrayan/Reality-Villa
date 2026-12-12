#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "World/VillaWorldTypes.h"
#include "VillaLightingController.generated.h"

class UDirectionalLightComponent;
class UExponentialHeightFogComponent;
class UPointLightComponent;
class USkyAtmosphereComponent;
class USkyLightComponent;

/**
 * Mobile-compatible Daylight & Night architectural lighting controller.
 * Manages sun/moon directional light, skylight, atmosphere, height fog,
 * and zoned non-shadowed warm interior/garden accent lights without assuming Lumen.
 */
UCLASS(Blueprintable)
class REALITYVILLA_API AVillaLightingController : public AActor
{
	GENERATED_BODY()

public:
	AVillaLightingController();

	virtual void BeginPlay() override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Lighting")
	void SetLightingPreset(EVillaLightingPreset NewPreset);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Lighting")
	void ToggleLightingPreset();

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Lighting")
	EVillaLightingPreset GetLightingPreset() const { return ActivePreset; }

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Lighting")
	void AddArchitecturalPointLight(const FVector& WorldLocation, const FLinearColor& Color, float DaylightIntensity, float NightIntensity, float RadiusCm);

protected:
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Lighting")
	TObjectPtr<USceneComponent> LightingRoot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Lighting")
	TObjectPtr<UDirectionalLightComponent> SunDirectionalLight;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Lighting")
	TObjectPtr<USkyLightComponent> AmbientSkyLight;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Lighting")
	TObjectPtr<USkyAtmosphereComponent> SkyAtmosphere;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Lighting")
	TObjectPtr<UExponentialHeightFogComponent> AtmosphericFog;

	UPROPERTY(ReplicatedUsing = OnRep_ActivePreset, EditAnywhere, BlueprintReadOnly, Category = "RealityVilla|Lighting")
	EVillaLightingPreset ActivePreset = EVillaLightingPreset::Daylight;

	UFUNCTION()
	void OnRep_ActivePreset();

private:
	struct FManagedAccentLight
	{
		TWeakObjectPtr<UPointLightComponent> Component;
		float DayIntensity = 1200.0f;
		float NightIntensity = 4200.0f;
	};

	TArray<FManagedAccentLight> ManagedAccentLights;

	void ApplyPresetVisuals();
};
