#!/usr/bin/env bash
# DR650SE cables / hoses / harness (MODELING-PLAN 5.2 step 14) + fastener pass (step 15), from the routing seeds to
# public/models/dr650se_cables.glb and the merged bike:
#   params (geom_cables.py) -> routing (pilot/dr650se_cables_route.py: SM-figure seeds relaxed against the built bike,
#   pose slack / clearance, bend radius) -> cables CAD (--bindings) -> fasteners CAD (--bindings) -> catalogue sync
#   -> Blender (cables + fasteners packages; the bike assembler merges the fasteners) -> check
#   (pilot/dr650se_cables_check.py: rest / poses / bends / stations / H1 fastener audit) -> bake -> three -> validate
#   tools/asset-pipeline/pilot/run_dr650se_cables.sh [--no-route]
# Never runs build_catalog.py (it resets the bindings).  Run it through tools/heavy.sh; no browser is started here.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$ROOT"
BIKE=dr650se
BLENDER="${BLENDER:-$HOME/.local/opt/blender/blender}"
PY="$ROOT/.asset-venv/bin/python"
CAD="build/cad/$BIKE/cables"
RAW="build/${BIKE}_cables.raw.glb"
OUT="public/models/${BIKE}_cables.glb"
declare -A T
step() { local name=$1; shift; local t0; t0=$(date +%s.%N); "$@"; T[$name]=$(echo "$(date +%s.%N) - $t0" | bc); }

step params   "$PY" -I "tools/asset-pipeline/params/$BIKE/geom_cables.py"
if [[ "${1:-}" != "--no-route" ]]; then
  step route  "$PY" -I "tools/asset-pipeline/pilot/${BIKE}_cables_route.py"
else
  T[route]=0
fi
step cad      "$PY" -I "tools/asset-pipeline/cad/$BIKE/cables.py" "$CAD" --bindings
step fast     "$PY" -I "tools/asset-pipeline/cad/$BIKE/fasteners.py" "build/cad/$BIKE/fasteners" --bindings
step catalog  python3 -I tools/asset-pipeline/pilot/sync_catalog_bindings.py
step blender  bash -c "\"$BLENDER\" -b --factory-startup --python tools/asset-pipeline/blender/${BIKE}_cables.py -- \
                 \"$CAD/manifest.json\" \"$RAW\" - 2>&1 | grep -E '^\[assemble\] export|Error|Traceback' ; exit \${PIPESTATUS[0]}"
step blfast   bash -c "\"$BLENDER\" -b --factory-startup --python tools/asset-pipeline/blender/${BIKE}_fasteners.py -- \
                 build/cad/$BIKE/fasteners/manifest.json build/${BIKE}_fasteners.raw.glb - 2>&1 | \
                 grep -E '^\[assemble\] export|Error|Traceback' ; exit \${PIPESTATUS[0]}"
step bike     bash -c "\"$BLENDER\" -b --factory-startup --python tools/asset-pipeline/blender/$BIKE.py -- \
                 build/$BIKE.raw.glb - --no-overlay --no-poses 2>&1 | grep -E '^\[assemble\] (export|fasteners)|Error|Traceback' ; exit \${PIPESTATUS[0]}"
step check    "$PY" -I tools/asset-pipeline/pilot/${BIKE}_cables_check.py
step bake     node tools/asset-pipeline/bake.mjs "$RAW" "$OUT" --report "build/reports/${BIKE}_cables.bake.json"
step three    node tools/asset-pipeline/three_check.mjs "$OUT" --against "$RAW" \
                 --json "build/reports/${BIKE}_cables.three.json" --quiet
step validate "$PY" -I tools/asset-pipeline/validate.py --bike "$BIKE" --glb "$OUT" --raw "$RAW" \
                 --checks "tools/asset-pipeline/checks/${BIKE}_cables.json" \
                 --report "build/reports/${BIKE}_cables.json" || true
printf '[cables] %s wall-clock seconds:' "$BIKE"
for k in params route cad fast catalog blender blfast bike check bake three validate; do printf ' %s=%.2f' "$k" "${T[$k]}"; done; echo
echo "then: tools/asset-pipeline/pilot/run_dr650se.sh (bake + checks of the merged bike with the fastener package)"
