"""verify-colibri_puch: apply the adversarial-verification marks and corrections.

Run:  python3 -I _scripts/verify_update.py <family_dir>
Idempotent: every change is keyed and re-applying it leaves the files unchanged.
Reads only the project JSON files (no downloaded file is opened here).
"""
import json
import os
import re
import sys

D = sys.argv[1] if len(sys.argv) > 1 else "."
TAG = "verify-colibri_puch 2026-12-17"


def load(n):
    with open(os.path.join(D, n), encoding="utf-8") as f:
        return json.load(f)


def save(n, obj):
    with open(os.path.join(D, n), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
        f.write("\n")


def mark(row, status, note):
    row["verification"] = {"by": TAG, "status": status, "note": note}


# ---------------------------------------------------------------- service-data
s = load("service-data.json")
M = s["members"]


def rows(member, key, doc=None):
    return [r for r in M[member] if r["key"] == key and (doc is None or r["src"].get("doc") == doc)]


# re-read by eye in this pass (status 'verified')
VERIFIED = {
    "OM1965": "re-read on pages/om1965_tech_viewerp010-015.jpg",
    "LF-VS50": "re-read on pages/vs50_ms50_leaflet_spec_p6.jpg",
    "LF-COL50-EN": "re-read on pages/colibri50ccm_en_leaflet_spec_p2.jpg",
    "LF-SG250-EN": "re-read on pages/sg250_en_leaflet_spec_p2.jpg",
    "LF-SG-YU": "re-read on pages/sg_sga_sgs_sgsa_yu_leaflet_spec_p6.jpg",
    "LF-SV175-EN": "re-read on pages/sv175_en_leaflet_spec_p2.jpg",
    "LF-RL125": "re-read on pages/puch_rl_rla125_leaflet_tech_p8.jpg (Steyr-Daimler-Puch, Werk Freilassing print 34.536/150/II.56: a Puch document, not a Tomos one)",
    "OM-PUCH-ROLLER": "re-read on pages/puch_roller_sr150_manual_tech_viewerp009-012.jpg (Puch manual)",
    "LF-AOS": "re-read on pages/colibri_a_os_leaflet_p1.jpg / colibri_a_on_leaflet_p2.jpg",
    "TMS": "re-read in the museum book text (research/tomos/raw/dlib/brovinsky-2015-motorcycles-from-koper.text, Appendix Tables 1-2)",
    "CAT61-EN": "re-read on the viewer page image (raw/dvotaktol/pages/...-en/page/NNN.jpg)",
    "CAT72-T12": "re-read on pdf pages rendered at 150 dpi (raw/obnovi/verify/v-083.jpg, v-087.jpg)",
}
CHECKED_KEYS = {  # (member, key, doc) actually compared against the page in this pass
    ("colibri_vs50", k, "LF-VS50") for k in (
        "engine.bore", "engine.stroke", "engine.displacement", "engine.compression_ratio",
        "ignition.timing_btdc", "fuel.mix", "carb.model", "gearbox.speeds", "drive.primary.teeth",
        "gearbox.ratio.1", "gearbox.ratio.2", "drive.final.teeth", "perf.speed_in_gear",
        "electrical.generator", "brake.drum_dia", "brake.lining_width", "fuel.tank", "perf.power",
        "mass.with_fuel", "mass.gross_permissible", "ignition.plug", "engine.type", "clutch.type",
        "drive.primary.ratio", "drive.final.ratio", "drive.overall.1", "drive.overall.2", "drive.chain",
        "electrical.headlamp_reflector", "electrical.headlamp_bulb", "perf.consumption", "perf.climb")
}
CHECKED_KEYS.add(("colibri_01_04", "carb.main_jet", "CAT61-EN"))
CHECKED_KEYS |= {("colibri_01_04", k, "LF-COL50-EN") for k in (
    "engine.compression_ratio", "perf.power", "mass.dry", "mass.operating", "mass.axle_load_permissible",
    "electrical.tail_bulb", "variants")}
for m in ("colibri_01_04", "colibri_11_12", "colibri_t03", "colibri_t12"):
    for k in ("engine.compression_ratio", "perf.power", "perf.vmax", "drive.overall.1", "drive.overall.2",
              "drive.overall.3", "oil.gearbox", "mass.dry", "mass.gross_permissible", "ignition.timing_btdc",
              "fuel.mix", "carb.model", "electrical.generator", "electrical.headlamp_reflector",
              "electrical.headlamp_bulb", "electrical.tail_bulb", "ignition.plug", "suspension.front.travel",
              "suspension.rear.travel", "brake.drum_dia", "brake.lining_width", "wheel.tyre", "wheel.spoke",
              "fuel.tank", "perf.climb", "perf.consumption", "starter.pedal_crank", "gearbox.speeds"):
        CHECKED_KEYS.add((m, k, "OM1965"))
CHECKED_KEYS |= {("puch_sg_250", k, d) for k in (
    "engine.type", "engine.bore", "engine.stroke", "engine.compression_ratio", "perf.power", "perf.torque",
    "carb.model", "drive.primary", "gearbox.speeds", "drive.overall", "electrical.generator", "ignition.plug",
    "ignition.timing_btdc", "wheel.tyre", "wheel.tyre_pressure", "chassis", "mass.ready", "mass.dry",
    "mass.gross_permissible", "fuel.tank", "oil.tank", "oil.gearbox", "oil.fork_per_leg", "oil.shock_per_leg",
    "perf.consumption", "perf.vmax", "variant.sgs", "variant.sga") for d in ("LF-SG250-EN", "LF-SG-YU")}
CHECKED_KEYS |= {("puch_sg_250", k, "PUCH-PROG-1956") for k in ("suspension.travel", "variant.puch1956")}
CHECKED_KEYS |= {("puch_sg_250", "engine.displacement", "TMS")}
for r in M["puch_sv_175"]:
    CHECKED_KEYS.add(("puch_sv_175", r["key"], r["src"].get("doc")))
for r in M["puch_rl_125_galeb"]:
    CHECKED_KEYS.add(("puch_rl_125_galeb", r["key"], r["src"].get("doc")))
for r in M["puch_sr_150_galeb"]:
    CHECKED_KEYS.add(("puch_sr_150_galeb", r["key"], r["src"].get("doc")))
for m in ("colibri_a_os", "colibri_t11", "colibri_t13", "colibri_scooter"):
    for r in M[m]:
        if r["src"].get("doc") in ("LF-AOS", "TMS"):
            CHECKED_KEYS.add((m, r["key"], r["src"].get("doc")))
for k in ("engine.type", "engine.bore", "engine.stroke", "engine.displacement", "perf.power", "ignition",
          "mass.dry", "fuel.tank", "perf.consumption", "perf.vmax"):
    CHECKED_KEYS.add(("norton_tn750_fastback", k, "TMS"))
for k in ("engine.compression_ratio", "carb.model", "gearbox"):
    CHECKED_KEYS.add(("norton_tn750_fastback", k, "WIKI-COMMANDO"))
for m, k, d in [("colibri_vs50", "perf.power", "TMS"), ("colibri_vs50", "perf.vmax", "TMS"),
                ("colibri_01_04", "perf.vmax", "TMS"), ("colibri_11_12", "perf.power", "TMS"),
                ("colibri_t12", "perf.power", "TMS"), ("colibri_t12", "fuel.tank", "TMS"),
                ("colibri_t03", "fuel.tank", "TMS"),
                ("colibri_01_04", "drive.sprocket.rear.teeth", "CAT61-EN"), ("colibri_01_04", "drive.chain.links", "CAT61-EN"),
                ("colibri_11_12", "drive.sprocket.rear.teeth", "CAT61-EN"), ("colibri_11_12", "drive.chain.links", "CAT61-EN"),
                ("colibri_t03", "drive.sprocket.rear.teeth", "CAT61-EN"), ("colibri_t12", "engine.head", "CAT61-EN"),
                ("colibri_t12", "drive.sprocket.rear.teeth", "CAT72-T12"), ("colibri_t12", "drive.chain", "CAT72-T12"),
                ("colibri_t12", "wheel.bearing", "CAT72-T12"), ("colibri_t12", "wheel.spokes", "CAT72-T12"),
                ("colibri_t12", "wheel.tyre", "CAT72-T12"), ("colibri_vs50", "engine.lineage", "PUCH-PROG-1956"),
                ("puch_sv_175", "variant.svs", "PUCH-PROG-1956")]:
    CHECKED_KEYS.add((m, k, d))

n_ver = 0
for m, lst in M.items():
    for r in lst:
        d = r["src"].get("doc")
        if (m, r["key"], d) in CHECKED_KEYS and "verification" not in r:
            mark(r, "verified", VERIFIED.get(d, "re-read") + ": value and quote match")
            n_ver += 1

# --- corrections -------------------------------------------------------------
# C1: T03 TMS mass is 'with fuel', not dry; T 03 and T 13 are separate TMS columns
for r in M["colibri_t03"]:
    if r["src"].get("doc") == "TMS" and r["key"] in ("mass.dry", "mass.with_fuel"):
        r["key"] = "mass.with_fuel"
        r["src"]["page"] = "Table 2, column 'Colibri T 03' (1963, 1965; 1969*, 1970*)"
        r["src"]["quote"] = "43 (with fuel)"
        mark(r, "corrected", "key was mass.dry; TMS Table 2 prints 'Weight (kg) 43 (with fuel)' for T 03 (and for T 13, a separate column)")
    if r["src"].get("doc") == "TMS" and r["key"] == "fuel.tank":
        r["src"]["page"] = "Table 2, column 'Colibri T 03'"
for r in M["colibri_t13"]:
    if r["src"].get("doc") == "TMS":
        r["src"]["page"] = "Table 2, column 'Colibri T 13' (1963; 1965*, 1969*, 1970*)"
        if r["key"] == "mass":
            r["key"] = "mass.with_fuel"
            r["src"]["quote"] = "43 (with fuel)"
            mark(r, "corrected", "TMS prints '43 (with fuel)'; key made explicit")

# C2: T03 compression ratio - CAT61 fits the T03 with the same 'epsilon 1:8' head as the T12
for r in rows("colibri_t03", "engine.compression_ratio", "OM1965"):
    r["confidence"] = "medium"
    r["note"] = ("OM1965 groups T03 with 03/12 (6.5:1), but CAT61-EN 1 MP-20 (viewer 23) lists cylinder head "
                 "203.015 'without decompressor - epsilon 1:8' for T03 AND T12 (qty 1/1), and head 201.102 for 03/12. "
                 "The T03 may have the high-compression head; unresolved")
    mark(r, "verified", "value matches OM1965 p.9; conflict with CAT61 head 203.015 added")
if not rows("colibri_t03", "engine.head"):
    M["colibri_t03"].append({
        "key": "engine.head", "v": "203.015 cylinder head without decompressor, 'epsilon 1:8' (T03/T12 columns)",
        "unit": None, "src": {"doc": "CAT61-EN", "page": "1 MP-20 (viewer 23)",
                              "quote": "18 203.015 Cylinder head - without decompressor - ε 1:8 ... - | - | 1 | 1"},
        "tag": "oem-manual", "verified": True, "confidence": "high",
        "verification": {"by": TAG, "status": "added", "note": "read on viewer page 23"}})

# C3: SR 150 main jet - bracket convention is not stated in the carburettor block
for r in rows("puch_sr_150_galeb", "carb.model"):
    r["v"] = ("Bing 1/22 single-slide; main jet printed '80 (85)' - which figure is the SR 150 is not stated in the "
              "carburettor block (elsewhere on the same page brackets = SR[A] 125, which would make SR 150 = 80 / SR 125 = 85); "
              "needle jet 2.64; needle normal, 4th notch from top; Mischeinsatz 3; idle jet 45; idle air screw 3/4 turn open")
    r["src"]["quote"] = "Einschiebervergaser Bing 1/22; Hauptdüse 80 (85); Nadeldüse 2,64; Nadelposition 4. Raste von oben; Mischeinsatz 3; Leerlaufdüse 45; Leerlaufluftschraube 3/4 Umdrehungen offen"
    r["confidence"] = "medium"
    r["note"] = "main-jet assignment per model is ambiguous; do not use 85 as the SR 150 jet without the repair manual"
    mark(r, "corrected", "earlier value read the bracket as SR 150 = 85 / SR 125 = 80, the opposite of the page's own bracket convention; now kept as printed and flagged ambiguous")

# C4: Puch 1956 programme: MS 50 L and RL/RLA 125 text is on viewer page 4 (page 5 = 175 SV/SVS)
for r in rows("colibri_vs50", "engine.lineage", "PUCH-PROG-1956"):
    r["src"]["page"] = 4
    r["src"]["quote"] = ("MS 50 L: 2-Ganggetriebe mit Drehgriffschaltung. Verbrauch 1,5 l/100 km (bei 40 km/h) ... 17 W Lichtanlage, "
                         "Preßstahlrahmen ... große Reifen (23-2,25\") ... rückwärts Schwinggabel ... Tankinhalt 4,6 l")
    r["note"] = "Puch (Steyr-Daimler-Puch, Werk Freilassing) market text for the parent model, not a Tomos document"
    mark(r, "corrected", "page was 5; MS 50 L block is on viewer page 4 (page 5 shows 175 SV / SVS)")
for r in rows("puch_rl_125_galeb", "colour", "PUCH-PROG-1956"):
    r["src"]["page"] = 4
    r["note"] = "Puch (DE-market) colour for the parent RL 125; Tomos-built Galeb colours not found"
    mark(r, "corrected", "page was 5; RL-RLA 125 block is on viewer page 4")
for r in rows("puch_sv_175", "variant.svs", "PUCH-PROG-1956"):
    r["note"] = "Puch 1956 page 5 also prints SV: 10 PS, 92 km/h seated / ~100 km/h prone, 11,7 l tank, lindgrün; SVS: 11,9 PS, 100/110 km/h, red, no intake silencer"

# C5: SG engine type - 'uniflow' is printed by Puch, not by the EN leaflet
for r in rows("puch_sg_250", "engine.type"):
    r["note"] = ("'uniflow' is not in LF-SG250-EN; it is printed in PUCH-PROG-1956 viewer p.6: "
                 "'Doppelkolbenmotor mit Gleichstromspülung mit Frischölschmierung'")

# C6: Norton tyres - TMS gives them too; Wikipedia's 3.00/3.50-19 is the 1968 launch spec only
for r in rows("norton_tn750_fastback", "wheel.tyre"):
    r["src"] = {"doc": "TMS", "page": "Table 1, Tomos Norton TN 750 Fastback (1970)", "quote": "front 19\" x 3\", rear 19\" x 3.5\""}
    r["tag"] = "secondary"
    r["note"] = ("Wikipedia: '3.00 x 19 ribbed front and 350 x 19 block rear' at launch, 'After the 1969 TT ... 360 x 19 front and 410 x 19 rear', "
                 "later 4.10 both ends - a 1970 bike may have the later sizes")
    mark(r, "corrected", "source moved from Wikipedia (launch spec) to TMS Table 1; year applicability note added")
for r in rows("norton_tn750_fastback", "engine.compression_ratio"):
    r["note"] = "Wikipedia: 'raised to 8.9:1'; the final Fastback (MkV) 9.4:1, Combat 10:1"

# C7: Colibri 01-04 variants text completed from the leaflet
for r in rows("colibri_01_04", "variants"):
    r["v"]["03"] = "one colour, electric horn, chromed luggage rack, exhaust muffler underneath, low sports handlebar, black tyres, without mud guards"
    r["v"]["12"] = "many-coloured, electric horn, chromed luggage rack, mud guards, exhaust muffler underneath, low sports handlebar, kick starter, black tyres"
    r["v"]["04"] = "two-coloured, electric horn, chromed luggage rack, mud guards, low sports handlebar, black tyres, exhaust pipe aside"
    r["note"] = "in this leaflet all of 01-04, 11 and 12 are 2-speed (28:10 / 23:16, 58:16 primary, 34:11 final)"
    mark(r, "corrected", "03, 04 and 12 equipment lists were abridged; completed from LF-COL50-EN p.2")

# C8: added rows for values the pass found missing
def add(member, row):
    if not any(x["key"] == row["key"] and x["src"].get("doc") == row["src"]["doc"] for x in M[member]):
        row.setdefault("verification", {"by": TAG, "status": "added", "note": "read in this pass"})
        M[member].append(row)


add("colibri_01_04", {"key": "brake.drum_dia", "v": 90, "unit": "mm",
                      "src": {"doc": "LF-COL50-EN", "page": 2, "quote": "Wheels: equipped with knock-out axle, front wheel with internal brake too, Ø 90 mm."},
                      "tag": "oem-brochure", "verified": True, "confidence": "high",
                      "note": "early 01-04 (c.1958-61) value, same as LF-VS50 '90 mm prečnik doboša'; OM1965 (1965 models) prints 105 mm"})
add("colibri_01_04", {"key": "fuel.tank", "v": 4.6, "unit": "l",
                      "src": {"doc": "LF-COL50-EN", "page": 2, "quote": "Appro. 4,6 l with emergency reserve of fuel."},
                      "tag": "oem-brochure", "verified": True, "confidence": "high"})
add("colibri_01_04", {"key": "engine.bore_stroke", "v": "38 x 43", "unit": "mm",
                      "src": {"doc": "OM1965", "page": "printed 9 (viewer 10)", "quote": "Premer valja 38 mm 38 mm ... Hod bata 43 mm 43 mm ... Gibna prostornina 49 ccm 49 ccm"},
                      "tag": "oem-manual", "verified": True, "confidence": "high", "note": "columns '03 T03, 12' and 'T12'; same in LF-COL50-EN"})
add("colibri_t12", {"key": "fuel.tank", "v": 13, "unit": "l",
                    "src": {"doc": "TMS", "page": "Table 2, column 'Colibri T12' (1965; 1969*, 1970*)", "quote": "kickstarter / horizontally fitted fuel tank 13 l"},
                    "tag": "secondary", "verified": True, "confidence": "low",
                    "note": "conflicts with OM1965 (5,5 l or 8,5 l) and TMS's own 1962/63 T12 column (8,5 l); probably a TMS typo - do not use"})
add("puch_sg_250", {"key": "rider.seat_low_point", "v": 710, "unit": "mm",
                    "src": {"doc": "LF-SG-YU", "page": 6, "quote": "visina sedla 710 mm"},
                    "tag": "oem-brochure", "verified": True, "confidence": "high", "note": "EN leaflet: 735 mm"})
add("puch_sg_250", {"key": "ignition.plug", "v": "2 x Bosch W 225 T", "unit": None,
                    "src": {"doc": "LF-SG-YU", "page": 6, "quote": "svećice: 2 komada BOSCH W 225 T"},
                    "tag": "oem-brochure", "verified": True, "confidence": "high", "note": "EN leaflet: 2 BOSCH W 235 T1"})
add("puch_sg_250", {"key": "oil.shock_per_leg", "v": 80, "unit": "cm3",
                    "src": {"doc": "LF-SG-YU", "page": 6, "quote": "pojačalo opruga: 80 ccm po komadu (amortizersko ulje)"},
                    "tag": "oem-brochure", "verified": True, "confidence": "high", "note": "EN leaflet: 75 ccm"})

# conflicts
NEWC = [
    "Colibri T03 compression: OM1965 groups T03 with 03/12 at 6.5:1, but CAT61 fits head 203.015 'ε 1:8' to T03 and T12 (03/12 get 201.102). [verify-colibri_puch]",
    "Colibri brake drum: LF-VS50 and LF-COL50-EN print 90 mm (c.1957-61); OM1965 prints 105 mm (1965 models). [verify-colibri_puch]",
    "Colibri T12 tank: TMS Table 2 1965 column prints 13 l vs OM1965 5.5 / 8.5 l and TMS 1962/63 column 8.5 l (probable TMS typo). [verify-colibri_puch]",
    "SG 250 plugs: EN leaflet 2 x Bosch W 235 T1 vs YU leaflet 2 x Bosch W 225 T; shock oil 75 vs 80 cc per leg; gross 330 vs 325 kg. [verify-colibri_puch]",
    "SR 150 main jet: OM-PUCH-ROLLER prints 'Hauptdüse 80 (85)' with no model key in that block; the page's bracket convention elsewhere (= SR[A] 125) would make SR 150 = 80. [verify-colibri_puch]",
    "SR 150 displacement: printed 147 ccm (Puch manual, TMS) vs 57 x 57 mm = 145.4 cc computed; RL 125: leaflet 120 ccm vs manual/TMS 121 ccm (52 x 57 = 121.1 cc). [verify-colibri_puch]",
    "SV 175 gearing: overall top 6.46 (EN leaflet) vs primary x final 2.1 x 2.93 = 6.15 - either 4th is not direct (~1.05) or a printed figure is rounded/wrong. [verify-colibri_puch]",
    "Norton tyres: TMS 19x3 / 19x3.5 (= Commando launch spec, Wikipedia); Wikipedia says post-1969 Commandos used 3.60/4.10-19 - 1970 TN 750 fitment unconfirmed. [verify-colibri_puch]",
]
for c in NEWC:
    if c not in s["conflicts"]:
        s["conflicts"].append(c)
s["conflicts"] = [c.replace("Colibri T12 compression: OM1965 8.5:1 vs CAT61 cylinder head 203.015 'ε 1:8'.",
                            "Colibri T12 compression: OM1965 8.5:1 vs CAT61 cylinder head 203.015 'ε 1:8' (same head listed for T03).")
                  for c in s["conflicts"]]

# tuning entries: mark the ones re-checked
for t in s["tuning"]:
    if t.get("ref") == "maxiscoot IP39701":
        t["verification"] = {"by": TAG, "status": "unverifiable", "note": "maxiscoot.com product URL returns HTTP 403 on 2026-12-17; values unconfirmed"}
    if str(t.get("item", "")).startswith("Factory gearing options"):
        t["verification"] = {"by": TAG, "status": "verified", "note": "CAT61 viewer 95 (z=34 / z=31; 94 / 92 rollers) and CAT72 pdf 83 / 87 (z=34/31/35; 200.633 94 / 201.832 92 rollers) re-read"}
    if str(t.get("item", "")).startswith("Factory main jets"):
        t["verification"] = {"by": TAG, "status": "verified", "note": "CAT61 viewer 47: 202.191 Main jet 50, 202.190 Main jet 48 - Spare part"}

nrows = sum(len(v) for v in M.values())
s["counts"]["rows"] = nrows
s["counts"]["verification"] = {
    "by": TAG,
    "rowsMarkedVerified": sum(1 for v in M.values() for r in v if r.get("verification", {}).get("status") == "verified"),
    "rowsCorrected": sum(1 for v in M.values() for r in v if r.get("verification", {}).get("status") == "corrected"),
    "rowsAdded": sum(1 for v in M.values() for r in v if r.get("verification", {}).get("status") == "added"),
}
save("service-data.json", s)

# ---------------------------------------------------------------- dimensions
d = load("dimensions.json")
DM = d["members"]
V = {"OM1965": "re-read on pages/om1965_tech_viewerp012-015.jpg", "LF-VS50": "re-read on pages/vs50_ms50_leaflet_spec_p6.jpg",
     "LF-COL50-EN": "re-read on pages/colibri50ccm_en_leaflet_spec_p2.jpg", "LF-SG250-EN": "re-read on pages/sg250_en_leaflet_spec_p2.jpg",
     "LF-SV175-EN": "re-read on pages/sv175_en_leaflet_spec_p2.jpg", "LF-RL125": "re-read on pages/puch_rl_rla125_leaflet_tech_p8.jpg",
     "OM-PUCH-ROLLER": "re-read on pages/puch_roller_sr150_manual_tech_viewerp011-012.jpg", "TMS": "re-read in TMS Appendix Tables 1-2 text",
     "PUCH-PROG-1956": "re-read on viewer page 6 (SG: Telegabel 120 mm, Federweg 90 mm)", "CAT61-EN": "re-read on catalogue viewer page",
     "CAT72-T12": "re-read on pdf pages 83/87 rendered at 150 dpi"}
for m, ent in DM.items():
    if not isinstance(ent, dict):
        continue
    for k, r in ent.items():
        if not isinstance(r, dict) or "v" not in r or "verification" in r:
            continue
        doc = (r.get("src") or {}).get("doc")
        pg = str((r.get("src") or {}).get("page"))
        if doc == "CAT61-EN" and not any(x in pg for x in ("viewer 95", "viewer 97", "viewer 69", "viewer 23")):
            continue  # CAT61 pages not re-opened in this pass (e.g. viewer 73, 91/93 spoke line)
        if r.get("tag") in ("oem-manual", "oem-brochure") and doc in V and r.get("verified"):
            mark(r, "verified", V[doc] + ": value and quote match")

# rim nominal is an inference, not a printed rim size
for m in ("colibri_01_04", "colibri_t03", "colibri_11_12", "colibri_t12"):
    r = DM[m].get("wheel.rim.nominal")
    if r:
        r["tag"] = "derived"
        r["src"]["page"] = "1 MP-92 (viewer 95, rear wheel ref 7a); front list 1 MP-88/90"
        r["src"]["quote"] = "044.507 Rim protective rubber ribbon 19\" DIN 7815"
        mark(r, "corrected", "tag oem-manual -> derived: no rim size is printed; 19 in is inferred from the rim-tape size (consistent with 23 x 2.25 = 2.25-19)")
    r = DM[m].get("chassis.swingarm.pivot_bolt_length")
    if r:
        r["note"] = "CAT61 1 MP-66: 200.520 195 long for 03/12/T03; 203.139 228 long (footnote a: 'For mopeds with exhaust silencer aside') for 03/T03/T12 - T12 uses only the 228 mm bolt"
        mark(r, "verified", "re-read on viewer page 69")
# SG wheelbase placeholder -> explicit gap
r = DM["puch_sg_250"].get("vehicle.wheelbase")
if r is not None and r.get("v") is None:
    r.update({"unit": "mm", "src": {"doc": None, "page": None, "quote": None}, "tag": "gap", "verified": False, "confidence": None})
    mark(r, "unverifiable", "not printed in LF-SG250-EN p.2, LF-SG-YU p.6, PUCH-PROG-1956 p.6-7 or TMS Table 1 (all re-read); value intentionally null")
DM["puch_sg_250"].setdefault("rider.seat_low_point.yu", {
    "v": 710, "unit": "mm", "src": {"doc": "LF-SG-YU", "page": 6, "quote": "visina sedla 710 mm"},
    "tag": "oem-brochure", "verified": True, "confidence": "high", "note": "EN leaflet 735 mm (rider.seat_low_point)",
    "verification": {"by": TAG, "status": "added", "note": "read on pages/sg_sga_sgs_sgsa_yu_leaflet_spec_p6.jpg"}})
# Norton tyres
for k, val in (("wheel.front.tyre.size", "3.00-19"), ("wheel.rear.tyre.size", "3.50-19")):
    r = DM["norton_tn750_fastback"].get(k)
    if r:
        r["src"] = {"doc": "TMS", "page": "Table 1, Tomos Norton TN 750 Fastback", "quote": "front 19\" x 3\", rear 19\" x 3.5\""}
        r["tag"] = "secondary"
        r["note"] = "Wikipedia: launch spec 3.00/3.50-19; after the 1969 TT 3.60/4.10-19 - 1970 fitment unconfirmed"
        mark(r, "corrected", "source moved from Wikipedia (launch spec) to TMS Table 1")
for k in ("vehicle.wheelbase",):
    r = DM["norton_tn750_fastback"].get(k)
    if r:
        mark(r, "verified", "Wikipedia infobox '56.75 in (1,441 mm)' re-fetched 2026-12-17 (generic Commando, not Fastback-specific)")
r = DM["norton_tn750_fastback"].get("rider.seat_low_point")
if r:
    mark(r, "verified", "Wikipedia infobox '(nominal) 33 - 34 in (838.2 - 863.6 mm)' re-fetched; 851 = midpoint, estimate")
# T13 derived wheelbase
r = DM["colibri_t13"].get("vehicle.wheelbase")
if r:
    r["note"] = "T 13 is not a column in the OM1965 table (03 T03 | 12 | T-12); 1160 assumed from the shared Colibri frame"
    mark(r, "verified", "assumption flagged; value is derived, not printed for T13")
# MS 50 drawing hard points: applicability note
for k, r in DM["colibri_vs50"].items():
    if isinstance(r, dict) and r.get("tag") == "estimated" and (r.get("src") or {}).get("doc") == "LF-VS50":
        APPL = ("measured on the Colibri MS 50 line drawing (single sprung saddle), applied to the VS 50: same pressed-steel frame with "
                "rear swinging fork and strut (strut visible in the drawing), but the seat/tank points differ for VS 50 S")
        if APPL not in (r.get("note") or ""):
            r["note"] = ((r.get("note") or "") + "; " if r.get("note") else "") + APPL
        if "verification" not in r:
            mark(r, "verified", "pixel coordinates re-checked on references/colibri_vs50s_ms50_leaflet_p5.jpg (axles ~ (190,490)/(855,480), tyre ~330-340 px); still an estimate")

cnt = {"verified": 0, "corrected": 0, "added": 0, "unverifiable": 0}
for m, ent in DM.items():
    if isinstance(ent, dict):
        for r in ent.values():
            if isinstance(r, dict) and "verification" in r:
                cnt[r["verification"]["status"]] = cnt.get(r["verification"]["status"], 0) + 1
d["counts"]["values"] = sum(1 for ent in DM.values() if isinstance(ent, dict) for r in ent.values() if isinstance(r, dict) and "v" in r)
d["counts"]["verification"] = dict(by=TAG, **cnt)
save("dimensions.json", d)

# ---------------------------------------------------------------- colours
c = load("colours.json")
for sc in c["schemes"]:
    lab = sc.get("label", "")
    if lab.startswith("Puch MS 50 L 1956") or lab.startswith("Puch RL 125 1956"):
        sc["src"]["page"] = 4
        sc["referenceImages"] = ["references/puch_graz_1956_programme_p4.jpg"]
        sc["applicability"] = "Steyr-Daimler-Puch (Werk Freilassing, DE market) colours of the parent model; NOT evidence of Tomos-built Colibri / Galeb colours"
        sc["verification"] = {"by": TAG, "status": "corrected", "note": "page 5 -> 4 (MS 50 L and RL-RLA 125 are on viewer p.4; p.5 = 175 SV/SVS); colour words 'rot, türkis oder lindgrün' / 'Farbe lindgrün, Laufräder und Reserverad beige' re-read"}
    elif lab.startswith("Puch 250") or lab.startswith("Puch 175"):
        sc["applicability"] = "Steyr-Daimler-Puch DE-market colours of the parent model; Tomos-built colours not documented"
        sc["verification"] = {"by": TAG, "status": "verified", "note": "colour words re-read on viewer p.5 (SV lindgrün, SVS rot) and p.6 (SG schwarz oder türkis, SGA sepia-metalisé)"}
    elif sc.get("member") == "colibri_01_04":
        sc["verification"] = {"by": TAG, "status": "verified", "note": "LF-COL50-EN p.2 confirms variant colour schemes (01/03/11 one colour, 02/04 two-coloured, 12 many-coloured); hex is a by-eye estimate"}
    elif sc.get("member") == "colibri_a_os":
        sc["verification"] = {"by": TAG, "status": "verified", "note": "photo colours checked on pages/colibri_a_os_leaflet_p1.jpg / colibri_a_on_leaflet_p2.jpg (A-OS green, A-ON red); hex estimated"}
    if "approxHex" in json.dumps(sc) and "hexVerified" not in sc:
        sc["hexVerified"] = False
c["counts"]["verification"] = {"by": TAG, "note": "no colour hex can be verified (no paint codes or colour chips exist in any source read); names and page refs checked"}
save("colours.json", c)

# ---------------------------------------------------------------- parts
p = load("parts.json")
A = {a["id"]: a for a in p["assemblies"]}

# P1: CAT72 pdf p.21 (1 MP-4/2, clutch release) re-read on the 150 dpi render: replace OCR rows
P21 = [("1", "032.008", None, "Vzmetna varovalka 6", "Opružni osigurač", True),
       ("2", "200.134", None, "Izklopni vzvod", "Poluga", False),
       ("3", "200.133", None, "Kapa", "Kapa", False),
       ("4", "200.132", None, "Gumi obroček", "Podloška od gume", False),
       ("5", "200.131", None, "Povratna vzmet", "Povratna opruga", False),
       ("6", "200.130", None, "Gumi obroček", "Podloška od gume", False),
       ("7", "200.129", None, "Izklopna gred", "Osovinica", False),
       ("8", "200.136", None, "Vijak", "Vijak", False),
       ("9", "200.137", None, "Naravnalni vijak", "Vijak podešavajući", False),
       ("10", "200.138", None, "Tesnilni obroč", "Zaptivni obruč", False),
       ("11", "201.099", None, "Varovalni zatič", "Čivija", False),
       ("12", "200.127", None, "Nastavna matica", "Navrtka", False),
       ("13", "032.147", None, "Varovalni obroč 45x1,75", "Uskočnik", True),
       ("14", "200.122", None, "Potezni sornik kpl.", "Svornjak vučni kpl.", False),
       ("15", "031.044", "o", "Matica M10x1", "Navrtka", True)]
cl = A["a_cat72_04_clutch"]
if not any(r.get("verification", {}).get("note", "").startswith("p.21 replaced") for r in cl["items"]):
    old = [r for r in cl["items"] if r["src"].get("pdfPage") == 21]
    cl["items"] = [r for r in cl["items"] if r["src"].get("pdfPage") != 21]
    new = []
    for ref, pn, mk, sl, sr, std in P21:
        new.append({"id": f"a_cat72_04_clutch__p021_{pn.replace('.', '')}", "ref": ref, "partNo": pn, "partNoRaw": pn, "mark": mk,
                    "name_sl": sl, "name_sr": sr, "qty": {"colibri_t12": 1, "colibri_t12n": 1}, "applicability": ["colibri_t12"],
                    "isStandardPart": std, "src": {"doc": "TOMOS-CAT-T12-1972-OBNOVI", "pdfPage": 21, "printedPage": "1 MP - 4/2"},
                    "tag": "oem-manual", "transcription": "hand-read from page image (verify-colibri_puch, 150 dpi render)",
                    "verified": True, "flags": ["single 'Kosov/Komada' column on this page: qty applies to T12 and T12-N"],
                    "verification": {"by": TAG, "status": "corrected",
                                     "note": f"p.21 replaced: OCR parse had {len(old)} of 15 rows (refs 2, 8, 9, 14 missing; 7, 11, 12 unresolved; ref 1 qty read as 6; 5 rows without qty; ref 15 without ref no.)"}})
    cl["items"] = new + cl["items"]
    p["verifiedPages"]["TOMOS-CAT-T12-1972-OBNOVI"] = sorted(set(p["verifiedPages"]["TOMOS-CAT-T12-1972-OBNOVI"]) | {21})

# P2: printed square symbol kept inside partNo -> move to mark
for a in p["assemblies"]:
    for r in a["items"]:
        pn = r.get("partNo")
        if pn and pn.endswith("□"):
            r["partNo"] = pn[:-1]
            r["mark"] = ("□ " + (r.get("mark") or "")).strip()
            r.setdefault("verification", {"by": TAG, "status": "corrected", "note": "square symbol moved from partNo to mark"})

# P3: CAT61 complete-wheel descriptions abridged
for r in A["a_cat61_24_rear_wheel_driving_chain"]["items"]:
    if r["partNo"] == "201.061":
        r["oemName"] = "Rear wheel, complete, with parts Ref. No. 1-7, 8-10, 12, 15, 16, 18-28, 30-37 (part 3; 200.821)"
        mark(r, "corrected", "description completed from viewer page 95")
    if r["partNo"] == "201.831":
        r["oemName"] = "Rear wheel, complete, with parts Ref. No. 1-7, 8-10, 12, 15, 16, 18-28, 30-37 (part 3; 201.870)"
        mark(r, "corrected", "description completed from viewer page 95")

# P4: verification marks on the rows compared against the page image in this pass
SAMPLE = {
    ("TOMOS-CAT-1961-EN", 95): "viewer page 95 (1 MP-92) re-read: part no., description and 03/12/T03/T12 qty match",
    ("TOMOS-CAT-1961-EN", 69): "viewer page 69 (1 MP-66) re-read: part no., description and qty match",
    ("TOMOS-CAT-1961-EN", 23): "viewer page 23 (1 MP-20) re-read: part no., description and qty match",
    ("TOMOS-CAT-1961-EN", 25): "viewer page 25 (1 MP-22) re-read: match",
    ("TOMOS-CAT-1961-EN", 91): "viewer page 91 (1 MP-88) re-read: match",
    ("TOMOS-CAT-1961-EN", 47): "viewer page 47 (1 MP-44) re-read (refs 10-26): match",
    ("TOMOS-CAT-T12-1972-OBNOVI", 83): "pdf p.83 (1 MP-19/2) re-read at 150 dpi: match (single qty column applies to T12 and T12-N)",
    ("TOMOS-CAT-T12-1972-OBNOVI", 87): "pdf p.87 (1 MP-19/6) re-read at 150 dpi: match",
}
checked = 0
for a in p["assemblies"]:
    for r in a["items"]:
        src = r["src"]
        pages = src.get("viewerPage") or [src.get("pdfPage")]
        if not isinstance(pages, list):
            pages = [pages]
        for pg in pages:
            key = (src.get("doc"), pg)
            if key in SAMPLE and "verification" not in r:
                if key[0] == "TOMOS-CAT-1961-EN" and pg == 91 and r["ref"] not in ("-", "1", "2", "3", "4", "4a", "(5)", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17"):
                    continue
                if key[0] == "TOMOS-CAT-1961-EN" and pg == 25 and r["partNo"] not in ("202.853", "200.030", "202.395", "200.010"):
                    continue
                if key[0] == "TOMOS-CAT-1961-EN" and pg == 23 and r["ref"] not in ("12", "13", "(13)", "14", "15", "16", "17", "18", "19"):
                    continue
                if key[0] == "TOMOS-CAT-1961-EN" and pg == 95 and r["ref"] in ("24", "25", "26", "27", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39"):
                    continue
                if key[0] == "TOMOS-CAT-1961-EN" and pg == 47 and r["ref"] not in ("10", "11", "(11)", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26"):
                    continue
                mark(r, "verified", SAMPLE[key])
                checked += 1
                break

tot = p["totals"]["TOMOS-CAT-T12-1972-OBNOVI"]
items72 = [r for a in p["assemblies"] if a["catalogue"] == "TOMOS-CAT-T12-1972-OBNOVI" for r in a["items"]]
tot["items"] = len(items72)
tot["verified"] = sum(1 for r in items72 if r["verified"])
tot["withPartNo"] = sum(1 for r in items72 if r.get("partNo"))
p["verification"] = {
    "by": TAG,
    "rowsComparedWithPageImage": sum(1 for a in p["assemblies"] for r in a["items"] if r.get("verification", {}).get("status") in ("verified", "corrected") and "square symbol" not in r["verification"]["note"]),
    "result": ("CAT61-EN hand transcription: 0 wrong part numbers or quantities in the rows compared (2 abridged descriptions completed). "
               "CAT72 hand-verified pages 83/87: 0 errors. CAT72 OCR page 21: 4 of 15 rows missing, 3 part numbers unresolved, "
               "1 wrong quantity, 5 quantities empty - all OCR-only rows (verified=false) must be treated as incomplete drafts."),
    "ocrReliability": "on the one OCR page checked (pdf p.21), 11 of 15 printed rows were captured and only 2 had ref, part no. and qty all correct",
}
save("parts.json", p)
print("service rows", nrows, "marked verified", s["counts"]["verification"])
print("dimensions", d["counts"])
print("parts verification", p["verification"]["rowsComparedWithPageImage"], tot)
