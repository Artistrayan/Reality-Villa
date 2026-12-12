#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"
#include "World/VillaWorldTypes.h"
#include "VillaBackendSubsystem.generated.h"

DECLARE_DELEGATE_ThreeParams(FVillaBackendJsonCallback, bool /* bSuccess */, int32 /* HttpStatus */, const FString& /* ErrorMessageOrBody */);
DECLARE_DELEGATE_FourParams(FVillaRoomJoinedCallback, bool /* bSuccess */, int32 /* HttpStatus */, const FVillaRoomSnapshot& /* Room */, const FString& /* ErrorMessage */);

/**
 * Real HTTPS JSON client connecting Unreal Engine 5 (Client & Dedicated Server)
 * to Core Platform (/api/v1/core/*) and Villa World (/api/v1/world/*) endpoints.
 *
 * Security boundaries:
 * - Never writes secrets or Bearer tokens to disk/config.
 * - Rejects non-HTTPS URLs (except explicit local loopback development endpoints).
 * - Enforces request timeouts and parses authoritative Backend envelope errors.
 */
UCLASS()
class REALITYVILLA_API UVillaBackendSubsystem : public UGameInstanceSubsystem
{
	GENERATED_BODY()

public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	virtual void Deinitialize() override;

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Backend")
	bool SetBackendBaseUrl(const FString& NewBaseUrl);

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Backend")
	FString GetBackendBaseUrl() const { return BackendBaseUrl; }

	/** Volatile in-memory Bearer token set after Firebase Auth sign-in; never persisted to .ini */
	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Backend")
	void SetAuthToken(const FString& InBearerToken);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Backend")
	void ClearAuthToken();

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Backend")
	bool HasAuthToken() const { return !RuntimeBearerToken.IsEmpty(); }

	static bool IsAllowedBackendUrl(const FString& CandidateUrl);

	void FetchPublicConfigAsync(FVillaBackendJsonCallback Callback);
	void VerifyIdentityMeAsync(FVillaBackendJsonCallback Callback);
	void FetchVillaZonesAsync(FVillaBackendJsonCallback Callback);

	void CreateOrRegisterInstanceAsync(
		const FString& InstanceId,
		const FString& RoomCode,
		const FString& VillaName,
		int32 MaxPlayers,
		const FString& DedicatedServerEndpoint,
		EVillaZoneId InitialZoneId,
		FVillaBackendJsonCallback Callback);

	void UpdateInstanceStateAsync(
		const FString& InstanceId,
		EVillaRoomStatus NextStatus,
		const FString& DedicatedServerEndpoint,
		FVillaBackendJsonCallback Callback);

	void JoinInstanceAsync(
		const FString& InstanceId,
		EVillaZoneId InitialZoneId,
		EVillaQualityTier QualityTier,
		const FString& OverrideToken,
		FVillaRoomJoinedCallback Callback);

	void SendHeartbeatAsync(
		const FString& InstanceId,
		EVillaZoneId ActiveZoneId,
		EVillaQualityTier QualityTier,
		const FString& OverrideToken,
		FVillaBackendJsonCallback Callback);

	void LeaveInstanceAsync(
		const FString& InstanceId,
		const FString& TargetUid,
		const FString& OverrideToken,
		FVillaBackendJsonCallback Callback);

private:
	FString BackendBaseUrl;
	FString RuntimeBearerToken;
	float RequestTimeoutSeconds = 10.0f;

	static FString ResolveClientPlatformTag();
	void DispatchJsonRequest(
		const FString& Verb,
		const FString& RoutePath,
		const FString& JsonBody,
		const FString& ExplicitToken,
		bool bRequireAuth,
		TFunction<void(bool bOk, int32 StatusCode, TSharedPtr<FJsonObject> EnvelopeData, const FString& ErrorMsg)> OnComplete);
};
