#!/usr/bin/env python3
"""Build the misc_special deliverables (service-data.json, dimensions.json,
colours.json, parts.json, sound-tuning.json) from values transcribed out of the
sources listed in SOURCES.md and from raw/parsed_catalogue_rows.json.

Run:  python3 -I _scripts/build_outputs.py   (from research/tomos/misc_special)
Only reads local files; never executes anything from raw/.
"""
import json, os, re, sys, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TODAY = "2026-12-17"
GEN = "research/tomos/misc_special/_scripts/build_outputs.py"


def W(name, obj):
    with open(os.path.join(BASE, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
        f.write("\n")


# ---------------------------------------------------------------- documents
WB = "https://web.archive.org/web/"
DOCS = {
    "TMS-2015": {"title": "Boris Brovinsky, Motorcycles from Koper (Technical Museum of Slovenia, 2015), ISBN 978-961-6464-45-1",
                 "url": "https://www.dlib.si/details/URN:NBN:SI:DOC-8N2BUC8S", "local": "../raw/dlib/brovinsky-2015-motorcycles-from-koper.pdf",
                 "nature": "museum monograph (secondary, factory-archive based)", "pages": 79,
                 "pageNote": "page refs are PDF pages (Table 1 'from cooperation' p.69, Table 6 racers pp.78-79)"},
    "OM-NITRO": {"title": "TOMOS Nitro 50 / Nitro 125 owner's manual (SI/EN/DE/IT, 116 pp, c.2010)",
                 "url": WB + "20180820134521/http://www.tomos.si/wp-content/uploads/2016/12/Tomos-NITRO-web.pdf",
                 "local": "raw/pdf/nitro_owner_manual.pdf", "nature": "oem-manual", "pageNote": "EN section pp.29-56; spec pp.54-55"},
    "OM-TWISTER": {"title": "TOMOS Twister 50 / Twister 125 owner's manual (SI/EN/DE/IT, 116 pp, c.2010)",
                   "url": WB + "20180820134537/http://www.tomos.si/wp-content/uploads/2016/12/Tomos-TWISTER-web.pdf",
                   "local": "raw/pdf/twister_owner_manual.pdf", "nature": "oem-manual", "pageNote": "EN section pp.29-56; spec pp.54-55"},
    "TOMOS-NITRO125-SPC-2010": {"title": "TOMOS Nitro 125 spare parts catalogue (type 237505), 44 pp",
                                "url": WB + "20180820134036/http://www.tomos.si/wp-content/uploads/2016/12/NITRO-125-Spare-parts-manual.pdf",
                                "local": "raw/pdf/nitro125_spare_parts.pdf", "nature": "oem parts catalogue (born-digital)"},
    "TOMOS-TWISTER50-KRD-2010": {"title": "TOMOS Twister 50 katalog rezervnih delov (type 237510), 36 pp, SI/EN",
                                 "url": WB + "20180820134059/http://www.tomos.si/wp-content/uploads/2016/12/TWISTER-50-Katalog-RD.pdf",
                                 "local": "raw/pdf/twister50_katalog_rd.pdf", "nature": "oem parts catalogue (born-digital)"},
    "TOMOS-TWISTER125-KRD-2010": {"title": "TOMOS Twister 125 katalog rezervnih delov (type 237515), 36 pp, SI/EN",
                                  "url": WB + "20180820133931/http://www.tomos.si/wp-content/uploads/2016/12/TWISTER-125-KATALOG-RD.pdf",
                                  "local": "raw/pdf/twister125_katalog_rd.pdf", "nature": "oem parts catalogue (born-digital)"},
    "SI-WEB-NITRO50-2012": {"title": "tomos.si model page NITRO 50 (TEHNIČNI PODATKI)", "url": WB + "20120408003546/http://www.tomos.si:80/modeli/scooter/nitro-50",
                            "local": "raw/wayback/nitro50_2012.txt", "nature": "oem-brochure (factory website)"},
    "SI-WEB-NITRO125-2012": {"title": "tomos.si model page NITRO 125", "url": WB + "20120408003540/http://www.tomos.si:80/modeli/scooter/nitro-125",
                             "local": "raw/wayback/nitro125_2012.txt", "nature": "oem-brochure (factory website)"},
    "SI-WEB-TWISTER50-2012": {"title": "tomos.si model page TWISTER 50", "url": WB + "20120407223732/http://www.tomos.si:80/modeli/scooter/twister-50",
                              "local": "raw/wayback/twister50_2012.txt", "nature": "oem-brochure (factory website)"},
    "SI-WEB-TWISTER125-2012": {"title": "tomos.si model page TWISTER 125", "url": WB + "20120408003616/http://www.tomos.si:80/modeli/scooter/twister-125",
                               "local": "raw/wayback/twister125_2012.txt", "nature": "oem-brochure (factory website)"},
    "SI-WEB-ELITE-2012": {"title": "tomos.si model page E-LITE", "url": WB + "20120408003510/http://www.tomos.si:80/modeli/elektricna-vozila/elite",
                          "local": "raw/wayback/elite_2012.txt", "nature": "oem-brochure (factory website)"},
    "SI-WEB-ELITE45-2014": {"title": "tomos.si model page E-LITE 45", "url": WB + "20140312064855/http://www.tomos.si:80/modeli/elektricna-vozila/e-lite-45",
                            "local": "raw/wayback/elite45_2014.txt", "nature": "oem-brochure (factory website)"},
    "SI-WEB-ELITE-EN-2017": {"title": "tomos.si/en/moped/elite (2016 site design)", "url": WB + "20170105005027/http://www.tomos.si:80/en/moped/elite/",
                             "local": "raw/wayback/www.tomos.si_80_en_moped_elite.txt", "nature": "oem-brochure (factory website); its TECHNICAL DATA block is a copy of a 49 cc moped spec - not used"},
    "ELITE-CAT-SLO": {"title": "Tomos E-lite catalogue (SLO, web), 2 pp", "url": WB + "20180820134107/http://www.tomos.si:80/wp-content/uploads/2016/12/Tomos-E-lite-Catalogue-SLO-web-.pdf",
                      "local": "raw/pdf/elite_catalogue_slo.pdf", "nature": "oem-brochure"},
    "AM-2011-12": {"title": "Avto magazin 12/2011 test 'Tomos E-lite' (Peter Kavčič), 1 p", "url": WB + "20180820134311/http://www.tomos.si:80/wp-content/uploads/2016/12/AM_2011_12-Tomos-E-lite.pdf",
                   "local": "raw/pdf/elite_avtomagazin_2011_12.pdf", "nature": "press test (secondary)"},
    "KATALOG-2016": {"title": "Tomos KATALOG 2016 (model range brochure), 11 pp, image-only", "url": WB + "20180820134026/http://www.tomos.si:80/wp-content/uploads/2016/12/KATALOG-2016.pdf",
                     "local": "raw/pdf/tomos_katalog_2016.pdf", "nature": "oem-brochure (no text layer, not OCR'd)"},
    "US-OFFROAD-2003": {"title": "Tomos USA Off-Road Line brochure (MC36, MC50 Junior/Senior/Senior Pro), Formitas BBDO, January 2003, 7 pp",
                        "url": WB + "20040611024841/http://www.tomosusa.com:80/models/offroad/offroadline_brochure.pdf",
                        "local": "raw/pdf/tomosusa_offroadline_brochure_2004.pdf", "nature": "oem-brochure (importer)", "pageNote": "TECHNICAL SPECIFICATION p.7"},
    "SI-OFFROAD-2005": {"title": "Tomos Off Road brochure (SI): MC50 Junior/Senior/Senior X/Senior PRO, MC80, SE/SM 50, SE/SM 125; 12 pp, PDF created May 2005",
                        "url": WB + "20060430144301/http://www.tomos-twowheelers.com:80/Assets/datoteke/brosure/TomosOffRoad.pdf",
                        "local": "raw/pdf/tomos_offroad_brochure_2006.pdf", "nature": "oem-brochure", "pageNote": "Tehnični podatki table p.10; SE/SM 125 text p.5"},
    "SM125F-BR": {"title": "Tomos Supermoto SM 125 F brochure (EN), 2 pp", "url": WB + "20090820233605/http://www.tomos.si:80/downloadfile.aspx?fileid=15",
                  "local": "raw/pdf/sm125f_brochure_fileid15.pdf", "nature": "oem-brochure"},
    "SM125RC-BR": {"title": "Tomos SM 125 Replica Cup brochure (EN, 'TOMOS CUP 2007'), 2 pp", "url": WB + "20090820184844/http://www.tomos.si:80/downloadfile.aspx?fileid=74",
                   "local": "raw/pdf/sm125_replica_cup_brochure_fileid74.pdf", "nature": "oem-brochure"},
    "SI-WEB-SM125F-2008": {"title": "tomos.si article SUPERMOTARD SM 125 F", "url": WB + "20080410155241/http://www.tomos.si:80/article.aspx?articleid=57140",
                           "local": "raw/wayback/aspx/article_57140.txt", "nature": "oem-brochure (factory website)"},
    "SI-WEB-SE125F-2008": {"title": "tomos.si article ENDURO SE 125 F", "url": WB + "20080410155246/http://www.tomos.si:80/article.aspx?articleid=57141",
                           "local": "raw/wayback/aspx/article_57141.txt", "nature": "oem-brochure (factory website)"},
    "SI-WEB-SM125RC-2008": {"title": "tomos.si article SM 125 REPLICA CUP", "url": WB + "20080410155251/http://www.tomos.si:80/article.aspx?articleid=66138",
                            "local": "raw/wayback/aspx/article_66138.txt", "nature": "oem-brochure (factory website)"},
    "NL-WEB-MC50J-2003": {"title": "tomos.nl MC 50 Junior page", "url": WB + "20030404001947/http://www.tomos.nl:80/home/tomos/MC50Junior/MC50Junior.htm",
                          "local": "raw/wayback/www.tomos.nl_80_home_tomos_MC50Junior_MC50Junior.htm.txt", "nature": "oem-brochure (importer website)"},
    "NL-WEB-MC50J-2005": {"title": "tomos.nl MC 50 Junior page", "url": WB + "20051013072330/http://www.tomos.nl:80/pages/model/mc50junior",
                          "local": "raw/wayback/www.tomos.nl_80_pages_model_mc50junior.txt", "nature": "oem-brochure (importer website)"},
    "NL-WEB-MC50SP-2005": {"title": "tomos.nl MC 50 Senior Pro page", "url": WB + "20051013065350/http://www.tomos.nl:80/pages/model/mc50seniorpro",
                           "local": "raw/wayback/www.tomos.nl_80_pages_model_mc50seniorpro.txt", "nature": "oem-brochure (importer website)"},
    "NL-WEB-NITRO-2010": {"title": "tomos.nl Nitro page", "url": WB + "20100511021727/http://www.tomos.nl:80/pages/model/nitro",
                          "local": "raw/wayback/www.tomos.nl_80_pages_model_nitro.txt", "nature": "oem-brochure (importer website)"},
    "NL-WEB-NITRO-NEWS-2011": {"title": "tomos.nl news 'Nieuw: de Tomos Nitro'", "url": WB + "20110714040823/http://www.tomos.nl:80/pages/nieuws/nieuwdetomosnitro",
                               "local": "raw/wayback/www.tomos.nl_80_pages_nieuws_nieuwdetomosnitro.txt", "nature": "oem-brochure (importer website)"},
    "NL-WEB-ELITE-2011": {"title": "tomos.nl Elite page", "url": WB + "20110529133402/http://www.tomos.nl:80/pages/model/elite",
                          "local": "raw/wayback/www.tomos.nl_80_pages_model_elite.txt", "nature": "oem-brochure (importer website)"},
    "SI-ARH-2004": {"title": "tomos.si 'Arhiv Tomosovih mopedov'", "url": WB + "20040625130621/http://www.tomos.si:80/arhivTomosovihMopedov.asp",
                    "local": "../raw/wayback/tomos.si_arhivTomosovihMopedov_2004.txt", "nature": "oem-brochure (factory website archive list)"},
    "SI-ARH-2017": {"title": "tomos.si 'Arhiv vozil'", "url": WB + "20170718151826/http://www.tomos.si:80/arhiv-vozil/",
                    "local": "../raw/wayback/tomos.si_arhiv-vozil_2017.txt", "nature": "oem-brochure (factory website archive list)"},
    "SLWIKI": {"title": "Slovenian Wikipedia: Tomos (model and racer lists)", "url": "https://sl.wikipedia.org/wiki/Tomos", "nature": "secondary (wiki)"},
    "BIKEZ": {"title": "bikez.com Tomos model pages", "url": "https://bikez.com/models/tomos_models.php", "nature": "secondary (aggregator; low reliability)"},
}


def src(doc, page=None):
    d = {"doc": doc}
    if page is not None:
        d["page"] = page
    return d


# ---------------------------------------------------------------- dimensions
DIM = []


def D(key, comp, value, unit, applies, doc, page, tag, quote, verified=True, tol=None, note=None, conflict=None):
    e = {"key": key, "component": comp, "value": value, "unit": unit, "applies": applies,
         "source": src(doc, page), "tag": tag, "verified": verified, "quote": quote}
    if tol is not None:
        e["tol"] = tol
    if note:
        e["note"] = note
    if conflict:
        e["conflict"] = conflict
    DIM.append(e)


def tyre_od(spec):
    """OD in mm from a tyre size string; metric W/A-R or inch-section W-R."""
    m = re.match(r"^(\d{2,3})/(\d{2,3})-(\d{2})", spec)
    if m:
        w, a, r = map(int, m.groups())
        return round(r * 25.4 + 2 * w * a / 100, 1), "metric: rim*25.4 + 2*width*aspect"
    m = re.match(r"^(\d(?:\.\d+)?)-(\d{2})", spec)
    if m:
        w, r = float(m.group(1)), int(m.group(2))
        return round(r * 25.4 + 2 * w * 25.4, 1), "inch-section: rim*25.4 + 2*section (aspect ~100 %)"
    raise ValueError(spec)


def DT(prefix, applies, spec, doc, page, quote, verified=True, note=None):
    """tyre size + derived OD"""
    D(prefix + ".tyre.size", prefix.replace(".", " ") + " tyre size", spec, None, applies, doc, page, "oem-manual" if doc.startswith("OM") else "oem-brochure", quote, verified, note=note)
    od, how = tyre_od(spec)
    inch = "/" not in spec.split("-")[0]
    D(prefix + ".tyre.od", prefix.replace(".", " ") + " tyre outside diameter (nominal)", od, "mm", applies, doc, page, "derived",
      "derived from " + spec + " (" + how + ")", False, tol=(10 if inch else 6),
      note="nominal geometric OD; real tyres differ by a few mm (inch-section racing/kids tyres more)")


OMN = "OM-NITRO"
OMT = "OM-TWISTER"
N50 = "nitro_twister:nitro_50"; N125 = "nitro_twister:nitro_125"; NB = "nitro_twister:nitro_50+nitro_125"
T50 = "nitro_twister:twister_50"; T125 = "nitro_twister:twister_125"; TB = "nitro_twister:twister_50+twister_125"

# Nitro (OM p.54/55 EN)
D("vehicle.overall_length", "overall length", 1800, "mm", NB, OMN, "54-55", "oem-manual", "Length 1800 mm")
D("vehicle.overall_width", "overall width", 700, "mm", NB, OMN, "54-55", "oem-manual", "Width 700 mm")
D("vehicle.overall_height", "overall height", 1125, "mm", NB, OMN, "54-55", "oem-manual", "Height 1125 mm")
D("vehicle.wheelbase", "wheelbase", 1300, "mm", NB, OMN, "54-55", "oem-manual", "Wheel base 1300 mm", note="same on SI-WEB-NITRO50/125-2012 'Medosna razdalja 1300 mm'")
D("rider.seat_height", "seat height", 760, "mm", NB, "SI-WEB-NITRO50-2012", None, "oem-brochure", "Višina sedeža | 760 mm", note="same on SI-WEB-NITRO125-2012")
D("mass.net", "net weight", 96, "kg", N50, OMN, 54, "oem-manual", "Net Weight 96 kg", conflict="SI-WEB-NITRO50-2012 'Teža vozila 92 kg'; NL-WEB-NITRO-2010 'Gewicht: 92 kg'")
D("mass.net", "net weight", 106, "kg", N125, OMN, 55, "oem-manual", "Net Weight 106 kg", conflict="SI-WEB-NITRO125-2012 'Teža vozila 102 kg'")
DT("wheel.front", NB, "120/70-12", OMN, "54-55", "Front tire 120/70-12 56J")
DT("wheel.rear", NB, "120/70-12", OMN, "54-55", "Rear tire 120/70-12 56J")
D("wheel.front.rim", "front rim", "2.75 x 12 aluminium", None, NB, OMN, "54-55", "oem-manual", "Aluminum rim front 2,75X12˝, rear 3,00 x 12˝")
D("wheel.rear.rim", "rear rim", "3.00 x 12 aluminium", None, NB, OMN, "54-55", "oem-manual", "Aluminum rim front 2,75X12˝, rear 3,00 x 12˝")
D("brake.front.disc_d", "front brake disc diameter", 180, "mm", NB, OMN, "54-55", "oem-manual", "Front brake Disk type (Ø180 mm)")
D("brake.rear.drum_d", "rear brake drum diameter", 110, "mm", N50, OMN, 54, "oem-manual", "Rear brake Drum type (Ø110 mm)")
D("brake.rear.drum_d", "rear brake drum diameter", 130, "mm", N125, OMN, 55, "oem-manual", "Rear brake Drum type (Ø130 mm)")
D("fuel.tank_capacity", "fuel tank", 5.11, "l", NB, OMN, "54-55", "oem-manual", "Fuel tank capacity 1.35 gallon", note="1.35 US gal = 5.11 l; NL-WEB-NITRO-2010 'Tankinhoud: 5 liter'")
D("suspension.rear.layout", "rear suspension layout", "single shock (Nitro 50) / twin shocks (Nitro 125)", None, NB, OMN, "54-55", "oem-manual",
  "Rear shock absorber Single swing arm (50) / Swing arm,with two obsorber (125)", note="SI web 2012 says 'nihajna vilica z enojnim blažilcem' for both - trust the manual")
# Twister (OM p.54/55)
D("vehicle.overall_length", "overall length", 1986, "mm", TB, OMT, "54-55", "oem-manual", "Length 1986mm", conflict="SI-WEB-TWISTER50/125-2012 'Skupna dolžina 2000 mm'")
D("vehicle.overall_width", "overall width", 690, "mm", TB, OMT, "54-55", "oem-manual", "Width 690mm")
D("vehicle.overall_height", "overall height", 1137, "mm", TB, OMT, "54-55", "oem-manual", "Height 1137mm (1340mm, if with a replacement of handle visor)")
D("vehicle.overall_height_with_visor", "overall height with optional visor", 1340, "mm", TB, OMT, "54-55", "oem-manual", "Height 1137mm (1340mm, if with a replacement of handle visor)")
D("vehicle.wheelbase", "wheelbase", 1355, "mm", TB, OMT, "54-55", "oem-manual", "Wheel base 1355mm",
  conflict="SI-WEB-TWISTER50/125-2012 'Medosna razdalja 1300 mm' (likely copied from the Nitro page; 16-inch wheels and 1986 mm length favour 1355)")
D("rider.seat_height", "seat height", 780, "mm", TB, "SI-WEB-TWISTER50-2012", None, "oem-brochure", "Višina sedeža | 780 mm")
D("mass.net", "net weight", 100, "kg", T50, OMT, 54, "oem-manual", "Net Weight 100 kg (Front: 40 kg Rear: 60 kg)", conflict="SI-WEB-TWISTER50-2012 'Teža vozila 97 kg'")
D("mass.net", "net weight", 109, "kg", T125, OMT, 55, "oem-manual", "Net Weight 109kg (Front: 43kg Rear: 66kg)", conflict="SI-WEB-TWISTER125-2012 'Teža vozila 106 kg'")
D("mass.axle_load.front", "front axle load (net)", 40, "kg", T50, OMT, 54, "oem-manual", "(Front: 40 kg Rear: 60 kg)")
D("mass.axle_load.rear", "rear axle load (net)", 60, "kg", T50, OMT, 54, "oem-manual", "(Front: 40 kg Rear: 60 kg)")
D("mass.axle_load.front", "front axle load (net)", 43, "kg", T125, OMT, 55, "oem-manual", "(Front: 43kg Rear: 66kg)")
D("mass.axle_load.rear", "rear axle load (net)", 66, "kg", T125, OMT, 55, "oem-manual", "(Front: 43kg Rear: 66kg)")
D("mass.cg_x_from_rear_axle", "centre of mass, horizontal distance ahead of rear axle (unladen)", round(1355 * 40 / 100, 0), "mm", T50, OMT, 54, "derived",
  "x = wheelbase * Ffront / Ftotal = 1355 * 40/100", False, tol=15)
D("mass.cg_x_from_rear_axle", "centre of mass, horizontal distance ahead of rear axle (unladen)", round(1355 * 43 / 109, 0), "mm", T125, OMT, 55, "derived",
  "x = 1355 * 43/109", False, tol=15)
DT("wheel.front", TB, "90/80-16", OMT, "54-55", "Front tire 90/80-16 51J")
DT("wheel.rear", TB, "90/80-16", OMT, "54-55", "Rear tire 90/80-16 51J")
D("wheel.rim", "rims front/rear", "1.85 x 16 aluminium", None, TB, OMT, "54-55", "oem-manual", "Rim type Aluminum rim, 1,85X16˝")
D("brake.front.disc_d", "front disc", 226, "mm", TB, OMT, "54-55", "oem-manual", "Front brake Disk type (Ø 226 mm)")
D("brake.rear.drum_d", "rear drum", 130, "mm", TB, OMT, "54-55", "oem-manual", "Rear brake Drum type (Ø 130 mm)")
D("fuel.tank_capacity", "fuel tank", 4.80, "l", TB, OMT, "54-55", "oem-manual", "Fuel tank capacity 4.80L")
D("engine.displacement", "displacement", 49.5, "cm3", N50, OMN, 54, "oem-manual", "Displacement 49.5 c.c.")
D("engine.displacement", "displacement", 125, "cm3", N125, OMN, 55, "oem-manual", "Displacement 125 c.c")
D("engine.displacement", "displacement", 49.9, "cm3", T50, OMT, 54, "oem-manual", "Displacement 49,9 c.c.")
D("engine.displacement", "displacement", 125, "cm3", T125, OMT, 55, "oem-manual", "Displacement 125 c.c.", conflict="SI-WEB-TWISTER125-2012 '124,6cc'")

# E-lite
EL = "e_lite"
D("vehicle.wheelbase", "wheelbase", 1170, "mm", EL, "SI-WEB-ELITE-2012", None, "oem-brochure", "Medosna razdalja | 1170 mm", note="identical on SI-WEB-ELITE45-2014")
D("vehicle.overall_length", "overall length", 1665, "mm", EL, "SI-WEB-ELITE-2012", None, "oem-brochure", "Skupna dolžina | 1665 mm")
D("vehicle.handlebar_height", "handlebar height above ground", 1005, "mm", EL, "SI-WEB-ELITE-2012", None, "oem-brochure", "Višina (krmilo) | 1005 mm", note="AM-2011-12: 'Višina krmila od tal: 1.005 mm'")
D("vehicle.overall_width", "overall width", 630, "mm", EL, "SI-WEB-ELITE-2012", None, "oem-brochure", "Širina | 630 mm")
D("mass.net", "vehicle mass", 63, "kg", EL, "SI-WEB-ELITE-2012", None, "oem-brochure", "Teža | 63 kg", note="NL-WEB-ELITE-2011 'Gewicht: 63 Kg'")
D("mass.gross", "gross vehicle mass", 163, "kg", EL, "SI-WEB-ELITE-2012", None, "oem-brochure", "Skupna teža | 163 kg")
D("mass.battery", "battery pack mass (one)", 8.5, "kg", EL, "ELITE-CAT-SLO", 2, "oem-brochure", "Teža baterije: 8,5 kg", conflict="SI-WEB-ELITE-EN-2017 gives 10 kg (not re-read; that page has copy-paste errors)")
DT("wheel.front", EL, "80/100-10", "SI-WEB-ELITE-2012", None, "Prednja pnevmatika | 80/100-10")
DT("wheel.rear", EL, "80/100-10", "SI-WEB-ELITE-2012", None, "Zadnja pnevmatika | 80/100-10")
D("brake.front.drum_d", "front drum", 80, "mm", EL, "SI-WEB-ELITE-2012", None, "oem-brochure", "Prednja zavora | Boben (80mm)")
D("brake.rear.drum_d", "rear drum", 95, "mm", EL, "SI-WEB-ELITE-2012", None, "oem-brochure", "Zadnja zavora | Boben (95mm)")
D("chassis.frame.type", "frame", "steel tube", None, EL, "AM-2011-12", 1, "press-test", "Okvir: jeklen cevni.", tol=None)

# TSR 50
TS = "tsr_50"
D("vehicle.overall_length", "overall length", 1770, "mm", TS, "TMS-2015", 69, "oem-brochure", "Dimension length x width x height (mm) ... 1770 x 660 x 1080", note="TMS Table 1 (museum transcription of factory data)")
D("vehicle.overall_width", "overall width", 660, "mm", TS, "TMS-2015", 69, "oem-brochure", "1770 x 660 x 1080")
D("vehicle.overall_height", "overall height", 1080, "mm", TS, "TMS-2015", 69, "oem-brochure", "1770 x 660 x 1080")
D("mass.dry", "dry weight", 78, "kg", TS, "TMS-2015", 69, "oem-brochure", "78 (dry weight)", note="SI-ARH-2004/2017: 'Masa 78 kg (brez goriva)'")
D("wheel.tyre.size", "tyre size (both)", "3.50-10", None, TS, "TMS-2015", 69, "oem-brochure", "Tyre size 10” x 3.5”")
D("wheel.tyre.od", "tyre OD (both, nominal)", tyre_od("3.50-10")[0], "mm", TS, "TMS-2015", 69, "derived", "derived from 3.50-10 (inch-section, aspect ~100 %)", False, tol=12)
D("fuel.tank_capacity", "fuel tank", 4.8, "l", TS, "TMS-2015", 69, "oem-brochure", "fuel tank 4.8 l")
D("engine.bore", "bore", 41, "mm", TS, "TMS-2015", 69, "oem-brochure", "Bore and stroke (mm) 41 x 37.4")
D("engine.stroke", "stroke", 37.4, "mm", TS, "TMS-2015", 69, "oem-brochure", "41 x 37.4")
D("engine.displacement", "displacement", 49.4, "cm3", TS, "TMS-2015", 69, "oem-brochure", "Engine capacity (cm3) 49.4")

# MC series - US 2003 (inches) and SI 2005 (mm)
US = "US-OFFROAD-2003"; SI5 = "SI-OFFROAD-2005"
IN = 25.4
for sub, wb, seat, clr, lbs, ftr, rtr, ftyre, rtyre in [
        ("mc36", 37.4, 21.5, 5.8, 97, 2.0, 0.0, "3.00-10", "3.00-10"),
        ("mc50_junior", 40.5, 24.6, 8.2, 197, 4.5, 1.7, "2.50-10", "2.50-10"),
        ("mc50_senior", 43.7, 28.3, 12.0, 101, 4.9, 1.7, "2.50-14", "3.00-12"),
        ("mc50_senior_pro", 43.7, 28.3, 12.0, 103, 4.9, 1.7, "2.50-14", "3.00-12")]:
    ap = "mc_series:" + sub + " (US 2003)"
    D("vehicle.wheelbase", "wheelbase", round(wb * IN), "mm", ap, US, 7, "oem-brochure", 'Wheelbase %s"' % wb, note="converted from inches")
    D("rider.seat_height", "seat height", round(seat * IN), "mm", ap, US, 7, "oem-brochure", 'Seat Height %s"' % seat, note="converted from inches")
    D("vehicle.ground_clearance", "ground clearance", round(clr * IN), "mm", ap, US, 7, "oem-brochure", 'Ground Clearance %s"' % clr, note="converted from inches")
    if sub == "mc50_junior":
        D("mass.dry", "dry weight", None, "kg", ap, US, 7, "oem-brochure", "Dry Weight 197 Lbs.", False,
          note="197 lb (89 kg) is a misprint (Senior 101 lb, MC36 97 lb); SI-OFFROAD-2005 gives 48 kg, NL web 44 kg")
    else:
        D("mass.dry", "dry weight", round(lbs * 0.4536, 1), "kg", ap, US, 7, "oem-brochure", "Dry Weight %d Lbs." % lbs, note="converted from lb")
    D("suspension.front.travel", "fork travel", round(ftr * IN), "mm", ap, US, 7, "oem-brochure", '%s" travel' % ftr)
    D("suspension.rear.travel", "rear wheel travel", round(rtr * IN), "mm", ap, US, 7, "oem-brochure", ('Single shock; no travel' if rtr == 0 else '%s" travel' % rtr))
    DT("wheel.front", ap, ftyre, US, 7, "Front Tire " + ftyre)
    DT("wheel.rear", ap, rtyre, US, 7, "Rear Tire " + rtyre)
D("fuel.tank_capacity", "fuel tank incl. reserve", 2.5, "l", "mc_series (all, US 2003)", US, 7, "oem-brochure", "0.66 gallons, including 0.13-gallon reserve", note="0.66 US gal = 2.50 l")
D("brake.front.drum_d", "front/rear drum", 90, "mm", "mc_series:mc36 (US 2003)", US, 7, "oem-brochure", "Drum (90 mm)")
D("brake.front.drum_d", "front/rear drum", 95, "mm", "mc_series:mc50_junior+mc50_senior (US 2003)", US, 7, "oem-brochure", "Drum (95 mm)", conflict="SI-OFFROAD-2005 'boben 80 mm'")
D("brake.front.disc_d", "front and rear hydraulic disc", 180, "mm", "mc_series:mc50_senior_pro (US 2003)", US, 7, "oem-brochure", "Single hydraulic disc (180 mm)", conflict="SI-OFFROAD-2005: 180 front / 160 rear")
for sub, seat, ft, rt, kg in [("mc50_junior", 630, "2.50-10", "2.50-10", 48), ("mc50_senior", 720, "2.50-14", "3.00-12", 49),
                              ("mc50_senior_x", 720, "2.50-14", "3.00-12", 49), ("mc50_senior_pro", 720, "2.50-14", "3.00-12", 50),
                              ("mc80", 820, "2.50-16", "3.00-14", 60)]:
    ap = "mc_series:" + sub + " (SI 2005)"
    D("rider.seat_height", "seat height", seat, "mm", ap, SI5, 10, "oem-brochure", "Višina sedeža %d mm" % seat)
    D("mass.dry", "weight", kg, "kg", ap, SI5, 10, "oem-brochure", "Teža %d kg" % kg)
    DT("wheel.front", ap, ft, SI5, 10, "Dimenzije gum spredaj " + ft.replace(".", ",").replace("-", " - ") + "”")
    DT("wheel.rear", ap, rt, SI5, 10, "Dimenzije gum zadaj " + rt.replace(".", ",").replace("-", " - ") + "”")
D("brake.rear.disc_d", "rear disc", 160, "mm", "mc_series:mc50_senior_pro (SI 2005)", SI5, 10, "oem-brochure", "hidravlične disk zavore 180 mm / 160 mm")
D("mass.dry", "weight", 44, "kg", "mc_series:mc50_junior (NL 2003/2005)", "NL-WEB-MC50J-2003", None, "oem-brochure", "Gewicht: 44 kg")
D("mass.dry", "weight", 46, "kg", "mc_series:mc50_senior_pro (NL 2005)", "NL-WEB-MC50SP-2005", None, "oem-brochure", "Gewicht: 46 kg")
D("rider.seat_height", "seat height", 630, "mm", "mc_series:mc50_junior (NL)", "NL-WEB-MC50J-2003", None, "oem-brochure", "Zithoogte is 63 cm.")
D("rider.seat_height", "seat height", 720, "mm", "mc_series:mc50_senior_pro (NL)", "NL-WEB-MC50SP-2005", None, "oem-brochure", "Zithoogte is 72 cm.")

# SE / SM 125
for sub, ft, rt, doc, q in [("se_125_f", "90/90-21", "110/80-18", "SI-WEB-SE125F-2008", "dim. prednje pnevmatike: 90/90 - 21 ali 80/90 - 21 • dim. zadnje pnevmatike: 110/80 - 18"),
                            ("sm_125_f", "100/90-17", "130/70-17", "SI-WEB-SM125F-2008", "dim. prednje pnevmatike: 100/90 - 17 • dim. zadnje pnevmatike: 130/70 - 17"),
                            ("sm_125_replica_cup", "120/70-17", "150/60-17", "SI-WEB-SM125RC-2008", "dim. prednje pnevmatike: 120/70 - 17 • dim. zadnje pnevmatike: 150/60 - 17")]:
    ap = "se_sm_125:" + sub + " (2008)"
    DT("wheel.front", ap, ft, doc, None, q, note=("SM125F-BR (EN brochure) gives front 100/80-17" if sub == "sm_125_f" else ("alternative 80/90-21" if sub == "se_125_f" else None)))
    DT("wheel.rear", ap, rt, doc, None, q)
    D("mass.net", "weight", 108, "kg", ap, doc, None, "oem-brochure", "teža: 108 kg", conflict="SM125F-BR / SM125RC-BR 'dry weight: 116 kg'; SI-OFFROAD-2005 'Teža 107 kg'")
    D("fuel.tank_capacity", "fuel tank + reserve", 10.5, "l", ap, doc, None, "oem-brochure", "posoda za gorivo: 9,5l+1l")
D("brake.front.disc_d", "front disc", 260, "mm", "se_sm_125:se_125_f (2008)", "SI-WEB-SE125F-2008", None, "oem-brochure", "hidravlične kolutne zavore: spredaj 260 mm; zadaj 220 mm", conflict="SI-OFFROAD-2005 SE 125: 240 mm")
D("brake.front.disc_d", "front disc (radial caliper)", 300, "mm", "se_sm_125:sm_125_f", "SI-WEB-SM125F-2008", None, "oem-brochure", "spredaj 300 mm, radialna;  zadaj 220 mm")
D("brake.front.disc_d", "front floating disc", 315, "mm", "se_sm_125:sm_125_replica_cup", "SI-WEB-SM125RC-2008", None, "oem-brochure", "spredaj plavajoči kolut 315 mm; zadaj 220 mm")
D("brake.rear.disc_d", "rear disc", 220, "mm", "se_sm_125 (all)", "SI-WEB-SM125F-2008", None, "oem-brochure", "zadaj 220 mm")
D("rider.seat_height", "seat height", 880, "mm", "se_sm_125:sm_125_f+replica_cup (brochures)", "SM125F-BR", 2, "oem-brochure", "_seat hight: 880 mm", conflict="SI-OFFROAD-2005 'Višina sedeža 950 mm' (SE/SM 125, 2005 generation)")
D("rider.seat_height", "seat height", 950, "mm", "se_sm_125:se_125+sm_125 (2005)", SI5, 10, "oem-brochure", "Višina sedeža ... 950 mm  950 mm")
D("suspension.front.fork_d", "USD fork tube diameter", 40, "mm", "se_sm_125:sm_125_f+replica_cup", "SM125F-BR", 2, "oem-brochure", "_front suspension: hydraulic USD 40 mm")
D("suspension.front.fork_d", "USD fork tube diameter", 35, "mm", "se_sm_125:se_125 (2005)", SI5, 5, "oem-brochure", "hidravlične USD sprednje vilice, 35mm")
D("engine.displacement", "displacement", 123.7, "cm3", "se_sm_125 (2007-08)", "SM125F-BR", 2, "oem-brochure", "_123,7 cc, single cylinder, 4-stroke air cooled")
D("engine.bore", "bore (assumed Yamaha YBR125)", 54, "mm", "se_sm_125", SI5, 5, "estimated", "Yamaha YBR 125 E (engine named by Tomos); 54 x 54 mm gives 123.7 cm3", False, tol=0.5,
  note="bore/stroke not printed in any Tomos source; YBR125 data must be confirmed from a Yamaha manual")
D("engine.stroke", "stroke (assumed Yamaha YBR125)", 54, "mm", "se_sm_125", SI5, 5, "estimated", "pi/4*5.4^2*5.4 = 123.7 cm3 matches the brochure", False, tol=0.5)

# Racers (TMS Table 6, pp.78-79)
RAC = [
    ("racer_colibri_special_d3_d5:d3 (1959)", 78, 38.5, 43.0, "2.00-19", "2.00-19", "Conti 2.00/19", (105, 105), "~ 47"),
    ("racer_colibri_special_d3_d5:d5 (1960/61)", 78, 38.5, 43.0, "2.00-19", "2.00-19", "Conti –1st ver.; AVON –2nd ver. 2.00/19", (105, 105), "~ 50 / ~ 52"),
    ("racer_d6_d7_d9_dm:d7 (1962)", 78, 42.0, 36.0, "2.00-19", "2.00-19", "AVON 2.00/19", (140, 105), "~ 48"),
    ("racer_d5s (1962)", 78, 38.0, 43.0, "2.00-19", "2.25-19", "Conti 2.00/19; 2.25/19", (105, 105), "~ 50"),
    ("racer_d6_d7_d9_dm:d9 (1965)", 78, 42.0, 36.0, "2.00-18", "2.00-18", "Dunlop 2.00/18", None, "39 - lean"),
    ("racer_d6_d7_d9_dm:d6 (1967-69)", 79, 38.0, 43.0, "2.00-18", "2.00-18", "Dunlop 2.00/18", (105, 105), "~ 55"),
    ("racer_d6_d7_d9_dm:d6 (1971-72, GP71/72)", 79, 40.0, 39.6, "2.00-18", "2.00-18", "Dunlop 2,00 x 18", (140, 125), "~ 55"),
    ("racer_d6_d7_d9_dm:dms (1976-77)", 79, 38.0, 43.0, "2.00-18", "2.25-18", "Dunlop 2.00 /18; 2.25/18˝", None, "~ 55"),
    ("racer_d6_d7_d9_dm:dm_gp2 (1977)", 79, 40.0, 39.7, "2.00-18", "2.25-18", "Dunlop 2.00 /18; 2.25/18˝", None, "~ 55"),
    ("racer_d6_d7_d9_dm:dm_gp (1978-80)", 79, 40.0, 39.7, "2.00-18", "2.25-18", "Michelin 2.00/18; 2.25/18", None, "~ 55"),
]
for ap, pg, b, s, ft, rt, tq, br, kg in RAC:
    D("engine.bore", "bore", b, "mm", ap, "TMS-2015", pg, "oem-brochure", "(bore and stroke-mm) (%s x %s)" % (b, s))
    D("engine.stroke", "stroke", s, "mm", ap, "TMS-2015", pg, "oem-brochure", "(%s x %s)" % (b, s))
    D("wheel.front.tyre.size", "front tyre", ft, None, ap, "TMS-2015", pg, "oem-brochure", tq)
    D("wheel.rear.tyre.size", "rear tyre", rt, None, ap, "TMS-2015", pg, "oem-brochure", tq)
    D("wheel.front.tyre.od", "front tyre OD (nominal)", tyre_od(ft)[0], "mm", ap, "TMS-2015", pg, "derived", "derived from " + ft, False, tol=10)
    D("wheel.rear.tyre.od", "rear tyre OD (nominal)", tyre_od(rt)[0], "mm", ap, "TMS-2015", pg, "derived", "derived from " + rt, False, tol=10)
    if br:
        D("brake.front.drum_d", "front drum", br[0], "mm", ap, "TMS-2015", pg, "oem-brochure", "drum / drum (%d/%d)" % br)
        D("brake.rear.drum_d", "rear drum", br[1], "mm", ap, "TMS-2015", pg, "oem-brochure", "drum / drum (%d/%d)" % br)
    D("mass.gross", "'gross weight' (as printed; probably dry)", kg, "kg", ap, "TMS-2015", pg, "oem-brochure", "Gross weight (kg) " + kg)
D("brake.front.disc_d", "front double hydraulic disc", 180, "mm", "racer_d6_d7_d9_dm:dms+dm_gp2", "TMS-2015", 79, "oem-brochure", "double hydraulic disc / drum (Φ 180 / Φ 125)")
D("brake.rear.drum_d", "rear drum", 125, "mm", "racer_d6_d7_d9_dm:dms+dm_gp2", "TMS-2015", 79, "oem-brochure", "(Φ 180 / Φ 125)")
D("brake.front.disc_d", "front and rear hydraulic disc", 200, "mm", "racer_d6_d7_d9_dm:dm_gp (1978-80)", "TMS-2015", 79, "oem-brochure", "hydraulic disc / hydraulic disc (Φ 200)")
D("vehicle.wheelbase", "wheelbase (photo estimate)", 1220, "mm", "racer_d6_d7_d9_dm:d6 3rd ver. (Parlotti 1969-70, 'D6S 50 GP')", "references/commons_Tomos_D6S_50_GP.jpg", None, "estimated",
  "axle centres ~(240,480) and ~(1020,610) px on the 1280 px image = ~790 px; scale from tyre heights (front 370 px, rear 355 px) at 558.8 mm OD (Dunlop 2.00/18) = 1.51-1.57 mm/px",
  False, tol=120, note="oblique left-side view (front wheel nearer the camera); only a sanity value until a true side view is found")

# Prototypes / unverified
D("mass.net", "weight", 65, "kg", "meri_4", "SLWIKI", None, "estimated", "65 kg (sl.wiki list)", False, tol=10, note="single secondary source; Meri 4 identity unverified (Tori-built scooter)")
D("mass.dry", "weight", 55, "kg", "whizzrd_50", "BIKEZ", None, "estimated", "bikez: 55 kg", False, tol=10, note="aggregator only")
D("wheel.tyre.od", "Colibri Scooter tyre OD (context for proto_scooter_1961, not the prototype itself)", 470, "mm", "proto_scooter_1961 (context only)", "TMS-2015", 27, "oem-brochure",
  "only the smaller tyres (470mm diameter) and the legshield gave it any scooter-like characteristics", note="this is the Puch-licence Colibri Scooter, which the 1961 CVT prototype was meant to replace")

for e in DIM:
    if e["tag"] == "estimated" and "tol" not in e:
        e["tol"] = None
DIMS = {"family": "misc_special", "bike": "Tomos misc_special family (scooters, electric, kids off-road, 125 4T, racers, prototypes)", "compiled": TODAY, "generatedBy": GEN,
        "notes": ["Every entry: source {doc,page} (doc ids in SOURCES.md / service-data.json 'sources'), tag (oem-manual | oem-brochure | press-test | derived | estimated), verified flag and the quoted text.",
                  "verified=true means the quote was re-read in the local copy of the source on " + TODAY + " by the compiling agent (no independent verifier pass yet).",
                  "Derived tyre ODs are nominal geometry; inch-section sizes (2.50-10, 2.00-18 ...) assume ~100 % aspect.",
                  "'applies' = lineup member id, optionally ':submodel'. Conflicting values from other sources are kept in 'conflict'.",
                  "No source gives steering-head angle, trail, swingarm pivot or engine position for any member: see MODELING-SHEET.md gaps."],
        "entries": DIM}
c = collections.Counter(e["tag"] for e in DIM)
DIMS["totals"] = {"entries": len(DIM), "byTag": dict(c), "verifiedTrue": sum(e["verified"] for e in DIM), "verifiedFalse": sum(not e["verified"] for e in DIM),
                  "byMember": dict(collections.Counter(e["applies"].split(":")[0].split(" ")[0] for e in DIM))}
W("dimensions.json", DIMS)

# ---------------------------------------------------------------- service data
SEC = collections.OrderedDict()


def S(sec, item, value, unit, applies, doc, page, quote, tag="oem-manual", verified=True, note=None, conf="high"):
    r = {"item": item, "value": value, "unit": unit, "applies": applies, "source": src(doc, page), "quote": quote, "kind": tag, "verified": verified, "confidence": conf}
    if note:
        r["note"] = note
    SEC.setdefault(sec, []).append(r)


# scooters engine
for ap, doc, pg, disp, cr, pw, tq, idle in [
        (N50, OMN, 54, "49.5", "11.8:1", "2.1 kW / 7500", "2.9 Nm / 6500", None),
        (N125, OMN, 55, "125", "10,1:1", "5,4 kW / 7000", "7,8 Nm / 4500", None),
        (T50, OMT, 54, "49,9", "12,6 :1", "2,3 kW / 7500", "3,1 Nm / 6500", "2100±100 rpm"),
        (T125, OMT, 55, "125", "10.5±0.2 :1", "6.5 kW / 7500", "8.6 Nm / 6500", "1800±100 rpm")]:
    S("scooter_engine", "engine type", "4-stroke single, forced air cooled, CVT, dry automatic centrifugal clutch, electric + kick start", None, ap, doc, pg,
      "Type 4- stroke single cylinder engine ... Cooling type Forced air-cooled ... Transmission CVT")
    S("scooter_engine", "compression ratio", cr, None, ap, doc, pg, "Compression ratio " + cr)
    S("scooter_engine", "max power", pw, "kW/rpm", ap, doc, pg, "Max. HP " + pw)
    S("scooter_engine", "max torque", tq, "Nm/rpm", ap, doc, pg, "Max. torque " + tq)
    if idle:
        S("scooter_engine", "idle speed", idle, "rpm", ap, doc, pg, "Idling speed " + idle)
    S("scooter_engine", "spark plug (manual)", "A7RC", None, ap, doc, pg, "Spark plug A7RC", note="Torch A7RC ~ NGK CR7HSA")
    S("scooter_engine", "fuel", "unleaded 95 RON", None, ap, doc, pg, "Unleaded 95 octane")
S("scooter_engine", "max torque (web)", "7,8 Nm / 6000", "Nm/rpm", N125, "SI-WEB-NITRO125-2012", None, "Max. moment | 7,8 Nm pri 6000 min-1", "oem-brochure", note="conflicts with OM 4500 rpm")
S("scooter_engine", "compression ratio (web)", "9.7 : 1", None, N125, "SI-WEB-NITRO125-2012", None, "Kompresijsko razmerje | 9.7 : 1", "oem-brochure", note="conflicts with OM 10,1:1")
S("scooter_engine", "max torque (web)", "8,6 Nm / 7000", "Nm/rpm", T125, "SI-WEB-TWISTER125-2012", None, "Max. moment | 8,6 Nm pri 7000 min-1", "oem-brochure", note="conflicts with OM 6500 rpm")
S("scooter_engine", "max speed", 45, "km/h", "nitro_50, twister_50", "SI-WEB-NITRO50-2012", None, "Maksimalna hitrost | 45 km/h", "oem-brochure", note="NL: 25 and 45 km/h versions")
S("scooter_engine", "max speed", 85, "km/h", "nitro_125, twister_125", "SI-WEB-NITRO125-2012", None, "Maksimalna hitrost | 85 km/h", "oem-brochure")
S("scooter_engine", "spark plug (parts catalogue)", "NGK CR6HSA", None, T50, "TOMOS-TWISTER50-KRD-2010", 3, "E-02 ref 18 244022 Plug CR6HSA / Svečka vžigalna NGK CR6HSA", "oem-manual",
  note="catalogue differs from owner's manual A7RC (one heat range hotter)")
S("scooter_engine", "spark plug (parts catalogue)", "NGK CR7HSA", None, N125, "TOMOS-NITRO125-SPC-2010", 7, "21 244454 PLUG. spark(NGK CR7HSA)", "oem-manual")
S("scooter_engine", "spark plug gap", "0.6-0.7", "mm", "nitro_twister (all)", OMN, 50, "adjust its gap to 0.6~0.7 mm")
S("scooter_engine", "ignition", "CDI", None, "nitro_twister (all)", OMN, 51, "12. C.D.I. ELECTRICL IGNITION SYSTEM")
# lubrication
S("scooter_lubrication", "engine oil grade", "API SH/CD SAE 10W-30 or better", None, "nitro_twister (all)", OMN, 44, "Use 4X (API) SH /CD SAE 10w-30 grade or greater engine oil")
S("scooter_lubrication", "engine oil grade below 0 °C", "SAE 5W-40", None, TB, OMT, 44, "Use SAE 5W-40 when outside temperature is below 0 °C.")
S("scooter_lubrication", "engine oil change interval", "first 300 km, then every 3000 km", None, "nitro_twister (all)", OMN, 44, "Change engine oil after the first 300 km, and change the engine oil every 3000 km thereafter.")
S("scooter_lubrication", "engine oil capacity", "0.76 l (0.74 l change)", "l", NB, OMN, 54, "Engine oil capacity 0,76 l (25 oz. for change)", note="p.44 'Oil capacity: 29 oz. (25 oz. for routine change)' - 29 oz = 0.86 l, internal conflict")
S("scooter_lubrication", "engine oil capacity", "0.95 l (0.70 l change)", "l", TB, OMT, 54, "Engine oil capacity 0.95 L (0.70 L for change)", note="p.44 says 'Oil Capacity: 0.8 Liter (0.75 liter for routine change)' - internal conflict")
S("scooter_lubrication", "transmission oil", "SAE 85W-140 gear oil", None, "nitro_twister (all)", OMN, 51, "Recommended OIL: Genuine GEAR OIL (SAE 85W-140)")
S("scooter_lubrication", "transmission oil capacity", "1 l (as printed)", "l", NB, OMN, 54, "Transmission oil capacity 1 l (25 oz. for change)", note="25 oz = 0.74 l; the '1 l' looks like a misprint - check the drain amount", conf="low")
S("scooter_lubrication", "transmission oil capacity", "180±5 cm3 (170 change)", "cm3", TB, OMT, 54, "Transmission oil capacity 180±5c.c (170c.c for change)")
S("scooter_lubrication", "transmission oil change", "every 6000 km or 6 months", None, "nitro_twister (all)", OMN, 53, "Transmission oil R Replacement for every 6000 km or 6 Months")
# chassis service
S("scooter_chassis", "tyre pressure front", 200, "kPa", NB, OMN, 54, "Front: 200 kPa")
S("scooter_chassis", "tyre pressure rear", "200 (solo) / 225 (two-up)", "kPa", "nitro_twister (all)", OMN, 54, "Rear: 200 kPa for 1 person, 225 kPa for 2 persons")
S("scooter_chassis", "tyre pressure front", 175, "kPa", TB, OMT, 54, "Front: 175 kPa,")
S("scooter_chassis", "front brake lever free play", "10-20", "mm", "nitro_twister (all)", OMN, 45, "free play ... should be 10~20mm")
S("scooter_chassis", "rear brake pedal free play", "20-30", "mm", "nitro_twister (all)", OMN, 45, "foot-braking pedal ... free play ... should be 20~30mm")
S("scooter_chassis", "brake fluid", "DOT 3", None, "nitro_twister (all)", OMN, 46, "Recommended Brake Fluid: BRAKE OIL (DOT 3).")
S("scooter_chassis", "throttle grip free play", "2-6", "mm", TB, OMT, 47, "THROTTLE VALVE HANDLE CLEARANCE ADJUSTMENT 2-6 mm")
# electrical
S("scooter_electrical", "battery", "12 V 6 Ah sealed MF", None, "nitro_twister (all)", OMN, 54, "Battery capacity 12V 6Ah(closed type, maintenance-free battery)")
S("scooter_electrical", "fuses", "10 A x2 / 15 A x2 (one spare each)", None, NB, OMN, 54, "Fuse 10A×2/15A×2(among one reserve)")
S("scooter_electrical", "fuses", "10 A x2", None, TB, OMT, 54, "Fuse 10A×2", note="p.49 text says the specified rating is 7A - internal conflict")
S("scooter_electrical", "headlamp", "12 V 35/35 W x2", None, NB, OMN, 54, "Front light bulb (high, low) 12V 35/35W×2")
S("scooter_electrical", "headlamp", "HS1 12 V 35/35 W", None, TB, OMT, 54, "Head lamp(high, low) HS1 12V 35/35W")
S("scooter_electrical", "stop/tail", "12 V 21/5 W", None, "nitro_twister (all)", OMN, 54, "Brake light bulb (tail light) 12V 21W/5W")
S("scooter_electrical", "turn signals", "12 V 10 W", None, "nitro_twister (all)", OMN, 54, "Turn signal light bulb 12V 10W")
# maintenance schedule
for it, v in [("air cleaner element", "I at 300, C at 1000, R at 3000 and 6000 km"), ("spark plug", "I, I, R"), ("valve clearance", "I at two service points (no value printed)"),
              ("drive belt / rollers", "I then R"), ("cam chain / ignition timing", "I, I")]:
    S("scooter_maintenance_schedule", it, v, None, "nitro_twister (all)", OMN, 53, "16. PERIODICAL MAINTENANCE SCHEDULE (columns 300 / 1000 / 3000 / 6000 / 10000 km)", conf="medium",
      note="column placement read from text extraction; check against the page image")

# E-lite
for it, v, u, q in [("battery", "LiFePO4 48 V / 10 Ah (one or two packs)", None, "Tip | LiFePO4 | Kapaciteta | 48V/10Ah"),
                     ("charge time", 2, "h", "Čas polnjenja | 2 uri"),
                     ("motor", "brushless DC, 48 V, 1350 W max", None, "Elektro motor DC brezšcetni | Napetost | 48V | Najvecja moc | 1350W"),
                     ("transmission", "automatic, forward/reverse", None, "Menjalnik | Samodejno | naprej, nazaj"),
                     ("max climb", 17.5, "%", "Največji vzpon | 17,50%"),
                     ("max speed", "25 / 45", "km/h", "Maksimalna hitrost | 25/45 km/h"),
                     ("range, 25 km/h version", "60 (1 battery) / 110 (2 batteries) at 17 km/h average", "km", "Ena baterija: 60 km ... Dve bateriji: 110 km (ob povprecni hitrosti 17 km/h)"),
                     ("range, 45 km/h version", "40 / 70 at 28 km/h average", "km", "Ena baterija: 40 km ... Dve bateriji: 70 km (ob povprecni hitrosti 28 km/h)"),
                     ("battery operating temperature", "25-40 (best)", "°C", "Baterija najboljše deluje v temperaturnem območju med 25 in 40 °C"),
                     ("suspension", "telescopic fork / swingarm with single shock", None, "Prednje vzmetenje | Teleskopska vilica | Zadnje vzmetenje | Nihajna vilica z enojnim blažilcem")]:
    S("e_lite_drive", it, v, u, EL, "SI-WEB-ELITE-2012", None, q, "oem-brochure")
S("e_lite_drive", "battery life", 2000, "charges", EL, "ELITE-CAT-SLO", 2, "Dolga življenska doba baterije: 2000 polnjenj", "oem-brochure")
S("e_lite_drive", "price (test vehicle, SI)", 2749, "EUR", EL, "AM-2011-12", 1, "Cena testnega vozila: 2.749 EUR", "press-test")
S("e_lite_drive", "price (NL)", 2749, "EUR", EL, "NL-WEB-ELITE-2011", None, "Prijs: 2749 euro", "oem-brochure")

# TSR 50
for it, v, u, q in [("engine output", "2.5 kW (3.4 KM) / 6800", "kW/rpm", "Engine output: kW (KM)/min-1 ... 2.5 kW (3.4KM) / 6800"),
                     ("cooling", "air, forced", None, "Cooling ... air, forced"), ("transmission", "CVT", None, "continuously variable transmission (CVT)"),
                     ("ignition", "electronic", None, "Ignition ... electronic"), ("brakes", "hand disc front / foot drum rear", None, "hand-operated, disc / foot-operated, drum"),
                     ("frame", "tubular", None, "Frame tubular"), ("steepest gradient", 20, "%", "Steepest gradient (%) 20"), ("load", "1 person + 7 kg", None, "Load (kg) 1 person + 7 kg"),
                     ("max speed", 50, "km/h", "Maximum speed (km/h) ... 50"), ("starting", "electric + kick", None, "electric starter and kickstarter")]:
    S("tsr_50", it, v, u, TS, "TMS-2015", 69, q, "oem-brochure")
S("tsr_50", "engine output (factory archive)", "2,2 (3,4) @ 6800", "kW (KM)/rpm", TS, "SI-ARH-2017", None, "Moč motorja: 2,2 (3,4) @ 6800/min-1", "oem-brochure", note="2.2 kW vs TMS 2.5 kW; 3.4 KM = 2.5 kW, so the 2.2 figure is internally inconsistent", conf="medium")
S("tsr_50", "origin", "'from cooperation' (not a Tomos-designed engine; supplier not named)", None, TS, "TMS-2015", 68, "Table 1 ... from cooperation", "oem-brochure", conf="medium")

# MC series
for sub, pw, tq, carb, br, gears in [("mc50_junior", "1,6 kW / 5750", "3,5 Nm / 3500", "Dell'Orto 14-12P", "drum 80 / 80", "2 automatic"),
                                     ("mc50_senior", "1,6 kW / 5750", "3,5 Nm / 3500", "Dell'Orto 14-12P", "drum 80 / 80", "2 automatic"),
                                     ("mc50_senior_x", "2,3 kW / 7000", "3,8 Nm / 4500", "Dell'Orto PHVA14", "drum 80 / 80", "2 automatic"),
                                     ("mc50_senior_pro", "1,6 kW / 5750", "3,5 Nm / 3500", "Dell'Orto 14-12P", "hydraulic disc 180 / 160", "2 automatic"),
                                     ("mc80", "3,2 kW / 6000 (79 cc)", "6,5 Nm / 5250", "VM 15 SC", "drum 105 / 105", "3 semi-automatic")]:
    ap = "mc_series:" + sub
    S("mc_series", "power", pw, "kW/rpm", ap, SI5, 10, "Moč motorja " + pw.replace(" / ", " pri ") + " vrt/min", "oem-brochure")
    S("mc_series", "torque", tq, "Nm/rpm", ap, SI5, 10, "Navor " + tq.replace(" / ", " pri ") + " vrt/min", "oem-brochure")
    S("mc_series", "carburettor", carb, None, ap, SI5, 10, "Uplinjač " + carb, "oem-brochure")
    S("mc_series", "brakes front/rear", br, "mm", ap, SI5, 10, "Zavore spredaj / zadaj (table)", "oem-brochure")
    S("mc_series", "gearbox", gears, None, ap, SI5, 10, "Prestave " + gears, "oem-brochure")
S("mc_series", "fuel tank", 2.5, "l", "mc_series (SI 2005)", SI5, 10, "Posoda za gorivo 2,5 l", "oem-brochure")
S("mc_series", "ignition", "CDI", None, "mc_series (all)", SI5, 10, "Vbrizg CDI", "oem-brochure")
S("mc_series", "engine (US)", "A35 two-stroke, 38.0 x 43.0 mm, CR 10.0:1, 12 mm Dell'Orto 14-12P", None, "mc_series:mc50_* (US 2003)", US, 7, "Bore and Stroke 38.0 mm √ 43.0 mm; Compression Ratio 10.0 : 1; 12 mm Dell'orto 14-12P", "oem-brochure")
S("mc_series", "engine (US)", "36 cc, 36.5 x 34.0 mm, CR 8.8:1, 12 mm Dell'Orto 14-12P", None, "mc_series:mc36", US, 7, "36.5 mm √ 34.0 mm; 8.8 : 1", "oem-brochure")
S("mc_series", "final drive chain", "94 rollers", None, "mc_series:mc36+mc50_junior", US, 7, "Chain (94 rollers)", "oem-brochure")
S("mc_series", "final drive chain", "107 rollers", None, "mc_series:mc50_senior+senior_pro", US, 7, "Chain (107 rollers)", "oem-brochure")
S("mc_series", "carrying capacity", "135 / 155 / 175 / 175", "lb", "mc_series:mc36 / junior / senior / senior_pro", US, 7, "Carrying Capacity 135 lbs. 155 lbs. / 175 lbs. 175 lbs.", "oem-brochure")
S("mc_series", "max speed", 40, "km/h", "mc_series:mc50_* (NL)", "NL-WEB-MC50J-2005", None, "Max. snelheid: 40 km/u", "oem-brochure")
S("mc_series", "price NL", "1099 (Junior) / 1399 (Senior Pro)", "EUR", "mc_series (NL 2003-05)", "NL-WEB-MC50J-2005", None, "Prijs: 1.099 euro / Prijs: 1.399 euro", "oem-brochure")

# SE / SM 125
S("se_sm_125", "engine", "Yamaha YBR 125 E based 4-stroke single, air cooled", None, "se_sm_125 (2005)", SI5, 5, "Za osnovo smo tokrat uporabili Yamahin štiritaktnik ... moč motorja 8 kW (Yamaha YBR 125 E)", "oem-brochure")
S("se_sm_125", "power", "8,0 kW / 8000", "kW/rpm", "se_sm_125 (2005)", SI5, 10, "8,0 kW pri 8.000 vrt/min", "oem-brochure")
S("se_sm_125", "torque", "10,41 Nm / 6500", "Nm/rpm", "se_sm_125 (2005)", SI5, 10, "10,41 Nm pri 6.500 vrt/min", "oem-brochure")
S("se_sm_125", "power", "7,8 kW / 8200", "kW/rpm", "se_sm_125:sm_125_f+replica (2007-08)", "SM125F-BR", 2, "_engine power: 7,8kW at 8200rpm", "oem-brochure")
S("se_sm_125", "carburettor", "Mikuni VM20", None, "se_sm_125 (2005) and replica_cup", SI5, 10, "Uplinjač ... Mikuni VM20  Mikuni VM20", "oem-brochure")
S("se_sm_125", "carburettor", "Mikuni UCAL 5 NH (as printed)", None, "se_sm_125:sm_125_f (2007)", "SM125F-BR", 2, "_carburator: Mikuni UCAL 5 NH", "oem-brochure", conf="medium")
S("se_sm_125", "gearbox", "5-speed foot shift", None, "se_sm_125", SI5, 10, "5 prestav, nožni", "oem-brochure", note="SI-OFFROAD-2005 p.5 text says '6-stopenjskim menjalnikom' - conflict; table, 2008 pages and brochures say 5")
S("se_sm_125", "fuel", "unleaded 95 RON", None, "se_sm_125 (2008)", "SI-WEB-SM125F-2008", None, "neosvinčen 95 oktanski bencin", "oem-brochure", note="SI-OFFROAD-2005 p.5: '98 Oktanski'")
S("se_sm_125", "max speed", 95, "km/h", "se_sm_125", "SI-WEB-SM125F-2008", None, "največja hitrost: 95 km/h", "oem-brochure")
S("se_sm_125", "homologation", "EURO 2", None, "se_sm_125 (2008)", "SI-WEB-SM125F-2008", None, "homologacija EURO 2", "oem-brochure")
S("se_sm_125", "brakes", "AJP radial double-piston floating caliper front, AJP rear", None, "se_sm_125:sm_125_f+replica", "SM125F-BR", 2, "front disc 300 mm & radial AJP double-piston floating caliper, rear disc 220 mm & AJP caliper", "oem-brochure")
S("se_sm_125", "rear suspension", "adjustable progressive monoshock", None, "se_sm_125:sm_125_f+replica", "SM125F-BR", 2, "_rear suspension: monoshock adjustable progressive", "oem-brochure")
S("se_sm_125", "ignition", "electronic CDI", None, "se_sm_125:replica", "SM125RC-BR", 2, "_ignition: electronic CDI", "oem-brochure")
for sub, doc, p in [("sm_125_f", "SI-WEB-SM125F-2008", 2590), ("se_125_f", "SI-WEB-SE125F-2008", 2499), ("sm_125_replica_cup", "SI-WEB-SM125RC-2008", 3995)]:
    S("se_sm_125", "price SI incl. VAT (promo 1.1.-31.3.2008)", p, "EUR", "se_sm_125:" + sub, doc, None, "CENA (z DDV): %s,00 EUR" % format(p, ",").replace(",", "."), "oem-brochure")
S("se_sm_125", "option: Akrapovič exhaust", 299, "EUR", "se_sm_125 (all)", "SI-WEB-SM125F-2008", None, "Dodatna oprema: Izpuh Akrapovič ... CENA (z DDV): 299,00 EUR", "oem-brochure")

# Racers - TMS Table 6
RACERS = [
    ("d3", 78, "1959", "2", "3.7 (5) / 8000", "air", "Dell'Orto Φ 18", "3", "magneto-electric", "95", "serial metal plate", "Victory: Portorož 'Prix Litoral'"),
    ("d5", 78, "1960 / 1961", "4 + 4", "5.1 (7) / 12000; 5.9 (8) / 12000", "air", "Dell'Orto Φ 18", "5", "magneto-electric", "~120 / ~130", "serial remodelled", "Autumn Cup Hockenheim; European Cup Hockenheim 1."),
    ("d7", 78, "1962", "5", "7 (9.5) / 12000", "air", "Dell'Orto Φ 22", "7", "battery", "~140", "tube ultra-light version", "Victory: Opatija 1963"),
    ("d5s", 78, "1962 (2nd series)", "100", "6.2 (8.5) / 12000", "air", "Dell'Orto Φ 18", "5", "magneto-electric", "no data", "serial metal plate", "State champion NL 1964, Sweden 1965"),
    ("d9", 78, "1965", "6", "8.1 (11) / 14000", "1st ver. air; 2nd ver. water / 1", "Dell'Orto Φ 22 (rotating-disc distribution)", "9", "battery", "~150", "fibreglass monocoque", "YU champion 1965-67; brakes 'Disc double inner grip mechanic'"),
    ("d6", 79, "1967 / 1968 / 1969", "12 / 3 / 4", "8.8 (12) / 13200; 3rd ver. 10.3 (14) / 13500", "1st-2nd air; 3rd water / 1", "Dell'Orto Φ 22; 3rd ver. Φ 23", "6", "1st magneto-electric; 2nd-3rd battery", "~150; 3rd ~160", "serial metal plate remodelled", "Italian champion 1969, 1970 (Parlotti)"),
    ("d6_1971_72", 79, "1971 / 1972", "1 + 1", "10.3 (14) / 14000", "water / 1", "Dell'Orto Φ 25", "6", "battery", "~165", "fibreglass monocoque", "2nd version frame adapted by Parlotti"),
    ("dms", 79, "1976-1977", "20", "10.3 (14) / 13500", "water / 1", "Dell'Orto Φ 24", "6", "magneto-electric Ducati", "160", "tube", "for sale to the factory team"),
    ("dm_gp2", 79, "1977", "6", "11.8 (16) / 14500", "water / 1", "Dell'Orto Φ 28 (rotating-disc)", "6", "electronic battery Krober", "-", "tube", ""),
    ("dm_gp", 79, "1978 / 1979 / 1980", "6 / 4 / improved", "12.2 (16.5) / 15000; 2nd-3rd 13.2 (18) / 15500", "water / 2", "Dell'Orto Φ 28/30, 2nd-3rd Bing Φ 28/30 (rotating-disc)", "6", "electronic battery Krober", "2nd ~175; 3rd ~185", "fibreglass monocoque", "European champion 1982; 3rd-version shell optimised in wind tunnel")]
for mid, pg, yrs, n, pw, cool, carb, g, ign, vmax, frame, other in RACERS:
    member = {"d3": "racer_colibri_special_d3_d5", "d5": "racer_colibri_special_d3_d5", "d5s": "racer_d5s"}.get(mid, "racer_d6_d7_d9_dm")
    ap = member + ":" + mid
    for it, v, u in [("years", yrs, None), ("number built", n, None), ("output", pw, "kW (HP) / rpm"), ("cooling / radiators", cool, None), ("carburettor", carb, None),
                     ("gears", g, None), ("ignition", ign, None), ("max speed", vmax, "km/h"), ("frame", frame, None), ("results / other", other, None)]:
        if v:
            S("racers_tms_table6", it, v, u, ap, "TMS-2015", pg, "OVERVIEW OF TOMOS RACING MOTORCYCLES FOR ROAD RACES: %s = %s" % (it, v), "oem-brochure")
S("racers_tms_table6", "note", "DM GP2 text elsewhere gives 16 hp @ 15000 (table 14500)", None, "racer_d6_d7_d9_dm:dm_gp2", "TMS-2015", 79, "Table 6 vs body text", "oem-brochure", False, conf="medium")
S("racers_other", "D6S placard (museum)", "D6S, 12 produced, 1967, 150 km/h, 6 gears, 49.65 cm3, 12 KM @ 13200/min", None, "racer_d6_d7_d9_dm:d6", "references/commons_Tomos_D6S.jpg", None,
  "museum placard read from the photo (low resolution)", "estimated", False, conf="low")
S("racers_other", "first world-championship start", "Barcelona 1962 (TMS) vs 1968 (sl.wiki)", None, "racer_d6_d7_d9_dm", "TMS-2015", 46, "Barcelona", "oem-brochure", False, conf="medium")
S("racers_sound_analysis", "firing frequency, median (Commons WWS recording)", "87.5 Hz (~5250 rpm)", "Hz", "racer_colibri_special_d3_d5:colibri_special_d3", "sounds/raw/misc_special/commons_WWS_MotorcycleTOMOSColibrispecialD-3.ogg", None,
  "numpy comb tracker, 0.5 s windows (_scripts/quick_f0.py); p10 63 Hz, p90 128 Hz", "estimated", False, conf="low", note="2-stroke single: rpm = 60 x f0; octave errors possible")
S("racers_sound_analysis", "firing frequency, median", "100 Hz (~6000 rpm); p90 195.5 Hz (~11.7k rpm)", "Hz", "racer_d6_d7_d9_dm:d7", "sounds/raw/misc_special/commons_WWS_MotorcycleTOMOSD7.ogg", None,
  "quick_f0.py", "estimated", False, conf="low")
S("racers_sound_analysis", "firing frequency, median / idle", "81 Hz median; idle segments 41-42 Hz (~2500 rpm)", "Hz", "racer_d6_d7_d9_dm:d9", "sounds/raw/misc_special/commons_WWS_MotorcycleTOMOSD-9.ogg", None,
  "quick_f0.py", "estimated", False, conf="low")

# Prototypes
for ap, it, v, pg, q in [("proto_scooter_1961", "specification", "CVT belt transmission, electric starter, metal or plastic legshields, 50 or 100 cm3", 27,
                          "fitted with a variable belt transmission (CVT), an electric starter and either metal or plastic legshields and was to be offered in two versions (engine capacity 50 or 100cm3)"),
                         ("proto_mobi:mobi_1", "drive", "Velosolex-type: motor above the front wheel, ceramic friction roller on the tyre", 28,
                          "The motor was mounted above the front wheel and power was delivered via a small ceramic roller by direct friction against the tyre."),
                         ("proto_mobi:mobi_2", "drive", "rear wheel via centrifugal clutch and chain (1965)", 29,
                          "the Mobi 2 prototype in 1965. Its classic design, with a rear wheel powered via a centrifugal clutch and a chain, resembled the later and more well-known Automatic"),
                         ("proto_175_twin", "engine", "174 cm3 two-cylinder, modular (based on T90 Electronic), compound main shaft", 56,
                          "The motorcycle T175 with an engine capacity of 174cm3"),
                         ("proto_175_twin", "output", "Touring 13.7 kW (18.6 hp); Sport 16.2 kW (22 hp)", 57, "the touring version offering 13.7kW (18.6hp) and the sport version 16.2kW (22hp)"),
                         ("proto_175_twin", "history", "prototypes 1975-76, shown at the Belgrade car show 1977; held by TMS since 1998", 57,
                          "The prototype T175s were produced in 1975-76 and displayed at the Car Show in Belgrade in 1977")]:
    S("prototypes", it, v, None, ap, "TMS-2015", pg, q, "oem-brochure")
S("unverified_members", "Meri 4", "scooter, built by Tori, 49 cc, 1.85 kW, 4 foot gears, CR 6.5:1, 48 km/h, 65 kg", None, "meri_4", "SLWIKI", None, "sl.wiki model list", "estimated", False, conf="low")
S("unverified_members", "Whizzr'd 50", "2003, 49 cc 2-stroke scooter, 55 kg, 4.5 l tank", None, "whizzrd_50", "BIKEZ", None, "bikez model page", "estimated", False, conf="low", note="no factory source found; another aggregator says 1.2 l tank")

SD = {"family": "misc_special", "bike": "Tomos misc_special family", "compiled": TODAY, "generated_by": GEN,
      "conventions": "kind: oem-manual | oem-brochure | press-test | derived | estimated. verified=true: quote re-read in the local source copy on " + TODAY + ". Page numbers are PDF pages.",
      "sources": DOCS, "sections": SEC}
SD["totals"] = {"rows": sum(len(v) for v in SEC.values()), "bySection": {k: len(v) for k, v in SEC.items()},
                "verifiedTrue": sum(r["verified"] for v in SEC.values() for r in v)}
W("service-data.json", SD)

# ---------------------------------------------------------------- colours
SW = "estimated from the factory web swatch image (raw/img/sw_*.jpg / .png), median pixel; screen colour, not a paint standard"
COL = {"family": "misc_special", "compiled": TODAY, "generatedBy": GEN,
       "colourCodeSystem": {"scooters_2010": "Nitro/Twister catalogues use supplier paint codes (e.g. R010CA, BK5560, CY419S, Y7499C, S880S, BU298). Body panels are listed once with a colour list in brackets, e.g. 'FR. Cover(white/silver/black/gray)'.",
                            "others": "No paint codes found for E-lite, MC, SE/SM 125, TSR or the racers."},
       "codes": [
           {"code": "R010CA", "name": "Red / Rdeča", "models": ["twister_50", "twister_125", "nitro (web swatch)"], "src": src("TOMOS-TWISTER50-KRD-2010", 1), "quote": "Barvna paleta Red R010CA ... Rdeča R010CA", "approxHex": "#a70143", "hexSource": SW, "tag": "oem-manual", "verified": True},
           {"code": "BK5560", "name": "Black / Črna", "models": ["twister_50", "twister_125", "nitro", "e_lite"], "src": src("TOMOS-TWISTER50-KRD-2010", 1), "quote": "Black BK5560 ... Črna BK5560", "approxHex": "#1f1f21", "hexSource": SW, "tag": "oem-manual", "verified": True},
           {"code": "CY419S", "name": "Graphito grey / Grafitno siva", "models": ["twister_50", "twister_125"], "src": src("TOMOS-TWISTER50-KRD-2010", 1), "quote": "Graphito grey CY419S", "approxHex": "#656565", "hexSource": SW, "tag": "oem-manual", "verified": True},
           {"code": "Y7499C", "name": "Ivory white / Koščeno bela", "models": ["twister_50", "twister_125"], "src": src("TOMOS-TWISTER50-KRD-2010", 1), "quote": "Ivory white Y7499C", "approxHex": "#f8f6f7", "hexSource": SW, "tag": "oem-manual", "verified": True},
           {"code": "S880S", "name": "silver (Nitro web swatch)", "models": ["nitro_50", "nitro_125"], "src": src("SI-WEB-NITRO50-2012"), "quote": "swatch file name sw_silver_S880S", "approxHex": "#cecfcf", "hexSource": SW, "tag": "oem-brochure", "verified": False},
           {"code": "BU298", "name": "blue metallic (Nitro web swatch)", "models": ["nitro_50", "nitro_125"], "src": src("SI-WEB-NITRO50-2012"), "quote": "swatch file name sw_blueBU298; NL: 'Leverbaar in de kleuren zwart en blue metallic'", "approxHex": "#094a8c", "hexSource": SW, "tag": "oem-brochure", "verified": False}],
       "factoryColoursByModel": [
           {"model": "twister_50 / twister_125", "years": "c.2010-2016", "colours": ["red R010CA", "black BK5560", "graphite grey CY419S", "ivory white Y7499C"], "src": src("TOMOS-TWISTER50-KRD-2010", 1), "verified": True},
           {"model": "nitro_50 / nitro_125", "years": "2010-2016", "colours": ["black BK5560", "red R010CA", "silver S880S", "blue BU298 (metallic)"], "src": src("SI-WEB-NITRO50-2012"), "verified": False,
            "note": "web swatches; NL 2011 news: black and blue metallic only"},
           {"model": "twister_50 (parts catalogue body-panel rows)", "colours": ["white", "silver", "black", "gray"], "src": src("TOMOS-TWISTER50-KRD-2010", 21), "quote": "FR. Cover(white/silver/black/gray)", "verified": True,
            "note": "pp.20-24 panel rows list white/silver/black/gray, which does not match the p.1 palette (red, black, graphite grey, ivory white): probably the supplier's base list; treat the p.1 palette as the sold colours"},
           {"model": "e_lite", "years": "2011-2018", "colours": ["black/white", "blue/white", "silver/white", "beige/white"], "src": src("SI-WEB-ELITE45-2014"), "verified": False,
            "swatches": {"elite_MODRA (blue)": "#55a0bf", "elite_SREB (silver)": "#cdcdcd", "elite_BEZ (beige)": "#e3d4bf"}, "hexSource": SW,
            "note": "two-tone with white; AM-2011-12 mentions black, blue and pink ('rožnati kombinaciji') combinations; 2017 photos named elite_blue / elite_yellow (the 'yellow' is beige)"},
           {"model": "mc_series (MC36, MC50 Junior/Senior/Senior Pro)", "years": "2003-2005", "colours": ["blue/silver"], "src": src(US, 7), "quote": "Color Blue/Silver", "verified": True,
            "note": "NL-WEB-MC50J-2003: 'Leverbaar in blauw/zilver'. MC50 Senior X / MC80 colours not stated."},
           {"model": "se_sm_125:sm_125_f", "years": "2007-08", "colours": ["black"], "src": src("SI-WEB-SM125F-2008"), "quote": "Barvna izvedba: črna", "verified": True},
           {"model": "se_sm_125:se_125_f", "years": "2007-08", "colours": ["blue", "black"], "src": src("SI-WEB-SE125F-2008"), "quote": "Barvna izvedba: modra in črna", "verified": True},
           {"model": "se_sm_125:sm_125_replica_cup", "years": "2007-08", "colours": ["black (carbon-look)"], "src": src("SI-WEB-SM125RC-2008"), "quote": "Barvna izvedba: črna", "verified": True},
           {"model": "tsr_50", "colours": [], "note": "no colour information found; the only archived product photo (TSR-50.jpg) was never captured as an image"}],
       "racerLiveriesFromPhotos": [
           {"model": "d6 3rd ver. (Parlotti 1969-70, Commons 'Tomos D6S 50 GP')", "photo": "references/commons_Tomos_D6S_50_GP.jpg",
            "slots": {"frame + swingarm + fender": "#b32618 (orange-red)", "tank": "#060118 (black, white TOMOS lettering)", "fairing / side panel": "#c3c1d4 (silver-grey), white number disc with black '7'"},
            "tag": "estimated", "verified": False, "note": "median of small boxes on a 2007 outdoor photo; restored bike"},
           {"model": "d6s (museum, Commons 'Tomos D6S')", "photo": "references/commons_Tomos_D6S.jpg", "slots": {"frame": "orange", "fairing / tank": "white with TOMOS lettering, black '10' number board"}, "tag": "estimated", "verified": False},
           {"model": "d6 GP 1972 (Commons)", "photo": "references/commons_Tomos_D6_GP_1972.jpg", "slots": {"fairing": "white", "accents / front fender": "light blue", "frame": "silver"}, "tag": "estimated", "verified": False},
           {"model": "colibri_special d3 (Commons, museum)", "photo": "references/commons_Tomos_Colibri_D3.jpg", "slots": {"tank / fenders / headlamp shell": "#e4303b (red)", "seat": "tan leather", "badge": "gold 'Colibri' script"}, "tag": "estimated", "verified": False}],
       "gaps": ["No paint codes or names for E-lite (only swatch images), MC series, SE/SM 125, TSR 50, Meri 4, Whizzr'd 50 or the prototypes.",
                "Racer liveries vary by year and restoration; only photo-estimated hues.",
                "Twister/Nitro decal artwork must come from photos; catalogue decal rows exist (see parts.json group bodywork)."]}
W("colours.json", COL)

# ---------------------------------------------------------------- parts
rows = json.load(open(os.path.join(BASE, "raw/parsed_catalogue_rows.json"), encoding="utf-8"))
FICHE = {"TOMOS-NITRO125-SPC-2010": "nitro125", "TOMOS-TWISTER50-KRD-2010": "twister50", "TOMOS-TWISTER125-KRD-2010": "twister125"}
pages_txt = {}
for cat, stem in [("TOMOS-NITRO125-SPC-2010", "nitro125_spare_parts"), ("TOMOS-TWISTER50-KRD-2010", "twister50_katalog_rd"), ("TOMOS-TWISTER125-KRD-2010", "twister125_katalog_rd")]:
    pages_txt[cat] = open(os.path.join(BASE, "raw/text/%s.txt" % stem), encoding="utf-8", errors="replace").read().split("\f")


def slug(s):
    s = s.lower().replace("č", "c").replace("š", "s").replace("ž", "z")
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_")[:40]


GROUP_RULES = [  # ordered; matched on the upper-cased assembly title (SI and EN parts)
    (r"FUN COVER|ENGINE SHROUD", "engine"),
    (r"HEAD ?LIGHT|ŽAROMET|TAIL LIGHT|SVETILKA|SPEED|MERILNIK|WIRE HARNESS|ELEKTRIČNA|BATTERY|BATERIJA", "electrical"),
    (r"MASTER CYLIN|CALIPER|ZAVORA", "brakes"),
    (r"HANDLE COVER|POKROV KRMILA|FRONT COVER|POKROV PREDNJI|FLOOR PANEL|PLOŠČA TALNA|BODY COVER|POKROVI OKVIRJA|REAR GRIP|SEAT|SEDEŽ|FENDER|BLATNIK", "bodywork"),
    (r"HANDLE PIPE|KRMILO|CABLE|SWITCH|HANDLE LEVER", "controls"),
    (r"FRONT FORK|STEERING STEM|VILICE", "front"),
    (r"WHEEL|KOLO", "wheels"),
    (r"FUEL TANK|REZERVOAR|AIR CLEANER|DUŠILEC|UPLINJAČ|CARB", "fuel"),
    (r"EXHAUST|IZPUŠNI", "exhaust"),
    (r"FRAME BODY|^OKVIR|MAIN STAND|STOJALO", "frame"),
    (r"DRIVE FACE|DRIVEN PULLEY|TRANSMISSION|VARIATOR|SKLOPKA|PRENOS", "drivetrain"),
]


def regroup(title):
    t = title.upper()
    for rx, g in GROUP_RULES:
        if re.search(rx, t):
            return g
    return "engine"


COLRE = re.compile(r"\(([^)]*(white|silver|black|gr[ae]y|red|ivory|blue|graph)[^)]*)\)", re.I)
asm = collections.OrderedDict()
pn_where = collections.defaultdict(set)
selfok = 0
for r in rows:
    cat = r["catalogue"]; model = FICHE[cat]
    aid = "a_%s_%s_%s" % (model, slug(r["ficheCode"]), slug(r["assembly"]))
    if aid not in asm:
        asm[aid] = {"id": aid, "catalogue": cat, "ficheCode": r["ficheCode"], "title": r["assembly"], "group": regroup(r["assembly"]), "groupParser": r["group"], "appliesTo": r["appliesTo"],
                    "diagrams": [], "pdfPages": [], "parts": []}
    a = asm[aid]
    fiche = "fiche/%s/%s-%02d.jpg" % (model, model, r["pdfPage"])
    if fiche not in a["diagrams"]:
        a["diagrams"].append(fiche); a["pdfPages"].append(r["pdfPage"])
    # self check: line with ref, partNo and qty on the cited page
    pg = pages_txt[cat][r["pdfPage"] - 1] if r["pdfPage"] - 1 < len(pages_txt[cat]) else ""
    ok = any(re.search(r"^\s*%s\s+%s\s.*\s%s\s*$" % (re.escape(r["ref"]), r["partNo"], r["qty"]), ln) for ln in pg.split("\n"))
    selfok += ok
    cm = COLRE.search(r["oemName"] or "")
    p = {"id": "%s__r%s" % (aid, r["ref"]), "ref": r["ref"], "partNo": r["partNo"], "oemName": r["oemName"], "oemNameSl": r.get("oemNameSl"), "qty": r["qty"],
         "applicability": r["appliesTo"], "componentOf": None, "colourVariant": (cm.group(1) if cm else None),
         "src": {"doc": cat, "pdfPage": r["pdfPage"]}, "fiche": fiche, "verified": False,
         "selfCheck": "ref/partNo/qty line re-matched on the cited page text (same extraction as the parser: a consistency check, not an independent verification)" if ok else "line not matched verbatim (check fiche image)",
         "confidence": ("high" if r.get("nameSplitConfident") else "medium"), "binding": None}
    if not r.get("nameSplitConfident"):
        p["note"] = "EN/SI name split uncertain in text extraction"
    a["parts"].append(p)
    pn_where[r["partNo"]].add(cat)

shared = {k: sorted(v) for k, v in pn_where.items() if len(v) > 1}
t50 = {r["partNo"] for r in rows if r["catalogue"] == "TOMOS-TWISTER50-KRD-2010"}
t125 = {r["partNo"] for r in rows if r["catalogue"] == "TOMOS-TWISTER125-KRD-2010"}
n125 = {r["partNo"] for r in rows if r["catalogue"] == "TOMOS-NITRO125-SPC-2010"}
PARTS = {"family": "misc_special", "bike": "Tomos Nitro 125 / Twister 50 / Twister 125 (2010-2016 scooter line)", "generatedBy": GEN, "compiled": TODAY,
         "catalogueSources": {k: DOCS[k] for k in FICHE},
         "partNumberConventions": {"format": "6-digit Tomos codes (2375xx Nitro 125 chassis/engine, 244xxx Twister); same physical part keeps its code across Twister 50/125.",
                                   "colour": "colour-specific body panels carry the colour list in brackets in the name (field colourVariant); no per-colour part numbers in these catalogues.",
                                   "fiche": "diagram and table share the page; 'fiche' points to the page render fiche/<model>/<model>-NN.jpg where NN = PDF page."},
         "coverage": {"nitro_50": "no catalogue found (Nitro 50 shares the chassis with Nitro 125 per the owner's manual; engine differs)",
                      "e_lite, mc_series, se_sm_125, tsr_50, racers, prototypes": "no parts catalogue found in public sources (tomos.si 2008 listed 'Katalog rezervnih delov - Tomos 125 (xls)' but it was not archived)"},
         "assemblies": list(asm.values()),
         "sharedPartNumbers": {"count": len(shared), "twister50_and_twister125": len(t50 & t125), "nitro125_and_twister": len(n125 & (t50 | t125)), "map": shared},
         "totals": {"assemblies": len(asm), "partRows": len(rows), "uniquePartNumbers": len(pn_where),
                    "byCatalogue": dict(collections.Counter(r["catalogue"] for r in rows)),
                    "byGroup": dict(collections.Counter(a["group"] for a in asm.values() for _ in a["parts"])),
                    "selfCheckMatched": selfok, "colourVariantRows": sum(1 for a in asm.values() for p in a["parts"] if p["colourVariant"])},
         "verification": {"status": "not independently verified", "method": "parsed from born-digital PDF text (pdftotext -layout) by _scripts/parse_catalogues.py; each row re-matched against its page text by build_outputs.py"}}
W("parts.json", PARTS)

# ---------------------------------------------------------------- sound + tuning
SND = "research/tomos/sounds/raw/misc_special/"
ST = {"compiled": TODAY, "generatedBy": GEN,
      "recordings": [
          {"slug": "commons-wws-tomos-colibri-special-d3", "member": "racer_colibri_special_d3_d5", "bike": "Tomos Colibri special D-3 (TMS collection)",
           "url": "https://commons.wikimedia.org/wiki/File:WWS_MotorcycleTOMOSColibrispecialD-3.ogg", "licence": "CC BY 4.0",
           "attribution": "Work With Sounds / Technical Museum of Slovenia, recorded by Dušan Oblak, 2014-12-18, CC BY 4.0", "format": "Ogg Vorbis 48 kHz stereo ~112 kbps, 83.4 s",
           "file": SND + "commons_WWS_MotorcycleTOMOSColibrispecialD-3.ogg", "realTomos": True},
          {"slug": "commons-wws-tomos-d7", "member": "racer_d6_d7_d9_dm", "bike": "Tomos D7 (TMS collection)", "url": "https://commons.wikimedia.org/wiki/File:WWS_MotorcycleTOMOSD7.ogg",
           "licence": "CC BY 4.0", "attribution": "Work With Sounds / Technical Museum of Slovenia, recorded by Dušan Oblak, 2014-12-18, CC BY 4.0", "format": "Ogg Vorbis 48 kHz stereo, 75.2 s",
           "file": SND + "commons_WWS_MotorcycleTOMOSD7.ogg", "realTomos": True},
          {"slug": "commons-wws-tomos-d9", "member": "racer_d6_d7_d9_dm", "bike": "Tomos D-9 (TMS collection)", "url": "https://commons.wikimedia.org/wiki/File:WWS_MotorcycleTOMOSD-9.ogg",
           "licence": "CC BY 4.0", "attribution": "Work With Sounds / Technical Museum of Slovenia, recorded by Boštjan Troha, 2014-03-18, CC BY 4.0", "format": "Ogg Vorbis 48 kHz stereo, 75.9 s",
           "file": SND + "commons_WWS_MotorcycleTOMOSD-9.ogg", "realTomos": True},
          {"slug": "fs-127592-derbi-gpr50-metrakit", "member": "racer_* (proxy: 50 cc 2T race kit)", "bike": "Derbi GPR 50 Racing with Metrakit Pro race kit (proxy)", "url": "https://freesound.org/s/127592/",
           "licence": "CC0", "attribution": "ahnoj, 'moped-start-go-return-stop.WAV' (freesound.org/s/127592/), CC0", "format": "HQ preview mp3, 67.6 s", "file": SND + "fs_127592_127592_2321845-hq.mp3", "realTomos": False},
          {"slug": "fs-591372-aprilia-sr50-start", "member": "tsr_50 / whizzrd_50 (proxy: 50 cc 2T scooter)", "bike": "Aprilia SR-50 starting (proxy)", "url": "https://freesound.org/s/591372/",
           "licence": "CC0", "attribution": "dif1891, 'Aprilla SR-50 ( scooter sound )' (freesound.org/s/591372/), CC0", "format": "HQ preview mp3, 12.4 s", "file": SND + "fs_591372_591372_13278369-hq.mp3", "realTomos": False},
          {"slug": "fs-97159-cpi-aragon-125-4t", "member": "nitro_twister 125 (proxy: 125 cc 4T CVT scooter)", "bike": "CPI Aragon 125 4-stroke scooter fast start and acceleration (proxy)",
           "url": "https://freesound.org/s/97159/", "licence": "CC BY 3.0", "attribution": "loljames, 'CPI Scooter Fast Start and acceleration.wav' (freesound.org/s/97159/), CC BY 3.0",
           "format": "HQ preview mp3, 9.0 s", "file": SND + "fs_97159_97159_1202376-hq.mp3", "realTomos": False},
          {"slug": "fs-705810-scooter-50-night", "member": "nitro_twister 50 / tsr_50 (proxy, pass-by)", "bike": "50 cc scooter, suburban night NL (proxy; make not stated)", "url": "https://freesound.org/s/705810/",
           "licence": "CC BY 4.0", "attribution": "klankbeeld, 'scooter 50cc suburban night NL 2 .07AM 230821_0615' (freesound.org/s/705810/), CC BY 4.0", "format": "HQ preview mp3, 56.4 s",
           "file": SND + "fs_705810_705810_1648170-hq.mp3", "realTomos": False},
          {"slug": "fs-622408-scooter-50-street", "member": "nitro_twister 50 / tsr_50 (proxy, street)", "bike": "slow 50 cc scooter street (proxy)", "url": "https://freesound.org/s/622408/",
           "licence": "CC BY 4.0", "attribution": "klankbeeld, 'slow 50c scooter street 200420_0157.wav' (freesound.org/s/622408/), CC BY 4.0", "format": "HQ preview mp3, 61.3 s",
           "file": SND + "fs_622408_622408_1648170-hq.mp3", "realTomos": False},
          {"slug": "fs-587511-electric-scooter-loop", "member": "e_lite (proxy; may be a kick e-scooter)", "bike": "electric scooter motor loop (proxy)", "url": "https://freesound.org/s/587511/",
           "licence": "CC0", "attribution": "pkri, 'Electric Scooter Loop.WAV' (freesound.org/s/587511/), CC0", "format": "HQ preview mp3, 17.4 s", "file": SND + "fs_587511_587511_2798390-hq.mp3", "realTomos": False}],
      "candidatesNotDownloaded": [
          {"url": "https://freesound.org/s/697379/", "what": "IENBA 'Electric Scooter' free wheel spin, CC0, 19 s", "why": "probably a kick e-scooter"},
          {"url": "https://freesound.org/s/553396/", "what": "klankbeeld 'motocross ambience NL160522_03', CC BY 4.0, 36.5 s", "why": "adult MX ambience; weak proxy for MC series"}],
      "linksOnly": [{"note": "No YouTube/social clips were curated for this family. Search terms that should work: 'Tomos D6 sound', 'Tomos DMGP', 'Tomos Colibri D3 Grom', 'Tomos MC50 Senior', 'Tomos SM 125 Replica', 'Tomos E-lite', 'Tomos Nitro 50', 'Tomos Twister 125'. Links only, never download."}],
      "soundRelevantFacts": [
          "Nitro 50: 4T 49.5 cm3, CR 11.8, 2.1 kW/7500; Twister 50 idle 2100±100 rpm, Twister 125 idle 1800±100 rpm (OM p.54-55).",
          "E-lite: brushless DC 48 V 1350 W, single-speed automatic + reverse: motor whine plus belt/gear noise only.",
          "MC50: A35 2-stroke 38x43, Dell'Orto 14-12P, 2-speed automatic; MC50 Senior X PHVA14 2.3 kW/7000; MC80 VM15SC 3.2 kW/6000.",
          "SE/SM 125: Yamaha YBR 125-based 4T single, 8 kW/8000; Replica Cup has a homologated Akrapovič exhaust as standard.",
          "Racers: D3 5 HP/8000, D5 8 HP/12000, D7 9.5 HP/12000 (7 speed), D9 11 HP/14000 (9 speed), D6 12-14 HP/13200-14000, DM GP 18 HP/15500 (TMS Table 6)."],
      "tuning": {
          "note": "Only factory-documented options were found for this family. No aftermarket kit was verified for the Nitro/Twister engines because the engine supplier is not documented.",
          "factory": [
              {"brand": "Akrapovič", "item": "exhaust for SE 125 F / SM 125 F (standard on SM 125 Replica Cup)", "price": "299.00 EUR incl. VAT (2008)", "src": src("SI-WEB-SM125F-2008"), "verified": True},
              {"brand": "Tomos", "item": "MC50 Senior X: higher-output variant, Dell'Orto PHVA14, 2.3 kW/7000 (vs 1.6 kW/5750)", "src": src(SI5, 10), "verified": True},
              {"brand": "Tomos", "item": "SM 125 Replica Cup: floating 315 mm disc, 120/70-17 + 150/60-17, Akrapovič (Tomos Cup 2005-06, Supermoto 125 2007 spec)", "price": "3,995 EUR (2008)", "src": src("SI-WEB-SM125RC-2008"), "verified": True}],
          "inferences_unverified": [
              "Nitro/Twister 50 4T CVT (49.5 cm3, CR 11.8-12.6, 120/70-12 or 90/80-16) and 125 versions look like the common Chinese 139QMB / 152QMI-157QMJ (GY6-type) families; big-bore kits for those would then fit, but no source confirms the engine type - do not rely on it.",
              "SE/SM 125 engine named 'Yamaha YBR 125 E' (SI-OFFROAD-2005 p.5); YBR125 tuning parts would then apply, but fitment to the Tomos installation is unverified.",
              "MC series uses the A35 bottom end (US-OFFROAD-2003): see research/tomos/automatic_a3/sound-tuning.json for A35 cylinder kits (fitment to the MC frame/exhaust unverified)."]}}
W("sound-tuning.json", ST)

print("dimensions", len(DIM), "service rows", SD["totals"]["rows"], "assemblies", len(asm), "rows", len(rows), "selfOK", selfok, "shared", len(shared), "t50&t125", len(t50 & t125), "n125&tw", len(n125 & (t50 | t125)))
