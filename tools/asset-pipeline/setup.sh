#!/usr/bin/env bash
# Thumper Garage asset pipeline: toolchain setup (idempotent; safe to re-run).
#
#   tools/asset-pipeline/setup.sh            # install / verify everything
#   tools/asset-pipeline/setup.sh --check    # verify only, install nothing
#
# What it provides (MODELING-PLAN.md section 2, methodology section 9/10):
#   * Blender 5.3.x portable           $BLENDER (default ~/.local/opt/blender/blender; not downloaded here)
#   * Python venv for code-CAD          <repo>/.asset-venv  (build123d 0.14.x, bd_warehouse 0.3.x, jsonschema, numpy, pillow)
#     (bd_warehouse 0.4.0 pins build123d<0.14, so pip resolves 0.3.x; its sprocket/fastener modules work with 0.14)
#   * glTF-Transform CLI 4.5.1          devDependency in package.json  (node_modules/.bin/gltf-transform)
#   * .gitignore entries                .asset-venv/  build/
# Writes build/toolchain.json with the resolved versions (for the bake/validate reports).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BLENDER="${BLENDER:-$HOME/.local/opt/blender/blender}"
VENV="$ROOT/.asset-venv"
PY="${PYTHON:-python3}"
GLTF_TRANSFORM_VERSION="4.5.1"
CHECK_ONLY=0
[[ "${1:-}" == "--check" ]] && CHECK_ONLY=1

say()  { printf '\033[1m[setup]\033[0m %s\n' "$*"; }
fail() { printf '\033[31m[setup] FAIL:\033[0m %s\n' "$*" >&2; exit 1; }

cd "$ROOT"

# ---------------------------------------------------------------- 1. Blender
[[ -x "$BLENDER" ]] || fail "Blender not found at $BLENDER (set BLENDER=/path/to/blender). Portable 5.3.1: https://download.blender.org/release/Blender5.3/"
BL_VER="$("$BLENDER" --version 2>/dev/null | head -1 | awk '{print $2}')"
[[ "$BL_VER" == 5.3.* ]] || fail "expected Blender 5.3.x, got '$BL_VER' at $BLENDER"
say "Blender $BL_VER  ($BLENDER)"

# ---------------------------------------------------------------- 2. Python venv
if [[ ! -x "$VENV/bin/python" ]]; then
  (( CHECK_ONLY )) && fail "venv missing: $VENV"
  say "creating venv $VENV with $($PY --version)"
  "$PY" -m venv "$VENV"
fi
want_py_pkgs=( "build123d>=0.14,<0.15" "bd_warehouse" "jsonschema" "numpy" "pillow" )
if ! "$VENV/bin/python" -I - <<'PYEOF' 2>/dev/null
import importlib.metadata as md, sys
v = md.version("build123d"); assert v.startswith("0.14."), v
for p in ("bd_warehouse", "jsonschema", "numpy", "pillow"): md.version(p)
PYEOF
then
  (( CHECK_ONLY )) && fail "venv packages missing or wrong version"
  say "installing ${want_py_pkgs[*]}"
  "$VENV/bin/python" -m pip install --upgrade --quiet pip
  "$VENV/bin/python" -m pip install --quiet "${want_py_pkgs[@]}"
fi
"$VENV/bin/python" -I -c "import build123d, bd_warehouse, jsonschema, numpy, PIL" \
  || fail "venv imports failed"
say "venv OK: $("$VENV/bin/python" -I -c 'import importlib.metadata as m, sys; print("python", sys.version.split()[0], *[f"{p} {m.version(p)}" for p in ("build123d","bd_warehouse","jsonschema","numpy","pillow")], sep=" | ")')"

# ---------------------------------------------------------------- 3. glTF-Transform CLI (devDependency)
GT="$ROOT/node_modules/.bin/gltf-transform"
have_gt=""
[[ -x "$GT" ]] && have_gt="$(node -e "console.log(require('$ROOT/node_modules/@gltf-transform/cli/package.json').version)" 2>/dev/null || true)"
if [[ "$have_gt" != "$GLTF_TRANSFORM_VERSION" ]]; then
  (( CHECK_ONLY )) && fail "@gltf-transform/cli $GLTF_TRANSFORM_VERSION not installed (have '$have_gt')"
  say "npm i -D @gltf-transform/cli@$GLTF_TRANSFORM_VERSION"
  npm install --save-dev --save-exact --no-audit --no-fund "@gltf-transform/cli@$GLTF_TRANSFORM_VERSION"
fi
say "gltf-transform $("$GT" --version 2>/dev/null | tail -1)"

# ---------------------------------------------------------------- 4. .gitignore
for line in ".asset-venv/" "build/"; do
  if ! grep -qxF "$line" .gitignore 2>/dev/null && ! grep -qxF "${line%/}" .gitignore 2>/dev/null; then
    (( CHECK_ONLY )) && fail ".gitignore lacks $line"
    printf '%s\n' "$line" >> .gitignore; say "added $line to .gitignore"
  fi
done

# ---------------------------------------------------------------- 5. smoke tests
mkdir -p "$ROOT/build/reports" "$ROOT/build/refs" "$ROOT/build/cad"
"$BLENDER" -b --factory-startup --python-expr \
  "import bpy,sys; assert 'io_scene_gltf2' in bpy.context.preferences.addons, 'gltf addon'; print('BLENDER_OK', bpy.app.version_string)" \
  2>/dev/null | grep -q BLENDER_OK || fail "Blender headless smoke test failed"
"$VENV/bin/python" -I -c "from build123d import Box; assert abs(Box(1,2,3).volume-6)<1e-9" || fail "build123d smoke test failed"

"$VENV/bin/python" -I - "$ROOT/build/toolchain.json" "$BLENDER" "$BL_VER" "$("$GT" --version 2>/dev/null | tail -1)" <<'PYEOF'
import json, sys, platform, importlib.metadata as md, datetime
out, bl, blv, gtv = sys.argv[1:5]
def _ver(p):
    try: return md.version(p)
    except md.PackageNotFoundError: return None
json.dump({"generated": datetime.datetime.now().isoformat(timespec="seconds"),
           "blender": {"path": bl, "version": blv},
           "python": platform.python_version(),
           "packages": {p: v for p in ("build123d", "bd_warehouse", "jsonschema", "numpy", "pillow",
                                       "cadquery-ocp", "cadquery-ocp-novtk", "cadquery-ocp-proxy")
                        for v in [_ver(p)] if v},
           "gltf_transform_cli": gtv}, open(out, "w"), indent=1)
PYEOF
say "toolchain OK -> build/toolchain.json"
