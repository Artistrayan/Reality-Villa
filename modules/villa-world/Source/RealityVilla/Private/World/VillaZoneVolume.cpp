#include "World/VillaZoneVolume.h"
#include "Gameplay/VillaCharacter.h"
#include "World/VillaZoneStreamingSubsystem.h"
#include "Components/BoxComponent.h"

AVillaZoneVolume::AVillaZoneVolume()
{
	PrimaryActorTick.bCanEverTick = false;
	bReplicates = false;

	ZoneBounds = CreateDefaultSubobject<UBoxComponent>(TEXT("ZoneBounds"));
	ZoneBounds->InitBoxExtent(VolumeExtentCm);
	ZoneBounds->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
	ZoneBounds->SetCollisionResponseToAllChannels(ECR_Ignore);
	ZoneBounds->SetCollisionResponseToChannel(ECC_Pawn, ECR_Overlap);
	ZoneBounds->SetGenerateOverlapEvents(true);
	RootComponent = ZoneBounds;
}

void AVillaZoneVolume::BeginPlay()
{
	Super::BeginPlay();

	if (ZoneBounds)
	{
		ZoneBounds->SetBoxExtent(VolumeExtentCm);
		ZoneBounds->OnComponentBeginOverlap.AddDynamic(this, &AVillaZoneVolume::HandleZoneBeginOverlap);
	}
}

void AVillaZoneVolume::HandleZoneBeginOverlap(
	UPrimitiveComponent* /*OverlappedComp*/,
	AActor* OtherActor,
	UPrimitiveComponent* /*OtherComp*/,
	int32 /*OtherBodyIndex*/,
	bool /*bFromSweep*/,
	const FHitResult& /*SweepResult*/)
{
	AVillaCharacter* Character = Cast<AVillaCharacter>(OtherActor);
	if (!Character || !Character->IsLocallyControlled())
	{
		return;
	}

	if (UWorld* World = GetWorld())
	{
		if (UVillaZoneStreamingSubsystem* Streamer = World->GetSubsystem<UVillaZoneStreamingSubsystem>())
		{
			Streamer->ActivateZoneForStreaming(ZoneId);
		}
	}

	Character->ServerNotifyZoneEntered(ZoneId);
}
