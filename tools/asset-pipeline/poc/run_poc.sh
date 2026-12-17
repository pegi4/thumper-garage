#!/usr/bin/env bash
# End-to-end proof of the asset pipeline (MODELING-PLAN section 2), with timings:
#   build123d part -> GLB -> Blender import + tag + variants + instancing + checks + renders -> GLB
#   -> bake (gltf-transform 4.5.1, safe flags) -> three.js r187 GLTFLoader (Node) -> validate.py
# Outputs: build/cad/poc/, build/poc/, build/reports/poc*.json. Exit code != 0 on any failure.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$ROOT"
BLENDER="${BLENDER:-$HOME/.local/opt/blender/blender}"
PY="$ROOT/.asset-venv/bin/python"
RENDERS="${1:-$ROOT/build/poc/renders}"
declare -A T
step() { local name=$1; shift; local t0; t0=$(date +%s.%N); "$@"; T[$name]=$(echo "$(date +%s.%N) - $t0" | bc); }

step cad      "$PY" -I tools/asset-pipeline/poc/cad_disc_front.py --out build/cad/poc
step blender  bash -c "\"$BLENDER\" -b --factory-startup --python tools/asset-pipeline/poc/blender_assemble.py -- \
                 --cad build/cad/poc --out build/poc/poc_disc_front.raw.glb --renders \"$RENDERS\" 2>&1 \
                 | grep -E '^\[check_dims\]|^BLENDER_POC|Error|Traceback' ; exit \${PIPESTATUS[0]}"
step bake     node tools/asset-pipeline/bake.mjs build/poc/poc_disc_front.raw.glb build/poc/poc_disc_front.glb
step three    node tools/asset-pipeline/three_check.mjs build/poc/poc_disc_front.glb \
                 --against build/poc/poc_disc_front.raw.glb --expect-size disc_front=0.29,0.29,0.004,0.0005 \
                 --json build/reports/poc.three.json --quiet
step validate "$PY" -I tools/asset-pipeline/validate.py --bike poc --glb build/poc/poc_disc_front.glb \
                 --raw build/poc/poc_disc_front.raw.glb --checks tools/asset-pipeline/poc/checks.poc.json \
                 --params tools/asset-pipeline/poc/params --catalog tools/asset-pipeline/poc/poc.catalog.json \
                 --report build/reports/poc.json
printf '[poc] wall-clock seconds:'; for k in cad blender bake three validate; do printf ' %s=%.2f' "$k" "${T[$k]}"; done; echo
