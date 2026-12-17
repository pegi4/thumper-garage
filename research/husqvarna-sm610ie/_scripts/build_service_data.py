# Build service-data.json and dimensions.json for the Husqvarna SM 610 i.e. (2007-2009).
# Values are transcribed from the workshop-manual text layer (text/wm2007-8000A7918.paged.txt),
# the owner's manual (ManualsLib 1072625, read page by page), the 2008 brochures and the dealer fiche.
# Run: python3 -I _scripts/build_service_data.py <bike-dir>
import json, sys, os

BIKE = sys.argv[1]
TODAY = '2026-12-17'

SOURCES = [
    {"id": "WM", "title": "Husqvarna Workshop Manual SM 610 / TE 610 I.E. (MV Agusta Motor S.p.A.), five languages IT/EN/FR/DE/ES",
     "edition": "Part No. 8000 A7918, 1st edition 02-2007", "language": "it/en/fr/de/es",
     "url": "https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html",
     "file": "text/wm2007-8000A7918.paged.txt (text layer of all 503 pages, from raw/manualslib-mx-wm2007/pages/pNNN.json)",
     "pages": 503, "nature": "oem-manual (manual archive mirror, page text layer + page images)",
     "page_ref_format": "printed section page (e.g. A.4) + pdf page", "validity": "SM 610/2007 39 kW VIN ZCGA1AFEKP7V400000-, SM 610/2007 22 kW ZCGA101AB7006000-, TE 610 E 39 kW ZCGA1EAEKP7V300000-, TE 610 E 22 kW ZCGA101AA7006000- (page a.1, pdf 3)"},
    {"id": "OM", "title": "Husqvarna owner's manual TE 610 i.e. / SM 610 i.e. (five languages)",
     "edition": "print stamp 26-09-2007 (MY2008 issue; catalogue no. for 2008-09 owner's manual 8000B0836, for 2007 8000A7920 per fiche)",
     "language": "it/en/fr/de/es", "url": "https://www.manualslib.com/manual/1072625/Husqvarna-Dual-Purpose-Te-610-I-E.html",
     "file": None, "pages": 306, "nature": "oem-manual (manual archive site; read online pages 8, 9, 10, 64, 68, 190, 191; no local copy - download needs captcha)"},
    {"id": "BR08", "title": "Husqvarna 2008 Supermotard brochure, English ('Folder SM ING', Nov 2007)",
     "edition": "MY2008", "language": "en", "url": "https://web.archive.org/web/2008/http://www.husqvarna-motorcycles.com/cataloghi/22_29_3.pdf",
     "file": "raw/wayback-husqvarna-motorcycles-com/cataloghi/22_29_3.pdf", "pages": 16, "nature": "oem-brochure"},
    {"id": "BR08de", "title": "Husqvarna 2008 Enduro/Dual-purpose brochure, German (TE 610 i.e. data)",
     "edition": "MY2008", "language": "de", "url": "https://web.archive.org/web/2008/http://www.husqvarna-motorcycles.com/cataloghi/20_25_3.pdf",
     "file": "raw/wayback-husqvarna-motorcycles-com/cataloghi/20_25_3.pdf", "nature": "oem-brochure"},
    {"id": "WEB08", "title": "husqvarna-motorcycles.com official SM 610 i.e. model page (EN/IT), archived 2008-03-27 and 2009-01-17",
     "url": "https://web.archive.org/web/20080327164345/http://www.husqvarna-motorcycles.com/ver/_vti_g5_41.html",
     "file": "raw/wayback-husqvarna-motorcycles-com/ver__vti_g5_41_20080327164345.html (+ _g3_41 IT, _g5_41_20090117)", "nature": "oem-brochure (factory web page)"},
    {"id": "PC", "title": "Husqvarna parts fiche (c8software dealer microfiche, Hunter Valley Motorsports AU): 2007 TE-E Dual Purpose / SM-S IE 610, 2008 + 2009 TE-SM IE 610",
     "url": "https://www.huntervalleymotorsports.com.au/c8/husqvarna/2009/te-sm-ie-610/", "file": "parts/c8-2007.json, parts/c8-2008.json, parts/c8-2009.json; parts.json",
     "nature": "oem-parts-catalogue (dealer fiche reproduction of Husqvarna catalogue, incl. diagram images in fiche/)"},
    {"id": "OM06", "title": "Husqvarna owner's manual SM 610 S / TE 610 (carburettor model, 2006)",
     "url": "https://web.archive.org/web/2008/http://www.husqvarna-motorcycles.com/cataloghi/15_15_3.pdf",
     "file": "raw/wayback-husqvarna-motorcycles-com/cataloghi/15_15_3.pdf", "nature": "oem-manual (predecessor, used only for cross-checks)"},
]

def S(doc, page):
    return {"doc": doc, "page": page}

