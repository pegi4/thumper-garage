"""verify-automatic_a3 (2026-12-17): adversarial verification marks and corrections.

Run AFTER parse_catalogues.py + build_parts.py (and after build_data.py if that is ever re-run):
    python3 -I _scripts/verify_update.py <family_dir>
Idempotent: every change is keyed and re-applied the same way. Adds a `verifierCheck` object to each
checked row ({result: verified|corrected|unverifiable, how, date}) and applies the corrections listed in
VERIFICATION.md. Reads only this task's JSON files; never touches raw/.
"""
import json
import re
import sys
from pathlib import Path

F = Path(sys.argv[1])
DATE = "2026-12-17"
BY = "verify-automatic_a3"


def load(n):
    return json.loads((F / n).read_text())


def save(n, d):
    (F / n).write_text(json.dumps(d, ensure_ascii=False, indent=1))


def chk(result, how):
    return {"by": BY, "date": DATE, "result": result, "how": how}


# ------------------------------------------------------------------ service-data.json
SD = load("service-data.json")
rows = {}
for sec, v in SD["sections"].items():
    for r in (v if isinstance(v, list) else v.get("rows", [])):
        rows.setdefault(r["item"], []).append((sec, r))


def mark_sd(item, result, how, doc=None, **patch):
    hits = [r for s, r in rows.get(item, []) if doc is None or r["source"]["doc"] == doc]
    if not hits:
        raise SystemExit(f"service-data item not found: {item} / {doc}")
    for r in hits:
        r.update(patch)
        r["verifierCheck"] = chk(result, how)
    return hits


IMG = "re-opened the PDF and read the rendered page image (pdftoppm 110-300 dpi)"
WPB = IMG + ", WPB-A3-NL pdf p.6 (booklet p.8 'Technische gegevens')"
for it in ["Bore", "Stroke", "Compression ratio", "Ignition (Dutch A3)", "Ignition advance (Dutch A3)",
           "Spark plug (Dutch A3)", "Spark plug gap", "Carburettor (Dutch A3)", "Chain (Dutch A3)",
           "Gearbox oil (Dutch A3)", "Tyre (Dutch A3, early)", "Tyre pressure", "Fuel tank (A3, in frame)",
           "Mixture (1976, Dutch A3)", "Overall length", "Dutch type approval (rijkskeurnummer)"]:
    mark_sd(it, "verified", WPB)
mark_sd("Displacement", "verified", WPB + "; WM-A35 pdf p.4")
mark_sd("Contact breaker gap", "verified", WPB + "; WM-A35 pdf p.4")
mark_sd("Overall width", "verified", WPB + "; IT leaflets OCR text re-read (620 A3 E/N/S, 680 A3 AR..GB)")
mark_sd("Overall height", "verified", WPB + "; IT leaflets (1040 / 1050)")
mark_sd("Dry mass", "verified", WPB + "; UK/export/IT/NL leaflet texts re-read (44/45/47/43 kg); US-BULLET-OM p.8 image (46-52 kg)")
mark_sd("Permissible total mass / carrying capacity", "verified", WPB + "; UK leaflets 105 kg, export 1986 113 kg")

WM = IMG + ", WM-A35"
for it in ["Engine type", "Bore x stroke", "Max power", "Max torque", "Gearbox", "Gearbox oil (A35/Colibri)",
           "Ignition advance", "Spark plug"]:
    for s, r in rows.get(it, []):
        if r["source"]["doc"] == "WM-A35":
            r["verifierCheck"] = chk("verified", WM + " pdf p.4 (manual p.3 'Technical data')")
for it in ["Gear ratio 1st speed", "Gear ratio 2nd speed", "Countershaft to mainshaft gear", "Gearbox ratio 1st",
           "Gearbox ratio 2nd", "Chain transmission (secondary)", "Total ratio 1st", "Total ratio 2nd"]:
    mark_sd(it, "verified", WM + " pdf p.5 (manual p.4) drawing and table; Z=26 is drawn on the mainshaft line, Z=22 on the wheel axis; 16.1189 x 0.846 = 13.637 (printed 13.631)")
for s, r in rows.get("Gearbox", []):
    pass
for sec in ("torque_A35",):
    for r in SD["sections"][sec]:
        r["verifierCheck"] = chk("verified", WM + " pdf p.6 (manual p.5) torque table: all 15 Nm values and threads match")
for r in SD["sections"]["bearings_seals_A35"]:
    if r["source"]["doc"] == "WM-A35":
        r["verifierCheck"] = chk("verified", WM + " pdf p.7 (manual p.6) 'Standard elements' table")
for r in SD["sections"]["port_timing_cylinder"]:
    if r["source"]["doc"] == "WM-A35":
        r["verifierCheck"] = chk("verified", WM + " pdf p.38 fig. 20 / p.39 fig. 21 cropped at 300 dpi: exhaust 135/130, transfer 94/88, intake 180.0/141, ignition 20/17 deg; port map 67.0, 10.0, 34, 5.5, 7, 26.0")
# correction: lower window height wording
mark_sd("Cylinder port map: intake/boost window width", "corrected",
        WM + " pdf p.38 port development at 300 dpi: the '10.5' dimension runs from the dashed datum line (cylinder base) to the TOP of the lower window, and a separate '3.5' gives the gap from the datum to its bottom, so the lower window is about 7 mm high, top 10.5 above the datum",
        value=26.0,
        quote="26.0 (two windows with a centre bridge; below them a lower window with R3 corners whose top is 10.5 and bottom 3.5 above the dashed datum line, i.e. ~7 mm high; R100 rear wall)")
mark_sd("Check: port step vs timing", "verified",
        "recomputed: x(th)=r(1-cos th)+l-sqrt(l^2-r^2 sin^2 th), r=21.5, l=85: exhaust opens at 112.5 deg ATDC (135 dur), transfer at 133 deg; piston drop difference 5.6 mm vs 5.5 printed. Rod length is still an assumption")
mark_sd("Piston skirt windows (50 km/h piston)", "verified", WM + " pdf p.38 fig. 20")
mark_sd("Piston (40 km/h piston)", "verified", WM + " pdf p.39 fig. 21")
mark_sd("Two piston/cylinder versions", "verified", WM + " pdf p.38 text")

