#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "World/VillaWorldTypes.h"
#include "VillaGameMode.generated.h"

class APlayerController;

/**
 * Server-authoritative GameMode managing Dedicated Server room lifecycle,
 * player PreLogin/PostLogin/Logout validation, participant UID mapping,
 * online/offline state, and real Core Backend synchronization.
 */
UCLASS(Config = Game)
class REALITYVILLA_API AVillaGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AVillaGameMode();

	virtual void InitGame(const FString& MapName, const FString& Options, FString& ErrorMessage) override;
	virtual void StartPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;

	virtual void PreLogin(
		const FString& Options,
		const FString& Address,
		const FUniqueNetIdRepl& UniqueId,
		FString& ErrorMessage) override;

	virtual APlayerController* Login(
		UPlayer* NewPlayer,
		ENetRole InRemoteRole,
		const FString& Portal,
		const FString& Options,
		const FUniqueNetIdRepl& UniqueId,
		FString& ErrorMessage) override;

	virtual void PostLogin(APlayerController* NewPlayer) override;
	virtual void Logout(AController* Exiting) override;

	UPROPERTY(Config, EditDefaultsOnly, BlueprintReadOnly, Category = "RealityVilla|Room")
	FString DefaultRoomCode = TEXT("VILLA001");

	UPROPERTY(Config, EditDefaultsOnly, BlueprintReadOnly, Category = "RealityVilla|Room")
	FString DefaultInstanceId = TEXT("villa_main_01");

	UPROPERTY(Config, EditDefaultsOnly, BlueprintReadOnly, Category = "RealityVilla|Room")
	int32 MaxAllowedPlayers = 16;

	UPROPERTY(Config, EditDefaultsOnly, BlueprintReadOnly, Category = "RealityVilla|Room")
	bool bRequireBackendJoinValidation = true;

	void NotifyParticipantZoneChanged(APlayerController* Controller, EVillaZoneId NewZoneId);

private:
	FString ActiveInstanceId;
	FString ActiveRoomCode;
	TMap<TWeakObjectPtr<APlayerController>, FString> PendingUidByController;
	TMap<TWeakObjectPtr<APlayerController>, FString> PendingTokenByController;
	FTimerHandle HeartbeatTimerHandle;

	void RegisterDedicatedServerRoomWithBackend();
	void DispatchPeriodicRoomHeartbeats();
	void KickInvalidController(APlayerController* Controller, const FString& Reason);
};
