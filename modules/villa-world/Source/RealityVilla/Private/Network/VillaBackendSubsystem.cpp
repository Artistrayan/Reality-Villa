#include "Network/VillaBackendSubsystem.h"
#include "RealityVilla.h"
#include "HttpModule.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

FString FVillaZoneApiMapper::ZoneToApiString(EVillaZoneId ZoneId)
{
	switch (ZoneId)
	{
	case EVillaZoneId::PoolDeck:
		return TEXT("zone_pool_deck");
	case EVillaZoneId::Garden:
		return TEXT("zone_garden");
	case EVillaZoneId::LivingLounge:
		return TEXT("zone_living_lounge");
	case EVillaZoneId::OpenKitchen:
		return TEXT("zone_kitchen");
	case EVillaZoneId::Dining:
		return TEXT("zone_dining");
	case EVillaZoneId::Terrace:
		return TEXT("zone_terrace");
	case EVillaZoneId::EntertainmentLounge:
		return TEXT("zone_entertainment");
	default:
		return TEXT("zone_living_lounge");
	}
}

bool FVillaZoneApiMapper::ApiStringToZone(const FString& ApiZoneId, EVillaZoneId& OutZoneId)
{
	if (ApiZoneId == TEXT("zone_pool_deck")) { OutZoneId = EVillaZoneId::PoolDeck; return true; }
	if (ApiZoneId == TEXT("zone_garden")) { OutZoneId = EVillaZoneId::Garden; return true; }
	if (ApiZoneId == TEXT("zone_living_lounge")) { OutZoneId = EVillaZoneId::LivingLounge; return true; }
	if (ApiZoneId == TEXT("zone_kitchen")) { OutZoneId = EVillaZoneId::OpenKitchen; return true; }
	if (ApiZoneId == TEXT("zone_dining")) { OutZoneId = EVillaZoneId::Dining; return true; }
	if (ApiZoneId == TEXT("zone_terrace")) { OutZoneId = EVillaZoneId::Terrace; return true; }
	if (ApiZoneId == TEXT("zone_entertainment")) { OutZoneId = EVillaZoneId::EntertainmentLounge; return true; }
	return false;
}

FString FVillaZoneApiMapper::QualityToApiString(EVillaQualityTier Tier)
{
	switch (Tier)
	{
	case EVillaQualityTier::Low: return TEXT("low");
	case EVillaQualityTier::High: return TEXT("high");
	case EVillaQualityTier::Medium:
	default:
		return TEXT("medium");
	}
}

FString FVillaZoneApiMapper::RoomStatusToApiString(EVillaRoomStatus Status)
{
	switch (Status)
	{
	case EVillaRoomStatus::Provisioning: return TEXT("provisioning");
	case EVillaRoomStatus::Active: return TEXT("active");
	case EVillaRoomStatus::Draining: return TEXT("draining");
	case EVillaRoomStatus::Closed:
	default:
		return TEXT("closed");
	}
}

bool FVillaZoneApiMapper::ApiStringToRoomStatus(const FString& StatusStr, EVillaRoomStatus& OutStatus)
{
	if (StatusStr == TEXT("provisioning")) { OutStatus = EVillaRoomStatus::Provisioning; return true; }
	if (StatusStr == TEXT("active")) { OutStatus = EVillaRoomStatus::Active; return true; }
	if (StatusStr == TEXT("draining")) { OutStatus = EVillaRoomStatus::Draining; return true; }
	if (StatusStr == TEXT("closed")) { OutStatus = EVillaRoomStatus::Closed; return true; }
	return false;
}

void UVillaBackendSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);

	FString ConfiguredUrl;
	if (GConfig)
	{
		GConfig->GetString(TEXT("RealityVilla.Backend"), TEXT("BackendBaseUrl"), ConfiguredUrl, GEngineIni);
		float TimeoutCfg = 10.0f;
		if (GConfig->GetFloat(TEXT("RealityVilla.Backend"), TEXT("RequestTimeoutSeconds"), TimeoutCfg, GEngineIni))
		{
			RequestTimeoutSeconds = FMath::Clamp(TimeoutCfg, 2.0f, 30.0f);
		}
	}

	FString CmdBackendUrl;
	if (FParse::Value(FCommandLine::Get(), TEXT("BackendUrl="), CmdBackendUrl) && !CmdBackendUrl.IsEmpty())
	{
		ConfiguredUrl = CmdBackendUrl;
	}

	if (!ConfiguredUrl.IsEmpty() && !SetBackendBaseUrl(ConfiguredUrl))
	{
		UE_LOG(LogRealityVilla, Error, TEXT("Rejected unsafe BackendBaseUrl '%s'. Falling back to empty URL."), *ConfiguredUrl);
	}
}

void UVillaBackendSubsystem::Deinitialize()
{
	ClearAuthToken();
	Super::Deinitialize();
}

bool UVillaBackendSubsystem::IsAllowedBackendUrl(const FString& CandidateUrl)
{
	FString Trimmed = CandidateUrl;
	Trimmed.TrimStartAndEndInline();
	if (Trimmed.IsEmpty() || Trimmed.Len() > 512)
	{
		return false;
	}

	if (Trimmed.StartsWith(TEXT("https://"), ESearchCase::IgnoreCase))
	{
		return true;
	}

	// Permit plaintext HTTP strictly for explicit local development loopback hosts
	const bool bIsLocalLoopback =
		Trimmed.StartsWith(TEXT("http://127.0.0.1"), ESearchCase::IgnoreCase) ||
		Trimmed.StartsWith(TEXT("http://localhost"), ESearchCase::IgnoreCase) ||
		Trimmed.StartsWith(TEXT("http://10.0.2.2"), ESearchCase::IgnoreCase);

#if UE_BUILD_SHIPPING
	return false;
#else
	return bIsLocalLoopback;
#endif
}

bool UVillaBackendSubsystem::SetBackendBaseUrl(const FString& NewBaseUrl)
{
	if (!IsAllowedBackendUrl(NewBaseUrl))
	{
		return false;
	}
	BackendBaseUrl = NewBaseUrl.TrimStartAndEnd();
	while (BackendBaseUrl.EndsWith(TEXT("/")))
	{
		BackendBaseUrl.LeftChopInline(1);
	}
	return true;
}

void UVillaBackendSubsystem::SetAuthToken(const FString& InBearerToken)
{
	RuntimeBearerToken = InBearerToken.TrimStartAndEnd();
}

void UVillaBackendSubsystem::ClearAuthToken()
{
	RuntimeBearerToken.Empty();
}

FString UVillaBackendSubsystem::ResolveClientPlatformTag()
{
#if PLATFORM_ANDROID
	return TEXT("ue5-android");
#elif PLATFORM_WINDOWS
	return TEXT("ue5-windows");
#else
	return TEXT("ue5-linux");
#endif
}