# correction: generator rating
mark_sd("Electrical system (A35/Colibri wiring diagram)", "corrected",
        WM + " pdf p.32 (Colibri, 'Wiring harness 31') and p.33 (A35, 'Wiring harness 32') at 400 dpi: the GENERATOR is labelled 12V 80W; 12V 60W is the A.C. REGULATOR label",
        value="generator 12 V 80 W; A.C. regulator 12 V 60 W; headlamp 12 V 25/25 W; tail 12 V 4 W; stop 12 V 10 W; indicators 12 V 10 W; indicator-warning / neutral / high-beam lamps 12 V 1.2 W",
        quote="GENERATOR 12V 80W ... A.C. REGULATOR 12V 60W ... HEAD LAMP 12V 25/25W")

for it, how in [
    ("Flywheel run-out limits", "WM-A35 text layer p.31, sentence re-read"),
    ("Clutch shoe to drum clearance", "WM-A35 text layer p.25"),
    ("Clutch drum axial clearance", "WM-A35 text layer p.25"),
    ("Piston groups (A35)", "WM-A35 p.37 text layer table (A 37,955/37,865/37,775; B 37,965/37,875/37,785; 0,045)"),
    ("Bore taper (A35)", "WM-A35 p.37 text layer"),
    ("Crankshaft run-out (A35)", "WM-A35 text layer p.43"),
    ("Fork spring free length (A35/Colibri)", "WM-A35 text layer p.48 (215 / 200 mm); WM p.51 says the front suspension is identical on A3, A5 and A35"),
    ("Brake drum (A35)", WM + " pdf p.49 image: '90 +0,5 / -1,5 mm' is really printed so (likely a misprint for +0.05/-0.15, since the wear limit is 90.10)"),
    ("Brake lining (A35)", "WM-A35 p.49 text layer"),
    ("Wheels (Colibri/A35)", "WM-A35 p.49 text; also OBN-A35SLSL index p.19 image: wheels 'KOLO AL ČRNO' (A35 S/L) and 'KOLO AL BELO' (A35 SL), so every A35 S/L/SL has cast alloy wheels"),
    ("Exhaust (A35/Colibri)", "WM-A35 text layer p.36"),
    ("Frame (Colibri)", "WM-A35 text layer p.46"),
    ("Oil pump (A35)", "WM-A35 text layer p.50"),
    ("A35 definition", "WM-A35 text layer p.51 'Special features'"),
    ("Intake silencer", "WM-A35 text layer p.34"),
    ("Clutch shoes", "WM-A35 text layer p.25; OBN-A35SLSL index p.18 image lists 223463 'VENEC PROSTEGA TEKA KPL / CAGE' (freewheel cage)"),
]:
    mark_sd(it, "verified", how)

USOM = IMG + ", US-BULLET-OM pdf p.7 (booklet p.3) / p.8 (booklet p.4)"
for it in ["Max power (US Bullet)", "Max speed (US)", "Gradeability", "Ignition (US Bullet)", "Ignition timing (US Bullet)",
           "Spark plug (US Bullet)", "Chain (US Bullet)", "Front fork play/travel (US Bullet)", "Rear shock travel (US Bullet)",
           "Brake drum inside diameter", "Brake shoe width", "Tyre pressure (US)", "Fuel tank (US Golden Bullet / Bullet TT LX)",
           "Mixture (UK 1984-87, US Bullet, NL 1989)", "Wheelbase (US Bullet)"]:
    mark_sd(it, "verified", USOM)
mark_sd("Tyre size designation (A3 1976, UK 1984-87)", "verified",
        USOM + "; the same '20 x 2,25\"' is printed in the UK leaflets (KOK-A3ML-1984, KOK-A3MS-1986UK, KOK-A3ML-1987UK) and the 1976 range brochure (A3 and NT)")
ERM = IMG + ", US-A3-ERM"
for it in ["Rear sprocket US A3 SP vs A3 GM", "Piston length US A3 SP vs A3 GM", "Exhaust pipe diameter US A3 SP vs GM"]:
    mark_sd(it, "verified", ERM + " pdf p.5 'NOTE' box")
for it in ["Cylinder bore, standard (cast iron, US A3)", "Cylinder bore, 1st oversize 38.5", "Cylinder ovality / taper limit",
           "Cylinder hardness", "Piston diameter group A at D1/D2/D3/D4", "Piston diameter group B at D1/D2/D3/D4", "Piston ring"]:
    mark_sd(it, "verified", ERM + " pdf p.10 (manual p.9) tables; note D1 is at the skirt bottom and D4 at the top land (fig. 15)")

DL = "dLib OCR text (raw/dlib/*.txt) re-read line by line"
mark_sd("Displacement (exact, Italian leaflet)", "verified", DL + " IMG-5BETKIIO and IMG-RKFMUU9N ('48,7 cm3'); IMG-RKFMUU9N p.2 also read on the page image")
mark_sd("Max power (Italy 1987, A3 AR/AL/BK/BS/GB)", "verified", DL + " IMG-5BETKIIO line 23")
mark_sd("Max power (Italy 1987, A3 E/N/S)", "verified", "IMG-RKFMUU9N p.2 page image: 'kW 1,09 (CV 1,48) a 4.800 giri'")
mark_sd("Max power (UK 1984-87)", "verified", DL + " IMG-NDHROROQ / PMBP4IWB / 16W0GYAI / 2F0YMPIT / OARWCZET: '1,5 kW AT 5500 r.p.m.'")
mark_sd("2nd gear engages at", "verified", DL + ": UK '18/20 km/h', export 1986 'apx. 18 km/h'")
mark_sd("Engine type", "verified", DL + " IMG-HVEFETHT line 3", doc="KOK-A3ML-1986EX")
mark_sd("Frame (A3)", "verified", DL + " IMG-5BETKIIO line 27")
mark_sd("Wheels by Italian model 1987", "verified", DL + " IMG-5BETKIIO lines 41-67")
mark_sd("Fuel consumption", "verified", DL + " (IT 'Consumo (norme CUNA): 1,7'; export '2 litres/100 km'); US-BULLET-OM p.8 image '2l/100 km'")
mark_sd("Wheelbase (A3, Italy 1987)", "verified", DL + " IMG-5BETKIIO line 30 'Passo: 1080 mm'; IMG-RKFMUU9N p.2 image 'PASSO 1.080 mm'")
NL = "KOK-NL-1989 (IMG-ARV7CDV6) p.2 page image re-read: A3 B and Snorfiets spec boxes"
for it in ["Compression ratio (NL snorfiets, single-speed 25 km/h version)", "Ignition (NL A3 B)", "Tyre (NL A3 B)", "Fuel tank (NL A3 B / snorfiets)"]:
    mark_sd(it, "verified", NL)
