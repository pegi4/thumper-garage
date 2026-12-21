#!/usr/bin/env bash
# DR650SE complete bike (MODELING-PLAN 5.2, Milestones M1 + M2 + M3), from the package GLBs to public/models/dr650se.glb:
#   Blender assembly (hard-point skeleton + front_wheel / rear_wheel / fork_steering / swingarm_shock / frame packages,
#   M2: engine_exterior / engine_internals / drivetrain / intake / exhaust / fasteners, M3: bodywork / electrical /
#   cables; colour-scheme variants, review / pose / CGI-overlay renders; also build/dr650se_base.raw.glb = the bike
#   without the M3 packages for their package pipelines) -> overlay residuals (G7) -> bake (+ runtime LOD rules
#   lod/dr650se.json; the raw GLB stays exact for the checks) -> three.js load check -> catalogue coverage
#   -> checks/dr650se.json -> chassis_check (rest interference, steering / front / rear sweeps, ground) -> validate.py
#   tools/asset-pipeline/pilot/run_dr650se.sh [render_dir]
# The package pipelines (run_front_wheel.sh, run_rear_wheel.sh, run_frame.sh, ...) must have run first.
# Machine limits: everything runs one step after the other; no browser is started here. Run it through
# tools/heavy.sh (or run each step through heavy.sh by hand).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$ROOT"
BIKE=dr650se
BLENDER="${BLENDER:-$HOME/.local/opt/blender/blender}"
PY="$ROOT/.asset-venv/bin/python"
RENDERS="${1:-$ROOT/build/review/$BIKE}"
RAW="build/$BIKE.raw.glb"
OUT="public/models/$BIKE.glb"
declare -A T
step() { local name=$1; shift; local t0; t0=$(date +%s.%N); "$@"; T[$name]=$(echo "$(date +%s.%N) - $t0" | bc); }

step blender  bash -c "\"$BLENDER\" -b --factory-startup --python tools/asset-pipeline/blender/$BIKE.py -- \
                 \"$RAW\" \"$RENDERS\" 2>&1 | grep -E '^\[assemble\]|Error|Traceback|line [0-9]+' ; exit \${PIPESTATUS[0]}"
step overlay  "$PY" -I tools/asset-pipeline/blender/${BIKE}_overlay.py "$RENDERS"
step bake     node tools/asset-pipeline/bake.mjs "$RAW" "$OUT" --report "build/reports/$BIKE.bake.json" \
                 --lod "tools/asset-pipeline/lod/$BIKE.json"
step three    node tools/asset-pipeline/three_check.mjs "$OUT" --against "$RAW" --json "build/reports/$BIKE.three.json" --quiet
step compress "$PY" -I tools/asset-pipeline/engine_compression.py --bike "$BIKE" --glb "$RAW" \
                 --report "build/reports/${BIKE}_engine_compression.json"
step coverage "$PY" -I tools/asset-pipeline/pilot/${BIKE}_coverage.py --glb "$RAW"
step checks   "$PY" -I tools/asset-pipeline/pilot/${BIKE}_checks.py
step chassis  "$PY" -I tools/asset-pipeline/chassis_check.py --bike "$BIKE" --raw "$RAW" \
                 --checks "tools/asset-pipeline/checks/$BIKE.json" --out "build/reports/${BIKE}_chassis.json"
step validate "$PY" -I tools/asset-pipeline/validate.py --bike "$BIKE" --glb "$OUT" --raw "$RAW" \
                 --checks "tools/asset-pipeline/checks/$BIKE.json" --report "build/reports/$BIKE.json" || true
printf '[%s] wall-clock seconds:' "$BIKE"; for k in blender overlay bake three compress coverage checks chassis validate; do printf ' %s=%.2f' "$k" "${T[$k]}"; done; echo
