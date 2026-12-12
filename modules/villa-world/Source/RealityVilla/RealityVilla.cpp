#include "RealityVilla.h"

DEFINE_LOG_CATEGORY(LogRealityVilla);

void FRealityVillaModule::StartupModule()
{
	UE_LOG(LogRealityVilla, Log, TEXT("RealityVilla module initialized (UE 5.9)."));
}

void FRealityVillaModule::ShutdownModule()
{
	UE_LOG(LogRealityVilla, Log, TEXT("RealityVilla module shutdown."));
}

IMPLEMENT_PRIMARY_GAME_MODULE(FRealityVillaModule, RealityVilla, "RealityVilla");
