"""Print node tree, names, mesh/material refs, extras and extensions of a GLB (JSON chunk only)."""
import sys, json, struct
def load(p):
    b = open(p, 'rb').read()
    assert b[:4] == b'glTF'
    ln, typ = struct.unpack_from('<I4s', b, 12)
    return json.loads(b[20:20+ln])
g = load(sys.argv[1])
print('extensionsUsed', g.get('extensionsUsed')); print('asset', g.get('asset'))
nodes = g.get('nodes', []); meshes = g.get('meshes', []); mats = g.get('materials', [])
def walk(i, d=0):
    n = nodes[i]; m = n.get('mesh')
    tri = ''
    if m is not None:
        prims = meshes[m]['primitives']
        tri = ' mats=' + ','.join(str(mats[p.get('material')].get('name') if p.get('material') is not None else None) for p in prims)
    t = ' T' if 'translation' in n else ''; r = ' R' if 'rotation' in n else ''; s=' S' if 'scale' in n else ''; mx=' M' if 'matrix' in n else ''
    ex = (' extras=' + json.dumps(n['extras'])) if 'extras' in n else ''
    ext = (' ext=' + ','.join(n['extensions'].keys())) if 'extensions' in n else ''
    print('  '*d + f"[{i}] {n.get('name')!r} mesh={m}{tri}{t}{r}{s}{mx}{ex}{ext}")
    for c in n.get('children', []): walk(c, d+1)
for sc in g.get('scenes', []):
    for r in sc['nodes']: walk(r)
print('materials', [ (m.get('name'), m.get('pbrMetallicRoughness',{}).get('baseColorFactor')) for m in mats])
if 'KHR_materials_variants' in g.get('extensions', {}): print('variants', g['extensions']['KHR_materials_variants'])
for mi, me in enumerate(meshes):
    for p in me['primitives']:
        if 'extensions' in p: print('mesh', me.get('name'), 'prim ext', json.dumps(p['extensions'])[:300])