# row: (item, value, unit, standard, limit, src(list of (doc,page)), kind, verified, verification, applies, note)
SEC = {}
def add(sec, item, value, unit=None, standard=None, limit=None, src=(), kind='oem-manual', verified=True,
        verification=None, applies='SM 610 i.e. 2007-2009 (and TE 610 i.e. unless stated)', note=None):
    r = {"item": item, "value": value, "unit": unit, "standard": standard, "service_limit": limit,
         "source": [S(d, p) for d, p in src] if len(src) != 1 else S(*src[0]), "kind": kind,
         "applies": applies, "verified": verified,
         "verification": verification or (f"value read in the IT and EN columns of the same WM page (two languages agree) [{TODAY}]" if verified else None)}
    if note: r["note"] = note
    SEC.setdefault(sec, []).append(r)

OMV = f"WM value agrees with OM spec table (IT p.8-9, DE p.190-191, EN p.68) [{TODAY}]"

# ---------------- general dimensions ----------------
gd = 'general_dimensions'
for it, sm, te in [("Wheelbase", 1485, 1505), ("Overall length", 2080, 2200), ("Overall width (max., handlebar)", 820, 820),
                   ("Overall height (max.)", 1190, 1240), ("Seat height", 910, 940), ("Ground clearance (min.)", 245, 295)]:
    add(gd, it + " - SM 610", sm, "mm", src=[("WM", "A.15 (pdf 25, dimensioned photo)"), ("OM", "p.8-9 IT / p.190-191 DE")], applies="SM 610 i.e.", verification=OMV)
    add(gd, it + " - TE 610", te, "mm", src=[("WM", "A.15 (pdf 25, dimensioned photo)"), ("OM", "p.8-9 IT / p.190-191 DE")], applies="TE 610 i.e. (for comparison)", verification=OMV)
add(gd, "Weight, kerb without fuel - SM 610", 142.5, "kg", src=[("WM", "A.15 (pdf 25)"), ("OM", "p.9 IT 'Peso a secco'"), ("BR08", "spec page 'kerb weight'")], applies="SM 610 i.e.",
    verification=f"WM: 'Kerb weight, without fuel ... SM 610 kg 142,5'; OM labels the same 142,5 kg 'Peso a secco'/'Trockengewicht' (dry); BR08 'kerb weight' [{TODAY}]",
    note="label conflict: WM = kerb weight without fuel, OM = dry weight. Same number in all three.")
add(gd, "Weight, kerb without fuel - TE 610", 140.5, "kg", src=[("WM", "A.15 (pdf 25)"), ("OM", "p.9")], applies="TE 610 i.e.", verification=OMV)

# ---------------- engine general ----------------
eg = 'engine_general'
add(eg, "Engine type", "4-stroke, single cylinder, liquid cooled, SOHC 4 valves (rocker arms), balancer shaft", src=[("WM", "A.4 (pdf 14); N.4 (pdf 453); H.33 (pdf 232)")])
add(eg, "Bore", 98, "mm", src=[("WM", "A.4 (pdf 14)"), ("OM", "p.8")], verification=OMV, note="BR08 spec table prints 97 x 76.4 mm - typo (576 cm3 needs 98 mm)")
add(eg, "Stroke", 76.4, "mm", src=[("WM", "A.4 (pdf 14)"), ("OM", "p.8")], verification=OMV)
add(eg, "Displacement", 576.28, "cm3", src=[("WM", "A.4 (pdf 14)")])
add(eg, "Compression ratio", "11:1", src=[("WM", "A.4 (pdf 14)"), ("OM", "p.8")], verification=OMV)
add(eg, "Valve angle to cylinder axis, intake", 20, "deg", src=[("WM", "A.4 (pdf 14)")])
add(eg, "Valve angle to cylinder axis, exhaust", 20, "deg", src=[("WM", "A.4 (pdf 14)")])
add(eg, "Fuel system", "indirect electronic injection (Mikuni), single injector, M.A.Q.S. sensor block (manifold pressure + TPS + air temperature), closed-loop lambda", src=[("WM", "A.4, A.14 (pdf 14, 24)"), ("WEB08", "EN model page")],
    verification=f"WM 'indirect electronic injection feed'; WEB08 'developed in collaboration with Mikuni', 'closed loop lambda probe' [{TODAY}]")
add(eg, "Throttle body bore", 42, "mm", src=[("BR08", "spec page (Ø 42 mm)"), ("BR08de", "TE 610 data")], kind='oem-brochure', verified=True,
    verification=f"both 2008 brochures (EN SM, DE TE) print the same throttle-body diameter [{TODAY}]; not stated in WM text")
