#include "Gameplay/VillaGameState.h"
#include "Net/UnrealNetwork.h"

AVillaGameState::AVillaGameState()
{
	bReplicates = true;
}

void AVillaGameState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);

	DOREPLIFETIME(AVillaGameState, InstanceId);
	DOREPLIFETIME(AVillaGameState, RoomCode);
	DOREPLIFETIME(AVillaGameState, VillaName);
	DOREPLIFETIME(AVillaGameState, RoomStatus);
	DOREPLIFETIME(AVillaGameState, MaxPlayers);
	DOREPLIFETIME(AVillaGameState, OnlineParticipantCount);
	DOREPLIFETIME(AVillaGameState, ParticipantRoster);
}

void AVillaGameState::ServerInitializeRoom(
	const FString& InInstanceId,
	const FString& InRoomCode,
	const FString& InVillaName,
	int32 InMaxPlayers)
{
	if (!HasAuthority())
	{
		return;
	}
	InstanceId = InInstanceId;
	RoomCode = InRoomCode;
	VillaName = InVillaName;
	MaxPlayers = FMath::Clamp(InMaxPlayers, 2, 32);
	RoomStatus = EVillaRoomStatus::Active;
	OnRosterUpdated.Broadcast();
	ForceNetUpdate();
}

void AVillaGameState::ServerSetRoomStatus(EVillaRoomStatus NewStatus)
{
	if (!HasAuthority())
	{
		return;
	}
	RoomStatus = NewStatus;
	OnRosterUpdated.Broadcast();
	ForceNetUpdate();
}

void AVillaGameState::ServerUpsertParticipant(const FVillaParticipantSnapshot& Snapshot)
{
	if (!HasAuthority())
	{
		return;
	}

	bool bFound = false;
	for (FVillaParticipantSnapshot& Existing : ParticipantRoster)
	{
		if (Existing.ParticipantUid == Snapshot.ParticipantUid)
		{
			Existing = Snapshot;
			bFound = true;
			break;
		}
	}

	if (!bFound)
	{
		ParticipantRoster.Add(Snapshot);
	}

	RecalculateOnlineCount();
	OnRosterUpdated.Broadcast();
	ForceNetUpdate();
}

void AVillaGameState::ServerMarkParticipantOffline(const FString& ParticipantUid)
{
	if (!HasAuthority())
	{
		return;
	}

	for (FVillaParticipantSnapshot& Existing : ParticipantRoster)
	{
		if (Existing.ParticipantUid == ParticipantUid)
		{
			Existing.PresenceStatus = EVillaPresenceStatus::Offline;
			break;
		}
	}

	RecalculateOnlineCount();
	OnRosterUpdated.Broadcast();
	ForceNetUpdate();
}

void AVillaGameState::RecalculateOnlineCount()
{
	int32 Count = 0;
	for (const FVillaParticipantSnapshot& Item : ParticipantRoster)
	{
		if (Item.PresenceStatus == EVillaPresenceStatus::Online)
		{
			++Count;
		}
	}
	OnlineParticipantCount = Count;
}

void AVillaGameState::OnRep_RoomState()
{
	OnRosterUpdated.Broadcast();
}