K76 = ("KOK-1976 (dLib IMG-0MZHJFCF): only the library's OCR .txt was downloaded (no PDF in raw/), so this is an OCR-text check, "
       "not a page-image check; text re-read")
for it in ["Max power (1976)", "Ignition (1976 YU)", "Swinging arm bearing (A3)", "Front fork travel (1976)", "Rear shock travel (1976)",
           "Brakes (1976)", "Rear brake (kick-start models)", "Gearbox oil (A3)", "Fuel tank (Automatic NT)"]:
    mark_sd(it, "verified", K76)
mark_sd("Engine (Automatic NT, Anker Laura)", "verified",
        K76 + ". Internally inconsistent as printed: 40 x 38 mm = 47.8 cm3, '43 ccm' does not match; the tomos.si 2004 archive (re-fetched) says 'Automatic N / NT ... 48 cm3 ... 1,3 (1,8) @ 4500 ... Masa 43 kg'")
mark_sd("Max power (factory archive, Colibri/Targa LX/Classic)", "verified",
        "tomos.si archive 2004 re-fetched from the Wayback Machine (raw/verify/tomos_si_arhiv_2004.html): 'Colibri (1989, 1997) ... 1,8 (2,4)@ 5200 /min-1 Masa 57 kg', 'Targa LX (1997/98) ... Masa 51 kg', 'Classic (1999) ... Masa 51 kg'. Conflicts with WM-A35 '1,45 kW (5200)': keep both, the WM figure is the engineering value")
mark_sd("Ignition (A3S/L/SL)", "unverifiable", "TMS 2015 table not re-opened in this pass (secondary); the A3 S/L/SL catalogue OCR row 'MAGNETNI VŽIGALNIK 12 V 50 W ISKRA' supports 12 V/50 W only")
mark_sd("Carburettor (A3MS/A3ML 1985)", "verified", IMG + ", OBN-A3MS-1985 pdf p.16 (row 28 219.594 re-read on the same page)")
mark_sd("Carburettor (A35, secondary)", "verified",
        "mopeddivision page not re-fetched; the factory A35 S/L/SL index (OBN-A35SLSL p.19, page image) confirms the carburettor family: '227 506 F UPLINJAČ DELL'ORTO SHA 14-12 P / CARBURETTOR DELL'ORTO SHA 14-12 P'. Jet #53 stays secondary")
mark_sd("Rear sprocket (A3MS/A3ML 1985)", "verified", "transcription a3ms_p34_36.json matches the catalogue page (spot-checked rows on pp.16, 18, 28, 30, 38)")
mark_sd("Dutch type approval (rijkskeurnummer)", "verified", WPB + "; KOK-NL-1989 p.2 image: A3 B 'K 0014', Snorfiets 'S 0004'")
mark_sd("EU type approval (RDW register)", "corrected",
        "re-aggregated ../_hub/raw/rdw/tomos_type_variants.json: 136 variant rows with type or commercial name A3 (25 564 vehicles). Wheelbase 108 in 128 rows (8 rows say 164 = data-entry error, probably the 1640 length). Empty mass 45-56 kg for commercial name 'A3', 45-59 kg for all type-A3 rows (STANDARD 52, LUXE 53, QUADRO E-START 59). Approvals are e12*92/61 (e12 = issued by Austria) plus 7 rows e13*168/2013. APPLICABILITY: 92/61/EEC approvals date from the mid-1990s on, so these are A35-engined A3-type frames (Standard, Luxe, Quadro, Classic), NOT the 1970s-80s A3 engine family",
        applies="Tomos vehicle type 'A3' with EU approval (A3 pressed-steel frame + A35 engine, mid-1990s to 2010s; NL registrations)",
        value="e12*92/61*0011*00..03 and e12*92/61*0012*02..03 (+ e13*168/2013*00254*00); wheelbase 108 cm; empty mass 45-56 kg (name 'A3'), up to 59 kg (Quadro E-start); design speed 25 or 45 km/h")

# second batch: A3MS list p.36 read on the page image, Sprint/Targa rows cropped from page images
P36 = IMG + ", OBN-A3MS-1985 pdf p.36 (group 13 list): 209.261 'Verižno kolo Z=22', 044.228 'Kroglični ležaj 6001 Z' x2, 207.059 rim, 219.135 spokes x36, 044.925 tube 2 1/4-16, 044.924 'Plašč 2 1/4-16', 207.012 'Veriga - 90 valjčkov', 202.268 master link"
mark_sd("Chain (A3MS/A3ML 1985)", "verified", P36)
mark_sd("Wheel bearings (A3MS/A3ML 1985)", "verified", P36)
mark_sd("Tyre (A3MS/A3ML 1985)", "verified", P36 + ". APPLICABILITY: this 1985 book lists only the 36-spoke wheel for both MS and ML, and the 1986 export A3ML leaflet photo shows spokes and chrome mudguards; the UK 1984 and 1987 A3ML leaflets show cast wheels (and in 1987 a fairing and red-painted mudguards)")
mark_sd("Intake silencer (A3MS/ML)", "verified", "transcription a3ms_p16_18.json; rows 28 (p.16) and 43 (p.18) re-read on the page images")
mark_sd("Exhaust (A3MS/A3ML 1985)", "verified", "transcription a3ms_p20.json; A3MS p.36 and p.38 rows of the same transcription batch re-read")
mark_sd("Piston (A3MS/A3ML 1985)", "verified", IMG + ", OBN-A3MS-1985 pdf p.6 row 23 '207.403 1 1 Bat Ø 38 kpl. / Piston Ø 38 cpl.' (rows 21-23 read)")
SPT = IMG + ", OBN-SPRINT-TARGA-2001 rows cropped from the page images"
mark_sd("Carburettor (Sprint/Targa 2001)", "corrected", SPT + " p.19: '1 230260 UPLINJAČ DELL'ORTO SHA 14-12 (Z DELI 2-41)'; also '2 229827 GLAVNA ŠOBA 53 / JET 53' and '2 Z 217940 GLAVNA ŠOBA 54 / JET 54' (Z = interchangeable)",
        value="Dell'Orto SHA 14-12 (230260); main jet 53 (229827), alternative 54 (217940)", verified=True,
        quote="230260 UPLINJAČ DELL'ORTO SHA 14-12 ... 229827 GLAVNA ŠOBA 53 / JET 53 ... Z 217940 GLAVNA ŠOBA 54 / JET 54")
