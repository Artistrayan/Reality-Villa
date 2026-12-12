#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameStateBase.h"
#include "World/VillaWorldTypes.h"
#include "VillaGameState.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FOnVillaRoomRosterUpdated);

/**
 * Replicated authoritative state for an active Villa World Room/Instance.
 */
UCLASS()
class REALITYVILLA_API AVillaGameState : public AGameStateBase
{
	GENERATED_BODY()

public:
	AVillaGameState();

	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

	UPROPERTY(ReplicatedUsing = OnRep_RoomState, BlueprintReadOnly, Category = "RealityVilla|Room")
	FString InstanceId;

	UPROPERTY(ReplicatedUsing = OnRep_RoomState, BlueprintReadOnly, Category = "RealityVilla|Room")
	FString RoomCode;

	UPROPERTY(ReplicatedUsing = OnRep_RoomState, BlueprintReadOnly, Category = "RealityVilla|Room")
	FString VillaName = TEXT("Reality Villa");

	UPROPERTY(ReplicatedUsing = OnRep_RoomState, BlueprintReadOnly, Category = "RealityVilla|Room")
	EVillaRoomStatus RoomStatus = EVillaRoomStatus::Provisioning;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "RealityVilla|Room")
	int32 MaxPlayers = 16;

	UPROPERTY(ReplicatedUsing = OnRep_RoomState, BlueprintReadOnly, Category = "RealityVilla|Room")
	int32 OnlineParticipantCount = 0;

	UPROPERTY(ReplicatedUsing = OnRep_RoomState, BlueprintReadOnly, Category = "RealityVilla|Room")
	TArray<FVillaParticipantSnapshot> ParticipantRoster;

	UPROPERTY(BlueprintAssignable, Category = "RealityVilla|Room")
	FOnVillaRoomRosterUpdated OnRosterUpdated;

	void ServerInitializeRoom(const FString& InInstanceId, const FString& InRoomCode, const FString& InVillaName, int32 InMaxPlayers);
	void ServerSetRoomStatus(EVillaRoomStatus NewStatus);
	void ServerUpsertParticipant(const FVillaParticipantSnapshot& Snapshot);
	void ServerMarkParticipantOffline(const FString& ParticipantUid);

protected:
	UFUNCTION()
	void OnRep_RoomState();

private:
	void RecalculateOnlineCount();
};
