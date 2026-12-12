#include "World/VillaLightingController.h"
#include "World/VillaPoolWaterActor.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "EngineUtils.h"
#include "Net/UnrealNetwork.h"

AVillaLightingController::AVillaLightingController()
{
	PrimaryActorTick.bCanEverTick = false;
	bReplicates = true;

	LightingRoot = CreateDefaultSubobject<USceneComponent>(TEXT("LightingRoot"));
	RootComponent = LightingRoot;

	SunDirectionalLight = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("SunDirectionalLight"));
	SunDirectionalLight->SetupAttachment(LightingRoot);
	SunDirectionalLight->SetMobility(EComponentMobility::Movable);
	SunDirectionalLight->SetIntensity(7.5f);
	SunDirectionalLight->SetLightColor(FLinearColor(1.0f, 0.94f, 0.85f, 1.0f));
	SunDirectionalLight->SetRelativeRotation(FRotator(-38.0f, -42.0f, 0.0f));
	SunDirectionalLight->SetCastShadows(true);
	SunDirectionalLight->SetAtmosphereSunLight(true);
	SunDirectionalLight->DynamicShadowDistanceMovableLight = 7000.0f;
	SunDirectionalLight->DynamicShadowCascades = 2;

	AmbientSkyLight = CreateDefaultSubobject<USkyLightComponent>(TEXT("AmbientSkyLight"));
	AmbientSkyLight->SetupAttachment(LightingRoot);
	AmbientSkyLight->SetMobility(EComponentMobility::Movable);
	AmbientSkyLight->bRealTimeCapture = false; // Mobile-friendly; avoids per-frame cubemap cost
	AmbientSkyLight->SourceType = ESkyLightSourceType::SLS_CapturedScene;
	AmbientSkyLight->SetIntensity(1.15f);

	SkyAtmosphere = CreateDefaultSubobject<USkyAtmosphereComponent>(TEXT("SkyAtmosphere"));
	SkyAtmosphere->SetupAttachment(LightingRoot);

	AtmosphericFog = CreateDefaultSubobject<UExponentialHeightFogComponent>(TEXT("AtmosphericFog"));
	AtmosphericFog->SetupAttachment(LightingRoot);
	AtmosphericFog->SetFogDensity(0.0045f);
	AtmosphericFog->SetFogHeightFalloff(0.25f);
}

void AVillaLightingController::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);
	DOREPLIFETIME(AVillaLightingController, ActivePreset);
}

void AVillaLightingController::BeginPlay()
{
	Super::BeginPlay();
	ApplyPresetVisuals();
}

void AVillaLightingController::AddArchitecturalPointLight(
	const FVector& WorldLocation,
	const FLinearColor& Color,
	float DaylightIntensity,
	float NightIntensity,
	float RadiusCm)
{
	UPointLightComponent* LightComp = NewObject<UPointLightComponent>(this);
	if (!LightComp)
	{
		return;
	}

	LightComp->RegisterComponent();
	LightComp->AttachToComponent(LightingRoot, FAttachmentTransformRules::KeepWorldTransform);
	LightComp->SetWorldLocation(WorldLocation);
	LightComp->SetLightColor(Color);
	LightComp->SetAttenuationRadius(RadiusCm);
	LightComp->SetCastShadows(false); // Mobile scalability safeguard
	LightComp->SetMobility(EComponentMobility::Movable);

	FManagedAccentLight Entry;
	Entry.Component = LightComp;
	Entry.DayIntensity = DaylightIntensity;
	Entry.NightIntensity = NightIntensity;
	ManagedAccentLights.Add(Entry);

	const bool bNight = (ActivePreset == EVillaLightingPreset::Night);
	LightComp->SetIntensity(bNight ? NightIntensity : DaylightIntensity);
}

void AVillaLightingController::SetLightingPreset(EVillaLightingPreset NewPreset)
{
	ActivePreset = NewPreset;
	ApplyPresetVisuals();
}

void AVillaLightingController::ToggleLightingPreset()
{
	SetLightingPreset(
		ActivePreset == EVillaLightingPreset::Daylight
			? EVillaLightingPreset::Night
			: EVillaLightingPreset::Daylight);
}

void AVillaLightingController::OnRep_ActivePreset()
{
	ApplyPresetVisuals();
}

void AVillaLightingController::ApplyPresetVisuals()
{
	const bool bNight = (ActivePreset == EVillaLightingPreset::Night);

	if (SunDirectionalLight)
	{
		if (bNight)
		{
			SunDirectionalLight->SetRelativeRotation(FRotator(-28.0f, 130.0f, 0.0f));
			SunDirectionalLight->SetIntensity(1.35f);
			SunDirectionalLight->SetLightColor(FLinearColor(0.55f, 0.70f, 0.98f, 1.0f));
		}
		else
		{
			SunDirectionalLight->SetRelativeRotation(FRotator(-38.0f, -42.0f, 0.0f));
			SunDirectionalLight->SetIntensity(7.5f);
			SunDirectionalLight->SetLightColor(FLinearColor(1.0f, 0.94f, 0.85f, 1.0f));
		}
	}

	if (AmbientSkyLight)
	{
		AmbientSkyLight->SetIntensity(bNight ? 0.35f : 1.15f);
		AmbientSkyLight->SetLightColor(
			bNight
				? FLinearColor(0.26f, 0.36f, 0.62f, 1.0f)
				: FLinearColor(0.90f, 0.95f, 1.0f, 1.0f));
		AmbientSkyLight->RecaptureSky();
	}

	if (AtmosphericFog)
	{
		AtmosphericFog->SetFogDensity(bNight ? 0.0085f : 0.0040f);
		AtmosphericFog->SetFogInscatteringColor(
			bNight
				? FLinearColor(0.05f, 0.09f, 0.18f, 1.0f)
				: FLinearColor(0.58f, 0.72f, 0.88f, 1.0f));
	}

	for (const FManagedAccentLight& Entry : ManagedAccentLights)
	{
		if (Entry.Component.IsValid())
		{
			Entry.Component->SetIntensity(bNight ? Entry.NightIntensity : Entry.DayIntensity);
		}
	}

	if (UWorld* World = GetWorld())
	{
		for (TActorIterator<AVillaPoolWaterActor> It(World); It; ++It)
		{
			if (AVillaPoolWaterActor* Pool = *It)
			{
				Pool->SetNightUnderwaterLights(bNight);
			}
		}
	}
}