void UVillaBackendSubsystem::DispatchJsonRequest(
	const FString& Verb,
	const FString& RoutePath,
	const FString& JsonBody,
	const FString& ExplicitToken,
	bool bRequireAuth,
	TFunction<void(bool, int32, TSharedPtr<FJsonObject>, const FString&)> OnComplete)
{
	if (BackendBaseUrl.IsEmpty())
	{
		OnComplete(false, 0, nullptr, TEXT("BackendBaseUrl is not configured."));
		return;
	}

	const FString EffectiveToken = ExplicitToken.IsEmpty() ? RuntimeBearerToken : ExplicitToken;
	if (bRequireAuth && EffectiveToken.IsEmpty())
	{
		OnComplete(false, 401, nullptr, TEXT("Authentication required: missing Bearer token."));
		return;
	}

	const FString NormalizedPath = RoutePath.StartsWith(TEXT("/")) ? RoutePath : FString::Printf(TEXT("/%s"), *RoutePath);
	const FString FullUrl = BackendBaseUrl + NormalizedPath;

	TSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
	Request->SetURL(FullUrl);
	Request->SetVerb(Verb);
	Request->SetTimeout(RequestTimeoutSeconds);
	Request->SetHeader(TEXT("Accept"), TEXT("application/json"));
	Request->SetHeader(TEXT("X-Client-Platform"), ResolveClientPlatformTag());

	if (!EffectiveToken.IsEmpty())
	{
		Request->SetHeader(TEXT("Authorization"), FString::Printf(TEXT("Bearer %s"), *EffectiveToken));
	}

	if (!JsonBody.IsEmpty())
	{
		Request->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
		Request->SetContentAsString(JsonBody);
	}

	Request->OnProcessRequestComplete().BindLambda(
		[OnComplete](FHttpRequestPtr /*Req*/, FHttpResponsePtr Response, bool bConnectedSuccessfully)
		{
			if (!bConnectedSuccessfully || !Response.IsValid())
			{
				OnComplete(false, 0, nullptr, TEXT("Network timeout or unreachable Core Backend endpoint."));
				return;
			}

			const int32 StatusCode = Response->GetResponseCode();
			const FString ResponseText = Response->GetContentAsString();

			TSharedPtr<FJsonObject> RootObj;
			const TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(ResponseText);
			if (!FJsonSerializer::Deserialize(Reader, RootObj) || !RootObj.IsValid())
			{
				OnComplete(false, StatusCode, nullptr, FString::Printf(TEXT("Malformed JSON response (HTTP %d)."), StatusCode));
				return;
			}

			bool bEnvelopeOk = false;
			RootObj->TryGetBoolField(TEXT("ok"), bEnvelopeOk);

			if (!bEnvelopeOk || StatusCode < 200 || StatusCode >= 300)
			{
				FString ErrorMsg = FString::Printf(TEXT("Backend returned HTTP %d."), StatusCode);
				const TSharedPtr<FJsonObject>* ErrorObj = nullptr;
				if (RootObj->TryGetObjectField(TEXT("error"), ErrorObj) && ErrorObj && ErrorObj->IsValid())
				{
					FString Msg;
					if ((*ErrorObj)->TryGetStringField(TEXT("message"), Msg) && !Msg.IsEmpty())
					{
						ErrorMsg = Msg;
					}
				}
				OnComplete(false, StatusCode, nullptr, ErrorMsg);
				return;
			}

			const TSharedPtr<FJsonObject>* DataObj = nullptr;
			if (RootObj->TryGetObjectField(TEXT("data"), DataObj) && DataObj && DataObj->IsValid())
			{
				OnComplete(true, StatusCode, *DataObj, ResponseText);
				return;
			}

			OnComplete(true, StatusCode, RootObj, ResponseText);
		});

	if (!Request->ProcessRequest())
	{
		OnComplete(false, 0, nullptr, TEXT("Failed to schedule async HTTP request."));
	}
}

void UVillaBackendSubsystem::FetchPublicConfigAsync(FVillaBackendJsonCallback Callback)
{
	DispatchJsonRequest(TEXT("GET"), TEXT("/api/v1/core/config/public"), FString(), FString(), false,
		[Callback](bool bOk, int32 Status, TSharedPtr<FJsonObject> /*Data*/, const FString& BodyOrErr)
		{
			Callback.ExecuteIfBound(bOk, Status, BodyOrErr);
		});
}

void UVillaBackendSubsystem::VerifyIdentityMeAsync(FVillaBackendJsonCallback Callback)
{
	DispatchJsonRequest(TEXT("GET"), TEXT("/api/v1/core/identity/me"), FString(), FString(), true,
		[Callback](bool bOk, int32 Status, TSharedPtr<FJsonObject> /*Data*/, const FString& BodyOrErr)
		{
			Callback.ExecuteIfBound(bOk, Status, BodyOrErr);
		});
}

