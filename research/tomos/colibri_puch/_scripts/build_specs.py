"""Write service-data.json, dimensions.json, colours.json and sounds/RECORDINGS.json for colibri_puch.

All values below were read by eye from the page images listed in DOCS (no OCR) or from the
named web pages. Every row carries doc + page + quote + tag + verified + confidence.
Usage: python3 -I _scripts/build_specs.py <family_dir>
"""
import json, math, os, sys

FAM = sys.argv[1]
DATE = "2026-12-17"
DVT = "https://www.dvotaktol.com/"

DOCS = {
    "LF-VS50": {"title": "Colibri VS, K, S, MS 50 - Tomos Koper, zloženka (leaflet, Serbo-Croatian)", "url": DVT + "colibri-vs-k-s-ms-50-tomos-koper-zlozenka", "pages": 6, "pageRule": "viewer page", "local": ["pages/vs50_ms50_leaflet_spec_p6.jpg", "references/colibri_vs50_photo_leaflet_p6.jpg", "references/colibri_vs50s_ms50_leaflet_p5.jpg", "references/colibri_50_leaflet_cover_colour_p1.jpg"], "type": "oem-brochure"},
    "LF-COL50-EN": {"title": "Moped Colibri 50 ccm (English export leaflet, Tomos Koper)", "url": DVT + "moped-colibri-50-ccm", "pages": 2, "pageRule": "viewer page", "local": ["pages/colibri50ccm_en_leaflet_spec_p2.jpg", "references/colibri_50ccm_en_leaflet_colour_photo_p1.jpg"], "type": "oem-brochure"},
    "LF-AOS": {"title": "Colibri A-OS / A-ON - kolo s pomožnim motorjem (leaflet, SL/SR, 1972)", "url": DVT + "zlozenka-colibri-aos-aon-kolo-s-pomoznim-motorjem", "pages": 2, "pageRule": "viewer page", "local": ["pages/colibri_a_os_leaflet_p1.jpg", "pages/colibri_a_on_leaflet_p2.jpg", "references/colibri_a_os_leaflet_colour_p1.jpg"], "type": "oem-brochure"},
    "OM1965": {"title": "Navodila za uporabo in vzdrževanje mopeda Colibri (VI. izdaja 1965, SL + SR columns)", "url": DVT + "navodila-za-uporabo-in-vzdrzevanje-mopeda-tomos-colibri-1965", "pages": 96, "pageRule": "printed page = viewer page - 1", "local": ["pages/om1965_tech_viewerp010.jpg ... p015.jpg", "references/colibri_T03/T11/T12/T13_silhouette_om1965_p5..p8.jpg"], "type": "oem-manual"},
    "CAT61-EN": {"title": "Spare Parts Catalogue Moped Colibri 03, 12, T03, T12 (Tomos Koper, March 1961, English)", "url": DVT + "katalog-rezervnih-delov-tomos-moped-colibri-03-12-T03-T12-en", "pages": 154, "pageRule": "printed '1 MP - n' = viewer page - 3", "local": ["data/cat1961_en.txt", "fiche/colibri_03_12_T03_T12_1961_en/", "references/colibri_03_12_T12_side_views_cat1961_p13.jpg"], "type": "oem-manual"},
    "CAT72-T12": {"title": "Katalog nadomestnih delov Moped Colibri T12 in T12-N, 1. izdaja 1972 (SL/SR)", "url": "https://obnovi.si/katalogi/", "pages": 105, "pageRule": "pdf page", "local": ["raw/obnovi/Katalog_Colibri_T12_T12N.pdf (gitignored)", "fiche/t12_t12n_1972_obnovi/", "data/t12_1972_verified.txt"], "type": "oem-manual"},
    "LF-SG250-EN": {"title": "Tomos Motorcycle SG-250 (English export leaflet, Tovarna motornih koles Tomos Koper)", "url": DVT + "tomos-motorcycle-sg-250", "pages": 2, "pageRule": "viewer page", "local": ["pages/sg250_en_leaflet_spec_p2.jpg", "references/tomos_sg250_en_leaflet_colour_p1.jpg"], "type": "oem-brochure"},
    "LF-SG-YU": {"title": "Zloženka Tovarna motornih koles Koper SG, SGA, SGS, SGSA (Serbo-Croatian)", "url": DVT + "zlozenka-tovarna-motornih-koles-koper-sg-sga-sgs-sgsa", "pages": 8, "pageRule": "viewer page", "local": ["pages/sg_sga_sgs_sgsa_yu_leaflet_spec_p6.jpg"], "type": "oem-brochure"},
    "LF-SV175-EN": {"title": "Tomos Motorcycle SV 175 ccm (English export leaflet)", "url": DVT + "tomos-motorcycle-sv-175-ccm", "pages": 2, "pageRule": "viewer page", "local": ["pages/sv175_en_leaflet_spec_p2.jpg", "references/tomos_sv175_en_leaflet_colour_p1.jpg"], "type": "oem-brochure"},
    "PUCH-PROG-1956": {"title": "Puch programme leaflet MS 50 L, RL/RLA 125, 175 SV/SVS, 250 SG/SGA/SGS/SGSA (Steyr-Daimler-Puch AG, Werk Freilassing, print code VII.56, German)", "url": DVT + "puch-ms-50l-rl-rla-125-sv-175-svs-175-sg-250-sgs-250-zlozenka", "pages": 8, "pageRule": "viewer page", "local": ["references/puch_graz_1956_programme_p5.jpg", "references/puch_graz_1956_programme_p6.jpg", "references/puch_graz_1956_programme_p7.jpg"], "type": "oem-brochure"},
    "LF-RL125": {"title": "Puch RL-RLA 125 leaflet (German)", "url": DVT + "puch-rl-rla-125-zlozenka", "pages": 8, "pageRule": "viewer page", "local": ["pages/puch_rl_rla125_leaflet_tech_p8.jpg", "references/puch_rla125_leaflet_side_p5.jpg"], "type": "oem-brochure"},
    "OM-PUCH-ROLLER": {"title": "Puch Roller R/RL 125, RLA 125, SR/SRA 125/150 Betriebsanleitung (4th ed., German) - dvotaktol title 'Navodilo za uporabo in vzdrževanje Puch R/RL 125 ...'", "url": DVT + "navodilo-za-uporabo-in-vzdrzevanje-puch-r-rl-125-rla-125-sr-sra-125-150", "pages": 83, "pageRule": "printed page = viewer page - 1", "local": ["pages/puch_roller_sr150_manual_tech_viewerp009..012.jpg"], "type": "oem-manual"},
    "TMS": {"title": "Brovinsky, Tomos - 60 let (Tehniški muzej Slovenije, 2015), appendix tables 1-2 (dLib URN:NBN:SI:DOC-8N2BUC8S)", "url": "https://www.dlib.si/details/URN:NBN:SI:DOC-8N2BUC8S", "pageRule": "appendix table", "local": ["../raw/dlib/brovinsky.txt (gitignored)"], "type": "secondary-museum"},
    "WIKI-COMMANDO": {"title": "Wikipedia: Norton Commando", "url": "https://en.wikipedia.org/wiki/Norton_Commando", "type": "secondary"},
    "P66H": {"title": "Puch66: Geschiedenis Tomos (NL club history)", "url": "https://www.puch66.nl/artikelen/geschiedenis-tomos/", "type": "secondary-club"},
    "P66F": {"title": "Puch66: Tomos framenummers / bouwjaar", "url": "https://www.puch66.nl/tomos-framenummers-bouwjaar-model/", "type": "secondary-club"},
    "SLWIKI": {"title": "sl.wikipedia: Tomos (model list)", "url": "https://sl.wikipedia.org/wiki/Tomos", "type": "secondary"},
}

TAGMAP = {"oem-brochure": "oem-brochure", "oem-manual": "oem-manual", "secondary-museum": "oem-brochure", "secondary": "aftermarket-spec", "secondary-club": "aftermarket-spec"}


def P(key, v, unit, doc, page, quote, verified=True, conf="high", tag=None, note=None, tol=None):
    r = {"key": key, "v": v, "unit": unit,
         "src": {"doc": doc, "page": page, "quote": quote},
         "tag": tag or TAGMAP.get(DOCS[doc]["type"], "oem-brochure") if doc in DOCS else (tag or "derived"),
         "verified": verified, "confidence": conf}
    if note:
        r["note"] = note
    if tol is not None:
        r["tol"] = tol
    return r

# --------------------------------------------------------------------------- SERVICE DATA
S = {}

S["colibri_vs50"] = [
    P("engine.type", "2T single, reverse (loop) scavenge, decompressor, fan cooling", None, "LF-VS50", 6, "Motor je dvotaktni, jednocilindrični, sa povratnim tokom ispiranja, dekompresorom i vazdušnim hladjenjem, sa ventilatorom"),
    P("engine.bore", 38, "mm", "LF-VS50", 6, "Prečnik cilindra 38 mm"),
    P("engine.stroke", 43, "mm", "LF-VS50", 6, "hod klipa 43 mm"),
    P("engine.displacement", 49, "cm3", "LF-VS50", 6, "radna zapremina 49 ccm"),
    P("engine.compression_ratio", 6.5, ":1", "LF-VS50", 6, "kompresioni odnos 6,5:1"),
    P("ignition.timing_btdc", 3.5, "mm", "LF-VS50", 6, "paljenje 3,5 mm ispred gornje mrtve tačke", note="OM1965 gives 2.5 mm BTDC for the later 03/12/T-models"),
    P("fuel.mix", "1:25 (4 %)", None, "LF-VS50", 6, "mešavinom ulja i benzina u razmeri 1:25 tj. 4%"),
    P("carb.model", "Bing 12 mm with needle; oil-wetted air filter", None, "LF-VS50", 6, "Bingov rasplinjač prečnika 12 mm sa iglom"),
    P("gearbox.speeds", 2, None, "LF-VS50", 6, "Menjačka kutija sa dve brzine. Posluživanje pokretom leve drške upravljača"),
    P("clutch.type", "multi-plate in oil", None, "LF-VS50", 6, "lamelasto kvačilo u ulju"),
    P("drive.primary.teeth", "58:16", None, "LF-VS50", 6, "od motora do menjačke kutije 58:16 i = 3,63"),
    P("drive.primary.ratio", 3.63, None, "LF-VS50", 6, "i = 3,63"),
    P("gearbox.ratio.1", 2.8, None, "LF-VS50", 6, "prva brzina 28:10, i = 2,8"),
    P("gearbox.ratio.2", 1.44, None, "LF-VS50", 6, "II brzina 23:16 i = 1,44"),
    P("drive.final.teeth", "34:11", None, "LF-VS50", 6, "od menjačke kutije do zadnjeg točka 34:11, i = 3,09"),
    P("drive.final.ratio", 3.09, None, "LF-VS50", 6, "i = 3,09"),
    P("drive.overall.1", round(58 / 16 * 28 / 10 * 34 / 11, 2), None, "LF-VS50", 6, "derived 58/16 x 28/10 x 34/11", tag="derived", note="equals OM1965 Colibri 03 overall I = 31.4"),
    P("drive.overall.2", round(58 / 16 * 23 / 16 * 34 / 11, 2), None, "LF-VS50", 6, "derived 58/16 x 23/16 x 34/11", tag="derived", note="equals OM1965 Colibri 03 overall II = 16.15"),
    P("drive.chain", "1/2 x 3/16 in", None, "LF-VS50", 6, "lancem 1/2 x 3,16\" (as printed)", conf="medium", note="printed '3,16' read as 3/16 in (CAT61/CAT72 print 1/2 x 3/16)"),
    P("perf.speed_in_gear", "25 / 50", "km/h", "LF-VS50", 6, "Prva brzina 25 km/h, druga brzina 50 km/h"),
    P("electrical.generator", "flywheel dynamo 6 V 17 W at 3200 rpm", None, "LF-VS50", 6, "dinamo sa magnetnim zamajcem 6 V 17 W kod 3200 obr./min"),
    P("electrical.headlamp_reflector", 85, "mm", "LF-VS50", 6, "Prečnik reflektora 85 mm"),
    P("electrical.headlamp_bulb", "Bilux 15/15 W", None, "LF-VS50", 6, "Bilux sijalice 15/15 W"),
    P("ignition.plug", "Bosch W 225 T 1", None, "LF-VS50", 6, "svećica Bosch W 225 T 1"),
    P("brake.drum_dia", 90, "mm", "LF-VS50", 6, "90 mm prečnik doboša"),
    P("brake.lining_width", 20, "mm", "LF-VS50", 6, "kočnicama 20 mm širine papuče"),
    P("fuel.tank", 4.6, "l", "LF-VS50", 6, "Tank za 4,6 l goriva, uključujući i rezervu"),
    P("perf.power", 2, "KS", "LF-VS50", 6, "Snaga 2 KS"),
    P("perf.consumption", "1.4 l/100 km at 30 km/h", None, "LF-VS50", 6, "potrošnja goriva 1,4 l na 100 km, kod brzine 30 km/č"),
    P("perf.climb", "9.5 % (2nd) / 20 % (1st)", None, "LF-VS50", 6, "penjanje na drugoj brzini 9,5%, u prvoj 20%"),
    P("mass.with_fuel", 43, "kg", "LF-VS50", 6, "težina sa gorivom 43 kg"),
    P("mass.gross_permissible", 135, "kg", "LF-VS50", 6, "Ukupna dozvoljena težina 135 kg"),
    P("perf.power", 2, "KM", "TMS", "Table 2 Colibri VS 50 (1956)", "2 KM; 50 km/h; 43 kg z gorivom", conf="high"),
    P("perf.vmax", 50, "km/h", "TMS", "Table 2 Colibri VS 50 (1956)", "50 km/h"),
    P("engine.lineage", "Puch MS 50 / VS 50 L (Steyr-Daimler-Puch) licence; MS 50 L in Puch 1956 programme: 2-speed twist-grip, 1.5 l/100 km at 40 km/h, 17 W, pressed-steel frame, 23-2.25 tyres, 4.6 l tank", None, "PUCH-PROG-1956", "5", "MS 50 L ... Zweigang-Drehgriffschaltung ... 1,5 l/100 km bei 40 km/h"),
]

