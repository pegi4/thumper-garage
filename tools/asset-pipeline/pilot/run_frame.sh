#!/usr/bin/env bash
# Frame + engine mounts + footrests + stand + brake pedal (MODELING-PLAN 5.2 step 6), one bike end to end:
#   CAD (build123d) -> Blender assembly + review renders -> CGI side-view overlay (G7 residuals)
#   -> bake (gltf-transform, safe flags) -> three.js load check -> bindings/catalogue -> validate.py
#   tools/asset-pipeline/pilot/run_frame.sh dr650se [render_dir]
# Machine limits: CAD and Blender run one after the other; no browser is started here.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$ROOT"
BIKE="${1:?bike}"
BLENDER="${BLENDER:-$HOME/.local/opt/blender/blender}"
PY="$ROOT/.asset-venv/bin/python"
RENDERS="${2:-$ROOT/build/review/${BIKE}_frame}"
CAD="build/cad/$BIKE/frame"
RAW="build/${BIKE}_frame.raw.glb"
OUT="public/models/${BIKE}_frame.glb"
declare -A T
step() { local name=$1; shift; local t0; t0=$(date +%s.%N); "$@"; T[$name]=$(echo "$(date +%s.%N) - $t0" | bc); }

step params   "$PY" -I "tools/asset-pipeline/params/$BIKE/geom_frame.py"
step cad      "$PY" -I "tools/asset-pipeline/cad/$BIKE/frame.py" "$CAD"
step blender  bash -c "\"$BLENDER\" -b --factory-startup --python tools/asset-pipeline/blender/${BIKE}_frame.py -- \
                 \"$CAD/manifest.json\" \"$RAW\" \"$RENDERS\" 2>&1 | grep -E '^\[assemble\]|Error|Traceback|line [0-9]+' ; exit \${PIPESTATUS[0]}"
step overlay  "$PY" -I tools/asset-pipeline/blender/frame_overlay.py "$BIKE" "$RENDERS/overlay" --manifest "$CAD/manifest.json"
step bake     node tools/asset-pipeline/bake.mjs "$RAW" "$OUT" --report "build/reports/${BIKE}_frame.bake.json"
step three    node tools/asset-pipeline/three_check.mjs "$OUT" --against "$RAW" \
                 --json "build/reports/${BIKE}_frame.three.json" --quiet
step bind     "$PY" -I tools/asset-pipeline/pilot/frame_bindings.py "$BIKE" "$CAD/manifest.json"
step validate "$PY" -I tools/asset-pipeline/validate.py --bike "$BIKE" --glb "$OUT" --raw "$RAW" \
                 --checks "tools/asset-pipeline/checks/${BIKE}_frame.json" \
                 --report "build/reports/${BIKE}_frame.json"
printf '[frame] %s wall-clock seconds:' "$BIKE"; for k in params cad blender overlay bake three bind validate; do printf ' %s=%.2f' "$k" "${T[$k]}"; done; echo
