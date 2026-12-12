using UnrealBuildTool;

public class RealityVillaServerTarget : TargetRules
{
	public RealityVillaServerTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Server;
		DefaultBuildSettings = BuildSettingsVersion.V5;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		bUsesSteam = false;
		ExtraModuleNames.AddRange(new string[] { "RealityVilla", "RealityVillaServer" });
	}
}