S["colibri_01_04"] = [
    P("engine.compression_ratio", 6.5, ":1", "LF-COL50-EN", 2, "compression ratio 1:6.5"),
    P("perf.power", 2, "HP", "LF-COL50-EN", 2, "2 HP"),
    P("mass.dry", 40, "kg", "LF-COL50-EN", 2, "dry weight 40 kg", note="OM1965 'Težina vozila (suhog)' prints 55 kg for 03/T03 - large conflict; the 1965 03 is a heavier body with legshield/carrier options"),
    P("mass.operating", 44, "kg", "LF-COL50-EN", 2, "operating weight 44 kg"),
    P("mass.axle_load_permissible", 135, "kg", "LF-COL50-EN", 2, "axle loads 135 kg"),
    P("electrical.tail_bulb", "6 V / 2 W", None, "LF-COL50-EN", 2, "rear tail light 6 V/2 W"),
    P("variants", {"01": "one colour, bell, exhaust muffler underneath, low sports handlebar, black tyres, no carrier/mudguards",
                   "02": "two-coloured, otherwise as 01",
                   "03": "one colour, electric horn, chromed carrier",
                   "04": "two-coloured, horn, carrier, mudguards, exhaust pipe aside",
                   "11": "one colour, horn, kick starter, mudguards, no carrier",
                   "12": "many-coloured, horn, chromed carrier, mudguards, kick starter"}, None, "LF-COL50-EN", 2, "Type 01 ... Type 12 (equipment list, English)", conf="medium", note="paraphrased from the leaflet's equipment list"),
    P("engine.compression_ratio", 6.5, ":1", "OM1965", "printed 9 (viewer 10)", "kompresijsko razmerje 6,5:1 (03, T03, 12)"),
    P("perf.power", "2 KS at 6000 rpm", None, "OM1965", "printed 13 (viewer 14)", "03: 2 KS pri 6000 obr/min"),
    P("perf.vmax", 55, "km/h", "OM1965", "printed 13 (viewer 14)", "03: 55 km/h"),
    P("drive.overall.1", 31.4, None, "OM1965", "printed 10 (viewer 11)", "03: I 31,4"),
    P("drive.overall.2", 16.15, None, "OM1965", "printed 10 (viewer 11)", "03: II 16,15"),
    P("oil.gearbox", 200, "cm3", "OM1965", "printed 10 (viewer 11)", "200 ccm (03, 12)", conf="medium"),
    P("drive.sprocket.rear.teeth", 34, None, "CAT61-EN", "1 MP-92 (viewer 95)", "Chain sprocket z = 34 (03 / T03 / T12 columns)"),
    P("drive.chain.links", 94, "rollers", "CAT61-EN", "1 MP-94 (viewer 97)", "Driving chain 1/2\" x 3/16\", 94 rollers (03)"),
    P("carb.main_jet", 50, None, "CAT61-EN", "1 MP-44 (viewer 47)", "Bing / SRB 12 mm: Main jet 50; spare 48"),
    P("carb.alt", "Dell'Orto T 7 12D, main jet 48 (spares 46 / 50)", None, "CAT61-EN", "1 MP-46 (viewer 49)", "Carburettor body DELLORTO (T 7 12D); Main jet - 48"),
    P("perf.vmax", 55, "km/h", "TMS", "Table 2 Colibri 01-04 (1958/59; 1962)", "55 km/h (1962)"),
]

OM_COMMON = [
    P("ignition.timing_btdc", 2.5, "mm", "OM1965", "printed 9 (viewer 10)", "predvžig 2,5 mm pred zgornjo mrtvo lego", conf="medium"),
    P("fuel.mix", "1:25 (1:20 = 5 % during running-in)", None, "OM1965", "printed 9 (viewer 10)", "mešanica 1:25; med uvažanjem 5 %", conf="medium"),
    P("carb.model", "12 mm diffuser, needle clip 2nd groove, main jet 50, wet air cleaner and intake silencer", None, "OM1965", "printed 9 (viewer 10)", "difuzor 12 mm; igla v 2. zarezi; glavna šoba 50", conf="medium"),
    P("electrical.generator", "6 V 17 W at 3200 rpm", None, "OM1965", "printed 11 (viewer 12)", "Jačina dinama kod 3200 obrt./min 17 W; Napon 6 V"),
    P("electrical.headlamp_reflector", 85, "mm", "OM1965", "printed 11 (viewer 12)", "Diameter reflektora 85 mm"),
    P("electrical.headlamp_bulb", "6 V 15/15 W", None, "OM1965", "printed 11 (viewer 12)", "Žarnica z dvemi vlakni 6 V, 15/15 W"),
    P("electrical.tail_bulb", "6 V 2.4 W", None, "OM1965", "printed 11 (viewer 12)", "Zadnja luč 6 V 2,4 W"),
    P("ignition.plug", "W 225, gap 0.5 mm", None, "OM1965", "printed 11 (viewer 12)", "Svečka W 225; Razdalja elektrod na svečki 0,5 mm"),
    P("suspension.front.travel", 60, "mm", "OM1965", "printed 11 (viewer 12)", "Hod teleskopskih amortizerjev: Spredaj 60 mm"),
    P("suspension.rear.travel", 40, "mm", "OM1965", "printed 11 (viewer 12)", "Zadaj 40 mm"),
    P("brake.drum_dia", 105, "mm", "OM1965", "printed 11 (viewer 12)", "Premer pesta zavor 105 mm"),
    P("brake.lining_width", 25, "mm", "OM1965", "printed 11 (viewer 12)", "Širina oblog (ferod) zavor 25 mm"),
    P("wheel.tyre", "23\" x 2.25", None, "OM1965", "printed 12 (viewer 13)", "Zunanja in notranja 23\" x 2,25"),
    P("wheel.spoke", "2.5 dia x 190 mm", None, "OM1965", "printed 12 (viewer 13)", "Žbice 2,5 Ø x 190 mm"),
    P("fuel.tank", "5.5 l (incl. reserve) or 8.5 l", None, "OM1965", "printed 12 (viewer 13)", "Vsebina 5,5 l (tudi rezerva) oziroma 8,5 l"),
    P("perf.climb", "20 % / 9.5 %", None, "OM1965", "printed 13 (viewer 14)", "vzpon 20 % / 9,5 %", conf="medium"),
    P("perf.consumption", "2.0 l/100 km at 40 km/h; octane 86", None, "OM1965", "printed 13 (viewer 14)", "2,0 l/100 km pri 40 km/h", conf="medium"),
    P("starter.pedal_crank", 135, "mm", "OM1965", "printed 14 (viewer 15)", "Dolžina ročice pedala 135 mm"),
]

S["colibri_11_12"] = [
    P("engine.compression_ratio", 6.5, ":1", "OM1965", "printed 9 (viewer 10)", "6,5:1 (03, T03, 12)"),
    P("perf.power", "2.3 KS at 6600 rpm", None, "OM1965", "printed 13 (viewer 14)", "T03, 12, T12: 2,3 KS pri 6600 obr/min"),
    P("perf.vmax", 60, "km/h", "OM1965", "printed 13 (viewer 14)", "60 km/h (T03, 12, T12)"),
    P("drive.overall.1", 31.4, None, "OM1965", "printed 10 (viewer 11)", "12: I 31,4"),
    P("drive.overall.2", 13.5, None, "OM1965", "printed 10 (viewer 11)", "12: II 13,5", note="z=31 rear sprocket (CAT61) is consistent with a taller 2nd gear but 1st is unchanged - gear teeth not printed; not reconciled"),
    P("oil.gearbox", 200, "cm3", "OM1965", "printed 10 (viewer 11)", "200 ccm (03, 12)", conf="medium"),
    P("mass.dry", 56, "kg", "OM1965", "printed 14 (viewer 15)", "Težina vozila (suhog) ... 56 (12)"),
    P("mass.gross_permissible", 145, "kg", "OM1965", "printed 14 (viewer 15)", "Dozvoljeno ukupno opterećenje 145"),
    P("drive.sprocket.rear.teeth", 31, None, "CAT61-EN", "1 MP-92 (viewer 95)", "Chain sprocket z = 31 (12 column)"),
    P("drive.chain.links", 92, "rollers", "CAT61-EN", "1 MP-94 (viewer 97)", "Driving chain 1/2\" x 3/16\", 92 rollers (12)"),
    P("perf.power", "2.3 KM (1962)", None, "TMS", "Table 2 Colibri 11/12", "Colibri 12 (1962): 2,3 KM, 60 km/h"),
]

S["colibri_t03"] = [
    P("engine.compression_ratio", 6.5, ":1", "OM1965", "printed 9 (viewer 10)", "6,5:1 (03, T03, 12)"),
    P("perf.power", "2.3 KS at 6600 rpm", None, "OM1965", "printed 13 (viewer 14)", "T03: 2,3 KS pri 6600"),
    P("perf.vmax", 60, "km/h", "OM1965", "printed 13 (viewer 14)", "60 km/h"),
    P("gearbox.speeds", 3, None, "OM1965", "printed 10 (viewer 11)", "3 stopnje prenosa (T03, T12)"),
    P("drive.overall.1", 40.2, None, "OM1965", "printed 10 (viewer 11)", "T03 in T12: I 40,2"),
    P("drive.overall.2", 24.7, None, "OM1965", "printed 10 (viewer 11)", "II 24,7"),
    P("drive.overall.3", 15.6, None, "OM1965", "printed 10 (viewer 11)", "III 15,6"),
    P("oil.gearbox", 300, "cm3", "OM1965", "printed 10 (viewer 11)", "300 ccm (T03, T12)", conf="medium"),
    P("mass.dry", 55, "kg", "OM1965", "printed 14 (viewer 15)", "03 T 03 column: 55", note="TMS Table 2 gives 43 kg for T13/T03"),
    P("drive.sprocket.rear.teeth", 34, None, "CAT61-EN", "1 MP-92 (viewer 95)", "z = 34 (T03 column)"),
    P("mass.dry", 43, "kg", "TMS", "Table 2 Colibri T 13 / T 03", "43 kg", conf="medium"),
    P("fuel.tank", 5.5, "l", "TMS", "Table 2 Colibri T 13 / T 03", "5,5 l"),
]