add(eg, "Throttle body part no.", "8000A6761", src=[("PC", "2007/2009 throttle-body")], kind='oem-manual', verification=f"same number in 2007 and 2008-09 fiche [{TODAY}]")
add(eg, "Injector part no.", "8000A9264", src=[("PC", "throttle-body")], verification=f"fiche [{TODAY}]")
add(eg, "Lubrication", "forced, twin lobe pump (delivery + scavenge), two mesh filters + cartridge filter, oil in crankcase/gearbox (common)", src=[("WM", "A.4 (pdf 14); O.1-O.3 (pdf 456-458)")])
add(eg, "Cooling", "liquid, double radiator, electric fan, expansion tank; water pump impeller on camshaft", src=[("WM", "A.4 (pdf 14); H.29 (pdf 228)")])
add(eg, "Thermostat opening (approx.)", 75, "degC", src=[("WM", "N.4 (pdf 453)")], note="'cooling liquid reaches about 75°C ... passes in the heat exchangers'")
add(eg, "Electric fan switch-on (approx.)", 90, "degC", src=[("WM", "N.4 (pdf 453)")])
add(eg, "Ignition", "electronic inductive discharge, digitally controlled variable advance (ECU-integrated)", src=[("WM", "A.4 (pdf 14)")])
add(eg, "Starting", "electric", src=[("WM", "A.4 (pdf 14)")])
add(eg, "Spark plug", "NGK CPR8E", src=[("WM", "A.4 (pdf 14)"), ("OM", "p.8")], verification=OMV)
add(eg, "Spark plug gap", [0.55, 0.65], "mm", src=[("WM", "A.4 (pdf 14)")])
add(eg, "Idle speed", 1600, "rpm", src=[("WM", "D.8 (pdf 68)")], note="EN 'until the idle condition of 1,600 r.p.m. is reached' (idle screw right side behind air filter box)")
add(eg, "Tachometer full-scale / MAX ENGINE r.p.m. warning light", 8250, "rpm", src=[("WM", "M.34 (pdf 395)")],
    note="'MAX ENGINE r.p.m. warning light ... 8250 r.p.m. approx.' - closest published redline figure; no official rev-limit value in text")
add(eg, "Run-in limit (first 1500 km)", 5500, "rpm", src=[("WM", "M.34 (pdf 395)")])
add(eg, "Compression pressure, minimum", 8, "bar", src=[("WM", "D.7 (pdf 67)")], note="113 psi; wide-open throttle, electric starter")
add(eg, "Power (homologation versions)", "39 kW and 22 kW (A2/learner) versions", src=[("WM", "a.1 validity (pdf 3)"), ("PC", "wiring-harness ECU rows 'SM EUR 22 KW'")],
    verification=f"WM validity list + fiche ECU variants [{TODAY}]", note="39 kW = 53 PS. No power/torque curve published in WM/OM/BR08. Secondary sites quote 36-44 kW / 50-53 Nm - unverified, not used.")
add(eg, "Maximum power (factory brochure)", None, src=[("BR08", "spec page")], kind='oem-brochure', verified=False, verification=None,
    note="BR08 spec table (pages/brochure2008-sm-en-spec-15.png) has no power or torque row; no OEM power curve found. Only the 39 kW / 22 kW homologation classes are documented.")
add(eg, "Cam lobe height H, intake (new / limit)", 33.410, "mm", standard=33.410, limit=33.1, src=[("WM", "G.26 (pdf 177)")])
add(eg, "Cam lobe height H, exhaust (new / limit)", 33.198, "mm", standard=33.198, limit=32.9, src=[("WM", "G.26 (pdf 177)")])
add(eg, "Valve timing (degrees)", None, src=[("WM", "H.27 (pdf 226)")], verified=False, verification=None,
    note="not published as degrees: WM aligns cam-gear notch with head-cover face (figure only, page image pages/wm2007-p226.jpg). Not found in any public source.")

# ---------------- valves ----------------
vg = 'valves_guides_springs'
add(vg, "Valve clearance cold, intake", 0.05, "mm", src=[("WM", "A.4 (pdf 14); D.5 (pdf 65)"), ("OM", "p.8")], verification=OMV)
add(vg, "Valve clearance cold, exhaust", 0.05, "mm", src=[("WM", "A.4 (pdf 14); D.5 (pdf 65)")])
add(vg, "Valve seat contact width W", [1.0, 1.2], "mm", standard=[1.0, 1.2], limit=[1.6, 1.8], src=[("WM", "G.8 (pdf 159)")], note="'W=1,6÷1,8 mm (a nuovo 1,0÷1,2 mm)'")
add(vg, "Valve stem protrusion Y, intake", [38.85, 38.87], "mm", src=[("WM", "G.11 (pdf 162)")])
add(vg, "Valve stem protrusion Y, exhaust", [38.84, 38.86], "mm", src=[("WM", "G.11 (pdf 162)")])
add(vg, "Valve seat interference fit, intake", [0.119, 0.160], "mm", src=[("WM", "G.13 (pdf 164)")], note="oversize seats +0.03 (white) / +0.06 (red)")
add(vg, "Valve seat interference fit, exhaust", [0.110, 0.160], "mm", src=[("WM", "G.13 (pdf 164)")])
add(vg, "Valve stem-guide clearance, intake", [0.020, 0.046], "mm", standard=[0.020, 0.046], limit=0.090, src=[("WM", "G.14 (pdf 165)")])
add(vg, "Valve stem-guide clearance, exhaust", [0.030, 0.056], "mm", standard=[0.030, 0.056], limit=0.110, src=[("WM", "G.14 (pdf 165)")])
add(vg, "Valve guide outer diameter", 12, "mm", src=[("WM", "G.15 (pdf 166)")], note="interference 0.022-0.051; oversize +0.025 (red) / +0.050 (blue)")
add(vg, "Valve guide installed height C (intake and exhaust)", 47, "mm", src=[("WM", "G.15 (pdf 166)")])
add(vg, "Valve spring free length, inner", 36.5, "mm", standard=36.5, limit=34, src=[("WM", "G.18 (pdf 169)")])
add(vg, "Valve spring free length, outer", 43.1, "mm", standard=43.1, limit=42, src=[("WM", "G.18 (pdf 169)")])
add(vg, "Valve spring squareness, max", 1.5, "mm", src=[("WM", "G.18 (pdf 169)")])
add(vg, "Valve stem run-out / head run-out limits", "0.05 / 0.03", "mm", src=[("WM", "G.17 (pdf 168)")], note="two 'Limite di servizio' values on the page (0,05 mm; 0,03 mm); figure assigns them")

