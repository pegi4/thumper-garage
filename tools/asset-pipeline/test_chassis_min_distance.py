#!/usr/bin/env python3
"""Node-independent regression tests for chassis_check.min_distance."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.spatial import cKDTree
import chassis_check as CC


def original(PA, PB):
    t = cKDTree(PB)
    d, j = t.query(PA, k=1)
    k = int(np.argmin(d))
    return float(d[k]), int(k), int(j[k])


def check(name, PA, PB):
    ref = original(PA, PB)
    got = CC._min_distance_arrays(PA, PB)
    assert ref == got, f"{name}: original={ref} optimized={got}"


class Prep:
    def __init__(self, V, S):
        self.V, self.S = V, S

    def tree(self):
        return True


class Scene:
    def __init__(self, nodes):
        self.nodes = {k: Prep(*v) for k, v in nodes.items()}

    def prep(self, name):
        return self.nodes[name]


def main():
    rng = np.random.default_rng(20261221)

    def grid(nx, ny, xoff, yoff=0.0, zoff=0.0):
        x, y = np.meshgrid(np.linspace(0, 100, nx), np.linspace(0, 100, ny))
        z = 4 * np.sin(x * 0.06) * np.cos(y * 0.06)
        return np.column_stack([x.ravel() + xoff, y.ravel() + yoff, z.ravel() + zoff])

    # Structured far, near-overlap and overlapping clouds.
    a = grid(150, 150, 1200.0)
    b = grid(50, 80, 0.0)
    check("structured far", a, b)
    check("structured near-overlap", a, b + [1195.05, 0.0, 0.0])
    check("structured overlap", a, b + [1100.0, 35.0, 2.0])

    # Random far and overlapping clouds (up to 22.5k + 4k points, CPU-light).
    a = rng.uniform(0, 1000, (22500, 3))
    b = rng.uniform(0, 1000, (4000, 3)) + [2000.0, 0.0, 0.0]
    check("random far", a, b)
    a = rng.uniform(0, 1000, (12000, 3))
    b = rng.uniform(0, 1000, (4000, 3))
    check("random overlap", a, b)
    for k in range(25):
        x = rng.uniform(-20, 20, (int(rng.integers(1, 120)), 3))
        y = rng.uniform(-20, 20, (int(rng.integers(1, 120)), 3))
        check(f"random-small-{k}", x, y)

    # Float32 inputs (AABB math must use float64) including near-overlap boundary.
    a32 = grid(120, 120, 0.0).astype(np.float32)
    b32 = (grid(40, 40, 0.0) + [1e-4, 0.0, 0.0]).astype(np.float32)
    check("float32 near-overlap", a32, b32)
    a32 = rng.uniform(-100, 100, (3000, 3)).astype(np.float32)
    b32 = rng.uniform(-100, 100, (1000, 3)).astype(np.float32)
    check("float32 random", a32, b32)

    # Zero distance, duplicates, ties at the upper bound, and PB tie choice.
    pts = rng.uniform(-50, 50, (400, 3))
    check("coincident clouds", pts, pts.copy())
    check("duplicate PB contact", pts, np.repeat(pts[:1], 500, axis=0))
    pa_tie = np.tile(np.array([[-2.0, 0.0, 0.0], [2.0, 0.0, 0.0], [0.0, 2.0, 0.0],
                               [0.0, -2.0, 0.0], [0.0, 0.0, 2.0], [0.0, 0.0, -2.0]]), (20, 1))
    check("equal-distance PA tie", pa_tie, np.array([[0.0, 0.0, 0.0]]))
    pa_dup = np.vstack([pts, pts])
    ref = original(pa_dup, pts)
    got = CC._min_distance_arrays(pa_dup, pts)
    assert ref == got and got[1] == 0, (ref, got)
    check("near-equal ulp", np.array([[0.0, 0.0, 0.0], [0.0, 0.0, 0.0]]),
          np.array([[1.0, 0.0, 0.0], [np.nextafter(1.0, 2.0), 0.0, 0.0]]))

    # Subnormal / zero-size distances exercise the no-upper-bound branch.
    check("subnormal separation", np.array([[0.0, 0.0, 0.0]]),
          np.array([[1e-320, 0.0, 0.0]]))
    check("single point clouds", np.array([[3.0, 4.0, 0.0]]), np.array([[0.0, 0.0, 0.0]]))

    # Empty clouds return infinity without querying a missing tree.
    assert CC._min_distance_arrays(np.empty((0, 3)), np.zeros((2, 3))) == (float("inf"), -1, -1)
    assert CC._min_distance_arrays(np.zeros((2, 3)), np.empty((0, 3))) == (float("inf"), -1, -1)

    # Drop-in min_distance API and witness rounding.
    scene = Scene({
        "a": (np.array([[0.0, 0.0, 0.0], [3.0, 0.0, 0.0]], dtype=np.float32), np.empty((0, 3), dtype=np.float32)),
        "b": (np.array([[0.0, 4.0, 0.0]], dtype=np.float32), np.empty((0, 3), dtype=np.float32)),
    })
    d, wa, wb = CC.min_distance(scene, ["a"], ["b"])
    assert d == 4.0 and wa == [0.0, 0.0, 0.0] and wb == [0.0, 4.0, 0.0], (d, wa, wb)
    scene = Scene({
        "a": (np.zeros((0, 3)), np.zeros((0, 3))),
        "b": (np.array([[1.0, 2.0, 3.0]]), np.zeros((0, 3))),
    })
    assert CC.min_distance(scene, ["a"], ["b"]) == (float("inf"), [], [])

    print("chassis min_distance tests passed")


if __name__ == "__main__":
    main()