S["colibri_t12"] = [
    P("engine.compression_ratio", 8.5, ":1", "OM1965", "printed 9 (viewer 10)", "8,5:1 (T12)", note="CAT61 lists T03/T12 head 203.015 'ε 1:8'"),
    P("engine.head", "203.015 cylinder head 'ε 1:8' (T03/T12)", None, "CAT61-EN", "1 MP-20 (viewer 23)", "Cylinder head ... ε 1:8"),
    P("perf.power", "2.3 KS at 6600 rpm", None, "OM1965", "printed 13 (viewer 14)", "T12: 2,3 KS pri 6600"),
    P("perf.power", "2.5 KM (1965 model)", None, "TMS", "Table 2 Colibri T 12 (1965, 1969*, 1970*)", "2,5 KM", conf="medium"),
    P("perf.vmax", 60, "km/h", "OM1965", "printed 13 (viewer 14)", "60 km/h"),
    P("gearbox.speeds", 3, None, "OM1965", "printed 10 (viewer 11)", "3 stopnje prenosa"),
    P("drive.overall.1", 40.2, None, "OM1965", "printed 10 (viewer 11)", "I 40,2"),
    P("drive.overall.2", 24.7, None, "OM1965", "printed 10 (viewer 11)", "II 24,7"),
    P("drive.overall.3", 15.6, None, "OM1965", "printed 10 (viewer 11)", "III 15,6"),
    P("oil.gearbox", 300, "cm3", "OM1965", "printed 10 (viewer 11)", "300 ccm (T03, T12)", conf="medium"),
    P("mass.dry", 58, "kg", "OM1965", "printed 14 (viewer 15)", "T-12: 58"),
    P("mass.gross_permissible", 205, "kg", "OM1965", "printed 14 (viewer 15)", "T-12: 205 (twin seat, two persons)"),
    P("drive.sprocket.rear.teeth", "34 (alt. 31 / 35)", None, "CAT72-T12", 83, "Verižno kolo z=34 / z=31 / z=35 (ref 20)"),
    P("drive.chain", "1/2\" x 3/16\", 94 rollers (alt. 92)", None, "CAT72-T12", 87, "Veriga 1/2\"x3/16\" 94 valjčkov / 92 valjčkov"),
    P("wheel.bearing", "6002 (2 per wheel)", None, "CAT72-T12", "77, 83", "Kroglični ležaj 6002, 2 kos"),
    P("wheel.spokes", "36 x 206.716 front and rear", None, "CAT72-T12", "81, 87", "Žbica 206.716 - 36"),
    P("steering.balls", "42 x dia 5 mm", None, "CAT72-T12", 61, "Kroglica Ø 5 - 42"),
    P("wheel.tyre", "23\" x 2.25\"", None, "CAT72-T12", "81, 87", "Plašč 23\"x2,25\" 044.931"),
    P("fuel.tank", 8.5, "l", "TMS", "Table 2 Colibri T 12 (1962/63)", "8,5 l", note="TMS prints 13 l for the 1965 T12 row - likely a misprint (OM1965 says 5.5 or 8.5 l)", conf="medium"),
]

S["colibri_t11"] = [
    P("perf.power", "2.3 KM (1963); 2.5 KM (1965)", None, "TMS", "Table 2 Colibri T 11", "1963 (1965: 2,5 KM)"),
    P("fuel.tank", 8.5, "l", "TMS", "Table 2 Colibri T 11", "vodoravni rezervoar 8,5 l"),
    P("mass", 55, "kg", "TMS", "Table 2 Colibri T 11", "55 kg"),
    P("perf.vmax", 60, "km/h", "TMS", "Table 2 Colibri T 11", "60 km/h"),
    P("gearbox.speeds", 3, None, "OM1965", "silhouette page (viewer 6)", "COLIBRI T-11 z nožnim zaganjačem in oporami za noge, 3 stopnje prenosa"),
]
S["colibri_t13"] = [
    P("mass", 43, "kg", "TMS", "Table 2 Colibri T 13 / T 03", "43 kg", conf="medium"),
    P("perf.vmax", 60, "km/h", "TMS", "Table 2", "60 km/h"),
    P("fuel.tank", 5.5, "l", "TMS", "Table 2", "5,5 l"),
    P("gearbox.speeds", 3, None, "OM1965", "silhouette page (viewer 9)", "COLIBRI T-13 ... 3 stopnje prenosa", conf="medium"),
]
S["colibri_scooter"] = [
    P("perf.power", 2.3, "KM", "TMS", "Table 2 Colibri Scooter (1960/61)", "2,3 KM"),
    P("gearbox.speeds", 3, None, "TMS", "Table 2", "3 prestave"),
    P("wheel.tyre", "12 x 3", None, "TMS", "Table 2", "12 x 3"),
    P("mass", 63, "kg", "TMS", "Table 2", "63 kg"),
    P("perf.vmax", 50, "km/h", "TMS", "Table 2", "50 km/h"),
    P("fuel.tank", 5.5, "l", "TMS", "Table 2", "5,5 l"),
    P("starter", "kick start; legshield; banana saddle", None, "TMS", "Table 2", "nožni zaganjač, ščitnik, 'banana' sedež", conf="medium"),
]
S["colibri_mosco"] = [
    P("mention", "Colibri Mosco 1960-1961, 3-speed, 48 km/h, 63 kg", None, "SLWIKI", "model list", "Colibri Mosco 1960-1961", verified=False, conf="low", note="not found in any factory document or TMS table; possibly a confusion with the Colibri Scooter (same 63 kg)"),
]
S["colibri_a_os"] = [
    P("engine.displacement", 49, "cm3", "LF-AOS", 1, "dvotaktni motor delovne prostornine 49 ccm"),
    P("perf.power", 1.8, "KM", "LF-AOS", 1, "razvija moč 1,8 KM (SR column prints 1,6 KS)", conf="medium", note="SL 1.8 KM vs SR 1.6 KS on the same leaflet; TMS Table 2 = 1.8 KM"),
    P("perf.vmax", 42, "km/h", "LF-AOS", 1, "največjo hitrost 42 km/h"),
    P("gearbox.speeds", 3, None, "LF-AOS", 1, "Ima tri prestave"),
    P("perf.consumption", "2 l/100 km", None, "LF-AOS", 1, "na 100 km ga porabi 2 l goriva"),
    P("fuel.tank", 5.5, "l", "LF-AOS", 1, "rezervoarjem, ki vsebuje 5,5 l goriva"),
    P("mass", 43, "kg", "TMS", "Table 2 Colibri A-OS (1972)", "43 kg"),
    P("sister.a_on", "A-ON: 2.25 KM, 4 speeds foot shift, 48 km/h, 2.2 l/100 km", None, "LF-AOS", 2, "A-ON ... 2,25 KM ... 4 prestave ... 48 km/h", conf="medium"),
]
S["nl_standaard_supersport"] = [
    P("history", "Standaard based on Puch VS50L (1958); Vedezo launched Standaard / Supersport / Tour De Luxe 1961; Supersport 1964 facelift: 'nieuwe vierkante tank, dikke sigaaruitlaat en een volschuimrubber buddyseat'; first standard foot shift in NL", None, "P66H", "web page", "nieuwe vierkante tank, dikke sigaaruitlaat en een volschuimrubber buddyseat", conf="medium"),
]
S["nl_silverstreak_2l_3l"] = [
    P("history", "Silverstreak 1963 (silver and black): 'hoge stuur, kleine koplamp, plaatstalen bagagerek en gebrek aan zijbeplating'; 1965 T03P renamed 3P (2-gear) / T3P (3-gear); later 2L/3L; 1968 2E/3E in other colours, 3L Sport; 2/3-gear models dropped 1973-74. Naming: digit = gears, L = forced-air cooling, E = ram-air", None, "P66H", "web page", "hoge stuur, kleine koplamp, plaatstalen bagagerek en gebrek aan zijbeplating", conf="medium"),
    P("type_approval", "03P NL B 0027 (1960); 2L NL B 6029 (1966)", None, "P66H", "lineup P66U (RDW type approvals)", "NL B 0027 / NL B 6029", conf="medium", tag="aftermarket-spec"),
]

