#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerState.h"
#include "World/VillaWorldTypes.h"
#include "VillaPlayerState.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnParticipantPresenceChanged, EVillaPresenceStatus, NewStatus);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnParticipantZoneChanged, EVillaZoneId, NewZoneId);

/**
 * Replicated authoritative player identity and live presence state.
 * Mutated strictly on the server (HasAuthority()).
 */
UCLASS()
class REALITYVILLA_API AVillaPlayerState : public APlayerState
{
	GENERATED_BODY()

public:
	AVillaPlayerState();

	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString ParticipantUid;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString BackendRole = TEXT("spectator");

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString ActiveInstanceId;

	UPROPERTY(ReplicatedUsing = OnRep_PresenceStatus, BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	EVillaPresenceStatus PresenceStatus = EVillaPresenceStatus::Connecting;

	UPROPERTY(ReplicatedUsing = OnRep_CurrentZoneId, BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	EVillaZoneId CurrentZoneId = EVillaZoneId::LivingLounge;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString LastHeartbeatUtc;

	UPROPERTY(BlueprintAssignable, Category = "RealityVilla|Multiplayer")
	FOnParticipantPresenceChanged OnPresenceChanged;

	UPROPERTY(BlueprintAssignable, Category = "RealityVilla|Multiplayer")
	FOnParticipantZoneChanged OnZoneChanged;

	void ServerSetIdentity(const FString& InUid, const FString& InRole, const FString& InInstanceId);
	void ServerSetPresenceStatus(EVillaPresenceStatus NewStatus);
	void ServerSetCurrentZone(EVillaZoneId NewZoneId);

protected:
	UFUNCTION()
	void OnRep_PresenceStatus();

	UFUNCTION()
	void OnRep_CurrentZoneId();
};
