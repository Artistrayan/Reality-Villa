using UnrealBuildTool;

public class RealityVillaTarget : TargetRules
{
	public RealityVillaTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.V5;
		IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_4;
		ExtraModuleNames.Add("RealityVilla");
	}
}
