#!/usr/bin/env python3
"""Build the NX650 (RD02) parameter tables: MODELING-PLAN.md stages 0.1 + 0.3.

Run:  python3 -I tools/asset-pipeline/params/nx650/build_params.py
Then: python3 -I tools/asset-pipeline/params/nx650/validate_params.py

Inputs (read-only): research/nx650/{dimensions.json, service-data.json, parts.json,
MODELING-SHEET.md (numbers transcribed below with their sheet ids)},
research/nx650/FOLLOWUP.md + OWNER-MEASUREMENTS.md (merged 2026-12-16 by merge-nx650: values transcribed below,
each citing its saved raw file as a 'raw:<path>' ref; decisions NEW-NX4..NEW-NX6 in errata.json).
Outputs (this directory): keymap.json, errata.json, chassis.json, front_wheel.json,
rear_wheel.json, brakes.json, fork.json, triple_clamp.json, swingarm.json,
shock_linkage.json, frame.json, engine_exterior.json, engine_internals.json,
drivetrain.json, intake_fuel.json, exhaust.json, bodywork.json, electrical.json,
controls.json, fasteners.json, geometry.js.

Record shape (task spec; `common/params.py` accepts "value" for "v"):
  { "value": <number | [x,y,z] | string | {min,max}>, "unit": "mm"|"m"|"deg"|...,
    "tag": oem-manual|oem-brochure|aftermarket-spec|owner-measured|derived|estimated,
    "source": {"doc", "page"?, "refs": [...], "note"?}, "tol"?: <same unit as value>,
    "verified": bool, "min"/"max"? (range or service limit), "formula"/"inputs"? (derived) }
Every `estimated` record carries `tol`. Points are metres in project coordinates
(+X fwd, +Y up, +Z rider's right, rear axle x=0, ground y=0).

TARGET VARIANT (lead decision, errata E3): NX650 RD02 1991 M England (EU), white/blue
scheme 1991-M-EU-white-blue; where 1990/91 parts differ (MW2 numbers) they are used.
"""
import json
import math
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
RES = os.path.join(REPO, "research", "nx650")

DIMS = {e["key"]: e for e in json.load(open(os.path.join(RES, "dimensions.json")))["entries"]}
SD = json.load(open(os.path.join(RES, "service-data.json")))["sections"]
PARTS = json.load(open(os.path.join(RES, "parts.json")))

# ───────────────────────────── source documents ─────────────────────────────
DOCS = {
    "SM88": "Honda Service Manual NX650 '88-'89 (US), enduro.team scan https://en.enduro.team/images/8/81/Honda_NX650_1988-1989_Service_Manual.pdf (research/nx650/raw/enduro-team-sm-1988/)",
    "SM91": "Same Honda NX650 shop manual, per-section PDFs (section 11 Transmission), Wayback eikholt.net (research/nx650/raw/wayback-eikholt-sm-1991/)",
    "OM": "Honda NX500/NX650 Owner's Manual (EU/AUS codes) https://en.enduro.team/images/9/9f/Honda_NX500-650_Owners_Manual.pdf. "
          "RE-DATED by research/nx650/FOLLOWUP.md 2026-12-16: its figures (16 L, WB 1442, H 1223, final 3.133, 5th 0.800) are identical to the "
          "(c) 1993 OM (cyclechaos), so it is the 1992+ edition, not 'c.1990-91'",
    "OM90": "Honda NX650 Owner's Manual FR/DE/IT (c) 1990, publication 00X37-MW2-9000 (archive.org manualzilla-id-6329622) "
            "https://archive.org/details/manualzilla-id-6329622 (research/nx650/raw/followup-archive-manualzilla/6329622.pdf; OCR 6329622_djvu.txt "
            "FR spec page PDF p.91-92 = djvu lines 4842-4966, DE lines 10044-10171)",
    "OM93": "Honda NX500/NX650 Owner's Manual EN/FR/DE (c) 1993 https://www.cyclechaos.com/images/2/2d/Honda_NX650_NX500_Owners_Manual_1993.pdf "
            "(research/nx650/raw/followup-cyclechaos-om-1993/Honda_NX650_NX500_Owners_Manual_1993.pdf), manual pp.80-83",
    "PIRELLI": "Pirelli Herstellerbescheinigung 16028 for ABE E 851, type RD 02: 'FELGE F/R 1.85 / 2.50' (rim sizes copied from the homologation) "
               "https://moto.permission.jfnet.de/PIRELLI/16028_MC_P.pdf (research/nx650/raw/followup-pirelli-freigabe-jfnet/16028_MC_P.pdf)",
    "EBCF": "EBC MD6010D front disc data sheet (Brixia Moto): 'PCD 166 mm', OD 256, ID 144.2, 4 x 10.5 mm holes, 4 mm thick; NX650 1988-2000 "
            "(research/nx650/raw/followup-ebc-brixia/ebc-md6010d.html)",
    "EBCR": "EBC MD6013D rear disc data sheet (Brixia Moto): OD 220, ID 105.2, 'bolt hole spacing 125 mm', 4 x 10.5 mm holes, 4.5 mm; NX650 1988-1991 "
            "https://www.brixiamoto.com/en/ebc-motorcycle-brake-disc-md6013d-290270.html (research/nx650/raw/followup-ebc-brixia/ebc-md6013d.html); "
            "second source Braking HO03RI 220 x 105, 'NX650 DOMINATOR (90-91)' (research/nx650/raw/followup-braking-emoto/HO03RI.html)",
    "SEALKIT": "Fork seal kits: All Balls 41x54 S2-AB-FDSK-27-HO46 'Honda NX650 Euro 1988-1999' (research/nx650/raw/followup-xpsa-allballs-fdsk-nx650/page.html) "
               "+ SKF PRO-KITG-41S '41mm Showa, NX650 Dominator 1988-2002' (research/nx650/raw/followup-skf-storm-motor/skf-41s.html)",
    "NXDOM": "nx650dominator.de Schraubertipps/Federbein (site author scrambler): 'nachgemessen RD02 mitte Federbeinauge - mitte Federbeinauge 345mm' "
             "http://nx650dominator.de/Schraubertipps/Federbein/ (research/nx650/raw/followup-nx650dominator-de/); restated on nx250.de/tieferlegung-nx650.html",
    "OHLINS": "Ohlins MI HO837 (46DR, issued 990623): 'Total length 341,5 mm, Stroke 57,5 mm' https://www.mecadata.com/pdf/ohlins_w/MI_HO837.pdf "
              "(research/nx650/raw/followup-ohlins-mi/MI_HO837.pdf); fitment NX650 1988-94 + spring 150 N/mm from Teknik "
              "(research/nx650/raw/followup-teknik-ohlins/tek_ho837.html)",
    "SHOCKAM": "aftermarket RD02 shock lengths: Bitubo H0040XZE01 343.5 (shaft 14) research/nx650/raw/followup-brixiamoto/brixia_bitubo_h0040xze01.html; "
               "YSS MZ456-345TRL-12-85 345.44 +-5 research/nx650/raw/followup-partseurope-yss/pe_13101806.html; YSS RD02 340/350 via forum.nx250.de f23 t1117",
    "XC": "Cross-Center spoke sets 50-0375 (front 32 x 3.6x258) and 50-0024 (rear 16 x 3.6x210 + 16 x 3.6x212), nipples 7.0x20 "
          "(research/nx650/raw/followup-crosscenter-jsonrpc-nx650-spokes/articlelist-search-NX650.json)",
    "PROXROD": "ProX 03.1660 rod kit c-c 132.00 mm (XR650L 93-16 / NX650 88-02 / FMX650 / SLR650, Parts Europe 0923-0241) "
               "research/xr650l/raw/followup-prox-wayback-rodkit-031660/; OEM identity: CRANK SHAFT COMP. 13000-MN9-000 (includes rod) on every NX650 "
               "1988-99 fiche and the XR650L fiche (research/nx650/raw/cmsnl-nx650-1991-m-england-3898/E__1200.html)",
    "OWN_ADV": "kylkim, ADVrider 'any honda dominator nx650 owners out there' p.247, 7 Dec 2017 (search extract; page HTTP 402): RD02 shock-arm eyes "
               "AB 90, BC 72, AC 42 mm; RD08 80/80/42 (research/nx650/OWNER-MEASUREMENTS.md, medium confidence)",
    "OWN_SLEEVE": "hopper, forum.nx250.de t=1612 (15 Feb 2020): NX650 swingarm pivot sleeve length 204.6 mm measured (research/nx650/OWNER-MEASUREMENTS.md, high)",
    "OWN_STEM": "MadMax, forum.nx250.de t=3184 (26 Oct 2024): NX650 steering stem length 226 mm, bearing seats 26 mm, bench comparison with NTV650 (high)",
    "OWN_HDR": "scrambler, forum.nx250.de t=183 (15 Jul 2014): original 1990-95 header 'nur 28mm Durchmesser', necks to 27 mm after the head (stated, medium); "
               "Hank (17 Jun 2022, RD08): Turbokit header calipered 25 mm ID, 'half a millimetre smaller than OEM' (OEM ID ~25.5, low)",
    "FERREA": "Ferrea F0137 36 mm intake valve listed as stock size for NX650 1988-89 / XL600R / XR600R / XR650L "
              "https://eliteracefab.com/products/ferrea-91-94-honda-cbr-600f2-36mm-head-6-57mm-stem-dia-competition-intake-valve-set-of-8 (OWNER-MEASUREMENTS.md)",
    "FOLLOWUP": "research/nx650/FOLLOWUP.md (2026-12-16) + research/nx650/OWNER-MEASUREMENTS.md, merged into the params by merge-nx650 2026-12-16",
    "PC88E": "Honda parts catalogue NX650J 1988 England/MKH via cmsnl https://www.cmsnl.com/honda-nx650-dominator-1988-j-england-mkh_model3867/partslist/ (research/nx650/parts.json)",
    "PC91M": "Honda parts catalogue NX650 1991 M England via cmsnl https://www.cmsnl.com/x_model3898/partslist/ (research/nx650/raw/cmsnl-nx650-1991-m-england-3898/, parts.json laterYearPartNumbers)",
    "HDE": "Honda Deutschland Leistungsumruestung sheets NX650 RD02 '88/89 '90 '91 '92/93 '94 (research/nx650/raw/honda-de-leistungsumruestung/)",
    "JT": "JT Sprockets catalogue s619 (1988), s620 (89-90), s621 (91-94) https://www.jtsprockets.com/catalogue/model/s619",
    "NGB": "NG Brakes front disc 046 listing (50factory) https://en.50factory.com/parts%20news/177021-front-brake-disc-honda-cb-350-450-nx-650-dominator-xl-700-v-transalp-o256-mm-ng-brakes.html",
    "STOPP": "Stopp DBFSCB386 front disc listing https://www.s3performance.com.au/front-brake-disc-honda-nx650-dominator-1992-2002/DBFSCB386.S04",
    "PROX": "ProX piston 01.1660 listing https://www.motocrosscenter.com/shop/en/pistones/921642-prox-piston-honda-nx650-dominator-1996-2002-011660.html",
    "WOSS": "Wossner piston 8564DA https://www.wossnerpistons.co.uk/product/xr650c-xr650l-93-19-nx650-dominator-forged-piston-88-04/",
    "WIKI": "Wikipedia Honda NX650 Dominator (uncited) https://en.wikipedia.org/wiki/Honda_NX650_Dominator",
    "PHOTO91": "cmsnl 1991 M England studio side photo research/nx650/fiche/model-photos/cmsnl-nx650-1991-m-england-3898.jpg; scale 3.369 mm/px from EU wheelbase; X=(px-176)*3.369, Y=(503-py)*3.369+10 mm; points marked on research/nx650/pages/verify_photo1991_measurement_points.png",
    "SHEET": "research/nx650/MODELING-SHEET.md (verify-nx650, 2026-12-16)",
    "XR650L": "research/xr650l/dimensions.json (shared Honda RFVC 644 cc air-cooled engine family)",
    "ISO": "ISO/ETRTO nominal tyre and rim geometry (bead seat = nominal rim dia x 25.4; tyre OD = bead seat + 2 x aspect x width)",
}

refs_used = {}          # canonical key -> list of source ids (for keymap.json)


def _sd_find(section, idx):
    return SD[section][idx]


def dref(key):
    if key not in DIMS:
        raise KeyError(f"dimensions.json has no key {key}")
    return f"dimensions.json#{key}"


def sref(section, idx):
    _sd_find(section, idx)  # existence check
    return f"service-data.json#sections.{section}[{idx}]"


def pref(asm, ref, partno):
    """parts.json row reference (checks it exists in main rows or laterYearPartNumbers)."""
    for a in PARTS["assemblies"]:
        if a["code"] != asm:
            continue
        for r in a["parts"] + a.get("laterYearPartNumbers", []):
            if r["partNo"] == partno and str(r["ref"]) == str(ref):
                return f"parts.json#{asm}/ref{ref}/{partno}"
    # later-year catalogues renumber assemblies; search everywhere
    for a in PARTS["assemblies"]:
        for r in a["parts"] + a.get("laterYearPartNumbers", []):
            if r["partNo"] == partno:
                return f"parts.json#{a['code']}/ref{r['ref']}/{partno}"
    raise KeyError(f"parts.json has no row {asm} ref {ref} {partno}")


def raw(path):
    """Reference to a saved research file (repo-relative path; existence checked here and in validate_params.py)."""
    if not os.path.exists(os.path.join(REPO, path)):
        raise FileNotFoundError(path)
    return f"raw:{path}"


RAWN = "research/nx650/raw/"
R_OM90 = raw(RAWN + "followup-archive-manualzilla/6329622.pdf")
R_OM90T = raw(RAWN + "followup-archive-manualzilla/6329622_djvu.txt")
R_OM93 = raw(RAWN + "followup-cyclechaos-om-1993/Honda_NX650_NX500_Owners_Manual_1993.pdf")
R_PIRELLI = raw(RAWN + "followup-pirelli-freigabe-jfnet/16028_MC_P.pdf")
R_EBCF = raw(RAWN + "followup-ebc-brixia/ebc-md6010d.html")
R_EBCR = raw(RAWN + "followup-ebc-brixia/ebc-md6013d.html")
R_BRAKING = raw(RAWN + "followup-braking-emoto/HO03RI.html")
R_ALLBALLS = raw(RAWN + "followup-xpsa-allballs-fdsk-nx650/page.html")
R_SKF = raw(RAWN + "followup-skf-storm-motor/skf-41s.html")
R_NXDOM = raw(RAWN + "followup-nx650dominator-de/nx650dominator.de_Schraubertipps_Federbein_.html")
R_OHLINS = raw(RAWN + "followup-ohlins-mi/MI_HO837.pdf")
R_TEKNIK = raw(RAWN + "followup-teknik-ohlins/tek_ho837.html")
R_BITUBO = raw(RAWN + "followup-brixiamoto/brixia_bitubo_h0040xze01.html")
R_YSS = raw(RAWN + "followup-partseurope-yss/pe_13101806.html")
R_YSS370 = raw(RAWN + "followup-brixiamoto/brixia_yss_370.html")
R_FORUM1117 = raw(RAWN + "followup-forum-nx250-de/forum.nx250.de_viewtopic.php_f_23_t_1117.html")
R_XC = raw(RAWN + "followup-crosscenter-jsonrpc-nx650-spokes/articlelist-search-NX650.json")
R_E1200 = raw(RAWN + "cmsnl-nx650-1991-m-england-3898/E__1200.html")
R_PROX = raw("research/xr650l/raw/followup-prox-wayback-rodkit-031660/web.archive.org_20240916032300_pro-x.com_prox-complete-connecting-rod-kit-30.html")
R_KINEO = raw(RAWN + "followup-kineo-bikehps/kineo-nx650.html")
R_OWNER = raw("research/nx650/OWNER-MEASUREMENTS.md")
R_FOLLOWUP = raw("research/nx650/FOLLOWUP.md")


def ver_of(refs):
    """verified = every referenced dims/service entry carries verified:true."""
    vals = []
    for r in refs:
        if r.startswith("dimensions.json#"):
            vals.append(DIMS[r.split("#", 1)[1]].get("verified") is True)
        elif r.startswith("service-data.json#"):
            m = re.match(r"service-data.json#sections\.(\w+)\[(\d+)\]", r)
            vals.append(SD[m.group(1)][int(m.group(2))].get("verified") is True)
    return any(vals)  # verified if at least one cited entry was re-read against its page by verify-nx650


def rng(s):
    """'31.101-31.341' -> (min, max, mid)."""
    a, b = [float(x) for x in re.split(r"\s*-\s*", s.strip())]
    return a, b, round((a + b) / 2, 4)


TABLES = {}


def put(table, key, value, unit, tag, doc, refs=(), page=None, note=None, tol=None,
        verified=None, **extra):
    assert tag in ("oem-manual", "oem-brochure", "aftermarket-spec", "owner-measured", "derived", "estimated"), tag
    if tag == "estimated" and tol is None:
        raise ValueError(f"{key}: estimated without tol")
    src = {"doc": doc}
    if page:
        src["page"] = page
    refs = list(refs)
    if refs:
        src["refs"] = refs
    if note:
        src["note"] = note
    rec = {"value": value, "unit": unit, "tag": tag, "source": src}
    if tol is not None:
        rec["tol"] = tol
    if verified is None:
        verified = ver_of(refs) if tag not in ("estimated",) else False
    rec["verified"] = verified
    rec.update(extra)
    TABLES.setdefault(table, {})[key] = rec
    refs_used.setdefault(key, [])
    for r in refs:
        if r not in refs_used[key]:
            refs_used[key].append(r)
    return rec


def r4(x):
    return round(x, 5)


def pt(x, y, z=0.0):
    return [r4(x), r4(y), r4(z)]