ch = 'camshaft_rocker_cylinder_head'
add(ch, "Cylinder head distortion limit", 0.05, "mm", src=[("WM", "G.7 (pdf 158)")])
add(ch, "Camshaft run-out limit", 0.1, "mm", src=[("WM", "G.26 (pdf 177)")])
add(ch, "Rocker shaft clearance, max", 0.1, "mm", src=[("WM", "G.22 (pdf 173)")])
add(ch, "Rocker arm end play", [0.1, 0.3], "mm", src=[("WM", "H.30 (pdf 229)")], note="shims 0.3/0.4/0.5/0.6 mm")
add(ch, "Valve play indicating worn rocker needle bearing pin", [0.15, 0.20], "mm", src=[("WM", "G.25 (pdf 176)")])

cp = 'cylinder_piston_rings'
add(cp, "Cylinder bore measuring height A (from top)", 10, "mm", src=[("WM", "G.30 (pdf 181)")])
add(cp, "Cylinder taper / ovality, wear limit", 0.05, "mm", src=[("WM", "G.28 (pdf 179)")])
add(cp, "Piston diameter measuring height B (from skirt base)", 14, "mm", src=[("WM", "G.31 (pdf 182)")])
add(cp, "Piston-to-cylinder clearance", [0.04, 0.06], "mm", standard=[0.04, 0.06], limit=0.12, src=[("WM", "G.31 (pdf 182)")], note="cylinder and piston supplied matched")
add(cp, "Piston pin to con-rod small-end bush clearance", [0.012, 0.027], "mm", standard=[0.012, 0.027], limit=0.055, src=[("WM", "G.33 (pdf 184)")])
add(cp, "Ring end gap, compression rings", [0.30, 0.50], "mm", standard=[0.30, 0.50], limit=0.9, src=[("WM", "G.35 (pdf 186)")])
add(cp, "Ring end gap, oil scraper", [0.20, 0.70], "mm", standard=[0.20, 0.70], limit=0.9, src=[("WM", "G.35 (pdf 186)")])
add(cp, "Ring thickness A (top)", [0.97, 0.99], "mm", src=[("WM", "G.35 (pdf 186)")])
add(cp, "Ring thickness B (2nd)", [1.47, 1.49], "mm", src=[("WM", "G.35 (pdf 186)")])
add(cp, "Ring thickness C (oil)", [1.85, 2.00], "mm", src=[("WM", "G.35 (pdf 186)")])
add(cp, "Ring side clearance A / B", [0.02, 0.06], "mm", standard=[0.02, 0.06], limit=0.2, src=[("WM", "G.36 (pdf 187)")])
add(cp, "Ring side clearance C (oil)", [0.01, 0.18], "mm", standard=[0.01, 0.18], limit=0.4, src=[("WM", "G.36 (pdf 187)")])

cc = 'conrod_crankshaft_balancer'
add(cc, "Con-rod big-end radial play", [0.026, 0.036], "mm", standard=[0.026, 0.036], limit=0.080, src=[("WM", "G.37 (pdf 188)")])
add(cc, "Con-rod big-end axial play", [0.50, 0.70], "mm", standard=[0.50, 0.70], limit=0.80, src=[("WM", "G.37 (pdf 188)")])
add(cc, "Small-end bush interference in rod", [0.049, 0.095], "mm", src=[("WM", "G.40 (pdf 191)")])
add(cc, "Small-end bush reamed ID (= piston pin dia. class)", [24.000, 24.021], "mm", src=[("WM", "G.40 (pdf 191)")], note="implies 24 mm piston pin")
add(cc, "Crankshaft run-out", "< 0.02", "mm", standard="< 0.02", limit=0.05, src=[("WM", "G.39 (pdf 190)")])
add(cc, "Balancer shaft journal wear limits ØA / ØB / ØC / ØD", "16.945 / 19.965 / 19.965 / 19.960", "mm", src=[("WM", "G.38 (pdf 189)")], note="max alignment error 0.02 mm")
add(cc, "Balancer timing", "key on crankshaft, drive gear; marks on crank gear and balancer gear must coincide", src=[("WM", "H.33 (pdf 232)")], note="gear-driven single balancer shaft; image pages/wm2007-p232.jpg")
add(cc, "Connecting rod length (centre distance)", None, "mm", src=[("WM", "G.37-G.40")], verified=False, verification=None, note="not published in WM text; not found in public sources")
add(cc, "Crank layout / firing", "single cylinder: one firing per 720 deg crank; single gear-driven balancer", src=[("WM", "A.4; H.33")], kind='derived', verification=f"derived from single-cylinder 4-stroke + balancer listing [{TODAY}]")

