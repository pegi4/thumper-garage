"""Minimal GLB reader (stdlib; numpy optional) for validation and post-export checks.

read(path) -> (gltf_json, bin_bytes)
world_matrices(gltf) -> {node_index: 4x4 row-major list}
node_paths(gltf) -> {node_index: "root/child/..."}
positions(gltf, bin, mesh_index) -> numpy (N,3) array of all primitive POSITIONs (needs numpy;
    returns None for meshopt/draco-compressed buffers, which are only decodable by their libraries)
"""
import json
import math
import struct


def read(path):
    with open(path, "rb") as f:
        data = f.read()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise ValueError(f"{path}: not a GLB")
    off, js, binchunk = 12, None, b""
    while off < length:
        clen, ctype = struct.unpack_from("<II", data, off)
        chunk = data[off + 8: off + 8 + clen]
        if ctype == 0x4E4F534A:
            js = json.loads(chunk.decode("utf-8"))
        elif ctype == 0x004E4942:
            binchunk = chunk
        off += 8 + clen
    return js, binchunk


def _mat_mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def local_matrix(node):
    if "matrix" in node:
        m = node["matrix"]  # column-major
        return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
    tx, ty, tz = node.get("translation", [0, 0, 0])
    qx, qy, qz, qw = node.get("rotation", [0, 0, 0, 1])
    sx, sy, sz = node.get("scale", [1, 1, 1])
    r = [[1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)],
         [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)],
         [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)]]
    return [[r[0][0] * sx, r[0][1] * sy, r[0][2] * sz, tx],
            [r[1][0] * sx, r[1][1] * sy, r[1][2] * sz, ty],
            [r[2][0] * sx, r[2][1] * sy, r[2][2] * sz, tz],
            [0, 0, 0, 1]]


def _roots(gltf):
    scene = gltf.get("scenes", [{}])[gltf.get("scene", 0)] if gltf.get("scenes") else {}
    return scene.get("nodes", list(range(len(gltf.get("nodes", [])))))


def world_matrices(gltf):
    nodes = gltf.get("nodes", [])
    out = {}
    ident = [[1 if i == j else 0 for j in range(4)] for i in range(4)]

    def walk(i, parent):
        m = _mat_mul(parent, local_matrix(nodes[i]))
        out[i] = m
        for c in nodes[i].get("children", []):
            walk(c, m)
    for r in _roots(gltf):
        walk(r, ident)
    return out


def node_paths(gltf):
    nodes = gltf.get("nodes", [])
    out = {}

    def walk(i, p):
        path = f"{p}/{nodes[i].get('name', f'#{i}')}" if p else nodes[i].get("name", f"#{i}")
        out[i] = path
        for c in nodes[i].get("children", []):
            walk(c, path)
    for r in _roots(gltf):
        walk(r, "")
    return out


def transform_point(m, p):
    return [m[i][0] * p[0] + m[i][1] * p[1] + m[i][2] * p[2] + m[i][3] for i in range(3)]


def mesh_local_bounds(gltf, mesh_index):
    """Union of POSITION accessor min/max (mandatory in glTF, survives compression)."""
    lo, hi = [math.inf] * 3, [-math.inf] * 3
    for prim in gltf["meshes"][mesh_index]["primitives"]:
        acc = gltf["accessors"][prim["attributes"]["POSITION"]]
        mn, mx = acc.get("min"), acc.get("max")
        if mn is None or mx is None:
            continue
        if acc.get("normalized") or acc.get("componentType") != 5126:
            # KHR_mesh_quantization: bounds are in quantized space; node matrix dequantizes
            pass
        lo = [min(a, b) for a, b in zip(lo, mn)]
        hi = [max(a, b) for a, b in zip(hi, mx)]
    return lo, hi


_CT = {5120: ("b", 1), 5121: ("B", 1), 5122: ("h", 2), 5123: ("H", 2), 5125: ("I", 4), 5126: ("f", 4)}
_NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def accessor_array(gltf, binchunk, acc_index):
    """Decode an accessor into a numpy array, or None if the buffer view is compressed."""
    import numpy as np
    acc = gltf["accessors"][acc_index]
    if "bufferView" not in acc:
        return None
    bv = gltf["bufferViews"][acc["bufferView"]]
    if "EXT_meshopt_compression" in bv.get("extensions", {}) or "KHR_meshopt_compression" in bv.get("extensions", {}):
        return None
    if bv.get("buffer", 0) != 0:
        return None
    fmt, size = _CT[acc["componentType"]]
    nc = _NC[acc["type"]]
    stride = bv.get("byteStride", size * nc)
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    dt = np.dtype("<" + fmt)
    count = acc["count"]
    if stride == size * nc:
        arr = np.frombuffer(binchunk, dtype=dt, count=count * nc, offset=start).reshape(count, nc)
    else:
        raw = np.frombuffer(binchunk, dtype=np.uint8, count=stride * (count - 1) + size * nc, offset=start)
        arr = np.lib.stride_tricks.as_strided(raw, shape=(count, size * nc), strides=(stride, 1)).copy()
        arr = arr.view(dt).reshape(count, nc)
    arr = arr.astype(np.float64)
    if acc.get("normalized"):
        arr /= {"b": 127.0, "B": 255.0, "h": 32767.0, "H": 65535.0}.get(fmt, 1.0)
    return arr


def positions(gltf, binchunk, mesh_index):
    import numpy as np
    parts = []
    for prim in gltf["meshes"][mesh_index]["primitives"]:
        a = accessor_array(gltf, binchunk, prim["attributes"]["POSITION"])
        if a is None:
            return None
        parts.append(a)
    return np.concatenate(parts) if parts else np.zeros((0, 3))


def compressed(gltf):
    req = set(gltf.get("extensionsRequired", [])) | set(gltf.get("extensionsUsed", []))
    return bool(req & {"EXT_meshopt_compression", "KHR_meshopt_compression", "KHR_draco_mesh_compression"})
