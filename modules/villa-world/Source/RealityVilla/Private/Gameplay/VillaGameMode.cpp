#include "Gameplay/VillaGameMode.h"
#include "RealityVilla.h"
#include "Gameplay/VillaCharacter.h"
#include "Gameplay/VillaGameState.h"
#include "Gameplay/VillaPlayerController.h"
#include "Gameplay/VillaPlayerState.h"
#include "Network/VillaBackendSubsystem.h"
#include "World/VillaArchitectureBuilder.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/GameSession.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/PlayerStart.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "TimerManager.h"

AVillaGameMode::AVillaGameMode()
{
	GameStateClass = AVillaGameState::StaticClass();
	PlayerStateClass = AVillaPlayerState::StaticClass();
	DefaultPawnClass = AVillaCharacter::StaticClass();
	PlayerControllerClass = AVillaPlayerController::StaticClass();
	bUseSeamlessTravel = true;
}

void AVillaGameMode::InitGame(const FString& MapName, const FString& Options, FString& ErrorMessage)
{
	Super::InitGame(MapName, Options, ErrorMessage);

	ActiveInstanceId = UGameplayStatics::ParseOption(Options, TEXT("InstanceId"));
	if (ActiveInstanceId.IsEmpty())
	{
		FParse::Value(FCommandLine::Get(), TEXT("InstanceId="), ActiveInstanceId);
	}
	if (ActiveInstanceId.IsEmpty())
	{
		ActiveInstanceId = DefaultInstanceId;
	}

	ActiveRoomCode = UGameplayStatics::ParseOption(Options, TEXT("RoomCode"));
	if (ActiveRoomCode.IsEmpty())
	{
		FParse::Value(FCommandLine::Get(), TEXT("RoomCode="), ActiveRoomCode);
	}
	if (ActiveRoomCode.IsEmpty())
	{
		ActiveRoomCode = DefaultRoomCode;
	}

	UE_LOG(LogRealityVilla, Log, TEXT("InitGame Map='%s' InstanceId='%s' RoomCode='%s' Dedicated=%s"),
		*MapName, *ActiveInstanceId, *ActiveRoomCode, IsRunningDedicatedServer() ? TEXT("true") : TEXT("false"));
}

void AVillaGameMode::StartPlay()
{
	Super::StartPlay();

	// Ensure the coherent 7-zone 3D Villa Architecture exists even if launched on a blank/generated level
	if (UWorld* World = GetWorld())
	{
		AVillaArchitectureBuilder* ExistingBuilder = nullptr;
		for (TActorIterator<AVillaArchitectureBuilder> It(World); It; ++It)
		{
			ExistingBuilder = *It;
			break;
		}
		if (!ExistingBuilder)
		{
			FActorSpawnParameters SpawnParams;
			ExistingBuilder = World->SpawnActor<AVillaArchitectureBuilder>(FVector::ZeroVector, FRotator::ZeroRotator, SpawnParams);
		}
		if (ExistingBuilder)
		{
			ExistingBuilder->BuildCompleteVillaIfNeeded();
		}

		// Ensure a valid Main Entrance PlayerStart exists outside geometry
		bool bHasPlayerStart = false;
		for (TActorIterator<APlayerStart> It(World); It; ++It)
		{
			bHasPlayerStart = true;
			break;
		}
		if (!bHasPlayerStart)
		{
			const FTransform EntranceTx = AVillaArchitectureBuilder::GetMainEntranceSpawnTransform();
			World->SpawnActor<APlayerStart>(EntranceTx.GetLocation(), EntranceTx.GetRotation().Rotator());
		}
	}

	if (AVillaGameState* VGS = GetGameState<AVillaGameState>())
	{
		VGS->ServerInitializeRoom(ActiveInstanceId, ActiveRoomCode, TEXT("Reality Villa"), MaxAllowedPlayers);
	}

	if (IsRunningDedicatedServer() || GetNetMode() == NM_ListenServer)
	{
		RegisterDedicatedServerRoomWithBackend();
		GetWorldTimerManager().SetTimer(
			HeartbeatTimerHandle,
			this,
			&AVillaGameMode::DispatchPeriodicRoomHeartbeats,
			15.0f,
			true);
	}
}

