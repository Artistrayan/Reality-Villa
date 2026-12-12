#include "World/VillaZoneStreamingSubsystem.h"
#include "RealityVilla.h"
#include "Engine/LatentActionManager.h"
#include "Engine/LevelStreaming.h"
#include "Kismet/GameplayStatics.h"

TArray<FVillaZoneDefinition> UVillaZoneStreamingSubsystem::BuildCanonicalZoneCatalog()
{
	TArray<FVillaZoneDefinition> Zones;
	Zones.Reserve(7);

	auto AddZone = [&Zones](
		EVillaZoneId Id,
		const TCHAR* ApiId,
		const TCHAR* NameText,
		EVillaStreamingGroup Group,
		const TCHAR* PackageName,
		const FVector& AnchorCm,
		float RadiusCm,
		float CullCm)
	{
		FVillaZoneDefinition Def;
		Def.ZoneId = Id;
		Def.ApiZoneId = ApiId;
		Def.DisplayName = FText::FromString(NameText);
		Def.StreamingGroup = Group;
		Def.StreamingLevelPackage = FName(PackageName);
		Def.ZoneAnchorCm = AnchorCm;
		Def.BoundsRadiusCm = RadiusCm;
		Def.MobileCullDistanceCm = CullCm;
		Zones.Add(Def);
	};

	AddZone(EVillaZoneId::PoolDeck, TEXT("zone_pool_deck"), TEXT("Pool & Firepit"),
		EVillaStreamingGroup::ExteriorHydro, TEXT("/Game/Maps/Zones/L_Zone_PoolFirepit"),
		FVector(2400.0, 0.0, 0.0), 1800.0f, 6500.0f);

	AddZone(EVillaZoneId::Garden, TEXT("zone_garden"), TEXT("Garden"),
		EVillaStreamingGroup::ExteriorHydro, TEXT("/Game/Maps/Zones/L_Zone_Garden"),
		FVector(3600.0, -1800.0, -40.0), 2400.0f, 6000.0f);

	AddZone(EVillaZoneId::LivingLounge, TEXT("zone_living_lounge"), TEXT("Living Lounge"),
		EVillaStreamingGroup::CentralInterior, TEXT("/Game/Maps/Zones/L_Zone_LivingLounge"),
		FVector(0.0, 0.0, 0.0), 1400.0f, 4500.0f);

	AddZone(EVillaZoneId::OpenKitchen, TEXT("zone_kitchen"), TEXT("Open Kitchen"),
		EVillaStreamingGroup::CentralInterior, TEXT("/Game/Maps/Zones/L_Zone_OpenKitchen"),
		FVector(-850.0, 750.0, 0.0), 1000.0f, 4000.0f);

	AddZone(EVillaZoneId::Dining, TEXT("zone_dining"), TEXT("Dining"),
		EVillaStreamingGroup::CentralInterior, TEXT("/Game/Maps/Zones/L_Zone_Dining"),
		FVector(450.0, 850.0, 0.0), 1100.0f, 4200.0f);

	AddZone(EVillaZoneId::Terrace, TEXT("zone_terrace"), TEXT("Terrace"),
		EVillaStreamingGroup::ExteriorHydro, TEXT("/Game/Maps/Zones/L_Zone_Terrace"),
		FVector(1350.0, 350.0, 20.0), 1350.0f, 5500.0f);

	AddZone(EVillaZoneId::EntertainmentLounge, TEXT("zone_entertainment"), TEXT("Entertainment Lounge"),
		EVillaStreamingGroup::EntertainmentWing, TEXT("/Game/Maps/Zones/L_Zone_EntertainmentLounge"),
		FVector(-1600.0, -900.0, 0.0), 1300.0f, 4200.0f);

	return Zones;
}

void UVillaZoneStreamingSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	ZoneCatalog = BuildCanonicalZoneCatalog();

#if PLATFORM_ANDROID
	bAllowAllStreamingGroups = false;
#else
	bAllowAllStreamingGroups = true;
#endif
}

void UVillaZoneStreamingSubsystem::Deinitialize()
{
	LoadedStreamLevels.Empty();
	Super::Deinitialize();
}

bool UVillaZoneStreamingSubsystem::GetZoneDefinition(EVillaZoneId ZoneId, FVillaZoneDefinition& OutDef) const
{
	for (const FVillaZoneDefinition& Def : ZoneCatalog)
	{
		if (Def.ZoneId == ZoneId)
		{
			OutDef = Def;
			return true;
		}
	}
	return false;
}

void UVillaZoneStreamingSubsystem::SetAllowSimultaneousGroups(bool bAllowAllGroups)
{
	bAllowAllStreamingGroups = bAllowAllGroups;
	ReconcileStreamingGroup(CurrentStreamingGroup);
}

void UVillaZoneStreamingSubsystem::ActivateZoneForStreaming(EVillaZoneId ZoneId)
{
	FVillaZoneDefinition Def;
	if (!GetZoneDefinition(ZoneId, Def))
	{
		return;
	}

	CurrentActiveZone = ZoneId;
	CurrentStreamingGroup = Def.StreamingGroup;

	if (!IsRunningDedicatedServer())
	{
		ReconcileStreamingGroup(Def.StreamingGroup);
	}

	OnZoneActivated.Broadcast(CurrentActiveZone, CurrentStreamingGroup);
}

void UVillaZoneStreamingSubsystem::ReconcileStreamingGroup(EVillaStreamingGroup TargetGroup)
{
	UWorld* World = GetWorld();
	if (!World || World->IsGameWorld() == false)
	{
		return;
	}

	for (const FVillaZoneDefinition& Def : ZoneCatalog)
	{
		const bool bShouldLoad = bAllowAllStreamingGroups || (Def.StreamingGroup == TargetGroup);
		const FName LevelPkg = Def.StreamingLevelPackage;

		// Only call Load/Unload on sublevels actually registered in the active persistent world
		ULevelStreaming* StreamingLevel = UGameplayStatics::GetStreamingLevel(World, LevelPkg);
		if (!StreamingLevel)
		{
			continue;
		}

		if (bShouldLoad && !LoadedStreamLevels.Contains(LevelPkg))
		{
			FLatentActionInfo LatentInfo;
			UGameplayStatics::LoadStreamLevel(World, LevelPkg, true, false, LatentInfo);
			LoadedStreamLevels.Add(LevelPkg);
		}
		else if (!bShouldLoad && LoadedStreamLevels.Contains(LevelPkg))
		{
			FLatentActionInfo LatentInfo;
			UGameplayStatics::UnloadStreamLevel(World, LevelPkg, LatentInfo, false);
			LoadedStreamLevels.Remove(LevelPkg);
		}
	}
}