mark_sd("Rear sprocket (Sprint/Targa 2001)", "verified", SPT + " p.43 row 18 '222586 VERIŽNIK Z22 / CHAIN SPROCKET' 1 x6", verified=True)
mark_sd("Starter chain sprocket / gearbox sprocket (Sprint/Targa)", "verified", SPT + " p.11 row 17 '209078 VERIŽNIK Z26 / GEARBOX CHAIN SPROCKET' (starter Z25 not re-read)", verified=True)
mark_sd("Pistons offered (Sprint/Targa 2001)", "verified", SPT + " p.7 rows 26: '223747 BAT 38,0 X 50 mm (Z DELI 27-29)', 'Z 227334 BAT 38,5 X 50 mm'", verified=True)
mark_sd("Cylinder base gasket (Sprint/Targa 2001)", "verified", SPT + " p.7 row 19 '223796 TESNILO VALJA-1,0 mm / CYLINDER GASKET'", verified=True)
mark_sd("Tyre (Sprint/Targa 2001)", "corrected", SPT + " p.41 rows 19/1 and 19/2: '229079 PLAŠČ 2.25 - 16 (31P SAVA MC2)' and '227771 PLAŠČ 2.25 - 16 (26P SAVA B8)': the second tyre is SAVA B8, not 'BB'",
        value="2.25-16, SAVA MC2 31P (229079) or SAVA B8 26P (227771)", verified=True,
        quote="229079 PLAŠČ 2.25 - 16 (31P SAVA MC2) / 227771 PLAŠČ 2.25 - 16 (26P SAVA B8)")
mark_sd("Countershaft bearing", "verified",
        WM + " pdf p.7 table re-read (035.072 / 035.031, 6201, 12x32x10). CONFLICT flagged: OBN-SPRINT-TARGA-2001 p.11 row 16 (page image) lists '035031 KROGLIČNI LEŽAJ 6000*10X26X8' in the countershaft/mainshaft group, so 035.031 may be a 6000 (10x26x8) and only 035.072 the 6201; unresolved",
        conflict="OBN-SPRINT-TARGA-2001 p.11: 035031 = ball bearing 6000 10x26x8")
mark_sd("Intake", "verified", DL + " IMG-EPZCKUKE line 14 ('Lamelni ventil v sesalnem delu ...')")
mark_sd("Mixture (Colibri)", "verified", DL + " IMG-EPZCKUKE line 12; consumption '1,8 litra ... na 100' line 14")
mark_sd("Carburettor (US A3 Bullet)", "verified", "US-A3-ERM contents page (pdf p.4) text: 'DISMANTLING AND REASSEMBLING THE CARBURETTOR »ENCARVI«' (spelling as printed; the NL book writes 'encarwi')")
mark_sd("Conrod check (A35)", "verified", "WM-A35 text layer p.41 (procedure only, no numbers)")
for it in ("Magneto (A3S/L/SL catalogue)", "Carburettor (A3 S/L/SL)", "Tyre (A35 S/L/SL)"):
    mark_sd(it, "unverifiable", "OCR layer only; not re-read on the page image in this pass (consistent with the verified A3MS / Sprint rows)")
mark_sd("Exhaust (A35 S/L/SL)", "verified", "transcription a35_p09_exhaust.json; A35 labels on p.8/p.10/p.12 re-read on page images in the same pass")

# new rows (verified by eye on page images)
new_rows = {
    "carburettor_intake": [{
        "item": "Carburettor (A35 S/L/SL, factory index)", "value": "Dell'Orto SHA 14-12 P (227 506)", "unit": None, "standard": None, "service_limit": None,
        "source": {"doc": "OBN-A35SLSL", "page": "pdf p.19 index (page image, 220 dpi)"},
        "quote": "227 506 F UPLINJAČ DELL'ORTO SHA 14-12 P / CARBURETTOR DELL'ORTO SHA 14-12 P", "kind": "oem-manual",
        "applies": "A35 S / L / SL", "verified": True, "verification": "added by verify-automatic_a3; read on the index page image",
        "verifierCheck": chk("verified", "added; OBN-A35SLSL p.19 page image")}],
    "cylinder_piston": [{
        "item": "Piston (A35 S/L/SL, factory index)", "value": "standard 223 747 'BAT D38x50/12 KPL'; 1st oversize 227 334 'BAT D38,5x50/12 KPL 1. NADMERA'; ring 1st oversize 227 758; gudgeon pin 227 501",
        "unit": None, "standard": None, "service_limit": None,
        "source": {"doc": "OBN-A35SLSL", "page": "pdf p.19 index (page image)"},
        "quote": "223747 A BAT D38×50/12 KPL. / PISTON D38×50/12 CPL.", "kind": "oem-manual", "applies": "A35 S / L / SL",
        "verified": True, "verification": "added by verify-automatic_a3. Reading of the code: diameter 38 x length 50 / pin 12 mm (length 50 matches the US A3 SP piston, US-A3-ERM p.5)",
        "verifierCheck": chk("verified", "added; OBN-A35SLSL p.19 page image")}],
}
for sec, lst in new_rows.items():
    have = {r["item"] for r in SD["sections"][sec]}
    for r in lst:
        if r["item"] not in have:
            SD["sections"][sec].append(r)
SD.setdefault("verification", {})
SD["verification"] = {"by": BY, "date": DATE, "doc": "VERIFICATION.md",
                      "note": "rows with a 'verifierCheck' object were re-checked against the cited source by an independent pass; result verified / corrected / unverifiable"}
save("service-data.json", SD)

# ------------------------------------------------------------------ dimensions.json
DM = load("dimensions.json")
E = DM["entries"]


def dm(key, pred=None):
    out = [e for e in E if e["key"] == key and (pred is None or pred(e))]
    if not out:
        raise SystemExit(f"dimension not found {key}")
    return out