void AVillaGameMode::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
	GetWorldTimerManager().ClearTimer(HeartbeatTimerHandle);

	if (HasAuthority() && IsRunningDedicatedServer())
	{
		if (UGameInstance* GI = GetGameInstance())
		{
			if (UVillaBackendSubsystem* Backend = GI->GetSubsystem<UVillaBackendSubsystem>())
			{
				if (Backend->HasAuthToken())
				{
					Backend->UpdateInstanceStateAsync(
						ActiveInstanceId,
						EVillaRoomStatus::Closed,
						FString(),
						FVillaBackendJsonCallback());
				}
			}
		}
	}

	Super::EndPlay(EndPlayReason);
}

void AVillaGameMode::PreLogin(
	const FString& Options,
	const FString& Address,
	const FUniqueNetIdRepl& UniqueId,
	FString& ErrorMessage)
{
	Super::PreLogin(Options, Address, UniqueId, ErrorMessage);
	if (!ErrorMessage.IsEmpty())
	{
		return;
	}

	const AVillaGameState* VGS = GetGameState<AVillaGameState>();
	if (VGS)
	{
		if (VGS->RoomStatus == EVillaRoomStatus::Closed || VGS->RoomStatus == EVillaRoomStatus::Draining)
		{
			ErrorMessage = TEXT("Villa instance is closed or draining.");
			return;
		}
		if (VGS->OnlineParticipantCount >= VGS->MaxPlayers)
		{
			ErrorMessage = TEXT("Villa instance has reached maximum player capacity.");
			return;
		}
	}

	if (GetNetMode() == NM_Standalone)
	{
		return;
	}

	const FString CandidateUid = UGameplayStatics::ParseOption(Options, TEXT("Uid")).TrimStartAndEnd();
	if (CandidateUid.Len() < 3 || CandidateUid.Len() > 128)
	{
		ErrorMessage = TEXT("Valid participant Uid query option (?Uid=...) is required.");
		return;
	}

	const FString RequestedInstance = UGameplayStatics::ParseOption(Options, TEXT("InstanceId")).TrimStartAndEnd();
	if (!RequestedInstance.IsEmpty() && RequestedInstance != ActiveInstanceId)
	{
		ErrorMessage = TEXT("Requested InstanceId does not match this server room.");
		return;
	}

	if (bRequireBackendJoinValidation)
	{
		const FString CandidateToken = UGameplayStatics::ParseOption(Options, TEXT("Token")).TrimStartAndEnd();
		if (CandidateToken.IsEmpty())
		{
			ErrorMessage = TEXT("Valid Firebase Bearer token (?Token=...) is required to join.");
			return;
		}
	}
}

APlayerController* AVillaGameMode::Login(
	UPlayer* NewPlayer,
	ENetRole InRemoteRole,
	const FString& Portal,
	const FString& Options,
	const FUniqueNetIdRepl& UniqueId,
	FString& ErrorMessage)
{
	APlayerController* Controller = Super::Login(NewPlayer, InRemoteRole, Portal, Options, UniqueId, ErrorMessage);
	if (Controller && ErrorMessage.IsEmpty())
	{
		const FString Uid = UGameplayStatics::ParseOption(Options, TEXT("Uid")).TrimStartAndEnd();
		const FString Token = UGameplayStatics::ParseOption(Options, TEXT("Token")).TrimStartAndEnd();
		PendingUidByController.Add(Controller, Uid);
		if (!Token.IsEmpty())
		{
			PendingTokenByController.Add(Controller, Token);
		}
	}
	return Controller;
}

