#!/usr/bin/env python3
"""Offline APN 6 bearing radiation trial. Run from the repository root."""
import json
import os
from pathlib import Path
import random
import re
import shutil
import subprocess
import tempfile
import wave

for thread_pool in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS", "BLIS_NUM_THREADS"):
    os.environ[thread_pool] = "1"

import numpy as np

from apn_trial import DATA, FS, loudness, read_model

OUT = Path("build/iteration-03/apn-rider").resolve()
TRAIN = "apn6_wot_bt104_s11"
POLES = (800, 1200, 1700)
BEARING_SITE = "const block = K.block * (this.block.run(this.excBlock + rough + cB) + this.brgB.run(cD - this.cD2));"

# The short ray through the seat/thighs is strongest above the case. Only the
# bearing contribution uses this extra transfer, including its ground/room paths.
GEOMETRY = """this.apnRiderTarget = 0;
      if (Lp && Lp.pos && !Lp.onboard) {
        const rise = ps[1] - sp3[1], dx = Math.abs(ps[0] - sp3[0]), dz = Math.abs(ps[2] - sp3[2]);
        const smooth = (x) => { const t = t2Clamp(x, 0, 1); return t * t * (3 - 2 * t); };
        this.apnRiderTarget = 0.9 * smooth((rise - 0.6) / 0.3)
          * (1 - smooth((dx - 0.4) / 0.3)) * (1 - smooth((dz - 0.23) / 0.22));
      }"""
FILTER = """let bearing = this.brgB.run(cD - this.cD2);
    const step = dt / 0.035;
    this.apnRiderMix += t2Clamp(this.apnRiderTarget - this.apnRiderMix, -step, step);
    if (this.apnRiderMix !== 0 || this.apnRiderTarget !== 0) {
      this.apnRiderLp += this.apnRiderA * (bearing - this.apnRiderLp);
      this.apnRiderLp2 += this.apnRiderA * (this.apnRiderLp - this.apnRiderLp2);
      bearing += this.apnRiderMix * (this.apnRiderLp2 - bearing);
    } else {
      this.apnRiderLp = 0; this.apnRiderLp2 = 0;
    }
    const block = K.block * (this.block.run(this.excBlock + rough + cB) + bearing);"""


def replace_one(src, old, new):
    assert src.count(old) == 1, old
    return src.replace(old, new)


def variant(src, pole):
    src = replace_one(src, "this.rzOn = false;", f"""this.rzOn = false;
    this.apnRiderMix = 0; this.apnRiderTarget = 0;
    this.apnRiderLp = 0; this.apnRiderLp2 = 0;
    this.apnRiderA = 1 - Math.exp(-T2_TAU * {pole} / fs);""")
    src = replace_one(src, "const sp3 = this.srcPos[3];", "const sp3 = this.srcPos[3];\n      " + GEOMETRY)
    reset = "this.brgB.reset();"
    assert src.count(reset) == 2, reset
    src = src.replace(reset, reset + " this.apnRiderLp = 0; this.apnRiderLp2 = 0;")
    return replace_one(src, BEARING_SITE, FILTER)


def jobs():
    archived = json.loads((DATA / "scripts/yt_jobs.json").read_text())
    stock = [j for j in archived if j["ex"] == "tomos_apn6-stock"]
    rider = next(j for j in stock if j["name"] == TRAIN)
    idle = next(j for j in stock if j["name"] == "apn6_idle_hv_s11")
    for seed in (11, 23):
        stock.append(dict(idle, name=f"apn6_idle_rider_s{seed}", seed=seed,
                          lpos=rider["lpos"], lright=rider["lright"]))
        stock.append(dict(rider, name=f"apn6_wot_helmet_s{seed}", seed=seed,
                          listener="rider", lpos=None))
        stock.append(dict(idle, name=f"apn6_idle_helmet_s{seed}", seed=seed,
                          listener="rider", lpos=None))
    stock.append(dict(rider, name="apn6_switch_s11", listener="side", lpos=None,
                      switches={"1": "rider", "3": "side", "5": "rider"}))
    stock.append(dict(rider, name="apn6_repeat_s11"))
    return stock


