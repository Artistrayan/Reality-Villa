#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "World/VillaWorldTypes.h"
#include "VillaGraphicsSettingsSubsystem.generated.h"

/**
 * Runtime scalability and RAM/Texture pool controller supporting Low, Medium, and High
 * profiles aligned with Config/DefaultScalability.ini and Config/Android/AndroidEngine.ini.
 * Note: Android phone compatibility remains unverified until tested on real physical devices.
 */
UCLASS()
class REALITYVILLA_API UVillaGraphicsSettingsSubsystem : public UGameInstanceSubsystem
{
	GENERATED_BODY()

public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Performance")
	void ApplyQualityTier(EVillaQualityTier Tier, bool bPersistUserSettings = false);

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Performance")
	EVillaQualityTier GetActiveQualityTier() const { return ActiveTier; }

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Performance")
	int32 GetConfiguredStreamingPoolMb() const { return GetPoolSizeMbForTier(ActiveTier); }

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Performance")
	int64 GetUsedPhysicalMemoryMb() const;

	static int32 GetPoolSizeMbForTier(EVillaQualityTier Tier);
	static float GetScreenPercentageForTier(EVillaQualityTier Tier);

private:
	EVillaQualityTier ActiveTier = EVillaQualityTier::Medium;
};