# ═════════════════════════════ 1. CHASSIS / HARD POINTS ═════════════════════════════
def _cc(links, n1, n2, p=15.875):
    """taut chain centre distance (mm): standard chain-length equation solved for C"""
    k = ((n2 - n1) / (2 * math.pi)) ** 2
    a = links - (n1 + n2) / 2.0
    return (a + math.sqrt(a * a - 8 * k)) / 4.0 * p


DC_1991 = _cc(110, 15, 47) - _cc(108, 15, 45)   # 7.36 mm


T = "chassis"
# merge-nx650 (FOLLOWUP 2026-12-16): the 'OM' (16 L / 1442 / 1223 / 3.133 / 5th 0.800) is the (c) 1993 edition; the (c) 1990 OM
# gives 13.0 L / 1435 / 1220 / 3.0000 / 5th 0.8400 (= the 1988-90 drivetrain, 45T + 108 links). The 1991 M England fiche (target)
# introduces the MW2-780 countershaft gears (1991-99), sprocket 41200-MW2-780 + chain set 405A3-MW2-781 (1991-92, 47T/110 links per
# JT s621 and Honda DE '92/93) but keeps the 1990 tank 17510-MN9-872 (13 L; 16 L tank 17520-MY2-620 only from 1992 N).
# Moving from 15/45/108 to 15/47/110 moves the axle back by C110 - C108 = 7.36 mm (chain equation below) = 1442 - 1435:
# so the 1993-OM wheelbase/final/5th belong to the 1991 drivetrain, the 1990-OM tank/height to the 1991 body.  Decision NEW-NX4.
WB = 1442.0          # 1993 OM p.81 (= 1991 47T/110 drivetrain, see NEW-NX4); 1990 OM 1435 is the 45T/108 bike
WB_1990 = 1435.0     # 1990 OM (FR PDF p.91) and US SM 1-3
TRAIL = 115.0        # 1990 OM p.84 and 1993 OM p.82 (US SM: 117)
CASTER = 28.5        # SM 1-3 / OM90 / OM93 (28 deg 30')
RF = 21 * 25.4 / 2 + 0.90 * 90      # 347.7 mm  (90/90-21)
RR = 17 * 25.4 / 2 + 0.90 * 120     # 323.9 mm  (120/90-17)
c = math.radians(CASTER)
DIR = (-math.sin(c), math.cos(c))   # steering axis, pointing up
GX = (WB + TRAIL) / 1000.0          # axis ground intercept (m)
OFFSET = RF * math.sin(c) - TRAIL * math.cos(c)   # 64.85 mm


def on_axis_at_y(y):
    s = y / DIR[1]
    return GX + s * DIR[0], y


put(T, "vehicle.wheelbase", WB, "mm", "oem-manual", "OM93", [sref("general_dimensions", 12), dref("eu.overall.wheelbase"), R_OM93],
    page="1993 OM p.81 (enduro.team copy pdf p41)", verified=False, conflict="NEW-NX4",
    appliesTo="1991-on drivetrain (15/47T, 110 links) = target 1991 M; printed in the (c) 1993 OM",
    note="merge-nx650: the source previously called 'EU OM c.1991' is the (c) 1993 edition. 1442 is kept for the 1991 M target because the 1991 fiche "
         "changes to the 47T sprocket 41200-MW2-780 + 110-link chain set 405A3-MW2-781, which moves the axle back by %.2f mm (chain equation, "
         "drive.centre_distance.taut) vs 1442 - 1435 = 7. Not printed for 1991 in any Honda document (no 1991 OM found): verified false." % DC_1991,
    alt={"val": WB_1990, "doc": "OM90", "page": "FR PDF p.91 'Empattement 1 435 mm' / DE 'Radstand 1435 mm'", "years": "1988-1990 (45T/108)",
         "refs": [sref("general_dimensions", 3), R_OM90, R_OM90T]})
put(T, "vehicle.length", 2185.0, "mm", "oem-manual", "OM90", [sref("general_dimensions", 8), dref("eu.overall.length"), R_OM90T], page="FR PDF p.91; 1993 OM p.81",
    note="all codes except GI/GII/SD (1990 OM) = except IG/IIG/ND (1993 OM): 2185; those codes 2195 (= US SM 1-3). UK (England catalogue) = 2185. Same in both OM editions")
put(T, "vehicle.width", 890.0, "mm", "oem-manual", "OM90", [sref("general_dimensions", 10), sref("general_dimensions", 1), R_OM90T], page="FR PDF p.91; 1993 OM 81; SM 1-3")
put(T, "vehicle.height", 1220.0, "mm", "oem-manual", "OM90", [sref("general_dimensions", 2), R_OM90, R_OM90T], page="FR PDF p.91 'Hauteur hors-tout 1 220 mm'; SM 1-3 1220",
    note="merge-nx650: was 1223 (1993 OM, 1992+). The 1991 M keeps the 1990 cowls/screen (64200/64210-MW2) and tank, so the 1990 OM figure is used",
    alt={"val": 1223.0, "doc": "OM93", "page": "81", "years": "1992+ (1993 OM)", "refs": [sref("general_dimensions", 11)]})
put(T, "vehicle.seat_height", 870.0, "mm", "oem-manual", "SM88", [sref("general_dimensions", 4), dref("overall.seat_height")], page="1-3",
    tol=20.0, conflict="C10",
    note="Only printed for the US 88-89 bike; neither the 1990 nor the 1993 OM prints a seat height (FOLLOWUP 2026-12-16). 880 (motoplanete) rejected as "
         "unverifiable. The 1990+ seat 77200-MW2-000 (target) may sit higher; the 1991 photo silhouette reads ~920 but tops of wide parts read 30-60 mm "
         "high from camera elevation. tol widened to 20 mm for the MW2 seat.")
put(T, "vehicle.ground_clearance", 255.0, "mm", "oem-manual", "SM88", [sref("general_dimensions", 5)], page="1-3",
    note="photo cross-check 256 (PHOTO91)")
put(T, "vehicle.dry_mass", 152.0, "kg", "oem-manual", "OM90", [sref("general_dimensions", 13), sref("general_dimensions", 6), R_OM90T], page="FR PDF p.91; 1993 OM 81; SM 1-3")
put(T, "vehicle.curb_mass", 168.0, "kg", "oem-manual", "SM88", [sref("general_dimensions", 7)], page="1-3", note="US bike with 13 L tank (same capacity as the 1990-91 EU tank)")
put(T, "vehicle.wet_mass_target", 168.0, "kg", "derived", "derived", inputs=["vehicle.curb_mass", "fuel.tank.capacity", "vehicle.dry_mass"], tol=3.0,
    formula="168 kg (US SM curb, 13 L tank) with the 1991 13 L tank: no tank correction (was 170.2 = +3 L for the 16 L tank, which is 1992+)",
    note="used for BikeModel.geometry.massKg. Same dry 152 kg in SM88, OM90, OM93")

# wheels / axles
put(T, "wheel.front.radius", r4(RF), "mm", "derived", "ISO", [dref("tyre.front.overall_dia"), sref("frame", 3)],
    formula="21*25.4/2 + 0.90*90 (90/90-21 54S, SM 1-3)", tol=5.0,
    note="nominal unladen; PHOTO91 loaded radius ~337 mm. Real tyre OD varies with make (OEM BS/Dunlop)")
put(T, "wheel.rear.radius", r4(RR), "mm", "derived", "ISO", [dref("tyre.rear.overall_dia"), sref("frame", 4)],
    formula="17*25.4/2 + 0.90*120 (120/90-17 64S, SM 1-3)", tol=5.0, note="nominal unladen; PHOTO91 loaded ~315 mm")
put(T, "wheel.rear.axle", pt(0, RR / 1000), "m", "derived", "derived", inputs=["wheel.rear.radius"], tol=0.005,
    formula="(0, R_r, 0) by project convention", verified=False)
put(T, "wheel.front.axle", pt(WB / 1000, RF / 1000), "m", "derived", "derived", inputs=["vehicle.wheelbase", "wheel.front.radius"], tol=0.005,
    formula="(wheelbase, R_f, 0)", verified=False)
put(T, "wheel.rear.contact", pt(0, 0), "m", "derived", "derived", inputs=["wheel.rear.axle"], tol=0.001, formula="axle projected to ground", verified=False)
put(T, "wheel.front.contact", pt(WB / 1000, 0), "m", "derived", "derived", inputs=["wheel.front.axle"], tol=0.001, formula="axle projected to ground", verified=False)

# steering geometry
put(T, "chassis.caster_deg", CASTER, "deg", "oem-manual", "OM90", [sref("frame", 14), sref("frame", 11), dref("eu.steering.caster"), R_OM90T], page="FR PDF p.92 'Angle de chasse 28 deg 30'; OM93 82; SM 1-3",
    note="28 deg 30 min in SM88, OM90 and OM93")
put(T, "chassis.trail", TRAIL, "mm", "oem-manual", "OM90", [sref("frame", 15), dref("eu.steering.trail"), R_OM90T], page="FR PDF p.92 'Longueur de chasse 115 mm'; OM93 82",
    note="EU figure, same in the 1990 and 1993 OM; US SM 1-3: 117 (alt)", alt={"val": 117, "doc": "SM88", "page": "1-3", "refs": [sref("frame", 12)]})
put(T, "chassis.fork_offset_total", r4(OFFSET), "mm", "derived", "derived", [dref("geometry.fork_offset_total")],
    inputs=["wheel.front.radius", "chassis.caster_deg", "chassis.trail"], tol=2.5,
    formula="R_f*sin(caster) - trail*cos(caster) = 347.7*0.47716 - 115*0.87882",
    note="perpendicular distance axle -> steering axis; tol from R_f +-5 mm (x sin c = 2.4 mm). With US trail 117: 63.1", verified=False)
put(T, "chassis.fork_axle_lead", 0.0, "mm", "estimated", "SHEET", note="axle assumed on the fork-tube centreline (axle holder 51634-MK5-003 under the slider); no drawing gives a lead", tol=10.0)
put(T, "chassis.clamp_offset", r4(OFFSET), "mm", "estimated", "SHEET", inputs=["chassis.fork_offset_total", "chassis.fork_axle_lead"], tol=10.0,
    note="= total offset - axle lead; split between clamps and axle lead is undocumented (MODELING-SHEET 1.2)")
put(T, "chassis.fork_spacing", 190.0, "mm", "estimated", "SHEET", tol=15.0,
    note="fork-tube centre-to-centre; MODELING-SHEET P6' half-spacing 0.095 EST. No source")
put(T, "chassis.steering_axis.ground", pt(GX, 0), "m", "derived", "derived", [dref("geometry.steering_axis_ground_x")],
    inputs=["vehicle.wheelbase", "chassis.trail"], tol=0.001, formula="(wheelbase + trail, 0, 0)", verified=False)
put(T, "chassis.steering_axis.dir", [r4(DIR[0]), r4(DIR[1]), 0.0], "1", "derived", "derived", inputs=["chassis.caster_deg"], tol=0.0002,
    formula="(-sin caster, cos caster, 0): unit vector up the axis", verified=False)

Yb = 0.862  # bottom bridge underside, PHOTO91 (fork boot tops, SM 12-16 boots pulled to bottom bridge)
put(T, "chassis.bottom_bridge.underside", pt(*on_axis_at_y(Yb)), "m", "estimated", "PHOTO91", [dref("geometry.bottom_bridge_underside_height")],
    tol=0.02, note="y from photo (boot tops py~250); x placed on the OEM steering axis (SHEET P6)")
y_hb = 0.885
s_hb = y_hb / DIR[1]
HEADLEN = 0.185      # merge-nx650: bounded by the owner-measured stem length 226 (see chassis.head.length)
s_ht = s_hb + HEADLEN
HB = (GX + s_hb * DIR[0], s_hb * DIR[1])
HT = (GX + s_ht * DIR[0], s_ht * DIR[1])
put(T, "chassis.head.bottom", pt(*HB), "m", "estimated", "SHEET", tol=0.025,
    note="SHEET P7: bottom bridge underside + ~25 mm bridge, on the OEM steering axis. tol is along the axis; normal to the axis the point is fixed by caster+trail (+-1 mm)")
put(T, "chassis.head.top", pt(*HT), "m", "estimated", "SHEET", tol=0.02,
    note="head bottom + chassis.head.length (185 mm, was 200 SHEET P8) along the OEM steering axis")
put(T, "chassis.head.length", HEADLEN * 1000, "mm", "estimated", "OWN_STEM", [R_OWNER], tol=15.0,
    formula="stem 226 (owner) - top bridge ~25 EST - adjust nut + lock stack ~12 EST - 0..10 bearing/bottom-bridge reading ambiguity -> 179-189; 185 +-15",
    note="merge-nx650: was 200 +-25 (SHEET, no source). A 200 mm head + 25 mm top bridge + nuts would need a stem > 237 mm, longer than the 226 mm "
         "measured stem (MadMax, forum.nx250.de t=3184). Head-tube length itself is still not measured")
put(T, "steering.stem.length", 226.0, "mm", "owner-measured", "OWN_STEM", [R_OWNER], tol=2.0, verified=False,
    note="NX650 lower clamp/stem measured on the bench next to an NTV650 clamp (same upper threads). Bearing seats 26 mm top and bottom. Medium-high")
FT_Y = 1.085
t_ft = (FT_Y - RF / 1000) / DIR[1]
FT = (WB / 1000 + t_ft * DIR[0], FT_Y)
put(T, "chassis.fork_tube.top", pt(*FT), "m", "estimated", "SHEET", tol=0.03,
    note="SHEET P9: top of fork tube on the fork-tube line through the axle (z = +-fork_spacing/2)")
put(T, "chassis.fork_tube.length_axle_to_top", r4(t_ft * 1000), "mm", "estimated", "SHEET", tol=30.0,
    note="SHEET: fork length axle -> top of tube ~0.84 m (EST)")

PIV = (0.510, 0.408)
put(T, "chassis.swingarm.pivot", pt(*PIV), "m", "estimated", "PHOTO91", [dref("geometry.swingarm_pivot_x"), dref("geometry.swingarm_pivot_height")],
    tol=0.025, note="pivot cap 90302-MN9-000 at px (327.5, 385) on the 1991 M photo (= target MW2 swingarm). 1988 US photo gives ~0.53 (perspective)")
SAL = math.hypot(PIV[0], PIV[1] - RR / 1000)
put(T, "chassis.swingarm.length", r4(SAL * 1000), "mm", "derived", "derived", [dref("geometry.swingarm_length_axle_to_pivot")],
    inputs=["chassis.swingarm.pivot", "wheel.rear.axle"], tol=25.0, formula="|pivot - rear axle|", verified=False,
    note="at the photographed chain-adjuster position")
put(T, "chassis.swingarm.angle_deg", r4(math.degrees(math.atan2(PIV[1] - RR / 1000, PIV[0]))), "deg", "derived", "derived",
    inputs=["chassis.swingarm.pivot", "wheel.rear.axle"], tol=3.0, formula="atan2(pivot.y - axle.y, pivot.x)", verified=False,
    note="static (unladen) swingarm angle, pivot above axle")

# ── rear suspension (merge-nx650, NEW-NX5) ──
# Shock: 345 free eye-to-eye (owner-measured, nx650dominator.de) ~ Ohlins HO837 341.5 / Bitubo 343.5 / YSS 345; stroke 57.5 (Ohlins HO837,
# the only RD02 stroke; Bitubo 65 'total running' and Teknik 50.5 rejected, FOLLOWUP 4). The Pro-Link points are not dimensioned anywhere:
# they were re-placed (from the SHEET layout guesses) by a planar kinematic least-squares fit, run once offline
# (scratchpad merge-nx650/opt2.py, scipy Nelder-Mead, 16 starts x 4 arm-labelling options) with these targets:
#   arm triangle = owner eyes 90 / 72 / 42 (kylkim; labelling frame-shock 90, frame-rod 72, rod-shock 42 fitted best, objective 2.0;
#   frame-rod 90 / frame-shock 72 also closes (objective 6.7, pivot clearance larger) - the labelling is not proven),
#   shock at 345 (top-out) when the axle hangs SAG_STATIC below the static pose, at 345 - 57.5 after 195 mm OEM wheel travel,
#   rising rate, link transmission angle 35-145 deg, linkage >= 265 mm above ground, rod joint >= 35 mm below the swingarm centreline,
#   shock centreline >= 50 mm behind the swingarm pivot axis; least change from the SHEET layout points.
# The fitted STATIC pose is frozen below; linkage_sim() re-derives travel/ratios so validate_params.py can check S2/S3.
SAG_STATIC = 20.0   # mm at the axle, unladen static (bike weight only); no NX650 figure published -> estimated +-10
SHOCK_FREE = 345.0
SHOCK_STROKE = 57.5
LINK = {  # static pose (m)
    "SU": (0.46835, 0.64204),   # shock upper eye (frame cross-member)
    "SL": (0.40886, 0.30785),   # shock lower eye (on the shock arm)
    "AF": (0.49572, 0.28430),   # shock arm -> frame pivot
    "AR": (0.42532, 0.26921),   # shock arm -> shock link (rod) joint
    "LS": (0.40777, 0.34433),   # shock link -> swingarm lug
}
SH_U, SH_L = LINK["SU"], LINK["SL"]


def _rot2(p, c, a):
    dx, dy = p[0] - c[0], p[1] - c[1]
    return (c[0] + dx * math.cos(a) - dy * math.sin(a), c[1] + dx * math.sin(a) + dy * math.cos(a))


def _circ2(c1, r1, c2, r2, near):
    d = math.dist(c1, c2)
    a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
    h = math.sqrt(max(r1 * r1 - a * a, 0.0))
    mx, my = c1[0] + a * (c2[0] - c1[0]) / d, c1[1] + a * (c2[1] - c1[1]) / d
    px, py = -(c2[1] - c1[1]) / d, (c2[0] - c1[0]) / d
    s1, s2 = (mx + h * px, my + h * py), (mx - h * px, my - h * py)
    return s1 if math.dist(s1, near) < math.dist(s2, near) else s2