S["puch_sg_250"] = [
    P("engine.type", "2T twin-piston single (split-single, 'Doppelkolben'), uniflow scavenge, fresh-oil lubrication by piston pump", None, "LF-SG250-EN", 2, "twin-piston single ... 2 x 45 x 78; fresh oil lubrication by piston pump", note="resolves the lineup VERIFY: TMS '45 x 78 single cylinder' is per piston, 2 pistons share one combustion chamber"),
    P("engine.bore", 45, "mm", "LF-SG250-EN", 2, "2 x 45 x 78 mm"),
    P("engine.stroke", 78, "mm", "LF-SG250-EN", 2, "2 x 45 x 78 mm"),
    P("engine.displacement", 248, "cm3", "TMS", "Table 1", "248 ccm"),
    P("engine.compression_ratio", 6.2, ":1", "LF-SG250-EN", 2, "compression ratio 1:6.2"),
    P("perf.power", "13.8 HP at 5800 rpm", None, "LF-SG250-EN", 2, "13.8 HP at 5800 r.p.m.", note="YU leaflet and TMS: 13.8 KS at 5400 rpm; Puch 1956 programme: 14 PS - rpm conflict not resolved"),
    P("perf.power", "13.8 KS at 5400 rpm", None, "LF-SG-YU", 6, "13,8 KS pri 5400 o/min"),
    P("perf.torque", "2.3 mkg at 3200 rpm", None, "LF-SG250-EN", 2, "2.3 mkg at 3200"),
    P("perf.torque", "2.3 mkg at 3000 rpm", None, "LF-SG-YU", 6, "2,3 mkg pri 3000"),
    P("carb.model", "Puch needle carburettor", None, "LF-SG250-EN", 2, "Puch needle carburettor", conf="medium"),
    P("drive.primary", "duplex chain", None, "LF-SG250-EN", 2, "duplex primary chain"),
    P("gearbox.speeds", 4, None, "LF-SG250-EN", 2, "4-speed, pedal shift"),
    P("drive.overall", [19.5, 10.6, 7.1, 5.4], None, "LF-SG250-EN", 2, "overall ratios 19.5 / 10.6 / 7.1 / 5.4"),
    P("electrical.generator", "Puch or Noris 45/60 W, 6 V; battery 6 V 7 Ah", None, "LF-SG250-EN", 2, "Puch or Noris 45/60 W"),
    P("ignition.plug", "2 x Bosch W 235 T1", None, "LF-SG250-EN", 2, "2 plugs Bosch W 235 T1"),
    P("ignition.timing_btdc", "6.5-7", "mm", "LF-SG250-EN", 2, "6.5-7 mm before TDC"),
    P("wheel.tyre", "3.50-16 front and rear", None, "LF-SG250-EN", 2, "tyres 3.50\"-16"),
    P("wheel.tyre_pressure", "solo F 1.0 / R 1.4 atm; two-up F 1.0 / R 2.0", None, "LF-SG250-EN", 2, "solo 1.0/1.4, with pillion 1.0/2.0 atm"),
    P("chassis", "welded shell (pressed-steel) frame, telescopic fork, swinging rear fork, hydraulic dampers, friction steering damper, knock-out axles, sidecar-capable", None, "LF-SG250-EN", 2, "shell frame welded ... knock-out axles", conf="medium"),
    P("suspension.travel", "front 120 / rear 90", "mm", "PUCH-PROG-1956", 6, "Telegabel mit 120 mm Federweg ... Hinterrad 90 mm"),
    P("mass.ready", 155, "kg", "LF-SG250-EN", 2, "weight ready for road 155 kg"),
    P("mass.dry", 139, "kg", "LF-SG-YU", 6, "težina bez goriva 139 kg"),
    P("mass.gross_permissible", 330, "kg", "LF-SG250-EN", 2, "gross 330 kg", note="YU leaflet 325 kg"),
    P("fuel.tank", "13 l (3 l reserve)", None, "LF-SG250-EN", 2, "13 l incl. 3 l reserve", note="YU leaflet: 2.8 l reserve"),
    P("oil.tank", 1.5, "l", "LF-SG250-EN", 2, "oil tank 1.5 l"),
    P("oil.gearbox", 0.75, "l", "LF-SG250-EN", 2, "gearbox 0.75 l"),
    P("oil.fork_per_leg", 70, "cm3", "LF-SG250-EN", 2, "70 cc per leg", note="YU leaflet 80 cc"),
    P("oil.shock_per_leg", 75, "cm3", "LF-SG250-EN", 2, "75 cc"),
    P("perf.consumption", "3.1 l/100 km at 70 km/h; oil 0.2 l/100 km", None, "LF-SG250-EN", 2, "3.1 l/100 km at 70 km/h"),
    P("perf.vmax", 105, "km/h", "LF-SG250-EN", 2, "approx. 105 km/h"),
    P("variant.sgs", "SGS: 16.5 KS at 5800, CR 6.5, 2.3 mkg at 3200, no intake silencer, 3.3 l/100 at 73 km/h, 110 km/h seated / ~122 km/h prone", None, "LF-SG-YU", 6, "SGS 16,5 KS pri 5800 o/min"),
    P("variant.sga", "SGA: Bosch 12 V starter (Pendelanlasser), 151 kg", None, "LF-SG-YU", 6, "SGA ... elektropokretač 12 V ... 151 kg", conf="medium"),
    P("variant.puch1956", "250 SG 14 PS, 103 km/h; SGS 17 PS, 110/122 km/h, no pillion; SGA / SGSA 12 V Bosch Pendelanlasser", None, "PUCH-PROG-1956", "6-7", "250 SG 14 PS ... 103 km/h"),
]
S["puch_sv_175"] = [
    P("engine.type", "2T twin-piston single (split-single)", None, "LF-SV175-EN", 2, "twin piston 2 x 42 x 62"),
    P("engine.bore", 42, "mm", "LF-SV175-EN", 2, "2 x 42 x 62"),
    P("engine.stroke", 62, "mm", "LF-SV175-EN", 2, "2 x 42 x 62"),
    P("engine.displacement", 172, "cm3", "LF-SV175-EN", 2, "172 ccm"),
    P("engine.compression_ratio", 6.5, ":1", "LF-SV175-EN", 2, "1:6.5"),
    P("perf.power", "10 HP at 5800 rpm", None, "LF-SV175-EN", 2, "10 HP at 5800"),
    P("fuel.mix", "1:25", None, "LF-SV175-EN", 2, "1:25"),
    P("carb.model", "Fischer-Amal 24 I 1 A", None, "LF-SV175-EN", 2, "Fischer-Amal 24 I 1 A", conf="medium"),
    P("drive.primary", "single chain A 9.5 x 9.5, i = 2.1", None, "LF-SV175-EN", 2, "primary chain 9.5 x 9.5, i = 2.1"),
    P("drive.final.ratio", 2.93, None, "LF-SV175-EN", 2, "gearbox to wheel i = 2.93"),
    P("drive.overall", [21.53, 11.87, 8.45, 6.46], None, "LF-SV175-EN", 2, "21.53 / 11.87 / 8.45 / 6.46"),
    P("drive.chain", "12.7 x 7.8", "mm", "LF-SV175-EN", 2, "chain 12.7 x 7.8"),
    P("electrical.generator", "Puch or Noris 6 V 40/50 W; battery 6 V 7 Ah", None, "LF-SV175-EN", 2, "6 V 40/50 W"),
    P("ignition.plug", "14 mm Bosch W 225 T1", None, "LF-SV175-EN", 2, "Bosch W 225 T1"),
    P("ignition.timing_btdc", 5.5, "mm", "LF-SV175-EN", 2, "5.5 mm before TDC"),
    P("wheel.tyre", "3.25-16", None, "LF-SV175-EN", 2, "3.25\"-16"),
    P("wheel.tyre_pressure", "solo 1.0 / 1.4; two-up 1.0 / 2.1 atm", None, "LF-SV175-EN", 2, "1.0/1.4; 1.0/2.1"),
    P("mass", 119, "kg", "LF-SV175-EN", 2, "119 kg", note="TMS 111 kg dry"),
    P("mass.gross_permissible", 289, "kg", "LF-SV175-EN", 2, "289 kg"),
    P("fuel.tank", "11.5 l (1.5 l reserve)", None, "LF-SV175-EN", 2, "11.5 l", note="Puch 1956 programme: 11.7 l"),
    P("oil.gearbox", 0.8, "l", "LF-SV175-EN", 2, "0.8 l"),
    P("oil.fork_per_leg", 80, "cm3", "LF-SV175-EN", 2, "80 cc"),
    P("oil.shock_per_leg", 75, "cm3", "LF-SV175-EN", 2, "75 cc"),
    P("perf.consumption", "2.7 l/100 km at 60 km/h", None, "LF-SV175-EN", 2, "2.7 l/100 km at 60 km/h"),
    P("perf.vmax", "93-95", "km/h", "LF-SV175-EN", 2, "93-95 km/h"),
    P("perf.climb", "33 % two-up", None, "LF-SV175-EN", 2, "33 %"),
    P("variant.svs", "SVS: 2 carburettors, 11.9 PS, 100 / 110 km/h (Puch); TMS 12.3 KM at 6200", None, "PUCH-PROG-1956", 5, "175 SVS ... 2 Vergaser, 11,9 PS"),
]
S["puch_rl_125_galeb"] = [
    P("engine.bore", 52, "mm", "LF-RL125", 8, "52 x 57"),
    P("engine.stroke", 57, "mm", "LF-RL125", 8, "52 x 57"),
    P("engine.displacement", 120, "cm3", "LF-RL125", 8, "120 ccm", note="TMS 121 ccm; Puch roller manual 121 ccm"),
    P("engine.compression_ratio", 6.5, ":1", "LF-RL125", 8, "1:6,5"),
    P("perf.power", "5.1 PS at 5000-5300 rpm", None, "LF-RL125", 8, "5,1 PS bei 5000-5300 U/min"),
    P("fuel.mix", "1:25", None, "LF-RL125", 8, "1:25"),
    P("carb.model", "Fischer-Amal 19 E 1 N 2", None, "LF-RL125", 8, "Fischer-Amal 19 E 1 N 2", conf="medium"),
    P("gearbox", "3-speed twist-grip", None, "LF-RL125", 8, "Dreiganggetriebe, Drehgriffschaltung"),
    P("drive.overall", [20.4, 11.6, 6.6], None, "LF-RL125", 8, "20,4 / 11,6 / 6,6"),
    P("perf.speed_in_gear", "25 / 43 / 75", "km/h", "LF-RL125", 8, "25 / 43 / 75 km/h"),
    P("electrical.generator", "flywheel magneto 6 V 30 W; headlamp 105 mm; Bilux 25 W", None, "LF-RL125", 8, "Schwunglichtmagnetzünder 6 V 30 W"),
    P("chassis", "single-tube frame with legshield", None, "LF-RL125", 8, "Einrohrrahmen mit Beinschild"),
    P("suspension.travel", "front 70 / rear 80", "mm", "LF-RL125", 8, "Federweg vorne 70 mm, hinten 80 mm"),
    P("fuel.tank", "6.75 l (1.5 l reserve)", None, "LF-RL125", 8, "6,75 l"),
    P("wheel.tyre", "3.25-12", None, "LF-RL125", 8, "3,25-12"),
    P("brake.drum_dia", 125, "mm", "LF-RL125", 8, "125 mm"),
    P("brake.lining_width", 25, "mm", "LF-RL125", 8, "25 mm"),
    P("mass", "100 kg with pillion seat, tools and spare wheel, without fuel", None, "LF-RL125", 8, "100 kg"),
    P("perf.climb", "32 % (one) / 23 % (two)", None, "LF-RL125", 8, "32 % / 23 %"),
    P("perf.consumption", "2.1 l/100 km at 50 km/h", None, "LF-RL125", 8, "2,1 l / 100 km bei 50 km/h"),
    P("colour", "lindgrün, wheels and spare wheel beige", None, "PUCH-PROG-1956", 5, "Farbe lindgrün, Laufräder und Reserverad beige"),
]
S["puch_sr_150_galeb"] = [
    P("engine.bore", 57, "mm", "OM-PUCH-ROLLER", "printed 8 (viewer 9)", "150: 57 x 57"),
    P("engine.stroke", 57, "mm", "OM-PUCH-ROLLER", "printed 8 (viewer 9)", "57 x 57"),
    P("engine.displacement", 147, "cm3", "OM-PUCH-ROLLER", "printed 8 (viewer 9)", "147 ccm"),
    P("engine.compression_ratio", 6.5, ":1", "OM-PUCH-ROLLER", "printed 8 (viewer 9)", "6,5"),
    P("perf.power", "6 PS at 5500 rpm", None, "OM-PUCH-ROLLER", "printed 8 (viewer 9)", "6 PS bei 5500"),
    P("ignition.timing_btdc", 4.5, "mm", "OM-PUCH-ROLLER", "printed 8 (viewer 9)", "4,5 mm vor OT"),
    P("ignition.plug", "Bosch W 225 T1, gap 0.4-0.5 mm", None, "OM-PUCH-ROLLER", "printed 8 (viewer 9)", "W 225 T1; 0,4-0,5 mm"),
    P("carb.model", "Bing 1/22; main jet 85 (SR125: 80); needle jet 2.64; needle 4th notch from top; slide 3; idle jet 45; air screw 3/4 turn", None, "OM-PUCH-ROLLER", "printed 9 (viewer 10)", "Bing 1/22 ... Hauptdüse 80 (85)"),
    P("gearbox", "3-speed twist-grip", None, "OM-PUCH-ROLLER", "printed 9 (viewer 10)", "Drehgriffschaltung, 3 Gänge"),
    P("drive.overall", [18.6, 10.7, 6.18], None, "OM-PUCH-ROLLER", "printed 9 (viewer 10)", "SR150: 18,6 / 10,7 / 6,18 (SR125: 20,4 / 11,6 / 6,6)"),
    P("perf.speed_in_gear", "27 / 47 / 85 at 5700 rpm (SR125: 25 / 43 / 75 at 5900)", "km/h", "OM-PUCH-ROLLER", "printed 9 (viewer 10)", "27 / 47 / 85 km/h"),
    P("drive.primary", "sleeve chain 17:32, i = 1.88", None, "OM-PUCH-ROLLER", "printed 9 (viewer 10)", "17:32 i = 1,88"),
    P("drive.final", "14:46 (SR125 13:46), i = 3.28 (3.54)", None, "OM-PUCH-ROLLER", "printed 9 (viewer 10)", "14:46 (13:46)"),
    P("electrical", "kick models Bosch 6 V 30 W, headlamp 130 mm, Bilux 25/25 W; starter (SRA) Bosch dynastarter 12 V, 35/35 W, 2 x 6 V 12 Ah", None, "OM-PUCH-ROLLER", "printed 10 (viewer 11)", "6 V 30 W; 12 V Dynastarter", conf="medium"),
    P("suspension.travel", "front 120 / rear 90", "mm", "OM-PUCH-ROLLER", "printed 10 (viewer 11)", "Federweg vorne 120 mm, hinten 90 mm"),
    P("fuel.tank", "7 l (1.5 l reserve)", None, "OM-PUCH-ROLLER", "printed 10 (viewer 11)", "7 l"),
    P("wheel.tyre", "3.25-12 on split drop-centre rims", None, "OM-PUCH-ROLLER", "printed 11 (viewer 12)", "geteilte Tiefbettfelgen 3,25-12"),
    P("wheel.tyre_pressure", "F 1.25 atü; R 1.6 solo / 2.0 two-up", None, "OM-PUCH-ROLLER", "printed 11 (viewer 12)", "vorne 1,25; hinten 1,6 / 2,0 atü"),
    P("brake.drum_dia", 160, "mm", "OM-PUCH-ROLLER", "printed 11 (viewer 12)", "160 mm", conf="medium"),
    P("brake.lining_width", 20, "mm", "OM-PUCH-ROLLER", "printed 11 (viewer 12)", "20 mm", conf="medium"),
    P("perf.vmax", 85, "km/h", "OM-PUCH-ROLLER", "printed 9 (viewer 10)", "85 km/h", note="TMS Table 1 prints 80 km/h; TMS body text says 85"),
    P("mass", 102, "kg", "TMS", "Table 1 SR/SRA 150", "102 kg z gorivom"),
]
S["norton_tn750_fastback"] = [
    P("engine.type", "4T parallel twin, OHV", None, "TMS", "Table 1 Norton TN 750", "745 ccm, 4T"),
    P("engine.bore", 73, "mm", "TMS", "Table 1", "73 x 89"),
    P("engine.stroke", 89, "mm", "TMS", "Table 1", "73 x 89"),
    P("engine.displacement", 745, "cm3", "TMS", "Table 1", "745 ccm"),
    P("perf.power", "43 kW (58.5 KM) at 6800 rpm", None, "TMS", "Table 1", "43 kW (58,5 KM) / 6800"),
    P("ignition", "Lucas 6CA condenser (points) ignition, 12 V", None, "TMS", "Table 1", "Lucas 6CA, 12 V", conf="medium"),
    P("engine.compression_ratio", 8.9, ":1", "WIKI-COMMANDO", "infobox / specs", "8.9:1", conf="medium"),
    P("carb.model", "2 x Amal Concentric 30 mm", None, "WIKI-COMMANDO", "specs", "two 30 mm Amal Concentric", conf="medium"),
    P("gearbox", "4-speed separate (pre-unit) gearbox; triplex primary chain", None, "WIKI-COMMANDO", "specs", "4-speed", conf="medium"),
    P("wheel.tyre", "front 3.00-19, rear 3.50-19", None, "WIKI-COMMANDO", "specs", "3.00 x 19 / 3.50 x 19", note="TMS prints 19 x 3 / 19 x 3.5"),
    P("mass.dry", 185, "kg", "TMS", "Table 1", "185 kg suha", note="Wikipedia 420 lb (190 kg)"),
    P("fuel.tank", 14.7, "l", "TMS", "Table 1", "14,7 l", note="Wikipedia: Fastback tank 10 L (2.2 imp gal); not reconciled"),
    P("perf.consumption", "5.7 l/100 km", None, "TMS", "Table 1", "5,7 l/100 km"),
    P("perf.vmax", 200, "km/h", "TMS", "Table 1", "200 km/h", note="Wikipedia 115 mph (185 km/h)"),
    P("chassis", "tubular 'Isolastic' frame (rubber-mounted engine/gearbox/swingarm)", None, "WIKI-COMMANDO", "history", "Isolastic", conf="medium"),
]