# ---------------- transmission ----------------
td = 'transmission_drive'
add(td, "Clutch", "multi-plate in oil bath, cable operated", src=[("WM", "A.6 (pdf 16)")])
add(td, "Primary drive teeth", "32/75", src=[("WM", "A.7 (pdf 17)")])
add(td, "Primary ratio", 2.343, src=[("WM", "A.7 (pdf 17)")])
for g, r, z in [(1, 2.615, "34/13"), (2, 1.812, "29/16"), (3, 1.350, "27/20"), (4, 1.091, "24/22"), (5, 0.916, "22/24"), (6, 0.769, "20/26")]:
    add(td, f"Gear ratio {g}", r, src=[("WM", "A.7 (pdf 17)"), ("OM", "p.8")], note=f"teeth z {z}", verification=OMV)
add(td, "Final drive (std)", "15/45 = 3.000", src=[("WM", "A.7 (pdf 17)")],
    note="PC 2008-09 lists SM rear sprockets 43T (8A00A4859) and 44T (8B00A4859) for SM, 45T as STD (8G0096837) - conflict: WM says 45")
for g, r in [(1, 18.389), (2, 12.744), (3, 9.492), (4, 7.670), (5, 6.445), (6, 5.409)]:
    add(td, f"Total drive ratio {g}", r, src=[("WM", "A.7 (pdf 17)")])
add(td, "Drive chain", "5/8 x 1/4 in (520) O-ring; SM 112 links, TE 114 links", src=[("WM", "A.7 (pdf 17)"), ("PC", "rear-wheel ref 19")],
    verification=f"WM + fiche chain rows REGINA 135ORNX112 / DID 5/8X6.5-112 [{TODAY}]")
add(td, "Clutch lever-to-crankcase setting L", [110.5, 112.5], "mm", src=[("WM", "D.19 (pdf 79)")])
add(td, "Clutch lever free play", [3, 5], "mm", src=[("WM", "D.20 (pdf 80)")], note="EN '0.12 ÷ 0.20 in. idle stroke'")

# ---------------- electrical ----------------
el = 'electrical'
for it, v in [("Generator", "12 V 340 W"), ("Starter motor", "12 V 700 W"), ("Battery", "12 V 12 Ah"), ("Fuses", "4 x 15 A + 1 x 20 A"),
              ("Headlamp SM", "halogen two-filament 12 V 55/60 W (H4) + 12 V 5 W parking"), ("Tail / stop / plate", "12 V 5/21 W, plate 12 V 5 W"), ("Turn signals", "12 V 10 W")]:
    add(el, it, v, src=[("WM", "A.14 (pdf 24); M.8 (pdf 369)")])
add(el, "Injection system components", "ECU, coolant temp sensor, lambda (O2) sensor with heater, gear-position sensor, M.A.Q.S. (pressure + TPS + air temp), tilt sensor (SM 610 only), injector, fuel pump in tank", src=[("WM", "A.14 (pdf 24); M.76 (pdf 437)")])
add(el, "ECU variants", "CCG/CCB: EUR, EUR 22 kW, USA, AUS, JPN, JPN 22 kW", src=[("PC", "2009 wiring-harness ref 23 (8000B1867 family)")], verification=f"fiche [{TODAY}]")
add(el, "Regulated voltage (>3000 rpm)", [12.5, 15.1], "V", src=[("WM", "M.14 (pdf 375)")])
add(el, "Pick-up coil resistance", 100, "ohm", src=[("WM", "M.14 (pdf 375)")], note="+/-20% at 20°C")
add(el, "Stator winding resistance (each pair of 3 wires)", 0.21, "ohm", src=[("WM", "M.14 (pdf 375)")], note="+/-15% at 20°C")
add(el, "Ignition coil primary resistance", 4.5, "ohm", src=[("WM", "M.26 (pdf 387)")], note="+/-15%")
add(el, "Ignition coil secondary resistance", 19.5, "kohm", src=[("WM", "M.26 (pdf 387)")], note="+/-20%, without cap")
add(el, "Plug cap resistance", 5, "kohm", src=[("WM", "M.26 (pdf 387)")])
add(el, "Starter free-running check", "11.5 V, 22 A, 7000 rpm", src=[("WM", "M.18 (pdf 379)")])
add(el, "Fuel reserve sensor resistance", 1.3, "kohm", src=[("WM", "M.84 (pdf 445)")])
add(el, "Relay coil resistance", 80, "ohm", src=[("WM", "M.85 (pdf 446)")])
add(el, "Diagnosis software kit", "8000 A9634 (PC-ECU cable; TPS idle adjustment + feedback adjustment after throttle-body replacement)", src=[("WM", "M.76 (pdf 437)")])
add(el, "Fuel reserve warning", 3, "l", src=[("WM", "M.34 (pdf 395)")], note="instrument warning light; capacities table says reserve 3.6 l")

