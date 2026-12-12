"""
Reality Villa — Official UE 5.9 Editor Python Generator
Generates native Content/Materials/*.uasset PBR materials and Content/Maps/Villa_Main.umap
inside an actual Unreal Engine 5.9 Editor / UnrealEditor-Cmd session.

Usage (Windows/Linux UE 5.9):
  UnrealEditor-Cmd "<path>/RealityVilla.uproject" -run=pythonscript -script="<path>/Content/Python/generate_villa_main_map.py" -nop4 -unattended
"""

import unreal


CONTENT_FOLDERS = [
    "/Game/Maps",
    "/Game/Environment",
    "/Game/Architecture",
    "/Game/Furniture",
    "/Game/Materials",
    "/Game/Lighting",
    "/Game/Vegetation",
    "/Game/Characters",
    "/Game/UI",
    "/Game/Audio",
]


def ensure_content_folders():
    for folder in CONTENT_FOLDERS:
        if not unreal.EditorAssetLibrary.does_directory_exist(folder):
            unreal.EditorAssetLibrary.make_directory(folder)


def create_pbr_material(name, base_color, roughness, metallic=0.0, translucent=False, opacity=1.0):
    asset_path = f"/Game/Materials/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(asset_path):
        return unreal.EditorAssetLibrary.load_asset(asset_path)

    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    factory = unreal.MaterialFactoryNew()
    mat = asset_tools.create_asset(name, "/Game/Materials", unreal.Material, factory)
    if not mat:
        raise RuntimeError(f"Failed to create material asset {asset_path}")

    if translucent:
        mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
        mat.set_editor_property("two_sided", True)

    mel = unreal.MaterialEditingLibrary

    color_node = mel.create_material_expression(
        mat, unreal.MaterialExpressionVectorParameter, -380, -140
    )
    color_node.set_editor_property("parameter_name", "Color")
    color_node.set_editor_property("default_value", base_color)
    mel.connect_material_property(color_node, "", unreal.MaterialProperty.MP_BASE_COLOR)

    rough_node = mel.create_material_expression(
        mat, unreal.MaterialExpressionScalarParameter, -380, 60
    )
    rough_node.set_editor_property("parameter_name", "Roughness")
    rough_node.set_editor_property("default_value", roughness)
    mel.connect_material_property(rough_node, "", unreal.MaterialProperty.MP_ROUGHNESS)

    metal_node = mel.create_material_expression(
        mat, unreal.MaterialExpressionScalarParameter, -380, 180
    )
    metal_node.set_editor_property("parameter_name", "Metallic")
    metal_node.set_editor_property("default_value", metallic)
    mel.connect_material_property(metal_node, "", unreal.MaterialProperty.MP_METALLIC)

    if translucent:
        opacity_node = mel.create_material_expression(
            mat, unreal.MaterialExpressionScalarParameter, -380, 300
        )
        opacity_node.set_editor_property("parameter_name", "Opacity")
        opacity_node.set_editor_property("default_value", opacity)
        mel.connect_material_property(opacity_node, "", unreal.MaterialProperty.MP_OPACITY)

    mel.layout_material_expressions(mat)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(asset_path)
    return mat


def generate_materials():
    create_pbr_material("M_VillaTravertine", unreal.LinearColor(0.84, 0.80, 0.72, 1.0), 0.55)
    create_pbr_material("M_VillaPlaster", unreal.LinearColor(0.92, 0.90, 0.86, 1.0), 0.78)
    create_pbr_material("M_VillaWalnut", unreal.LinearColor(0.24, 0.15, 0.09, 1.0), 0.42)
    create_pbr_material("M_VillaMetalBrass", unreal.LinearColor(0.76, 0.60, 0.28, 1.0), 0.28, metallic=0.85)
    create_pbr_material("M_VillaFabric", unreal.LinearColor(0.72, 0.70, 0.66, 1.0), 0.88)
    create_pbr_material("M_VillaFoliage", unreal.LinearColor(0.15, 0.32, 0.13, 1.0), 0.84)
    create_pbr_material(
        "M_VillaGlass",
        unreal.LinearColor(0.36, 0.54, 0.62, 1.0),
        0.10,
        translucent=True,
        opacity=0.35,
    )
    create_pbr_material(
        "M_VillaWater",
        unreal.LinearColor(0.06, 0.56, 0.68, 1.0),
        0.05,
        translucent=True,
        opacity=0.68,
    )


