#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "World/VillaWorldTypes.h"
#include "VillaZoneStreamingSubsystem.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FOnVillaZoneActivated, EVillaZoneId, ActiveZone, EVillaStreamingGroup, ActiveGroup);

/**
 * Spatial catalog and dynamic Level Streaming coordinator for the 7 Villa regions.
 * Prevents loading all exterior and interior regions simultaneously into Android RAM.
 */
UCLASS()
class REALITYVILLA_API UVillaZoneStreamingSubsystem : public UWorldSubsystem
{
	GENERATED_BODY()

public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	virtual void Deinitialize() override;

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Zones")
	const TArray<FVillaZoneDefinition>& GetAllZones() const { return ZoneCatalog; }

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Zones")
	bool GetZoneDefinition(EVillaZoneId ZoneId, FVillaZoneDefinition& OutDef) const;

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Zones")
	void ActivateZoneForStreaming(EVillaZoneId ZoneId);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Zones")
	void SetAllowSimultaneousGroups(bool bAllowAllGroups);

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Zones")
	EVillaZoneId GetCurrentActiveZone() const { return CurrentActiveZone; }

	UPROPERTY(BlueprintAssignable, Category = "RealityVilla|Zones")
	FOnVillaZoneActivated OnZoneActivated;

	static TArray<FVillaZoneDefinition> BuildCanonicalZoneCatalog();

private:
	TArray<FVillaZoneDefinition> ZoneCatalog;
	TSet<FName> LoadedStreamLevels;
	EVillaZoneId CurrentActiveZone = EVillaZoneId::LivingLounge;
	EVillaStreamingGroup CurrentStreamingGroup = EVillaStreamingGroup::CentralInterior;
	bool bAllowAllStreamingGroups = false;

	void ReconcileStreamingGroup(EVillaStreamingGroup TargetGroup);
};