# ---------------- chassis ----------------
fr = 'frame_steering'
add(fr, "Frame", "single-beam steel round tubes splitting near the exhaust (double cradle closed), light-alloy bolt-on rear subframe", src=[("WM", "A.9 (pdf 19); Y.3 (pdf 476)"), ("OM", "p.8")],
    verification=f"WM A.9/Y.3; OM IT says rear subframe 'in tubi a sezione quadrata in lega leggera' (square-section alloy tubes) [{TODAY}]")
add(fr, "Steering lock angle", 39, "deg each side", src=[("WM", "A.9 (pdf 19)"), ("OM", "p.8")], verification=OMV)
add(fr, "Steering axis angle (rake) SM", 27, "deg", src=[("WM", "A.9 (pdf 19)"), ("OM", "p.8")], applies="SM 610", verification=OMV)
add(fr, "Steering axis angle (rake) TE", 28, "deg", src=[("WM", "A.9 (pdf 19)")], applies="TE 610")
add(fr, "Steering axis angle, bare frame check", 29, "deg", src=[("WM", "Y.4-Y.5 (pdf 477-478)")], note="frame alignment drawing value (frame alone, not running geometry)")
add(fr, "Trail SM", 70, "mm", src=[("WM", "A.9 (pdf 19)"), ("OM", "p.8")], applies="SM 610", verification=OMV)
add(fr, "Trail TE", 98, "mm", src=[("WM", "A.9 (pdf 19)")], applies="TE 610")
add(fr, "Steering stem nut torque", [78.4, 88.3], "Nm", src=[("WM", "D.26 (pdf 86)")])
add(fr, "Steering head clamp screws (4)", [22.5, 26.5], "Nm", src=[("WM", "D.26 (pdf 86)")])

fs = 'front_suspension'
add(fs, "Fork", "Marzocchi upside-down, 45 mm stanchions, leading axle, compression + rebound adjustable", src=[("WM", "A.9 (pdf 19)"), ("OM", "p.8")], verification=OMV)
add(fs, "Fork travel on leg axis SM", 250, "mm", src=[("WM", "A.9 (pdf 19)")], applies="SM 610")
add(fs, "Fork travel TE", 300, "mm", src=[("WM", "A.9 (pdf 19)")], applies="TE 610")
add(fs, "Fork oil", "AGIP FORK 7.5 (SAE 7.5; SAE 5 cold climate)", src=[("WM", "A.16 (pdf 26)")])
add(fs, "Fork oil level A", 100, "mm", src=[("WM", "A.16 (pdf 26), A.18")])
add(fs, "Fork spring (SM)", "K = 5.0 N/mm (8000A2228)", src=[("PC", "2007 front-fork ref 12")], verification=f"fiche row 'SPRING, FRONT FORK K=5.0 N/MM' [{TODAY}]")

rs = 'rear_suspension'
add(rs, "Rear suspension", "light-alloy swing arm, progressive linkage, Sachs mono-shock with coil spring; preload, compression (high+low speed) and rebound adjustable", src=[("WM", "A.9 (pdf 19)")])
add(rs, "Rear wheel travel SM", 290, "mm", src=[("WM", "A.9 (pdf 19)")], applies="SM 610")
add(rs, "Rear wheel travel TE", 320, "mm", src=[("WM", "A.9 (pdf 19)")], applies="TE 610")
add(rs, "Shock oil", "AGIP FORK 2.5", src=[("WM", "A.16 (pdf 26)")])
add(rs, "Rear sag, cold shock", 90, "mm", src=[("WM", "D.31 (pdf 91)")], note="85-87 mm with warm shock")
add(rs, "Shock spring installed length L", [234.5, 237.5], "mm", src=[("WM", "D.33 (pdf 93)")])

br = 'brakes'
add(br, "Front brake SM", "floating drilled disc Ø320 mm, fixed caliper, pad area 39.6 cm2", src=[("WM", "A.9 (pdf 19)"), ("OM", "p.8")], applies="SM 610", verification=OMV)
add(br, "Front brake TE", "fixed drilled disc Ø260 mm, floating caliper, pad area 32.4 cm2", src=[("WM", "A.9 (pdf 19)")], applies="TE 610")
add(br, "Rear brake", "floating disc Ø220 mm, floating caliper, pad area 29.5 cm2; pedal + pump on right side", src=[("WM", "A.9 (pdf 19)"), ("OM", "p.8")], verification=OMV,
    note="BR08 (2008 SM brochure) prints rear disc 240 mm - conflict; fiche disc 8000A0692 has no size in name")
add(br, "Brake fluid", "AGIP BRAKE 4 (DOT 4)", src=[("WM", "A.16 (pdf 26)")])
add(br, "Rear brake pedal free play", 5, "mm", src=[("WM", "D.24 (pdf 84)")])