void AVillaGameMode::PostLogin(APlayerController* NewPlayer)
{
	Super::PostLogin(NewPlayer);

	if (!NewPlayer || !HasAuthority())
	{
		return;
	}

	FString ParticipantUid = PendingUidByController.FindRef(NewPlayer);
	FString PlayerToken = PendingTokenByController.FindRef(NewPlayer);
	PendingUidByController.Remove(NewPlayer);
	PendingTokenByController.Remove(NewPlayer);

	if (GetNetMode() == NM_Standalone && ParticipantUid.IsEmpty())
	{
		ParticipantUid = TEXT("local_explorer");
	}

	if (ParticipantUid.IsEmpty())
	{
		KickInvalidController(NewPlayer, TEXT("Missing authoritative participant UID."));
		return;
	}

	AVillaPlayerState* VPS = NewPlayer->GetPlayerState<AVillaPlayerState>();
	AVillaGameState* VGS = GetGameState<AVillaGameState>();
	if (!VPS || !VGS)
	{
		KickInvalidController(NewPlayer, TEXT("Missing Villa PlayerState/GameState."));
		return;
	}

	const bool bValidateRemoteJoin = bRequireBackendJoinValidation && GetNetMode() != NM_Standalone;

	VPS->ServerSetIdentity(ParticipantUid, TEXT("contestant"), ActiveInstanceId);
	VPS->ServerSetPresenceStatus(bValidateRemoteJoin ? EVillaPresenceStatus::Connecting : EVillaPresenceStatus::Online);
	VPS->ServerSetCurrentZone(EVillaZoneId::LivingLounge);

	FVillaParticipantSnapshot Snapshot;
	Snapshot.ParticipantUid = ParticipantUid;
	Snapshot.DisplayName = VPS->GetPlayerName().IsEmpty() ? ParticipantUid : VPS->GetPlayerName();
	Snapshot.Role = VPS->BackendRole;
	Snapshot.PresenceStatus = VPS->PresenceStatus;
	Snapshot.ActiveZoneId = VPS->CurrentZoneId;
	VGS->ServerUpsertParticipant(Snapshot);

	if (bValidateRemoteJoin)
	{
		UGameInstance* GI = GetGameInstance();
		UVillaBackendSubsystem* Backend = GI ? GI->GetSubsystem<UVillaBackendSubsystem>() : nullptr;
		if (!Backend || PlayerToken.IsEmpty())
		{
			KickInvalidController(NewPlayer, TEXT("Backend subsystem or authentication token unavailable."));
			return;
		}

		TWeakObjectPtr<AVillaGameMode> WeakSelf(this);
		TWeakObjectPtr<APlayerController> WeakPC(NewPlayer);
		Backend->JoinInstanceAsync(
			ActiveInstanceId,
			EVillaZoneId::LivingLounge,
			EVillaQualityTier::Medium,
			PlayerToken,
			FVillaRoomJoinedCallback::CreateLambda([WeakSelf, WeakPC, ParticipantUid](
				bool bSuccess, int32 HttpStatus, const FVillaRoomSnapshot& /*Room*/, const FString& ErrorMsg)
			{
				if (!WeakSelf.IsValid() || !WeakPC.IsValid())
				{
					return;
				}
				APlayerController* PC = WeakPC.Get();
				AVillaGameMode* Self = WeakSelf.Get();
				if (!bSuccess)
				{
					UE_LOG(LogRealityVilla, Warning, TEXT("Backend rejected join for Uid='%s' (HTTP %d): %s"),
						*ParticipantUid, HttpStatus, *ErrorMsg);
					Self->KickInvalidController(PC, FString::Printf(TEXT("Backend join rejected: %s"), *ErrorMsg));
					return;
				}

				if (AVillaPlayerState* AuthedPS = PC->GetPlayerState<AVillaPlayerState>())
				{
					AuthedPS->ServerSetPresenceStatus(EVillaPresenceStatus::Online);
					if (AVillaGameState* GS = Self->GetGameState<AVillaGameState>())
					{
						FVillaParticipantSnapshot OnlineSnap;
						OnlineSnap.ParticipantUid = AuthedPS->ParticipantUid;
						OnlineSnap.DisplayName = AuthedPS->GetPlayerName();
						OnlineSnap.Role = AuthedPS->BackendRole;
						OnlineSnap.PresenceStatus = EVillaPresenceStatus::Online;
						OnlineSnap.ActiveZoneId = AuthedPS->CurrentZoneId;
						GS->ServerUpsertParticipant(OnlineSnap);
					}
				}
			}));
	}
}