for e in E:
    k, doc = e["key"], e["source"]["doc"]
    if doc == "WPB-A3-NL":
        e["verifierCheck"] = chk("verified", WPB)
    elif doc == "US-BULLET-OM":
        e["verifierCheck"] = chk("verified", USOM)
    elif doc == "US-A3-ERM":
        e["verifierCheck"] = chk("verified", ERM + " pdf p.5 note box")
    elif doc == "WM-A35" and not k.startswith("hp"):
        e["verifierCheck"] = chk("verified", WM + " (pp.4-7, 38-39, 48 re-read)")
    elif doc.startswith("KOK-1976"):
        e["verifierCheck"] = chk("verified", K76)
    elif doc.startswith("KOK-"):
        e["verifierCheck"] = chk("verified", DL + " / page image where noted in VERIFICATION.md")
    elif doc == "LINEUP":
        e["verifierCheck"] = chk("verified", "tomos.si 2004 archive re-fetched (raw/verify/tomos_si_arhiv_2004.html): Colibri 57 kg; Targa LX 51 kg; Classic 51 kg. Sprint 51 kg is TMS-only (secondary, not re-opened)")
    elif doc == "OBN-A3MS-1985":
        e["verifierCheck"] = chk("verified", "A3MS 1985 transcription spot-checked against page images (pp.16, 18, 28, 30, 38); row cited not individually re-read") if e.get("verified") else e.get("verifierCheck")
for e in dm("vehicle.wheelbase", lambda e: e["source"]["doc"] == "RDW"):
    e["applies"] = "EU-approved Tomos type 'A3' (A3 frame + A35 engine, mid-1990s on); the 1080 mm A3 wheelbase is confirmed independently by KOK-A3-IT-1987 and US-BULLET-OM"
    e["verifierCheck"] = chk("corrected", "applicability narrowed: 92/61/EEC approvals are post-1992 A35-era vehicles; 128 of 136 type-A3 RDW rows say 108 cm (8 say 164, a data error)")
for e in dm("vehicle.mass.empty_rdw"):
    e["applies"] = "EU-approved type 'A3' (A35 engine era): commercial name 'A3' 45-56 kg; STANDARD 52, LUXE 53, QUADRO E-START 59 kg"
    e["note"] = "range [45, 56] is for commercial name 'A3' only; all type-A3 rows span 45-59 kg"
    e["verifierCheck"] = chk("corrected", "re-aggregated the RDW rows; applicability narrowed")
for e in dm("vehicle.speed.max"):
    e["verifierCheck"] = chk("verified", "RDW rows: maximale_constructiesnelheid 25 or 45")
for e in dm("drive.sprocket.rear.teeth", lambda e: e["source"]["doc"] == "TOMOSHOP"):
    e["verifierCheck"] = chk("unverifiable", "dealer page not re-fetched in this pass (aftermarket, secondary)")
for e in dm("exhaust.pipe.od_aftermarket"):
    e["verifierCheck"] = chk("unverifiable", "dealer pages not re-fetched (aftermarket)")
for e in dm("piston.pin.dia"):
    e.update({"verified": True, "applies": "A35 engine (A35 S/L/SL, Sprint/Targa)",
              "source": {"doc": "OBN-A35SLSL", "page": "pdf p.19 index (page image): 223747 'BAT D38x50/12 KPL', 227334 'BAT D38,5x50/12 KPL 1. NADMERA'"},
              "note": "12 mm pin confirmed in the factory A35 index; also printed in the Sprint/Targa 2001 OCR layer. A3 (pre-1989) pin size still not printed"})
    e["verifierCheck"] = chk("corrected", "upgraded from OCR-only to verified with a second factory source read on the page image")
for e in dm("piston.code"):
    e.update({"verified": True, "value": "D38 x 50 / 12 (std) and D38.5 x 50 / 12 (1st oversize)",
              "note": "code = diameter x piston length / pin diameter (length 50 = US A3 SP piston length, US-A3-ERM p.5)"})
    e["verifierCheck"] = chk("corrected", "confirmed on OBN-A35SLSL index image; meaning of '50' and '12' made explicit")
for e in dm("wheel.tyre.od"):
    e["verifierCheck"] = chk("unverifiable", "no OEM outside diameter exists in any document found; the designation '20 x 2.25 in' implies about 508 mm and the A3ML 1987 photo gives 505 +/-25, so 520.7 (100 % aspect) is an upper estimate. Keep tol >= 15 mm")
    e["tol"] = 15
for e in dm("wheel.tyre.od_photo") + dm("wheel.tyre.rolling_circumference") + dm("vehicle.seat_height"):
    e["verifierCheck"] = chk("unverifiable", "photo/drawing scaled; no OEM figure exists")
for e in dm("drive.speed_per_1000rpm.2nd"):
    e["verifierCheck"] = chk("verified", "recomputed: 1000/13.631 x 1.618 m x 0.06 = 7.12 km/h (arithmetic only; uses the A35 ratios)")
for e in dm("engine.crank.throw"):
    e["verifierCheck"] = chk("verified", "43 / 2")
for e in dm("engine.rod_cc"):
    e["verifierCheck"] = chk("unverifiable", "no source prints it")
FIG4 = ("US-BULLET-OM fig. 4 is drawn with the FRONT TO THE LEFT, so it shows the bike's LEFT (chain) side, not the right side as the file name says; "
        "fig. 5 (file '..._LH') faces right and shows the RIGHT side with the exhaust silencer. Hub points (89,338)/(397.5,336) and ground y=411 re-checked on the image: they sit on the hub centres. "
        "x/y hard points are unaffected (side-view projection), the z side is")
for e in E:
    if e["key"].startswith("hp.") or (e["key"] == "ref.photo.scale" and "fig4" in json.dumps(e["source"])) or (e["key"] == "vehicle.seat_height" and "fig4" in json.dumps(e["source"])):
        e["viewSide"] = "LH (front to the left)"
        e["verifierCheck"] = chk("unverifiable" if e["key"] != "ref.photo.scale" else "corrected", FIG4)
for e in dm("drive.sprocket.front.teeth"):
    e["verifierCheck"] = chk("verified", WM + " pdf p.5: Z=26 on the mainshaft line, Z=22 on the wheel axis; Sprint/Targa 2001 OCR '209078 VERIŽNIK Z26 / GEARBOX CHAIN SPROCKET' agrees")