wt = 'wheels_tyres'
add(wt, "Front rim SM", "Sanremo light alloy 3.50 x 17", src=[("WM", "A.9 (pdf 19)"), ("PC", "front-wheel-sm610 ref 2 'RIM 3.5X17'")], applies="SM 610", verification=OMV)
add(wt, "Rear rim SM", "Sanremo light alloy 4.25 x 17", src=[("WM", "A.9 (pdf 19)"), ("PC", "rear-wheel ref 12 'RIM 4.25X17'")], applies="SM 610", verification=OMV)
add(wt, "Front tyre SM", "120/70-17 Pirelli MTR 21 Diablo / Dunlop D208 F", src=[("WM", "A.9 (pdf 19)"), ("OM", "p.9")], applies="SM 610", verification=OMV)
add(wt, "Rear tyre SM", "150/60-17 Pirelli MTR 22 Diablo / Dunlop D208", src=[("WM", "A.9 (pdf 19)")], applies="SM 610",
    verification=f"WM IT+EN [{TODAY}]", note="OM (2008 issue) prints rear 'Pirelli MTR 01 Diablo' - model-year tyre change or OM typo")
add(wt, "TE rims / tyres", "Takasago Excel 1.6x21 / 2.5x18 (PC 2009: 2.15x18); Metzeler MCE Karoo or Pirelli MT21 90/90-21, 140/80-18", src=[("WM", "A.9 (pdf 19)"), ("PC", "rear-wheel ref 12 TE")], applies="TE 610")
for it, v in [("Cold pressure SM front, solo", 1.8), ("Cold pressure SM front, with passenger", 2.0), ("Cold pressure SM rear, solo", 2.0),
              ("Cold pressure SM rear, with passenger", 2.2), ("Cold pressure SM front, racing", 1.4), ("Cold pressure SM rear, racing", 1.6)]:
    add(wt, it, v, "kg/cm2 (bar)", src=[("WM", "A.9 (pdf 19)"), ("OM", "p.9")], applies="SM 610", verification=OMV)
add(wt, "Wheel axle run-out (per 100 mm)", "< 0.1", "mm", standard="< 0.1", limit=0.2, src=[("WM", "Y.24 (pdf 497)")])
add(wt, "Rim lateral / radial run-out", "< 0.5 / < 0.8", "mm", limit=2, src=[("WM", "Y.26 (pdf 499)")])

cap = 'capacities'
add(cap, "Fuel tank incl. reserve", 12.5, "l", src=[("WM", "A.16 (pdf 26)"), ("OM", "p.9")], verification=OMV, note="unleaded 98 RON")
add(cap, "Fuel reserve", 3.6, "l", src=[("WM", "A.16 (pdf 26)"), ("OM", "p.9")], verification=OMV)
add(cap, "Engine/gearbox oil with filter change", 2.0, "l", src=[("WM", "A.16 (pdf 26)")], note="AGIP RACING 4T SAE 10W-60")
add(cap, "Engine/gearbox oil, oil only", 1.8, "l", src=[("WM", "A.16 (pdf 26)")])
add(cap, "Coolant", 1.35, "l", src=[("WM", "A.16 (pdf 26)")], note="AGIP COOL")

# ---------------- exhaust / intake (sound-sim relevant) ----------------
ex = 'exhaust_intake'
add(ex, "Exhaust ports", "2 exhaust ports -> two front pipes LH (8000A5251) + RH (8000A5252) -> central Y pipe 'exhaust muffler pipe fitting' 8000A7907 with O2 sensor 8000A6741 -> single silencer", src=[("WM", "E.8 (pdf 103)"), ("PC", "exhaust-system refs 1-15")],
    verification=f"WM removal text (front pipes 12+13, central pipe 14, silencer) + fiche [{TODAY}]")
add(ex, "Silencer (homologated, Euro 3, with catalyst)", "8000A7909", src=[("PC", "exhaust-system ref 13/15"), ("WEB08", "'catalyser redesigned ... Euro 3'")], verification=f"fiche + factory page [{TODAY}]")
add(ex, "Silencer FULL POWER (off-road)", "8000A8485", src=[("PC", "exhaust-system ref 13/15 note 'FULL POWER'")], verification=f"fiche [{TODAY}]")
add(ex, "Silencer side", "LEFT, high under the left side panel (same side as chain and side stand); medium confidence", src=[("WM", "E.8 (pdf 103) removal photo, left side"), ("BR08", "img-014 close-up (chain + side stand + silencer on same side)")],
    verified=False, verification=None, note="CONFLICT: right-facing studio photos (WM A.15 pdf 25, BR08 img-005) also show the silencer on the near side, although the rear disc (right side) is visible there; those images may be mirrored. Check a real bike / more photos before modelling.")
add(ex, "Exhaust fastening torques", "front pipes to head M6 10.4 Nm; silencer screw M6 10.4 Nm", src=[("WM", "X.8-X.9 (pdf 471-472)")])
add(ex, "Intake", "air box with foam filter (800092948) -> rubber intake duct (8000A8143) -> 42 mm throttle body -> intake manifold 8000A6762 on head (2 screws 12 Nm)", src=[("PC", "intake / throttle-body / cylinder-head"), ("WM", "H.31 (pdf 230)"), ("BR08", "Ø42")],
    verification=f"fiche + WM [{TODAY}]", note="2007 fiche cylinder-head ref 11 still lists 'CARBURETOR UNION TC610 KEIHIN' 8000A9603 - likely carry-over text; 2008-09 'MANIFOLD, INTAKE' 8000A6762")
