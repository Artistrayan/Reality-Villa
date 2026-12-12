#include "Performance/VillaGraphicsSettingsSubsystem.h"
#include "RealityVilla.h"
#include "World/VillaZoneStreamingSubsystem.h"
#include "Engine/Engine.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "GameFramework/GameUserSettings.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformMemory.h"

void UVillaGraphicsSettingsSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);

#if PLATFORM_ANDROID
	const FPlatformMemoryConstants MemConst = FPlatformMemory::GetConstants();
	const int64 TotalRamMb = static_cast<int64>(MemConst.TotalPhysical / (1024ULL * 1024ULL));
	if (TotalRamMb > 0 && TotalRamMb <= 4608)
	{
		ApplyQualityTier(EVillaQualityTier::Low, false);
		return;
	}
	ApplyQualityTier(EVillaQualityTier::Medium, false);
#else
	ApplyQualityTier(EVillaQualityTier::High, false);
#endif
}

int32 UVillaGraphicsSettingsSubsystem::GetPoolSizeMbForTier(EVillaQualityTier Tier)
{
	switch (Tier)
	{
	case EVillaQualityTier::Low:
		return 300;
	case EVillaQualityTier::Medium:
		return 600;
	case EVillaQualityTier::High:
	default:
		return 1200;
	}
}

float UVillaGraphicsSettingsSubsystem::GetScreenPercentageForTier(EVillaQualityTier Tier)
{
	switch (Tier)
	{
	case EVillaQualityTier::Low:
		return 70.0f;
	case EVillaQualityTier::Medium:
		return 85.0f;
	case EVillaQualityTier::High:
	default:
		return 100.0f;
	}
}

void UVillaGraphicsSettingsSubsystem::ApplyQualityTier(EVillaQualityTier Tier, bool bPersistUserSettings)
{
	ActiveTier = Tier;

	if (IsRunningDedicatedServer())
	{
		return;
	}

	const int32 QualityLevel = (Tier == EVillaQualityTier::Low) ? 0 : ((Tier == EVillaQualityTier::Medium) ? 1 : 2);
	const int32 PoolSizeMb = GetPoolSizeMbForTier(Tier);
	const float ScreenPct = GetScreenPercentageForTier(Tier);

	if (UGameUserSettings* Settings = GEngine ? GEngine->GetGameUserSettings() : nullptr)
	{
		Settings->SetViewDistanceQuality(QualityLevel);
		Settings->SetShadowQuality(QualityLevel);
		Settings->SetTextureQuality(QualityLevel);
		Settings->SetFoliageQuality(QualityLevel);
		Settings->SetVisualEffectQuality(QualityLevel);
		Settings->SetResolutionScaleNormalized(ScreenPct / 100.0f);
		Settings->ApplySettings(!bPersistUserSettings);
	}

	if (IConsoleVariable* PoolVar = IConsoleManager::Get().FindConsoleVariable(TEXT("r.Streaming.PoolSize")))
	{
		PoolVar->Set(PoolSizeMb, ECVF_SetByCode);
	}
	if (IConsoleVariable* ScreenPctVar = IConsoleManager::Get().FindConsoleVariable(TEXT("r.ScreenPercentage")))
	{
		ScreenPctVar->Set(ScreenPct, ECVF_SetByCode);
	}

	if (UGameInstance* GI = GetGameInstance())
	{
		if (UWorld* World = GI->GetWorld())
		{
			if (UVillaZoneStreamingSubsystem* Streamer = World->GetSubsystem<UVillaZoneStreamingSubsystem>())
			{
				Streamer->SetAllowSimultaneousGroups(Tier == EVillaQualityTier::High);
			}
		}
	}

	UE_LOG(LogRealityVilla, Log, TEXT("Applied quality tier=%d (StreamingPool=%dMB, ScreenPct=%.0f%%)"),
		QualityLevel, PoolSizeMb, ScreenPct);
}

int64 UVillaGraphicsSettingsSubsystem::GetUsedPhysicalMemoryMb() const
{
	const FPlatformMemoryStats Stats = FPlatformMemory::GetStats();
	return static_cast<int64>(Stats.UsedPhysical / (1024ULL * 1024ULL));
}
