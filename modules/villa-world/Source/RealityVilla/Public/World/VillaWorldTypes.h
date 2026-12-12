#pragma once

#include "CoreMinimal.h"
#include "VillaWorldTypes.generated.h"

UENUM(BlueprintType)
enum class EVillaZoneId : uint8
{
	PoolDeck UMETA(DisplayName = "Pool & Firepit"),
	Garden UMETA(DisplayName = "Garden"),
	LivingLounge UMETA(DisplayName = "Living Lounge"),
	OpenKitchen UMETA(DisplayName = "Open Kitchen"),
	Dining UMETA(DisplayName = "Dining"),
	Terrace UMETA(DisplayName = "Terrace"),
	EntertainmentLounge UMETA(DisplayName = "Entertainment Lounge")
};

UENUM(BlueprintType)
enum class EVillaStreamingGroup : uint8
{
	ExteriorHydro UMETA(DisplayName = "Exterior Pool, Terrace & Garden"),
	CentralInterior UMETA(DisplayName = "Central Living, Kitchen & Dining"),
	EntertainmentWing UMETA(DisplayName = "Entertainment Lounge")
};

UENUM(BlueprintType)
enum class EVillaQualityTier : uint8
{
	Low UMETA(DisplayName = "Low (Mobile Entry 4GB)"),
	Medium UMETA(DisplayName = "Medium (Mid-Range Android 6-8GB)"),
	High UMETA(DisplayName = "High (Flagship / Desktop)")
};

UENUM(BlueprintType)
enum class EVillaPresenceStatus : uint8
{
	Connecting UMETA(DisplayName = "Connecting"),
	Online UMETA(DisplayName = "Online"),
	Disconnecting UMETA(DisplayName = "Disconnecting"),
	Offline UMETA(DisplayName = "Offline")
};

UENUM(BlueprintType)
enum class EVillaRoomStatus : uint8
{
	Provisioning UMETA(DisplayName = "Provisioning"),
	Active UMETA(DisplayName = "Active"),
	Draining UMETA(DisplayName = "Draining"),
	Closed UMETA(DisplayName = "Closed")
};

UENUM(BlueprintType)
enum class EVillaArchitecturalRoom : uint8
{
	MainEntranceAndReception UMETA(DisplayName = "1. Main Entrance & Reception"),
	MainLivingRoom UMETA(DisplayName = "2. Main Living Room"),
	KitchenAndDining UMETA(DisplayName = "3. Kitchen & Dining Area"),
	GardenAndSwimmingPool UMETA(DisplayName = "4. Garden & Swimming Pool"),
	BedroomsAndPrivateSuites UMETA(DisplayName = "5. Bedrooms & Private Suites"),
	ConversationAndSocialLounge UMETA(DisplayName = "6. Conversation & Social Lounge"),
	OutdoorRecreationArea UMETA(DisplayName = "7. Outdoor Recreation Area")
};

UENUM(BlueprintType)
enum class EVillaLightingPreset : uint8
{
	Daylight UMETA(DisplayName = "Daylight"),
	Night UMETA(DisplayName = "Night")
};

UENUM(BlueprintType)
enum class EVillaCameraMode : uint8
{
	ThirdPerson UMETA(DisplayName = "Third Person"),
	FirstPerson UMETA(DisplayName = "First Person")
};

USTRUCT(BlueprintType)
struct REALITYVILLA_API FVillaZoneDefinition
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|World")
	EVillaZoneId ZoneId = EVillaZoneId::LivingLounge;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|World")
	FString ApiZoneId;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|World")
	FText DisplayName;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|World")
	EVillaStreamingGroup StreamingGroup = EVillaStreamingGroup::CentralInterior;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|World")
	FName StreamingLevelPackage;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|World")
	FVector ZoneAnchorCm = FVector::ZeroVector;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|World")
	float BoundsRadiusCm = 1400.0f;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|World")
	float MobileCullDistanceCm = 4500.0f;
};

USTRUCT(BlueprintType)
struct REALITYVILLA_API FVillaParticipantSnapshot
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString ParticipantUid;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString DisplayName;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString Role;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	EVillaPresenceStatus PresenceStatus = EVillaPresenceStatus::Offline;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	EVillaZoneId ActiveZoneId = EVillaZoneId::LivingLounge;
};

USTRUCT(BlueprintType)
struct REALITYVILLA_API FVillaRoomSnapshot
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString InstanceId;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString RoomCode;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString VillaName;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	EVillaRoomStatus RoomStatus = EVillaRoomStatus::Provisioning;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	int32 MaxPlayers = 16;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	int32 ActiveParticipantCount = 0;

	UPROPERTY(BlueprintReadOnly, Category = "RealityVilla|Multiplayer")
	FString DedicatedServerEndpoint;
};

struct REALITYVILLA_API FVillaZoneApiMapper
{
	static FString ZoneToApiString(EVillaZoneId ZoneId);
	static bool ApiStringToZone(const FString& ApiZoneId, EVillaZoneId& OutZoneId);
	static FString QualityToApiString(EVillaQualityTier Tier);
	static FString RoomStatusToApiString(EVillaRoomStatus Status);
	static bool ApiStringToRoomStatus(const FString& StatusStr, EVillaRoomStatus& OutStatus);
};