for _m in ("colibri_01_04", "colibri_11_12", "colibri_t03", "colibri_t12"):
    S[_m] = S[_m] + [dict(r) for r in OM_COMMON]

# --------------------------------------------------------------------------- TUNING
TUNING = [
    {"item": "Cylinder kit 60 cc, 40 mm cast iron, 12 mm pin, Puch MS 50 / MV 50", "fits": ["colibri_vs50", "colibri_01_04", "colibri_11_12", "colibri_t-series (Puch MS-type engine)"], "url": "https://www.maxiscoot.com/en/product/cylinder-60cc-40mm-puch-mv-50-ms-50-121038", "ref": "maxiscoot IP39701", "tag": "aftermarket-spec", "verified": False, "note": "from search result listing; fitment to Tomos-built engines assumed by sharing the Puch MS 50 design - not checked"},
    {"item": "Schmitt 'Sportfreund' 60 cc cylinder kit for Puch VS 50", "url": "https://www.maxiscoot.com/", "ref": "maxiscoot 297009", "tag": "aftermarket-spec", "verified": False},
    {"item": "GPO 41 mm 'Sombrero' 57 cc kit for Puch M50 / MS50 / VS50 / DS50 / VZ50", "url": "https://www.mofakult.de/", "ref": "mofakult 37468", "tag": "aftermarket-spec", "verified": False},
    {"item": "PSR 6-port 50 cc cylinder set with Bing 15 mm replica carburettor", "url": "https://www.puchshop.de/", "tag": "aftermarket-spec", "verified": False},
    {"item": "Bing 1/15 carburettor (tuning swap for the 12 mm Bing/SRB)", "url": "https://www.ebay.de/ (listing, no stable URL)", "tag": "aftermarket-spec", "verified": False},
    {"item": "Club build 'Colibri 3 prestave': 40 mm piston, ALU cylinder, 6 V 'beli magnet', main jet 60, Bing carb, CKR con-rod with 12 mm pin, Champion L82C plug, NSK L17 bearings, SKF seals, reinforced clutch pull rod", "url": "https://www.dvotaktol.com/sestava-agregata-za-tomos-colibri-3-prestave", "date": "2023-03-29", "tag": "owner-measured", "verified": True, "note": "Oldtimer klub Dvotaktol article; describes one build, not factory data"},
    {"item": "Factory gearing options: rear sprocket z=34 (03/T03/T12), z=31 (12), z=35 (T12 1972); chain 94 or 92 rollers", "src": {"doc": "CAT61-EN / CAT72-T12", "page": "1 MP-92 / pdf 83, 87"}, "tag": "oem-manual", "verified": True},
    {"item": "Factory main jets: Bing/SRB 12 mm main jet 50 (spare 48); Dell'Orto T 7 12D main jet 48 (spares 46 and 50)", "src": {"doc": "CAT61-EN", "page": "1 MP-44, 1 MP-46"}, "tag": "oem-manual", "verified": True},
    {"item": "Puch RL 125 tuned to 8.5 hp (video, links only)", "url": "https://www.youtube.com/watch?v=K8Ym9VNElWw", "tag": "owner-measured", "verified": False},
    {"item": "SGS = factory sport version of SG (16.5 KS, no intake silencer, CR 6.5)", "src": {"doc": "LF-SG-YU", "page": 6}, "tag": "oem-brochure", "verified": True},
]

service = {
    "family": "colibri_puch", "date": DATE, "generated_by": "_scripts/build_specs.py",
    "docs": DOCS,
    "conventions": "Each row: {key, v, unit, src{doc,page,quote}, tag, verified, confidence}. 'verified' = value read by eye from the cited page image (or web page) during this pass; quotes are transcriptions or close abridgements of the printed line (diacritics normalised, ellipses for omitted words) - check against the cited page image (most are committed under pages/) before quoting verbatim (SR/SL/DE/EN as printed). Multiple rows with the same key from different documents are kept on purpose - see 'conflicts'.",
    "members": S,
    "conflicts": [
        "Colibri ignition timing: VS 50 leaflet 3.5 mm BTDC vs OM1965 2.5 mm BTDC (different model years).",
        "Colibri T12 compression: OM1965 8.5:1 vs CAT61 cylinder head 203.015 'ε 1:8'.",
        "Colibri 03 mass: EN leaflet dry 40 kg / operating 44 kg vs OM1965 'Težina vozila (suhog)' 55 kg; TMS T03/T13 43 kg.",
        "Colibri spokes: CAT61 part 201.047 printed '2,5x198' (front list) and '2,5x189' (rear list); OM1965 2.5 x 190 mm; CAT72 uses one spoke 206.716 front and rear.",
        "SG 250 power rpm: EN leaflet 13.8 HP @ 5800; YU leaflet and TMS 13.8 KS @ 5400; Puch 1956: 14 PS.",
        "SG 250 fork oil: EN 70 cc/leg vs YU 80 cc/leg; tank reserve 3 l vs 2.8 l; gross 330 vs 325 kg; seat 735 vs 710 mm.",
        "SV 175 mass 119 kg (EN leaflet) vs 111 kg dry (TMS); tank 11.5 l vs 11.7 l (Puch 1956).",
        "SR 150 vmax: Puch manual 85 km/h vs TMS table 80 km/h.",
        "Norton: tank 14.7 l (TMS) vs 10 l Fastback (Wikipedia); dry 185 kg vs 190 kg; 200 km/h vs 115 mph.",
        "A-OS power: 1.8 KM (SL) vs 1.6 KS (SR) on the same leaflet.",
    ],
    "tuning": TUNING,
}
n_service = sum(len(v) for v in S.values())
service["counts"] = {"rows": n_service, "members": len(S)}

# --------------------------------------------------------------------------- DIMENSIONS
def D(v, unit, doc, page, quote, tag=None, verified=True, conf="high", tol=None, note=None):
    r = {"v": v, "unit": unit, "src": {"doc": doc, "page": page, "quote": quote},
         "tag": tag or TAGMAP.get(DOCS.get(doc, {}).get("type"), "derived"), "verified": verified, "confidence": conf}
    if tol is not None:
        r["tol"] = tol
    if note:
        r["note"] = note
    return r

# MS 50 side drawing calibration (references/colibri_vs50s_ms50_leaflet_p5.jpg, true side view)
CAL_MS = {"image": "references/colibri_vs50s_ms50_leaflet_p5.jpg", "view": "pure side drawing (Colibri MS 50, top half of page)",
          "front_axle_px": [190, 490], "rear_axle_px": [860, 485], "ground_y_px": 662, "tyre_dia_px": 340,
          "mm_per_px": round(584 / 340, 3), "basis": "tyre dynamic OD 584 mm (OM1965 printed p.12) / 340 px",
          "check": "axle-to-axle 670 px x 1.718 = 1151 mm vs 1160 mm (OM1965 wheelbase for 03/12/T12): -0.8 %; seat top 830 mm reproduced (see rider.seat_low_point)"}
MMPX = CAL_MS["mm_per_px"]

def ms_pt(px, py):
    return [round((px - 190) * MMPX), round((662 - py) * MMPX)]

def E(vec, what, tol):
    return D(vec, "mm", "LF-VS50", 5, what, tag="estimated", verified=False, conf="medium", tol=tol,
             note="photo-scaled from %s at %.3f mm/px; frame: x = rearward from front axle centre (+ = toward rear), z = up from ground" % (CAL_MS["image"], MMPX))

dims = {"family": "colibri_puch", "date": DATE, "generated_by": "_scripts/build_specs.py",
        "conventions": "DATA-MODEL §4.6 params {v, unit, src, tag, verified, tol}. 'estimated' values carry tol (mm). Photo-scaled points use x = distance rearward from the front axle centre, z = height above ground, in mm.",
        "calibrations": [CAL_MS], "members": {}}
M = dims["members"]