def renderer(root, spec, out, only=None):
    cmd = ["node", root / "render.mjs", root, spec, out]
    if only:
        cmd.append(only)
    env = {k: v for k, v in os.environ.items() if k != "HOOK"}
    out.mkdir(exist_ok=True)
    with (out / "render.log").open("w") as log:
        subprocess.run(cmd, check=True, env=env, stdout=log)


def train_and_render(jobs_json):
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        root = Path(tmp)
        shutil.copytree("src", root / "src")
        shutil.copy("package.json", root)
        code = (DATA / "scripts/render.mjs").read_text()
        # Exercise the existing fade-to-zero listener switch on a WOT trace.
        code = replace_one(code, "  for (let i = 0; i < N; i += B) {", """  const switches = Object.entries(j.switches || {}).map(([t, listener]) => [Number(t), listener]);
  for (let i = 0; i < N; i += B) {
    if (switches.length && i >= (warm + switches[0][0]) * fsr) m.setListener(switches.shift()[1]);""")
        (root / "render.mjs").write_text(code)
        model = root / "src/audio/physical/twostroke.js"
        src = model.read_text()

        # Pick only on a single WOT camera/seed. The other jobs are rendered and
        # scored only after freezing a pole. Candidate bands are relative to 0.5–1
        # kHz to avoid fitting an unknown recording's bass and wind response.
        train_dir = OUT / "train"
        train_dir.mkdir(exist_ok=True)
        reference = reference_metrics(TRAIN.rsplit("_s", 1)[0])
        train_scores = {}
        for pole in (0, *POLES):
            model.write_text(variant(src, pole) if pole else src)
            folder = train_dir / str(pole)
            renderer(root, jobs_json, folder, TRAIN)
            metrics, _ = model_metrics(folder / (TRAIN + ".wav"))
            error = sum((metrics[key] - reference[key]) ** 2 for key in ("upper_body", "slope"))
            train_scores[pole] = dict(metrics, error=error)

        chosen = min(POLES, key=lambda p: train_scores[p]["error"])
        (OUT / "train.json").write_text(json.dumps({"selected_pole_hz": chosen, "scores": train_scores}, indent=2))
        print(f"Training pole {chosen} Hz", flush=True)
        for label, code in (("stock", src), ("screen", variant(src, chosen))):
            model.write_text(code)
            renderer(root, jobs_json, OUT / label)


def measures(x, trace, start=0.25):
    n = 8000
    hop = n // 2
    frames = np.lib.stride_tricks.sliding_window_view(x[round(FS * start):], n)[::hop]
    power = np.abs(np.fft.rfft(frames * np.hanning(n))) ** 2
    f = np.fft.rfftfreq(n, 1 / FS)

    def band(lo, hi):
        return power[:, (lo <= f) & (f < hi)].sum()

    base = band(60, 200)
    body, mid, upper = [10 * np.log10(band(i, 2 * i) / base) for i in (500, 1000, 2000)]
    centers = start + (hop * np.arange(len(frames)) + n // 2) / FS
    rpm = np.interp(centers, trace[:, 0], trace[:, 1])
    order_freq = (rpm / 60)[:, None] * np.arange(1, 5)
    order_power = np.array([power[np.abs(f - hz[:, None]) <= 12].sum() for hz in order_freq.T])
    harmonic_cov = np.std(order_power) / np.mean(order_power)
    keep = (200 <= f) & (f < 8000)
    return dict(body=body, mid=mid, upper=upper, upper_body=upper - body, slope=upper - mid,
                centroid=np.average(f[keep], weights=power[:, keep].mean(axis=0)),
                harmonic_cov=harmonic_cov)


def reference_metrics(point):
    path = DATA / "yt" / (point + ".wav")
    with wave.open(str(path)) as w:
        assert (w.getframerate(), w.getsampwidth(), w.getnchannels()) == (FS, 2, 2)
        x = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2)
    trace = np.asarray(json.loads(path.with_suffix(".trace.json").read_text()))
    return measures(x.mean(axis=1), trace)


def model_metrics(path):
    x = read_model(path)
    detail = json.loads(path.with_suffix(".json").read_text())
    trace = np.asarray(detail["log"])
    assert np.isfinite(x).all() and np.abs(x).max() < 0.9999
    return dict(measures(x.mean(axis=1), trace), peak=float(np.abs(x).max()),
                rpm=detail["info"]["rpmMean"]), detail