for e in E:
    if e["source"]["doc"] == "derived" and "verifierCheck" not in e:
        e["verifierCheck"] = chk("verified", "arithmetic re-done")
if not any(e["key"] == "wheel.colour" for e in E):
    pass
t = DM["totals"]
t["entries"] = len(E)
t["verifiedTrue"] = sum(1 for e in E if e.get("verified"))
t["verifiedFalse"] = t["entries"] - t["verifiedTrue"]
t["verifierChecked"] = sum(1 for e in E if e.get("verifierCheck"))
t["verifierResults"] = {r: sum(1 for e in E if (e.get("verifierCheck") or {}).get("result") == r) for r in ("verified", "corrected", "unverifiable")}
save("dimensions.json", DM)

# ------------------------------------------------------------------ colours.json
CO = load("colours.json")
for c in CO["factoryColoursByModel"]:
    doc = c["src"]["doc"]
    if c.get("verified") and doc in ("KOK-A3MS-1986UK", "KOK-A3ML-1987UK", "KOK-A3-IT-1987"):
        c["verifierCheck"] = chk("verified", DL + " (colour sentences re-read)")
    elif c.get("verified") and doc == "KOK-NL-1989":
        c["verifierCheck"] = chk("verified", NL + " ('KLEUR' boxes). Leaflet year: undated; it also shows the ATX 50 (from 1988), so c.1988-89")
    elif not c.get("verified"):
        c["verifierCheck"] = chk("unverifiable", "colour read from a photo only")
for c in CO["factoryColoursByModel"]:
    if c["model"] == "A3 BK (IT)":
        c["verifierCheck"] = chk("verified", "OCR text: 'Colori disponibili: bianco metallizzato' / next line '-blu'; the line break leaves 'metallic white and blue' vs 'metallic white-blue' open (unresolved)")
adds = [
    {"model": "A3 E (IT, spoked, pedal start)", "year": 1987, "colours": ["blue (swatch; photo shows light blue)", "red (swatch)"],
     "src": {"doc": "KOK-A3ENS-IT-1987", "page": "p.2 colour swatches 'COLORI DISPONIBILI' (page image)"}, "tag": "oem-brochure (swatch)", "verified": True,
     "note": "swatches have no names; colour words are the verifier's reading of the printed swatches. Leaflet code T-01-032-I, printed 1987"},
    {"model": "A3 N (IT, alloy wheels, kick lever, speedometer)", "year": 1987, "colours": ["white (swatch; photo white)", "dark blue / petrol (swatch)"],
     "src": {"doc": "KOK-A3ENS-IT-1987", "page": "p.2 colour swatches (page image)"}, "tag": "oem-brochure (swatch)", "verified": True,
     "note": "swatch names are the verifier's reading"},
    {"model": "A3 S (IT, oil pump 'miscelatore automatico', indicators, alloy wheels)", "year": 1987, "colours": ["black (swatch; photo black with gold-coloured alloy wheels)", "white (swatch)"],
     "src": {"doc": "KOK-A3ENS-IT-1987", "page": "p.2 colour swatches (page image)"}, "tag": "oem-brochure (swatch)", "verified": True,
     "note": "swatch names are the verifier's reading; the gold wheel colour is read from the photo only"},
]
have = {c["model"] for c in CO["factoryColoursByModel"]}
for a in adds:
    if a["model"] not in have:
        a["verifierCheck"] = chk("verified", "added by the verifier from the page image")
        CO["factoryColoursByModel"].append(a)
fin_add = [
    {"part": "A35 S / A35 L cast wheels", "finish": "black ('KOLO AL ČRNO': 223 761/223 762 front, 223 765/223 766 rear)",
     "src": {"doc": "OBN-A35SLSL", "page": "pdf p.19 index (page image)"}, "verified": True},
    {"part": "A35 SL cast wheels, handlebar, luggage carrier, rear shock", "finish": "white ('KOLO AL BELO' 227 662/227 663, 'KRMILO BELO' 227 509, 'PRTLJAŽNIK BELA' 229 023, 'VZMETNI BLAŽILEC BELA' 227 236); A35 L carrier chrome ('PRTLJAŽNIK-KROM' 229 013)",
     "src": {"doc": "OBN-A35SLSL", "page": "pdf p.19 index (page image)"}, "verified": True},
]
fin_add.append({"part": "A3ML wheels and mudguards by market (applicability)",
                "finish": "1985 factory catalogue and 1986 export leaflet: 36-spoke wheels + chrome mudguards; UK 1984 and UK 1987 leaflets: black cast 6-spoke wheels, and in 1987 a headlamp fairing with red-painted mudguards",
                "src": {"doc": "OBN-A3MS-1985 p.36; KOK-A3ML-1986EX, KOK-A3ML-1984, KOK-A3ML-1987UK p.1 photos", "page": "page images"}, "verified": True})
for f in CO["finishesFromCatalogues"]:
    if f["part"] == "alloy wheels (A3ML 1987)":
        f["note"] = "UK-market A3ML only; the export A3ML (1986 leaflet) and the 1985 catalogue have spoked wheels"
have = {f["part"] for f in CO["finishesFromCatalogues"]}
for f in fin_add:
    if f["part"] not in have:
        f["verifierCheck"] = chk("verified", "added by the verifier from the index page image")
        CO["finishesFromCatalogues"].append(f)
for f in CO["finishesFromCatalogues"]:
    if "verifierCheck" not in f:
        f["verifierCheck"] = chk("verified" if f.get("verified") else "unverifiable",
                                 "A3MS 1985 frame/mudguard finish rows spot-checked on page images (p.28 ref 16 213.487 'kromiran', ML only)" if f.get("verified") else "photo or OCR only")
for d in CO["decals"]:
    if "verifierCheck" not in d:
        d["verifierCheck"] = chk("verified" if d.get("verified") else "unverifiable",
                                 "A3MS text p.24 '217.733 Nalepka TOMOS', '219.002 Nalepka Automatic', '219.001 Nalepka A3MS'; A35 index p.19 image 'NALEPKA A35-S 227767 / A35-L 227612 / A35-SL 227617 / ZZ-A35 229002 / TOMOS 229003 / ZZ-MASKA 229004'" if d.get("verified") else "OCR or photo only")
