"""Offline-only APN idle experiments. Run from repo root with local §23 windows."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import wave

os.environ["OPENBLAS_NUM_THREADS"] = "1"
import numpy as np

DATA = Path("build/sound-allbikes/tomos-round2")
OUT = Path("build/iteration-03/apn-idle")
OUT.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(DATA / "scripts"))
import cycana


def patch(src, old, new):
    assert src.count(old) == 1, old
    return src.replace(old, new)


def trial(src):
    # Once per spark. Vary only the pilot circuit's memory at the idle stop.
    src = patch(src, "r = q[2];", """r = i === 3 && this.thrS <= 0.02 && this.w < 230 && this.memory ? this.memory : q[2];""")
    anchor = "this.fired = fired && complete > 0.5 ? 1 : 0;"
    src = patch(src, anchor, anchor + """
    this.puff = this.fired * t2Clamp((230 - this.w) / 30, 0, 1) * t2Clamp(1 - this.thrS / 0.04, 0, 1);""")
    src = patch(src, " + jnP;", " + jnP * (1 + this.jet * this.puff);")
    # Header wall radiation driven by the existing blow-down jet pressure.
    # Ring-up and decay of the turbulent forcing, separate from gas feedback.
    src = patch(src, "const sEx0 = radEx0 + shell,", """
    const force = this.puff * this.kPJ * uj2 * (pjR / kS);
    this.puffEnv += (force - this.puffEnv) * dt / (force > this.puffEnv ? .00055 : .002);
    const pressure = this.radiate * this.puffEnv / (this.limit + this.puffEnv);
    const shellN = this._svfBN(7, nzT[(NS[T2_S_PJ] >>> 14) & T2_NZM], this.center);
    const sEx0 = radEx0 + shell + pressure * shellN * ph.noiseGain,""")
    return patch(src, "this.misPrev = 0;", "this.puffEnv = 0; this.puff = 0; this.misPrev = 0;")


OPTIONS = dict(base={}, stock={}, jet2=dict(jet=1), jet5=dict(jet=4),
               memory=dict(memory=.9), wall=dict(radiate=.45),
               soft=dict(radiate=.54, center=2300, limit=28))


def render(labels, rate, test):
    if "base" in labels and labels != ["base"]:
        raise ValueError("Render the unmodified base separately")
    jobs = json.loads((DATA / "scripts/yt_jobs.json").read_text())
    fit = ["apn6_idle_hv"]
    hold = ["apn6_idle_jh", "apn6_idle_iuorig", "apn6_idle_iumf"]
    chosen = [j for j in jobs if j["name"].rsplit("_s", 1)[0] in (hold if test else fit)]
    if test:
        chosen += [j for j in jobs if j["name"] in ("apn6_wot_bt104_s11", "a35_idle_w3_s11")]
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        root = Path(tmp)
        shutil.copytree("src", root / "src")
        shutil.copy("package.json", root)
        model = root / "src/audio/physical/twostroke.js"
        if labels != ["base"]:
            model.write_text(trial(model.read_text()))
        render = (DATA / "scripts/render.mjs").read_text()
        render = patch(render, "const fsr = 48000", f"const fsr = {rate}")
        render = patch(render, "const log = [];", "const log = []; m.cycleLog = []; let start;")
        render = patch(render, "const t = i / fsr,", "if (!start && i >= warm * fsr) start = process.cpuUsage(); const t = i / fsr,")
        render = patch(render, "const s0 = Math.round", "const cpu = process.cpuUsage(start); const s0 = Math.round")
        render = patch(render, "{ info, log }", "{ info, log, cpu, cycles: m.cycleLog.filter(c => c.t >= warm).map(c => [c.t - warm, c.fired]) }")
        script = root / "render.mjs"
        script.write_text(render)
        specs = []
        for j in chosen:
            for label in labels:
                hook = OPTIONS[label] if j["bike"] == "tomos_apn6" else {}
                defaults = dict(jet=0, memory=0, radiate=0, center=3100, limit=100)
                specs.append(dict(j, name=label + "-" + j["name"], hook=defaults | hook))
        spec = root / "jobs.json"
        spec.write_text(json.dumps(specs))
        subprocess.run(["node", script, root, spec, OUT / str(rate)], check=True,
                       env={k: v for k, v in os.environ.items() if k != "HOOK"})


def score(path, timing=True):
    if path.parent == DATA / "yt":
        with wave.open(str(path)) as w:
            rate = w.getframerate()
            assert w.getsampwidth() == 2 and w.getnchannels() == 2
            y = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2) / 32768
        trace = json.loads(path.with_suffix(".trace.json").read_text())
        rpm = np.median([r[1] for r in trace])
        result = {}
    else:
        rate = int(path.parent.name)
        y = np.fromfile(path, "<f4", offset=44).reshape(-1, 2).astype(float)
        log = json.loads(path.with_suffix(".json").read_text())
        rpm = log["info"]["rpmMean"]
        periods = np.diff(np.array(log["cycles"])[:, 0])
        result = dict(cpu=sum(log["cpu"].values()) / 1e4 * rate / len(y),
                      crank=100 * periods.std() / periods.mean(), low=log["info"]["rpmMin"])
    x = y.mean(1)
    n = rate // 5
    p = (np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, n)[::n//2] * np.hanning(n)))**2).mean(0)

    def db(lo):
        return 10 * np.log10(p[lo//5:2*lo//5].sum() / p[12:40].sum())

    result.update(rpm=rpm, rms=10*np.log10(np.mean(x*x)), peak=np.abs(y).max(),
                  mid=db(1000), hi=db(2000), hf=db(4000), air=db(8000),
                  hfShare=10*np.log10(p[800:1600].sum() / p[40:1600].sum()))
    if timing:
        cycana.FS = rate
        a = cycana.analyse(x, rpm / 60)
        result.update(kurt=a["hfKurtosis"], jitter=a["periodJitter_c2c_pct"],
                      phase=np.mean([h["phStd"] for h in a["harm"][1:4]]))
    return {k: round(float(v), 3) for k, v in result.items()}


def pairs():
    # Keep both sides time-aligned. Match stereo RMS with joint peak headroom.
    dest = OUT / "listen"
    dest.mkdir(exist_ok=True)
    for name in ("jh", "iuorig", "iumf"):
        files = [OUT / "48000" / f"{v}-apn6_idle_{name}_s11.wav" for v in ("base", "soft")]
        y = np.stack([np.fromfile(f, "<f4", offset=44).reshape(-1, 2) for f in files])
        y /= np.sqrt((y**2).mean(axis=(1, 2), keepdims=True))
        y *= .8 / np.abs(y).max()
        ramp = .5 - .5*np.cos(np.linspace(0, np.pi, 960))
        y[:, :len(ramp)] *= ramp[:, None]
        y[:, -len(ramp):] *= ramp[::-1, None]
        for x, label in zip(y, ("stock", "trial")):
            with wave.open(str(dest / f"{name}-{label}.wav"), "wb") as w:
                w.setparams((2, 2, 48000, 0, "NONE", ""))
                w.writeframes(np.rint(x * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    if sys.argv[1] == "score":
        results = {}
        for file in map(Path, sys.argv[2:]):
            results[str(file)] = score(file)
            print(file.stem, *results[str(file)].values(), flush=True)
        (OUT / "scores.json").write_text(json.dumps(results, indent=2))
    elif sys.argv[1] == "holdout":
        results = {}
        for rate in (48000, 44100):
            for file in sorted((OUT / str(rate)).glob("base-*.wav")):
                for label in ("base", "soft"):
                    path = file.with_name(file.name.replace("base-", label + "-"))
                    results[str(path)] = score(path, timing=False)
                    print(rate, path.stem, *results[str(path)].values())
        (OUT / "holdout.json").write_text(json.dumps(results, indent=2))
    elif sys.argv[1] == "pairs":
        pairs()
    elif sys.argv[1] in ("fit", "test"):
        render(sys.argv[3:], int(sys.argv[2]), sys.argv[1] == "test")