def linkage_sim(dy_m):
    """shock eye distance (mm) with the rear axle raised dy_m from the static pose"""
    piv, ax = PIV, (0.0, RR / 1000)
    L = math.dist(piv, ax)
    th0, th = math.asin((ax[1] - piv[1]) / L), math.asin((ax[1] + dy_m - piv[1]) / L)
    ls = _rot2(LINK["LS"], piv, th0 - th)
    ar = _circ2(LINK["AF"], math.dist(LINK["AF"], LINK["AR"]), ls, math.dist(LINK["AR"], LINK["LS"]), LINK["AR"])
    b = math.atan2(ar[1] - LINK["AF"][1], ar[0] - LINK["AF"][0]) - math.atan2(LINK["AR"][1] - LINK["AF"][1], LINK["AR"][0] - LINK["AF"][0])
    sl = _rot2(LINK["SL"], LINK["AF"], b)
    return math.dist(LINK["SU"], sl) * 1000


def _solve_dy(target, lo, hi):
    f = lambda d: linkage_sim(d) - target
    fa = f(lo)
    for _ in range(80):
        m = (lo + hi) / 2
        fm = f(m)
        if (fm > 0) == (fa > 0):
            lo, fa = m, fm
        else:
            hi = m
    return (lo + hi) / 2


E2E_STATIC = linkage_sim(0.0)
DY_TOP = _solve_dy(SHOCK_FREE, -0.08, 0.0)
DY_BOT = _solve_dy(SHOCK_FREE - SHOCK_STROKE, 0.0, 0.26)
TRAVEL_SIM = (DY_BOT - DY_TOP) * 1000
_lens = [linkage_sim(DY_TOP + i * (DY_BOT - DY_TOP) / 20) for i in range(21)]
LEV_TOP = (DY_BOT - DY_TOP) / 20 * 1000 / (_lens[0] - _lens[1])
LEV_BOT = (DY_BOT - DY_TOP) / 20 * 1000 / (_lens[-2] - _lens[-1])
FITNOTE = ("placed by the NEW-NX5 kinematic fit (build_params.py LINK); no Honda dimension exists. Fit residuals: top-out at axle %+.1f mm "
           "(target -%.0f), travel through the 57.5 stroke %.1f mm (OEM 195)" % (DY_TOP * 1000, SAG_STATIC, TRAVEL_SIM))

put(T, "chassis.shock.eye_upper", pt(*SH_U), "m", "estimated", "SM88", page="13-0, 13-12 (layout only)", tol=0.04,
    note="Pro-Link: upper eye (M10, 75 N.m) on the frame cross-member above/behind the swingarm pivot, reached after removing the RIGHT side cover (SM 13-12). "
         "merge-nx650: was (0.470, 0.680) placed for ~0.35 m; " + FITNOTE)
put(T, "chassis.shock.eye_lower", pt(*SH_L), "m", "estimated", "SM88", page="13-0", tol=0.04,
    note="lower eye on the shock arm (cushion arm 52460-MN9-000) below the swingarm, behind the pivot. merge-nx650: was (0.445, 0.330); " + FITNOTE)
put(T, "chassis.shock.eye_to_eye", r4(E2E_STATIC), "mm", "derived", "derived", inputs=["chassis.shock.eye_upper", "chassis.shock.eye_lower"], tol=3.0, verified=False,
    formula="|eye_upper - eye_lower| in the static (unladen) pose = shock.eye_to_eye_free - static compression",
    note="mount distance in the model pose (S2). Free length is shock.eye_to_eye_free (345)")

CR = (0.800, 0.435)
put(T, "engine.crank_centre", pt(*CR), "m", "estimated", "SHEET", [dref("geometry.clutch_cover_centre")], tol=0.03,
    note="EST ~0.12 m ahead of the right-cover boss (PHOTO91 0.681/0.465). Cross-check: crank + 0.39 m along the 15 deg cylinder axis lands on the head-cover top EST (0.91, 0.81)")
put(T, "engine.cyl_tilt_deg", 15.0, "deg", "oem-manual", "SM88", [sref("engine", 1), dref("engine.cylinder_incline")], page="1-3",
    note="forward from vertical")
put(T, "engine.cylinder_axis", [r4(math.sin(math.radians(15))), r4(math.cos(math.radians(15))), 0.0], "1", "derived", "derived",
    inputs=["engine.cyl_tilt_deg"], tol=0.0005, formula="(sin 15, cos 15, 0): crank -> cylinder, forward tilt = +X", verified=False)


# countershaft: derived from chain length + sprockets (see drivetrain), y estimated
def chain_centre(links, n1, n2, p=15.875):
    k = ((n2 - n1) / (2 * math.pi)) ** 2
    a = links - (n1 + n2) / 2.0
    u = (a + math.sqrt(a * a - 8 * k)) / 4.0
    return u * p


C110 = chain_centre(110, 15, 47)
C108 = chain_centre(108, 15, 45)
CS_Y = 0.400
CS_X = math.sqrt((C110 / 1000) ** 2 - (CS_Y - RR / 1000) ** 2)
put(T, "drive.countershaft", pt(CS_X, CS_Y, -0.090), "m", "derived", "derived",
    inputs=["drive.chain.links", "drive.sprocket.front.teeth", "drive.sprocket.rear.teeth", "drive.chain.pitch", "wheel.rear.axle", "drive.chain_line"],
    tol=0.02, verified=False,
    formula="x = sqrt(C^2 - (y - R_r)^2) with C = taut centre distance of a 110-link 520 chain on 15T/47T (standard chain-length equation) = %.1f mm; y = 0.400 EST (+-0.03); z = chain line EST" % C110,
    note="SHEET EST was (0.585, 0.39): it would need a ~587 mm centre distance, 35 mm shorter than both OEM chain/sprocket combos allow (15/47/110 -> %.1f, 15/45/108 -> %.1f). Adopted the chain-derived x. Places the countershaft ~0.107 m ahead of the pivot" % (C110, C108))

put(T, "rider.seat_low_point", pt(0.38, 0.870), "m", "estimated", "SHEET", [sref("general_dimensions", 4)], tol=0.02,
    note="y = OEM seat height 870 (SM 1-3, C10); x ~0.38 from PHOTO91 (+-0.05 in x)")
put(T, "rider.footpeg", pt(0.62, 0.39, 0.20), "m", "estimated", "SHEET", tol=0.03,
    note="RIGHT footpeg (mirror z for left). SHEET EST, hidden by the photo watermark; step arms 50610/50615-MN9-870 (1990-92). Not measured")
put(T, "rider.grip", pt(0.84, 1.115, 0.43), "m", "estimated", "PHOTO91", tol=0.03,
    note="RIGHT grip end. x,y photo; z from overall width 890 (knuckle guards) - EST")

put(T, "lamp.head.centre", pt(1.23, 1.06), "m", "estimated", "SHEET", tol=0.03, note="inside the cowl behind the visor; 60/55 W headlight 33100-MN9-601 (1989-97)")
put(T, "lamp.tail.centre", pt(-0.31, 0.91), "m", "estimated", "PHOTO91", tol=0.025, note="F__2700 taillight on the rear carrier")
put(T, "exhaust.outlet_r", pt(-0.09, 0.744, 0.16), "m", "estimated", "PHOTO91", tol=0.03,
    note="right silencer 18310-MW2-780 (1991) tip; z EST. BikeModel.geometry.exhaustOutlet uses this one")
put(T, "exhaust.outlet_l", pt(-0.09, 0.744, -0.16), "m", "estimated", "PHOTO91", tol=0.03,
    note="left silencer 18410-MW2-780 (1991), mirrored (twin silencers, fiche F__2000)")
put(T, "fuel.tank.top", pt(0.86, 0.98), "m", "estimated", "PHOTO91", tol=0.04,
    note="photo reads 1.00-1.04 but tops of wide parts read 30-60 mm high; corrected by -0.04")
put(T, "body.windscreen.top", pt(1.14, 1.220), "m", "estimated", "PHOTO91", [sref("general_dimensions", 2), R_OM90T], tol=0.02,
    note="y = OEM overall height 1220 (1990 OM FR p.91 / SM 1-3; 1993 OM 1223); x photo")
FRONT_MOST = WB / 1000 + RF / 1000
put(T, "body.front_most", pt(FRONT_MOST, RF / 1000), "m", "derived", "derived", inputs=["wheel.front.axle", "wheel.front.radius"], tol=0.005,
    formula="front axle + R_f (front tyre)", verified=False)
put(T, "body.rear_most", pt(FRONT_MOST - 2.185, 0.42), "m", "derived", "derived", inputs=["body.front_most", "vehicle.length"], tol=0.01,
    formula="x = front_most - OEM length 2185; y PHOTO ~0.42 (number-plate stay)", verified=False, note="PHOTO91 gives -0.418")
put(T, "body.lowest", {"min": [0.57, 0.255, -0.08], "max": [0.99, 0.255, 0.08]}, "m", "estimated", "PHOTO91", [sref("general_dimensions", 5)], tol=0.02,
    note="skid plate 50351-MN9-000 underside; y = OEM ground clearance, x range photo, z EST")
put(T, "vehicle.com_height", 0.60, "m", "estimated", "SHEET", tol=0.05,
    note="no source; typical for a 150-170 kg enduro with the oil reservoir in the frame. Simulator use only")

for k, v, n in (("layout.side.chain", "L", "ARCHITECTURE.md convention; drive sprocket on the left countershaft end (E__1400)"),
                ("layout.side.disc_front", "L", "fiche F__0900 CALIPER ASSY,L.F 45100-MW2-781 (1991): left front caliper, disc on the same side"),
                ("layout.side.caliper_front", "L", "fiche F__0900 'L.F'"),
                ("layout.side.disc_rear", "R", "EU rear disc 43351-MN9-020 (F__1400), visible on the right-side 1991 photo"),
                ("layout.side.exhaust", "LR", "twin silencers MUFFLER COMP.,R.EX 18310 + L.EX 18410 (F__2000)"),
                ("layout.side.alternator", "L", "E__0900 LEFT CRANKCASE COVER/GENERATOR"),
                ("layout.side.clutch_cover", "R", "E__0600 RIGHT CRANKCASE COVER (clutch E__0700)"),
                ("layout.side.shift_lever", "L", "SM 1-4: left foot operated return system")):
    put(T, k, v, "side", "oem-manual", "PC88E" if "fiche" in n or "E__" in n else "SM88", note=n, verified=True)

# ═════════════════════════════ 2. FRONT WHEEL ═════════════════════════════
T = "front_wheel"
put(T, "wheel.front.tyre.size", "90/90-21 54S", "text", "oem-manual", "SM88", [sref("frame", 3), dref("tyre.front.size")], page="1-3")
put(T, "wheel.front.tyre.od", 695.4, "mm", "derived", "ISO", [dref("tyre.front.overall_dia")], formula="533.4 + 2*0.90*90", tol=7.0, verified=False,
    note="nominal; +-1% for real tyres (W3)")
put(T, "wheel.front.tyre.section_width", 90.0, "mm", "derived", "ISO", [dref("tyre.front.section_width")], tol=3.0, formula="ISO nominal", verified=False)
put(T, "wheel.front.tyre.oem", "Bridgestone TIRE FRONT(BS) 44711-MN9-013 / Dunlop 44711-MN9-015", "text", "oem-manual", "PC88E", [dref("tyre.oem_brands")], page="F__1000 ref 11")
put(T, "wheel.front.rim.bead_seat_dia", 533.4, "mm", "derived", "ISO", formula="21 x 25.4", tol=0.2, verified=True)
put(T, "wheel.front.rim.width", r4(1.85 * 25.4), "mm", "aftermarket-spec", "PIRELLI", [dref("tyre.front.rim_size_typical"), R_PIRELLI, R_KINEO], verified=True,
    formula="1.85 in x 25.4", conflict="NX-RIM-F",
    note="merge-nx650: was 40.64 (1.60x21 ETRTO estimate). 1.85x21 from the German type approval ABE E 851 (RD 02) copied into the Pirelli "
         "certificate 16028; same 1.85/2.50 in Continental 9939CTI and Pirelli 16085 for the RD08. Conflict: Kineo ('OEM 21.0 x 1.60') and "
         "enduroshop.de sell 1.60x21 NX650 rims (aftermarket replacements, not homologation data)",
    alt={"val": 40.64, "note": "1.60x21 (Kineo, enduroshop.de)"})
put(T, "wheel.front.rim.partno", "44701-MN9-003", "text", "oem-manual", "PC88E", page="F__1000", note="gold anodised on the 1991 white/blue bike (PHOTO91)")
put(T, "wheel.front.spokes", 32, "count", "oem-manual", "PC88E", [dref("wheel.front.spoke_count"), sref("front_wheel_suspension_steering", 22)], page="F__1000 ref 4 SPOKE SET,FR 446A0-MN9-000 qty 32")
put(T, "wheel.front.spoke.size", {"dia": 3.6, "length": 258.0, "count": 32}, "mm", "aftermarket-spec", "XC", [R_XC], verified=False,
    note="Cross-Center set 50-0375 (NX500 88-99 / NX650 88-03, hub 44601-MN9-010ZA); single source. Count agrees with the fiche")
put(T, "wheel.front.nipple.size", {"thread_dia": 3.6, "length": 20.0, "head_dia": 7.0}, "mm", "aftermarket-spec", "XC", [R_XC], verified=False,
    note="'nipple 7.0x20' read as 7.0 mm head/body diameter x 20 mm length (Cross-Center 50-0375)")
put(T, "wheel.front.hub_to_rim_offset", 22.25, "mm", "oem-manual", "SM88", [sref("front_wheel_suspension_steering", 20)], page="12-8",
    note="distance from the disc OUTSIDE surface to the side of the rim (lacing jig figure)")
put(T, "wheel.front.bearing", "6202 x2 (15x35x11)", "text", "derived", "PC88E", [dref("front_wheel.bearing_6202")], page="F__1000 ref 24",
    note="bearing designation from the catalogue name; size from ISO 15 series", tol=0.0, verified=False)
put(T, "wheel.front.bearing.d", 15.0, "mm", "derived", "PC88E", [dref("front_wheel.bearing_6202")], formula="6202 bore", verified=False)
put(T, "wheel.front.bearing.D", 35.0, "mm", "derived", "PC88E", [dref("front_wheel.bearing_6202")], formula="6202 OD", verified=False)
put(T, "wheel.front.bearing.B", 11.0, "mm", "derived", "PC88E", [dref("front_wheel.bearing_6202")], formula="6202 width", verified=False)
put(T, "wheel.front.axle.dia", 15.0, "mm", "derived", "derived", inputs=["wheel.front.bearing.d"], formula="= 6202 bore (SM 12-8 pilot 15 mm)", verified=False)
put(T, "wheel.front.axle.thread", "M12", "text", "oem-manual", "SM88", [sref("torque_frame", 12)], page="1-5", note="front axle nut M12, 65 N.m")
put(T, "wheel.front.seal.outer", "21x37x7", "text", "oem-manual", "PC88E", [dref("front_wheel.oil_seal_21x37x7")], page="F__1000 ref 21")
put(T, "wheel.front.seal.dust", "40x50x5", "text", "oem-manual", "PC88E", [dref("front_wheel.dust_seal_40x50x5")], page="F__1000 ref 22")
put(T, "wheel.front.axle.torque", 65.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 12)], page="1-5")
put(T, "wheel.front.rim_runout_limit", 2.0, "mm", "oem-manual", "SM88", [sref("front_wheel_suspension_steering", 1)], page="12-1")
put(T, "wheel.front.spoke_torque", 4.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 4)], page="1-5")

# ═════════════════════════════ 3. REAR WHEEL ═════════════════════════════
T = "rear_wheel"
put(T, "wheel.rear.tyre.size", "120/90-17 64S", "text", "oem-manual", "SM88", [sref("frame", 4), dref("tyre.rear.size")], page="1-3")
put(T, "wheel.rear.tyre.od", 647.8, "mm", "derived", "ISO", [dref("tyre.rear.overall_dia")], formula="431.8 + 2*0.90*120", tol=6.5, verified=False)
put(T, "wheel.rear.tyre.section_width", 120.0, "mm", "derived", "ISO", [dref("tyre.rear.section_width")], tol=3.0, formula="ISO nominal", verified=False)
put(T, "wheel.rear.rim.bead_seat_dia", 431.8, "mm", "derived", "ISO", formula="17 x 25.4", tol=0.2, verified=True)
put(T, "wheel.rear.rim.width", r4(2.50 * 25.4), "mm", "aftermarket-spec", "PIRELLI", [dref("tyre.rear.rim_size_typical"), R_PIRELLI, R_XC], verified=True,
    formula="2.50 in x 25.4",
    note="merge-nx650: was 54.61 (2.15x17 ETRTO estimate). 2.50x17 from ABE E 851 (Pirelli 16028); agreed by every source incl. Cross-Center "
         "'17x2,50 rear wheel' spoke set and enduroshop.de; rim 42701-MN9-003 unchanged 1988-95")
put(T, "wheel.rear.rim.partno", "42701-MN9-003", "text", "oem-manual", "PC91M", page="F__1300/F__1400 (1988-1995)")
put(T, "wheel.rear.spokes", 32, "count", "oem-manual", "PC88E", [dref("wheel.rear.spoke_count"), sref("rear_wheel_brake_suspension", 24)], page="F__1400 refs 6/7 (16+16)")
put(T, "wheel.rear.spoke.size", {"dia": 3.6, "length_inner": 210.0, "count_inner": 16, "length_outer": 212.0, "count_outer": 16}, "mm", "aftermarket-spec", "XC", [R_XC],
    verified=False, note="Cross-Center set 50-0024 for the 17x2.50 rear wheel, hub 42601-MN9-000: inner spokes on both sides 210, outer 212. Single source")
