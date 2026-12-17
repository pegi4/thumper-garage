"""PBR materials that mirror src/core/materials.js.

* mat('castAlu') returns the library material with the SAME NAME as the JS getter `M.castAlu`,
  so the runtime adapter can swap the GLB material for the shared three.js one (or keep it:
  the PBR values below are a transcription of materials.js and produce the same look).
* paint()/plastic()/powder() mirror the JS factories. Their names are `paint_<key>` etc.
* Every material gets custom property `lib` (-> glTF material extras -> material.userData.lib)
  = the materials.js name or factory, plus `hex` for factory materials.

Colours: JS hex values are sRGB; Blender Base Color and glTF baseColorFactor are linear, and
three.js converts hex sRGB -> linear on `new Color(hex)`. So sRGB hex -> linear here.
"""
import bpy

from common.names import is_valid


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(h):
    if isinstance(h, str):
        h = int(h.lstrip("#"), 16)
    return tuple(srgb_to_linear(((h >> s) & 0xFF) / 255.0) for s in (16, 8, 0))


# name: (hex, metalness, roughness, extra)   -- transcribed from src/core/materials.js `M`
LIB_MATERIALS = {
    # metals
    "chrome": (0xffffff, 1, 0.06, {}),
    "polishedAlu": (0xe6e8ea, 1, 0.18, {}),
    "aluminum": (0xc9ccd0, 1, 0.32, {}),
    "castAlu": (0xb5b8ba, 0.9, 0.55, {}),
    "blackCastAlu": (0x1c1d1f, 0.6, 0.55, {}),
    "anodizedGold": (0xd4a640, 1, 0.3, {}),
    "anodizedBlack": (0x18191b, 0.8, 0.35, {}),
    "steel": (0xa9adb2, 1, 0.38, {}),
    "darkSteel": (0x4a4d52, 1, 0.45, {}),
    "blackSteel": (0x141516, 0.7, 0.5, {}),
    "zincBolt": (0xd8d6c8, 1, 0.3, {}),
    "stainless": (0xc8c9cb, 1, 0.22, {}),
    "heatBlued": (0x8a7a6a, 1, 0.4, {}),
    "exhaustBlack": (0x202020, 0.5, 0.7, {}),
    "castIron": (0x55585c, 0.9, 0.7, {}),
    "brass": (0xc8a050, 1, 0.3, {}),
    "copper": (0xc4703c, 1, 0.3, {}),
    "chain": (0x5b5e63, 1, 0.45, {}),
    "discSteel": (0xb9bcc0, 1, 0.28, {}),
    "forkTube": (0xf2f2f2, 1, 0.04, {}),
    "goldForkTube": (0xd9b45a, 1, 0.12, {}),
    # non-metals
    "rubber": (0x111111, 0, 0.92, {}),
    "tire": (0x151515, 0, 0.95, {}),
    "blackPlastic": (0x151515, 0, 0.6, {}),
    "greyPlastic": (0x55585b, 0, 0.6, {}),
    "seatVinyl": (0x101010, 0, 0.75, {}),
    "gasket": (0x3a3632, 0, 0.9, {}),
    "airFilterFoam": (0xd9b23a, 0, 1, {}),
    "wire": (0x111111, 0, 0.5, {}),
    "wireRed": (0xa01010, 0, 0.5, {}),
    "coolant": (0x2bd06b, 0, 0.2, {"alpha": 0.7}),
    "radiatorCore": (0x2b2c2e, 0.8, 0.6, {}),
    "glass": (0xffffff, 0, 0.02, {"transmission": 0.95, "ior": 1.5}),
    "lensClear": (0xf4f6ff, 0, 0.05, {"transmission": 0.9}),
    "lensRed": (0xc00000, 0, 0.1, {"transmission": 0.6, "emissive": 0x300000}),
    "lensAmber": (0xff8a00, 0, 0.1, {"transmission": 0.6, "emissive": 0x301500}),
    "reflector": (0xffffff, 1, 0.02, {}),
    "bulbGlow": (0xfff6e0, 0, 1.0, {"emissive": 0xfff2d0, "emissive_strength": 2}),
    "gaugeFace": (0x0b0b0b, 0, 0.4, {}),
    "oil": (0x6a4a10, 0.2, 0.1, {"alpha": 0.8}),
    "frictionPlate": (0x6b5a45, 0.1, 0.95, {}),
    "magnet": (0x404448, 0.6, 0.5, {}),
    "copperWinding": (0xb8662a, 1, 0.35, {}),
    "sparkPlugCeramic": (0xf2f0ea, 0, 0.3, {}),
}


def _bsdf(m):
    if m.node_tree is None:           # 5.x creates node trees by default; keep a fallback
        m.use_nodes = True
    for n in m.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED":
            return n
    raise RuntimeError(f"material {m.name}: no Principled BSDF")


