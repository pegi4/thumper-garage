"""Thumper Garage Blender helper library (Blender 5.3.x, headless).

Use these helpers instead of raw bpy.ops (methodology section 3.5 gotcha 5).

    import sys, os
    sys.path.insert(0, os.path.join(<repo>, "tools/asset-pipeline/blender"))
    from lib import *

COORDINATES. Every helper that takes a position/vector takes it in the APP frame
(ARCHITECTURE.md): metres, +X forward, +Y up, +Z rider's right, rear axle x = 0, ground y = 0.
Blender itself is Z-up; the library converts (app (x, y, z) <-> blender (x, -z, y)), and
export_glb() writes +Y-up glTF, so GLB coordinates == app coordinates.
build123d parts are authored in the Blender/ISO vehicle frame (X fwd, Y = rider's LEFT, Z up, mm);
build123d's GLB root rotation and Blender's importer cancel out, so import_part_glb() puts them
where they were modelled.

Public API
    reset_scene(), app_to_bl(), bl_to_app(), empty(), rig_node(), collection()
    mat(), paint(), plastic(), powder(), LIB_MATERIALS
    tag(), get_tag()
    ensure_variant(), assign_variant()
    import_part_glb(), export_glb()
    check_dims(), measure()
    render_ortho()
"""
import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
PIPELINE_DIR = os.path.dirname(os.path.dirname(_HERE))          # tools/asset-pipeline
REPO_DIR = os.path.dirname(os.path.dirname(PIPELINE_DIR))
if PIPELINE_DIR not in sys.path:
    sys.path.insert(0, PIPELINE_DIR)                               # -> import common.*

from .frame import app_to_bl, bl_to_app, app_vec_to_bl, bl_vec_to_app            # noqa: E402
from .scene import reset_scene, empty, rig_node, collection, script_args, linked_copy  # noqa: E402
from .materials import mat, paint, plastic, powder, LIB_MATERIALS                # noqa: E402
from .tagging import tag, get_tag                                                # noqa: E402
from .variants import ensure_variant, assign_variant, variant_names              # noqa: E402
from .gltf_io import import_part_glb, export_glb                                 # noqa: E402
from .checks import check_dims, measure                                          # noqa: E402
from .render import render_ortho                                                 # noqa: E402

__all__ = ["app_to_bl", "bl_to_app", "app_vec_to_bl", "bl_vec_to_app", "reset_scene", "empty",
           "rig_node", "collection", "script_args", "linked_copy", "mat", "paint", "plastic", "powder",
           "LIB_MATERIALS", "tag", "get_tag", "ensure_variant", "assign_variant", "variant_names",
           "import_part_glb", "export_glb", "check_dims", "measure", "render_ortho",
           "PIPELINE_DIR", "REPO_DIR"]