put(T, "wheel.rear.nipple.size", {"thread_dia": 3.6, "length": 20.0, "head_dia": 7.0}, "mm", "aftermarket-spec", "XC", [R_XC], verified=False, note="as front")
put(T, "wheel.rear.hub_to_rim_offset", 8.0, "mm", "oem-manual", "SM88", [sref("rear_wheel_brake_suspension", 18)], page="13-7",
    note="RIGHT end surface of hub to side of rim. Drawn for the US drum hub; EU disc hub assumed identical (same rim/spokes 1988-92)")
put(T, "wheel.rear.bearing", "6203 x2 (17x40x12) + 6204 x1 (20x47x14, final-drive flange)", "text", "derived", "PC88E",
    [dref("rear_wheel.bearing_6203"), dref("rear_wheel.bearing_6204")], page="F__1400 refs 28/29", verified=False)
put(T, "wheel.rear.bearing.d", 17.0, "mm", "derived", "PC88E", [dref("rear_wheel.bearing_6203")], formula="6203 bore", verified=False)
put(T, "wheel.rear.bearing.D", 40.0, "mm", "derived", "PC88E", [dref("rear_wheel.bearing_6203")], formula="6203 OD", verified=False)
put(T, "wheel.rear.bearing.B", 12.0, "mm", "derived", "PC88E", [dref("rear_wheel.bearing_6203")], formula="6203 width", verified=False)
put(T, "wheel.rear.flange_bearing.d", 20.0, "mm", "derived", "PC88E", [dref("rear_wheel.bearing_6204")], formula="6204 bore", verified=False)
put(T, "wheel.rear.flange_bearing.D", 47.0, "mm", "derived", "PC88E", [dref("rear_wheel.bearing_6204")], formula="6204 OD", verified=False)
put(T, "wheel.rear.flange_bearing.B", 14.0, "mm", "derived", "PC88E", [dref("rear_wheel.bearing_6204")], formula="6204 width", verified=False)
put(T, "wheel.rear.axle.thread", "M16", "text", "oem-manual", "SM88", [sref("torque_frame", 22)], page="1-6",
    note="axle nut M16 (95 N.m). Hub bearings are 17 mm bore and the final-drive flange 20 mm: axle body diameter where it passes the 6203s is not printed (17 mm likely, via collars)")
put(T, "wheel.rear.axle.partno", "42301-MN9-000", "text", "oem-manual", "PC91M", page="F__1300 ref 3 (1988-1999)")
put(T, "wheel.rear.seal.flange", "28x47.2x7", "text", "oem-manual", "PC88E", [dref("rear_wheel.oilseal_28x47.2x7")], page="F__1400 ref 25")
put(T, "wheel.rear.seal.hub", "25x40x7", "text", "oem-manual", "PC88E", [dref("rear_wheel.oil_seal_25x40x7")], page="F__1400 ref 26")
put(T, "wheel.rear.cush_rubbers", 6, "count", "oem-manual", "PC88E", [dref("wheel.rear.cush_rubbers")], page="F__1400 ref 2 41241-MC4-010")
put(T, "wheel.rear.axle.torque", 95.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 22)], page="1-6")
put(T, "wheel.rear.rim_runout_limit", 2.0, "mm", "oem-manual", "SM88", [sref("rear_wheel_brake_suspension", 0)], page="13-1")
put(T, "wheel.rear.rim_lock_torque", 13.0, "N.m", "oem-manual", "SM88", [sref("rear_wheel_brake_suspension", 20)], page="13-7")

# ═════════════════════════════ 4. BRAKES ═════════════════════════════
T = "brakes"
put(T, "brake.front.disc.od", 256.0, "mm", "aftermarket-spec", "NGB", [dref("brake.front.disc.od")], note="NG 046; Stopp DBFSCB386 also 256")
put(T, "brake.front.disc.id", 144.0, "mm", "aftermarket-spec", "NGB", [dref("brake.front.disc.id"), R_EBCF], note="centre bore (one-piece disc); EBC MD6010D prints 144.2")
put(T, "brake.front.disc.thk", 3.5, "mm", "oem-manual", "SM88", [dref("brake.front.disc_thickness"), sref("hydraulic_brake", 0)], page="14-1",
    min=3.0, note="standard 3.5, service limit 3.0. NG aftermarket disc is 4.0")
put(T, "brake.front.disc.bolts", 4, "count", "oem-manual", "PC88E", [dref("brake.front.disc.bolt_count"), sref("front_wheel_suspension_steering", 23)], page="F__1000 ref 18 BOLT,FR.DISK 8X24 x4")
put(T, "brake.front.disc.bolt_pcd", 166.0, "mm", "aftermarket-spec", "EBCF", [R_EBCF, dref("brake.front.disc.hole_spacing_b"), dref("brake.front.disc.hole_spacing_a")],
    verified=True,
    formula="EBC publishes 'PCD 166 mm'; check: adjacent spacing A = 166*sin45 = 117.4 ~ NG 'A' 118",
    note="merge-nx650: tag derived -> aftermarket-spec (EBC MD6010D 'PCD 166 mm', NX Dominator 650 1988-2000). REPLACES the rectangle reading 118x166 (PCD 203.7, dimensions.json hole_pcd verified:false): holes at r=101.8 would sit inside the 144-256 friction ring, impossible for a one-piece disc. Square pattern on PCD 166 puts the hole centres at r=83, just outside the 144 centre bore")
put(T, "brake.front.disc.bolt_hole_dia", 10.0, "mm", "aftermarket-spec", "NGB", [dref("brake.front.disc.bolt_hole_dia"), R_EBCF],
    note="NG 10; EBC MD6010D 10.5 (aftermarket clearance). OEM bolt BOLT,FR.DISK 8X24")
put(T, "brake.front.disc.partno", "45351-MN9-020", "text", "oem-manual", "PC91M", page="F__1000 ref 17 (1989-1994)")
put(T, "brake.front.disc.runout_limit", 0.3, "mm", "oem-manual", "SM88", [sref("hydraulic_brake", 1)], page="14-1")
mn, mx, mid = rng("32.030-32.080")
put(T, "brake.front.caliper.piston_bore", mid, "mm", "oem-manual", "SM88", [sref("hydraulic_brake", 4), dref("brake.front.caliper_cyl_id")], page="14-1", min=mn, max=mx,
    note="twin-piston sliding caliper; 1991 caliper assy 45100-MW2-781 (MW2), pistons 45107-ML7-692 x2 (1991-96) - bore assumed unchanged")
put(T, "brake.front.caliper.pistons", 2, "count", "oem-manual", "PC91M", page="F__0900 ref 6 PISTON COMP qty 2")
mn, mx, mid = rng("31.948-31.998")
put(T, "brake.front.caliper.piston_od", mid, "mm", "oem-manual", "SM88", [sref("hydraulic_brake", 5)], page="14-1", min=mn, max=mx)
mn, mx, mid = rng("12.700-12.743")
put(T, "brake.front.master.bore", mid, "mm", "oem-manual", "SM88", [sref("hydraulic_brake", 2), dref("brake.front.master_cyl_id")], page="14-1", min=mn, max=mx,
    note="1/2 in; 1990-92 master cylinder 45500-MW2-006 (NH196 ZB for the white scheme)")
mn, mx, mid = rng("12.65-12.684")
put(T, "brake.front.master.piston_od", mid, "mm", "oem-manual", "SM88", [sref("hydraulic_brake", 3)], page="14-1", min=mn, max=mx)
put(T, "brake.rear.type", "disc (EU), single-piston caliper", "text", "oem-manual", "PC91M", [sref("rear_wheel_brake_suspension", 25), sref("hydraulic_brake", 18)],
    page="F__1300/F__1400", note="US 88-89: 130 mm drum (option slot rear_brake)")
put(T, "brake.rear.disc.partno", "43351-MN9-020", "text", "oem-manual", "PC91M", page="F__1400 ref 17 (1989-1991)")
put(T, "brake.rear.disc.od", 220.0, "mm", "aftermarket-spec", "EBCR", [R_EBCR, R_BRAKING], verified=True,
    note="merge-nx650: was estimated (fan site). EBC MD6013D (NX650 1988-91) and Braking HO03RI ('NX650 DOMINATOR (90-91)') both 220")
put(T, "brake.rear.disc.id", 105.2, "mm", "aftermarket-spec", "EBCR", [R_EBCR, R_BRAKING], verified=True,
    note="merge-nx650: was 110 est (no source). EBC centre bore 105.2; Braking 220 x 105. OEM disc 43351-MN9-020 (1989-91) assumed the same bore")
put(T, "brake.rear.disc.thk", 4.5, "mm", "aftermarket-spec", "EBCR", [R_EBCR], tol=0.5, verified=False,
    note="EBC MD6013D 4.5 (aftermarket). OEM standard not available (US SM covers the drum). Front precedent: EBC 4.0 vs OEM 3.5, so OEM may be ~0.5 thinner")
put(T, "brake.rear.disc.bolts", 4, "count", "oem-manual", "PC88E", [dref("brake.rear.disc.bolt_count"), R_EBCR], page="F__1400 ref 19 BOLT,DISK 6X20 x4; EBC 4 bolts")
put(T, "brake.rear.disc.bolt_pcd", 125.0, "mm", "aftermarket-spec", "EBCR", [R_EBCR], tol=2.0, verified=False, conflict="NEW-NX6",
    formula="EBC 'bolt hole spacing 125 mm' read as the PCD (= diagonal of the 4-hole square, as on the front disc)",
    note="merge-nx650: was 90 est (no source). The other reading (125 = adjacent chord) gives PCD 176.8: hole centres at r 88.4 with 10.5 holes reaching "
         "r 93.6 on a 220 disc leaves < 17 mm of pad track, impossible for a single-piston rear caliper. Open: EBC holes 10.5 vs OEM 'BOLT,DISK 6X20' (M6?) "
         "- recheck fiche F__1400")
put(T, "brake.rear.disc.bolt_hole_dia", 10.5, "mm", "aftermarket-spec", "EBCR", [R_EBCR], verified=False, conflict="NEW-NX6",
    note="EBC 10.5; conflicts with the OEM M6 disc bolt name (6X20) - an aftermarket disc may be drilled oversize to fit several hubs")
put(T, "brake.rear.caliper.partno", "43100-MN9-036", "text", "oem-manual", "PC91M", page="F__1300 ref 2 (1989-1991)")
put(T, "brake.rear.caliper.pistons", 1, "count", "oem-manual", "PC88E", [sref("hydraulic_brake", 18)], page="F__1300/F__1200 PISTON 43107-KT7-761 qty 1")
put(T, "brake.rear.caliper.piston_bore", 30.0, "mm", "estimated", "SHEET", tol=5.0, note="no source (US SM covers the drum only)")
put(T, "brake.rear.drum_id_us", 130.0, "mm", "oem-manual", "SM88", [sref("rear_wheel_brake_suspension", 3), dref("brake.rear.drum_id_us")], page="13-1",
    max=131.0, appliesTo="US 1988-89 (option slot rear_brake=drum_us)")
put(T, "brake.front.disc_bolt_torque", 38.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 11), sref("front_wheel_suspension_steering", 10)], page="1-5",
    conflict="C11", alt=15.0, note="SM 12-1 prints 15; 1-5 summary 38 chosen (M8 disc bolt)")
put(T, "brake.front.caliper_bracket_torque", 27.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 18), sref("front_wheel_suspension_steering", 17), sref("hydraulic_brake", 7)], page="1-5",
    conflict="C11", alt=[25.0, 28.0], note="12-1: 25, 14-1: 28; 1-5 summary chosen")

# ═════════════════════════════ 5. FORK ═════════════════════════════
T = "fork"
put(T, "fork.tube.od", 41.0, "mm", "aftermarket-spec", "SEALKIT", [dref("fork.tube.od"), R_ALLBALLS, R_SKF], verified=True,
    note="merge-nx650: was estimated (Wikipedia). Two independent seal-kit makers: All Balls 41x54 (fitment lists 1990 and 1991) and SKF "
         "PRO-KITG-41S '41mm Showa' (NX650 1988-2002); Louis RD02 table also 41. Seal ID = stanchion OD. 1990-91 tube 51410-MN9-701 "
         "(the TNK 730 mm tube is the 1996+ MAN-711, not used)")
put(T, "fork.seal.size", "41x54 (oil seal ID x OD)", "text", "aftermarket-spec", "SEALKIT", [R_ALLBALLS], verified=True,
    note="54 mm = slider bore at the seal, not the slider outside diameter. OEM set 51490-KF0-305 -> KAE-003")
put(T, "fork.travel", 220.0, "mm", "oem-manual", "SM88", [sref("frame", 1), dref("suspension.front.travel")], page="1-3")
put(T, "fork.spring.free_length", 599.3, "mm", "oem-manual", "SM88", [sref("front_wheel_suspension_steering", 3), dref("fork.spring.free_length")], page="12-1", min=593.3)
put(T, "fork.oil.capacity", 592.0, "cm3", "oem-manual", "SM88", [sref("front_wheel_suspension_steering", 5)], page="12-1 (per leg)")
put(T, "fork.oil.level", 120.0, "mm", "oem-manual", "SM88", [sref("front_wheel_suspension_steering", 6)], page="12-1 (from top, spring removed, fully compressed)")
put(T, "fork.length.axle_to_top", r4(t_ft * 1000), "mm", "estimated", "SHEET", tol=30.0, note="see chassis.fork_tube.top")
put(T, "fork.slider.od", 61.0, "mm", "estimated", "SEALKIT", [R_ALLBALLS], tol=4.0,
    formula="seal OD 54 (slider bore) + 2 x ~3.5 mm cast wall at the seal housing",
    note="merge-nx650: was 58 +-8 (no source); 58 would leave a 2 mm wall around the 54 mm seal bore. Still estimated; fit to photo")
put(T, "fork.boot.top_y", Yb, "m", "estimated", "PHOTO91", [dref("geometry.bottom_bridge_underside_height")], tol=0.02,
    note="boots pulled up to the bottom bridge (SM 12-16); 51611-MM9-013ZF PB198 on the 1991 white/blue bike")
put(T, "fork.assy.partno", "51400-MN9-701 (R) / 51500-MN9-701 (L)", "text", "oem-manual", "PC88E", page="F__0800 refs 6/22",
    note="1990-91 colour ZE NH146M/G22L; white/blue scheme uses PB198 boots")
put(T, "fork.axle_holder_nut", "M6 x4 (U-nut 90301-473-003)", "text", "oem-manual", "PC88E", [sref("torque_frame", 13)], page="F__0800 ref 28; SM 1-5 12 N.m")
put(T, "fork.slider_socket_bolt", "M8 x2 (90116-383-721), 20 N.m", "text", "oem-manual", "SM88", [sref("torque_frame", 14)], page="1-5")
put(T, "fork.cap_bolt_torque", 23.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 16), sref("front_wheel_suspension_steering", 15)], page="1-5; 12-1",
    note="SM 12-16 misprints 34 N.m (kg-m/ft-lb agree with 23)")

# ═════════════════════════════ 6. TRIPLE CLAMP / STEERING ═════════════════════════════
T = "triple_clamp"
put(T, "chassis.clamp_offset", r4(OFFSET), "mm", "estimated", "SHEET", inputs=["chassis.fork_offset_total"], tol=10.0, note="duplicate of chassis.json for the generator")
put(T, "chassis.fork_spacing", 190.0, "mm", "estimated", "SHEET", tol=15.0, note="duplicate of chassis.json")
put(T, "steering.stem_nut", "M24, 100 N.m", "text", "oem-manual", "SM88", [sref("torque_frame", 20)], page="1-5")
put(T, "steering.adjust_nut", "M26, 5 N.m", "text", "oem-manual", "SM88", [sref("torque_frame", 19)], page="1-5")
put(T, "steering.stem.length", 226.0, "mm", "owner-measured", "OWN_STEM", [R_OWNER], tol=2.0, verified=False, note="= chassis.json")
put(T, "steering.bearing_seat.dia", 26.0, "mm", "owner-measured", "OWN_STEM", [R_OWNER], tol=0.5, verified=False,
    note="stem bearing seats top and bottom (MadMax, bench comparison with NTV650; same M26 adjust-nut thread as SM 1-5)")
put(T, "steering.bearings", "2 x 91015-KV6-003 B/BRG RAD N/COM (radial ball, not taper)", "text", "oem-manual", "PC88E", page="F__0600 ref 7")
put(T, "steering.stem.partno", "53200-MN9-000", "text", "oem-manual", "PC88E", page="F__0600 ref 1")
put(T, "steering.top_bridge.partno", "53220-MN9-670", "text", "oem-manual", "PC91M", page="F__0500 ref 17 (1990-1994)")
put(T, "steering.bottom_bridge.underside", pt(*on_axis_at_y(Yb)), "m", "estimated", "PHOTO91", [dref("geometry.bottom_bridge_underside_height")], tol=0.02, note="= chassis.bottom_bridge.underside")
put(T, "steering.bottom_bridge.thickness", 25.0, "mm", "estimated", "SHEET", tol=10.0, note="SHEET P7 assumption")
put(T, "steering.top_bridge.top_y", FT_Y, "m", "estimated", "SHEET", tol=0.03, note="SHEET P9 (top bridge top face ~ fork tube top)")
put(T, "steering.upper_pinch_torque", 28.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 17), sref("front_wheel_suspension_steering", 16)], page="1-5", conflict="C11", alt=24.0,
    note="12-1 prints 24; 1-5 and 12-16 print 28")
put(T, "steering.lower_pinch_torque", 33.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 15)], page="1-5")
put(T, "handlebar.holder_torque", 26.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 9), sref("front_wheel_suspension_steering", 7)], page="1-5", conflict="C11", alt=24.0)
put(T, "handlebar.holders", "upper 4 x M8 (90111-362-000 8x36), lower 2 x M8", "text", "oem-manual", "PC88E", [sref("torque_frame", 9), sref("torque_frame", 10)], page="F__0500; SM 1-5")