add(ex, "Header pipe diameters / lengths, silencer dimensions", None, "mm", src=[("WM", "E.8"), ("PC", "exhaust-system")], verified=False, verification=None,
    note="not published. Photo estimate in dimensions.json (silencer ~0.52 m long) tagged estimated.")

# ---------------- model year changes ----------------
my = 'model_year_changes'
add(my, "MY2007", "first SM 610 i.e. (Euro 3, Mikuni EFI); fiche set 047 'TE-E Dual Purpose - SM-S IE 610'; graphics black-white-red, gray, yellow-blue", src=[("PC", "2007 index"), ("WM", "a.1 (pdf 3) validity 2007 VINs")], verification=f"fiche + WM [{TODAY}]")
add(my, "MY2008", "Tommaselli tapered handlebar without crossbar, new risers on clamps; new frame 8A00B0844 (2007: 8A00A7801); new seat; colours red/white and dark grey", src=[("WEB08", "EN/IT 2008 page"), ("PC", "2008 diff vs 2007 (parts.json yearDifferences)")],
    verification=f"factory page text + fiche part-number differences [{TODAY}]")
add(my, "MY2009", "carry-over: fiche 2009 identical to 2008 (set 051); price list 2009 red/white EUR 7,920, black EUR 8,019 (sold as 'SM 610IE 2008')", src=[("PC", "2008 vs 2009 comparison"), ("WEB08", "promo pages _vti_g3_SM610IE(b)")],
    verification=f"parts lists identical part-by-part [{TODAY}]")
add(my, "MY2010", "no SM 610 i.e. in AU 2010 fiche (TE/SMS 630 replaces it). Some secondary sites list a 2010 SM 610 i.e. - unconfirmed", src=[("PC", "2010 index")], verified=False, verification=None)

# ---------------- torques ----------------
tq = json.load(open(os.path.join(BIKE, 'text', 'wm2007-torques.json')))
for r in tq:
    name = r['item_en']
    if name in ('MOTEUR', 'Cylinder head fastening nut'):
        name = 'Cylinder head fastening nut'
    if name == 'CHASSIS':
        name = 'Rear frame lower fastening screw'
    note = None
    if 'Layshaft' in name:
        note = "manual prints 70 Nm with 0.72 Kgm / 5.2 ft-lb in the same row (internal inconsistency; 70 Nm = 7.1 Kgm)"
    sec = 'tightening_torque_engine' if r['group'] == 'engine' else 'tightening_torque_chassis'
    add(sec, name + f" ({r['thread']}" + (f", {r['threadlocker']}" if r['threadlocker'] else '') + ")",
        r['torque_Nm'], 'Nm', src=[("WM", f"{r['manualPage']} (pdf {r['pdfPage']})")], note=note,
        verification=f"parsed from WM X-table text layer, IT/EN names on same row [{TODAY}]")
for th, v in [("M4 steel on steel", 3), ("M5 steel on steel", 6), ("M6 steel on steel", 10.5), ("M8 steel on steel", 26), ("M10 steel on steel", 52), ("M12 steel on steel", 100), ("M14 steel on steel", 145),
              ("M6 steel on aluminium/brass/copper", 6.5), ("M8 steel on aluminium/brass/copper", 16), ("M5 steel on plastic with metal spacer", 4), ("M6 steel on plastic with metal spacer", 6.5)]:
    add('torque_chart_generic', th, v, 'Nm', src=[("WM", "X.10 (pdf 473)")])
add('tightening_torque_engine', "Camshaft gear screws (2)", 25, "Nm", src=[("WM", "H.27 (pdf 226)")], note="+LOCTITE 242")
add('tightening_torque_engine', "Cylinder head cover screws", 9, "Nm", src=[("WM", "H.31 (pdf 230)")])
add('tightening_torque_engine', "Intake manifold to head screws", 12, "Nm", src=[("WM", "H.31 (pdf 230)")])
add('tightening_torque_engine', "Spark plug (twice)", [10, 12], "Nm", src=[("WM", "X.4 (pdf 467)")], note="MOLIKOTE HSC on thread; tighten, loosen, re-tighten")

out = {"bike": "Husqvarna SM 610 i.e. (Cagiva/MV Agusta-era, MY2007-2009, 576 cc EFI supermoto; TE 610 i.e. values given where the shared manual lists them)",
       "generated_by": "_scripts/build_service_data.py",
       "conventions": "mm unless unit says otherwise; value may be a [min,max] range; 'standard'/'service_limit' as printed. Page refs = printed section page + pdf page of the ManualsLib mirror. kind: oem-manual | oem-brochure | aftermarket-spec | derived | estimated. 'verified' = value read in two languages of the same page and/or agrees with a second OEM document.",
       "sources": SOURCES, "sections": SEC}
n = sum(len(v) for v in SEC.values())
out["totals"] = {"rows": n, "verifiedTrue": sum(1 for v in SEC.values() for r in v if r['verified']),
                 "bySection": {k: len(v) for k, v in SEC.items()}}
json.dump(out, open(os.path.join(BIKE, 'service-data.json'), 'w'), indent=1, ensure_ascii=False)
print('service rows', n, out['totals']['verifiedTrue'])
