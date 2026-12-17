# Build sound-exhaust.json (bike-local sound-sim inputs, recordings, exhaust options). Run: python3 -I _scripts/build_sound.py <bike-dir>
import json, os, sys
BIKE = sys.argv[1]
TODAY = '2026-12-17'
WM = "WM 8000 A7918 (https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html)"
def v(val, unit, src, verified=True, note=None, tag='oem-manual'):
    d = {"v": val, "unit": unit, "src": src, "tag": tag, "verified": verified}
    if note: d["note"] = note
    return d
bore, stroke = 98.0, 76.4
engine = {
 "cylinders": v(1, None, WM + " A.4"),
 "cycle": v("4-stroke", None, WM + " A.4"),
 "bore": v(bore, "mm", WM + " A.4 (pdf 14); OM p.8"),
 "stroke": v(stroke, "mm", WM + " A.4 (pdf 14); OM p.8"),
 "displacement": v(576.28, "cm3", WM + " A.4"),
 "compressionRatio": v(11.0, None, WM + " A.4; OM p.8"),
 "firing": v("single cylinder: one power stroke every 720 deg crank (even interval)", None, "derived from single-cylinder 4-stroke", tag='derived'),
 "crankLayout": v("single crankpin, built-up crank (flywheel halves), gear-driven single balancer shaft (contralbero)", None, WM + " F.22-F.25, G.38, H.33"),
 "conrodLength": v(None, "mm", "not published", verified=False, note="not in WM text or public sources"),
 "pistonPin": v(24, "mm", WM + " G.40 (small-end bush ID 24.000-24.021)"),
 "valvetrain": v("SOHC, chain driven, rocker arms with screw/locknut adjusters, 4 valves, 20 deg in / 20 deg ex to cylinder axis", None, WM + " A.4, D.5, G.22-G.26"),
 "valveClearanceCold": v({"in": 0.05, "ex": 0.05}, "mm", WM + " A.4"),
 "camLobeHeight": v({"in": 33.410, "ex": 33.198}, "mm", WM + " G.26", note="lobe height incl. base circle; lift not published"),
 "valveHeadDiameters": v(None, "mm", "not published", verified=False),
 "valveTiming": v(None, "deg", "not published (timing by marks only, WM H.27 figure)", verified=False),
 "idleRpm": v(1600, "rpm", WM + " D.8 (pdf 68)"),
 "redlineRpm": v(8250, "rpm", WM + " M.34 (pdf 395): MAX ENGINE r.p.m. warning light / LED tachometer full scale 'approx. 8250'", note="no published rev-limiter value; use as redline"),
 "runInLimitRpm": v(5500, "rpm", WM + " M.34"),
 "throttleBody": v(42, "mm", "2008 SM brochure EN + 2008 enduro brochure DE (TE 610 i.e.)", tag='oem-brochure'),
 "induction": v("Mikuni EFI, single injector, M.A.Q.S. (MAP+TPS+IAT, speed-density), closed-loop lambda; foam filter air box under seat -> rubber duct -> throttle body -> manifold", None, WM + " A.14, M.76; fiche intake/throttle-body; factory page"),
 "ignition": v("ECU digital inductive, NGK CPR8E", None, WM + " A.4"),
 "primaryRatio": v(2.343, None, WM + " A.7 (32/75)"),
 "gearRatios": v([2.615, 1.812, 1.350, 1.091, 0.916, 0.769], None, WM + " A.7; OM p.8"),
 "finalDrive": v("15/45 = 3.000 (fiche SM sprockets 43T/44T)", None, WM + " A.7; fiche rear-wheel ref 20"),
 "overallRatios": v([18.389, 12.744, 9.492, 7.670, 6.445, 5.409], None, WM + " A.7"),
 "power": v("39 kW full version; 22 kW restricted version (ECU variant)", None, WM + " a.1 (pdf 3); fiche ECU rows", note="no OEM power or torque curve published; secondary claims 36-44 kW / 50-53 Nm not verified"),
 "powerCurve": v(None, None, "not found", verified=False),
 "torqueCurve": v(None, None, "not found", verified=False),
 "derived": {"meanPistonSpeedAtRedline_mps": round(2 * stroke / 1000 * 8250 / 60, 2), "firingFreqIdle_Hz": round(1600 / 120, 2),
             "firingFreqRedline_Hz": round(8250 / 120, 2), "boreStrokeRatio": round(bore / stroke, 3), "tag": "derived"},
}
stock = {
 "layout": "two exhaust ports -> two front header pipes (LH 8000A5251, RH 8000A5252) joined by springs to a central Y pipe (8000A7907, O2 sensor 8000A6741 boss) -> single high silencer with catalyst, left side (side: medium confidence, see service-data note)",
 "silencerHomologated": "8000A7909 (Euro 3, catalyst in silencer, closed-loop lambda)",
 "silencerFullPower": "8000A8485 'FULL POWER' (off-road)",
 "geometry": {"header_od_mm": None, "header_len_mm": None, "canister_len_mm": 515, "canister_od_mm": 120, "outlet_mm": None,
              "geometry_notes": "canister length/height estimated from WM A.15 photo (estimated, ±25 mm); header sizes not published"},
 "airbox": "under-seat airbox, foam filter 800092948, snorkel behind right side panel area; volume not published",
 "sources": ["WM E.8 (pdf 103)", "fiche exhaust-system 2007/2009", "factory page 2008 ('closed loop lambda', 'catalyser ... Euro 3')"],
}
def opt(i, brand, model, typ, fits, status, urls, price=None, materials=None, notes=None, conf="medium"):
    return {"id": i, "brand": brand, "model": model, "type": typ, "fits": fits, "status": status,
            "geometry": {"header_od_mm": None, "header_len_mm": None, "canister_len_mm": None, "canister_od_mm": None, "outlet_mm": None, "core": None, "packing": None},
            "geometry_notes": notes, "materials": materials, "weightKg": None, "dB": None, "power": None, "sound": None,
            "urls": urls, "price": price, "photo": None, "sim": None, "confidence": conf}
