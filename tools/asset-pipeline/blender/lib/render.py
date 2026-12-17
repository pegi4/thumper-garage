"""Headless orthographic review renders (Workbench by default, EEVEE or Cycles on request).

render_ortho("side.png", view="side")                 # fit all visible geometry
render_ortho("g7.png", view="side", mm_per_px=1.0954, centre=(0.745, 0.6, 0), resolution=(2400, 1500))
    -> same scale as research/_3d-references/ortho/scales.json for overlay checks (G7)

Views (app frame): side = from the rider's RIGHT (+Z), front to the image right (like the
calibrated studio images); left = from -Z; front = from +X; rear = from -X; top = from +Y.
Returns {path, view, engine, mm_per_px, centre_app, resolution, seconds, px_of(app_xyz)}.
"""
import math
import time

import bpy
from mathutils import Vector

from .frame import app_to_bl, bl_to_app

_VIEWS = {   # camera rotation (XYZ euler, deg) in Blender space; axis = Blender view direction
    "side": ((90, 0, 0), Vector((0, 1, 0))),
    "left": ((90, 0, 180), Vector((0, -1, 0))),
    "front": ((90, 0, 90), Vector((-1, 0, 0))),
    "rear": ((90, 0, -90), Vector((1, 0, 0))),
    "top": ((0, 0, 0), Vector((0, 0, -1))),
}


def _visible_bounds():
    deps = bpy.context.evaluated_depsgraph_get()
    lo, hi = Vector((1e9, 1e9, 1e9)), Vector((-1e9, -1e9, -1e9))
    found = False
    for o in bpy.context.scene.objects:
        if o.type != "MESH" or not o.visible_get():
            continue
        ev = o.evaluated_get(deps)
        for c in ev.bound_box:
            w = ev.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
            found = True
    if not found:
        raise ValueError("render_ortho: nothing visible to render")
    return lo, hi


def _cycles_gpu():
    """Enable the NVIDIA GPU for Cycles (OptiX, else CUDA). Returns the scene device to use."""
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("OPTIX", "CUDA"):
            prefs.compute_device_type = kind
            prefs.get_devices()
            devs = [d for d in prefs.devices if d.type == kind]
            if devs:
                for d in prefs.devices:
                    d.use = d.type == kind
                return "GPU"
    except Exception as e:  # noqa: BLE001
        print(f"[render] no Cycles GPU ({e}); using CPU")
    return "CPU"


def _set_engine(engine, samples, light="STUDIO"):
    sc = bpy.context.scene
    if engine == "WORKBENCH":
        sc.render.engine = "BLENDER_WORKBENCH"
        sh = sc.display.shading
        sh.light = light                # STUDIO for parts; FLAT shows reference images unshaded
        sh.color_type = "TEXTURE"      # image planes show their image; others their material colour
        sh.show_cavity = True
        sh.show_object_outline = True
    elif engine == "EEVEE":
        sc.render.engine = "BLENDER_EEVEE"
        sc.eevee.taa_render_samples = samples
    elif engine == "CYCLES":
        sc.render.engine = "CYCLES"
        sc.cycles.device = _cycles_gpu()   # RTX 2080 SUPER via OptiX/CUDA; CPU only if no GPU
        sc.cycles.samples = samples
    else:
        raise ValueError(engine)
    if engine != "WORKBENCH":
        w = sc.world or bpy.data.worlds.new("world")
        sc.world = w
        if w.node_tree is None:
            w.use_nodes = True
        bg = w.node_tree.nodes.get("Background")
        if bg:
            bg.inputs["Color"].default_value = (0.8, 0.8, 0.8, 1)
            bg.inputs["Strength"].default_value = 1.0
        if not any(o.type == "LIGHT" for o in sc.objects):
            ld = bpy.data.lights.new("review_sun", "SUN")
            ld.energy = 3.0
            lo = bpy.data.objects.new("review_sun", ld)
            lo.rotation_euler = (math.radians(50), math.radians(10), math.radians(30))
            sc.collection.objects.link(lo)
            lo.hide_viewport = False


def render_ortho(path, view="side", engine="WORKBENCH", resolution=(1600, 1000), mm_per_px=None,
                 centre=None, margin=0.06, transparent=False, samples=16, light="STUDIO"):
    t0 = time.time()
    if view not in _VIEWS:
        raise ValueError(f"view must be one of {list(_VIEWS)}")
    sc = bpy.context.scene
    rot, vdir = _VIEWS[view]
    rx, ry = resolution
    lo, hi = _visible_bounds()
    c_bl = Vector(app_to_bl(centre)) if centre is not None else (lo + hi) / 2
    cam_d = bpy.data.cameras.get("review_cam") or bpy.data.cameras.new("review_cam")
    cam = bpy.data.objects.get("review_cam") or bpy.data.objects.new("review_cam", cam_d)
    if cam.name not in sc.collection.objects:
        sc.collection.objects.link(cam)
    cam_d.type = "ORTHO"
    cam_d.sensor_fit = "AUTO"
    cam.rotation_euler = tuple(math.radians(a) for a in rot)
    size = hi - lo
    depth = abs(size.dot(vdir)) + 10.0
    cam.location = c_bl - vdir * depth
    cam_d.clip_start = 0.01
    cam_d.clip_end = depth * 3
    if mm_per_px is None:
        bpy.context.view_layer.update()
        R = cam.matrix_world.to_3x3()
        ex, ey = R @ Vector((1, 0, 0)), R @ Vector((0, 1, 0))
        corners = [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
        w = max(abs((p - c_bl).dot(ex)) for p in corners) * 2
        h = max(abs((p - c_bl).dot(ey)) for p in corners) * 2
        m_per_px = max(w / rx, h / ry) * (1 + 2 * margin)
    else:
        m_per_px = mm_per_px / 1000.0
    cam_d.ortho_scale = max(rx, ry) * m_per_px
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = rx, ry
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "Standard"     # review images: no filmic tone mapping
    sc.render.filepath = path
    used = engine
    try:
        _set_engine(engine, samples, light)
        bpy.ops.render.render(write_still=True)
    except Exception as e:                                  # no GPU context -> CPU fallback
        print(f"[render_ortho] {engine} failed ({e}); falling back to CYCLES CPU")
        used = "CYCLES"
        _set_engine("CYCLES", samples)
        bpy.ops.render.render(write_still=True)
    bpy.context.view_layer.update()
    R = cam.matrix_world.to_3x3()
    ex, ey = R @ Vector((1, 0, 0)), R @ Vector((0, 1, 0))
    cam_c = cam.matrix_world.translation.copy()
    R = R.copy()
    ex, ey = ex.copy(), ey.copy()

    def px_of(app_xyz):
        p = Vector(app_to_bl(app_xyz)) - cam_c
        return (rx / 2 + p.dot(ex) / m_per_px, ry / 2 - p.dot(ey) / m_per_px)
    # leave the scene as we found it (no camera/light leaks into export_glb)
    for nm in ("review_cam", "review_sun"):
        ob = bpy.data.objects.get(nm)
        if ob is not None:
            bpy.data.objects.remove(ob)
    return {"path": path, "view": view, "engine": used, "mm_per_px": m_per_px * 1000.0,
            "centre_app": list(bl_to_app(c_bl)), "resolution": [rx, ry],
            "seconds": round(time.time() - t0, 3), "px_of": px_of}
