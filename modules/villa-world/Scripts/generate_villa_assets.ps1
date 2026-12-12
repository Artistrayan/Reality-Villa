param(
  [string]$UeRoot = "C:\Program Files\Epic Games\UE_5.9"
)

$ErrorActionPreference = "Stop"
$VillaDir = Split-Path -Parent $PSScriptRoot
$UProject = Join-Path $VillaDir "RealityVilla.uproject"
$PyScript = Join-Path $VillaDir "Content\Python\generate_villa_main_map.py"
$EditorCmd = Join-Path $UeRoot "Engine\Binaries\Win64\UnrealEditor-Cmd.exe"
$BuildBat = Join-Path $UeRoot "Engine\Build\BatchFiles\Build.bat"

if (-not (Test-Path $EditorCmd)) {
  throw "UnrealEditor-Cmd.exe not found at $EditorCmd. Pass -UeRoot <UE_5.9_PATH>."
}

Write-Host "Building RealityVillaEditor Win64 Development..."
& $BuildBat RealityVillaEditor Win64 Development -Project="$UProject" -WaitMutex -FromMsBuild

Write-Host "Generating Content/Materials/*.uasset and Content/Maps/Villa_Main.umap..."
& $EditorCmd "$UProject" "-run=pythonscript" "-script=$PyScript" -nop4 -unattended -stdout -FullStdOutLogOutput