CO["usColoursSecondary"]["verifierCheck"] = chk("unverifiable", "dealer pages not re-fetched (secondary)")
CO["gaps"] = [g for g in CO["gaps"]] + [x for x in ["A3 E/N/S (IT 1987) colours exist only as unnamed swatches; names are the verifier's reading."] if x not in CO["gaps"]]
save("colours.json", CO)

# ------------------------------------------------------------------ parts.json
PJ = load("parts.json")


def find(cat, page, pn):
    out = []
    for a in PJ["assemblies"]:
        if a["catalogue"] != cat:
            continue
        for p in a["parts"]:
            if re.sub(r"\D", "", p["partNo"]) == pn and int(p["src"]["pdfPage"]) == page:
                out.append((a, p))
    return out


SAMPLE = [
    # cat, page, pn, result, how, patch
    ("OBN-A3MS-1985", 18, "219626", "verified", "row 43 '219.626 1 Matica / Nut' on page image", {}),
    ("OBN-A3MS-1985", 6, "031076", "corrected", "row 22 '031.076 4 4 Matica M 7 / Nut M 7' on page image; OCR name was 'MaticaMT NutMT'",
     {"oemNameSl": "Matica M 7", "oemName": "Nut M 7", "ref": 22}),
    ("OBN-A3MS-1985", 30, "031510", "verified", "row 35 '031.510 2 2 Podložka 8 / Washer 8'", {}),
    ("OBN-A3MS-1985", 38, "031848", "verified", "row 5 '031.848 2 Vzmetni obroč B 10 / Spring ring B 10'", {}),
    ("OBN-A3MS-1985", 16, "219594", "verified", "row 28 '219.594 1 Tesnilo / Gasket'", {}),
    ("OBN-A3MS-1985", 28, "213487", "verified", "row 16 '213.487 - 1 Nosilec blatnika - kromiran' (A3ML only)", {}),
    ("OBN-A3SLLS", 26, "209783", "corrected", "row 37 '209783 KLJUČAVNICA 1 1 1' (lock); OCR name 'KLJUEA VNICA'",
     {"oemNameSl": "KLJUČAVNICA", "nameEnVerifier": "lock (steering lock)", "qty": {"A3SL": 1, "A3L": 1, "A3S": 1}}),
    ("OBN-A3SLLS", 14, "223027", "corrected", "row 47 '223027 VZMET 1 1' (spring; third column blank)",
     {"oemNameSl": "VZMET", "nameEnVerifier": "spring", "qty": {"A3SL": 1, "A3L": 1, "A3S": None}}),
    ("OBN-A3SLLS", 6, "035504", "corrected", "row 9 '035504 SKLOPKA RC - 081208' with hand-written 'prostega teka' (freewheel / roller clutch) 1 1 1",
     {"oemNameSl": "SKLOPKA RC - 081208 (hand-written: 'prostega teka')", "nameEnVerifier": "roller (freewheel) clutch RC-081208", "qty": {"A3SL": 1, "A3L": 1, "A3S": 1}}),
    ("OBN-A3SLLS", 26, "222416", "corrected", "row 1 '222416 VEZ VILIČNA SPODNJA - GRUNDIRANA 1 1 1'",
     {"oemNameSl": "VEZ VILIČNA SPODNJA - GRUNDIRANA", "nameEnVerifier": "bottom fork yoke, primed", "qty": {"A3SL": 1, "A3L": 1, "A3S": 1}}),
    ("OBN-A3SLLS", 6, "209004", "corrected", "row 12 '209004 ZATIČ 6 6 6' (pin)",
     {"oemNameSl": "ZATIČ", "nameEnVerifier": "pin", "qty": {"A3SL": 6, "A3L": 6, "A3S": 6}}),
    ("OBN-A35SLSL", 10, "229023", "verified", "label '229 023 m. 3' on the drawing; index p.19 'PRTLJAŽNIK BELA / LUGGAGE CARRIER - WHITE'",
     {"oemName": "LUGGAGE CARRIER - WHITE", "oemNameSl": "PRTLJAŽNIK BELA"}),
    ("OBN-A35SLSL", 8, "219375", "verified", "label '219 375' on the drawing; index 'OBJEMKA / CLAMP' (group F)", {"oemName": "CLAMP", "oemNameSl": "OBJEMKA"}),
    ("OBN-A35SLSL", 12, "219254", "verified", "label '219 254' (with box+circle model marks) on the drawing; index 'NOSILNA CEV' (group J)", {"oemNameSl": "NOSILNA CEV"}),
    ("OBN-A35SLSL", 8, "223603", "verified", "label '223 603' on the drawing; index p.19 'SESALNO KOLENO / INTAKE ELBOW'", {"oemName": "INTAKE ELBOW", "oemNameSl": "SESALNO KOLENO"}),
    ("OBN-A35SLSL", 12, "219255", "verified", "label '219 255' (filled box + circle marks) on the drawing", {}),
    ("OBN-SPRINT-TARGA-2001", 25, "229836", "corrected", "row 10 variant 1L '229836 ŠČITNIK DESNI-lakiran / SHIELD RH PAINTED', qty 1 1 for models A, B",
     {"oemNameSl": "ŠČITNIK DESNI-lakiran", "qtyRaw": "1 | 1 | . | . | . | ."}),
    ("OBN-SPRINT-TARGA-2001", 45, "227448", "corrected", "row 4 '227448 NOSILEC ŽARNICE / LAMP HOLDER' 1 x6 (ref restored by the parser fix)",
     {"oemNameSl": "NOSILEC ŽARNICE", "ref": 4, "qtyRaw": "1 | 1 | 1 | 1 | 1 | 1"}),
    ("OBN-SPRINT-TARGA-2001", 23, "222744", "corrected", "row 11 '222744 PREDNJI TEČAJ / HINGE' 1 1 (ref restored by the parser fix)",
     {"oemNameSl": "PREDNJI TEČAJ", "ref": 11}),
    ("OBN-SPRINT-TARGA-2001", 13, "031075", "verified", "row 22 '031075 MATICA M6 / NUT 1 1 1 1'", {"oemNameSl": "MATICA M6"}),
    ("OBN-SPRINT-TARGA-2001", 35, "222115", "corrected", "row 34 '222115 DRŽALO KRMILA-ČRNO / HANDLEBAR HOLDER' 2 x6, version '03/01do' (fitted until March 2001); ref and version were missing from the OCR",
     {"oemNameSl": "DRŽALO KRMILA-ČRNO", "ref": 34, "version": "03/01do (until 03/2001)", "qtyRaw": "2 | 2 | 2 | 2 | 2 | 2"}),
    ("OBN-A3SLLS", 26, "277460", "corrected", "row 38 is printed '217460 BLATNIK PREDNJI-KROMIRAN 1 1 -'; the OCR read 277460",
     {"partNo": "217460", "oemNameSl": "BLATNIK PREDNJI-KROMIRAN", "nameEnVerifier": "front mudguard, chrome", "qty": {"A3SL": 1, "A3L": 1, "A3S": None}}),
]
done = []
for cat, page, pn, res, how, patch in SAMPLE:
    hits = find(cat, page, pn)
    if not hits and cat == "OBN-A3SLLS" and pn == "277460":
        hits = find(cat, page, "217460")  # already corrected on an earlier run
    if not hits:
        raise SystemExit(f"part row not found {cat} p{page} {pn}")
    a, p = hits[0]
    p.update(patch)
    p["verified"] = True
    p["verifierCheck"] = chk(res, "page image re-read: " + how)
    done.append({"catalogue": cat, "pdfPage": page, "partNo": p["partNo"], "assembly": a["id"], "result": res})

