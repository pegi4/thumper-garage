"""Offline stock APN 6 rider-path trial. Run from repository root with §23 local data."""
import json
import os
from pathlib import Path
import random
import re
import shutil
import subprocess
import tempfile
import wave

os.environ["OPENBLAS_NUM_THREADS"] = "1"
import numpy as np

DATA = Path("build/sound-allbikes/tomos-round2")
OUT = Path("build/iteration-03/apn-audio")
FS = 48000


def render():
    jobs = [j for j in json.loads((DATA / "scripts/yt_jobs.json").read_text())
            if j["ex"] == "tomos_apn6-stock"]
    rider = next(j for j in jobs if "bt104" in j["name"])
    jobs.extend([dict(j, name=j["name"].replace("hv", "rider"),
                      lpos=rider["lpos"], lright=rider["lright"])
                 for j in jobs if "_hv_" in j["name"]])
    spec = OUT / "jobs.json"
    spec.write_text(json.dumps(jobs, indent=2))
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        root = Path(tmp)
        shutil.copytree("src", root / "src")
        shutil.copy("package.json", root)
        model = root / "src/audio/physical/twostroke.js"
        src = model.read_text()
        # A second obstruction on the direct case path. Keep ground, facade,
        # intake and exhaust paths exactly as rendered by the stock engine.
        anchor = "let y = this.lGain[idx] * ((1 - sh) * x + sh * this.lLp[idx]);"
        assert src.count(anchor) == src.count("this.rzOn = false;") == 1
        trial = src.replace("this.rzOn = false;", "this.rzOn = false; this.edge = [0, 0];")
        trial = trial.replace(anchor, anchor + """
        if (s === 3 && this.rzOn) y = this.edge[e] += la * (y - this.edge[e]);""")
        # Test longer force transfer as the bearing film builds with speed.
        # _pulse conserves the impulse as duration changes.
        assert src.count("T2_BRG_TAU, 0)") == 1
        film = src.replace("T2_BRG_TAU, 0)", """T2_BRG_TAU *
          (1 + t2Clamp((this.brgF - 0.5) * 2, 0, 1)), 0)""")
        for label, code in [("stock", src), ("edge", trial), ("film", film)]:
            model.write_text(code)
            subprocess.run(["node", DATA / "scripts/render.mjs", root, spec, OUT / label],
                           check=True, env={k: v for k, v in os.environ.items() if k != "HOOK"})


def spectrum(x):
    # Equal power per FFT bin, 6 Hz resolution, no extra codec pass.
    n = 8000
    frames = np.lib.stride_tricks.sliding_window_view(x, n)[::n // 2]
    p = (np.abs(np.fft.rfft(frames * np.hanning(n))) ** 2).mean(axis=0)
    f = np.fft.rfftfreq(n, 1 / FS)

    def band(lo, hi):
        return p[(lo <= f) & (f < hi)].sum()

    base = band(60, 200)
    body, mid, upper = [10 * np.log10(band(i, 2 * i) / base) for i in (500, 1000, 2000)]
    keep = (200 <= f) & (f < 8000)
    return dict(body=body, mid=mid, upper=upper, slope=upper - mid,
                centroid=np.average(f[keep], weights=p[keep]))


def read_model(path):
    return np.fromfile(path, dtype="<f4", offset=44).reshape(-1, 2)


def score():
    scores = {}
    for job in json.loads((OUT / "jobs.json").read_text()):
        name = job["name"]
        point = name.rsplit("_s", 1)[0]
        if point not in scores and "rider" not in point:
            with wave.open(str(DATA / "yt" / (point + ".wav"))) as w:
                assert (w.getframerate(), w.getsampwidth(), w.getnchannels()) == (FS, 2, 2)
                x = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2)
                scores[point] = spectrum(x.mean(axis=1))
        for label in ("stock", "edge", "film"):
            path = OUT / label / (name + ".wav")
            x = read_model(path)
            assert np.isfinite(x).all() and np.abs(x).max() < 1
            if (label == "film" and "_idle_" in name) or (label == "edge" and "_bt" not in name and "rider" not in name):
                assert np.array_equal(x, read_model(OUT / "stock" / path.name))
            rpm = json.loads(path.with_suffix(".json").read_text())["info"]["rpmMean"]
            scores[label + "/" + name] = dict(spectrum(x.mean(axis=1)), rpm=rpm,
                                              peak=float(np.abs(x).max()))
    (OUT / "scores.json").write_text(json.dumps(scores, indent=2))
    # The archived scanner imports the detector by its old absolute path.
    scan = (DATA / "scripts/artscan.mjs").read_text()
    detector = Path("tools/artifact-detect.mjs").resolve().as_uri()
    scan, count = re.subn(r"'[^']*/tools/artifact-detect.mjs'", repr(detector), scan)
    assert count == 1
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        script = Path(tmp) / "scan.mjs"
        script.write_text(scan)
        for label in ("stock", "edge", "film"):
            print(label, flush=True)
            subprocess.run(["node", script, OUT / label], check=True)


def loudness(x):
    result = subprocess.run(["ffmpeg", "-nostdin", "-threads", "1", "-filter_threads", "1",
                             "-f", "f32le", "-ar", str(FS), "-ac", "2", "-i", "-",
                             "-af", "ebur128=peak=true", "-f", "null", "-"],
                            input=x.astype("<f4").tobytes(), stderr=subprocess.PIPE, check=True)
    summary = result.stderr.decode().split("Summary:")[-1]
    return [float(re.search(key + r":\s+([-\d.]+)", summary)[1]) for key in ("I", "Peak")]


def audition():
    rng = random.Random(7051)
    key = {}
    for point in ["wot_bt104", "wot_bt81", "wot_bt161", "wot_rk2", "idle_rider"]:
        labels = ["stock", "film"]
        rng.shuffle(labels)
        for seed in [11, 23]:
            labels.reverse()
            clips, levels = [], []
            for label in labels:
                path = OUT / label / f"apn6_{point}_s{seed}.wav"
                x = read_model(path)[:4 * FS]
                fade = np.linspace(0, 1, FS // 50)[:, None]
                x[:len(fade)] *= fade
                x[-len(fade):] *= fade[::-1]
                levels.append(loudness(x))
                clips.append(x)
            target = min(-23, *(i - peak - 2 for i, peak in levels))
            pair = [x * 10 ** ((target - i) / 20) for x, (i, _) in zip(clips, levels)]
            final = [loudness(x) for x in pair]
            assert all(abs(i - target) < 0.25 and peak < -1 for i, peak in final)
            name = f"{point}_s{seed}"
            key[name] = dict(order=labels.copy(), levels=final)
            with wave.open(str(OUT / (name + ".wav")), "wb") as w:
                w.setparams((2, 2, FS, 0, "NONE", "NONE"))
                audio = np.vstack([pair[0], np.zeros((FS // 2, 2)), pair[1]])
                w.writeframes(np.rint(audio * 32767).astype("<i2").tobytes())
    (OUT / "key.json").write_text(json.dumps(key, indent=2))


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True, parents=True)
    render()
    score()
    audition()