M["colibri_vs50"] = {
    "vehicle.length": D(1790, "mm", "LF-VS50", 6, "Dužina 1.790 mm"),
    "vehicle.width": D(625, "mm", "LF-VS50", 6, "širina 625 mm"),
    "vehicle.height": D(990, "mm", "LF-VS50", 6, "visina 990 mm"),
    "vehicle.ground_clearance": D(140, "mm", "LF-VS50", 6, "slobodna visina 140 mm"),
    "rider.seat_low_point": D(830, "mm", "LF-VS50", 6, "najniža visina sedla 830 mm"),
    "wheel.front.tyre.size": D("23 x 2.25", None, "LF-VS50", 6, "Dimenzije guma 23\" x 2,25\""),
    "wheel.rear.tyre.size": D("23 x 2.25", None, "LF-VS50", 6, "Dimenzije guma 23\" x 2,25\""),
    "vehicle.wheelbase": D(1151, "mm", "LF-VS50", 5, "photo-scaled MS 50 side drawing", tag="estimated", verified=False, conf="medium", tol=25,
                           note="no printed VS 50 wheelbase found; later 03/12/T12 = 1160 mm (OM1965)"),
    "chassis.head_angle_deg": D(63.4, "deg", "LF-VS50", 5, "fork-leg line hub (190,490) -> crown (290,300) px", tag="estimated", verified=False, conf="medium", tol=2,
                                note="agrees with OM1965 63 deg for the later Colibri"),
    "chassis.head.bottom": E(ms_pt(290, 300), "fork crown / lower head bearing", 30),
    "chassis.head.top": E(ms_pt(318, 235), "top of steering head under handlebar clamp", 30),
    "chassis.swingarm.pivot": E(ms_pt(605, 465), "swinging-arm pivot behind the engine (chain-case front end)", 40),
    "engine.fan_cover_centre": E(ms_pt(535, 480), "centre of the round fan-cover grille", 25),
    "rider.seat_top": E(ms_pt(690, 180), "saddle top (check: 828 mm vs printed 830)", 20),
    "fuel.tank.outline": E([ms_pt(380, 215), ms_pt(545, 290)], "tank box: front-top and rear-bottom corners", 30),
    "rider.grip": E(ms_pt(430, 75), "handlebar grip top", 30),
}
OM_DIM = lambda col, v, unit, quote: D(v, unit, "OM1965", "printed 14 (viewer 15)", quote + " (" + col + " column)")
for mid, col, mass_clear in (("colibri_01_04", "03 T 03", 145), ("colibri_t03", "03 T 03", 145), ("colibri_11_12", "12", 130), ("colibri_t12", "T-12", 130)):
    M.setdefault(mid, {})
    M[mid].update({
        "vehicle.wheelbase": OM_DIM(col, 1160, "mm", "Odstojanje točkova 1160"),
        "vehicle.length": OM_DIM(col, 1810, "mm", "Ukupna dužina 1810"),
        "vehicle.width": OM_DIM(col, 725, "mm", "Ukupna širina 725"),
        "vehicle.height": OM_DIM(col, 1003, "mm", "Ukupna visina 1003"),
        "vehicle.ground_clearance": OM_DIM(col, mass_clear, "mm", "Najniža tačka iznad tla %d" % mass_clear),
        "chassis.head_angle_deg": D(63, "deg", "OM1965", "printed 11 (viewer 12)", "Vpadni kot krmila 63° / Radni ugao upravljača 63°",
                                    note="angle of the steering axis to the horizontal; caster (rake from vertical) = 27 deg (derived)"),
        "chassis.caster_deg": D(27, "deg", "OM1965", "printed 11 (viewer 12)", "derived 90 - 63", tag="derived", conf="medium"),
        "chassis.trail": D(85, "mm", "OM1965", "printed 11 (viewer 12)", "Konvergenca sprednjega kolesa 85 mm / Konvergenca (zatur) prednjeg točka 85 mm", conf="medium",
                           note="'zatur' (SR) = trail; interpretation as ground trail"),
        "suspension.front.travel": D(60, "mm", "OM1965", "printed 11 (viewer 12)", "Spredaj 60 mm"),
        "suspension.rear.travel": D(40, "mm", "OM1965", "printed 11 (viewer 12)", "Zadaj 40 mm"),
        "wheel.front.tyre.od": D(584, "mm", "OM1965", "printed 12 (viewer 13)", "Dinamični zunanji premer 584 mm"),
        "wheel.rear.tyre.od": D(584, "mm", "OM1965", "printed 12 (viewer 13)", "Dinamični zunanji premer 584 mm"),
        "wheel.front.tyre.size": D("23 x 2.25", None, "OM1965", "printed 12 (viewer 13)", "23\" x 2,25"),
        "wheel.front.spokes": D(36, "count", "CAT61-EN", "1 MP-88 (viewer 91)", "Spoke 201.047 qty 36"),
        "wheel.rear.spokes": D(36, "count", "CAT61-EN", "1 MP-92 (viewer 95)", "Spoke 201.047 qty 36"),
        "wheel.spoke.length": D(190, "mm", "OM1965", "printed 12 (viewer 13)", "Žbice 2,5 Ø x 190 mm", note="CAT61 prints 198 (front list) / 189 (rear list) for 201.047"),
        "wheel.spoke.dia": D(2.5, "mm", "OM1965", "printed 12 (viewer 13)", "2,5 Ø"),
        "wheel.rim.nominal": D("19 in", None, "CAT61-EN", "1 MP-88 (viewer 91)", "Rim ribbon 19\"", conf="medium", note="rim size inferred from the rim-ribbon size; 23 x 2.25 is the old inch designation of a 2.25-19 tyre"),
        "wheel.rim.bead_seat_dia": D(482.6, "mm", "derived", "-", "19 in x 25.4", tag="estimated", verified=False, conf="medium", tol=10,
                                     note="nominal 19 in; ISO/ETRTO BSD of moped 19 in rims not printed in any Tomos source"),
        "brake.front.drum_dia": D(105, "mm", "OM1965", "printed 11 (viewer 12)", "Premer pesta zavor 105 mm"),
        "brake.rear.drum_dia": D(105, "mm", "OM1965", "printed 11 (viewer 12)", "Premer pesta zavor 105 mm"),
        "brake.lining_width": D(25, "mm", "OM1965", "printed 11 (viewer 12)", "Širina oblog 25 mm"),
        "rider.seat_low_point": D(830, "mm", "OM1965", "printed 12 (viewer 13)", "Najnižji položaj navadnega sedeža 830 mm"),
        "drive.chain.pitch": D(12.7, "mm", "CAT61-EN", "1 MP-94 (viewer 97)", "Driving chain 1/2\" x 3/16\"", note="1/2 in = 12.7 mm"),
        "drive.chain.roller_width": D(4.76, "mm", "CAT61-EN", "1 MP-94 (viewer 97)", "3/16\"", tag="derived"),
        "chassis.swingarm.pivot_bolt_length": D("195 (silencer under-slung) / 228 (silencer aside)", "mm", "CAT61-EN", "1 MP-66 (viewer 69)", "Bearing bolt 195 long 200.520 / 228 long 203.139 (a = for mopeds with exhaust silencer aside)",
                                                note="gives the outside width of the swingarm pivot boss stack; T12 1972 uses 203.139 (CAT72 p.55)"),
        "starter.pedal_crank": D(135, "mm", "OM1965", "printed 14 (viewer 15)", "Dolžina ročice pedala 135 mm"),
        "steering.balls": D("42 x dia 5", "mm", "CAT61-EN", "1 MP-70 (viewer 73)", "044.535 Ball 5 dia DIN 5401, qty 42"),
    })
M["colibri_01_04"]["vehicle.length.leaflet"] = D(1810, "mm", "LF-COL50-EN", 2, "length 1810 mm")
M["colibri_01_04"]["vehicle.width.leaflet"] = D(625, "mm", "LF-COL50-EN", 2, "width 625 mm", note="OM1965 prints 725 (with wider handlebar / legshield?) - not reconciled")
M["colibri_01_04"]["vehicle.height.leaflet"] = D(990, "mm", "LF-COL50-EN", 2, "height 990 mm")
M["colibri_01_04"]["vehicle.ground_clearance.leaflet"] = D(140, "mm", "LF-COL50-EN", 2, "ground clearance 140 mm")
M["colibri_01_04"]["drive.sprocket.rear.teeth"] = D(34, "teeth", "CAT61-EN", "1 MP-92 (viewer 95)", "z = 34")
M["colibri_01_04"]["drive.sprocket.front.teeth"] = D(11, "teeth", "LF-VS50", 6, "34:11 (VS 50); OM1965 03 overall ratios reproduce 58/16 x (28/10, 23/16) x 34/11", tag="derived", conf="medium")
M["colibri_01_04"]["drive.chain.links"] = D(94, "rollers", "CAT61-EN", "1 MP-94 (viewer 97)", "94 rollers")
M["colibri_11_12"]["drive.sprocket.rear.teeth"] = D(31, "teeth", "CAT61-EN", "1 MP-92 (viewer 95)", "z = 31 (12)")
M["colibri_11_12"]["drive.chain.links"] = D(92, "rollers", "CAT61-EN", "1 MP-94 (viewer 97)", "92 rollers (12)")
M["colibri_t03"]["drive.sprocket.rear.teeth"] = D(34, "teeth", "CAT61-EN", "1 MP-92 (viewer 95)", "z = 34 (T03)")
M["colibri_t12"]["drive.sprocket.rear.teeth"] = D(34, "teeth", "CAT72-T12", 83, "Verižno kolo z=34 (alt. z=31, z=35)")
M["colibri_t12"]["drive.chain.links"] = D(94, "rollers", "CAT72-T12", 87, "Veriga 1/2\"x3/16\" 94 valjčkov (alt. 92)")
M["colibri_t12"]["wheel.bearing"] = D("6002 (15x32x9), 2 per wheel", None, "CAT72-T12", "77, 83", "Kroglični ležaj 6002", note="CAT61 (1 MP-88) prints 'Ball bearing 6002 15/32/9 DIN 625'")
M["colibri_t12"]["fuel.tank.capacity"] = D(8.5, "l", "TMS", "Table 2", "8,5 l (horizontal tank)")

# 12 calibration on CAT61 photo (oblique)
dims["calibrations"].append({"image": "references/colibri_03_12_T12_side_views_cat1961_p13.jpg", "view": "Colibri 12 (lower photo) - slightly oblique 3/4 view; Colibri 03/T03 (upper) strongly oblique",
                             "tyre_dia_px_vertical": 290, "mm_per_px": round(584 / 290, 2), "basis": "vertical tyre height (least foreshortened) of the front wheel",
                             "check": "axle-to-axle ~600 px x 2.01 = 1206 mm vs 1160 (+4 %): use for proportions only, tol +-5 %", "tag": "estimated"})
dims["calibrations"].append({"image": "references/colibri_vs50_photo_leaflet_p6.jpg", "view": "VS 50 photo, near side view with lens perspective (front wheel appears smaller)",
                             "rear_tyre_dia_px": 400, "front_tyre_dia_px_approx": 378, "mm_per_px": round(584 / 400, 2), "basis": "rear tyre 584 mm / 400 px",
                             "check": "axle-to-axle 804 px x 1.46 = 1174 mm (+1 % vs 1160)", "tag": "estimated"})
dims["calibrations"].append({"image": "references/puch_graz_1956_programme_p5.jpg (rotate 90 deg clockwise; upper bike = 175 SV)", "view": "near side photo, rear of bike cut by page edge",
                             "axle_to_axle_px": 705, "front_tyre_dia_px": 330, "mm_per_px": round(1265 / 705, 2), "basis": "SV-175 wheelbase 1265 mm (LF-SV175-EN p.2) / 705 px (rotated crop of y 520-1600)",
                             "check": "implied 3.25-16 tyre OD 592 mm (plausible)", "tag": "estimated"})
dims["calibrations"].append({"image": "references/colibri_T03/T11/T12/T13_silhouette_om1965_p5..p8.jpg", "view": "stylised silhouettes", "mm_per_px": None,
                             "check": "wheelbase/tyre-OD ratio ~2.2 vs real 1.99 - NOT to scale, do not use for calibration", "tag": "estimated"})
dims["calibrations"].append({"image": "references/tomos_sv175_en_leaflet_colour_p1.jpg, tomos_sg250_en_leaflet_colour_p1.jpg, colibri_50ccm_en_leaflet_colour_photo_p1.jpg, colibri_a_os_leaflet_colour_p1.jpg", "view": "front 3/4 perspective photos / collage", "mm_per_px": None, "check": "colour references only", "tag": "estimated"})

