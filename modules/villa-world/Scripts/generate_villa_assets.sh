#!/usr/bin/env bash
set -euo pipefail

# Generates native UE 5.9 binary assets (Content/Materials/*.uasset + Content/Maps/Villa_Main.umap)
# using an installed Unreal Engine 5.9 UnrealEditor-Cmd binary.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VILLA_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
UPROJECT="$VILLA_DIR/RealityVilla.uproject"
PY_SCRIPT="$VILLA_DIR/Content/Python/generate_villa_main_map.py"

UE_EDITOR_CMD="${UE5_EDITOR_CMD:-UnrealEditor-Cmd}"

if ! command -v "$UE_EDITOR_CMD" >/dev/null 2>&1; then
  echo "ERROR: UnrealEditor-Cmd not found. Set UE5_EDITOR_CMD=/path/to/UnrealEditor-Cmd (UE 5.9)." >&2
  exit 1
fi

echo "Building RealityVillaEditor module..."
"${UE_EDITOR_CMD%/*}/../../Build/BatchFiles/Linux/Build.sh" RealityVillaEditor Linux Development -Project="$UPROJECT" -WaitMutex -FromMsBuild

echo "Generating Content/Materials/*.uasset and Content/Maps/Villa_Main.umap..."
"$UE_EDITOR_CMD" "$UPROJECT" -run=pythonscript -script="$PY_SCRIPT" -nop4 -unattended -stdout -FullStdOutLogOutput

test -s "$VILLA_DIR/Content/Maps/Villa_Main.umap"
echo "Verified native map asset: $VILLA_DIR/Content/Maps/Villa_Main.umap"