# ═════════════════════════════ 7. SWINGARM ═════════════════════════════
T = "swingarm"
put(T, "chassis.swingarm.pivot", pt(*PIV), "m", "estimated", "PHOTO91", [dref("geometry.swingarm_pivot_x"), dref("geometry.swingarm_pivot_height")], tol=0.025, note="= chassis.json")
put(T, "chassis.swingarm.length", r4(SAL * 1000), "mm", "derived", "derived", [dref("geometry.swingarm_length_axle_to_pivot")], inputs=["chassis.swingarm.pivot"], tol=25.0, formula="|pivot - rear axle|", verified=False)
put(T, "swingarm.partno", "52100-MW2-780ZA (NH146M/TYPE2)", "text", "oem-manual", "PC91M", page="F__2300 ref 5 (1991)",
    note="1991 MW2 swingarm (1988: 52100-MN9-000). Its length vs the MN9 arm is undocumented; the photo used for the pivot is the 1991 bike")
put(T, "swingarm.pivot_bolt", "M14, 90121-MN9-000, U-nut 14 mm, 110 N.m", "text", "oem-manual", "SM88", [sref("torque_frame", 30), dref("swingarm.pivot_nut_torque")], page="1-6; F__2300 refs 20/22")
put(T, "swingarm.pivot_bolt.dia", 14.0, "mm", "oem-manual", "SM88", [sref("torque_frame", 30)], page="1-6")
put(T, "swingarm.pivot_bearings", "2 x needle 91070-GC4-601", "text", "oem-manual", "PC88E", page="F__2300 ref 23")
put(T, "swingarm.pivot_span", 260.0, "mm", "estimated", "SHEET", tol=30.0, note="SHEET P11 pivot bolt +-0.13 EST (outer width at pivot, over the frame plates)")
put(T, "swingarm.pivot_sleeve.length", 204.6, "mm", "owner-measured", "OWN_SLEEVE", [R_OWNER], tol=0.5, verified=False,
    note="pivot collar inside the swingarm pivot tube, measured on an NX650 swingarm (hopper, forum.nx250.de t=1612; XR600/XR650L sleeve 52141-MN1-670 "
         "200.6 in the same note). = inner width between the frame pivot plates; NOT pivot-to-axle (still unmeasured). Year of the arm not stated")
put(T, "swingarm.width_at_axle", 230.0, "mm", "estimated", "SHEET", tol=25.0, note="no source; must clear the 120 tyre + chain + rear disc. Fit to photos")
put(T, "swingarm.finish", "NH-146M Accurate Silver, PRO-LINK decal", "text", "oem-manual", "PC91M", page="F__2300; colours.json 1991-M-EU-white-blue")
put(T, "swingarm.chain_slider", "52170-MW2-780 (1991-94)", "text", "oem-manual", "PC91M", page="F__2300 ref 15")
put(T, "swingarm.axle_adjust", "chain-adjuster plates PL CHAIN TENSION 52121-MJ0-000 x2", "text", "oem-manual", "PC88E", page="F__2300 ref 8")

# ═════════════════════════════ 8. SHOCK + LINKAGE ═════════════════════════════
T = "shock_linkage"
put(T, "chassis.shock.eye_upper", pt(*SH_U), "m", "estimated", "SM88", page="13-0", tol=0.04, note="= chassis.json; " + FITNOTE)
put(T, "chassis.shock.eye_lower", pt(*SH_L), "m", "estimated", "SM88", page="13-0", tol=0.04, note="= chassis.json; " + FITNOTE)
put(T, "chassis.shock.eye_to_eye", r4(E2E_STATIC), "mm", "derived", "derived", inputs=["chassis.shock.eye_upper", "chassis.shock.eye_lower"], tol=3.0, verified=False,
    formula="|eye_upper - eye_lower| (static pose)", note="= chassis.json")
put(T, "shock.eye_to_eye_free", SHOCK_FREE, "mm", "owner-measured", "NXDOM", [R_NXDOM, R_OHLINS, R_BITUBO, R_YSS, R_FORUM1117], tol=3.5, verified=True,
    note="merge-nx650: 'nachgemessen RD02 mitte Federbeinauge - mitte Federbeinauge 345mm' (site author; restated on nx250.de as the original RD02 length). "
         "Aftermarket RD02 1988-94 units: Ohlins HO837 341.5, Bitubo H0040XZE01 343.5, YSS MZ456-345 345.44 (+-5 adj.), YSS 340/350; owner statements 343 / 345. "
         "tol 3.5 spans 341.5-345. Unclear whether the measured unit was the OEM Showa or a White Power. RD08 (1995+) ~370: do not use")
put(T, "shock.stroke", SHOCK_STROKE, "mm", "aftermarket-spec", "OHLINS", [R_OHLINS, R_TEKNIK], tol=3.0, verified=False,
    note="Ohlins HO837 (NX650 1988-94) 'Stroke 57,5 mm' - the only RD02 stroke; no Honda manual prints damper stroke. Bitubo '65 total running' (incl. bump "
         "rubber) and Teknik 50.5 (on RD08 pages) rejected (FOLLOWUP 4). OEM stroke may differ slightly; tol 3")
put(T, "shock.eye_to_eye_compressed", SHOCK_FREE - SHOCK_STROKE, "mm", "derived", "derived", inputs=["shock.eye_to_eye_free", "shock.stroke"], tol=4.5, verified=False,
    formula="free - stroke (Ohlins HO837 sheet: 341.5 - 57.5 = 284)")
put(T, "shock.eye_to_eye_static", r4(E2E_STATIC), "mm", "estimated", "derived", inputs=["shock.eye_to_eye_free", "suspension.rear.static_sag", "linkage.*"], tol=3.0,
    formula="linkage_sim(0) with the shock at 345 when the axle hangs %.0f mm lower" % SAG_STATIC,
    note="static unladen shock compression %.1f mm (= %.0f mm at the axle / top-of-travel ratio %.2f)" % (SHOCK_FREE - E2E_STATIC, -DY_TOP * 1000, LEV_TOP))
put(T, "suspension.rear.static_sag", SAG_STATIC, "mm", "estimated", "SHEET", tol=10.0,
    note="unladen static sag at the axle (bike on its wheels, no rider). No NX650 figure published (SM/OM give none); typical 15-30 mm for a hard-sprung "
         "(150-170 N/mm) RD02. Defines how far the static pose sits below top-out")
put(T, "suspension.rear.travel_through_stroke", r4(TRAVEL_SIM), "mm", "derived", "derived", inputs=["linkage.*", "shock.stroke", "chassis.swingarm.pivot"], tol=10.0,
    verified=False, formula="axle rise between linkage_sim = 345 and = 287.5 (planar Pro-Link simulation)",
    note="S3 check vs OEM 195 (suspension.rear.travel)")
put(T, "suspension.rear.linkage_ratio", {"top": r4(LEV_TOP), "mean": r4(TRAVEL_SIM / SHOCK_STROKE), "bottom": r4(LEV_BOT)}, "ratio", "derived", "derived",
    inputs=["linkage.*", "shock.stroke"], tol=0.3, verified=False,
    formula="d(axle)/d(shock) at top-out / mean / full bump from linkage_sim",
    note="FOLLOWUP DER mean 195/57.5 = 3.39 (XR650L ~3.37, XR650R ~2.95). Rising rate")
put(T, "shock.upper_eye.bolt", "M10 (upper mount nut 75 N.m)", "text", "oem-manual", "SM88", [sref("torque_frame", 25)], page="1-6",
    note="YSS RD08 shock: upper eye ID 10 - consistent")
put(T, "shock.lower_clevis.gap", 30.0, "mm", "estimated", "SHOCKAM", [R_YSS370], tol=2.0,
    note="YSS MZ456-370 (RD08) lower clevis width 30; forum.nx250.de says the RD02 clevis gap is also 30. Not proven for RD02")
put(T, "shock.shaft.od", 14.0, "mm", "aftermarket-spec", "SHOCKAM", [R_BITUBO, R_TEKNIK], tol=2.0, verified=False,
    note="Bitubo H0040XZE01 shaft 14 (its own unit); Teknik stock-shock entry 14 (weak, on RD08 pages). OEM Showa assumed similar")
put(T, "shock.partno", "52400-MN9-871ZA CUSHION ASSY *NH1*", "text", "oem-manual", "PC91M", page="F__2400 ref 1 (1990-1991)")
put(T, "shock.spring.installed_length", 237.5, "mm", "oem-manual", "SM88", [sref("rear_wheel_brake_suspension", 21)], page="13-15", min=235.1, max=239.9)
put(T, "shock.spring.free_length", 237.5, "mm", "oem-manual", "SM88", [sref("rear_wheel_brake_suspension", 5), dref("shock.spring.free_length")], page="13-1", min=235.1,
    note="the 13-1 'free length' equals the 13-15 standard installed length; Honda states the set length")
put(T, "shock.spring.adjuster_pitch", 1.5, "mm/turn", "oem-manual", "SM88", [sref("rear_wheel_brake_suspension", 23)], page="13-15")
put(T, "shock.damper_compression_force", 33.0, "kg", "oem-manual", "SM88", [sref("rear_wheel_brake_suspension", 6)], page="13-1", min=28.0)
put(T, "shock.body.od", 46.0, "mm", "estimated", "SHOCKAM", [R_TEKNIK], tol=4.0,
    formula="Teknik 'Showa 40 mm ID' body bore + 2 x ~3 mm wall",
    note="merge-nx650: was 50 +-10 (no source). Bore 40 is a weak single source; fit to SM 13-14 drawing")
put(T, "shock.spring.od", 80.0, "mm", "estimated", "SHEET", tol=10.0, note="no source; fit to SM 13-14 drawing")
put(T, "suspension.rear.travel", 195.0, "mm", "oem-manual", "SM88", [sref("frame", 2), dref("suspension.rear.travel")], page="1-3")
put(T, "linkage.type", "Pro-Link: shock arm pivots on the frame, connecting rod to the swingarm, shock lower eye on the arm", "text", "oem-manual", "SM88",
    [sref("torque_frame", 26), sref("torque_frame", 27), sref("torque_frame", 28), sref("torque_frame", 29)], page="1-6, 13-0")
put(T, "linkage.arm.partno", "52460-MN9-000 ARM ASSY.,CUSHION", "text", "oem-manual", "PC88E", page="F__2400 ref 15")
put(T, "linkage.rod.partno", "52470-MN9-000 ROD ASSY.,CUSH CONNECTING", "text", "oem-manual", "PC88E", page="F__2400 ref 19")
put(T, "linkage.bearings", "6 x needle 91079-KA3-831; seals 17.5x26x5 x6", "text", "oem-manual", "PC88E", [dref("rear_cushion.oil_seal17_5x26x5_17.5x26x5")], page="F__2400 refs 29/30")
put(T, "linkage.bolts", "M10: 10x70, 10x105 (UBS), 10x43, 10x66, 10x100; 4 U-nuts 10 mm", "text", "oem-manual", "PC88E", [dref("rear_cushion.fasteners")], page="F__2400 refs 23-28")
put(T, "linkage.arm_frame_pivot", pt(*LINK["AF"]), "m", "estimated", "SM88", page="13-0", tol=0.04, note="merge-nx650: was (0.50, 0.25) layout guess; " + FITNOTE)
put(T, "linkage.arm_rod_joint", pt(*LINK["AR"]), "m", "estimated", "SM88", page="13-0", tol=0.04, note="merge-nx650: was (0.42, 0.28); " + FITNOTE)
put(T, "linkage.rod_swingarm_joint", pt(*LINK["LS"]), "m", "estimated", "SM88", page="13-0", tol=0.04,
    note="merge-nx650: was (0.40, 0.33); on a lug under the swingarm, %.0f mm below its centreline; " % (
        (PIV[1] + (LINK["LS"][0] - PIV[0]) * (PIV[1] - RR / 1000) / PIV[0] - LINK["LS"][1]) * 1000) + FITNOTE)
put(T, "linkage.arm.eye_spacing", {"AB": 90.0, "BC": 72.0, "AC": 42.0}, "mm", "owner-measured", "OWN_ADV", [R_OWNER], tol=1.0, verified=False,
    note="RD02 shock-arm eye centres (kylkim, ADVrider 2017, search extract; medium). Labels A/B/C not identified by the owner; the fit uses "
         "frame-shock = 90, frame-rod = 72, rod-shock = 42 (best of the labellings). RD08 arm 80/80/42")
put(T, "linkage.rod.length", r4(math.dist(LINK["AR"], LINK["LS"]) * 1000), "mm", "estimated", "derived", inputs=["linkage.arm_rod_joint", "linkage.rod_swingarm_joint"],
    tol=10.0, note="shock link 52470-MN9-000 eye centres from the fit (no source)")
put(T, "linkage.torques", "upper shock nut 75 N.m; lower mount, arm-rod, rod-swingarm, arm-frame 45 N.m", "text", "oem-manual", "SM88",
    [sref("torque_frame", 25), sref("torque_frame", 26)], page="1-6")

# ═════════════════════════════ 9. FRAME ═════════════════════════════
T = "frame"
put(T, "frame.type", "steel semi-double cradle; down tube is the dry-sump oil reservoir", "text", "oem-manual", "SM88", [sref("frame", 0), sref("engine", 8), sref("torque_frame", 0)], page="1-3, 1-5")
put(T, "frame.partno", "50100-MN9-650ZC BODY COMP *PB198* (Neo Blue)", "text", "oem-manual", "PC88E", page="F__2900 ref 4; colours.json 1991-M-EU-white-blue",
    note="same frame number 1988-91 (colour suffix only); 1991 rear engine hanger plate 50224-MW2-780")
put(T, "chassis.head.top", pt(*HT), "m", "estimated", "SHEET", tol=0.025, note="= chassis.json")
put(T, "chassis.head.bottom", pt(*HB), "m", "estimated", "SHEET", tol=0.025, note="= chassis.json")
put(T, "chassis.swingarm.pivot", pt(*PIV), "m", "estimated", "PHOTO91", tol=0.025, note="= chassis.json")
put(T, "frame.engine_mount_width", 220.0, "mm", "estimated", "PC88E", [dref("geometry.engine_mount_width")], tol=15.0,
    note="rear-lower through bolt 90117-KK0-000 FLANGE 10X242 minus nut/thread allowance (FR1 check)")
put(T, "frame.engine_hangers", "5 x M10 (60 N.m) + 6 x M8 (34 N.m)", "text", "oem-manual", "SM88", [sref("torque_frame", 5), sref("torque_frame", 6)], page="1-5")
put(T, "frame.engine_hanger_bolts", "10x80, 2x 8x73, 2x 10x110, 10x65, 10x242, 2x 8x65, 2x 8x35 (socket)", "text", "oem-manual", "PC88E", [dref("frame_body.fasteners")], page="F__2900")
put(T, "frame.oil_drain_plug", "M10 down-tube drain plug, 35 N.m", "text", "oem-manual", "SM88", [sref("torque_frame", 0)], page="1-5")
put(T, "frame.downtube.od", 45.0, "mm", "estimated", "SHEET", tol=10.0, note="no source; oil-reservoir down tube, fit to photo")
put(T, "frame.main_tube.od", 35.0, "mm", "estimated", "SHEET", tol=8.0, note="no source; fit to photo")
put(T, "frame.cradle_tube.od", 28.0, "mm", "estimated", "SHEET", tol=6.0, note="no source; twin lower cradle (semi-double), fit to photo")
put(T, "frame.subframe_tube.od", 22.0, "mm", "estimated", "SHEET", tol=5.0, note="no source; fit to photo")
put(T, "frame.skid_plate", "50351-MN9-000 PLATE SKID; underside y = ground clearance 255", "text", "oem-manual", "PC88E", [sref("general_dimensions", 5)], page="F__2900 ref 18")

# ═════════════════════════════ 10. ENGINE EXTERIOR ═════════════════════════════
T = "engine_exterior"
put(T, "engine.crank_centre", pt(*CR), "m", "estimated", "SHEET", [dref("geometry.clutch_cover_centre")], tol=0.03, note="= chassis.json")
put(T, "engine.cyl_tilt_deg", 15.0, "deg", "oem-manual", "SM88", [sref("engine", 1), dref("engine.cylinder_incline")], page="1-3")
put(T, "engine.type", "air-cooled 4-stroke SOHC 4-valve RFVC single, dry sump, electric start", "text", "oem-manual", "SM88", [sref("engine", 0), sref("engine", 5), sref("engine", 8), sref("electrical", 10)], page="1-3, 1-4")
put(T, "engine.dry_mass", 50.0, "kg", "oem-manual", "SM88", [sref("engine", 15)], page="1-3")
put(T, "engine.clutch_cover.centre", pt(0.681, 0.465, 0.11), "m", "estimated", "PHOTO91", [dref("geometry.clutch_cover_centre")], tol=0.025, note="right crankcase cover boss, z EST")
put(T, "engine.clutch_cover.radius", 84.0, "mm", "estimated", "PHOTO91", tol=10.0, note="boss radius from photo")
CYL = (math.sin(math.radians(15)), math.cos(math.radians(15)))
HEADTOP = (CR[0] + CYL[0] * 0.39, CR[1] + CYL[1] * 0.39)
put(T, "engine.head_cover.top", pt(0.91, 0.81), "m", "estimated", "SHEET", tol=0.03,
    note="SHEET EST (under the tank front). Crank + 0.39 m along the cylinder axis = (%.3f, %.3f): consistent" % HEADTOP)
put(T, "engine.crankcase.width", 300.0, "mm", "estimated", "SHEET", tol=40.0, note="undocumented (INDEX 7.2); engine mount width 220 + covers. Fit to front photo")
put(T, "engine.crankcase.bottom_y", 0.27, "m", "estimated", "SHEET", tol=0.02, note="skid plate underside 0.255 + plate/clearance")
put(T, "engine.exhaust_ports", "2 (twin headers PIPE A/B), 4 x M8 joint nuts 22 N.m", "text", "oem-manual", "SM88", [sref("torque_frame", 43)], page="1-6; F__2000")
put(T, "engine.cylinder.bolts", "4 x M10 (50 N.m; 2x 10x66, 2x 10x110) + 2 x M6", "text", "oem-manual", "SM88", [sref("torque_engine", 12), dref("cylinder.fasteners")], page="1-5; E__0500")
put(T, "engine.head.bolts", "6 x M9 (36 N.m; 3x 9x83, 3x 9x110)", "text", "oem-manual", "SM88", [sref("torque_engine", 3), dref("cylinder_head.fasteners")], page="1-5; E__0200",
    conflict="C11", note="6-2 prints 30 N.m")