M["colibri_t11"] = {"vehicle.length": D(1810, "mm", "TMS", "Table 2 Colibri T 11", "1810 x 725 x 1003"), "vehicle.width": D(725, "mm", "TMS", "Table 2", "1810 x 725 x 1003"), "vehicle.height": D(1003, "mm", "TMS", "Table 2", "1810 x 725 x 1003")}
M["colibri_t13"] = {"vehicle.length": D(1810, "mm", "TMS", "Table 2 Colibri T 13 / T 03", "1810 x 625 x 990"), "vehicle.width": D(625, "mm", "TMS", "Table 2", "1810 x 625 x 990"), "vehicle.height": D(990, "mm", "TMS", "Table 2", "1810 x 625 x 990"),
                    "vehicle.wheelbase": D(1160, "mm", "OM1965", "printed 14 (viewer 15)", "1160 (all columns 03/T03/12/T-12)", tag="derived", conf="medium", note="T13 is not a column in OM1965; assumed same frame as T03/T12")}
M["colibri_scooter"] = {"vehicle.length": D(1680, "mm", "TMS", "Table 2 Colibri Scooter", "1680 x 580"), "vehicle.width": D(580, "mm", "TMS", "Table 2", "1680 x 580"), "wheel.tyre.size": D("12 x 3", None, "TMS", "Table 2", "12 x 3")}
M["colibri_a_os"] = {"note": "no dimensions printed in LF-AOS; TMS Table 2 gives mass only"}
M["colibri_t12"]["vehicle.length.tms"] = D(1810, "mm", "TMS", "Table 2 Colibri T 12", "1810 x 725 x 1003")

M["puch_sg_250"] = {
    "vehicle.length": D(1985, "mm", "LF-SG250-EN", 2, "length 1985 mm"), "vehicle.width": D(645, "mm", "LF-SG250-EN", 2, "width 645 mm"),
    "vehicle.height": D(920, "mm", "LF-SG250-EN", 2, "height 920 mm"), "rider.seat_low_point": D(735, "mm", "LF-SG250-EN", 2, "seat height 735 mm", note="YU leaflet 710 mm"),
    "wheel.front.tyre.size": D("3.50-16", None, "LF-SG250-EN", 2, "3.50\"-16"), "wheel.rear.tyre.size": D("3.50-16", None, "LF-SG250-EN", 2, "3.50\"-16"),
    "suspension.front.travel": D(120, "mm", "PUCH-PROG-1956", 6, "120 mm Federweg"), "suspension.rear.travel": D(90, "mm", "PUCH-PROG-1956", 6, "90 mm"),
    "vehicle.wheelbase": {"v": None, "note": "not printed in any document read; calibrate from references/puch_graz_1956_programme_p6.jpg (rotated side photo) once a scale is known, or from the 1956/1959 parts catalogues (frame drawings)"},
}
M["puch_sv_175"] = {
    "vehicle.length": D(1925, "mm", "LF-SV175-EN", 2, "length 1925"), "vehicle.height": D(925, "mm", "LF-SV175-EN", 2, "height 925"),
    "vehicle.width": D(685, "mm", "LF-SV175-EN", 2, "width 685"), "vehicle.wheelbase": D(1265, "mm", "LF-SV175-EN", 2, "wheelbase 1265 mm"),
    "vehicle.ground_clearance": D(120, "mm", "LF-SV175-EN", 2, "ground clearance 120"), "rider.seat_low_point": D(705, "mm", "LF-SV175-EN", 2, "seat height 705"),
    "wheel.front.tyre.size": D("3.25-16", None, "LF-SV175-EN", 2, "3.25\"-16"),
    "wheel.front.tyre.od": D(592, "mm", "PUCH-PROG-1956", 5, "photo-scaled 330 px x 1.794 mm/px", tag="estimated", verified=False, conf="low", tol=20),
}
M["puch_rl_125_galeb"] = {
    "vehicle.length": D(1970, "mm", "TMS", "Table 1 RL 125", "1970 x 700 x 905"), "vehicle.width": D(700, "mm", "TMS", "Table 1", "1970 x 700 x 905"),
    "vehicle.height": D(905, "mm", "TMS", "Table 1", "1970 x 700 x 905"), "wheel.tyre.size": D("3.25-12", None, "LF-RL125", 8, "3,25-12"),
    "suspension.front.travel": D(70, "mm", "LF-RL125", 8, "vorne 70 mm"), "suspension.rear.travel": D(80, "mm", "LF-RL125", 8, "hinten 80 mm"),
    "brake.drum_dia": D(125, "mm", "LF-RL125", 8, "125 mm"),
}
M["puch_sr_150_galeb"] = {
    "vehicle.length": D(1900, "mm", "TMS", "Table 1 SR/SRA 150", "1900 x 650 x 940"), "vehicle.width": D(650, "mm", "TMS", "Table 1", "1900 x 650 x 940"),
    "vehicle.height": D(940, "mm", "TMS", "Table 1", "1900 x 650 x 940"), "wheel.tyre.size": D("3.25-12", None, "OM-PUCH-ROLLER", "printed 11 (viewer 12)", "3,25-12"),
    "suspension.front.travel": D(120, "mm", "OM-PUCH-ROLLER", "printed 10 (viewer 11)", "vorne 120 mm"), "suspension.rear.travel": D(90, "mm", "OM-PUCH-ROLLER", "printed 10 (viewer 11)", "hinten 90 mm"),
    "brake.drum_dia": D(160, "mm", "OM-PUCH-ROLLER", "printed 11 (viewer 12)", "160 mm", conf="medium"),
}
M["norton_tn750_fastback"] = {
    "vehicle.length": D(2210, "mm", "TMS", "Table 1 Norton", "2210 x 650"), "vehicle.width": D(650, "mm", "TMS", "Table 1", "2210 x 650"),
    "vehicle.wheelbase": D(1441, "mm", "WIKI-COMMANDO", "specs", "56.75 in", conf="medium", note="56.75 in x 25.4"),
    "rider.seat_low_point": D(851, "mm", "WIKI-COMMANDO", "specs", "33.5 in (33-34 in)", conf="low", tol=15, tag="estimated", verified=False),
    "wheel.front.tyre.size": D("3.00-19", None, "WIKI-COMMANDO", "specs", "3.00 x 19"), "wheel.rear.tyre.size": D("3.50-19", None, "WIKI-COMMANDO", "specs", "3.50 x 19"),
}
M["nl_standaard_supersport"] = {"note": "no dimensions found; Standaard = Puch VS 50 L based (P66H) -> use colibri_vs50 / colibri_01_04 chassis"}
M["nl_silverstreak_2l_3l"] = {"note": "no dimensions found; Colibri 03/T03-derived (P66H) -> use colibri_01_04 / colibri_t03 chassis; differences: high handlebar, small headlamp, pressed-steel carrier, no side panels"}
M["colibri_mosco"] = {"note": "unverified model; no data"}

def count_dims(m):
    return sum(1 for mm in m.values() for k, v in mm.items() if isinstance(v, dict) and v.get("v") is not None)
dims["counts"] = {"values": count_dims(M), "members": len(M), "calibrations": len(dims["calibrations"])}

# --------------------------------------------------------------------------- COLOURS
def C(member, label, years, slots, src, quote, refs=None, conf="medium", note=None):
    return {"member": member, "label": label, "years": years, "slots": slots, "src": src, "quote": quote,
            "referenceImages": refs or [], "confidence": conf, "note": note,
            "hexSource": {"tag": "estimated", "tol_deltaE": 15, "note": "approxHex picked by eye from the scan / named colour; no OEM RGB or paint code found"}}

def col(name, hexv, finish="gloss"):
    return {"name": name, "approxHex": hexv, "finish": finish}

