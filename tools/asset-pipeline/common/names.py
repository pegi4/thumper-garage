"""Node / mesh naming rules (DATA-MODEL.md section 2.1, methodology section 6.4).

three.js PropertyBinding.sanitizeNodeName strips ``: . / [ ]`` and whitespace, so every
GLB node name and mesh datablock name must already be plain snake_case.
"""
import re

NAME_RE = re.compile(r"^[a-z][a-z0-9_]*$")

# GROUPS keys of src/core/bike-model.js (contract). Keep in sync.
GROUPS = ("frame", "engine", "drivetrain", "fuel", "exhaust", "cooling", "electrical",
          "front", "rear", "wheels", "brakes", "controls", "bodywork", "hardware")

# Rig node ids of the BikeModel contract (allowlisted: never catalogue items).
RIG_NODES = ("steer", "forkSlider", "frontWheel", "swingarm", "rearWheel", "engine",
             "crank", "piston", "conrod")

PROVENANCE_TAGS = ("oem-manual", "oem-brochure", "aftermarket-spec", "owner-measured",
                   "derived", "estimated")

MODELLED = ("full", "simplified", "texture", "hidden", "runtime", "not-modelled", "alias")


def is_valid(name: str) -> bool:
    return bool(NAME_RE.match(name or ""))


def sanitize(name: str) -> str:
    """Best-effort snake_case: 'Fork Slider.L' -> 'fork_slider_l'. Never used silently on
    final names: export_glb() fails on invalid names instead of renaming."""
    s = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", name or "")
    s = re.sub(r"[^a-zA-Z0-9]+", "_", s).strip("_").lower()
    s = re.sub(r"_+", "_", s)
    if not s or not s[0].isalpha():
        s = "n_" + s
    return s
