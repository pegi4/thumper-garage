"""DR650SE engine exterior, Blender step: assembles build/cad/dr650se/engine_exterior/manifest.json.

    blender -b --factory-startup --python tools/asset-pipeline/blender/dr650se_engine_exterior.py -- \
        [manifest.json] [out.raw.glb] [render_dir|-] [overlay_json]
Defaults: build/cad/dr650se/engine_exterior/manifest.json -> build/dr650se_engine_exterior.raw.glb.
The overlay json (engine_overlay.py writes it) asks for a transparent side render in the pixel frame of the
calibrated CGI (refs/dr650se.json, scales.json axle pixels).
"""
import os
import runpy
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
defaults = [os.path.join(REPO, "build", "cad", "dr650se", "engine_exterior", "manifest.json"),
            os.path.join(REPO, "build", "dr650se_engine_exterior.raw.glb")]
args = args + defaults[len(args):] if len(args) < 2 else args
sys.argv = [sys.argv[0], "--"] + args
runpy.run_path(os.path.join(HERE, "engine_exterior_assemble.py"), run_name="__main__")