COL = [
    C("colibri_vs50", "Puch MS 50 L 1956: red", "1956", {"paint_body": col("rot (red)", "#B3202A"), "paint_frame": col("rot (red)", "#B3202A"), "rim": col("chrome", "#C8C8C8", "chrome"), "hub": col("chrome", "#C8C8C8", "chrome")},
      {"doc": "PUCH-PROG-1956", "page": 5}, "Lackierung rot, türkis oder lindgrün ... Felgen und Naben verchromt", ["references/puch_graz_1956_programme_p5.jpg"], note="Puch (Austrian) parent model; Tomos colours for VS 50 not printed"),
    C("colibri_vs50", "Puch MS 50 L 1956: turquoise", "1956", {"paint_body": col("türkis", "#3FA7A3")}, {"doc": "PUCH-PROG-1956", "page": 5}, "türkis"),
    C("colibri_vs50", "Puch MS 50 L 1956: lime green", "1956", {"paint_body": col("lindgrün (lime/linden green)", "#9DBB7A")}, {"doc": "PUCH-PROG-1956", "page": 5}, "lindgrün"),
    C("colibri_vs50", "Colibri 50 leaflet cover: maroon red body, cream/white trim", "c.1957-58", {"paint_body": col("maroon red", "#8E1B24"), "plastic_trim": col("cream", "#EDE6CF")},
      {"doc": "LF-VS50", "page": 1}, "(illustration, no colour name)", ["references/colibri_50_leaflet_cover_colour_p1.jpg"], conf="low", note="stylised illustration"),
    C("colibri_01_04", "Colibri 50 ccm EN leaflet photo: red-orange with cream (two-colour 02/04/12 type)", "c.1959-61", {"paint_body": col("red-orange", "#D4502E"), "paint_frame": col("cream", "#E8E0C8")},
      {"doc": "LF-COL50-EN", "page": 1}, "(photo; leaflet text: 'one colour' 01/03/11, 'two-coloured' 02/04, 'many-coloured' 12)", ["references/colibri_50ccm_en_leaflet_colour_photo_p1.jpg"], conf="low"),
    C("colibri_01_04", "Colibri 50 ccm EN leaflet photo: pale turquoise-green with cream", "c.1959-61", {"paint_body": col("pale turquoise-green", "#8FC3B0"), "paint_frame": col("cream", "#E8E0C8")},
      {"doc": "LF-COL50-EN", "page": 1}, "(photo)", ["references/colibri_50ccm_en_leaflet_colour_photo_p1.jpg"], conf="low"),
    C("colibri_a_os", "Colibri A-OS 1972: light green", "1972", {"paint_body": col("light green", "#7CC36B"), "paint_frame": col("light green", "#7CC36B")},
      {"doc": "LF-AOS", "page": 1}, "(photo, no colour name)", ["references/colibri_a_os_leaflet_colour_p1.jpg"], conf="medium"),
    C("colibri_a_os", "Colibri A-ON 1972: red", "1972", {"paint_body": col("red", "#C0282D")}, {"doc": "LF-AOS", "page": 2}, "(photo, no colour name)", ["pages/colibri_a_on_leaflet_p2.jpg"], conf="low"),
    C("colibri_t12", "Colibri T12 - no factory colour list found", "1962-71", {}, {"doc": "CAT61-EN / CAT72-T12", "page": "-"}, "parts catalogues list painted parts without colour suffixes", conf="low",
      note="decals: CAT61 044.690/044.691/044.692/044.693 (tank); CAT72 204.569 'Nalepka TOMOS - par', 202.438 'Zaščitni znak TOMOS' (headlamp shell badge)"),
    C("nl_silverstreak_2l_3l", "Silverstreak 1963: silver and black", "1963", {"paint_body": col("silver", "#B9BCBF", "metallic"), "paint_frame": col("black", "#141414")},
      {"doc": "P66H", "page": "web"}, "Silverstreak (zilver met zwart)", conf="medium"),
    C("nl_silverstreak_2l_3l", "NL Tomos 1960s-70s palette (general)", "1960s-1970s",
      {"options": [col("zwart", "#141414"), col("zilver metallic", "#B9BCBF", "metallic"), col("lichtblauw met crème", "#9EC3E0"), col("rood met crème", "#C0282D"),
                   col("blauw metallic", "#2F5D9A", "metallic"), col("baksteenrood", "#9C3B2A"), col("wit", "#F2F2EE"), col("grijs antraciet", "#3A3D40"), col("effen donkergroen", "#1F4D2E")]},
      {"doc": "P66H", "page": "web"}, "zwart, zilver metallic, lichtblauw met crème, rood met crème, blauw metallic, baksteenrood, wit, grijs antraciet, effen donkergroen", conf="medium", note="not tied to individual models/years"),
    C("puch_sg_250", "Tomos SG-250 EN leaflet: maroon red, chrome tank panels, black seat", "c.1956-59", {"paint_body": col("maroon red", "#8A1F2E"), "paint_frame": col("maroon red", "#8A1F2E"), "seat": col("black", "#141414")},
      {"doc": "LF-SG250-EN", "page": 1}, "(colour photo)", ["references/tomos_sg250_en_leaflet_colour_p1.jpg"], conf="medium"),
    C("puch_sg_250", "Puch 250 SG 1956: black or turquoise", "1956", {"options": [col("schwarz", "#141414"), col("türkis", "#3FA7A3")]}, {"doc": "PUCH-PROG-1956", "page": 6}, "Lackierung schwarz oder türkis"),
    C("puch_sg_250", "Puch 250 SGA / SGSA 1956: sepia metallic", "1956", {"paint_body": col("sepia-metalisé", "#6B4E3A", "metallic")}, {"doc": "PUCH-PROG-1956", "page": "6-7"}, "Lackierung sepia-metalise"),
    C("puch_sg_250", "Puch 250 SGS 1956: red, chromed rims", "1956", {"paint_body": col("rot", "#B3202A"), "rim": col("chrome", "#C8C8C8", "chrome")}, {"doc": "PUCH-PROG-1956", "page": 7}, "Lackierung rot, Felgen verchromt"),
    C("puch_sv_175", "Tomos SV-175 EN leaflet: light blue", "c.1956-59", {"paint_body": col("light blue", "#7FB6DC"), "paint_frame": col("light blue", "#7FB6DC")},
      {"doc": "LF-SV175-EN", "page": 1}, "(colour photo)", ["references/tomos_sv175_en_leaflet_colour_p1.jpg"], conf="medium"),
    C("puch_sv_175", "Puch 175 SV 1956: lime green; 175 SVS: red", "1956", {"options": [col("lindgrün (SV)", "#9DBB7A"), col("rot (SVS)", "#B3202A")]}, {"doc": "PUCH-PROG-1956", "page": 5}, "Lackierung lindgrün ... (SVS) Lackierung rot"),
    C("puch_rl_125_galeb", "Puch RL 125 1956: lime green body, beige wheels", "1956", {"paint_body": col("lindgrün", "#9DBB7A"), "rim": col("beige", "#D8C9A3")}, {"doc": "PUCH-PROG-1956", "page": 5}, "Farbe lindgrün, Laufräder und Reserverad beige"),
    C("norton_tn750_fastback", "Norton Commando Fastback: British racing green tank/tail, silver oil tank and side cover, black frame", "1969-70", {"paint_body": col("British racing green", "#004225"), "plastic_trim": col("silver", "#B9BCBF", "metallic"), "paint_frame": col("black", "#141414")},
      {"doc": "WIKI-COMMANDO", "page": "history"}, "British racing green ... silver oil tank and side cover", conf="low", note="Norton factory colours; the Tomos-sold units' colours not documented"),
    C("norton_tn750_fastback", "Norton Commando 1969: Fireflake Silver", "1969", {"paint_body": col("Fireflake Silver", "#A9ADB1", "metallic")}, {"doc": "WIKI-COMMANDO", "page": "history"}, "Fireflake Silver", conf="low"),
]
colours = {"family": "colibri_puch", "date": DATE, "generated_by": "_scripts/build_specs.py",
           "conventions": "DATA-MODEL §4.5/§4.9: slots = paint_body / paint_frame / rim / hub / seat / plastic_trim; every approxHex is estimated (no OEM RGB or paint codes found for any member).",
           "paintCodes": "none found: no RAL / factory codes printed in the leaflets, owner's manuals or parts catalogues read",
           "schemes": COL, "counts": {"schemes": len(COL), "namedColours": sum(len(c["slots"].get("options", [])) or len(c["slots"]) for c in COL)}}

# --------------------------------------------------------------------------- RECORDINGS
SND = "research/tomos/sounds/raw/colibri_puch/"
REC = [
    {"id": "fs_699628", "title": "Old Tomos.wav", "author": "dibko", "url": "https://freesound.org/people/dibko/sounds/699628/", "licence": "CC BY 4.0", "duration_s": 27.9, "subject": "old Tomos (model unknown), Lokanja vas, Slovenia; recorder ZOOM H5", "relevance": "Tomos 2T moped - closest match for Colibri", "local": SND + "fs_699628_preview-hq.mp3", "format": "Freesound HQ preview MP3 128 kbps"},
    {"id": "fs_415037", "title": "Motorcycle ride", "author": "roman_cgr", "url": "https://freesound.org/people/roman_cgr/sounds/415037/", "licence": "CC BY 4.0", "duration_s": 105.9, "subject": "old Norton motorcycle ride", "relevance": "norton_tn750_fastback (model unknown)", "local": SND + "fs_415037_preview-hq.mp3", "format": "HQ preview MP3"},
    {"id": "fs_415038", "title": "Motorcycle start", "author": "roman_cgr", "url": "https://freesound.org/people/roman_cgr/sounds/415038/", "licence": "CC BY 4.0", "duration_s": 38.5, "subject": "old Norton start", "relevance": "norton_tn750_fastback", "local": SND + "fs_415038_preview-hq.mp3", "format": "HQ preview MP3"},
    {"id": "fs_255128", "title": "Moottoripyörä, vanha ... Norton, a four-stroke racer", "author": "YleArkisto", "url": "https://freesound.org/people/YleArkisto/sounds/255128/", "licence": "CC BY 4.0", "duration_s": 40.4, "subject": "Norton 4-stroke racer warm-up and revving, analog tape (Nagra), 1976 archive", "relevance": "Norton twin character (racer, not Commando)", "local": SND + "fs_255128_preview-hq.mp3", "format": "HQ preview MP3"},
    {"id": "fs_488695", "title": "Mofa - Schwalbe, Motorenlaufen.wav", "author": "BockelSound", "url": "https://freesound.org/people/BockelSound/sounds/488695/", "licence": "CC BY 4.0", "duration_s": 58, "subject": "Simson Schwalbe 50 cc 2T fan-cooled engine running", "relevance": "analog: 1960s fan-cooled 50 cc 2T scooter-moped (not Tomos)", "local": SND + "fs_488695_preview-hq.mp3", "format": "HQ preview MP3"},
    {"id": "fs_488696", "title": "Mofa - Schwalbe, Motor ein- und ausschalten, aufbocken.wav", "author": "BockelSound", "url": "https://freesound.org/people/BockelSound/sounds/488696/", "licence": "CC BY 4.0", "duration_s": 25, "subject": "Schwalbe start / stop / centre stand", "relevance": "analog (start, stop, stand foley)", "local": SND + "fs_488696_preview-hq.mp3", "format": "HQ preview MP3"},
    {"id": "fs_198614", "title": "start and go moped.wav", "author": "extrafonia", "url": "https://freesound.org/people/extrafonia/sounds/198614/", "licence": "CC BY 4.0", "duration_s": 69, "subject": "vintage 50 cc Italian enduro moped start and ride-off", "relevance": "analog 50 cc 2T", "local": SND + "fs_198614_preview-hq.mp3", "format": "HQ preview MP3"},
    {"id": "fs_78651", "title": "Moped Motor.wav", "author": "JustinBW", "url": "https://freesound.org/people/JustinBW/sounds/78651/", "licence": "CC BY 4.0", "duration_s": 39.8, "subject": "Trac moped idling", "relevance": "analog 50 cc 2T idle", "local": SND + "fs_78651_preview-hq.mp3", "format": "HQ preview MP3"},
]
LINKS_ONLY = [
    {"url": "https://freesound.org/people/Charel%20Sytze/sounds/22041/", "title": "brommer.mp3", "licence": "CC BY 3.0", "note": "Dutch moped leaving (model unknown); downloadable but not fetched (weak relevance)"},
    {"url": "https://freesound.org/people/klankbeeld/sounds/787922/", "title": "moped tomos automatic passing", "licence": "CC BY 4.0", "note": "Tomos automatic - belongs to the automatic families"},
    {"url": "https://freesound.org/people/1andraco1/sounds/587858/", "title": "2stroke_kickover.wav (Komar)", "licence": "CC BY-NC 4.0"},
    {"url": "https://freesound.org/people/1andraco1/sounds/587860/", "title": "5sec_2strokekick.wav (Komar)", "licence": "CC BY-NC 4.0"},
    {"url": "https://freesound.org/people/aspergineering/sounds/39656/", "title": "Classic Bike Show - British (incl. Norton)", "licence": "CC BY-NC 4.0"},
    {"url": "https://freesound.org/people/Tuben/sounds/161399/", "title": "Old moped", "licence": "CC BY-NC 3.0"},
    {"url": "https://freesound.org/people/tim.kahn/sounds/276966/", "title": "vincent motorcycles", "licence": "CC BY-NC 4.0"},
    {"url": "https://freesound.org/people/hanstimm/sounds/270/", "title": "BROMMER.aiff", "licence": "CC BY-NC 4.0"},
]
YT = {
    "colibri_t12": ["BqROqbwtt9o", "MwFs49eIPH8", "TZ-nkVY8jMs", "Ehlvu9dlz04", "7e9nQ7yCuHs", "xXkaN1Isecc", "K0sM26LcpJ0", "zyToPcoHvLM", "C40bX2_Njxk", "zQxYmGpAHEY", "lFckp2BRmzg", "3w0fAOvXdWg", "DrNCP3ykokk"],
    "colibri_01_04": ["KJVzTkTcLww", "d_VEYgtiiCo"], "colibri_t13": ["xsiziTdVy6I"], "colibri_special_d3": ["Ij7iR69Ll9Q"], "colibri_vs50": ["1qOvkY77VUY"],
    "puch_ms50": ["jyfoQFo35Uc", "a2rfoadhzwg"], "puch_sg_250": ["GJ2bG_VePKI", "k1rKX0O9lfU", "KLh9XrlUILA", "m4DNtMcsjS4", "FmuD4JRchs4"],
    "puch_sv_175": ["Kjr_WbkRJJY", "8887e64K3ww", "9PmgfkOyw0w"], "puch_sr_150_galeb": ["irmDxXRjqP0", "wW88hOhlS78"], "puch_rl_125_galeb": ["K8Ym9VNElWw", "eaISzmiTBdQ"],
    "norton_tn750_fastback": ["jM2XkndDge4", "N7jVCX8mcEM"], "nl_silverstreak_2l_3l": ["G4B8MAWwXVI"],
}
rec = {"family": "colibri_puch", "date": DATE, "policy": "CC BY / CC0 downloaded (Freesound HQ previews, public CDN); NC licences and YouTube = links only",
       "downloaded": REC, "linksOnly": LINKS_ONLY,
       "youtube": {k: ["https://www.youtube.com/watch?v=" + v for v in vs] for k, vs in YT.items()},
       "attributionTemplate": "\"<title>\" by <author> (freesound.org), licensed CC BY 4.0",
       "counts": {"downloaded": len(REC), "linksOnly": len(LINKS_ONLY), "youtube": sum(len(v) for v in YT.values())}}

for name, obj in (("service-data.json", service), ("dimensions.json", dims), ("colours.json", colours), ("sounds/RECORDINGS.json", rec)):
    with open(os.path.join(FAM, name), "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, indent=1)
print("service rows", n_service, "| dims", dims["counts"], "| colour schemes", colours["counts"], "| recordings", rec["counts"])
