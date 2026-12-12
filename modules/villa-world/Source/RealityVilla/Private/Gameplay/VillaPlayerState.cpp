#include "Gameplay/VillaPlayerState.h"
#include "Misc/DateTime.h"
#include "Net/UnrealNetwork.h"

AVillaPlayerState::AVillaPlayerState()
{
	bReplicates = true;
	SetNetUpdateFrequency(10.0f);
}

void AVillaPlayerState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);

	DOREPLIFETIME(AVillaPlayerState, ParticipantUid);
	DOREPLIFETIME(AVillaPlayerState, BackendRole);
	DOREPLIFETIME(AVillaPlayerState, ActiveInstanceId);
	DOREPLIFETIME(AVillaPlayerState, PresenceStatus);
	DOREPLIFETIME(AVillaPlayerState, CurrentZoneId);
	DOREPLIFETIME(AVillaPlayerState, LastHeartbeatUtc);
}

void AVillaPlayerState::ServerSetIdentity(const FString& InUid, const FString& InRole, const FString& InInstanceId)
{
	if (!HasAuthority())
	{
		return;
	}
	ParticipantUid = InUid;
	BackendRole = InRole;
	ActiveInstanceId = InInstanceId;
	ForceNetUpdate();
}

void AVillaPlayerState::ServerSetPresenceStatus(EVillaPresenceStatus NewStatus)
{
	if (!HasAuthority())
	{
		return;
	}
	PresenceStatus = NewStatus;
	LastHeartbeatUtc = FDateTime::UtcNow().ToIso8601();
	OnPresenceChanged.Broadcast(PresenceStatus);
	ForceNetUpdate();
}

void AVillaPlayerState::ServerSetCurrentZone(EVillaZoneId NewZoneId)
{
	if (!HasAuthority())
	{
		return;
	}
	if (CurrentZoneId != NewZoneId)
	{
		CurrentZoneId = NewZoneId;
		LastHeartbeatUtc = FDateTime::UtcNow().ToIso8601();
		OnZoneChanged.Broadcast(CurrentZoneId);
		ForceNetUpdate();
	}
}

void AVillaPlayerState::OnRep_PresenceStatus()
{
	OnPresenceChanged.Broadcast(PresenceStatus);
}

void AVillaPlayerState::OnRep_CurrentZoneId()
{
	OnZoneChanged.Broadcast(CurrentZoneId);
}
