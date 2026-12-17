"""Build service-data.json, dimensions.json, colours.json and sound-tuning.json for the
Tomos automatic_a3 family. All values below were read by this task from the documents named
in SOURCES (page/locator given); 'verified' means read directly in the factory document
(page image or its text layer), not taken from a secondary source.

usage: python3 -I build_data.py <family_dir>
"""
import json
import math
import sys
from pathlib import Path

F = Path(sys.argv[1])
DATE = "2026-12-17"

SOURCES = {
    "WM-A35": {"title": "TOMOS COLIBRI / A 35 workshop manual (Tovarna motornih vozil Tomos Koper, Slovenia; printed for PROMO d.o.o. Koper; US dealer stamp www.1977mopeds.com)", "lang": "en", "pages": 52,
               "url": "https://archive.org/download/manualzilla-id-6026062/6026062.pdf", "local": "raw/archiveorg/colibri_a35_wm.pdf", "text": "text/colibri_a35_wm.txt", "nature": "oem-manual"},
    "WPB-A3-NL": {"title": "Werkplaatshandboek TOMOS A3 (Tomos Nederland B.V.)", "lang": "nl", "pages": 19, "url": "https://wiki.tomosforum.nl/images/5/5f/Tomos_A3_werkplaatsboek.pdf",
                  "local": "raw/tomosforum/Tomos_A3_werkplaatsboek.pdf", "nature": "oem-manual (importer edition; scan on the tomosforum.nl wiki)"},
    "US-A3-ERM": {"title": "Workshop manual for models Tomos Automatic Bullet A3 SP / Silver Bullet A3 GM ... (US; 'Tomos A3 Engine Repair Manual')", "lang": "en", "pages": 31,
                  "url": "http://www.luckymopedmanuals.com/manuals/tomos/TomosA3EngineRepairManual.pdf", "local": "raw/lucky/TomosA3EngineRepairManual.pdf", "nature": "oem-manual (dealer-hosted scan)"},
    "US-BULLET-OM": {"title": "Tomos A3 Bullet / Bullet TT / Golden Bullet / Golden Bullet TT LX owner's manual (US)", "lang": "en", "pages": 25,
                     "url": "http://www.luckymopedmanuals.com/manuals/tomos/TomosBulletOwnersManual.pdf", "local": "raw/lucky/TomosBulletOwnersManual.pdf", "nature": "oem-manual (dealer-hosted scan)"},
    "KOK-1976": {"title": "Tomos range brochure 1976 (sr-hr), Osrednja knjižnica Koper, dLib URN:NBN:SI:IMG-0MZHJFCF", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-0MZHJFCF", "local": "raw/dlib/IMG-0MZHJFCF.txt (OCR)", "nature": "oem-brochure"},
    "KOK-A3M-1984": {"title": "Automatic 3 M leaflet (EN/UK, Dwek International), print code T-01-026-A, Tiskarna Jadran Koper 1984", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-NDHROROQ", "local": "raw/dlib/IMG-NDHROROQ.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-A3MS-1984": {"title": "Automatic 3 MS leaflet (EN/UK), T-01-023-A, 1984", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-PMBP4IWB", "local": "raw/dlib/IMG-PMBP4IWB.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-A3ML-1984": {"title": "Automatic 3 ML leaflet (EN/UK), T-01-024-A, 1984", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-16W0GYAI", "local": "raw/dlib/IMG-16W0GYAI.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-A3MS-1986UK": {"title": "Automatic 3MS leaflet (EN, Tomos Nederland B.V. U.K. Division Manchester), T-01-023-A, 1986", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-2F0YMPIT", "local": "raw/dlib/IMG-2F0YMPIT.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-A3MS-1986EX": {"title": "Automatic 3MS export leaflet (EN), T-01-036-A, Gorenjski tisk Kranj 1986", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-HVEFETHT", "local": "raw/dlib/IMG-HVEFETHT.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-A3ML-1986EX": {"title": "Automatic 3ML export leaflet (EN), T-01-037-A, Gorenjski tisk Kranj 1986", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-SIPK2BWW", "local": "raw/dlib/IMG-SIPK2BWW.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-A3ML-1987UK": {"title": "Automatic 3ML leaflet (EN, Tomos Nederland U.K. Division), T-01-024-A, Gorenjski tisk Kranj 1987", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-OARWCZET", "local": "raw/dlib/IMG-OARWCZET.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-A3-IT-1987": {"title": "Tomos Automatic A3 AR / AL / BK / BS / GB leaflet (IT, Vitalco s.r.l. Milano), 1987", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-5BETKIIO", "local": "raw/dlib/IMG-5BETKIIO.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-A3ENS-IT-1987": {"title": "Tomos Automatic A3 E / A3 N / A3 S leaflet (IT, Vitalco), T-01-032-1, Tiskarna Jadran Koper 1987", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-RKFMUU9N", "local": "raw/dlib/IMG-RKFMUU9N.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-NL-1989": {"title": "Tomos Snorfiets A3 DG Disco / A3 B / ATX leaflet (NL), dLib year 1989", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-ARV7CDV6", "local": "raw/dlib/IMG-ARV7CDV6.{pdf,txt}", "nature": "oem-brochure"},
    "KOK-COLIBRI-1989": {"title": "Tomos COLIBRÌ leaflet (sl, Giugiaro design), 1989", "url": "https://www.dlib.si/details/URN:NBN:SI:IMG-EPZCKUKE", "local": "raw/dlib/IMG-EPZCKUKE.{pdf,txt}", "nature": "oem-brochure"},
    "OBN-A3MS-1985": {"title": "TOMOS A3MS / A3ML spare parts catalogue, edition 1985", "url": "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A3MS%20A3ML.pdf", "local": "raw/obnovi/A3MS_A3ML.pdf", "nature": "oem-manual"},
    "OBN-A3SLLS": {"title": "TOMOS A3SL / A3L / A3S rezervni deli", "url": "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A3%20SL%20L%20S.pdf", "local": "raw/obnovi/A3_SL_L_S.pdf", "nature": "oem-manual"},
    "OBN-A35SLSL": {"title": "A 35 S / A 35 L / A 35 SL spare parts catalogue", "url": "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A35S%20A35L%20A35SL.pdf", "local": "raw/obnovi/A35S_A35L_A35SL.pdf", "nature": "oem-manual"},
    "OBN-SPRINT-TARGA-2001": {"title": "Sprint / Targa / Targa LX spare parts catalogue (2001)", "url": "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Sprint%20Targa%20Targa.pdf", "local": "raw/obnovi/Sprint_Targa_Targa.pdf", "nature": "oem-manual"},
    "RDW": {"title": "RDW open data, Gekentekende voertuigen (Dutch register), merk=TOMOS, aggregated by the sources-hub task", "url": "https://opendata.rdw.nl/resource/m9d7-ebf2.json?merk=TOMOS", "local": "../_hub/raw/rdw/tomos_type_variants.json", "nature": "homologation register (secondary to the type approval itself)"},
    "LINEUP": {"title": "research/tomos/lineup.json (TMS Brovinsky 2015 Appendix Table 5; tomos.si model archive 2004)", "local": "../lineup.json", "nature": "secondary compilation of factory/museum data (see its own sources)"},
    "MYRONS": {"title": "Myron's Mopeds, 'Tomos Models' / VIN page (US dealer; colours 'from Tomos parts and owners manuals up to 2002')", "url": "https://www.myronsmopeds.com/2018/01/tomos-vehicle-identification-numbers/", "nature": "secondary (dealer)"},
    "TOMOSHOP": {"title": "tomoshop.nl (Dutch Tomos parts dealer) listings", "url": "https://www.tomoshop.nl/en-gb/tomos-a35-cylinders", "nature": "aftermarket-spec"},
}


def R(item, value, unit, doc, page, quote=None, kind="oem-manual", applies=None, verified=True, verification=None, std=None, limit=None, conf=None):
    r = {"item": item, "value": value, "unit": unit, "standard": std, "service_limit": limit,
         "source": {"doc": doc, "page": page}, "quote": quote, "kind": kind, "applies": applies, "verified": verified}
    if verification:
        r["verification"] = verification
    elif verified:
        r["verification"] = f"read in the document page by this task [{DATE}]"
    if conf:
        r["confidence"] = conf
    return r


A3 = "A3 engine family (Automatic 3/3K, 3M/MS/ML, 3S/L/SL, A3 B, US A3/Bullet to 1989)"
A35 = "A35 / Colibri (A5) engine (reed valve): Colibri 1989-97, A35 S/L/SL, Targa, Sprint, ST/LX, TT Classic, Classic, Revival, Funky, TX 50/Super Tom"

S = {}
S["engine_general"] = [
    R("Engine type", "single cylinder two-stroke, air-cooled, 2-speed automatic gearbox with two centrifugal clutches", None, "KOK-A3ML-1986EX", "p.2 (OCR)", "A driving engine with 2-speed automatic gearbox and two centrifugal clutches renders possible automatic gear change.", "oem-brochure", A3),
    R("Bore", 38, "mm", "WPB-A3-NL", "pdf p.6 'Technische gegevens'", "Boring - 38 mm", applies=A3),
    R("Stroke", 43, "mm", "WPB-A3-NL", "pdf p.6", "Slag - 43 mm", applies=A3),
    R("Displacement", 49, "cm3", "WPB-A3-NL", "pdf p.6", "Cilinderinhoud - 49 ccm", applies=A3),
    R("Displacement (exact, Italian leaflet)", 48.7, "cm3", "KOK-A3-IT-1987", "p.1 (OCR)", "Motore: monocilindrico a due tempi da 48,7 cm3", "oem-brochure", A3),
    R("Compression ratio", "8.5:1", None, "WPB-A3-NL", "pdf p.6", "Kompressieverhouding - 8,5 : 1", applies=A3),
    R("Compression ratio (NL snorfiets, single-speed 25 km/h version)", "6:1", None, "KOK-NL-1989", "p.2-3 (OCR)", "TECHNISCHE GEGEVENS SNORFIETS ... 49 cc 38 mm 43 mm 6 -1 ... Automatisch werkende versnelling", "oem-brochure", "Tomos Snorfiets (NL, A3-type, 1 speed)", conf="medium (OCR '6 -1')"),
    R("Max power (1976)", "2 KS at 5500 rpm", None, "KOK-1976", "Automatic 3 paragraph (OCR line 44)", "maksimalna snaga motora 2 KS kod 5500 obrt./min, maksimalna brzina 45 km/h", "oem-brochure", "Automatic 3 (1976)"),
    R("Max power (UK 1984-87)", "1.5 kW at 5500 rpm", None, "KOK-A3M-1984", "p.1 (OCR)", "ENGINE POWER ... 1,5 kW AT 5500 r.p.m.", "oem-brochure", "Automatic 3 M / 3 MS / 3 ML (UK)"),
    R("Max power (Italy 1987, A3 AR/AL/BK/BS/GB)", "1.05 kW (1.43 CV) at 4500 rpm", None, "KOK-A3-IT-1987", "p.1 (OCR)", "Potenza massima effettiva: kW 1,05 (cv 1,43) a 4500 giri al minuto", "oem-brochure", "Italian-market A3 (restricted 'ciclomotore')"),
    R("Max power (Italy 1987, A3 E/N/S)", "1.09 kW (1.48 CV) at 4800 rpm", None, "KOK-A3ENS-IT-1987", "p.1 (OCR)", "POTENZA MAX EFFETTIVA: kW 1,09 (CV 1,48) A 4.800 GIRI AL MINUTO", "oem-brochure", "Italian-market A3 E / A3 N / A3 S"),
    R("Max power (US Bullet)", "1.8 hp at 5500 rpm", None, "US-BULLET-OM", "pdf p.8 (booklet p.4)", "Max. engine output 1.8 Hp at 5500 r.p.m.", applies="US A3 Bullet family"),
    R("Max speed (US)", "30 mph", None, "US-BULLET-OM", "pdf p.8", "Max. speed 30 MPH", applies="US A3 Bullet family"),
    R("Gradeability", "20 % with 80 kg load", None, "US-BULLET-OM", "pdf p.8", "Max. climbing ability with 80 kg (177 lb) load 20%"),
    R("2nd gear engages at", "about 18-20 km/h (UK leaflets); about 18 km/h (export leaflets)", "km/h", "KOK-A3M-1984", "p.1 (OCR)", "SPEEDING UP TO AROUND 18/20 km/h WILL AUTOMATICALLY ENGAGE SECOND GEAR", "oem-brochure", A3),
    R("Engine type", "single cylinder, two cycle with reed valve, air cooled", None, "WM-A35", "pdf p.4 (manual p.3)", "Engine: single cylinder, two cycle with reed valve, air cooled", applies=A35),
    R("Bore x stroke", "38 x 43", "mm", "WM-A35", "pdf p.4", "Bore * Stroke: 38 x 43 mm", applies=A35),
    R("Displacement", 49, "cm3", "WM-A35", "pdf p.4", "Piston displacement: 49 ccm", applies=A35),
    R("Compression ratio", "9.1:1", None, "WM-A35", "pdf p.4", "Compression ratio: 9,1 : 1", applies=A35),
    R("Max power", "1.45 kW at 5200 rpm", None, "WM-A35", "pdf p.4", "Brake horse power: 1,45 kW (5200 min-1)", applies=A35),
    R("Max torque", "3.5 Nm at 3500 rpm", None, "WM-A35", "pdf p.4", "Torque: 3,5 Nm (3500 min-1)", applies=A35),
    R("Max power (factory archive, Colibri/Targa LX/Classic)", "1.8 kW (2.4 KM) at 5200 rpm", None, "LINEUP", "facts colibri_1989/targa/classic_1999 (tomos.si archive 2004; TMS Table 5)", "1,8 (2,4)@ 5200 /min-1", "oem-brochure", A35, verified=True, verification="verified by the lineup task in the factory web archive / TMS table; conflicts with WM-A35 1.45 kW (different market tunes?)"),
    R("Intake", "reed valve (lamelni ventil) in the intake", None, "KOK-COLIBRI-1989", "p.2-3 (OCR)", "Lamelni ventil v sesalnem delu sesalno-izpušnega sistema preprečuje izgube eksplozivne zmesi", "oem-brochure", A35),
    R("A35 definition", "A35 = A3 frame and swinging arm + A5 (Colibri) driving unit; front suspension identical on A3, A5 and A35", None, "WM-A35", "pdf p.51 'A35 - special features'", "The A-35 motorcycle is a combination of the A-3 models (frame and swinging leg) ... and the A-5 (Colibri) (driving unit). The front suspension is identical for all 3 models."),
    R("Engine (Automatic NT, Anker Laura)", "40 x 38 mm, CR 6.7:1, 1.8 KS at 4500 rpm, 40 km/h, single speed centrifugal clutch", None, "KOK-1976", "Automatic NT paragraph (OCR lines 35-43)", "Prečnik cilindra 40 mm, hod klipa 38 mm, radna zapremina 43 ccm [sic, OCR], stepen kompresije 6,7 : 1, maksimalna snaga motora 1,8 KS kod 4500 obrt./min, maksimalna brzina 40 km/h", "oem-brochure", "Automatic N / NT (Laura engine)"),
]

S["port_timing_cylinder"] = [
    R("Two piston/cylinder versions", "50 km/h (30 mph) - fig. 20; 40 km/h (25 mph) - fig. 21, 'with their own function diagram'", None, "WM-A35", "pdf p.38 (manual p.37)", "Upon the request of the market there are available two different pistons: 50 km/h (30 m.p.h.) - fig. 20 and 40 km/h (25 m.p.h.) - fig. 21", applies=A35),
    R("Exhaust port open duration (50 km/h version)", 135, "deg crank", "WM-A35", "pdf p.38 fig. 20 (timing diagram, read at 220 dpi)", "EXHAUST 135°", applies=A35),
    R("Transfer port open duration (50 km/h version)", 94, "deg crank", "WM-A35", "pdf p.38 fig. 20", "TRANSFER 94°", applies=A35),
    R("Intake duration (50 km/h version)", 180.0, "deg crank", "WM-A35", "pdf p.38 fig. 20", "INTAKE 180.0°", applies=A35, conf="high for the printed figure; meaning (piston-controlled window vs. reed opening) not stated"),
    R("Ignition advance (50 km/h version)", 20, "deg BTDC", "WM-A35", "pdf p.38 fig. 20", "IGNITION ADVANCE 20°", applies=A35),
    R("Exhaust port open duration (40 km/h version)", 130, "deg crank", "WM-A35", "pdf p.39 fig. 21", "EXHAUST 130°", applies=A35),
    R("Transfer port open duration (40 km/h version)", 88, "deg crank", "WM-A35", "pdf p.39 fig. 21", "TRANSFER 88°", applies=A35),
    R("Intake duration (40 km/h version)", 141, "deg crank", "WM-A35", "pdf p.39 fig. 21", "INTAKE 141°; a second angle '14.0°' is printed next to the intake arc (meaning unclear)", applies=A35, conf="medium"),
    R("Ignition advance (40 km/h version)", 17, "deg BTDC", "WM-A35", "pdf p.39 fig. 21", "IGNITION ADVANCE 17°", applies=A35),
    R("Piston skirt windows (50 km/h piston)", "two slots 13 mm high x 7 mm wide (R3.5), 13 mm apart, top 5 mm below ring land; piston length 36.5 (to pin axis datum as drawn)", "mm", "WM-A35", "pdf p.38 fig. 20 (piston drawing)", "13 / 7 / R 3.5 / 5 / 36.5", applies=A35, conf="medium (dimension meaning read from the drawing)"),
    R("Piston (40 km/h piston)", "single hole Ø5 at 4 mm below land, 6.5 mm off axis; drilled boost passage at 30°", "mm", "WM-A35", "pdf p.39 fig. 21", "6.5 / 5 / 4 / 30°", applies=A35, conf="medium"),
    R("Cylinder port map: cylinder height", 67.0, "mm", "WM-A35", "pdf p.38-39 port development", "67.0", applies=A35),
    R("Cylinder port map: exhaust port height", 10.0, "mm", "WM-A35", "pdf p.38 port development (220 dpi crop)", "10.0 (exhaust window, roof radii R25 / R40, corner R3)", applies=A35),
    R("Cylinder port map: exhaust roof above base reference", 34, "mm", "WM-A35", "pdf p.38", "34", applies=A35, conf="medium: datum line (dashed) assumed to be the piston crown at BDC"),
    R("Cylinder port map: exhaust-to-transfer opening step (blowdown height)", 5.5, "mm", "WM-A35", "pdf p.38", "5.5", applies=A35),
    R("Cylinder port map: transfer port height", 7, "mm", "WM-A35", "pdf p.38", "7 (two side transfers, R2 corners)", applies=A35),
    R("Cylinder port map: intake/boost window width", 26.0, "mm", "WM-A35", "pdf p.38", "26.0 (two windows with a centre bridge, lower boost window 10.5 high, R3)", applies=A35),
    R("Check: port step vs timing", "5.5 mm step between exhaust (135°) and transfer (94°) opening matches a 43 mm stroke with a ~85 mm rod (computed 5.6 mm)", None, "derived", "this task", None, "derived", A35, verified=False, verification="geometry check by this task; rod length not found in any document"),
]

S["ignition"] = [
    R("Ignition (Dutch A3)", "BOSCH RB 1 flywheel magneto 6 V / 17 W", None, "WPB-A3-NL", "pdf p.6", "Ontsteking - BOSCH RB 1 - vliegwielmagneet 6 V/17 W", applies="A3 (NL)"),
    R("Ignition advance (Dutch A3)", "1.8-2.0", "mm BTDC", "WPB-A3-NL", "pdf p.6", "Voorontsteking - 1,8 tot 2,- mm v. B.D.P.", applies="A3 (NL)"),
    R("Contact breaker gap", "0.35-0.45", "mm", "WPB-A3-NL", "pdf p.6", "Kontaktpuntenafstand - 0,35 tot 0,45 mm", applies=A3),
    R("Spark plug (Dutch A3)", "BOSCH W 225 T1 or equivalent heat range", None, "WPB-A3-NL", "pdf p.6", "Bougie - BOSCH W 225 TI of ander merk met dezelfde warmtegraad", applies="A3 (NL)"),
    R("Spark plug gap", 0.5, "mm", "WPB-A3-NL", "pdf p.6", "Elektrodenafstand - 0,5 mm"),
    R("Ignition (1976 YU)", "Iskra magneto 6 V / 17 W; plug Bosna F 75", None, "KOK-1976", "Automatic 3 paragraph (OCR line 45)", "magnetni upaljač Iskra 6 V/17 W ... svećica Bosna F 75", "oem-brochure", "Automatic 3 (1976)"),
    R("Ignition (US Bullet)", "flywheel magneto 12 V 28 W (Bullet); 12 V 75 W (Bullet TT LX, Golden Bullet); 12 V 50 W (Bullet TT)", None, "US-BULLET-OM", "pdf p.7", "Flywheel magneto 12 V 28 W - (BULLET), 12 V 75 W (BULLET TT LX and GOLDEN BULLET), 12 V 50 W - (BULLET TT)", applies="US Bullet family"),
    R("Ignition timing (US Bullet)", "1.8-2 mm BTDC (0.07-0.08 in or 24° BTDC)", None, "US-BULLET-OM", "pdf p.7", "Ignition timing 1,8 - 2 mm BTDC (0.07 - 0.08 in or 24° BTDC)", applies="US Bullet family"),
    R("Spark plug (US Bullet)", "BOSNA F75, CHAMPION L85, NGK B6H, BOSCH W7AC; gap 0.5 mm", None, "US-BULLET-OM", "pdf p.7", "Spark plug BOSNA F 75, CHAMPION L 85, NGK B6H, BOSCH W7AC"),
    R("Ignition (NL A3 B)", "Iskra magneto, 12 V / 50 W", None, "KOK-NL-1989", "p.2 (OCR)", "Iskra, magneetontsteking 12 V/50 W", "oem-brochure", "A3 B (NL)"),
    R("Ignition (A3S/L/SL)", "magneto 6V/20W or 12V/50W", None, "LINEUP", "automatic_a3s_l_sl facts (TMS Table 5)", "magneto, 6V/20W or 12V/50W", "oem-brochure", "A3 S / L / SL", verified=True, verification="verified by the lineup task in TMS Table 5"),
    R("Magneto (A3S/L/SL catalogue)", "MAGNETNI VŽIGALNIK 12 V 50 W ISKRA", None, "OBN-A3SLLS", "pdf p.12 (OCR)", "MAGNETNT vZtcaLNIK 12 v 50 w ISKRA", applies="A3 S / L / SL", verified=False, verification="OCR layer only"),
    R("Ignition advance", "1.5 +/- 0.2 mm BTDC (max. 1.7 mm when rechecked)", "mm", "WM-A35", "pdf p.4 and p.29", "Ignition advance: 1,5 + 0,2 mm B.T.D.C.", applies=A35, std="1.5", limit="1.7 max"),
    R("Contact breaker gap", "0.35-0.45", "mm", "WM-A35", "pdf p.4", "Contact breaker gap: 0,35-0,45 mm", applies=A35),
    R("Spark plug", "BOSNA F 80, BOSCH W 4A2, CHAMPION L82, NGK B?HS (OCR 'NGK HS'), EYQUEM 755, AC C42F; gap 0.5 mm", None, "WM-A35", "pdf p.4", "Sparkplug: BOSNA F 80, BOSCH W 4A2, CHAMPION L82, NGK HS, EYQUEM 755, AC.C.42F", applies=A35, conf="NGK heat range digit lost in the scan"),
    R("Flywheel run-out limits", "axial 0.1 mm, radial 0.3 mm", "mm", "WM-A35", "pdf p.31", "The maximum permissible axial deflection amounts to 0.1 mm and radial deflection to 0.3 mm.", applies=A35),
    R("Electrical system (A35/Colibri wiring diagram)", "generator 12 V 60 W, A.C. regulator; headlamp 12 V 25/25 W; tail 12 V 4 W; stop 12 V 10 W; indicators 12 V 10 W; warning/neutral/high-beam lamps 12 V 1.2 W", None, "WM-A35", "pdf p.32-33 wiring diagrams (text layer)", "GENERATOR 12V 60W ... HEAD LAMP 12V 25/25W ... TAIL LAMP 12V 4W", applies=A35, conf="medium (OCR of diagram labels)"),
]

S["carburettor_intake"] = [
    R("Carburettor (Dutch A3)", "Encarwi A 85, main jet 48", None, "WPB-A3-NL", "pdf p.6", "Carburateur - encarwi A 85 / Sproeier - 48", applies="A3 (NL)"),
    R("Carburettor (A3MS/A3ML 1985)", "Dell'Orto SHA 14-12, main jet 51 (219.581)", None, "OBN-A3MS-1985", "pdf p.16 refs 1, 3", "Uplinjač DELL'ORTO SHA 14 - 12 / Šoba glavna 51 / Main jet 51", applies="A3MS, A3ML"),
    R("Carburettor (A3 S/L/SL)", "Dell'Orto SHA 14-12", None, "OBN-A3SLLS", "pdf p.14 (OCR)", "UPLINJAE OELL, ORTO SEI.A 14-12", applies="A3 S / L / SL", verified=False, verification="OCR layer only"),
    R("Carburettor (Sprint/Targa 2001)", "Dell'Orto SHA 14-12 (230260)", None, "OBN-SPRINT-TARGA-2001", "pdf p.19 (OCR)", "230260 UPLINJAC DELL'ORTO SHA 14-12", applies="Sprint, Targa, Targa LX", verified=False, verification="OCR layer only (text clean)"),
    R("Carburettor (US A3 Bullet)", "ENCARVI (manual chapter 'Dismantling and reassembling the carburettor Encarvi')", None, "US-A3-ERM", "pdf p.4 contents", "DISMANTLING AND REASSEMBLING THE CARBURETTOR »ENCARVI«", applies="US A3 Bullet"),
    R("Carburettor (A35, secondary)", "Dellorto SHA 14/12, #53 main jet", None, "mopeddivision", "https://www.mopeddivision.com/tomos-a35-technical-and-tuning/", "Dellorto SHA 14/12 Carburetor (#53 main jet)", "aftermarket-spec", A35, verified=False, verification="secondary web page"),
    R("Intake silencer", "separate intake silencer box between the frame angle supports and the engine; must remove engine to replace (Colibri)", None, "WM-A35", "pdf p.34", "The intake silencer remains between the angle supports and engine thus is necessary to remove the engine to replace it.", applies="Colibri"),
    R("Intake silencer (A3MS/ML)", "Dušilnik sesalnih šumov 219.373 + dušilka 214.330, air filter 219.376, junction sleeve 219.374", None, "OBN-A3MS-1985", "pdf p.18 refs 37-41", None, applies="A3MS, A3ML"),
]

S["transmission_drive"] = [
    R("Gearbox", "automatic 2-steps with two centrifugal clutches", None, "WM-A35", "pdf p.4", "Gearbox: automatic 2-steps. with two centrifugal cluthes", applies=A35),
    R("Gear ratio 1st speed", "66/17 = 3.8823", None, "WM-A35", "pdf p.5 (manual p.4)", "(66/17) i = 3.8823", applies=A35),
    R("Gear ratio 2nd speed", "53/24 = 2.4615", None, "WM-A35", "pdf p.5", "(53/24) i = 2.4615", applies=A35),
    R("Countershaft to mainshaft gear", "72/11 (Z=11 pinion on countershaft, Z=72 on mainshaft)", None, "WM-A35", "pdf p.5 drawing", "Z=11 ... Z=72", applies=A35),
    R("Gearbox ratio 1st", 25.4117, None, "WM-A35", "pdf p.5", "(3.88 * 72/11) i = 25.4117", applies=A35),
    R("Gearbox ratio 2nd", 16.1189, None, "WM-A35", "pdf p.5", "(2.46 * 72/11) i = 16.1189", applies=A35),
    R("Chain transmission (secondary)", "mainshaft sprocket Z=26, rear wheel sprocket Z=22, ratio 22/26 = 0.846; chain 96 rollers", None, "WM-A35", "pdf p.5", "Chain transmission 96 rollers ... (22/26) i = 0,846", applies=A35),
    R("Total ratio 1st", 21.502, None, "WM-A35", "pdf p.5", "(25,4117*0.846) i = 21.502", applies=A35),
    R("Total ratio 2nd", 13.631, None, "WM-A35", "pdf p.5", "(16.11/0.846) i = 13.631 [printed '/' means '*']", applies=A35),
    R("Rear sprocket (A3MS/A3ML 1985)", "Z=22 (209.261)", None, "OBN-A3MS-1985", "pdf p.36 ref 11", "Verižno kolo Z=22 / Chain sprocket Z=22", applies="A3MS, A3ML"),
    R("Chain (A3MS/A3ML 1985)", "90 rollers (207.012) + master link 202.268", None, "OBN-A3MS-1985", "pdf p.36 refs 29-30", "Veriga - 90 valjčkov / Chain - 90 rollers", applies="A3MS, A3ML; also A3 S/L/SL and Sprint/Targa (same 207.012)"),
    R("Chain (Dutch A3)", "1/2 x 3/16 in, 91 links", None, "WPB-A3-NL", "pdf p.6", "Ketting - 1/2 X 3/16 - 91 schakels", applies="A3 (NL)"),
    R("Chain (US Bullet)", "1/2 x 3/16 in", None, "US-BULLET-OM", "pdf p.7", "Power is transmitted from engine to rear wheel by chain 1/2 x 3/16\"."),
    R("Rear sprocket US A3 SP vs A3 GM", "SP Z=22; GM Z=24", None, "US-A3-ERM", "pdf p.5 note", "Chain sprocket on the wheel Z = 22 | Z = 24", applies="US A3 SP (30 mph) / A3 GM (25 mph)"),
    R("Rear sprocket (Sprint/Targa 2001)", "Z22 (222586); rear wheel assemblies 'ZADNJE KOLO Z22-SREBRN.'", None, "OBN-SPRINT-TARGA-2001", "pdf p.43 (OCR)", "222586 VERIZNIK Z22 / CHAIN SPROCKET", applies="Sprint, Targa, Targa LX", verified=False, verification="OCR layer only"),
    R("Starter chain sprocket / gearbox sprocket (Sprint/Targa)", "gearbox chain sprocket 209078 'VERIŽNIK Z26'; starter sprocket 217584 'Z25'", None, "OBN-SPRINT-TARGA-2001", "pdf p.11, p.15 (OCR)", "209078 VERIZNTK 226 / GEARBOX CHAIN SPROCKET", verified=False, verification="OCR ('226' read as Z26)"),
    R("Gearbox oil (A3)", "220 cm3 ATF type A suffix A (Matic type A, Valvomatic Type A)", None, "KOK-1976", "Automatic 3 paragraph (OCR lines 50-52)", "Količina ulja u menjaču - 220 ccm. Vrsta ulja: ATF tip A suffix A, Matic tip A suffix A ili Valvomatic Type A suffix A.", "oem-brochure", "Automatic 3 (1976)"),
    R("Gearbox oil (Dutch A3)", "220 cm3 automatic transmission fluid, Shell Donax T6", None, "WPB-A3-NL", "pdf p.6", "Versnellingsbakinhoud - 220 ccm / automatic Transmissie vloeistof / Shell Donax T6", applies="A3 (NL)"),
    R("Gearbox oil (A35/Colibri)", "300 cm3 Valvomatic type A suffix A - SAE 10W-30", None, "WM-A35", "pdf p.4", "Gearbox oil quantity: Valvomatic type A Suffix A - SAE 10 W 30 ccm 300", applies=A35),
    R("Clutch shoe to drum clearance", "approx. 0.4", "mm", "WM-A35", "pdf p.25", "Clearance between shoes and clutch drum rim is approx. 0,4 mm.", applies=A35),
    R("Clutch drum axial clearance", "0.1-0.3 (shims 0.3 / 0.5 mm)", "mm", "WM-A35", "pdf p.25", "Axial clearance of the clutch drum is from 0.1 m to 0.3 mm by means of inserting in the adjusting thrust washer of 0.3 mm or 0.5 mm", applies=A35),
    R("Clutch shoes", "3 shoes per clutch, retained by brake strips and a ring spring; 1st-speed driven gear has a self-locking roller clutch (body 223.463); clutch drum has a pressed needle (one-way) clutch", None, "WM-A35", "pdf p.25", "all three shoes can be removed ... replace the body (223.463) ... A new needle clutch is pressed with special tool no. 737.536", applies=A35),
]

S["torque_A35"] = [R(f"Tightening torque: {p}", nm, "Nm", "WM-A35", "pdf p.6 (manual p.5)", f"{p} {th} {nm} Nm", applies=A35)
                   for p, th, nm in [("Spark plug", "M14x1.25", 18), ("Cylinder cover (head)", "M7", 12), ("Cylinder stud bolts", "M7", 15), ("Magneto flywheel", "M10x1", 30),
                                     ("Clutch of 1st speed", "M10x1", 25), ("2nd speed driven gear", "M14x1", 80), ("Engine-frame fastening bolts", "M8x1", 25), ("RH engine cover", "M6", 7),
                                     ("LH engine cover", "M6", 6), ("Crankcase", "M6", 10), ("Mainshaft chain sprocket", "M22", 60), ("Swinging arm fastening screw", "M12x1.25", 35),
                                     ("Rear shock absorber", "M10", 25), ("Top fork lug", "M12", 35), ("Front and rear wheel spindle", "M11x1 (OCR 'M l 1*1')", 32)]]

S["bearings_seals_A35"] = [
    R("Crankshaft ball bearing", "6203-C3, 17 x 40 x 12, Tomos 035.070, x2", None, "WM-A35", "pdf p.7", "Crankshaft 035.070 x 2 6203-C3 17 x 40 x 12", applies=A35),
    R("Crankshaft bearing (2)", "608, 8 x 22 x 7, Tomos 035.202", None, "WM-A35", "pdf p.7", "Crankshaft 035.202 608 8 x 22 x 7", applies=A35),
    R("Countershaft bearing", "6201, 12 x 32 x 10, Tomos 035.031 (035.072 also listed)", None, "WM-A35", "pdf p.7", "Countershaft 035.031 6201 12 x 32 x 10", applies=A35),
    R("Mainshaft bearing", "6006, 30 x 55 x 13, Tomos 035.037", None, "WM-A35", "pdf p.7", "Mainshaft 035.037 6006 30 x 55 x 13", applies=A35),
    R("Wheel axle bearings", "6201-Z, 12 x 32 x 10, Tomos 044.225 x2", None, "WM-A35", "pdf p.7", "Wheel axle 044.225x2 6201-Z 12x32x10", applies=A35),
    R("Crankshaft seal", "17 x 35 x 7, Tomos 036.554, 2 pcs", None, "WM-A35", "pdf p.7", "Crankshaft 036.554 17x35x7 2", applies=A35),
    R("Mainshaft seal", "35 x 47 x 7, Tomos 036.620", None, "WM-A35", "pdf p.7", "Mainshaft 036.620 35 x 47 x 7 1", applies=A35),
    R("Wheel bearings (A3MS/A3ML 1985)", "6001 Z (044.228), 2 per wheel", None, "OBN-A3MS-1985", "pdf p.34 ref 10, p.36 ref 20", "Kroglični ležaj 6001 Z", applies="A3MS, A3ML"),
]

S["cylinder_piston"] = [
    R("Cylinder bore, standard (cast iron, US A3)", "group a 38.010-38.020; group b 38.020-38.030", "mm", "US-A3-ERM", "pdf p.10 (manual p.9) 'Table of Cast Iron Cylinders'", "Standard Ø38 ... a from 38.010 ... to 38.020 ... b from 38.020 ... to 38.030", applies="A3 (US)"),
    R("Cylinder bore, 1st oversize 38.5", "group a 38.510-38.520; group b 38.520-38.530", "mm", "US-A3-ERM", "pdf p.10", "1 st oversize Ø38.5 ... a from 38.510 ... b from 38.520 ... to 38.530", applies="A3 (US)"),
    R("Cylinder ovality / taper limit", 0.006, "mm", "US-A3-ERM", "pdf p.10", "Allowable maximum ovalness and taper of cylinder bore is 0.006 mm, larger dia at the bottom.", applies="A3 (US)"),
    R("Cylinder hardness", "HB 195-250 (5/750/30)", None, "US-A3-ERM", "pdf p.10", "Hardness of cylinder material should be within 195-250 kg. p. sq. mm HB 5/750/30, measured on cylinder top.", applies="A3 (US)"),
    R("Piston diameter group A at D1/D2/D3/D4", "37.95-37.96 / 37.91-37.92 / 37.87-37.88 / 37.85-37.86", "mm", "US-A3-ERM", "pdf p.10 'Table of Pistons'", None, applies="A3 (US)"),
    R("Piston diameter group B at D1/D2/D3/D4", "37.96-37.97 / 37.92-37.93 / 37.88-37.89 / 37.86-37.87", "mm", "US-A3-ERM", "pdf p.10", None, applies="A3 (US)"),
    R("Piston ring", "Ø38, tangential stress 0.63 kg +/-10 %", None, "US-A3-ERM", "pdf p.10", "Piston rings Dia 38 (1.496 in) Tangential stress 0.63 kg ± 10%", applies="A3 (US)"),
    R("Piston length US A3 SP vs A3 GM", "SP 50 mm; GM 52.5 mm", "mm", "US-A3-ERM", "pdf p.5 note", "Length of piston 50 (2 in) | 52,5 (2.06 in)", applies="US A3 SP (30 mph) / A3 GM (25 mph)"),
    R("Piston groups (A35)", "group A d1 37.955 / d2 37.865 / d3 37.775; group B d1 37.965 / d2 37.875 / d3 37.785; ovality 0.045", "mm", "WM-A35", "pdf p.37 fig. 19 (text layer)", "A 37,955 37,865 37,775 0,045 / B 37,965 37,875 37,785 0,045", applies=A35, conf="medium (table partly garbled in the text layer)"),
    R("Bore taper (A35)", "D max. 0.012", "mm", "WM-A35", "pdf p.37", "Bore taper and come-shaped: D, = max. 0,012 mm", applies=A35),
    R("Pistons offered (Sprint/Targa 2001)", "38.0 x 50 mm (223747) and 38.5 x 50 mm (227334), with parts 27-29", None, "OBN-SPRINT-TARGA-2001", "pdf p.7 (OCR)", "BAT 38,0 X 50 mm ... BAT 38,5 X 50 mm", applies="Sprint, Targa, Targa LX", verified=False, verification="OCR layer only (text clean)"),
    R("Cylinder base gasket (Sprint/Targa 2001)", "1.0 mm (223796)", "mm", "OBN-SPRINT-TARGA-2001", "pdf p.7 (OCR)", "223796 TESNILO VALJA-1,0 mm", verified=False, verification="OCR layer only"),
    R("Piston (A3MS/A3ML 1985)", "Ø38 cpl. 207.403; 1st oversize 202.420; rings 044.754 / oversize 044.751; gudgeon pin 201.627", None, "OBN-A3MS-1985", "pdf p.6 refs 23-25 (OCR, clean)", "Bat Ø 38 kpl. ... Bat 1. nadmera", applies="A3MS, A3ML", verified=False, verification="OCR layer; numbers found in the catalogue index"),
    R("Conrod check (A35)", "bending checked with two calipers; needle bearing clearance at both ends", None, "WM-A35", "pdf p.41", None, applies=A35),
    R("Crankshaft run-out (A35)", "0.02 at check points 2; 0.01 at points 1 and 4", "mm", "WM-A35", "pdf p.43", "Permissible out-of-round should be within 0.02 mm ... at check points 2 and 0.01 mm ... at check points 1 and 4.", applies=A35),
]

S["chassis_wheels_brakes"] = [
    R("Frame (A3)", "welded steel-sheet (pressed), fuel tank integral (4 l incl. 0.5 l reserve)", None, "KOK-A3-IT-1987", "p.1 (OCR)", "Telaio: struttura aperta in lamiera stampata con serbatoio incorporato.", "oem-brochure", A3),
    R("Frame (Colibri)", "rectangular steel tube; engine carried in the rear swinging arm with a hydraulic monoshock", None, "WM-A35", "pdf p.46", "The frame is rectangular steel tube construction type ... Engine is peculiarly incorporated with supports in rear swinging arm with hydraulic monoshock absorber", applies="Colibri 1989-97"),
    R("Swinging arm bearing (A3)", "sintered slide bushes", None, "KOK-1976", "Automatic 3 paragraph", "Zadnja njihajuča viljuška uležajena u kliznim sintranim čaurama", "oem-brochure", A3),
    R("Front fork travel (1976)", 60, "mm", "KOK-1976", "Automatic 3 paragraph", "Hod prednje viljuške 60 mm, hod opružnih amortizera 40 mm.", "oem-brochure", "Automatic 3 (1976)"),
    R("Rear shock travel (1976)", 40, "mm", "KOK-1976", "Automatic 3 paragraph", "hod opružnih amortizera 40 mm", "oem-brochure", "Automatic 3 (1976)"),
    R("Front fork play/travel (US Bullet)", 70, "mm", "US-BULLET-OM", "pdf p.7", "Front forks play 70 mm (2 3/8 in)", applies="US Bullet"),
    R("Rear shock travel (US Bullet)", 40, "mm", "US-BULLET-OM", "pdf p.7", "Heavy duty shock absorbers play 40 mm (1 9/16 in)", applies="US Bullet"),
    R("Fork spring free length (A35/Colibri)", 215, "mm", "WM-A35", "pdf p.48", "Lenght of new spring: L = 215 mm / Wear limit: L = 200 mm", applies=A35, std="215", limit="200"),
    R("Brake drum inside diameter", 90, "mm", "US-BULLET-OM", "pdf p.7", "Brake drums dia 90 mm (3 17/32 in)", applies=A3),
    R("Brake shoe width", 18, "mm", "US-BULLET-OM", "pdf p.7", "Brake shoes width 18 mm (23/32 in)", applies=A3),
    R("Brake drum (A35)", "90 (+0.5/-1.5 as printed), max. wear 90.10", "mm", "WM-A35", "pdf p.49", "Inside diameter (new one) 90 ... Max. wear diameter 90,10 mm", applies=A35, conf="medium (tolerance print garbled)"),
    R("Brake lining (A35)", "4 mm new, limit 2.2 mm; braking surface 28.8 cm2 per shoe set", None, "WM-A35", "pdf p.49", "Breaking surface 28,8 cm2 / Brake lining thickness (new one) 4 mm / Max. wear thickness 2.2 mm", applies=A35),
    R("Brakes (1976)", "drum, cable operated, front lever RH, rear lever LH on the handlebar", None, "KOK-1976", "Automatic 3 paragraph", "Ručice prednje kočnice sa desne strane a zadnja kočnica ima ručicu sa leve strane upravljača.", "oem-brochure", "Automatic 3 (1976, pedal start)"),
    R("Rear brake (kick-start models)", "foot pedal (A3K, A3MS/ML pipe carrier group 14 'Vzvod nožne zavore')", None, "KOK-1976", "Automatic 3 K paragraph", "TOMOS AUTOMATIC 3 K opremljen je nožnim pokretačem ... nožnom polugom za zadnju kočnicu", "oem-brochure", "A3K and kick models"),
    R("Tyre size designation (A3 1976, UK 1984-87)", "20 x 2.25\" (overall-diameter style designation = 2 1/4-16 tyre)", None, "US-BULLET-OM", "pdf p.7", "Size of tires 2 1/4 - 16 (20 x 2.25\")", applies=A3, verification="the US manual prints both designations side by side; resolves the '20 x 2,25' of the leaflets vs '2 1/4-16' of the catalogues"),
    R("Tyre (A3MS/A3ML 1985)", "2 1/4-16 (044.924), tube 044.925, rim 207.059, 36 spokes", None, "OBN-A3MS-1985", "pdf p.34 refs 21-25, p.36 refs 23-28", "Plašč 2 1/4 - 16 / Tire 2 1/4 - 16", applies="A3MS, A3ML"),
    R("Tyre (Dutch A3, early)", "20\" x 2.00\" (OD-style designation)", None, "WPB-A3-NL", "pdf p.6", "Bandenmaat - 20\" x 2.00\"", applies="A3 (NL, early)"),
    R("Tyre (NL A3 B)", "16 x 2,25", None, "KOK-NL-1989", "p.2 (OCR)", "Bandenmaat ... 16x2,25", "oem-brochure", "A3 B (NL)"),
    R("Tyre (Sprint/Targa 2001)", "2.25-16, SAVA MC2 31P (229079) or SAVA BB 26P (227771)", None, "OBN-SPRINT-TARGA-2001", "pdf p.41/43 (OCR)", "PLASC 2.25 16 (31 P SAVA MC2) / TYRE 2,25 -16", applies="Sprint, Targa, Targa LX", verified=False, verification="OCR layer only (text clean)"),
    R("Tyre (A35 S/L/SL)", "2 1/4-16 (044924)", None, "OBN-A35SLSL", "index p.17 (OCR)", "044924 L,M PLASC 2 1/4-16 TYRE 2 1/4-16", applies="A35 S/L/SL", verified=False, verification="OCR of index"),
    R("Tyre pressure", "front 1.5 atm, rear 2.2 atm", None, "WPB-A3-NL", "pdf p.6", "Bandenspanning - voor 1,5 atm.; achter 2,2 atm.", applies=A3),
    R("Tyre pressure (US)", "front 1.5 atm (21 psi), rear 2.2 atm (31 psi)", None, "US-BULLET-OM", "pdf p.7", "Tire pressure: front 1.5 atm (21 lb/psi) rear 2.2 atm (31 lb/psi)"),
    R("Wheels (Colibri/A35)", "cast aluminium alloy", None, "WM-A35", "pdf p.49", "Wheels are cast aluminium alloy type.", applies="Colibri, A35"),
    R("Wheels by Italian model 1987", "A3 AR: spoked wheels, pedal start; A3 AL, BK, BS, GB: alloy wheels; BK/BS/GB kick start, speedometer, large tail lamp, front mask; BS/GB stop lamp and indicators; GB separate lubrication (oil pump)", None, "KOK-A3-IT-1987", "p.2 (OCR)", "A3 AR Ruote a raggi Avviamento a pedali ... A3 GB ... Lubrificazione separata", "oem-brochure", "A3 (Italy 1987)"),
]

S["fuel_lubrication"] = [
    R("Fuel tank (A3, in frame)", "4 l incl. 0.5 l reserve", "l", "WPB-A3-NL", "pdf p.6", "Tankinhoud - 4 liter waarvan 0,5 liter reserve", applies=A3),
    R("Fuel tank (NL A3 B / snorfiets)", 4.5, "l", "KOK-NL-1989", "p.2 (OCR)", "Inhoud tank 4.50 liter", "oem-brochure", "A3 B / Snorfiets (NL)"),
    R("Fuel tank (US Golden Bullet / Bullet TT LX)", "separate tank 6.7 l (reserve 0.5 l) plus oil tank and oil pump", "l", "US-BULLET-OM", "pdf p.7", "Fuel tank separate from frame, capacity 6,7 litres (reserve 0,5 litre)", applies="US Bullet TT, Golden Bullet, Golden Bullet TT LX"),
    R("Fuel tank (Automatic NT)", 5.4, "l", "KOK-1976", "Automatic NT paragraph", "zapremina rezervoara 5,4 l", "oem-brochure", "Automatic NT"),
    R("Mixture (1976, Dutch A3)", "1:25 (4 %)", None, "WPB-A3-NL", "pdf p.6", "Smering/mengverhouding - 1 : 25 (4%)", applies="A3 (early)"),
    R("Mixture (UK 1984-87, US Bullet, NL 1989)", "2 % (50:1)", None, "US-BULLET-OM", "pdf p.7", "Pre-Mix regular Gas and Oil for two stroke engine in the ratio 50 : 1 (2%) also during running-in.", applies="A3 1980s"),
    R("Mixture (Colibri)", "1 % (2 % with poorer oil), 86-octane petrol", None, "KOK-COLIBRI-1989", "p.2 (OCR)", "Za pogon motorja uporabljamo 1 % mešanico kvalitetnega olja ... (ob slabšem olju priporočamo 2 % mešanico) in 86 oktanskega (navadnega) bencina.", "oem-brochure", "Colibri 1989"),
    R("Oil pump (A35)", "driven from the magneto nut by a special clutch; oil tank under the seat; bleed, then run 1 l of 1:50 mix for 5 min", None, "WM-A35", "pdf p.50", "The pump is connected to the magneto nut on the crankshaft by a special clutch", applies="A35 models with oil pump"),
    R("Fuel consumption", "2 l/100 km (UK, US); 1.7 l/100 km CUNA (Italy); 1.8 l/100 km (Colibri)", None, "KOK-A3-IT-1987", "p.1 (OCR)", "Consumo (norme CUNA): 1,7 lt. X 100 km", "oem-brochure"),
]

S["exhaust"] = [
    R("Exhaust (A35/Colibri)", "one-piece welded steel pipe with removable baffle (flat screwdriver)", None, "WM-A35", "pdf p.36", "The exhaust system is one-piece welded steel pipe with removable baffle", applies=A35),
    R("Exhaust (A3MS/A3ML 1985)", "silencer 209.180 with baffle tube 207.102 sealed by asbestos cord 207.103, retained by sheet screw A3.5x6.5 (044.588); flange gasket 203.862; 2 cylinder studs", None, "OBN-A3MS-1985", "pdf p.20 refs 1-9", None, applies="A3MS, A3ML"),
    R("Exhaust (A35 S/L/SL)", "assembly 227 571 incl. baffle tube 227 565 and cord 207 103; gasket 227 149", None, "OBN-A35SLSL", "pdf p.9 (labels read by eye)", None, applies="A35 S/L/SL"),
    R("Exhaust pipe diameter US A3 SP vs GM", "SP Ø26 mm; GM Ø22 mm (restricted)", "mm", "US-A3-ERM", "pdf p.5 note", "Exhaust pipe Ø 26 (1 in) | Ø 22 (0.86 in)", applies="US A3 SP / A3 GM"),
]

S["vehicle"] = [
    R("Wheelbase (A3, Italy 1987)", 1080, "mm", "KOK-A3-IT-1987", "p.1 (OCR)", "Passo: 1080 mm", "oem-brochure", A3),
    R("Wheelbase (US Bullet)", 1080, "mm", "US-BULLET-OM", "pdf p.8", "Wheelbase 1080 mm (42 1/2 in)", applies="US Bullet family"),
    R("Overall length", 1640, "mm", "WPB-A3-NL", "pdf p.6", "Lengte - 1640 mm", applies=A3),
    R("Overall width", "620 (NL WM, IT A3 E/N/S); 680 (IT A3 AR..GB)", "mm", "WPB-A3-NL", "pdf p.6", "Breedte - 620 mm", applies=A3),
    R("Overall height", "1020 (NL WM); 1040 (IT A3 E/N/S); 1050 (IT A3 AR..GB)", "mm", "WPB-A3-NL", "pdf p.6", "Hoogte - 1020 mm", applies=A3),
    R("Dry mass", "44 kg (A3, A3M/MS UK 1984, A3ML 1986, NL WM); 45 kg (A3ML UK 1987); 47 kg (A3MS UK 1986); 43 kg (IT A3 E/N/S); 46-52 kg (US Bullet range)", "kg", "WPB-A3-NL", "pdf p.6", "Eigen gewicht - 44 kg", applies=A3),
    R("Permissible total mass / carrying capacity", "150 kg total (NL); 105 kg (UK) or 113 kg (export 1986) carrying capacity", "kg", "WPB-A3-NL", "pdf p.6", "Toelaatbaar totaalgewicht - 150 kg", applies=A3),
    R("Dutch type approval (rijkskeurnummer)", "NL B 1234 (A3, WM); K 0014 (A3 B); S 0004 (Snorfiets)", None, "WPB-A3-NL", "pdf p.6; KOK-NL-1989 p.2", "Rijkskeurnummer - NL B 1234", applies="NL"),
    R("EU type approval (RDW register)", "e12*92/61*0011*02 and e12*92/61*0012*02 (commercial name 'A3'); wheelbase 108 cm; empty mass 45-56 kg; design speed 25 or 45 km/h", None, "RDW", "aggregated rows (tomos_type_variants.json)", "handelsbenaming A3, typegoedkeuringsnummer e12*92/61*0011*02, wielbasis 108", "homologation", "A3-frame mopeds registered in NL (1990s-2000s; incl. A35-engined)", verified=True, verification="read in the RDW API aggregate saved by the hub task"),
]

service = {
    "bike": "Tomos Automatic A3 / A35 / Colibri family (2-speed automatic mopeds, 1968-2006)",
    "generated_by": "_scripts/build_data.py",
    "compiled": DATE,
    "conventions": "Values as printed (mm unless unit says otherwise). 'applies' names the models/markets of the source. verified=true: read by this task in the named factory document (page image or text layer); verified=false: OCR layer only, secondary web source or derived.",
    "sources": SOURCES,
    "sections": S,
}
(F / "service-data.json").write_text(json.dumps(service, ensure_ascii=False, indent=1))

# ------------------------------------------------------------------ dimensions.json
D = []


def E(key, comp, value, unit, doc, page, tag, verified, note=None, tol=None, applies=None, quote=None):
    e = {"key": key, "component": comp, "value": value, "unit": unit, "source": {"doc": doc, "page": page}, "tag": tag, "verified": verified}
    for k, v in (("note", note), ("tol", tol), ("applies", applies), ("quote", quote)):
        if v is not None:
            e[k] = v
    D.append(e)


E("vehicle.wheelbase", "wheelbase", 1080, "mm", "KOK-A3-IT-1987", "p.1", "oem-brochure", True, applies=A3, quote="Passo: 1080 mm")
E("vehicle.wheelbase", "wheelbase", 1080, "mm", "US-BULLET-OM", "pdf p.8", "oem-manual", True, applies="US A3 Bullet (also Golden Bullet/TT)", quote="Wheelbase 1080 mm")
E("vehicle.wheelbase", "wheelbase (EU type approval A3)", 1080, "mm", "RDW", "wielbasis 108 (cm)", "homologation", True, applies="A3-frame models e12*92/61*0011/0012")
E("vehicle.length", "overall length", 1640, "mm", "WPB-A3-NL", "pdf p.6", "oem-manual", True, applies=A3)
E("vehicle.length", "overall length", 1640, "mm", "US-BULLET-OM", "pdf p.8", "oem-manual", True, applies="US Bullet")
E("vehicle.length", "overall length", 1640, "mm", "KOK-A3ML-1986EX", "p.2", "oem-brochure", True, applies="A3MS/A3ML export 1986")
E("vehicle.width", "overall width", 620, "mm", "WPB-A3-NL", "pdf p.6", "oem-manual", True, applies="A3 (NL)")
E("vehicle.width", "overall width", 620, "mm", "KOK-A3ENS-IT-1987", "p.1", "oem-brochure", True, applies="A3 E/N/S (IT)")
E("vehicle.width", "overall width", 680, "mm", "KOK-A3-IT-1987", "p.1", "oem-brochure", True, applies="A3 AR/AL/BK/BS/GB (IT; wider bars/mirrors?)")
E("vehicle.height", "overall height", 1020, "mm", "WPB-A3-NL", "pdf p.6", "oem-manual", True, applies="A3 (NL)")
E("vehicle.height", "overall height", 1040, "mm", "KOK-A3ENS-IT-1987", "p.1", "oem-brochure", True, applies="A3 E/N/S (IT)")
E("vehicle.height", "overall height", 1050, "mm", "KOK-A3-IT-1987", "p.1", "oem-brochure", True, applies="A3 AR..GB (IT)")
for v, doc, ap in ((44, "WPB-A3-NL", "A3 (NL)"), (44, "KOK-A3M-1984", "A3M UK 1984"), (44, "KOK-A3MS-1986EX", "A3MS export 1986"), (44, "KOK-A3ML-1986EX", "A3ML export 1986"),
                   (45, "KOK-A3ML-1987UK", "A3ML UK 1987"), (47, "KOK-A3MS-1986UK", "A3MS UK 1986"), (44, "KOK-A3-IT-1987", "A3 AR..GB IT 1987"), (43, "KOK-A3ENS-IT-1987", "A3 E/N/S IT 1987"),
                   (44, "KOK-NL-1989", "A3 B NL"), (45, "KOK-NL-1989", "Snorfiets NL (1 speed)"), (44, "KOK-1976", "Automatic 3 1976"), (42, "KOK-1976", "Automatic NT 1976")):
    E("vehicle.mass.dry", "dry mass (fuel excluded)", v, "kg", doc, "spec block", "oem-brochure" if doc.startswith("KOK") else "oem-manual", True, applies=ap)
E("vehicle.mass.dry", "dry mass range", [46, 52], "kg", "US-BULLET-OM", "pdf p.8", "oem-manual", True, applies="US Bullet range ('depends on model')")
E("vehicle.mass.dry", "dry mass", 57, "kg", "LINEUP", "colibri_1989 (tomos.si archive 2004)", "oem-brochure", True, applies="Colibri 1989-97")
E("vehicle.mass.dry", "dry mass", 51, "kg", "LINEUP", "targa / sprint_a35 / classic_1999 (archive 2004, TMS Table 5)", "oem-brochure", True, applies="Targa LX, Sprint, Classic")
E("vehicle.mass.empty_rdw", "empty mass per RDW variant", [45, 56], "kg", "RDW", "massa_ledig_voertuig over A3 rows", "homologation", True, applies="A3-frame EU-approved variants")
E("vehicle.speed.max", "design max speed", [25, 45], "km/h", "RDW", "maximale_constructiesnelheid", "homologation", True, applies="NL snor (25) / brom (45)")
E("vehicle.seat_height", "seat top above ground (A3ML 1987 photo)", 800, "mm", "references/leaflets/a3ml_1987_uk_p1.jpg", "photo-scaled: seat top y=970 px, ground y=1560 px, 1.36 mm/px", "estimated", False, tol=40, applies="A3ML 1987", note="slight 3/4 perspective; scale from wheelbase 1080 = 795 px")
E("chassis.fork.travel", "front fork travel", 60, "mm", "KOK-1976", "A3 paragraph", "oem-brochure", True, applies="Automatic 3 1976")
E("chassis.fork.travel", "front fork travel ('play')", 70, "mm", "US-BULLET-OM", "pdf p.7", "oem-manual", True, applies="US Bullet")
E("chassis.shock.travel", "rear shock travel", 40, "mm", "US-BULLET-OM", "pdf p.7", "oem-manual", True)
E("chassis.fork.spring.free_length", "fork spring free length", 215, "mm", "WM-A35", "pdf p.48", "oem-manual", True, note="limit 200 mm", applies=A35)
E("chassis.swingarm.pivot_bolt", "swinging-arm pivot bolt", "M12 x 1.25 x 120", "mm", "OBN-A3MS-1985", "pdf p.26 ref 2 (026.083)", "oem-manual", True, applies="A3MS/A3ML (A3 frame)")
E("chassis.shock.mount_bolt", "rear shock mounting screws", "M10 x 35 (025.409, x4)", "mm", "OBN-A3MS-1985", "pdf p.26 ref 11", "oem-manual", True, applies="A3MS/A3ML")
E("chassis.steering.balls", "steering-head balls", "Ø5 mm (044.535), qty printed 42", "mm", "OBN-A3MS-1985", "pdf p.28 ref 19", "oem-manual", True, note="qty as printed; likely both races together")
E("controls.grip.dia", "handlebar grip covers", "Ø23 (throttle side) / Ø21", "mm", "OBN-A3MS-1985", "pdf p.32 refs 13-14", "oem-manual", True, note="implies 22 mm / 7/8 in bar on the RH throttle tube and ~20 mm on LH - inference not in the source")
for k, v, n in (("wheel.front.tyre.size", "2 1/4-16", "A3MS/A3ML 1985, A3S/L/SL, A35, Sprint/Targa"), ("wheel.rear.tyre.size", "2 1/4-16", "same")):
    E(k, "tyre size", v, None, "OBN-A3MS-1985", "pdf p.34 ref 24, p.36 ref 28", "oem-manual", True, applies=n)
E("wheel.rim.bead_seat_dia", "16 in rim bead seat diameter (ETRTO 406)", 406.4, "mm", "derived", "16 in nominal", "derived", True, note="standard 16 in rim; ETRTO 406")
od = 406.4 + 2 * 2.25 * 25.4 * 1.0
E("wheel.tyre.od", "tyre outside diameter 2.25-16 (section height taken = section width)", round(od, 1), "mm", "derived", "406.4 + 2 x 57.2", "derived", False, tol=10, note="moped tyres of this era are ~100 % aspect; cross-check: printed designation '20 x 2.25 in' = 508 mm nominal OD; photo check 505 mm (A3ML 1987 leaflet)")
E("wheel.tyre.od_photo", "front tyre OD measured on A3ML 1987 leaflet photo", 505, "mm", "references/leaflets/a3ml_1987_uk_p1.jpg", "372 px x 1.36 mm/px", "estimated", False, tol=25)
circ = math.pi * 515
E("wheel.tyre.rolling_circumference", "rolling circumference (assumed dynamic OD 515 mm)", round(circ), "mm", "derived", "pi x 515", "derived", False, tol=40)
E("wheel.spokes", "spokes per wheel (spoked versions)", 36, None, "OBN-A3MS-1985", "pdf p.34 ref 25, p.36 ref 24", "oem-manual", True)
E("wheel.bearing", "wheel bearing (A3MS/ML)", "6001 Z (12x28x8)", None, "OBN-A3MS-1985", "pdf p.34 ref 10", "oem-manual", True, note="dimensions are the ISO 6001 standard, not printed")
E("wheel.bearing", "wheel bearing (A35/Colibri)", "6201-Z 12x32x10", None, "WM-A35", "pdf p.7", "oem-manual", True)
E("brake.drum.id", "brake drum inside diameter (front and rear)", 90, "mm", "US-BULLET-OM", "pdf p.7", "oem-manual", True)
E("brake.shoe.width", "brake shoe width", 18, "mm", "US-BULLET-OM", "pdf p.7", "oem-manual", True)
E("drive.chain.pitch", "chain 1/2 x 3/16 in (415-type)", 12.7, "mm", "WPB-A3-NL", "pdf p.6", "oem-manual", True)
E("drive.chain.links", "chain rollers", 90, None, "OBN-A3MS-1985", "pdf p.36 ref 29", "oem-manual", True, applies="A3MS/A3ML 1985, A3S/L/SL, Sprint/Targa")
E("drive.chain.links", "chain links", 91, None, "WPB-A3-NL", "pdf p.6", "oem-manual", True, applies="A3 (NL)")
E("drive.chain.links", "chain rollers", 96, None, "WM-A35", "pdf p.5", "oem-manual", True, applies="Colibri/A35 (WM drawing)")
E("drive.sprocket.front.teeth", "mainshaft chain sprocket", 26, None, "WM-A35", "pdf p.5", "oem-manual", True, applies=A35)
E("drive.sprocket.rear.teeth", "rear wheel sprocket", 22, None, "WM-A35", "pdf p.5", "oem-manual", True, applies="A35 50 km/h; A3MS/ML 1985; US A3 SP")
E("drive.sprocket.rear.teeth", "rear wheel sprocket (restricted)", 24, None, "US-A3-ERM", "pdf p.5", "oem-manual", True, applies="US A3 GM (25 mph)")
E("drive.sprocket.rear.teeth", "rear sprocket for 25 km/h (dealer)", 33, None, "TOMOSHOP", "https://www.tomoshop.nl/en-gb/info-center/tomos-sprocket-ratio", "aftermarket-spec", False, applies="A3/A35 NL 25 km/h")
r2 = 13.631
E("drive.speed_per_1000rpm.2nd", "road speed per 1000 rpm in 2nd (26/22, 2.25-16)", round(1000 / r2 * circ / 1e6 * 60, 2), "km/h", "derived", "1000/13.631 x 1.618 m x 60/1000", "derived", False, note="5200 rpm -> about 37 km/h; 45 km/h needs ~6300 rpm or a lower overall ratio: the A3 and A35 boxes may differ, check")
E("engine.bore", "bore", 38, "mm", "WM-A35", "pdf p.4", "oem-manual", True)
E("engine.stroke", "stroke", 43, "mm", "WM-A35", "pdf p.4", "oem-manual", True)
E("engine.crank.throw", "crank radius", 21.5, "mm", "derived", "stroke / 2", "derived", True)
E("engine.rod_cc", "conrod centre distance", None, "mm", "not found", "-", "estimated", False, note="no document gives it; port-height vs timing check suggests about 85 mm (see service-data port_timing_cylinder)", tol=5)
E("engine.cylinder.height", "cylinder height (port map)", 67.0, "mm", "WM-A35", "pdf p.38", "oem-manual", True, applies=A35)
E("engine.port.exhaust.height", "exhaust port height", 10.0, "mm", "WM-A35", "pdf p.38", "oem-manual", True, applies=A35)
E("engine.port.transfer.height", "transfer port height", 7, "mm", "WM-A35", "pdf p.38", "oem-manual", True, applies=A35)
E("engine.port.blowdown", "exhaust-to-transfer step", 5.5, "mm", "WM-A35", "pdf p.38", "oem-manual", True, applies=A35)
E("engine.port.intake.width", "intake window width (two windows + bridge)", 26.0, "mm", "WM-A35", "pdf p.38", "oem-manual", True, applies=A35)
E("engine.port.exhaust.duration", "exhaust duration 50/40 km/h", [135, 130], "deg", "WM-A35", "pdf p.38-39", "oem-manual", True, applies=A35)
E("engine.port.transfer.duration", "transfer duration 50/40 km/h", [94, 88], "deg", "WM-A35", "pdf p.38-39", "oem-manual", True, applies=A35)
E("engine.port.intake.duration", "intake duration 50/40 km/h", [180, 141], "deg", "WM-A35", "pdf p.38-39", "oem-manual", True, applies=A35)
E("engine.ignition.advance", "ignition advance 50/40 km/h", [20, 17], "deg BTDC", "WM-A35", "pdf p.38-39", "oem-manual", True, applies=A35)
E("engine.ignition.advance_mm", "ignition advance", 1.5, "mm BTDC", "WM-A35", "pdf p.4", "oem-manual", True, applies=A35, tol=0.2)
E("engine.ignition.advance_mm", "ignition advance", [1.8, 2.0], "mm BTDC", "WPB-A3-NL", "pdf p.6", "oem-manual", True, applies="A3")
E("engine.compression_ratio", "compression ratio", 8.5, ":1", "WPB-A3-NL", "pdf p.6", "oem-manual", True, applies="A3")
E("engine.compression_ratio", "compression ratio", 9.1, ":1", "WM-A35", "pdf p.4", "oem-manual", True, applies=A35)
E("exhaust.pipe.od", "exhaust pipe diameter", 26, "mm", "US-A3-ERM", "pdf p.5", "oem-manual", True, applies="US A3 SP (30 mph)")
E("exhaust.pipe.od", "exhaust pipe diameter (restricted)", 22, "mm", "US-A3-ERM", "pdf p.5", "oem-manual", True, applies="US A3 GM (25 mph)")
E("exhaust.pipe.od_aftermarket", "aftermarket A3/A35 exhaust header sizes offered", [26, 28], "mm", "TOMOSHOP", "exhaust listings (Biturbo 28 mm, LeoVince Sito Plus 26 mm)", "aftermarket-spec", False)
E("piston.length", "piston length", [50, 52.5], "mm", "US-A3-ERM", "pdf p.5", "oem-manual", True, applies="US A3 SP / GM")
E("piston.code", "piston size code in catalogue", "38.0 x 50 / 38.5 x 50", "mm", "OBN-SPRINT-TARGA-2001", "pdf p.7 (OCR)", "oem-manual", False, applies="Sprint/Targa (A35)")
E("piston.pin.dia", "gudgeon pin diameter (A35-engined Sprint/Targa)", 12, "mm", "OBN-SPRINT-TARGA-2001", "pdf p.7 ref 28 (OCR, clean)", "oem-manual", False, applies="Sprint, Targa, Targa LX (A35 engine)", quote="207448 BATNI SORNIK 12mm (+0,001,-0,002) / 227501 BATNI SORNIK 12mm (+0,002,-0,005)", note="OCR layer only; A3 pin size not printed in the A3MS catalogue (201.627 'Batni sornik', no size)")
E("bearing.crank", "crankshaft main bearings", "6203-C3 17x40x12 (x2)", None, "WM-A35", "pdf p.7", "oem-manual", True, applies=A35)
E("bearing.mainshaft", "mainshaft bearing", "6006 30x55x13", None, "WM-A35", "pdf p.7", "oem-manual", True, applies=A35)
E("bearing.countershaft", "countershaft bearing", "6201 12x32x10", None, "WM-A35", "pdf p.7", "oem-manual", True, applies=A35)
E("fuel.tank.capacity", "fuel tank (A3 frame tank)", 4.0, "l", "WPB-A3-NL", "pdf p.6", "oem-manual", True, note="reserve 0.5 l")
E("gearbox.oil", "gearbox oil quantity", [220, 300], "cm3", "WPB-A3-NL / WM-A35", "pdf p.6 / pdf p.4", "oem-manual", True, note="220 A3, 300 A35/Colibri")
# photo calibrations
E("ref.photo.scale", "A3ML 1987 UK leaflet p.1 photo (RH side, slight 3/4)", 1.36, "mm/px", "references/leaflets/a3ml_1987_uk_p1.jpg", "rear axle ~(235,1340) px, front axle ~(1030,1382) px in the 1231x1742 JPEG; wheelbase 1080 mm", "estimated", False, tol=0.07)
E("ref.photo.scale", "Commons 'Tomos A35 ... right side view' (shows LH chain side; camera high, oblique)", 1.36, "mm/px", "references/commons/Tomos_A35_50cc_moped_(black,_with_high-rise_handlebars)_-_right_side_view.jpg", "front hub ~(490,680), rear hub ~(1285,615) in the 1920x887 file", "estimated", False, tol=0.14, note="perspective: front tyre reads 576 mm; use only for proportions")

# hard points scaled from the US Bullet owner's manual line drawing (fig. 4, RH side, orthographic-looking)
# image references/us_bullet_om_fig4_a3_bullet_sideview_RH.png 563x453 px; front hub (89,338), rear hub (397.5,336), ground y=411
# scale 1080 mm / 308.5 px = 3.50 mm/px; checks: front tyre 148.5 px = 520 mm (2.25-16 nominal ~520); length tyre-front..carrier-end 473.5 px = 1657 mm (spec 1640)
FIG = "references/us_bullet_om_fig4_a3_bullet_sideview_RH.png"
for key, comp, xy, tol, note in (
    ("hp.rear_axle", "rear axle centre", [0, 259], 10, "x=0 by convention; y = tyre radius"),
    ("hp.front_axle", "front axle centre", [1080, 259], 10, "wheelbase from OEM; y from drawing (74 px)"),
    ("hp.steering_head.top", "steering head (top of head tube)", [814, 784], 30, "px (165,187)"),
    ("hp.steering_head.bottom", "steering head (bottom of head tube)", [866, 616], 30, "px (150,235)"),
    ("hp.swingarm_pivot", "swingarm pivot (nut on the arm, ahead of the rear wheel)", [429, 259], 40, "px (275,337); low confidence: the hexagon may be the rear engine mount"),
    ("hp.cylinder_head", "cylinder head centre (cylinder near-horizontal, pointing forward)", [674, 354], 30, "px (205,310)"),
    ("hp.seat.front", "seat front top", [394, 788], 30, "px (285,186)"),
    ("hp.seat.rear", "seat rear end", [-51, 760], 30, "px (412,~194)"),
    ("hp.handlebar.grip", "handlebar grip centre", [700, 941], 40, "px (197,142)"),
    ("hp.headlamp", "headlamp centre", [954, 756], 30, "px (125,195)"),
    ("hp.carrier.rear_end", "luggage carrier rear end / top rail", [-322, 630], 30, "px (490,231)"),
    ("hp.tail_lamp", "tail lamp centre", [-298, 451], 30, "px (482,282)"),
):
    E(key, comp, xy, "mm [x fwd of rear axle, y above ground]", FIG, "US-BULLET-OM fig. 4 (pdf p.5-6), scaled 3.50 mm/px", "estimated", False, tol=tol, note=note, applies="US A3 Bullet (A3 pressed-steel frame; same frame family as A3M/MS/ML)")
E("hp.rake", "steering axis angle from vertical", 25, "deg", FIG, "fork tube line in fig. 4", "estimated", False, tol=5, note="fork legs read 22-30 deg depending on the line used; no OEM caster/trail figure found")
E("vehicle.seat_height", "seat top above ground (US Bullet drawing)", 788, "mm", FIG, "fig. 4 scaled", "estimated", False, tol=30)
E("ref.photo.scale", "US Bullet OM fig. 4 line drawing", 3.50, "mm/px", FIG, "wheelbase 308.5 px", "estimated", False, tol=0.05, note="tyre and overall-length cross-checks within 1-2 %")

dims = {"bike": "Tomos Automatic A3 / A35 / Colibri family", "compiled": DATE, "generatedBy": "_scripts/build_data.py",
        "notes": ["Every entry has a source doc (see service-data.json 'sources') and a tag (oem-manual | oem-brochure | homologation | aftermarket-spec | derived | estimated).",
                  "Tyre designations: '20 x 2.25 in' in 1970s-80s leaflets is the overall-diameter style name of the 2 1/4-16 tyre (US Bullet OM p.7 prints both). The TMS table's '17 x 2.25' for A3 S/L/SL conflicts with the A3 S/L/SL catalogue (tyre 044924 = 2 1/4-16) - catalogue preferred."],
        "entries": D,
        "totals": {"entries": len(D), "verifiedTrue": sum(1 for e in D if e["verified"]), "verifiedFalse": sum(1 for e in D if not e["verified"]),
                   "byTag": {t: sum(1 for e in D if e["tag"] == t) for t in sorted({e["tag"] for e in D})}}}
(F / "dimensions.json").write_text(json.dumps(dims, ensure_ascii=False, indent=1))

# ------------------------------------------------------------------ colours.json
col = {
    "bike": "Tomos Automatic A3 / A35 / Colibri family", "compiled": DATE, "generatedBy": "_scripts/build_data.py",
    "colourCodeSystem": {
        "1970s-1990s": "No paint codes found. The 1985 A3MS/A3ML and A3 S/L/SL catalogues list painted parts twice ('lakiran' = painted in body colour, 'grundiran' = primed) and chrome parts as 'kromiran'; the colour itself is not encoded in the 6-digit code.",
        "2001+": "Sprint/Targa 2001 catalogue p.2: 9-character codes 241000-242999 for painted parts; '241000 lak' painted (state colour), '241000 gru' primed, '241000x91' black heat-resistant, '241000c51' bright chrome.",
        "sourceForCodes": "OBN-SPRINT-TARGA-2001 p.2 (OCR, read)"},
    "factoryColoursByModel": [
        {"model": "Automatic 3 MS (UK, Tomos Nederland U.K. Division)", "year": 1986, "colours": ["blue", "red", "metalized silver"], "src": {"doc": "KOK-A3MS-1986UK", "page": "p.1 (OCR)"}, "quote": "Automatics are available in the following colours: -blue - red - metalized silver", "tag": "oem-brochure", "verified": True},
        {"model": "Automatic 3 ML (UK)", "year": 1987, "colours": ["blue", "red", "black"], "src": {"doc": "KOK-A3ML-1987UK", "page": "p.2 (OCR)"}, "quote": "Automatics are available in the following colours: - blue - red - black", "tag": "oem-brochure", "verified": True, "photo": "references/leaflets/a3ml_1987_uk_p1.jpg (red)"},
        {"model": "A3 AR (IT)", "year": 1987, "colours": ["bianco (white)", "silver"], "src": {"doc": "KOK-A3-IT-1987", "page": "p.2 (OCR)"}, "quote": "A3 AR Ruote a raggi ... Colori disponibili: bianco - silver", "tag": "oem-brochure", "verified": True, "photo": "references/leaflets/a3_it_1987_models_p2.jpg"},
        {"model": "A3 AL (IT)", "year": 1987, "colours": ["bianco (white)", "silver"], "src": {"doc": "KOK-A3-IT-1987", "page": "p.2 (OCR)"}, "quote": "A3 AL Ruote in lega ... Colori disponibili: bianco - silver", "tag": "oem-brochure", "verified": True},
        {"model": "A3 BK (IT)", "year": 1987, "colours": ["bianco metallizzato (metallic white)", "blu (blue)"], "src": {"doc": "KOK-A3-IT-1987", "page": "p.2 (OCR)"}, "quote": "A3 BK ... Colori disponibili: bianco metallizzato -blu", "tag": "oem-brochure", "verified": True, "note": "OCR line break: either 'metallic white and blue' or 'metallic white-blue' two-tone"},
        {"model": "A3 BS (IT)", "year": 1987, "colours": ["silver-rosso (silver / red)"], "src": {"doc": "KOK-A3-IT-1987", "page": "p.2 (OCR)"}, "quote": "Colori disponibili: silver-rosso", "tag": "oem-brochure", "verified": True},
        {"model": "A3 GB (IT, oil pump)", "year": 1987, "colours": ["nero (black)"], "src": {"doc": "KOK-A3-IT-1987", "page": "p.2 (OCR)"}, "quote": "Colore disponibile: nero", "tag": "oem-brochure", "verified": True},
        {"model": "A3 B (NL bromfiets)", "year": "c.1989", "colours": ["metallic rood", "Ontario blauw", "zwart", "wit"], "src": {"doc": "KOK-NL-1989", "page": "p.2 (OCR)"}, "quote": "KLEUR Metallic rood Ontario blauw Zwart Wit", "tag": "oem-brochure", "verified": True},
        {"model": "Tomos Snorfiets (NL 25 km/h, 1 speed)", "year": "c.1989", "colours": ["bleu-clair", "metallic rood", "wit"], "src": {"doc": "KOK-NL-1989", "page": "p.3 (OCR)"}, "quote": "KLEUR Bleu-Clair Metallic rood Wit", "tag": "oem-brochure", "verified": True},
        {"model": "Colibri (Giugiaro)", "year": 1989, "colours": ["light blue / white (leaflet photo)"], "src": {"doc": "KOK-COLIBRI-1989", "page": "p.3-4 photos"}, "tag": "oem-brochure (photo)", "verified": False, "note": "colour read from the photo only; no colour list in the text"},
        {"model": "Automatic 3 M (UK)", "year": 1984, "colours": ["white with red/blue stripes (leaflet photo)"], "src": {"doc": "KOK-A3M-1984", "page": "p.1 photo"}, "tag": "oem-brochure (photo)", "verified": False},
        {"model": "Automatic 3 MS (UK)", "year": 1984, "colours": ["silver (leaflet photo)"], "src": {"doc": "KOK-A3MS-1984", "page": "p.1 photo"}, "tag": "oem-brochure (photo)", "verified": False},
        {"model": "Automatic 3 ML (UK)", "year": 1984, "colours": ["red (leaflet photo)"], "src": {"doc": "KOK-A3ML-1984", "page": "p.1 photo"}, "tag": "oem-brochure (photo)", "verified": False},
    ],
    "usColoursSecondary": {"src": {"doc": "MYRONS", "url": "https://myronsmopeds.com/category/tomos-models"}, "tag": "secondary", "verified": False,
                           "rows": [["1975-76 Automatic (A3)", "salmon red or pink orange"], ["1976-77 A3SP / A3GM / A3SL", "metallic red, metallic blue, metallic brown, metallic lime"],
                                    ["1979-80 Bullet / Silver Bullet", "silver introduced late 1979"], ["1981-85 Bullet / Silver Bullet / Golden Bullet", "metallic red, metallic blue, silver, black"],
                                    ["1986-91 Bullet / Golden Bullet / Bullet TT", "metallic red, metallic blue, black"], ["1992-95 A35 range", "white, dark blue, dark green, emerald green, sky blue, red, black, dark gray, silver"],
                                    ["1992 Colibri", "red"], ["1992 Golden Bullet", "midnight blue sparkle (dark blue)"], ["1992 Golden Bullet TTLX", "dark green, dark blue"],
                                    ["1993-94 Sprint", "red, black, sky blue"], ["1994-95 Targa", "white with dark green / white with burgundy red"], ["1994-95 Targa LX", "black, red, hunter (dark) green, sky blue"],
                                    ["1994-95 Sprint TT", "charcoal (dark) gray, royal (ultra) blue, silver"], ["1995 Colibri", "dark gray sparkle"], ["1996-99 Sprint", "black, silver"],
                                    ["1996-99 Targa LX", "black, red, met blue, 99 yellow, white"], ["1996-99 Targa", "black, silver, teal, burgundy"], ["2000-01 Sprint", "black, silver"],
                                    ["2000-01 Targa LX", "black, red, met blue, 99 yellow"], ["2000-01 Targa", "black, silver, teal, ultra blue"], ["2002-05 Sprint", "black"],
                                    ["2002-04 LX", "black, red, met blue"], ["2002-04 Tomos (ST)", "black, red, teal, ultra blue"], ["2005-06 A35 Sprint", "black, silver"],
                                    ["2005-06 A35 LX", "black, red, 05 yellow"], ["2005-06 A35 ST", "black, red, ultra blue, purple"], ["2005 LX Limited", "silver"],
                                    ["1998 TT Classic", "black"], ["2002 Revival", "dark blue"], ["2003-04 Revival", "dark blue, burgundy"]]},
    "finishesFromCatalogues": [
        {"part": "frame, cable cover, centre stand, swinging arm, chain guard, side shields (A3MS/ML)", "finish": "body colour paint (lakiran) or primer (grundiran) spare", "src": {"doc": "OBN-A3MS-1985", "page": "pp.22-26"}, "verified": True},
        {"part": "front and rear mudguards, mudguard holder and stay (A3ML)", "finish": "chrome (kromiran); A3MS: painted", "src": {"doc": "OBN-A3MS-1985", "page": "p.22 ref 16, p.28 refs 15-17"}, "verified": True},
        {"part": "luggage carrier (A3ML)", "finish": "chrome in the 1987 leaflet photo", "src": {"doc": "KOK-A3ML-1987UK", "page": "p.1 photo"}, "verified": False},
        {"part": "exhaust (A3 / A3ML)", "finish": "chrome silencer with perforated heat shield (photo)", "src": {"doc": "KOK-A3ML-1987UK", "page": "p.1 photo"}, "verified": False},
        {"part": "alloy wheels (A3ML 1987)", "finish": "black-painted 6-spoke cast wheels with polished rim edge (photo)", "src": {"doc": "KOK-A3ML-1987UK", "page": "p.1 photo"}, "verified": False},
        {"part": "Sprint/Targa wheels", "finish": "silver ('SREBRN.')", "src": {"doc": "OBN-SPRINT-TARGA-2001", "page": "p.41-43 (OCR)"}, "verified": False},
        {"part": "Sprint/Targa centre stand, footrest", "finish": "black paint ('LAKIRANO ČRNO')", "src": {"doc": "OBN-SPRINT-TARGA-2001", "page": "p.27 (OCR)"}, "verified": False},
        {"part": "Sprint/Targa side shields, engine streamers, side covers", "finish": "black plastic ('črna plastika'), chain guard black matt plastic", "src": {"doc": "OBN-SPRINT-TARGA-2001", "page": "p.25 (OCR)"}, "verified": False},
        {"part": "Sprint/Targa rear shock", "finish": "grey ('SIV')", "src": {"doc": "OBN-SPRINT-TARGA-2001", "page": "p.27 (OCR)"}, "verified": False},
        {"part": "Sprint/Targa luggage carrier", "finish": "black or silver (two part numbers 230148 silver / 227514 black)", "src": {"doc": "OBN-SPRINT-TARGA-2001", "page": "p.21-23 (OCR)"}, "verified": False},
    ],
    "decals": [
        {"model": "A3MS / A3ML 1985", "items": "TOMOS 217.733 (1); Automatic 219.002 (2); A3MS 219.001 (2) / A3ML 219.012 (2)", "src": {"doc": "OBN-A3MS-1985", "page": "p.24"}, "verified": True},
        {"model": "A35 S / L / SL", "items": "ZZ A35 pair 229 002; TOMOS 229 003; A35-S 227 767; A35-L 227 612; A35-SL 227 617; SL fairing 'ZZ (maska)' 229 004; SL handlebar decal 222 146", "src": {"doc": "OBN-A35SLSL", "page": "p.10"}, "verified": True},
        {"model": "Sprint / Targa / Targa LX 2001", "items": "three decal groups (12-14), VIN decal 222048, 'Črn krog' 222146", "src": {"doc": "OBN-SPRINT-TARGA-2001", "page": "pp.28-33"}, "verified": False},
        {"model": "A3ML 1987 photo", "items": "black/white multi-stripe 'TOMOS' tank-spine decal, 'AUTOMATIC' and 'A3 ML' panel decals, 'KICK START' arrow on the engine cover", "src": {"doc": "KOK-A3ML-1987UK", "page": "p.1 photo"}, "verified": False},
    ],
    "approxSrgbFromPhotos": [
        {"slot": "paint_body (A3ML 1987 red)", "samples": {"front mudguard, lit": "#af5643", "headlamp fairing": "#83342a", "frame spine, shade": "#703029"},
         "src": "references/leaflets/a3ml_1987_uk_p1.jpg (60 dpi render of a printed leaflet; median of small boxes)", "tag": "estimated", "verified": False,
         "note": "print + scan + lighting; use only as a starting hue (orange-red), not as an OEM value"}],
    "gaps": ["No RAL/paint codes for any A3/A35 colour were found in public sources.", "RDW does not record moped colours.", "Colibri 1989 colour list not in the leaflet text."],
}
(F / "colours.json").write_text(json.dumps(col, ensure_ascii=False, indent=1))

# ------------------------------------------------------------------ sound-tuning.json
f0a = json.loads((F / "build_tmp/f0_787922.json").read_text())
f0b = json.loads((F / "build_tmp/f0_699628.json").read_text())
snd = {
    "compiled": DATE,
    "recordings": [
        {"slug": "fs-787922-tomos-automatic-passing", "url": "https://freesound.org/people/klankbeeld/sounds/787922/", "author": "klankbeeld", "licence": "CC BY 4.0",
         "attribution": "\"moped tomos automatic passing 259 PM 170218_1087\" by klankbeeld (freesound.org/s/787922/), CC BY 4.0",
         "bike": "Tomos automatic (tags 'Tomos-automatic'; exact model not stated - in NL most likely an A3/A35 snor- or bromfiets)", "scenario": "pass-by at ~50 m on a polder road, 's-Hertogenbosch NL, 2017-02-18",
         "original": "48 kHz 24 bit stereo, 58.6 s; Sennheiser MKH30/50 MS", "file": "research/tomos/sounds/raw/automatic_a3/fs-787922-tomos-automatic-passing-hq.ogg (Freesound HQ preview, Vorbis ~190 kb/s, 48 kHz)",
         "analysis": {"method": "_scripts/analyse_f0.py (harmonic sum, 0.5 s frames)", "f0_p10_p50_p90_Hz": f0a["f0_p10_p50_p90_Hz"], "rpm_if_2stroke": f0a["rpm_if_2stroke_p10_p50_p90"],
                      "reading": "stable 53.5-54 Hz for most of the pass = 3210-3240 rpm (2-stroke, one firing per rev). In 2nd gear (13.63 overall, 1.62 m roll-out) that is about 23 km/h: consistent with a 25 km/h snorfiets cruising. Derived, not verified."},
         "shippableInApp": True, "conditions": "attribution string in credits"},
        {"slug": "fs-699628-old-tomos", "url": "https://freesound.org/people/dibko/sounds/699628/", "author": "dibko", "licence": "CC BY 4.0",
         "attribution": "\"Old Tomos.wav\" by dibko (freesound.org/s/699628/), CC BY 4.0",
         "bike": "'old Tomos motorcycle' (model unknown - could be APN/Colibri as well as an Automatic)", "scenario": "Lokanja vas (SI), passing/revving, ZOOM H5", "original": "44.1 kHz 16 bit stereo, 27.9 s",
         "file": "research/tomos/sounds/raw/colibri_puch/fs_699628_preview-hq.mp3 (downloaded by the colibri_puch task; not duplicated)",
         "analysis": {"f0_p10_p50_p90_Hz": f0b["f0_p10_p50_p90_Hz"], "rpm_if_2stroke": f0b["rpm_if_2stroke_p10_p50_p90"], "reading": "about 89 Hz = 5300 rpm if a 2-stroke single (near the A3 power peak of 5500)"},
         "shippableInApp": "attribution required; author asks not to redistribute the raw file as stock material", "conditions": "use in-app as part of the work, never as a raw download"},
        {"slug": "fs-22041-brommer", "url": "https://freesound.org/people/Charel%20Sytze/sounds/22041/", "licence": "CC BY 3.0", "bike": "unknown Dutch moped ('brommer'), neighbour leaving on a rainy day", "downloaded": False,
         "note": "brand unknown; listed only as a generic NL moped reference"},
    ],
    "linksOnly": [
        {"note": "YouTube/social clips are links only (never downloaded). None were curated by this task; search terms that work: 'Tomos A3 automatic start', 'Tomos A35 Targa sound', 'Tomos automatik zvok', 'Tomos A35 70cc'."}],
    "soundRelevantFacts": [
        "A3: CR 8.5, 2 KM at 5500 rpm (1976); NL A3 Encarwi A85 jet 48; A3MS/ML 1985 Dell'Orto SHA 14-12 jet 51 (service-data.json carburettor_intake).",
        "A35/Colibri: reed valve, CR 9.1, 1.45 kW at 5200 rpm, 3.5 Nm at 3500 rpm; port durations exhaust 135 / transfer 94 / intake 180 deg (50 km/h version), 130 / 88 / 141 deg (40 km/h).",
        "Exhaust: one-piece welded pipe + silencer with removable perforated baffle tube (A3MS 207.102, A35 227 565) sealed with asbestos cord; US A3 SP Ø26 pipe vs GM Ø22 (restricted).",
        "Two centrifugal clutches: idle disengaged; 1st engages off idle, 2nd at ~18-20 km/h; no gear lever, so rpm pattern = clutch slip, then 2nd-gear shift drop.",
        "Intake silencer box behind the carb (219.373 / 214.330) - part of the intake sound path.",
    ],
    "tuning": {
        "note": "Aftermarket parts for the A3/A35 bottom end (A35, A52 and A55 differ; check fitment). Prices EUR incl. VAT as listed on 2026-12-17.",
        "cylinders": [
            {"brand": "Airsal", "bore_mm": 44, "cc": 65, "material": "aluminium", "pin_mm": "10 or 12 (mofakult also lists a 10 mm pin version; check)", "altSrc": "https://www.mofakult.de/en/airsal-44-mm-cylinder-kit-tuning-10-mm-kobo-tomos-a35-16827", "price_eur": 99.95, "fits": "A35 / A52", "src": "https://www.tomoshop.nl/en-gb/tomos-a35-cylinders"},
            {"brand": "Airsal (Maxiscoot listing)", "bore_mm": 44, "cc": 63.7, "material": "aluminium", "fits": "A35", "src": "https://www.maxiscoot.com/en/product/cylinder-d.44mm-airsal-alu-65cc-tomos-a35-81021", "note": "title says 65 cc"},
            {"brand": "Alukit", "bore_mm": 44, "cc": 65, "material": "aluminium", "price_eur": 129.50, "fits": "A35 / A52", "src": "https://www.tomoshop.nl/en-gb/tomos-a35-cylinders"},
            {"brand": "Alukit", "bore_mm": 45, "cc": 70, "material": "aluminium", "pin_mm": 12, "weight_g": 900, "fits": "A35 / A52", "src": "https://www.tomoshop.nl/en-gb/cylinder/cylinder-tomos-a35-a52-70cc-45mm-alukit-aluminium.html"},
            {"brand": "Parmakit", "bore_mm": 45, "cc": 70, "material": "aluminium, Nikasil", "pin_mm": 12, "fits": "A35 / A52 (mofakult: 'Tomos A3 and A35')", "src": "https://mofakult.de/en/parmakit-45-mm-cylinder-kit-tuning-12-mm-kobo-tomos-a35-20245"},
            {"brand": "GPO", "bore_mm": 45, "pin_mm": 12, "ring_height_mm": 1.5, "fits": "A35", "src": "https://www.mofakult.de/en/gpo-45-mm-cylinder-kit-12-mm-kobo-tomos-a35-34720"},
            {"brand": "DMP", "bore_mm": 44, "cc": 65, "material": "aluminium", "price_eur": 79.90, "fits": "A35 / A52", "src": "https://www.tomoshop.nl/en-gb/tomos-a35-cylinders"},
            {"brand": "DMP", "bore_mm": 38, "cc": 50, "material": "cast iron or aluminium, 25 and 45 km/h versions", "price_eur": [43.90, 78.90], "fits": "A35 / A52", "src": "https://www.tomoshop.nl/en-gb/tomos-a35-cylinders"},
            {"brand": "Maxwell / Fast Arrow / Power1", "bore_mm": 44, "cc": 65, "price_eur": [64.90, 124.95], "fits": "A35 / A52", "src": "https://www.tomoshop.nl/en-gb/tomos-a35-cylinders"},
        ],
        "exhausts": [
            {"brand": "Biturbo", "model": "Gold (chrome, alu silencer)", "pipe_mm": 28, "type": "expansion chamber", "price_eur": 45.90, "fits": "A3 / A35", "src": "https://www.tomoshop.nl/exhaust-biturbo.html"},
            {"brand": "LeoVince", "model": "Sito Plus 730 (EU homologated)", "pipe_mm": 26, "price_eur": 73.90, "fits": "A3 / A35", "src": "https://tomoshop.nl/en-gb/exhaust-tomos-a3-a35-26mm-leovince-sito-plus-730-black-eu.html"},
            {"brand": "Homoet", "model": "P4 chrome exclusive (hand-made NL, 50-65 cc)", "pipe_mm": 28, "price_eur": 349.50, "fits": "A3 / A35", "src": "https://www.tomoshop.nl/en-gb/exhaust-tomos-a3-a35-28mm-homoet-p4-chrome-exclusive.html"},
            {"brand": "MLM", "model": "Silent Ninja (hidden expansion chamber)", "pipe_mm": 28, "price_eur": 189.67, "fits": "A3 / A35", "src": "https://www.tomoshop.nl/en-gb/exhaust-tomos-a3-a35-28mm-mlm-silent-ninja-hidden-expansion.html"},
            {"brand": "Tecno", "model": "Bullet (blank, alu silencer) / Estoril / Circuit", "pipe_mm": 28, "fits": "A3 / A35", "src": "https://www.tomoshop.nl/en-gb/bullet-exhaust-blank.html ; https://mopeddivision.com/tomos-a3-and-a35-tecno-estoril-performance-exhaust"},
        ],
        "carburettors": [
            {"stock": "Encarwi A85 (A3 NL), Dell'Orto SHA 14-12 jet 51 (A3MS/ML 1985), SHA 14/12 jet 53 (A35, secondary)", "src": "service-data.json carburettor_intake"},
            {"upgrade": "Dell'Orto SHA 15 / SHA 16 / PHBG 17.5 (sold as kits with Airsal 65 cc)", "src": "https://www.tomoshop.nl/en-gb/tomos-a35-cylinders"},
        ],
        "gearing": [
            {"setup": "26 front / 22 rear", "use": "original 45 km/h ratio A3/A35", "src": "https://www.tomoshop.nl/en-gb/info-center/tomos-sprocket-ratio (dealer) ; WM-A35 p.5 (factory)"},
            {"setup": "26 / 33", "use": "25 km/h (NL snor)", "src": "https://www.tomoshop.nl/en-gb/info-center/tomos-sprocket-ratio"},
            {"setup": "26 / 24, 26 / 26, 26 / 31", "use": "intermediate; US A3 GM used Z=24 rear", "src": "tomoshop sprocket-set listings; US-A3-ERM p.5"},
            {"setup": "27 front", "use": "possible only after grinding the crankcase", "src": "tomoshop sprocket page (search summary)"},
        ],
        "variator": "Not applicable: the A3/A35 is a 2-speed automatic with two centrifugal clutches, no variator. Tuning levers are clutch springs, sprockets, cylinder/exhaust/carb, restrictor removal (25->45 km/h conversion sets EUR 129.50-178.95 on tomoshop).",
        "otherTuningSources": ["wiki.tomosforum.nl category 'Opvoeren' (port maps, timing measurement, squish, 14/15 mm carbs, Puch cylinder on Tomos) - community, images downloaded to raw/tomosforum/ (Poortmap*, Timing*)"],
    },
}
(F / "sound-tuning.json").write_text(json.dumps(snd, ensure_ascii=False, indent=1))
print("service rows", sum(len(v) for v in S.values()), "dimensions", len(D), "colour model rows", len(col["factoryColoursByModel"]), "+ US", len(col["usColoursSecondary"]["rows"]))