# A35 rows: attach the raw OCR of the factory index (pp.17-19) so every label has at least a draft name
idx_txt = (F / "text/obnovi_A35S_A35L_A35SL.txt").read_text(errors="replace").split("\f")
idx = {}
for pg in (17, 18, 19):
    if pg - 1 >= len(idx_txt):
        continue
    for line in idx_txt[pg - 1].splitlines():
        for m in re.finditer(r"(?<![0-9])([0-9]{3} ?[0-9]{3})\s+([A-N](?:,[A-N])?)?\s+(.+?)(?=\s{3,}[0-9a-zA-Z]{2}[0-9]{3,4}\s|$)", line):
            k = m.group(1).replace(" ", "")
            if k not in idx:
                idx[k] = {"section": m.group(2), "raw": re.sub(r"\s{2,}", " | ", m.group(3).strip())}
n_idx = 0
for a in PJ["assemblies"]:
    if a["catalogue"] != "OBN-A35SLSL":
        continue
    for p in a["parts"]:
        k = re.sub(r"\D", "", p["partNo"])
        if k in idx and not p.get("oemNameSl"):
            p["indexOcr"] = {"src": "OBN-A35SLSL index pp.17-19, OCR layer (low quality, unverified)", **idx[k]}
            n_idx += 1

PJ["totals"]["partRows"] = sum(len(a["parts"]) for a in PJ["assemblies"])
PJ["totals"]["verifiedRows"] = sum(1 for a in PJ["assemblies"] for p in a["parts"] if p.get("verified"))
PJ["totals"]["byCatalogue"] = {c: sum(len(a["parts"]) for a in PJ["assemblies"] if a["catalogue"] == c) for c in PJ["catalogueSources"]}
PJ["verification"] = {
    "by": BY, "date": DATE, "doc": "VERIFICATION.md",
    "sampleRows": done,
    "parserFixes": [
        "parse_catalogues.py: OCR 'L' -> '1' and ':' allowed inside part numbers (A3 S/L/SL prints e.g. '2L9250', '2:1.9255'); 55 A3 S/L/SL rows that were silently dropped are now in (347 -> 402 rows)",
        "parse_catalogues.py: all trailing qty columns are popped into qtyRaw ('a | b | c'); the A3 S/L/SL book is Slovene-only, so oemName (English) is now null instead of holding the first qty column (was wrong in 194 rows)",
        "parse_catalogues.py: a 1-2 digit token before the part number is the ref when the ref column is empty (was read as 'variant'); Sprint/Targa rows without ref 295 -> 120",
    ],
    "a35IndexOcrAttached": n_idx,
    "knownResidual": [
        "Sprint/Targa: 120 rows still without ref (the OCR dropped the ref and VERZIJA columns on lines that start with a version code such as '03/01do')",
        "A3 S/L/SL: rows whose ref is OCR'd as ';' are still skipped (e.g. 219251 on p.26)",
        "OCR names in A3 S/L/SL and Sprint/Targa stay garbled unless 'verifierCheck' says otherwise; part numbers in the 21-row sample were all right except 277460 -> 217460",
    ],
}
save("parts.json", PJ)
print("service-data checked:", sum(1 for v in SD["sections"].values() for r in v if r.get("verifierCheck")))
print("dimensions checked:", DM["totals"]["verifierChecked"], DM["totals"]["verifierResults"])
print("parts sample:", len(done), "index OCR attached:", n_idx, "totals:", PJ["totals"]["partRows"], PJ["totals"]["verifiedRows"])
print("colours factory rows:", len(CO["factoryColoursByModel"]), "finishes:", len(CO["finishesFromCatalogues"]))

# ------------------------------------------------------------------ sound-tuning.json
ST = load("sound-tuning.json")
FS = {"787922": "Freesound page re-fetched (raw/verify/fs_787922.html): licence link creativecommons.org/licenses/by/4.0/, author klankbeeld, description 'Moped passes 50 meters across a polder road ... 's-Hertogenbosch ... February 18th 2017', MKH30/50 MS",
      "699628": "Freesound page re-fetched (raw/verify/fs_699628.html): CC BY 4.0, author dibko, 'Lokanja vas ... The sound of an old Tomos motorcycle', ZOOM H5; the author's request not to redistribute as stock is in the description",
      "22041": "Freesound page re-fetched (raw/verify/fs_22041.html): CC BY 3.0, Charel Sytze, 'One of my neighbours leaving home on his moped on a rainy day' (brand not stated)"}
for r in ST["recordings"]:
    for k, how in FS.items():
        if k in r.get("url", ""):
            r["verifierCheck"] = chk("verified", how)
            if "analysis" in r:
                r["analysis"]["verifierNote"] = "pitch-to-rpm assumes one firing per revolution and that the strongest periodicity is the firing rate; not re-run by the verifier (derived)"
ST["tuning"]["verifierCheck"] = chk("unverifiable", "aftermarket dealer pages and prices not re-fetched in this pass; the factory main jet 53 (and 54 alternative) for the A35 is now confirmed by OBN-SPRINT-TARGA-2001 p.19")
save("sound-tuning.json", ST)
print("sound-tuning marked")
