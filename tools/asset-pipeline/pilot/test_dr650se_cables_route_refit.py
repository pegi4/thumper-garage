"""DR front hose refit. Use real generated points and a short synthetic span."""
import copy
import json
from pathlib import Path
import sys
import unittest

PIPE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PIPE))
from pilot.dr650se_cables_route import CR, fit_arc_spline, refit_plan  # noqa: E402


def seed_from(route, delta):
    fixed = [copy.deepcopy(w) for w in route if w["kind"] in CR.ANCHORED]
    for w in fixed[:2]:
        w["p"] = [round(v + d, 2) for v, d in zip(w["p"], delta)]
    return fixed


class Refit(unittest.TestCase):
    def setUp(self):
        data = json.loads((PIPE / "params/dr650se/_cables_routes.json").read_text())
        self.route = data["params"]["geom.cables.route.front_brake_hose"]["value"]["waypoints"]

    def test_shared_trim(self):
        points = [[0, 0, 0], [30, 0, 0], [30, 12, 0], [60, 12, 0]]
        wps = [dict(p=p, kind=k) for p, k in zip(points, ["end", "free", "free", "end"])]
        self.assertTrue(CR.fit_radii(points, [15, 15], 12)[1])
        fitted = fit_arc_spline(wps, 12)
        self.assertEqual(fitted[::3], wps[::3])
        self.assertFalse(CR.fit_radii([w["p"] for w in fitted], [15, 15], 12)[1])
        for w in wps:
            w["kind"] = "clamp"
        self.assertEqual(fit_arc_spline(wps, 12), wps)

    def test_move(self):
        synthetic = [{"kind": kind, "name": name, "frame": "steer", "p": [i, 1, 0]}
                     for i, (name, kind) in enumerate([("mc", "end"), ("mc_out", "stub"), ("a", "free"),
                                                       ("b", "free"), ("clip_in", "guide"), ("clip_out", "guide"),
                                                       ("lower", "free"), ("caliper", "end")])]
        for route in [synthetic, self.route]:
            delta = [10, -5, 3]
            seed = seed_from(route, delta)
            before = copy.deepcopy((route, seed))
            result = refit_plan(route, seed)
            self.assertEqual((route, seed), before)
            self.assertEqual(result[:2], seed[:2])
            split = next(i for i, w in enumerate(route) if w["name"] == "clip_in")
            self.assertEqual(result[split:], route[split:])
            for i in range(2, split):
                weight = (split - i) / (split - 2)
                for x, v, shift in zip(result[i]["p"], route[i]["p"], delta):
                    self.assertAlmostEqual(x, v + shift * weight, delta=0.005001)
            self.assertEqual(refit_plan(result, seed), result)

    def test_reject(self):
        for index, key, value in [(0, "name", "a"), (1, "frame", "unrelated"),
                                  (1, "p", [1, 2, 3]), (2, "p", [4, 5, 6]),
                                  (1, "p", [0, float("nan"), 1]), (1, "p", [2, 3])]:
            with self.subTest(index=index, key=key, value=value):
                seed = seed_from(self.route, [0, 0, 0])
                seed[index][key] = value
                with self.assertRaises(ValueError):
                    refit_plan(self.route, seed)


if __name__ == "__main__":
    unittest.main()