options = [
 opt("gpr-furore-nero-slipon", "GPR", "Furore Nero slip-on (HU.20.FUNE)", "slip-on", "TE 610 E / SM 610 2007-2009", "current-listing",
     ["https://sixty61.com/products/husqvarna-te-610-e-sm-610-2007-2009-exhaust-gpr-slip-on-furore-nero", "https://gprexhaustsdirect.com/products/husqvarna-te610e-sm610-2007-2009-exhaust-gpr-furore-nero-slip-on-race"],
     price="USD 555 (listing)", materials="black-coated stainless canister, removable dB killer", notes="race (non-homologated) listing; dimensions not published"),
 opt("gpr-furore-poppy-slipon", "GPR", "Furore Poppy slip-on (HU.20.FUPO)", "slip-on", "TE 610 E / SM 610 2007-2009", "current-listing",
     ["https://gprexhaustsdirect.com/products/husqvarna-te610e-sm610-2007-2009-exhaust-gpr-furore-poppy-slip-on-race", "https://www.brixiamoto.com/en/gpr-motorcycle-exhaust-silencer-hu-20-fupo-1599586.html"],
     materials="satin stainless (poppy) canister, removable dB killer"),
 opt("gpr-furore-poppy-midfull", "GPR", "Furore Poppy mid-full system 2-into-1 (HU.21.FUPO)", "mid-pipe + silencer (replaces central Y pipe)", "TE 610 E / SM 610 2007-2009", "current-listing",
     ["https://gprexhaustsdirect.com/products/husqvarna-te610e-sm610-2007-2009-exhaust-gpr-furore-poppy-mid-full-system-race", "https://www.sixty61.com/products/husqvarna-te-610-e-sm-610-2007-2009-exhaust-gpr-mid-line-furore-poppy"],
     price="USD 682 (listing)", notes="deletes the OEM catalyst silencer and Y pipe (race)"),
 opt("gpr-gpe-ann-titanium", "GPR", "GPE Anniversary titanium (slip-on and mid-line)", "slip-on / mid-line", "TE 610 E / SM 610 2007-2009", "current-listing",
     ["https://sixty61.com/products/husqvarna-te-610-e-sm-610-2007-2009-exhaust-gpr-slip-on-gpe-ann-titanium", "https://sixty61.com/products/husqvarna-te-610-e-sm-610-2007-2009-exhaust-gpr-mid-line-gpe-ann-titanium"],
     materials="titanium canister"),
 opt("gpr-gpe-ann-poppy", "GPR", "GPE Anniversary poppy (slip-on and mid-line)", "slip-on / mid-line", "TE 610 E / SM 610 2007-2009", "current-listing",
     ["https://sixty61.com/products/husqvarna-te-610-e-sm-610-2007-2009-exhaust-gpr-slip-on-gpe-ann-poppy", "https://sixty61.com/products/husqvarna-te-610-e-sm-610-2007-2009-exhaust-gpr-mid-line-gpe-ann-poppy"],
     materials="satin stainless canister"),
 opt("virex-sport", "Virex", "sport exhaust", "slip-on", "Husqvarna SM 610 2005-on (shop listing)", "shop-listing",
     ["https://m4tuning.com/en/husqvarna-sm-610/62878-virex.html"], price="EUR 427 (listing)", conf="low", notes="fitment to i.e. model not confirmed"),
 opt("leovince-x3", "LeoVince", "X3 (as heard in owner videos)", "slip-on", "SM 610 i.e. (owner fitment)", "video-evidence-only", ["https://www.youtube.com/watch?v=VIkUJHIpQUM"], conf="low"),
 opt("akrapovic", "Akrapovic", "slip-on/full (owner videos)", "slip-on", "SM/TE 610 i.e. (owner fitment)", "video-evidence-only",
     ["https://www.youtube.com/watch?v=cb2zmG-KchA", "https://www.youtube.com/watch?v=mJH_QwrO6p0", "https://www.youtube.com/watch?v=NIwpxE6f7jY", "https://www.youtube.com/watch?v=PoGCG5KEokg"], conf="low"),
 opt("arrow", "Arrow", "full titanium (owner videos)", "full system", "SM 610 i.e. (owner fitment)", "video-evidence-only",
     ["https://www.youtube.com/watch?v=Gr_69H1h5sQ", "https://www.youtube.com/watch?v=O-Uw8Fm19Ok", "https://www.youtube.com/watch?v=dcewAX7bWWA", "https://www.youtube.com/watch?v=ielP300yVGA"], conf="low"),
 opt("quat-d", "Quat-D", "full system (owner videos)", "full system", "SM 610 i.e. (owner fitment)", "video-evidence-only",
     ["https://www.youtube.com/watch?v=1onErBYLlxU", "https://www.youtube.com/watch?v=46J4BOVTexI"], conf="low"),
 opt("xracing-ti", "unknown small maker ('xRacing')", "titanium silencer (owner video)", "slip-on", "SM 610 i.e.", "video-evidence-only", ["https://www.youtube.com/watch?v=f2MQnYZSwEA"], conf="low"),
]
def rec(i, what, notes=None):
    return {"url": f"https://www.youtube.com/watch?v={i}", "platform": "YouTube", "licence": "standard YouTube licence - link only, do not download", "content": what, "notes": notes}