def _make(name, hex_color, metal, rough, coat=0.0, coat_rough=0.03, alpha=1.0, transmission=0.0,
          ior=None, emissive=None, emissive_strength=1.0, lib=None, extra_props=None):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name)
    b = _bsdf(m)
    b.inputs["Base Color"].default_value = (*hex_to_linear(hex_color), 1.0)
    b.inputs["Metallic"].default_value = float(metal)
    b.inputs["Roughness"].default_value = float(rough)
    b.inputs["Coat Weight"].default_value = float(coat)
    b.inputs["Coat Roughness"].default_value = float(coat_rough)
    if transmission:
        b.inputs["Transmission Weight"].default_value = float(transmission)
    if ior:
        b.inputs["IOR"].default_value = float(ior)
    if emissive is not None:
        b.inputs["Emission Color"].default_value = (*hex_to_linear(emissive), 1.0)
        b.inputs["Emission Strength"].default_value = float(emissive_strength)
    if alpha < 1.0:
        b.inputs["Alpha"].default_value = float(alpha)
        m.surface_render_method = "BLENDED"
    m.diffuse_color = (*hex_to_linear(hex_color), alpha)        # workbench / solid view colour
    m.metallic = float(metal)
    m.roughness = float(rough)
    m["lib"] = lib or name
    for k, v in (extra_props or {}).items():
        m[k] = v
    return m


def mat(name, **overrides):
    """Library material by its materials.js name (e.g. 'castAlu', 'discSteel', 'tire').
    Overrides (metal=, rough=, ...) create a NEW material named `<name>_<suffix>` only if you pass
    `as_name=`; otherwise overriding a shared library material is refused."""
    if name not in LIB_MATERIALS:
        raise KeyError(f"{name!r} is not in src/core/materials.js M.*; use paint()/plastic()/powder() "
                       f"or add it to materials.js first (additive change) and to LIB_MATERIALS")
    hex_color, metal, rough, extra = LIB_MATERIALS[name]
    as_name = overrides.pop("as_name", None)
    if overrides and not as_name:
        raise ValueError("overriding a shared library material needs as_name=")
    kw = dict(extra)
    if "emissive_strength" not in kw and "emissive" in kw:
        kw["emissive_strength"] = 1.0
    kw.update(overrides)
    metal = kw.pop("metal", metal)
    rough = kw.pop("rough", rough)
    return _make(as_name or name, kw.pop("hex", hex_color), metal, rough, lib=name, **kw)


def _key(prefix, key, hex_color):
    k = key or f"{int(hex_color if not isinstance(hex_color, str) else int(hex_color.lstrip('#'), 16)):06x}"
    nm = f"{prefix}_{k}"
    if not is_valid(nm):
        raise ValueError(f"material key {nm!r} must be snake_case (e.g. paint('r_134', 0xb01c22))")
    return nm


def paint(key, hex_color, metallic=False, roughness=0.35, colour_code=None, hex_source=None):
    """Glossy clearcoat paint = JS paint(color, {metallic, roughness}).
    key: slot or colour-code id, e.g. 'r_134' -> material 'paint_r_134'.
    hex_source: provenance of the colour (every OEM hex in the research is `estimated`)."""
    return _make(_key("paint", key, hex_color), hex_color, 0.6 if metallic else 0.05, roughness,
                 coat=1.0, coat_rough=0.08, lib="paint",
                 extra_props={"hex": f"#{_hex(hex_color)}", "metallic": bool(metallic),
                              **({"colourCode": colour_code} if colour_code else {}),
                              **({"hexSource": hex_source} if hex_source else {})})


def plastic(key, hex_color, roughness=0.45, gloss=False, colour_code=None, hex_source=None):
    """Moulded plastic = JS plastic(color, {roughness, gloss})."""
    if gloss:
        return _make(_key("plastic", key, hex_color), hex_color, 0, 0.3, coat=0.6, coat_rough=0.2,
                     lib="plastic", extra_props={"hex": f"#{_hex(hex_color)}", "gloss": True,
                                                 **({"colourCode": colour_code} if colour_code else {}),
                                                 **({"hexSource": hex_source} if hex_source else {})})
    return _make(_key("plastic", key, hex_color), hex_color, 0, roughness, lib="plastic",
                 extra_props={"hex": f"#{_hex(hex_color)}", "gloss": False,
                              **({"colourCode": colour_code} if colour_code else {}),
                              **({"hexSource": hex_source} if hex_source else {})})


def powder(key, hex_color, roughness=0.4, colour_code=None, hex_source=None):
    """Powder-coated / painted metal = JS powder(color, {roughness})."""
    return _make(_key("powder", key, hex_color), hex_color, 0.3, roughness, lib="powder",
                 extra_props={"hex": f"#{_hex(hex_color)}",
                              **({"colourCode": colour_code} if colour_code else {}),
                              **({"hexSource": hex_source} if hex_source else {})})


def _hex(h):
    return h.lstrip("#").lower() if isinstance(h, str) else f"{int(h):06x}"