void UVillaBackendSubsystem::FetchVillaZonesAsync(FVillaBackendJsonCallback Callback)
{
	DispatchJsonRequest(TEXT("GET"), TEXT("/api/v1/world/zones"), FString(), FString(), true,
		[Callback](bool bOk, int32 Status, TSharedPtr<FJsonObject> /*Data*/, const FString& BodyOrErr)
		{
			Callback.ExecuteIfBound(bOk, Status, BodyOrErr);
		});
}

void UVillaBackendSubsystem::CreateOrRegisterInstanceAsync(
	const FString& InstanceId,
	const FString& RoomCode,
	const FString& VillaName,
	int32 MaxPlayers,
	const FString& DedicatedServerEndpoint,
	EVillaZoneId InitialZoneId,
	FVillaBackendJsonCallback Callback)
{
	TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetStringField(TEXT("instanceId"), InstanceId);
	Body->SetStringField(TEXT("roomCode"), RoomCode);
	Body->SetStringField(TEXT("villaName"), VillaName);
	Body->SetNumberField(TEXT("maxPlayers"), MaxPlayers);
	Body->SetStringField(TEXT("initialZoneId"), FVillaZoneApiMapper::ZoneToApiString(InitialZoneId));
	if (!DedicatedServerEndpoint.IsEmpty())
	{
		Body->SetStringField(TEXT("dedicatedServerEndpoint"), DedicatedServerEndpoint);
	}

	FString JsonStr;
	const TSharedRef<TJsonWriter<>> Writer = TJsonWriterFactory<>::Create(&JsonStr);
	FJsonSerializer::Serialize(Body, Writer);

	DispatchJsonRequest(TEXT("POST"), TEXT("/api/v1/world/instances"), JsonStr, FString(), true,
		[Callback](bool bOk, int32 Status, TSharedPtr<FJsonObject> /*Data*/, const FString& BodyOrErr)
		{
			Callback.ExecuteIfBound(bOk, Status, BodyOrErr);
		});
}

void UVillaBackendSubsystem::UpdateInstanceStateAsync(
	const FString& InstanceId,
	EVillaRoomStatus NextStatus,
	const FString& DedicatedServerEndpoint,
	FVillaBackendJsonCallback Callback)
{
	TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetStringField(TEXT("status"), FVillaZoneApiMapper::RoomStatusToApiString(NextStatus));
	if (!DedicatedServerEndpoint.IsEmpty())
	{
		Body->SetStringField(TEXT("dedicatedServerEndpoint"), DedicatedServerEndpoint);
	}

	FString JsonStr;
	const TSharedRef<TJsonWriter<>> Writer = TJsonWriterFactory<>::Create(&JsonStr);
	FJsonSerializer::Serialize(Body, Writer);

	const FString Route = FString::Printf(TEXT("/api/v1/world/instances/%s/state"), *InstanceId);
	DispatchJsonRequest(TEXT("PATCH"), Route, JsonStr, FString(), true,
		[Callback](bool bOk, int32 Status, TSharedPtr<FJsonObject> /*Data*/, const FString& BodyOrErr)
		{
			Callback.ExecuteIfBound(bOk, Status, BodyOrErr);
		});
}

