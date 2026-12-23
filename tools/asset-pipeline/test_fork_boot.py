#!/usr/bin/env python3
"""Numerical tests for the DR front fork gaiter (fork_boot_l/r) compression in the chassis validator.

Covers the shared piecewise-linear map, the Scene prep integration (bit-identical rest, deformed bottom /
extension, steering, cache reuse on repeated visits to a pose, and the caliper collision that a rigid boot
flags), and the changed-body detection that keeps upper and lower boot contacts in every pose.  Runs on the
read-only raw GLB only; no sweeps, no tolerance / allowance changes.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np

import chassis_check as CC
from common import chassis_pose as CP
from common import frame_measures as FM
from common import fork_boot as FB

RAW = os.path.join(CC.REPO, "build", "dr650se.raw.glb")
BOTTOM = 0.235          # m, full front compression (chassis.travel.front - static sag)
TOP = -0.025            # m, top-out / extension state
CUF = FB.DEFAULT_CUFF   # 0.020


def _scene():
    return CC.Scene(RAW, 1.0, "dr650se")


# ------------------------------------------------------------------ pure map ---------------------------------------------------------
def test_map():
    y = np.array([0.27, 0.2755, 0.29, 0.2955, 0.40, 0.58, 0.5806, 0.59, 0.6006])
    y0, y1 = 0.2755, 0.6006
    # identity at rest
    assert np.array_equal(FB.compress(y, y0, y1, 0.0), y), "identity at rest must be bit-identical"
    # boundary behaviour at bottom compression
    d = FB.compress(y, y0, y1, BOTTOM) - y
    assert abs(d[1] - BOTTOM) < 1e-12, f"kept collar must follow slider by {BOTTOM}"      # y0 region
    assert abs(d[3] - BOTTOM) < 1e-12, "top of kept collar (y0+cuff) follows slider"
    assert abs(d[-1]) < 1e-12, "crown collar (y1) stays fixed"
    assert d[6] < d[4] < d[3], "displacement decreases from kept collar (b0) to crown (b1)"
    # extension mirrors the slider direction
    e = FB.compress(y, y0, y1, TOP) - y
    assert abs(e[1] - TOP) < 1e-12 and abs(e[-1]) < 1e-12, "extension moves kept collar down, crown fixed"
    # monotonic (no fold) across travel
    grid = np.linspace(y0, y1, 400)
    for t in (BOTTOM, TOP, 0.1, -0.015):
        assert np.all(np.diff(FB.compress(grid, y0, y1, t)) > 0), f"fold at t={t}"
    print("map ok")


# ------------------------------------------------------------- integration -----------------------------------------------------------
def test_rest_bit_identical():
    S = _scene()
    S.set_pose(None)
    got = S.prep("fork_boot_l").V
    ref, _ = FM._tris(S.m, ["fork_boot_l"], CC.V._mul)
    assert np.array_equal(got, ref), "rest boot must be bit-identical to the untouched path"
    assert np.array_equal(S.prep("fork_boot_r").V, FM._tris(S.m, ["fork_boot_r"], CC.V._mul)[0]), "R boot rest identical"
    print("rest identical ok")


def test_deform_and_clear():
    S = _scene()
    rest_local = {n: CC.local_of(S.m.nodes[S.m.index(n)]) for n in CP.POSED_NODES if S.m.index(n) is not None}
    eps = 0.2

    def depth_at(lbl, ft):
        S.set_pose(CP.overrides(rest_local, None, {"frontTravel": ft}), front_travel=ft)
        r = CC.depth_pair(S, "fork_boot_l", "caliper_housing_front", eps)
        print(f"  {lbl} ft={ft}: boot-vs-caliper depth={r['depth'] if r else None} mm")
        return r

    # rigid reference (bypass the fix) still shows the fixture's 7.34 mm contact
    S.set_pose(CP.overrides(rest_local, None, {"frontTravel": BOTTOM}), front_travel=0.0)  # treat boot as rigid
    rigid = CC.depth_pair(S, "fork_boot_l", "caliper_housing_front", eps)["depth"]
    assert rigid > 5.0, f"rigid boot must still flag the 7.34 mm contact (got {rigid})"

    # with the fix the contact clears
    r_bot = depth_at("bottom", BOTTOM)
    assert r_bot is None or r_bot["depth"] <= eps, \
        f"collapsed boot must clear the caliper at bottom (got {r_bot})"

    # deformed extents in the boot's own leg-local frame (world scale 1; node rides the steer side)
    def leg_local_y(V):
        W = np.array(S.m.world[S.m.index("fork_boot_l")])[:3, :]
        return ((V / 1000.0 - W[:, 3]) @ W[:, :3])[:, 1]

    S.set_pose(CP.overrides(rest_local, None, {"frontTravel": BOTTOM}), front_travel=BOTTOM)
    Vb = S.prep("fork_boot_l").V
    S.set_pose(CP.overrides(rest_local, None, {"frontTravel": TOP}), front_travel=TOP)
    Vt = S.prep("fork_boot_l").V
    S.set_pose(None)
    Vr2 = S.prep("fork_boot_l").V
    # bottom: kept collar up ~235 mm, crown collar fixed; extension mirrors the slider
    assert abs(leg_local_y(Vb).min() - leg_local_y(Vr2).min() - BOTTOM) < 1e-3, \
        f"kept collar must rise by ~{BOTTOM*1000:.0f}mm at bottom"
    assert abs(leg_local_y(Vb).max() - leg_local_y(Vr2).max()) < 1e-3, "crown collar fixed at bottom"
    assert abs(leg_local_y(Vt).min() - leg_local_y(Vr2).min() - TOP) < 1e-3, \
        f"kept collar must lower by ~{-TOP*1000:.0f}mm on extension"
    # no fold: deformed Y strictly increasing in mesh index order is not guaranteed, so check via monotone map on bounds grid
    y0, y1 = leg_local_y(Vr2).min(), leg_local_y(Vr2).max()
    grid = np.linspace(y0, y1, 500)
    for t in (BOTTOM, TOP):
        assert np.all(np.diff(FB.compress(grid, y0, y1, t)) > 0)
    print("deform+clear ok")


def test_pose_visits_and_steering():
    S = _scene()
    rest_local = {n: CC.local_of(S.m.nodes[S.m.index(n)]) for n in CP.POSED_NODES if S.m.index(n) is not None}
    # broad + narrow phase use the deformed box: boot-vs-caliper boxes must NOT overlap at bottom
    S.set_pose(CP.overrides(rest_local, None, {"frontTravel": BOTTOM}), front_travel=BOTTOM)
    assert not CC.boxes_overlap(S, "fork_boot_l", "caliper_housing_front"), "broad phase must drop the boot/caliper pair at bottom"
    # Even when rigid body transforms match, flex against both bands must be considered.
    for side in ("l", "r"):
        boot = f"fork_boot_{side}"
        names = [boot, f"fork_boot_band_upper_{side}", f"fork_boot_band_lower_{side}"]
        bodies = {n: S.body(n, set(CP.POSED_NODES)) for n in names}
        assert bodies[names[0]] == bodies[names[1]] == "rig_steer"
        assert bodies[names[2]] == "rig_fork_slider"
        assert S.sweep_pairs(names, bodies, set()) == [(boot, names[1]), (boot, names[2])]
    # repeated visits to the same pose reuse the cache (identical prepared mesh)
    S.set_pose(CP.overrides(rest_local, None, {"frontTravel": BOTTOM}), front_travel=BOTTOM)
    a1 = S.prep("fork_boot_l").V
    a2 = S.prep("fork_boot_l").V
    assert a1 is a2, "repeated visit to bottom must return the cached mesh"
    S.set_pose(CP.overrides(rest_local, None, {"frontTravel": BOTTOM, "steerDeg": 35.0}), front_travel=BOTTOM)
    b = S.prep("fork_boot_l").V
    S.set_pose(CP.overrides(rest_local, None, {"frontTravel": BOTTOM}), front_travel=BOTTOM)
    a3 = S.prep("fork_boot_l").V
    assert a3 is a1, "returning to the same pose reuses cache after a steered visit"
    # steering must only rotate the collapsed mesh: leg-local deformed Y is pose-invariant
    def leg_y(V, name):
        W = np.array(S.m.world[S.m.index(name)])[:3, :]
        return ((V / 1000.0 - W[:, 3]) @ W[:, :3])[:, 1]
    S.set_pose(CP.overrides(rest_local, None, {"frontTravel": BOTTOM}), front_travel=BOTTOM)
    A = leg_y(S.prep("fork_boot_l").V, "fork_boot_l")
    S.set_pose(CP.overrides(rest_local, None, {"frontTravel": BOTTOM, "steerDeg": 35.0}), front_travel=BOTTOM)
    C = S.prep("fork_boot_l").V
    assert np.allclose(A, leg_y(C, "fork_boot_l"), atol=1e-8, rtol=0), \
        "collapsed boot is pose-invariant under steering in leg-local Y"
    print("pose visits + steering ok")


def test_triangle_batches():
    rng = np.random.default_rng(42)
    tri = tuple(rng.normal(size=(130, 3)) for _ in range(3))
    tid = rng.integers(0, 130, 1600)
    for count, width in [(1, 1), (521, 48)]:
        points = rng.normal(size=(count, 3))
        neighbors = rng.integers(0, len(tid), (count, width))
        expected = np.array([FM._point_tri_dist(p, *(t[np.unique(tid[r])] for t in tri)).min()
                             for p, r in zip(points, neighbors)])
        actual = CC.nearest_triangle_distances(points, neighbors, tid, tri)
        assert np.array_equal(expected, actual)


def main():
    test_triangle_batches()
    assert os.path.isfile(RAW), "Generate the DR650SE raw GLB first"
    test_map()
    test_rest_bit_identical()
    test_deform_and_clear()
    test_pose_visits_and_steering()
    print("\nfork_boot validator tests passed")


if __name__ == "__main__":
    main()
