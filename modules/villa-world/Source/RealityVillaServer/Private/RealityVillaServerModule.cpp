#include "RealityVillaServerModule.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

DEFINE_LOG_CATEGORY(LogRealityVillaServer);

void FRealityVillaServerModule::StartupModule()
{
	FString InstanceId;
	FParse::Value(FCommandLine::Get(), TEXT("InstanceId="), InstanceId);
	UE_LOG(LogRealityVillaServer, Log,
		TEXT("RealityVillaServer dedicated module initialized (InstanceId='%s')."),
		InstanceId.IsEmpty() ? TEXT("default") : *InstanceId);
}

void FRealityVillaServerModule::ShutdownModule()
{
	UE_LOG(LogRealityVillaServer, Log, TEXT("RealityVillaServer dedicated module shut down."));
}

IMPLEMENT_MODULE(FRealityVillaServerModule, RealityVillaServer)
