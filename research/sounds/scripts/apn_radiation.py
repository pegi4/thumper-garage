"""APN 6 crankcase transmission experiment. Run from repository root."""
import json
from pathlib import Path
import random
import subprocess
import shutil
import tempfile
import wave

import apn_rider as rider
from apn_rider import DATA, FS, TRAIN, replace_one, renderer
from apn_trial import loudness, read_model
import numpy as np

OUT = Path("build/iteration-04/apn-radiation").resolve()
OUT.mkdir(parents=True, exist_ok=True)
SPEC = OUT / "jobs.json"


def jobs():
    cases = rider.jobs()
    for j in cases.copy():
        if "bt104" in j["name"]:
            cases.append(dict(j, name=j["name"].replace("bt104", "side"), listener="side", lpos=None))
    SPEC.write_text(json.dumps(cases, indent=2))
    return cases


def render(label, patch=None, only=None):
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        root = Path(tmp)
        shutil.copytree("src", root / "src")
        shutil.copy("package.json", root)
        script = (DATA / "scripts/render.mjs").read_text()
        script = replace_one(script, "    const t = i / fsr,", """    const listener = j.switches?.[Math.floor(i / fsr - warm)];
    if (listener) { m.setListener(listener); delete j.switches[Math.floor(i / fsr - warm)]; }
    const t = i / fsr,""")
        (root / "render.mjs").write_text(script)
        if patch:
            model = root / "src/audio/physical/twostroke.js"
            model.write_text(patch(model.read_text()))
        renderer(root, SPEC, OUT / label, only)


def metrics(point, label=None, seed=11):
    if label:
        path = OUT / label / f"{point}_s{seed}.wav"
        audio = read_model(path)
        peak = float(np.abs(audio).max())
        assert np.isfinite(audio).all() and peak < 0.9999
        x = audio.mean(axis=1)
        trace = np.asarray(json.loads(path.with_suffix(".json").read_text())["log"])
    else:
        path = DATA / "yt" / f"{point}.wav"
        with wave.open(str(path)) as w:
            assert (w.getframerate(), w.getsampwidth(), w.getnchannels()) == (FS, 2, 2)
            x = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2).mean(axis=1) / 32768
        trace = np.asarray(json.loads(path.with_suffix(".trace.json").read_text()))
        peak = float(np.abs(x).max())
    m = rider.measures(x, trace)
    m.update(peak=peak, rms=float(10*np.log10(np.mean(x*x))), rpm=trace[:, 1].mean())
    if "_wot_" in point:
        # Synchronous average in short windows limits cumulative trace drift.
        turns = np.cumsum(np.interp(np.arange(len(x))/FS, *trace[:, :2].T)) / (60*FS)
        start = turns[FS//4]
        grid = start + np.arange(int((turns[-1]-start)//8)*8*256)/256
        fold = np.interp(grid, turns, x).reshape(-1, 8, 256)
        spectra = np.fft.rfft(fold, axis=2)[:, :, 5:11]
        m["order_share"] = np.sum(abs(spectra.mean(axis=1))**2) / np.sum((abs(spectra)**2).mean(axis=1))
    return m


def baseline():
    result = {}
    for j in jobs():
        point = j["name"].rsplit("_s", 1)[0]
        if point in result or "switch" in point or "repeat" in point:
            continue
        row = result[point] = {}
        if (DATA / "yt" / f"{point}.wav").exists():
            row["ref"] = metrics(point)
        for seed in [11,23]:
            row[f"stock{seed}"] = metrics(point, "stock", seed)
        print(point, [np.round([m.get(k, 0) for k in ("body", "mid", "upper", "order_share", "rms")],2).tolist() for m in row.values()])
    (OUT / "baseline.json").write_text(json.dumps(result, indent=2))


def panel(src, gain=-0.004, hz=780, bearing=True):
    # Bilinear acceleration response of one loaded cover mode.
    k = np.tan(np.pi*hz/FS)
    q = 3
    d = 1 + k/q + k*k
    reset = "this.panel1 = this.panel2 = 0;"
    src = src.replace("this.brgB.reset();", "this.brgB.reset(); " + reset)
    drive = "Math.pow(1 + Math.pow(rpm/2700, 4), -0.125)" if bearing else "1"
    return replace_one(src, rider.BEARING_SITE, f"""
    const bearing = this.brgB.run(cD - this.cD2) * {drive};
    const force = dp * this.Ap;
    const cover = force * {gain/d} + this.panel1;
    this.panel1 = force * {-2*gain/d} - cover * {2*(k*k-1)/d} + this.panel2;
    this.panel2 = force * {gain/d} - cover * {(1-k/q+k*k)/d};
    const block = K.block * (this.block.run(this.excBlock + rough + cB) + bearing) + cover;""")


def probe():
    train = ["apn6_wot_bt81", "apn6_idle_hv"]
    results = {}
    for gain in [0.0015, 0.003, 0.005, -0.003, 0]:
        render("train", lambda src: panel(src, gain), ",".join(p+"_s11" for p in train))
        results[gain] = {point: metrics(point, "train") for point in train}
    (OUT / "train.json").write_text(json.dumps(results, indent=2))


def score():
    data = json.loads((OUT / "baseline.json").read_text())
    for j in jobs():
        name = j["name"]
        detail = []
        for label in ("stock", "cover"):
            path = OUT / label / (name + ".json")
            log = json.loads(path.read_text())
            log["info"].pop("peak")
            detail.append(log)
            if "repeat" in name:
                assert path.with_suffix(".wav").read_bytes() == (path.parent / (TRAIN + ".wav")).read_bytes()
        assert detail[0] == detail[1], name
    for point, row in data.items():
        for seed in (11, 23):
            row[f"cover{seed}"] = metrics(point, "cover", seed)
        cols = ("body", "mid", "upper", "order_share", "rms", "centroid", "slope")
        for label in ("stock", "cover"):
            vals = [[row[f"{label}{seed}"].get(k, 0) for k in cols] for seed in (11,23)]
            print(point, label, np.round(np.mean(vals,axis=0), 2))
    (OUT / "scores.json").write_text(json.dumps(data, indent=2))


def audition():
    rng = random.Random(9018)
    key = {}
    files = ("wot_bt104", "wot_bt81", "wot_bt161", "wot_rk2", "wot_side", "idle_hv", "idle_rider", "wot_helmet", "idle_helmet", "switch")
    for point in files:
        order = ["stock", "cover"]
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
    jobs()
    render("stock")
    baseline()
    probe()
    render("cover", panel)
    score()
    audition()
    subprocess.run(["node", Path(__file__).with_name("apn_radiation_scan.mjs"), OUT], check=True)