def load_cpp_class(class_path):
    cls = unreal.load_class(None, class_path)
    if not cls:
        raise RuntimeError(f"Could not load C++ class: {class_path}")
    return cls


def get_editor_world():
    try:
        ue_sub = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
        if ue_sub:
            return ue_sub.get_editor_world()
    except Exception:
        pass
    return unreal.EditorLevelLibrary.get_editor_world()


def verify_reopened_level(map_path, actor_sub):
    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if not unreal.EditorAssetLibrary.does_asset_exist(map_path):
        raise RuntimeError(f"Saved level asset missing after generation: {map_path}")

    # Switch to a transient blank map first so load_level forces a real reload of Villa_Main.umap from disk
    try:
        unreal.EditorLoadingAndSavingUtils.new_blank_map(False)
    except Exception:
        pass

    if not level_sub.load_level(map_path):
        raise RuntimeError(f"Failed to reopen generated level {map_path}")

    actors = actor_sub.get_all_level_actors()
    class_names = {actor.get_class().get_name() for actor in actors if actor}
    required_classes = {
        "VillaLightingController",
        "VillaArchitectureBuilder",
        "PlayerStart",
        "NavMeshBoundsVolume",
    }
    missing = sorted(required_classes - class_names)
    if missing:
        raise RuntimeError(f"Reopened level {map_path} is missing required actors: {missing}")

    unreal.log(
        f"Reality Villa: Reopen verification passed for {map_path}. "
        f"Actor classes present: {sorted(class_names)}"
    )


def generate_villa_main_level():
    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)

    map_path = "/Game/Maps/Villa_Main"
    if unreal.EditorAssetLibrary.does_asset_exist(map_path):
        unreal.EditorAssetLibrary.delete_asset(map_path)

    if not level_sub.new_level(map_path):
        raise RuntimeError(f"Failed to create new level at {map_path}")

    lighting_cls = load_cpp_class("/Script/RealityVilla.VillaLightingController")
    builder_cls = load_cpp_class("/Script/RealityVilla.VillaArchitectureBuilder")

    actor_sub.spawn_actor_from_class(lighting_cls, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator(0.0, 0.0, 0.0))
    actor_sub.spawn_actor_from_class(builder_cls, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator(0.0, 0.0, 0.0))

    # Main Entrance & Reception spawn (inside portico facing +X living glass doors)
    player_start = actor_sub.spawn_actor_from_class(
        unreal.PlayerStart,
        unreal.Vector(-1240.0, 0.0, 96.0),
        unreal.Rotator(0.0, 0.0, 0.0),
    )
    if player_start:
        player_start.set_actor_label("PlayerStart_MainEntrance")

    # Full compound NavMeshBoundsVolume covering all 7 zones (-1900..2900 X, -1875..1725 Y)
    nav_vol = actor_sub.spawn_actor_from_class(
        unreal.NavMeshBoundsVolume,
        unreal.Vector(500.0, -75.0, 180.0),
        unreal.Rotator(0.0, 0.0, 0.0),
    )
    if nav_vol:
        nav_vol.set_actor_scale3d(unreal.Vector(48.0, 36.0, 8.0))
        nav_vol.set_actor_label("NavMeshBounds_VillaCompound")

    # Build NavMesh & Save Villa_Main.umap
    editor_world = get_editor_world()
    if editor_world:
        nav_sys = unreal.NavigationSystemV1.get_navigation_system(editor_world)
        if nav_sys:
            nav_sys.build()

    if not level_sub.save_current_level():
        raise RuntimeError(f"Failed to save {map_path}")

    verify_reopened_level(map_path, actor_sub)
    unreal.log("Reality Villa: Successfully generated and verified Content/Materials/*.uasset and Content/Maps/Villa_Main.umap")


def main():
    engine_ver = unreal.SystemLibrary.get_engine_version()
    unreal.log(f"Reality Villa: Running asset generator on Unreal Engine {engine_ver}")
    ensure_content_folders()
    generate_materials()
    generate_villa_main_level()


if __name__ == "__main__":
    main()
