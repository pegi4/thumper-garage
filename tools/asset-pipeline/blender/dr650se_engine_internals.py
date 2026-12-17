"""DR650SE engine internals, Blender step: assembles build/cad/dr650se/engine_internals/manifest.json.

    blender -b --factory-startup --python tools/asset-pipeline/blender/dr650se_engine_internals.py -- \
        [manifest.json] [out.raw.glb] [render_dir|-]
Defaults: build/cad/dr650se/engine_internals/manifest.json -> build/dr650se_engine_internals.raw.glb.
"""
import os
import runpy
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
defaults = [os.path.join(REPO, "build", "cad", "dr650se", "engine_internals", "manifest.json"),
            os.path.join(REPO, "build", "dr650se_engine_internals.raw.glb")]
args = args + defaults[len(args):] if len(args) < 2 else args
sys.argv = [sys.argv[0], "--"] + args
runpy.run_path(os.path.join(HERE, "engine_internals_assemble.py"), run_name="__main__")
