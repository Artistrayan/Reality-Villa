using UnrealBuildTool;

public class RealityVillaServer : ModuleRules
{
	public RealityVillaServer(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;

		PublicDependencyModuleNames.AddRange(new string[]
		{
			"Core",
			"CoreUObject",
			"Engine",
			"HTTP",
			"Json",
			"RealityVilla"
		});
	}
}
