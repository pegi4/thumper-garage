#!/usr/bin/env bash
# DR650SE electrical + controls package (MODELING-PLAN step 13: FIG.310A battery, 312A starter relay / coil / plug caps /
# CDI / regulator, 330A speedometer, 333A headlamp, 334A turn signals, 339A rear combination lamp, 350A wiring harness):
#   params -> CAD (build123d, --bindings writes bindings/dr650se.json rows) -> catalogue sync -> Blender assembly +
#   review renders -> duo check vs build/dr650se_base.raw.glb (rest / steer +-35 +-43 / float / C1 rider triangle / harness)
#   -> bake -> three.js load check -> validate.py
#   tools/heavy.sh tools/asset-pipeline/pilot/run_dr650se_electrical.sh [render_dir]
# Needs build/dr650se_base.raw.glb (run_dr650se.sh writes it next to the full bike) and the engine_exterior CAD manifest (plug seats).
# Never runs build_catalog.py (it resets the bindings).  No browser is started here.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$ROOT"
BIKE=dr650se
BLENDER="${BLENDER:-$HOME/.local/opt/blender/blender}"
PY="$ROOT/.asset-venv/bin/python"
RENDERS="${1:-$ROOT/build/review/${BIKE}_electrical}"
CAD="build/cad/$BIKE/electrical"
RAW="build/${BIKE}_electrical.raw.glb"
OUT="public/models/${BIKE}_electrical.glb"
declare -A T
step() { local name=$1; shift; local t0; t0=$(date +%s.%N); "$@"; T[$name]=$(echo "$(date +%s.%N) - $t0" | bc); }

step params   "$PY" -I "tools/asset-pipeline/params/$BIKE/geom_electrical.py"
step cad      "$PY" -I "tools/asset-pipeline/cad/$BIKE/electrical.py" "$CAD" --bindings
step catalog  python3 -I tools/asset-pipeline/pilot/sync_catalog_bindings.py
step blender  bash -c "\"$BLENDER\" -b --factory-startup --python tools/asset-pipeline/blender/${BIKE}_electrical.py -- \
                 \"$CAD/manifest.json\" \"$RAW\" \"$RENDERS\" 2>&1 | grep -E '^\[assemble\]|Error|Traceback|line [0-9]+' ; exit \${PIPESTATUS[0]}"
step check    "$PY" -I tools/asset-pipeline/pilot/${BIKE}_electrical_check.py
step bake     node tools/asset-pipeline/bake.mjs "$RAW" "$OUT" --report "build/reports/${BIKE}_electrical.bake.json"
step three    node tools/asset-pipeline/three_check.mjs "$OUT" --against "$RAW" \
                 --json "build/reports/${BIKE}_electrical.three.json" --quiet
step validate "$PY" -I tools/asset-pipeline/validate.py --bike "$BIKE" --glb "$OUT" --raw "$RAW" \
                 --checks "tools/asset-pipeline/checks/${BIKE}_electrical.json" \
                 --report "build/reports/${BIKE}_electrical.json" || true
printf '[electrical] %s wall-clock seconds:' "$BIKE"
for k in params cad catalog blender check bake three validate; do printf ' %s=%.2f' "$k" "${T[$k]}"; done; echo
