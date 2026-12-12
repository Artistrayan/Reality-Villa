#include "Misc/AutomationTest.h"
#include "Network/VillaBackendSubsystem.h"
#include "Performance/VillaGraphicsSettingsSubsystem.h"
#include "World/VillaArchitectureBuilder.h"
#include "World/VillaZoneStreamingSubsystem.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(
	FVillaZoneCatalogTest,
	"RealityVilla.World.ZoneCatalogCompleteness",
	EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FVillaZoneCatalogTest::RunTest(const FString& Parameters)
{
	const TArray<FVillaZoneDefinition> Zones = UVillaZoneStreamingSubsystem::BuildCanonicalZoneCatalog();
	TestEqual(TEXT("Villa must define all 7 architectural zones"), Zones.Num(), 7);

	TSet<FString> ApiIds;
	for (const FVillaZoneDefinition& Z : Zones)
	{
		TestFalse(TEXT("Zone API ID must not be empty"), Z.ApiZoneId.IsEmpty());
		TestFalse(TEXT("Streaming level package must not be None"), Z.StreamingLevelPackage.IsNone());
		ApiIds.Add(Z.ApiZoneId);
	}
	TestEqual(TEXT("All 7 zone API IDs must be unique"), ApiIds.Num(), 7);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(
	FVillaBackendHttpsPolicyTest,
	"RealityVilla.Network.BackendHttpsPolicy",
	EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FVillaBackendHttpsPolicyTest::RunTest(const FString& Parameters)
{
	TestTrue(TEXT("Public HTTPS backend endpoint must be accepted"),
		UVillaBackendSubsystem::IsAllowedBackendUrl(TEXT("https://api.realityvilla.example")));

	TestFalse(TEXT("Plaintext remote HTTP backend must be rejected"),
		UVillaBackendSubsystem::IsAllowedBackendUrl(TEXT("http://remote-insecure.example.com")));

	TestFalse(TEXT("Empty backend URL must be rejected"),
		UVillaBackendSubsystem::IsAllowedBackendUrl(TEXT("")));

	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(
	FVillaScalabilityPoolTest,
	"RealityVilla.Performance.ScalabilityPoolClamps",
	EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FVillaScalabilityPoolTest::RunTest(const FString& Parameters)
{
	TestEqual(TEXT("Low tier pool must clamp to 300MB"),
		UVillaGraphicsSettingsSubsystem::GetPoolSizeMbForTier(EVillaQualityTier::Low), 300);
	TestEqual(TEXT("Medium tier pool must clamp to 600MB"),
		UVillaGraphicsSettingsSubsystem::GetPoolSizeMbForTier(EVillaQualityTier::Medium), 600);
	TestEqual(TEXT("High tier pool must clamp to 1200MB"),
		UVillaGraphicsSettingsSubsystem::GetPoolSizeMbForTier(EVillaQualityTier::High), 1200);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(
	FVillaPhase2ArchitecturalLayoutTest,
	"RealityVilla.World.Phase2SevenConnectedRooms",
	EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FVillaPhase2ArchitecturalLayoutTest::RunTest(const FString& Parameters)
{
	const FTransform EntranceTx = AVillaArchitectureBuilder::GetMainEntranceSpawnTransform();
	TestEqual(
		TEXT("Player spawn must start in Main Entrance & Reception"),
		AVillaArchitectureBuilder::GetArchitecturalRoomForLocation(EntranceTx.GetLocation()),
		EVillaArchitecturalRoom::MainEntranceAndReception);

	TestEqual(TEXT("Living room coordinate check"),
		AVillaArchitectureBuilder::GetArchitecturalRoomForLocation(FVector(100.0f, 0.0f, 100.0f)),
		EVillaArchitecturalRoom::MainLivingRoom);

	TestEqual(TEXT("Kitchen & Dining coordinate check"),
		AVillaArchitectureBuilder::GetArchitecturalRoomForLocation(FVector(100.0f, 1000.0f, 100.0f)),
		EVillaArchitecturalRoom::KitchenAndDining);

	TestEqual(TEXT("Garden & Pool coordinate check"),
		AVillaArchitectureBuilder::GetArchitecturalRoomForLocation(FVector(1300.0f, 200.0f, 100.0f)),
		EVillaArchitecturalRoom::GardenAndSwimmingPool);

	TestEqual(TEXT("Private Suites coordinate check"),
		AVillaArchitectureBuilder::GetArchitecturalRoomForLocation(FVector(-900.0f, -1000.0f, 100.0f)),
		EVillaArchitecturalRoom::BedroomsAndPrivateSuites);

	TestEqual(TEXT("Social Lounge coordinate check"),
		AVillaArchitectureBuilder::GetArchitecturalRoomForLocation(FVector(-900.0f, 1000.0f, 100.0f)),
		EVillaArchitecturalRoom::ConversationAndSocialLounge);

	TestEqual(TEXT("Outdoor Recreation coordinate check"),
		AVillaArchitectureBuilder::GetArchitecturalRoomForLocation(FVector(1300.0f, -1100.0f, 100.0f)),
		EVillaArchitecturalRoom::OutdoorRecreationArea);

	const EVillaArchitecturalRoom AllRooms[] = {
		EVillaArchitecturalRoom::MainEntranceAndReception,
		EVillaArchitecturalRoom::MainLivingRoom,
		EVillaArchitecturalRoom::KitchenAndDining,
		EVillaArchitecturalRoom::GardenAndSwimmingPool,
		EVillaArchitecturalRoom::BedroomsAndPrivateSuites,
		EVillaArchitecturalRoom::ConversationAndSocialLounge,
		EVillaArchitecturalRoom::OutdoorRecreationArea
	};
	for (const EVillaArchitecturalRoom Room : AllRooms)
	{
		TestFalse(TEXT("Room display name must not be empty"), AVillaArchitectureBuilder::GetRoomDisplayName(Room).IsEmpty());
		const EVillaZoneId ApiZone = AVillaArchitectureBuilder::MapRoomToApiZone(Room);
		TestTrue(TEXT("Mapped API zone must be within valid enum bounds"),
			static_cast<uint8>(ApiZone) <= static_cast<uint8>(EVillaZoneId::EntertainmentLounge));
	}

	TestEqual(TEXT("Low tier screen percentage must clamp to 70"),
		UVillaGraphicsSettingsSubsystem::GetScreenPercentageForTier(EVillaQualityTier::Low), 70.0f);
	TestEqual(TEXT("Medium tier screen percentage must clamp to 85"),
		UVillaGraphicsSettingsSubsystem::GetScreenPercentageForTier(EVillaQualityTier::Medium), 85.0f);
	TestEqual(TEXT("High tier screen percentage must clamp to 100"),
		UVillaGraphicsSettingsSubsystem::GetScreenPercentageForTier(EVillaQualityTier::High), 100.0f);

	return true;
}
