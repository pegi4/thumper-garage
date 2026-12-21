#!/usr/bin/env python3
"""Calibrate one stock APN 6 silencer compliance parameter in offline copies."""
import argparse
import difflib
import json
from pathlib import Path
import random
import shutil
import subprocess
import tempfile
import wave

from apn_rider import renderer
from apn_trial import DATA, FS, loudness, read_model
import numpy as np

OUT = Path("build/iteration-03/apn-body").resolve()
MODEL = Path("src/audio/physical/networks-2t.js")
STOCK_LINE = "parts: (eng) => stockParts(APN6_STOCK, true, eng), shell:"
CASES = {"stock": {}, "volume-low": {"shellV": "0.12e-3"}, "volume-high": {"shellV": "0.25e-3"},
         "resistance-low": {"rz": "0.3"}, "resistance-high": {"rz": "0.9"}}
TRAIN = "apn6_wot_bt81"
CONTROL_POINTS = ("apn6_wot_rk1", "apn6_idle_iumf", "a35_idle_w3")


def candidate(src, values):
    assert src.count(STOCK_LINE) == 1
    if not values:
        return src
    override = ", ".join(f"{key}: {value}" for key, value in values.items())
    replacement = STOCK_LINE.replace("APN6_STOCK", "{ ...APN6_STOCK, " + override + " }")
    return src.replace(STOCK_LINE, replacement)


def fit_jobs():
    archived = json.loads((DATA / "scripts/yt_jobs.json").read_text())
    return [j for j in archived if j["name"].rsplit("_s", 1)[0] == TRAIN]


def temp_setup(root):
    shutil.copytree("src", root / "src")
    shutil.copy("package.json", root)
    shutil.copy(DATA / "scripts/render.mjs", root / "render.mjs")


def synth_bands(x, lead=0.25):
    n = 8000
    frames = np.lib.stride_tricks.sliding_window_view(x[round(lead * FS):], n)[::n // 2]
    p = (np.abs(np.fft.rfft(frames * np.hanning(n))) ** 2).mean(axis=0)
    f = np.fft.rfftfreq(n, 1 / FS)

    def db(lo, hi):
        mask = (lo <= f) & (f < hi)
        return float(10 * np.log10(p[mask].sum()))

    bass = db(60, 200)
    low = db(250, 500)
    body = db(500, 1000)
    mid = db(1000, 2000)
    upper = db(2000, 4000)
    return dict(body=body - bass, mid=mid - bass, upper=upper - bass,
                body_low=body - low, mid_low=mid - low, body_upper=body - upper, slope=upper - mid,
                level=float(20 * np.log10(np.sqrt(np.mean(x ** 2)))))


def model_bands(path):
    x = read_model(path).mean(axis=1)
    return synth_bands(x)


def ref_bands(point):
    with wave.open(str(DATA / "yt" / (point + ".wav"))) as w:
        assert (w.getframerate(), w.getsampwidth(), w.getnchannels()) == (FS, 2, 2)
        x = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2)
    bands = synth_bands(x.mean(axis=1))
    del bands["level"]
    return bands


def mean_scores(folder, jobs):
    views = [model_bands(folder / (j["name"] + ".wav")) for j in jobs]
    return {k: float(np.mean([s[k] for s in views])) for k in views[0]}


def train():
    folder = OUT / "train"
    folder.mkdir(exist_ok=True)
    spec = folder / "jobs.json"
    jobs = fit_jobs()
    assert len(jobs) == 2
    spec.write_text(json.dumps(jobs, indent=2))
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        root = Path(tmp)
        temp_setup(root)
        src = (root / MODEL).read_text()
        for case, values in CASES.items():
            (root / MODEL).write_text(candidate(src, values))
            renderer(root, spec, folder / case)


def score_training():
    folder = OUT / "train"
    ref = ref_bands(TRAIN)
    jobs = fit_jobs()
    scores = {}
    for case in CASES:
        metrics = mean_scores(folder / case, jobs)
        keys = ("body_low", "mid_low", "body_upper")
        error = float(np.sqrt(np.mean([(metrics[k] - ref[k]) ** 2 for k in keys])))
        scores[case] = dict(metrics, error=error)
    best = min((key for key in CASES if key != "stock"), key=lambda key: scores[key]["error"])
    data = dict(reference=ref, best=best, scores=scores)
    (OUT / "train.json").write_text(json.dumps(data, indent=2))
    print(json.dumps(data, indent=2), flush=True)
    return best


def validation_jobs():
    archived = json.loads((DATA / "scripts/yt_jobs.json").read_text())
    return [j for j in archived if j["ex"] == "tomos_apn6-stock" or
            j["name"].rsplit("_s", 1)[0] in CONTROL_POINTS]


def validate(best):
    jobs = validation_jobs()
    spec = OUT / "jobs.json"
    spec.write_text(json.dumps(jobs, indent=2))
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        root = Path(tmp)
        temp_setup(root)
        (root / "tools").mkdir()
        shutil.copy("tools/engine-lab-render.mjs", root / "tools")
        src = (root / MODEL).read_text()
        for label in ("stock", best):
            folder = OUT / label
            (root / MODEL).write_text(candidate(src, CASES[label]))
            renderer(root, spec, folder)
            subprocess.run(["node", "tools/apn-body-test.mjs", root, folder], check=True)
    return src, score_validation(best, jobs)


