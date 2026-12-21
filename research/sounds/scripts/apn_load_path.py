"""APN 6 load-path experiment. Run in the repository root with the local §23 data.

Hold the cover frequency (780 Hz), Q (3), bearing transfer, controls and
seeds fixed. Cross force source with gain, then compare the two diagonal
cases against their untapered counterparts. No parameter search is involved.
"""
import argparse
import json
from pathlib import Path
import subprocess
from statistics import mean

import numpy as np

import apn_radiation as rad
from apn_rider import FS, replace_one, TRAIN
from apn_trial import read_model


OUT = Path("build/iteration-05/load-path").resolve()
PREV = Path("build/iteration-04/apn-radiation").resolve()
PULLS = ("apn6_wot_bt161", "apn6_wot_bt104", "apn6_wot_rk2")
SEEDS = (11, 23)
# (gain in Pa/N, include reciprocating inertia, taper bearing noise)
CELLS = {
    "pressure": (-0.004, False, True),
    "load": (-0.004, True, True),
    "pressure2": (-0.008, False, True),
    "load2": (-0.008, True, True),
    "pressure_full": (-0.004, False, False),
    "load2_full": (-0.008, True, False),
}


def make_panel(gain, inertia, bearing):
    def patch(src):
        src = rad.panel(src, gain=gain, bearing=bearing)
        if inertia:
            src = replace_one(src, "const force = dp * this.Ap;",
                              "const force = dp * this.Ap - this.mRec * w * w * acc;")
        return src
    return patch


def assert_mechanics(cases, labels):
    """Fresh-stock mechanical-log identity: cells must not touch the assembly.

    `log` (control log) and every non-peak `info` field must be identical across
    the fresh stock render and all factorial cells. Peak is an audio property and
    is excluded, matching apn_rider.score().
    """
    for j in cases:
        name = j["name"]
        base_log = base_info = None
        for label in labels:
            detail = json.loads((OUT / label / (name + ".json")).read_text())
            info = {k: v for k, v in detail["info"].items() if k != "peak"}
            if base_log is None:
                base_log, base_info = detail["log"], info
            else:
                assert detail["log"] == base_log, (label, name, "log")
                assert info == base_info, (label, name, "info")
    # Repeat determinism: bt104 seed 11 byte-for-byte within every label.
    for label in labels:
        r = (OUT / label / "apn6_repeat_s11.wav").read_bytes()
        assert r == (OUT / label / f"{TRAIN}.wav").read_bytes(), (label, "repeat")

    print(f"Mechanical logs and deterministic repeats matched in {len(cases)} cases for {len(labels)} variants.")


def absolute_levels(point, label, seed):
    """Same 8,000-sample Hann windows as apn_rider.measures, normalized to digital full scale."""
    data = read_model(OUT / label / f"{point}_s{seed}.wav")
    mono = data[FS // 4:].mean(axis=1)
    window = np.hanning(8000)
    frames = np.lib.stride_tricks.sliding_window_view(mono, len(window))[::4000]
    energy = np.abs(np.fft.rfft(frames * window)) ** 2
    freq = np.fft.rfftfreq(len(window), 1 / FS)
    # Only interior positive-frequency bins enter these bands.
    scale = 2 / (len(window) * np.sum(window ** 2))
    def db(lo, hi):
        bands = energy[:, (lo <= freq) & (freq < hi)].sum(axis=1)
        return float(10 * np.log10(scale * bands.mean()))
    return {"bass_dbfs": db(60, 200), "body_dbfs": db(500, 1000)}


def report(cases, labels):
    # The reference numbers are derived measurements. Only the simulator
    # renders made for this comparison are opened as audio.
    previous = json.loads((PREV / "scores.json").read_text()) if (PREV / "scores.json").exists() else {}
    names = {case["name"].rsplit("_s", 1)[0] for case in cases}
    table = {}
    for point in sorted(names):
        if "switch" in point or "repeat" in point:
            continue
        row = table[point] = {}
        ref = previous.get(point, {}).get("ref")
        for label in labels:
            both = []
            for seed in SEEDS:
                metrics = rad.metrics(point, label, seed) | absolute_levels(point, label, seed)
                assert abs(metrics["body_dbfs"] - metrics["bass_dbfs"] - metrics["body"]) < 1e-5
                both.append(metrics)
            for metric in ("body", "mid", "upper", "order_share", "rms", "bass_dbfs", "body_dbfs"):
                if metric in both[0]:
                    col = row.setdefault(metric, {})
                    if ref and metric in ref:
                        col["recording"] = round(ref[metric], 5)
                    col[label] = round(float(mean(x[metric] for x in both)), 5)
        print(point, "500-1000 Hz", row["body"], flush=True)
    effects = {}
    for point in PULLS:
        effects[point] = {}
        for metric in ("body", "mid", "upper", "order_share", "bass_dbfs", "body_dbfs"):
            t = table[point][metric]
            effects[point][metric] = {
                "inertia_only": t["load"] - t["pressure"],
                "inertia_double_gain": t["load2"] - t["pressure2"],
                "gain_only": t["pressure2"] - t["pressure"],
                "gain_with_inertia": t["load2"] - t["load"],
                "taper_only": t["pressure"] - t["pressure_full"],
                "taper_with_load2": t["load2"] - t["load2_full"],
            }
    (OUT / "load-path.json").write_text(json.dumps({
        "cells": CELLS, "seeds": SEEDS, "means": table, "differences": effects,
    }, indent=2, allow_nan=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--score-only", action="store_true", help="reuse a completed set of renders")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    rad.OUT, rad.SPEC = OUT, OUT / "jobs.json"
    if args.score_only:
        cases = json.loads(rad.SPEC.read_text())
    else:
        cases = rad.jobs()
        print("Rendering stock", flush=True)
        rad.render("stock")
        for name, cfg in CELLS.items():
            print("Rendering", name, flush=True)
            rad.render(name, make_panel(*cfg))
    labels = ["stock", *CELLS]
    assert_mechanics(cases, labels)
    report(cases, labels)
    subprocess.run(["node", Path(__file__).with_name("apn_radiation_scan.mjs"), OUT, *CELLS], check=True)


if __name__ == "__main__":
    main()
