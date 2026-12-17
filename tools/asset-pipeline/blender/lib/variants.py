"""KHR_materials_variants through the bundled glTF add-on's data model (methodology section 3.4).

Variant name = ColourScheme.gltfVariant = scheme id (DATA-MODEL.md 4.9), e.g. '1991_m_eu_white_blue'.
"""
import bpy


def _prefs():
    prefs = bpy.context.preferences.addons["io_scene_gltf2"].preferences
    if not prefs.KHR_materials_variants_ui:       # exporter skips variants unless this is on;
        prefs.KHR_materials_variants_ui = True    # setting it twice re-registers classes (error)
    return prefs


def _variants():
    _prefs()
    return bpy.data.scenes[0].gltf2_KHR_materials_variants_variants


def variant_names():
    return [v.name for v in _variants()]


def ensure_variant(name):
    """Index of variant `name`, creating it if needed."""
    V = _variants()
    for v in V:
        if v.name == name:
            return v.variant_idx
    v = V.add()
    v.variant_idx = len(V) - 1
    v.name = name
    return v.variant_idx


def assign_variant(obj, variant, material, slot=0, default=None):
    """In variant(s) `variant` (name or list of names) material slot `slot` of `obj` uses `material`.

    `default` = material used when no variant is selected; defaults to the slot's current material.
    Materials are attached to the MESH data (shared by linked duplicates), like the add-on does.
    """
    names = [variant] if isinstance(variant, str) else list(variant)
    _prefs()                                       # registers the mesh-level variant properties
    if obj.type != "MESH":
        raise TypeError(f"{obj.name}: variants need a mesh object")
    if slot >= len(obj.material_slots):
        raise IndexError(f"{obj.name}: no material slot {slot}")
    me = obj.data
    if material.name not in [m.name for m in me.materials if m]:
        pass  # a variant material does not need to be in a slot; the add-on exports it by reference
    # one mesh-data entry per (slot, material); add variants to it
    entry = next((e for e in me.gltf2_variant_mesh_data
                  if e.material_slot_index == slot and e.material == material), None)
    if entry is None:
        entry = me.gltf2_variant_mesh_data.add()
        entry.material_slot_index = slot
        entry.material = material
    have = {p.variant.variant_idx for p in entry.variants}
    for n in names:
        idx = ensure_variant(n)
        if idx not in have:
            p = entry.variants.add()
            p.variant.variant_idx = idx          # nested PropertyGroup: set the index
    d = me.gltf2_variant_default_materials
    if not any(x.material_slot_index == slot for x in d):
        x = d.add()
        x.material_slot_index = slot
        x.default_material = default or obj.material_slots[slot].material
    return entry