def score_validation(best, jobs):
    control = [OUT / label / "control-exhausts.json" for label in ("stock", best)]
    assert control[0].read_bytes() == control[1].read_bytes()
    assert len(json.loads(control[0].read_text())) > 8
    evaluated = {}
    for point in sorted({j["name"].rsplit("_s", 1)[0] for j in jobs}):
        matching = [j for j in jobs if j["name"].rsplit("_s", 1)[0] == point]
        if point in CONTROL_POINTS:
            for j in matching:
                wav = j["name"] + ".wav"
                assert (OUT / "stock" / wav).read_bytes() == (OUT / best / wav).read_bytes(), wav
            continue
        evaluated[point] = dict(reference=ref_bands(point))
        for label in ("stock", best):
            row = mean_scores(OUT / label, matching)
            logs = [json.loads((OUT / label / (j["name"] + ".json")).read_text())["info"] for j in matching]
            row["rpm"] = float(np.mean([d["rpmMean"] for d in logs]))
            row["rpm_min"] = min(d["rpmMin"] for d in logs)
            evaluated[point][label] = row
    (OUT / "scores.json").write_text(json.dumps(evaluated, indent=2))
    return evaluated


def judge(best, evaluated):
    results = {}
    def compare(point):
        row = evaluated[point]
        return row["stock"], row[best], row["reference"]

    for point in ("apn6_wot_bt104", "apn6_wot_bt161", "apn6_wot_rk2"):
        a, b, ref = compare(point)
        results[point] = (abs(a["body"] - ref["body"]) - abs(b["body"] - ref["body"]) >= 1
                          and b["body_low"] >= a["body_low"]
                          and abs(b["mid"] - ref["mid"]) <= abs(a["mid"] - ref["mid"]) + 0.5
                          and abs(b["upper"] - ref["upper"]) <= abs(a["upper"] - ref["upper"]) + 0.5
                          and b["level"] <= a["level"] + 1)
    for point in ("apn6_idle_hv", "apn6_idle_iuorig", "apn6_idle_jh"):
        a, b, _ = compare(point)
        results[point] = (abs(b["rpm"] - a["rpm"]) <= 100 and b["rpm_min"] > 600 and
                          all(abs(b[key] - a[key]) <= 1 for key in ("body", "mid", "upper", "level")))

    stock, trial = [json.loads((OUT / label / "mechanics.json").read_text()) for label in ("stock", best)]
    results["torque_power"] = all(abs(t["brakeNm"] - s["brakeNm"]) <= 0.03 * abs(s["brakeNm"])
                                  for a, b in zip(stock["seeds"], trial["seeds"])
                                  for s, t in zip(a["torque"], b["torque"]))
    results["acceleration_top_speed"] = all(
        abs(b["roll"]["topKmh"] - a["roll"]["topKmh"]) <= 1 and
        all(abs(t - s) <= max(0.3, 0.05 * s) for s, t in zip(a["roll"]["elapsed"], b["roll"]["elapsed"]))
        for a, b in zip(stock["seeds"], trial["seeds"]))
    def artifacts(data):
        sound = [d for _, d in sorted(data["artifacts"].items())]
        return sound + [seed["roll"]["artifacts"] for seed in data["seeds"]]
    aa, bb = [artifacts(data) for data in (stock, trial)]
    results["artifacts"] = all(not any(b["steps"]) and sum(b["clicks"]) <= sum(a["clicks"])
                               for a, b in zip(aa, bb))
    (OUT / "gates.json").write_text(json.dumps(results, indent=2))
    print(json.dumps(results, indent=2), flush=True)
    return all(results.values())


def audition(best):
    rng = random.Random(78821)
    pairs = {}
    for point in ("wot_bt104", "wot_bt161", "wot_rk2", "idle_hv"):
        order = ["stock", best]
        rng.shuffle(order)
        for seed in (11, 23):
            order.reverse()
            name = f"apn6_{point}_s{seed}"
            clips = []
            levels = []
            for label in order:
                x = read_model(OUT / label / (name + ".wav"))[:4 * FS]
                fade = np.linspace(0, 1, FS // 50)[:, None]
                x[:len(fade)] *= fade
                x[-len(fade):] *= fade[::-1]
                clips.append(x)
                levels.append(loudness(x))
            target = min(-23, *(i - peak - 2 for i, peak in levels))
            matched = [x * 10 ** ((target - i) / 20) for x, (i, _) in zip(clips, levels)]
            final = [loudness(x) for x in matched]
            assert all(abs(i - target) < 0.25 and peak < -1 for i, peak in final)
            with wave.open(str(OUT / (name + "_pair.wav")), "wb") as w:
                w.setparams((2, 2, FS, 0, "NONE", "NONE"))
                audio = np.vstack([matched[0], np.zeros((FS // 2, 2)), matched[1]])
                w.writeframes(np.rint(audio * 32767).astype("<i2").tobytes())
            pairs[name] = dict(order=order.copy(), levels=final)
    (OUT / "key.json").write_text(json.dumps(pairs, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reuse-training", action="store_true", help="reuse previously rendered training WAVs")
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True, parents=True)
    if not args.reuse_training:
        train()
    best = score_training()
    source, evaluated = validate(best)
    patch = OUT / "candidate.patch"
    if judge(best, evaluated):
        diff = difflib.unified_diff(source.splitlines(keepends=True),
                                    candidate(source, CASES[best]).splitlines(keepends=True),
                                    fromfile=f"a/{MODEL}", tofile=f"b/{MODEL}")
        patch.write_text("".join(diff))
    else:
        patch.unlink(missing_ok=True)
    audition(best)
