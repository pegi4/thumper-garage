#!/usr/bin/env bash
# Rear wheel + sprocket + disc + caliper + master cylinder (MODELING-PLAN 5.2 step 3), one bike end to end:
#   CAD (build123d) -> Blender assembly + tyre + renders -> bake (gltf-transform, safe flags)
#   -> three.js load check -> bindings/catalogue -> validate.py (W1-W6, B1-B3, D1, TESS, G6/G8/G9/G10, M1, P1)
#   tools/asset-pipeline/pilot/run_rear_wheel.sh dr650se [render_dir]
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$ROOT"
BIKE="${1:?bike}"
BLENDER="${BLENDER:-$HOME/.local/opt/blender/blender}"
PY="$ROOT/.asset-venv/bin/python"
RENDERS="${2:-$ROOT/build/review/${BIKE}_rear_wheel}"
CAD="build/cad/$BIKE/rear_wheel"
RAW="build/cad/$BIKE/rear_wheel.glb"
OUT="public/models/${BIKE}_rear_wheel.glb"
declare -A T
step() { local name=$1; shift; local t0; t0=$(date +%s.%N); "$@"; T[$name]=$(echo "$(date +%s.%N) - $t0" | bc); }

step cad      "$PY" -I "tools/asset-pipeline/cad/$BIKE/rear_wheel.py" "$CAD"
step blender  bash -c "\"$BLENDER\" -b --factory-startup --python tools/asset-pipeline/blender/${BIKE}_rear_wheel.py -- \
                 \"$CAD/manifest.json\" \"$RAW\" \"$RENDERS\" 2>&1 | grep -E '^\[assemble\]|Error|Traceback|line [0-9]+' ; exit \${PIPESTATUS[0]}"
step bake     node tools/asset-pipeline/bake.mjs "$RAW" "$OUT" --report "build/reports/${BIKE}_rear_wheel.bake.json"
step three    node tools/asset-pipeline/three_check.mjs "$OUT" --against "$RAW" \
                 --json "build/reports/${BIKE}_rear_wheel.three.json" --quiet
step bind     "$PY" -I tools/asset-pipeline/pilot/rear_wheel_bindings.py "$BIKE" "$CAD/manifest.json"
step validate "$PY" -I tools/asset-pipeline/validate.py --bike "$BIKE" --glb "$OUT" --raw "$RAW" \
                 --checks "tools/asset-pipeline/checks/${BIKE}_rear_wheel.json" \
                 --report "build/reports/${BIKE}_rear_wheel.json"
printf '[rear_wheel] %s wall-clock seconds:' "$BIKE"; for k in cad blender bake three bind validate; do printf ' %s=%.2f' "$k" "${T[$k]}"; done; echo
