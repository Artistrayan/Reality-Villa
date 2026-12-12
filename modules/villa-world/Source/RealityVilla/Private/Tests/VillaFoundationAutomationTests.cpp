#include "Misc/AutomationTest.h"
#include "Network/VillaBackendSubsystem.h"
#include "Performance/VillaGraphicsSettingsSubsystem.h"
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