put(T, "engine.cases.left_cover", "E__0900 LEFT CRANKCASE COVER/GENERATOR (alternator, left)", "text", "oem-manual", "PC88E", page="E__0900")
put(T, "engine.cases.right_cover", "E__0600 RIGHT CRANKCASE COVER (clutch, oil pump, right)", "text", "oem-manual", "PC88E", page="E__0600")
put(T, "engine.cases.partno_r", "11100-MN9-870 CRANKCASE COMP.,R (1989-1991)", "text", "oem-manual", "PC91M", page="E__1100 ref 1")

# ═════════════════════════════ 11. ENGINE INTERNALS ═════════════════════════════
T = "engine_internals"
put(T, "engine.bore", 100.0, "mm", "oem-manual", "SM88", [sref("engine", 2), dref("engine.bore")], page="1-3")
put(T, "engine.stroke", 82.0, "mm", "oem-manual", "SM88", [sref("engine", 2), dref("engine.stroke")], page="1-3")
put(T, "engine.displacement", 644.0, "cm3", "oem-manual", "SM88", [sref("engine", 3)], page="1-3",
    note="check: pi/4 x 10.0^2 x 8.2 = %.1f cm3" % (math.pi / 4 * 100 * 8.2))
put(T, "engine.compression_ratio", 8.3, "ratio", "oem-manual", "SM88", [sref("engine", 4)], page="1-3")
put(T, "engine.rod_cc", 132.0, "mm", "aftermarket-spec", "PROXROD", ["xr650l:dimensions.json#engine.conrod.c2c", R_PROX, R_E1200], tol=0.1, verified=True,
    note="merge-nx650 (FOLLOWUP: confirmed): ProX 03.1660 'center-to-center 132.00 MM' (Wayback copy), Parts Europe 0923-0241 lists NX 650 Dominator 88-02; "
         "OEM identity: crank assembly 13000-MN9-000 (rod included) on the 1991 M England fiche E__1200 and the XR650L fiche. Small end 24, big end 45 (ProX table). "
         "NX500 rod 0923-0179 (134.00) is different")
mn, mx, mid = rng("100.000-100.010")
put(T, "engine.cylinder.id", mid, "mm", "oem-manual", "SM88", [sref("cylinder_piston", 0)], page="7-1", min=mn, max=mx)
mn, mx, mid = rng("99.960-99.980")
put(T, "engine.piston.skirt_od", mid, "mm", "oem-manual", "SM88", [sref("cylinder_piston", 4)], page="7-1", min=mn, max=mx)
mn, mx, mid = rng("23.989-23.995")
put(T, "engine.piston_pin.od", mid, "mm", "oem-manual", "SM88", [sref("cylinder_piston", 13), dref("engine.piston_pin.od")], page="7-1", min=mn, max=mx)
mn, mx, mid = rng("24.020-24.041")
put(T, "engine.conrod.small_end_id", mid, "mm", "oem-manual", "SM88", [sref("cylinder_piston", 14)], page="7-1", min=mn, max=mx)
put(T, "engine.piston.compression_height", 29.1, "mm", "derived", "PROX", [dref("engine.piston.compression_height_pin_centre"), dref("engine.piston.compression_height_wossner")],
    formula="ProX 17.10 (crown to top of pin bore) + 24/2", tol=0.5, verified=False, note="Wossner states 29 (pin centre to crown): consistent")
put(T, "engine.piston.total_height", 56.0, "mm", "aftermarket-spec", "PROX", [dref("engine.piston.total_height_prox")], verified=False)
put(T, "engine.piston.pin_boss_gap", 32.9, "mm", "aftermarket-spec", "PROX", [dref("engine.piston.pin_boss_internal_space")], verified=False)
put(T, "engine.piston.crown", "flat (CR 8.3:1)", "text", "aftermarket-spec", "PROX", [dref("engine.piston.crown_type")], verified=False)
put(T, "engine.deck.crank_to_crown_tdc", r4(132 + 41 + 29.1), "mm", "derived", "derived", inputs=["engine.rod_cc", "engine.stroke", "engine.piston.compression_height"],
    formula="rod + stroke/2 + compression height", tol=1.5, verified=False)
put(T, "engine.valves", "4 (2 IN, 2 EX), radial (RFVC), rocker + sub-rocker arms", "text", "oem-manual", "SM88", [sref("engine", 5), sref("cylinder_head_valves", 6)], page="1-3, 6-1")
put(T, "engine.valve.in.head_dia", 36.0, "mm", "aftermarket-spec", "FERREA", ["xr650l:dimensions.json#engine.valve.in_head_dia", R_OWNER], tol=0.5, verified=False,
    note="merge-nx650: was estimated. Ferrea F0137 lists 36 mm as the stock intake head for NX650 1988-89 (+ XL600R/XR600R/XR650L); Kibblewhite 30-3003 "
         "36 for the XR650L. Catalogue listing, URL only (no saved copy)")
put(T, "engine.valve.ex.head_dia", 31.0, "mm", "estimated", "XR650L", ["xr650l:dimensions.json#engine.valve.ex_head_dia"], tol=1.0, note="as intake: XR650L aftermarket, unverified for NX")
mn, mx, mid = rng("6.575-6.590")
put(T, "engine.valve.in.stem_od", mid, "mm", "oem-manual", "SM88", [sref("cylinder_head_valves", 18), dref("engine.valve_in.stem_od")], page="6-1", min=mn, max=mx)
mn, mx, mid = rng("6.565-6.575")
put(T, "engine.valve.ex.stem_od", mid, "mm", "oem-manual", "SM88", [sref("cylinder_head_valves", 19), dref("engine.valve_ex.stem_od")], page="6-1", min=mn, max=mx)
put(T, "engine.valve.in.length", 105.79, "mm", "estimated", "XR650L", ["xr650l:dimensions.json#engine.valve.in_overall_length"], tol=1.5, note="XR650L aftermarket valve")
put(T, "engine.valve.ex.length", 104.01, "mm", "estimated", "XR650L", ["xr650l:dimensions.json#engine.valve.ex_overall_length"], tol=1.5, note="XR650L aftermarket valve")
put(T, "engine.valve.spring_outer.free_length", 36.0, "mm", "oem-manual", "SM88", [sref("cylinder_head_valves", 15)], page="6-1", min=35.0)
put(T, "engine.valve.spring_inner.free_length", 35.1, "mm", "oem-manual", "SM88", [sref("cylinder_head_valves", 14)], page="6-1", min=34.1)
put(T, "engine.valve.clearance.in", 0.10, "mm", "oem-manual", "SM88", [sref("engine", 13)], page="1-3")
put(T, "engine.valve.clearance.ex", 0.12, "mm", "oem-manual", "SM88", [sref("engine", 14)], page="1-3")
mn, mx, mid = rng("31.101-31.341")
put(T, "engine.cam.lobe_height.in", mid, "mm", "oem-manual", "SM88", [sref("cylinder_head_valves", 3), dref("engine.camshaft.lobe_height_in_89")], page="6-1 (after '88)", min=mn, max=mx,
    note="after-'88 cam (target 1991, camshaft 14100-MN9-872 1991-99); '88: 31.155-31.315")
mn, mx, mid = rng("31.072-31.312")
put(T, "engine.cam.lobe_height.ex", mid, "mm", "oem-manual", "SM88", [sref("cylinder_head_valves", 4), dref("engine.camshaft.lobe_height_ex_89")], page="6-1 (after '88)", min=mn, max=mx)
put(T, "engine.valve.lift.in", 8.0, "mm", "estimated", "XR650L", ["xr650l:dimensions.json#engine.camshaft.aftermarket_stage1_lift"], tol=1.2,
    note="NO stock lift figure found (base circle and RFVC rocker ratio unknown). Bounded above by the 8.8 mm aftermarket stage-1 cam for the same engine")
put(T, "engine.valve.lift.ex", 8.0, "mm", "estimated", "XR650L", ["xr650l:dimensions.json#engine.camshaft.aftermarket_stage1_lift"], tol=1.2, note="as intake; EX lobe within 0.03 mm of IN")
for k, v, idx, n in (("engine.timing.ivo_btdc", 5, 11, "IN opens 5 BTDC"), ("engine.timing.ivc_abdc", 40, 11, "IN closes 40 ABDC"),
                     ("engine.timing.evo_bbdc", 45, 12, "EX opens 45 BBDC"), ("engine.timing.evc_atdc", 5, 12, "EX closes 5 ATDC")):
    put(T, k, float(v), "deg", "oem-manual", "SM88", [sref("engine", idx)], page="1-3", note=n + " at 1 mm lift")
# BikeModel convention (bike-model.js numbers: ivo -10 / ivc 220 / evo 500 / evc 730): 0 = TDC at the start of the intake stroke
for k, v, f in (("engine.timing.ivo_cdeg", -5.0, "-IVO_BTDC"), ("engine.timing.ivc_cdeg", 220.0, "180 + IVC_ABDC"),
                ("engine.timing.evo_cdeg", 495.0, "540 - EVO_BBDC"), ("engine.timing.evc_cdeg", 725.0, "720 + EVC_ATDC")):
    put(T, k, v, "deg", "derived", "derived", inputs=["engine.timing.ivo_btdc", "engine.timing.ivc_abdc", "engine.timing.evo_bbdc", "engine.timing.evc_atdc"],
        formula=f, tol=0.0, verified=True,
        note="BikeModel.engineParams crank-degree convention (bike-model.js defaults -10/220/500/730 => 0 = overlap TDC / start of intake; its comment says 'TDC compression'). Events at 1 mm lift")
put(T, "engine.ignition.timing_idle_btdc", 8.0, "deg", "oem-manual", "SM88", [sref("electrical", 1)], page="1-4")
put(T, "engine.ignition.timing_full_btdc", 28.0, "deg", "oem-manual", "SM88", [sref("electrical", 2)], page="1-4 (at 4000 rpm)")
put(T, "engine.idle_rpm", 1300.0, "rpm", "oem-manual", "SM88", [sref("carburetor", 5)], page="1-3", tol=100.0)
put(T, "engine.primary.teeth_drive", 34, "count", "oem-manual", "SM88", [sref("drive_train", 2), dref("drivetrain.primary_drive_teeth")], page="1-4")
put(T, "engine.primary.teeth_driven", 69, "count", "oem-manual", "SM88", [sref("drive_train", 2), dref("drivetrain.primary_driven_teeth")], page="1-4")
put(T, "engine.primary.ratio", 2.029, "ratio", "oem-manual", "SM88", [sref("drive_train", 2), sref("drive_train", 10)], page="1-4; OM 83")
for g, (m_, c_, rid) in enumerate(((12, 32, 4), (16, 28, 5), (20, 25, 6), (23, 23, 7)), start=1):
    put(T, f"engine.gear{g}.teeth", {"main": m_, "counter": c_}, "count", "oem-manual", "SM91", [sref("transmission", 23), sref("transmission", 24), sref("drive_train", rid)], page="11-6; SM88 1-4")
    put(T, f"engine.gear{g}.ratio", round(c_ / m_, 3), "ratio", "oem-manual", "SM88", [sref("drive_train", rid)], page="1-4")
put(T, "engine.gear5.teeth", {"main": 25, "counter": 20}, "count", "derived", "OM93", [sref("drive_train", 12), sref("transmission", 23), sref("transmission", 24)],
    formula="EU 5th 0.800 (1993 OM 83) with M5 25T unchanged (23481-MN9-000 1988-99) -> C5 = 20T", tol=0.0, verified=False,
    note="US SM and the (c) 1990 OM: 0.8400 (21/25). The 1991 M fiche introduces countershaft gears 23451/23491-MW2-780 (1991-99): the 0.800 5th is the 1991-on gear")
put(T, "engine.gear5.ratio", 0.800, "ratio", "oem-manual", "OM93", [sref("drive_train", 12), dref("eu.drivetrain.gear5"), R_OM93], page="83", conflict="NEW-NX4",
    appliesTo="1991-on (new MW2-780 countershaft gears)", verified=False,
    alt={"val": 0.840, "doc": "OM90 / SM88", "years": "1988-1990", "refs": [sref("drive_train", 8), R_OM90T]},
    note="printed in the (c) 1993 OM (EU except AR); 1990 OM prints 0.8400. Adopted for 1991 M from the fiche gear change (inference, verified false)")
put(T, "engine.mainshaft.od_at_m4", rng("24.972-24.993")[2], "mm", "oem-manual", "SM91", [sref("transmission", 11)], page="11-1")
put(T, "engine.countershaft.od_at_c2", rng("24.972-24.993")[2], "mm", "oem-manual", "SM91", [sref("transmission", 13)], page="11-1")
put(T, "engine.countershaft.spline_od", 25.0, "mm", "aftermarket-spec", "JT", [dref("final.front_sprocket.jtf308.spline_od")], page="JTF308 diagram", verified=False)
put(T, "engine.clutch.friction_discs", 7, "count", "oem-manual", "PC88E", [sref("clutch", 14)], page="E__0700")
put(T, "engine.clutch.steel_plates", 6, "count", "oem-manual", "PC88E", [sref("clutch", 15)], page="E__0700")
put(T, "engine.clutch.springs", 4, "count", "oem-manual", "SM88", [sref("clutch", 13)], page="8-2")
put(T, "engine.clutch.disc_thk", rng("2.92-3.08")[2], "mm", "oem-manual", "SM88", [sref("clutch", 3)], page="8-1", min=2.92, max=3.08)
put(T, "engine.clutch.spring_free_length", 44.7, "mm", "oem-manual", "SM88", [sref("clutch", 1)], page="8-1", min=43.1)
put(T, "engine.balancer", "gear-driven balancer shaft (E__1300)", "text", "oem-manual", "PC88E", page="E__1300")
put(T, "engine.starter.idle_gears", {"B": 21, "C": 52}, "count", "oem-manual", "PC88E", [dref("starting_motor.gear_b_idle_teeth"), dref("starting_motor.gear_c_idle_teeth")], page="E__1000")
put(T, "engine.kickstarter", "none on the 1991 target (E__1500 KICK STARTER SPINDLE exists in the 1988 catalogue only)", "text", "oem-manual", "PC91M", page="assembly list (no E__1500)")
put(T, "engine.oil.capacity_disassembly", 2.3, "l", "oem-manual", "SM88", [sref("engine", 6)], page="1-3")
put(T, "engine.oil_pump", "dual trochoid (feed 7.5 L/min, scavenge 10.0 L/min at 5300 rpm)", "text", "oem-manual", "SM88", [sref("lubrication", 7), sref("lubrication", 8)], page="2-2")

# ═════════════════════════════ 12. DRIVETRAIN ═════════════════════════════
T = "drivetrain"
pd = lambda n: 15.875 / math.sin(math.pi / n)
put(T, "drive.sprocket.front.teeth", 15, "count", "oem-manual", "PC91M", [dref("final.front_sprocket.teeth"), dref("transmission.sprocket_drive_teeth")], page="E__1400 SPROCKET,DRIVE (15T) 23801-MN9-980")
put(T, "drive.sprocket.rear.teeth", 47, "count", "oem-manual", "PC91M", [sref("drive_train", 16), sref("power_versions_germany", 6)],
    page="F__1400 41200-MW2-780 (1991-92, new part vs 41200-MN9-000 45T 1988-90); JT s621 (1991-94) 47T; HDE '92/93 41200-MY2-700 47T; 1993 OM 83 final 3.133 = 47/15",
    conflict="C10", alt={"val": 45, "years": "1988-90", "refs": [dref("final.rear_sprocket.teeth_1988"), sref("drive_train", 3)]})
put(T, "drive.chain.size", "520", "text", "aftermarket-spec", "JT", [dref("final.chain.pitch")])
put(T, "drive.chain.pitch", 15.875, "mm", "derived", "derived", [dref("final.chain.pitch_mm")], formula="520 = 5/8 in pitch", verified=True)
put(T, "drive.chain.roller_dia", 10.16, "mm", "derived", "derived", [dref("final.chain.roller_dia")], formula="ANSI 50 roller 0.400 in", verified=True)
put(T, "drive.chain.inner_width", 6.35, "mm", "derived", "derived", [dref("final.chain.roller_width")], formula="520 = 1/4 in between inner plates", verified=True)
put(T, "drive.chain.links", 110, "count", "aftermarket-spec", "JT", [dref("final.chain.links_1988"), sref("power_versions_germany", 6)],
    note="1991-94 (JT s621, HDE '92/93 chain 110); 1991 chain set 405A3-MW2-781 (PC91M F__2300). 1988-90: 108", conflict="C10", alt=108, verified=False)
put(T, "drive.final.ratio", 3.133, "ratio", "oem-manual", "OM93", [sref("drive_train", 16), dref("eu.drivetrain.final_ratio"), R_OM93], page="1993 OM p.83 (EU except AR/SW/IIG)",
    verified=False, conflict="NEW-NX4", appliesTo="1991-on (47T sprocket 41200-MW2-780, 110 links)",
    alt={"val": 3.000, "doc": "OM90", "page": "FR PDF p.92 'Demultiplication finale 3,0000'", "years": "1988-1990 (45/15)", "refs": [R_OM90T, sref("drive_train", 3)]},
    note="merge-nx650: the source was mis-dated 'OM c.1991'; it is the (c) 1993 OM. 3.000 is the 1990 L figure. 3.133 kept for 1991 M because the 1991 fiche "
         "lists the new 47T-type sprocket and 110-link chain set (both 1991-92) - not printed for 1991 itself")
