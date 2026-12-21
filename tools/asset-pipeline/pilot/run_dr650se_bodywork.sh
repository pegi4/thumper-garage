#!/usr/bin/env bash
# DR650SE bodywork package (MODELING-PLAN 5.2 step 12: FIG.420A fuel tank, 505A seat, 445A frame covers, 451A
# headlamp cover + front fender, 474A rear fender):
#   geom params -> CAD (cad/dr650se/bodywork.py) -> Blender assembly + colour variants + review / CGI overlay /
#   3/4 renders -> overlay composites -> body_check (BW1-BW3, G7, X1, mesh, mounting) -> bake -> three.js load check
#   -> bindings (locked from the manifest) -> catalogue sync (NOT build_catalog.py) -> validate.py
#   tools/heavy.sh bash tools/asset-pipeline/pilot/run_dr650se_bodywork.sh
# Needs the chassis / engine_exterior / intake / exhaust raw exports (the bodywork mounts on and clears them).
# Machine limits: one step after the other; run the whole script through tools/heavy.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$ROOT"
BIKE=dr650se
BLENDER="${BLENDER:-$HOME/.local/opt/blender/blender}"
PY="$ROOT/.asset-venv/bin/python"
CAD="build/cad/$BIKE/bodywork"
RAW="build/${BIKE}_bodywork.raw.glb"
OUT="public/models/${BIKE}_bodywork.glb"
REV="build/review/${BIKE}_bodywork"
mkdir -p "$REV" build/body
declare -A T
step() { local name=$1; shift; local t0; t0=$(date +%s.%N); "$@"; T[$name]=$(echo "$(date +%s.%N) - $t0" | bc); }

step params   python3 -I "tools/asset-pipeline/params/$BIKE/geom_bodywork.py"
step cad      "$PY" -I "tools/asset-pipeline/cad/$BIKE/bodywork.py" "$CAD"
step blender  bash -c "BODY_PERSP=\"$ROOT/$REV/persp_34_right.png\" BODY_VARIANTS_JSON=\"$REV/variants.json\" \
                 \"$BLENDER\" -b --factory-startup --python tools/asset-pipeline/blender/${BIKE}_bodywork.py -- \
                 \"$CAD/manifest.json\" \"$RAW\" \"$REV\" tools/asset-pipeline/blender/${BIKE}_bodywork_overlay.json \
                 2>&1 | grep -E '^\[assemble\]|Error|Traceback|line [0-9]+' ; exit \${PIPESTATUS[0]}"
step overlay  "$PY" -I tools/asset-pipeline/body_overlay_png.py
step check    "$PY" -I tools/asset-pipeline/body_check.py
step bake     node tools/asset-pipeline/bake.mjs "$RAW" "$OUT" --report "build/reports/${BIKE}_bodywork.bake.json"
step three    node tools/asset-pipeline/three_check.mjs "$OUT" --against "$RAW" \
                 --json "build/reports/${BIKE}_bodywork.three.json" --quiet
step bind     "$PY" -I "tools/asset-pipeline/cad/$BIKE/bodywork.py" "$CAD" --bindings-only
step sync     python3 -I tools/asset-pipeline/pilot/sync_catalog_bindings.py --bike "$BIKE"
step validate "$PY" -I tools/asset-pipeline/validate.py --bike "$BIKE" --glb "$OUT" --raw "$RAW" \
                 --checks "tools/asset-pipeline/checks/${BIKE}_bodywork.json" \
                 --report "build/reports/${BIKE}_bodywork.json"
printf '[bodywork] %s wall-clock seconds:' "$BIKE"
for k in params cad blender overlay check bake three bind sync validate; do printf ' %s=%.2f' "$k" "${T[$k]}"; done; echo