void AVillaGameMode::Logout(AController* Exiting)
{
	APlayerController* PC = Cast<APlayerController>(Exiting);
	if (PC && HasAuthority())
	{
		PendingUidByController.Remove(PC);
		PendingTokenByController.Remove(PC);

		if (AVillaPlayerState* VPS = PC->GetPlayerState<AVillaPlayerState>())
		{
			VPS->ServerSetPresenceStatus(EVillaPresenceStatus::Offline);
			if (AVillaGameState* VGS = GetGameState<AVillaGameState>())
			{
				VGS->ServerMarkParticipantOffline(VPS->ParticipantUid);
			}

			if (UGameInstance* GI = GetGameInstance())
			{
				if (UVillaBackendSubsystem* Backend = GI->GetSubsystem<UVillaBackendSubsystem>())
				{
					if (Backend->HasAuthToken() && !VPS->ParticipantUid.IsEmpty())
					{
						Backend->LeaveInstanceAsync(
							ActiveInstanceId,
							VPS->ParticipantUid,
							FString(),
							FVillaBackendJsonCallback());
					}
				}
			}
		}
	}

	Super::Logout(Exiting);
}

void AVillaGameMode::NotifyParticipantZoneChanged(APlayerController* Controller, EVillaZoneId NewZoneId)
{
	if (!HasAuthority() || !Controller)
	{
		return;
	}

	AVillaPlayerState* VPS = Controller->GetPlayerState<AVillaPlayerState>();
	AVillaGameState* VGS = GetGameState<AVillaGameState>();
	if (!VPS || !VGS)
	{
		return;
	}

	VPS->ServerSetCurrentZone(NewZoneId);

	FVillaParticipantSnapshot Snap;
	Snap.ParticipantUid = VPS->ParticipantUid;
	Snap.DisplayName = VPS->GetPlayerName();
	Snap.Role = VPS->BackendRole;
	Snap.PresenceStatus = VPS->PresenceStatus;
	Snap.ActiveZoneId = NewZoneId;
	VGS->ServerUpsertParticipant(Snap);
}

void AVillaGameMode::RegisterDedicatedServerRoomWithBackend()
{
	UGameInstance* GI = GetGameInstance();
	UVillaBackendSubsystem* Backend = GI ? GI->GetSubsystem<UVillaBackendSubsystem>() : nullptr;
	if (!Backend || !Backend->HasAuthToken())
	{
		UE_LOG(LogRealityVilla, Log, TEXT("Dedicated Server running without operator service token; waiting for operator registration."));
		return;
	}

	FString PublicAddr;
	if (!FParse::Value(FCommandLine::Get(), TEXT("PublicAddr="), PublicAddr))
	{
		PublicAddr = FString();
	}

	Backend->CreateOrRegisterInstanceAsync(
		ActiveInstanceId,
		ActiveRoomCode,
		TEXT("Reality Villa"),
		MaxAllowedPlayers,
		PublicAddr,
		EVillaZoneId::LivingLounge,
		FVillaBackendJsonCallback::CreateLambda([](bool bOk, int32 Status, const FString& BodyOrErr)
		{
			if (!bOk)
			{
				UE_LOG(LogRealityVilla, Warning, TEXT("Dedicated Server instance registration returned HTTP %d: %s"), Status, *BodyOrErr);
			}
		}));
}

void AVillaGameMode::DispatchPeriodicRoomHeartbeats()
{
	if (!HasAuthority())
	{
		return;
	}
	if (AVillaGameState* VGS = GetGameState<AVillaGameState>())
	{
		UE_LOG(LogRealityVilla, Verbose, TEXT("Room '%s' active participants: %d/%d"),
			*VGS->InstanceId, VGS->OnlineParticipantCount, VGS->MaxPlayers);
	}
}

void AVillaGameMode::KickInvalidController(APlayerController* Controller, const FString& Reason)
{
	if (!Controller)
	{
		return;
	}
	if (GameSession)
	{
		GameSession->KickPlayer(Controller, FText::FromString(Reason));
	}
	else
	{
		Controller->ClientReturnToMainMenuWithTextReason(FText::FromString(Reason));
	}
}