recordings = {
 "freelyLicensed": [],
 "freelyLicensedSearch": "Freesound and Wikimedia Commons searched (queries: husqvarna 610, sm610, te610, husqvarna supermoto, husqvarna single); no SM/TE 610 recording found. Nearest hits were unrelated (Husqvarna 125 two-stroke 1991, lawn mower, Honda CB400, Yamaha YZ450F 7 s clip CC-BY).",
 "linksOnly": [
  rec("QGy9nUGBFwU", "stock bike raw sound, idle + revs"), rec("zw2U4k7vuGQ", "pure sound, revving"), rec("HR4f4h3Q1uc", "cold start-up"),
  rec("lmOe86DhWKg", "test drive / riding"), rec("jvXWJupcz_g", "2008 review (magazine-style)"), rec("ulwIkm_66ic", "2009 model clip"),
  rec("u-fuxHA2DPw", "exhaust sound"), rec("PbZ8JTR4q30", "Dynojet tuning on dyno"), rec("Pwvq5igtvao", "dyno run"),
  rec("8xNUvZoi1X8", "dyno, A2 (restricted) version"), rec("IyK-J13NWU4", "2008 engine disassembly (mechanical reference)"),
  rec("Gr_69H1h5sQ", "Arrow full titanium exhaust"), rec("O-Uw8Fm19Ok", "Arrow exhaust"), rec("dcewAX7bWWA", "Arrow exhaust"), rec("ielP300yVGA", "Arrow exhaust"),
  rec("1onErBYLlxU", "Quat-D full system"), rec("46J4BOVTexI", "QD exhaust"), rec("PoGCG5KEokg", "TE 610 with Akrapovic"),
  rec("cb2zmG-KchA", "SM 610 with Akrapovic"), rec("mJH_QwrO6p0", "SM 610 i.e. Akrapovic, flames on overrun"), rec("NIwpxE6f7jY", "Akrapovic sound check"),
  rec("VIkUJHIpQUM", "LeoVince X3"), rec("biZ5aVldNi4", "SM 610 i.e. owner clip"), rec("FOe475Pj_PI", "SM 610 i.e. owner clip"), rec("5i3GPmvWu9Y", "SM 610 i.e. owner clip"),
  rec("HOObwkpmgdc", "SM 610 i.e. owner clip"), rec("83ETnX4Ol9w", "SM 610 i.e. owner clip"), rec("E1bBFGY2Yjg", "SM 610 i.e. owner clip"),
  rec("f2MQnYZSwEA", "titanium aftermarket silencer")],
 "excluded": [{"url": "https://www.youtube.com/watch?v=uxfzAOUiW90", "reason": "SM 610 2005 carburettor model, not i.e."}],
 "note": "titles paraphrased; titles naming private persons omitted"}
out = {"bike": "Husqvarna SM 610 i.e. MY2007-2009", "generated_by": "_scripts/build_sound.py", "date": TODAY,
       "purpose": "bike-local inputs for the sound simulator (SYNTH-DESIGN section 11) and research/sounds EXHAUSTS schema; research/sounds files not edited",
       "engine": engine, "exhaust": {"stock": stock, "options": options, "intake": []}, "recordings": recordings,
       "totals": {"exhaustOptions": len(options), "recordingLinks": len(recordings['linksOnly']), "freelyLicensedRecordings": 0}}
json.dump(out, open(os.path.join(BIKE, 'sound-exhaust.json'), 'w'), indent=1, ensure_ascii=False)
print(out['totals'])