void UVillaBackendSubsystem::JoinInstanceAsync(
	const FString& InstanceId,
	EVillaZoneId InitialZoneId,
	EVillaQualityTier QualityTier,
	const FString& OverrideToken,
	FVillaRoomJoinedCallback Callback)
{
	TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetStringField(TEXT("initialZoneId"), FVillaZoneApiMapper::ZoneToApiString(InitialZoneId));
	Body->SetStringField(TEXT("clientPlatform"), ResolveClientPlatformTag());
	Body->SetStringField(TEXT("qualityTier"), FVillaZoneApiMapper::QualityToApiString(QualityTier));

	FString JsonStr;
	const TSharedRef<TJsonWriter<>> Writer = TJsonWriterFactory<>::Create(&JsonStr);
	FJsonSerializer::Serialize(Body, Writer);

	const FString Route = FString::Printf(TEXT("/api/v1/world/instances/%s/join"), *InstanceId);
	DispatchJsonRequest(TEXT("POST"), Route, JsonStr, OverrideToken, true,
		[Callback](bool bOk, int32 Status, TSharedPtr<FJsonObject> DataObj, const FString& Msg)
		{
			FVillaRoomSnapshot Room;
			if (bOk && DataObj.IsValid())
			{
				const TSharedPtr<FJsonObject>* InstObj = nullptr;
				if (DataObj->TryGetObjectField(TEXT("instance"), InstObj) && InstObj && InstObj->IsValid())
				{
					(*InstObj)->TryGetStringField(TEXT("instanceId"), Room.InstanceId);
					(*InstObj)->TryGetStringField(TEXT("roomCode"), Room.RoomCode);
					(*InstObj)->TryGetStringField(TEXT("villaName"), Room.VillaName);
					(*InstObj)->TryGetNumberField(TEXT("maxPlayers"), Room.MaxPlayers);
					(*InstObj)->TryGetNumberField(TEXT("activeParticipantCount"), Room.ActiveParticipantCount);
					(*InstObj)->TryGetStringField(TEXT("dedicatedServerEndpoint"), Room.DedicatedServerEndpoint);
					FString StatusStr;
					if ((*InstObj)->TryGetStringField(TEXT("status"), StatusStr))
					{
						FVillaZoneApiMapper::ApiStringToRoomStatus(StatusStr, Room.RoomStatus);
					}
				}
			}
			Callback.ExecuteIfBound(bOk, Status, Room, bOk ? FString() : Msg);
		});
}

void UVillaBackendSubsystem::SendHeartbeatAsync(
	const FString& InstanceId,
	EVillaZoneId ActiveZoneId,
	EVillaQualityTier QualityTier,
	const FString& OverrideToken,
	FVillaBackendJsonCallback Callback)
{
	TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetStringField(TEXT("activeZoneId"), FVillaZoneApiMapper::ZoneToApiString(ActiveZoneId));
	Body->SetStringField(TEXT("qualityTier"), FVillaZoneApiMapper::QualityToApiString(QualityTier));

	FString JsonStr;
	const TSharedRef<TJsonWriter<>> Writer = TJsonWriterFactory<>::Create(&JsonStr);
	FJsonSerializer::Serialize(Body, Writer);

	const FString Route = FString::Printf(TEXT("/api/v1/world/instances/%s/heartbeat"), *InstanceId);
	DispatchJsonRequest(TEXT("POST"), Route, JsonStr, OverrideToken, true,
		[Callback](bool bOk, int32 Status, TSharedPtr<FJsonObject> /*Data*/, const FString& BodyOrErr)
		{
			Callback.ExecuteIfBound(bOk, Status, BodyOrErr);
		});
}

void UVillaBackendSubsystem::LeaveInstanceAsync(
	const FString& InstanceId,
	const FString& TargetUid,
	const FString& OverrideToken,
	FVillaBackendJsonCallback Callback)
{
	TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	if (!TargetUid.IsEmpty())
	{
		Body->SetStringField(TEXT("targetUid"), TargetUid);
	}

	FString JsonStr;
	const TSharedRef<TJsonWriter<>> Writer = TJsonWriterFactory<>::Create(&JsonStr);
	FJsonSerializer::Serialize(Body, Writer);

	const FString Route = FString::Printf(TEXT("/api/v1/world/instances/%s/leave"), *InstanceId);
	DispatchJsonRequest(TEXT("POST"), Route, JsonStr, OverrideToken, true,
		[Callback](bool bOk, int32 Status, TSharedPtr<FJsonObject> /*Data*/, const FString& BodyOrErr)
		{
			Callback.ExecuteIfBound(bOk, Status, BodyOrErr);
		});
}
