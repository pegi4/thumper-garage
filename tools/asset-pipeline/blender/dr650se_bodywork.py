"""DR650SE bodywork, Blender step: assembles build/cad/dr650se/bodywork/manifest.json (with glTF material variants).

    blender -b --factory-startup --python tools/asset-pipeline/blender/dr650se_bodywork.py -- \
        [manifest.json] [out.raw.glb] [render_dir|-] [overlay_json]
Defaults: build/cad/dr650se/bodywork/manifest.json -> build/dr650se_bodywork.raw.glb.
"""
import os
import runpy
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
defaults = [os.path.join(REPO, "build", "cad", "dr650se", "bodywork", "manifest.json"),
            os.path.join(REPO, "build", "dr650se_bodywork.raw.glb")]
args = args + defaults[len(args):] if len(args) < 2 else args
sys.argv = [sys.argv[0], "--"] + args
runpy.run_path(os.path.join(HERE, "body_assemble.py"), run_name="__main__")
