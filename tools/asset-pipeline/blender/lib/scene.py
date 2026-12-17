"""Scene setup and node helpers."""
import sys

import bpy

from common.names import is_valid, RIG_NODES
from .frame import app_to_bl


def script_args():
    """Arguments after '--' on the Blender command line."""
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def reset_scene():
    """Empty factory scene, metric, 1 BU = 1 m."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"
    sc.unit_settings.scale_length = 1.0
    sc.unit_settings.length_unit = "MILLIMETERS"
    return sc


def collection(name, parent=None):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(c)
    return c


def _link(obj, coll):
    (coll or bpy.context.scene.collection).objects.link(obj)


def empty(name, parent=None, loc=(0, 0, 0), coll=None, display="PLAIN_AXES", size=0.05):
    """Empty at APP-frame location `loc` (metres), relative to `parent` if given."""
    if not is_valid(name):
        raise ValueError(f"node name {name!r} must match ^[a-z][a-z0-9_]*$")
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = display
    e.empty_display_size = size
    _link(e, coll)
    e.parent = parent
    e.location = app_to_bl(loc)
    return e


def rig_node(rig, parent=None, loc=(0, 0, 0), name=None, coll=None):
    """Rig pivot empty (BikeModel contract). Node name = snake_case of the rig id
    (forkSlider -> fork_slider) because GLB node names must be snake_case; the rig id itself
    goes into extras.rig for the adapter."""
    if rig not in RIG_NODES and not rig.startswith(("cam", "intake_valve", "exhaust_valve")):
        raise ValueError(f"unknown rig node {rig!r}; expected one of {RIG_NODES} (or cam*/valve*)")
    import re
    nm = name or re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", rig).lower()
    e = empty(nm, parent, loc, coll, display="ARROWS", size=0.08)
    e["rig"] = rig
    return e


def linked_copy(src, name, parent=None, loc=(0, 0, 0), rot_app=None, coll=None):
    """Linked duplicate of `src` (shares mesh data -> one glTF mesh; children of one empty ->
    EXT_mesh_gpu_instancing with export_glb(gpu_instances=True)). loc in APP frame, relative
    to parent. rot_app: optional Blender rotation_euler (radians) to set."""
    if not is_valid(name):
        raise ValueError(f"node name {name!r} must match ^[a-z][a-z0-9_]*$")
    o = src.copy()                     # object copy, data shared
    o.name = name
    for k in list(o.keys()):           # do not inherit the source's catalogue tags
        del o[k]
    (coll or (src.users_collection[0] if src.users_collection else bpy.context.scene.collection)).objects.link(o)
    o.parent = parent
    o.matrix_parent_inverse.identity()
    o.location = app_to_bl(loc)
    if rot_app is not None:
        o.rotation_euler = rot_app
    return o