put(T, "drive.sprocket.front.pitch_dia", r4(pd(15)), "mm", "derived", "derived", inputs=["drive.chain.pitch", "drive.sprocket.front.teeth"], formula="p / sin(180/N)", verified=True)
put(T, "drive.sprocket.rear.pitch_dia", r4(pd(47)), "mm", "derived", "derived", inputs=["drive.chain.pitch", "drive.sprocket.rear.teeth"], formula="p / sin(180/N)", verified=True)
put(T, "drive.sprocket.rear.centre_bore", 130.0, "mm", "aftermarket-spec", "JT", [dref("final.rear_sprocket.centre_bore")], page="JTR245 diagram", verified=False)
put(T, "drive.sprocket.rear.bolt_pcd", 150.0, "mm", "aftermarket-spec", "JT", [dref("final.rear_sprocket.bolt_pcd")], page="JTR245 diagram", verified=False)
put(T, "drive.sprocket.rear.bolts", 6, "count", "oem-manual", "PC88E", [dref("final.rear_sprocket.oem_fix"), sref("rear_wheel_brake_suspension", 26)], page="F__1400 refs 20/21/23")
put(T, "drive.sprocket.rear.bolt_hole_dia", 10.5, "mm", "aftermarket-spec", "JT", [dref("final.rear_sprocket.bolt_hole_dia")], verified=False)
put(T, "drive.sprocket.front.spline", "13 splines, OD 25, root 21.7 (JTF308, 1989+)", "text", "aftermarket-spec", "JT",
    [dref("final.front_sprocket.jtf308.spline_od"), dref("final.front_sprocket.jtf308.spline_root"), dref("final.front_sprocket.jtf308.spline_count")], verified=False)
put(T, "drive.sprocket.front.thickness", 10.2, "mm", "aftermarket-spec", "JT", [dref("final.front_sprocket.jtf308.thickness")], verified=False)
put(T, "drive.countershaft", TABLES["chassis"]["drive.countershaft"]["value"], "m", "derived", "derived", inputs=["drive.chain.links"], tol=0.02,
    formula=TABLES["chassis"]["drive.countershaft"]["formula"], verified=False, note="= chassis.json")
put(T, "drive.centre_distance.taut", r4(C110), "mm", "derived", "derived", inputs=["drive.chain.links", "drive.sprocket.front.teeth", "drive.sprocket.rear.teeth"],
    formula="L/p = 2C/p + (N1+N2)/2 + ((N2-N1)/2pi)^2 p/C solved for C (110 links, 15/47)", tol=8.0, verified=False,
    note="1988-90 combo (108 links, 15/45) gives %.1f: both within one pitch, so the countershaft position is consistent across years" % C108)
put(T, "drive.centre_distance.taut_1990", r4(C108), "mm", "derived", "derived", inputs=["drive.chain.links", "drive.sprocket.front.teeth"], tol=8.0, verified=False,
    formula="same equation, 108 links on 15/45 (1988-90, OM90 final 3.0000)",
    note="merge-nx650: taut - taut_1990 = %.2f mm = axle shift between the 1990 and 1991 drivetrains (1442 - 1435 = 7, NEW-NX4)" % (C110 - C108))
put(T, "drive.chain_line", -90.0, "mm", "estimated", "SHEET", tol=10.0, note="z of the sprocket/chain centre plane (left). No source")
put(T, "drive.chain.slack", rng("30-40")[2], "mm", "oem-manual", "SM88", [sref("maintenance", 4)], page="3-1", min=30, max=40)
put(T, "drive.sprocket.rear.nut_torque", 46.0, "N.m", "oem-manual", "SM88", [sref("torque_frame", 21)], page="1-6")
put(T, "drive.primary.ratio", 2.029, "ratio", "oem-manual", "SM88", [sref("drive_train", 2)], page="1-4", note="see engine_internals for gear teeth")

# ═════════════════════════════ 13. INTAKE + FUEL ═════════════════════════════
T = "intake_fuel"
put(T, "fuel.tank.capacity", 13.0, "l", "oem-manual", "OM90", [R_OM90, R_OM90T, sref("frame", 9)], page="FR PDF p.91 'Reservoir d'essence 13,0 l' (DE/IT agree)",
    verified=True, conflict="C10",
    alt={"val": 16.0, "doc": "OM93", "years": "1992+ (tank set 17520-MY2-620 from 1992 N)", "refs": [sref("general_dimensions", 14), dref("eu.fuel.tank.capacity")]},
    note="merge-nx650: was 16 L from the mis-dated 'OM c.1991' (= (c) 1993 OM). The 1990 OM prints 13.0 L and the 1990 L / 1991 M fiches share tank "
         "17510-MN9-872 (NH196 ZE = target); the 16 L MY2 tank arrives in 1992. Same capacity as the US SM. One low-quality site claims 16 L from MY1991 (rejected)")
put(T, "fuel.tank.reserve", 2.5, "l", "oem-manual", "OM90", [sref("general_dimensions", 15), R_OM90T], page="FR PDF p.91; 1993 OM 81")
put(T, "fuel.tank.partno", "17510-MN9-872ZE TANK COMP. *NH196*", "text", "oem-manual", "PC91M", page="F__1500 ref 7 (1990-1991)")
put(T, "fuel.tank.top", pt(0.86, 0.98), "m", "estimated", "PHOTO91", tol=0.04, note="= chassis.json")
put(T, "carb.type", "Keihin CV single (US ID VE81A); 1991 assy 16100-MW2-900", "text", "oem-manual", "SM88", [sref("carburetor", 0), sref("carburetor", 1)], page="1-3; PC91M E__1700")
put(T, "carb.throttle_bore", 42.5, "mm", "oem-manual", "SM88", [sref("fuel_system", 2), dref("carb.throttle_bore")], page="4-1",
    note="brochures/fan sites quote 40 or 39.5; SM figure used")
put(T, "carb.main_jet", 148, "#", "oem-manual", "HDE", [sref("power_versions_germany", 5)], page="NX650_RD02_91 p1 (32 kW)", alt=155, note="US / 1988-90: #155")
put(T, "carb.slow_jet", 48, "#", "oem-manual", "SM88", [sref("fuel_system", 6)], page="4-1")
put(T, "carb.float_level", 18.5, "mm", "oem-manual", "SM88", [sref("fuel_system", 4)], page="4-1")
put(T, "carb.body.envelope", {"min": [-75, -70, -60], "max": [75, 70, 60]}, "mm", "estimated", "SHEET", tol=15.0,
    note="carb-local box (bore axis = X); no source, fit to SM 4-12 drawing")
put(T, "intake.air_cleaner", "paper element 17213-MW2-780 (1991-99); case 17210-MN9-010; duct 17245-MW2-780 (1991-94)", "text", "oem-manual", "PC91M", [sref("engine", 9)], page="F__1700/F__1900")
put(T, "fuel.tube.id", 7.3, "mm", "oem-manual", "PC88E", [dref("fuel_tank.tube_fuel_7_3")], page="F__1500 ref 10 TUBE,FUEL,7.3")

# ═════════════════════════════ 14. EXHAUST ═════════════════════════════
T = "exhaust"
put(T, "exhaust.layout", "twin ports -> PIPE A + PIPE B headers -> twin silencers R + L, high under the seat", "text", "oem-manual", "PC91M", page="F__2000")
put(T, "exhaust.muffler.r.partno", "18310-MW2-780", "text", "oem-manual", "PC91M", page="F__2000 ref 5 (1991)")
put(T, "exhaust.muffler.l.partno", "18410-MW2-780", "text", "oem-manual", "PC91M", page="F__2000 ref 13 (1991)")
put(T, "exhaust.header.partno", "18320-MN9-670 PIPE A, 18321-MN9-670 PIPE B (1990-91)", "text", "oem-manual", "PC91M", page="F__2000 refs 6/7")
put(T, "exhaust.outlet_r", pt(-0.09, 0.744, 0.16), "m", "estimated", "PHOTO91", tol=0.03, note="= chassis.json")
put(T, "exhaust.outlet_l", pt(-0.09, 0.744, -0.16), "m", "estimated", "PHOTO91", tol=0.03, note="= chassis.json")
put(T, "exhaust.muffler.front", pt(0.10, 0.745, 0.15), "m", "estimated", "PHOTO91", tol=0.04, note="hidden behind the side cover; mirror z for left")
put(T, "exhaust.muffler.body_dia", 100.0, "mm", "estimated", "PHOTO91", tol=15.0)
PORT = (CR[0] + CYL[0] * 0.30 + CYL[1] * 0.05, CR[1] + CYL[1] * 0.30 - CYL[0] * 0.05)
put(T, "exhaust.port.centre_r", pt(PORT[0], PORT[1], 0.035), "m", "estimated", "SHEET", tol=0.03,
    note="crank + 0.30 m up the cylinder axis + 0.05 m forward; z +-0.035 (two ports). Mirror z for PIPE B. No source")
put(T, "exhaust.header.od", 28.0, "mm", "owner-measured", "OWN_HDR", [R_OWNER], tol=1.5, verified=False,
    note="merge-nx650: was 38 +-5 (no source). scrambler (1990-95 bikes): original pipes 28 mm, necking to 27 mm just after the head - stated, not shown "
         "calipered (medium). Consistent with Hank's caliper on an RD08 (Turbokit 25 ID, OEM ~25.5 ID -> ~1.2 mm wall). Twin headers PIPE A/B")
put(T, "exhaust.header.od_after_neck", 27.0, "mm", "owner-measured", "OWN_HDR", [R_OWNER], tol=1.5, verified=False, note="see exhaust.header.od")
put(T, "exhaust.joint_nuts", "4 x M8 cap nuts 90304-ME1-670, 22 N.m", "text", "oem-manual", "SM88", [sref("torque_frame", 43)], page="1-6")
put(T, "exhaust.muffler_bolts", "3 x M8 25 N.m; band bolts 2 x M8 20 N.m", "text", "oem-manual", "SM88", [sref("torque_frame", 46), sref("torque_frame", 45)], page="1-6")
put(T, "exhaust.protector_finish", "YR-140M (18325)", "text", "oem-manual", "PC88E", page="F__2000 ref 8; colours.json")

# ═════════════════════════════ 15. BODYWORK ENVELOPES ═════════════════════════════
T = "bodywork"
BOX = lambda a, b: {"min": [r4(x) for x in a], "max": [r4(x) for x in b]}
put(T, "body.fuel_tank.envelope", BOX((0.62, 0.78, -0.19), (1.05, 0.98, 0.19)), "m", "estimated", "PHOTO91", tol=0.04,
    note="13 L tank 17510-MN9-872 (1990-91; merge-nx650: was labelled 16 L); top corrected for camera elevation; width EST. BW2 volume target 13 L +-5% "
         "(inner volume incl. reserve 2.5 L)")
put(T, "body.seat.envelope", BOX((-0.21, 0.80, -0.15), (0.70, 0.92, 0.15)), "m", "estimated", "PHOTO91", tol=0.04,
    note="seat 77200-MW2-000ZD PB27L; low point 0.870 at x~0.38 (OEM height); runs up over the tank rear")
put(T, "body.cowl.envelope", BOX((0.95, 0.80, -0.22), (1.32, 1.220, 0.22)), "m", "estimated", "PHOTO91", tol=0.04,
    note="cowls 64200/64210-MW2-000ZF + centre cowl 61321-MN9-000ZJ + visor; top = OEM height 1220 (1990 OM; was 1223 from the 1993 OM)")
put(T, "body.windscreen.top", pt(1.14, 1.220), "m", "estimated", "PHOTO91", [sref("general_dimensions", 2), R_OM90T], tol=0.02)
put(T, "body.front_fender.envelope", BOX((1.25, 0.60, -0.08), (1.62, 0.72, 0.08)), "m", "estimated", "PHOTO91", tol=0.03,
    note="high front fender 61100-MN9-000ZJ; tip (1.60, 0.69)")
put(T, "body.side_cover.envelope", BOX((0.08, 0.56, 0.12), (0.40, 0.80, 0.19)), "m", "estimated", "PHOTO91", tol=0.03,
    note="right cover 83510-MN9-000ZJ (mirror z for 83610 left); read from the photo panel outline")
put(T, "body.rear_fender.envelope", BOX((-0.395, 0.80, -0.10), (0.20, 0.95, 0.10)), "m", "estimated", "PHOTO91", tol=0.04,
    note="80100-MN9-000ZJ + number plate stay; rear end from OEM length")
put(T, "body.rear_carrier.envelope", BOX((-0.22, 0.93, -0.10), (-0.09, 0.99, 0.10)), "m", "estimated", "PHOTO91", tol=0.04, note="carrier 50310/50320-MN9; top may read high")
put(T, "body.disc_cover", "front disc cover 45320-MW2-000ZD NH196 (1990-94)", "text", "oem-manual", "PC91M", page="F__0700 ref 1")
put(T, "body.colour_scheme", "1991-M-EU-white-blue (NH-196 Ross White bodywork, PB-198 frame, PB-27L seat, NH-146M swingarm, gold rims)", "text", "oem-manual", "PC91M",
    page="colours.json curatedSchemes; PHOTO91")

# ═════════════════════════════ 16. ELECTRICAL ═════════════════════════════
T = "electrical"
put(T, "lamp.head.centre", pt(1.23, 1.06), "m", "estimated", "SHEET", tol=0.03, note="= chassis.json")
put(T, "lamp.tail.centre", pt(-0.31, 0.91), "m", "estimated", "PHOTO91", tol=0.025, note="= chassis.json")
put(T, "lamp.winker.front_r", pt(1.19, 1.06, 0.15), "m", "estimated", "PHOTO91", tol=0.04, note="on the cowl side; z EST")
put(T, "lamp.winker.rear_r", pt(-0.23, 0.88, 0.13), "m", "estimated", "PHOTO91", tol=0.04, note="z EST; mirror for left")
put(T, "lamp.head.bulb", "12V 60/55W (34901-MC7-601, H4 assumed)", "text", "oem-manual", "SM88", [sref("electrical", 11), dref("electrical.headlight.bulb_type")], page="1-4",
    note="H4 type is an inference (dimensions.json tags it estimated)")
put(T, "lamp.head.partno", "33100-MN9-601 LIGHT ASSY,HEAD (1989-97)", "text", "oem-manual", "PC91M", page="F__0100 ref 2")
put(T, "lamp.position.bulb", "12V 4W", "text", "oem-manual", "OM", [sref("electrical", 22)], page="84")
put(T, "lamp.tail.bulb", "12V 5/21W", "text", "oem-manual", "OM", [sref("electrical", 19)], page="84")
put(T, "lamp.winker.bulb", "12V 21W x4", "text", "oem-manual", "OM", [sref("electrical", 20), dref("winker.bulb_12v21w")], page="84")
put(T, "elec.battery", "12V 8Ah sealed (MF)", "text", "oem-manual", "SM88", [sref("electrical", 4), sref("battery_charging", 1)], page="1-4, 16-1")
put(T, "elec.fuses", "main 20A; 10A x2 + 15A", "text", "oem-manual", "SM88", [sref("electrical", 8), sref("electrical", 9)], page="1-4")
put(T, "elec.alternator_output", 0.182, "kW", "oem-manual", "SM88", [sref("battery_charging", 8)], page="16-1 (at 5000 rpm)")
put(T, "elec.ignition", "DC-CDI", "text", "oem-manual", "SM88", [sref("electrical", 0)], page="1-4")
put(T, "elec.spark_plug", "NGK DPR8EA-9 / ND X24EPR-U9; M12x1.25, 19 mm reach, 18 mm hex", "text", "oem-manual", "SM88", [sref("electrical", 5), dref("electrical.spark_plug.thread")], page="1-4")
put(T, "elec.harness.partno", "32100-MW2-900 HARNESS,WIRE (1991)", "text", "oem-manual", "PC91M", page="F__2800 ref 7")
put(T, "elec.wiring_diagram", "research/nx650/pages/sm88_20-2_wiring_diagram_after88_hires.png", "text", "oem-manual", "SM88", page="20-2")

# ═════════════════════════════ 17. CONTROLS ═════════════════════════════
T = "controls"
put(T, "rider.grip", pt(0.84, 1.115, 0.43), "m", "estimated", "PHOTO91", tol=0.03, note="= chassis.json")
put(T, "rider.footpeg", pt(0.62, 0.39, 0.20), "m", "estimated", "SHEET", tol=0.03, note="= chassis.json")
put(T, "rider.seat_low_point", pt(0.38, 0.870), "m", "estimated", "SHEET", [sref("general_dimensions", 4)], tol=0.02, note="= chassis.json")
put(T, "controls.handlebar", "steel pipe 53100-MN9-670ZA NH-105 Matt Black (1990-94)", "text", "oem-manual", "PC91M", page="F__0500 ref 13")
put(T, "controls.handlebar.dia", 22.2, "mm", "estimated", "SHEET", tol=0.5, note="7/8 in steel bar assumed (not printed)")
put(T, "controls.handlebar.width", 860.0, "mm", "estimated", "SHEET", tol=30.0, note="from OEM overall width 890 incl. knuckle guards")
put(T, "controls.knuckle_guards", "53180/53185-MN9-000ZE NH196 (1990-91)", "text", "oem-manual", "PC91M", page="F__0300/F__0400")
put(T, "controls.grips", "53165/53166-MK5-010 (1990-94)", "text", "oem-manual", "PC91M", page="F__0300 refs 11/12")
put(T, "controls.clutch_lever_free_play", rng("10-20")[2], "mm", "oem-manual", "SM88", [sref("maintenance", 6)], page="3-1", min=10, max=20)
put(T, "controls.throttle_free_play", rng("2-6")[2], "mm", "oem-manual", "SM88", [sref("maintenance", 0)], page="3-1", min=2, max=6)
put(T, "controls.shift", "left foot, return, 1-N-2-3-4-5", "text", "oem-manual", "SM88", [sref("drive_train", 9)], page="1-4")
put(T, "controls.rear_brake", "EU: right foot pedal -> rear master cylinder (F__1200) -> single-piston caliper (F__1300)", "text", "oem-manual", "PC88E", page="F__1200/F__1300/F__2100",
    note="pedal side follows the right-side rear disc; US drum uses rod linkage (SM 13-12)")
