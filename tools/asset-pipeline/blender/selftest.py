"""Self-test of the Blender helper library (no research data needed).

    ~/.local/opt/blender/blender -b --factory-startup --python tools/asset-pipeline/blender/selftest.py -- [out_dir]

Checks: frame conversion, materials (library names, sRGB->linear, paint clearcoat, extras), tag()
validation, variants, export_glb pre-flight/post-check, GLB content. Exit 1 on failure.
"""
import json
import os
import sys
import tempfile
import traceback

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import (reset_scene, app_to_bl, bl_to_app, empty, rig_node, mat, paint, plastic, powder,  # noqa: E402
                 tag, assign_variant, export_glb, check_dims, script_args, LIB_MATERIALS)
from common import glb  # noqa: E402

import bpy  # noqa: E402

out_dir = (script_args() or [tempfile.mkdtemp(prefix="tg_selftest_")])[0]
os.makedirs(out_dir, exist_ok=True)
fails = []


def expect(cond, msg):
    if not cond:
        fails.append(msg)
    print(("  ok   " if cond else "  FAIL ") + msg)


def raises(fn, exc, msg):
    try:
        fn()
    except exc:
        expect(True, msg)
        return
    except Exception as e:                              # noqa: BLE001
        expect(False, f"{msg} (raised {type(e).__name__}: {e})")
        return
    expect(False, f"{msg} (no exception)")


try:
    reset_scene()
    expect(app_to_bl((1, 2, 3)) == (1.0, -3.0, 2.0), "app_to_bl: +Z right -> -Y blender, +Y up -> +Z")
    expect(bl_to_app(app_to_bl((0.1, 0.2, -0.3))) == (0.1, 0.2, -0.3), "frame round trip")
    m = mat("castAlu")
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    lin = b.inputs["Base Color"].default_value[0]
    expect(abs(lin - ((0xb5 / 255 + 0.055) / 1.055) ** 2.4) < 1e-6, "castAlu base colour is sRGB 0xb5 -> linear")
    expect(mat("castAlu") is m, "library materials are shared (one datablock per name)")
    import re
    from lib import REPO_DIR
    js = open(os.path.join(REPO_DIR, "src", "core", "materials.js")).read()
    js_names = set(re.findall(r"get (\w+)\(\) \{ return memo", js))
    drift = sorted(js_names ^ set(LIB_MATERIALS))
    expect(not drift, f"LIB_MATERIALS mirrors materials.js M.* ({len(js_names)} names; drift {drift})")
    raises(lambda: mat("unobtainium"), KeyError, "unknown library material refused")
    raises(lambda: mat("steel", rough=0.1), ValueError, "overriding a shared material needs as_name")
    p = paint("r_134", 0xb01c22, hex_source={"tag": "estimated", "tol": "visual", "src": "colours.json"})
    expect(p.name == "paint_r_134" and p["lib"] == "paint", "paint() name + lib extra")
    pb = next(n for n in p.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    expect(pb.inputs["Coat Weight"].default_value == 1.0, "paint has clearcoat 1")
    raises(lambda: paint("R-134", 0xb01c22), ValueError, "paint key must be snake_case")
    plastic("nh_1", 0x101010)
    powder("frame_black", 0x111111)

    root = rig_node("rearWheel", None, (0, 0.324, 0))
    expect(root.name == "rear_wheel" and root["rig"] == "rearWheel", "rig_node: snake name + extras.rig")
    raises(lambda: empty("Bad.Name"), ValueError, "invalid node name refused")
    bpy.ops.mesh.primitive_cylinder_add(radius=0.145, depth=0.004, vertices=128)
    d = bpy.context.object
    d.name = "disc_rear"
    d.rotation_euler = (1.5707963267948966, 0, 0)       # cylinder axis -> blender Y = app Z
    d.parent = root
    d.location = app_to_bl((0, 0, 0.07))
    d.data.materials.append(mat("discSteel"))
    raises(lambda: tag(d, group="brakez"), ValueError, "group must be a bike-model.js GROUPS key")
    raises(lambda: tag(d, group="brakes", prov={"tag": "estimated", "src": "x"}), ValueError,
           "estimated provenance needs tol")
    raises(lambda: tag(d, group="brakes", side="left"), ValueError, "side must be L/R/C/LR")
    tag(d, group="brakes", side="R", item="test__r01", part_no="00000-000-000", ref=1, qty=1,
        explode=[0, 0, 0.1], prov=[{"key": "test.od", "tag": "derived", "src": "selftest", "tol": 0.1}])
    rec = {"v": 290, "unit": "mm", "tag": "derived", "tol": 0.5, "src": "selftest"}
    res = check_dims(d, {"od": rec}, strict=False, log=False)
    expect(res[0]["pass"], f"check_dims od of a 128-gon r=145 mm: {res[0]['measured']:.3f} mm")
    raises(lambda: check_dims(d, {"od": 290}), ValueError, "check_dims refuses a bare number")
    assign_variant(d, "selftest_a", mat("discSteel"))
    assign_variant(d, ["selftest_b", "selftest_c"], mat("anodizedBlack"))
    path = os.path.join(out_dir, "selftest.glb")
    bad = empty("helper_ok")
    bad.name = "Helper"
    raises(lambda: export_glb(path), ValueError, "export_glb pre-flight rejects invalid names")
    bad.name = "helper_ok"
    s = export_glb(path, expect_nodes=["rear_wheel", "disc_rear", "helper_ok"])
    g, _ = glb.read(path)
    nodes = {n["name"]: n for n in g["nodes"]}
    expect(s["variants"] == ["selftest_a", "selftest_b", "selftest_c"], "three variants exported")
    expect(nodes["disc_rear"]["extras"]["side"] == "R" and nodes["disc_rear"]["extras"]["ref"] == "1",
           "extras exported (ref stringified)")
    expect(isinstance(nodes["disc_rear"]["extras"]["prov"], list), "prov exported as a JSON array")
    wt = nodes["rear_wheel"]["translation"]
    expect(abs(wt[1] - 0.324) < 1e-6 and abs(wt[2]) < 1e-9, "rig translation in app frame (+Y up)")
    mats = {m["name"]: m for m in g["materials"]}
    expect(mats["discSteel"]["extras"]["lib"] == "discSteel", "material extras.lib = materials.js name")
except Exception:                                       # noqa: BLE001
    traceback.print_exc()
    fails.append("exception")

print(json.dumps({"selftest": "FAIL" if fails else "OK", "fails": fails, "out": out_dir}))
sys.exit(1 if fails else 0)