def score(job_list):
    results = {}
    archived_points = {j["name"].rsplit("_s", 1)[0] for j in job_list if (DATA / "yt" / (
        j["name"].rsplit("_s", 1)[0] + ".wav")).exists()}
    for point in sorted(archived_points):
        results[point] = dict(reference=reference_metrics(point))
    for job in job_list:
        name = job["name"]
        real_point = name.rsplit("_s", 1)[0]
        stock = OUT / "stock" / (name + ".wav")
        screen = OUT / "screen" / stock.name
        a, raw_a = model_metrics(stock)
        b, raw_b = model_metrics(screen)
        assert raw_a["log"] == raw_b["log"], name
        assert {k: v for k, v in raw_a["info"].items() if k != "peak"} == {
            k: v for k, v in raw_b["info"].items() if k != "peak"}, name
        null = stock.read_bytes() == screen.read_bytes()
        untouched = real_point == "apn6_wot_rk2" or real_point in {
            "apn6_idle_hv", "apn6_idle_iuorig", "apn6_idle_jh"}
        assert null == untouched, name
        results.setdefault(real_point, {})[name.rsplit("_", 1)[-1]] = dict(stock=a, screen=b, identical=null)
    for label in ("stock", "screen"):
        r = (OUT / label / "apn6_repeat_s11.wav").read_bytes()
        assert r == (OUT / label / (TRAIN + ".wav")).read_bytes(), label
    (OUT / "scores.json").write_text(json.dumps(results, indent=2))


def artifacts():
    scan = (DATA / "scripts/artscan.mjs").read_text()
    detector = Path("tools/artifact-detect.mjs").resolve().as_uri()
    scan, count = re.subn(r"'[^']*/tools/artifact-detect.mjs'", repr(detector), scan)
    assert count == 1
    scan = replace_one(scan, "h.clicksPerS > 2", "h.clicksPerS > 0")
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        script = Path(tmp) / "scan.mjs"
        script.write_text(scan)
        output = []
        for label in ("stock", "screen"):
            result = subprocess.run(["node", script, OUT / label], check=True, capture_output=True, text=True)
            output.append(f"{label}\n{result.stdout}")
    (OUT / "artifacts.log").write_text("\n".join(output))
    print("".join(output), end="")


def audition():
    rng = random.Random(9018)
    key = {}
    files = ("wot_bt104", "wot_bt81", "wot_bt161", "wot_rk2", "idle_rider", "wot_helmet", "idle_helmet", "switch")
    for point in files:
        order = ["stock", "screen"]
        rng.shuffle(order)
        for seed in ((11,) if point == "switch" else (11, 23)):
            order.reverse()
            name = f"{point}_s{seed}"
            clips, levels = [], []
            for label in order:
                x = read_model(OUT / label / f"apn6_{name}.wav")[:4 * FS]
                fade = np.linspace(0, 1, FS // 50)[:, None]
                x[:len(fade)] *= fade
                x[-len(fade):] *= fade[::-1]
                levels.append(loudness(x))
                clips.append(x)
            target = min(-23, *(level - peak - 2 for level, peak in levels))
            pair = [x * 10 ** ((target - i) / 20) for x, (i, _) in zip(clips, levels)]
            final = [loudness(x) for x in pair]
            assert all(abs(i - target) < 0.25 and peak < -1 for i, peak in final)
            with wave.open(str(OUT / (name + ".wav")), "wb") as w:
                w.setparams((2, 2, FS, 0, "NONE", "NONE"))
                audio = np.vstack([pair[0], np.zeros((FS // 2, 2)), pair[1]])
                w.writeframes(np.rint(audio * 32767).astype("<i2").tobytes())
            key[name] = dict(order=order.copy(), levels=final)
    (OUT / "key.json").write_text(json.dumps(key, indent=2))


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True, parents=True)
    job_list = jobs()
    spec = OUT / "jobs.json"
    spec.write_text(json.dumps(job_list, indent=2))
    train_and_render(spec)
    score(job_list)
    artifacts()
    audition()