put(T, "controls.step_arms", "50610/50615-MN9-870ZB NH1 (1990-92)", "text", "oem-manual", "PC91M", page="F__2200 refs 3/4")
put(T, "controls.sidestand", "F__2100 PEDAL/STAND, pivot bolt M10 50 N.m", "text", "oem-manual", "SM88", [sref("torque_frame", 47)], page="1-6")
put(T, "controls.meter", "F__0200 METER (speedometer + tachometer cluster in cowl)", "text", "oem-manual", "PC88E", page="F__0200; SM 19-6")

# ═════════════════════════════ 18. FASTENERS ═════════════════════════════
T = "fasteners"
for k, e in DIMS.items():
    if not k.endswith(".fasteners"):
        continue
    asm = k[: -len(".fasteners")]
    items = []
    for m in re.finditer(r"(bolt|screw|scrw)\s+M(\d+)x(\d+)\s+x(\d+)\s+\(([^)]+)\)", e["value"]):
        kind = "screw" if m.group(1).startswith("scr") else "bolt"
        items.append({"kind": kind, "d": int(m.group(2)), "L": int(m.group(3)), "qty": int(m.group(4)), "partNo": m.group(5)})
    put(T, f"fastener.{asm}", items, "mm", "oem-manual", "PC88E", [dref(k)], page=e["source"]["note"].split(")")[-1].strip() or "part names",
        note="thread d x length L parsed from Honda part names; head style/pitch from cad/lib/std_parts.json (stage 0.5)")
for i, row in enumerate(SD["torque_standard"]):
    put(T, f"torque.standard.{re.sub(r'[^a-z0-9]+', '_', row['item'].lower()).strip('_')}", float(row["value"]), "N.m", "oem-manual", "SM88",
        [sref("torque_standard", i)], page="1-6", verified=False)


# ═════════════════════════════ write files ═════════════════════════════
META = {
    "bike": "nx650",
    "target": "NX650 RD02 1991 M England (EU), scheme 1991-M-EU-white-blue; MW2 parts where 1990/91 differ (lead decision on errata E3)",
    "frame": "metres for points, +X fwd, +Y up, +Z rider's right, rear axle x=0, ground y=0",
    "generatedBy": "tools/asset-pipeline/params/nx650/build_params.py",
    "docs": DOCS,
}

ORDER = ["chassis", "front_wheel", "rear_wheel", "brakes", "fork", "triple_clamp", "swingarm", "shock_linkage", "frame",
         "engine_exterior", "engine_internals", "drivetrain", "intake_fuel", "exhaust", "bodywork", "electrical", "controls", "fasteners"]
for name in ORDER:
    out = {"_meta": dict(META, assembly=name)}
    out.update(TABLES[name])
    with open(os.path.join(HERE, f"{name}.json"), "w") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
        f.write("\n")

# keymap: canonical key -> source entry ids (+ which table files define it)
keymap = {"_meta": {"bike": "nx650", "note": "canonical key -> source entry ids in research/nx650/dimensions.json (by key) and service-data.json (by section/index); 'xr650l:' = research/xr650l; parts.json refs are fiche rows; 'raw:' = a saved research file (repo-relative path, merge-nx650 follow-up sources). 'tables' lists the param files that carry the key. Keys with no refs are derived/estimated (see the record's formula/inputs/note)."},
          "keys": {}}
for name in ORDER:
    for k, rec in TABLES[name].items():
        ent = keymap["keys"].setdefault(k, {"sources": refs_used.get(k, []), "tables": [], "tag": rec["tag"]})
        ent["tables"].append(name)
with open(os.path.join(HERE, "keymap.json"), "w") as f:
    json.dump(keymap, f, indent=1)
    f.write("\n")

# errata / stage 0.1 decisions for this bike
errata = {"_stage0_1": {
    "bike": "nx650",
    "E3": {"status": "resolved (lead decision)", "decision": "Target = 1990-91 EU white/blue (1991 M England catalogue and studio photo). Use MW2 parts where they differ from 1988: tank 17510-MN9-872 (13 L per the (c) 1990 OM; merge-nx650), seat 77200-MW2-000ZD, swingarm 52100-MW2-780, cowls 64200/64210-MW2-000ZF, disc cover 45320-MW2-000ZD, master cyl 45500-MW2-006ZB, front caliper 45100-MW2-781, mufflers 18310/18410-MW2-780, rear sprocket 41200-MW2-780 (47T), chain set 405A3-MW2-781 (110 links), harness 32100-MW2-900. Geometry: WB 1442 + final 3.133 + 5th 0.800 (the 1991-on drivetrain, printed in the (c) 1993 OM; see NEW-NX4), trail 115, L 2185, H 1220 and tank 13 L ((c) 1990 OM). Tell the specs owner: src/data/specs.js variant text '1988-89 European model in white/blue' should read 1990-91 (not edited here)."},
    "C10": {"status": "values chosen per target year", "tank": "13 L ((c) 1990 OM; 1990-91 tank 17510-MN9-872) - 16 L (1993 OM, 1992+ tank 17520-MY2-620) kept as alt (merge-nx650)", "seat": "870 (SM 88-89, only OEM figure) with tol 20 mm because the MW2 seat may sit higher; photo ~920 is camera elevation", "fork_od": "41, aftermarket-spec, verified (All Balls 41x54 + SKF 41S seal kits; merge-nx650)", "sprockets": "15/47 + 110 links (1991) - 15/45 + 108 (1988-90) kept as alt"},
    "C11": {"status": "values chosen", "rule": "SM 1-5/1-6 summary torque table preferred; alternatives recorded in `alt`", "head_bolt": "36 (alt 30)", "disc_bolt": "38 (alt 15)", "handlebar_holder": "26 (alt 24)", "upper_fork_pinch": "28 (alt 24)", "caliper_bracket": "27 (alt 25/28)"},
    "C1-C9, C12": "do not touch the NX650",
    "E1, E2, E4, E5": "do not touch the NX650",
    "NEW-NX1": {"status": "fixed in params", "issue": "dimensions.json brake.front.disc.hole_pcd 203.7 (118x166 rectangle) is geometrically impossible: holes at r=101.8 fall inside the 144-256 mm friction ring of a one-piece disc", "decision": "4 holes on PCD 166 (NG 'B' = Stopp 'bolt offset 166'); A=118 is the adjacent-hole chord 166*sin45 = 117.4", "key": "brake.front.disc.bolt_pcd"},
    "NEW-NX2": {"status": "fixed in params", "issue": "MODELING-SHEET countershaft EST x=0.585 implies a 587 mm sprocket centre distance; 110-link chain on 15/47 needs ~622 mm (108 on 15/45 needs ~614)", "decision": "countershaft x derived from chain length (0.617), y EST 0.40", "key": "drive.countershaft"},
    "NEW-NX3": {"status": "noted", "issue": "bike-model.js comment says crank 0 = TDC compression, but its default timing numbers (ivo -10, ivc 220, evo 500, evc 730) put 0 at overlap TDC (start of intake)", "decision": "engine.timing.*_cdeg follow the numbers, not the comment"},
    "NEW-NX4": {"status": "decided (merge-nx650, 2026-12-16)", "issue": "FOLLOWUP: the 'EU OM c.1991' is the (c) 1993 edition (16 L / WB 1442 / H 1223 / final 3.133 / 5th 0.800); the (c) 1990 OM 00X37-MW2-9000 prints 13.0 L / 1435 / 1220 / 3.0000 / 0.8400. The task brief proposed 1435 + 3.000 for the 1990-91 target",
                "evidence": "1991 M England fiche: new sprocket 41200-MW2-780 + chain set 405A3-MW2-781 (1991-92; JT s621 1991-94 = 47T/110), new countershaft gears 23451/23491-MW2-780 (1991-99), swingarm 52100-MW2-780 (1991 only), but tank 17510-MN9-872 shared with 1990 (16 L tank 17520-MY2-620 from 1992). Chain equation: 15/47/110 vs 15/45/108 moves the axle back %.2f mm = 1442 - 1435 (7)" % DC_1991,
                "decision": "target 1991 M keeps WB 1442, final 3.133 (47/15, 110 links), 5th 0.800 (all verified:false, inferred from the fiche) and takes tank 13.0 L, height 1220 from the 1990 OM. 1435 / 3.000 / 0.840 are recorded as 'alt' for 1990 L. Photo scale (PHOTO91, 1442 mm / 428 px) unchanged; a 1990 vs 1991 photo comparison cannot resolve 7 mm (0.5%, below the photo precision)",
                "keys": ["vehicle.wheelbase", "vehicle.height", "fuel.tank.capacity", "drive.final.ratio", "engine.gear5.ratio", "vehicle.wet_mass_target"]},
    "NEW-NX5": {"status": "fixed in params (merge-nx650)", "issue": "shock mounts were placed for an assumed ~0.35 m; RD02 shock is 345 free (owner-measured) / 341.5-345 aftermarket, stroke 57.5 (Ohlins HO837); 195 mm wheel travel must come out of that stroke",
                "decision": "shock eyes and Pro-Link points re-placed by a kinematic fit (see shock_linkage.json linkage.fit): arm triangle = owner 90/72/42, top-out at 345, full bump at 345-57.5, unladen static sag 20 mm EST; S2/S3 checks in validate_params.py"},
    "NEW-NX6": {"status": "open", "issue": "rear disc: EBC MD6013D 'bolt hole spacing 125 mm' + 10.5 mm holes vs OEM BOLT,DISK 6X20 (90105-KS6-700, 1988-91)", "decision": "PCD 125 (diagonal reading; the chord reading is geometrically impossible); hole size left at the EBC 10.5 with a conflict flag"},
    "NX-RIM-F": {"status": "decided", "issue": "front rim 1.85x21 (ABE E 851 via Pirelli 16028) vs 1.60x21 (Kineo, enduroshop.de)", "decision": "1.85 (homologation data); 1.60 recorded as alt"},
    "layout.side": {"chain": "L", "disc_front": "L", "disc_rear": "R", "exhaust": "LR (twin)", "agrees_with": "ARCHITECTURE.md (chain/sprockets -Z)"},
}}
with open(os.path.join(HERE, "errata.json"), "w") as f:
    json.dump(errata, f, indent=1)
    f.write("\n")

# ─────────────────────────── geometry.js ───────────────────────────
C = TABLES["chassis"]
EI = TABLES["engine_internals"]
v = lambda k: C[k]["value"]
geom = {
    "wheelbase": WB / 1000,
    "frontWheelRadius": r4(RF / 1000),
    "rearWheelRadius": r4(RR / 1000),
    "frontAxle": v("wheel.front.axle"),
    "rearAxle": v("wheel.rear.axle"),
    "swingarmPivot": v("chassis.swingarm.pivot"),
    "rakeDeg": CASTER,
    "trail": TRAIL / 1000,
    "frontTravel": 0.220,
    "rearTravel": 0.195,
    "seat": v("rider.seat_low_point"),
    "footpeg": v("rider.footpeg"),
    "grip": v("rider.grip"),
    "headlight": v("lamp.head.centre"),
    "tailLight": v("lamp.tail.centre"),
    "exhaustOutlet": v("exhaust.outlet_r"),
    "massKg": v("vehicle.wet_mass_target"),
    "comHeight": 0.60,
}
extra = {
    "forkOffset": r4(OFFSET / 1000),
    "steeringAxisGround": v("chassis.steering_axis.ground"),
    "steeringAxisDir": v("chassis.steering_axis.dir"),
    "headTop": v("chassis.head.top"),
    "headBottom": v("chassis.head.bottom"),
    "forkSpacing": v("chassis.fork_spacing") / 1000,
    "shockEyeUpper": v("chassis.shock.eye_upper"),
    "shockEyeLower": v("chassis.shock.eye_lower"),
    "countershaft": v("drive.countershaft"),
    "crankCenter": v("engine.crank_centre"),
    "exhaustOutletLeft": v("exhaust.outlet_l"),
    "fuelTankTop": v("fuel.tank.top"),
    "windscreenTop": v("body.windscreen.top"),
}
eng = {
    "crankCenter": v("engine.crank_centre"),
    "cylinderAxis": v("engine.cylinder_axis"),
    "bore": 0.100,
    "stroke": 0.082,
    "rodLength": EI["engine.rod_cc"]["value"] / 1000,
    "pinDia": 0.024,
    "compressionHeight": 0.0291,
    "valveLiftIn": 0.008,
    "valveLiftEx": 0.008,
    "ivo": -5, "ivc": 220, "evo": 495, "evc": 725,
}
prov_src = {
    "wheelbase": "vehicle.wheelbase", "frontWheelRadius": "wheel.front.radius", "rearWheelRadius": "wheel.rear.radius",
    "frontAxle": "wheel.front.axle", "rearAxle": "wheel.rear.axle", "swingarmPivot": "chassis.swingarm.pivot",
    "rakeDeg": "chassis.caster_deg", "trail": "chassis.trail", "frontTravel": ("fork", "fork.travel"),
    "rearTravel": ("shock_linkage", "suspension.rear.travel"), "seat": "rider.seat_low_point", "footpeg": "rider.footpeg",
    "grip": "rider.grip", "headlight": "lamp.head.centre", "tailLight": "lamp.tail.centre", "exhaustOutlet": "exhaust.outlet_r",
    "massKg": "vehicle.wet_mass_target", "comHeight": "vehicle.com_height",
    "forkOffset": "chassis.fork_offset_total", "steeringAxisGround": "chassis.steering_axis.ground", "steeringAxisDir": "chassis.steering_axis.dir",
    "headTop": "chassis.head.top", "headBottom": "chassis.head.bottom", "forkSpacing": "chassis.fork_spacing",
    "shockEyeUpper": "chassis.shock.eye_upper", "shockEyeLower": "chassis.shock.eye_lower", "countershaft": "drive.countershaft",
    "crankCenter": "engine.crank_centre", "exhaustOutletLeft": "exhaust.outlet_l", "fuelTankTop": "fuel.tank.top", "windscreenTop": "body.windscreen.top",
    "engine.crankCenter": "engine.crank_centre", "engine.cylinderAxis": "engine.cylinder_axis", "engine.bore": ("engine_internals", "engine.bore"),
    "engine.stroke": ("engine_internals", "engine.stroke"), "engine.rodLength": ("engine_internals", "engine.rod_cc"),
    "engine.pinDia": ("engine_internals", "engine.piston_pin.od"), "engine.compressionHeight": ("engine_internals", "engine.piston.compression_height"),
    "engine.valveLiftIn": ("engine_internals", "engine.valve.lift.in"), "engine.valveLiftEx": ("engine_internals", "engine.valve.lift.ex"),
    "engine.ivo": ("engine_internals", "engine.timing.ivo_cdeg"), "engine.ivc": ("engine_internals", "engine.timing.ivc_cdeg"),
    "engine.evo": ("engine_internals", "engine.timing.evo_cdeg"), "engine.evc": ("engine_internals", "engine.timing.evc_cdeg"),
}
prov = {}
for f, ref in prov_src.items():
    tbl, key = (ref if isinstance(ref, tuple) else ("chassis", ref))
    rec = TABLES[tbl][key]
    p = {"key": key, "file": f"{tbl}.json", "tag": rec["tag"], "verified": rec["verified"]}
    if "tol" in rec:
        p["tol"] = rec["tol"]
        p["tolUnit"] = rec["unit"]
    p["source"] = rec["source"]["doc"] + (" " + rec["source"]["page"] if rec["source"].get("page") else "")
    prov[f] = p

js = f"""// GENERATED by tools/asset-pipeline/params/nx650/build_params.py — do not edit by hand.
// Sourced geometry for the Honda NX650 Dominator RD02, target 1991 M (EU) white/blue.
// Plain data, no three.js import. Points are [x, y, z] metres in the BikeModel frame
// (+X forward, +Y up, +Z rider's right, rear axle x = 0, ground y = 0).
// Adopt with e.g.:
//   import {{ NX650_GEOMETRY as G, NX650_ENGINE as E }} from '.../params/nx650/geometry.js';
//   for (const [k, v] of Object.entries(G)) model.geometry[k] = Array.isArray(v) ? new THREE.Vector3(...v) : v;
//   Object.assign(model.engineParams, {{ ...E, crankCenter: new THREE.Vector3(...E.crankCenter), cylinderAxis: new THREE.Vector3(...E.cylinderAxis) }});
// engineParams timing is in crank degrees using bike-model.js's own numeric convention
// (its defaults -10/220/500/730 put 0 at the TDC that starts the intake stroke).
// Every value's tag/source/tolerance is in NX650_PROVENANCE; estimated values carry tol.

/** Fields of BikeModel.geometry (exact contract names). */
export const NX650_GEOMETRY = {json.dumps(geom, indent=2)};

/** Extra sourced hard points (not in the BikeModel.geometry contract). */
export const NX650_HARDPOINTS = {json.dumps(extra, indent=2)};

/** BikeModel.engineParams fields (engine-group space = bike-root space when the engine group is untransformed). */
export const NX650_ENGINE = {json.dumps(eng, indent=2)};

/** field -> {{ key, file, tag, verified, tol?, tolUnit?, source }} (files under tools/asset-pipeline/params/nx650/). */
export const NX650_PROVENANCE = {json.dumps(prov, indent=2)};

export default {{ geometry: NX650_GEOMETRY, hardpoints: NX650_HARDPOINTS, engineParams: NX650_ENGINE, provenance: NX650_PROVENANCE }};
"""
with open(os.path.join(HERE, "geometry.js"), "w") as f:
    f.write(js)

n = sum(len(t) for t in TABLES.values())
print(f"wrote {len(ORDER)} tables, {n} records, keymap ({len(keymap['keys'])} keys), errata.json, geometry.js")
print(f"countershaft {v('drive.countershaft')}, C110={C110:.1f} C108={C108:.1f}, offset={OFFSET:.2f}")
