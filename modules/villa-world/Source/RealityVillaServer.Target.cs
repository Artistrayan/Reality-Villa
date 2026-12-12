using UnrealBuildTool;

public class RealityVillaServerTarget : TargetRules
{
	public RealityVillaServerTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Server;
		DefaultBuildSettings = BuildSettingsVersion.V5;
		IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_4;
		bUsesSteam = false;
		ExtraModuleNames.Add("RealityVilla");
	}
}
