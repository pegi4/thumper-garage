#!/usr/bin/env python3
"""Build research/tomos/lineup.json (Tomos two-wheeler lineup + families).

Written by the `tomos-lineup` research task, 2026-12-17. Hand-transcribed data only;
this script never reads files under raw/. Run: python3 -I build_lineup.py
Every fact: {k, v, unit, src, loc, quote, tag, verified}. tag uses the research vocabulary
(oem-brochure = factory brochure or factory web page; secondary = museum book, wiki, club,
dealer, database). verified=true only when the value was read by this task in a factory
document (brochure / factory web page) or in the Technical Museum of Slovenia book, which
cites factory production data.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "lineup.json")

WB = "https://web.archive.org/web/"
DL = "https://www.dlib.si/details/"

SOURCES = {
    # ---- factory web pages (archived) ----
    "tomos_si_archive_2004": dict(
        title="Tomos d.o.o. website: 'Arhiv Tomosovih mopedov' (all models 1954-1999, basic tech data)",
        url="http://www.tomos.si/arhivTomosovihMopedov.asp",
        archive=WB + "20040625130621/http://www.tomos.si:80/arhivTomosovihMopedov.asp",
        local="raw/wayback/tomos.si_arhivTomosovihMopedov_2004.{html,txt}", nature="oem-brochure (factory website)",
        lang="sl", note="'(year)' = model years pictured, NOT a production span. Power as 'kW (KM)'. "
        "APN 4MS power line '4,4 (6) @ 8200' is a copy of the 15 SLC line (typo; dvotaktol and TMS give 1.8 kW)."),
    "tomos_si_archive_2017": dict(
        title="Tomos d.o.o. website: 'Arhiv vozil' (same list as 2004, 2016 site design)",
        url="http://www.tomos.si/arhiv-vozil/", archive=WB + "20170718151826/http://www.tomos.si:80/arhiv-vozil/",
        local="raw/wayback/tomos.si_arhiv-vozil_2017.{html,txt}", nature="oem-brochure (factory website)", lang="sl"),
    "tomos_si_home_2003": dict(title="tomos.si home page (news: Streetmate, Revival 2-seat, new MC series)",
        archive=WB + "20030525171924/http://www.tomos.si/", local="raw/wayback/tomos.si_home_2003.html",
        nature="oem-brochure (factory website)", lang="sl"),
    "tomos_si_home_2006": dict(title="tomos.si home page (news 2005: EICMA Street Soul, Hip Hop at Post Expo Paris)",
        archive=WB + "20060615033209/http://www.tomos.si/", local="raw/wayback/tomos.si_home_2006.html",
        nature="oem-brochure (factory website)", lang="sl"),
    "tomos_si_home_2009": dict(title="tomos.si home page model menu (capture 2009-02-26)",
        archive=WB + "20090226211929/http://www.tomos.si/", local="raw/wayback/tomos.si_home_2009.html",
        nature="oem-brochure (factory website)", lang="sl"),
    "tomos_si_home_2011": dict(title="tomos.si home page model menu (capture 2011-07-20)",
        archive=WB + "20110720073936/http://www.tomos.si/", local="raw/wayback/tomos.si_home_2011.html",
        nature="oem-brochure (factory website)", lang="sl"),
    "tomos_si_home_2012": dict(title="tomos.si home page model menu (capture 2012-05-21)",
        archive=WB + "20120521084325/http://www.tomos.si/", local="raw/wayback/tomos.si_home_2012.html",
        nature="oem-brochure (factory website)", lang="sl"),
    "tomos_si_home_2014": dict(title="tomos.si home page model menu (capture 2014-05-28)",
        archive=WB + "20140528204142/http://www.tomos.si/", local="raw/wayback/tomos.si_home_2014.html",
        nature="oem-brochure (factory website)", lang="sl"),
    "tomos_si_home_2016": dict(title="tomos.si home page model menu (capture 2016-06-08)",
        archive=WB + "20160608115007/http://www.tomos.si/", local="raw/wayback/tomos.si_home_2016.html",
        nature="oem-brochure (factory website)", lang="sl"),
    "tomos_si_home_2018": dict(title="tomos.si home page model menu (capture 2018-07-26)",
        archive=WB + "20180726094512/http://www.tomos.si/", local="raw/wayback/tomos.si_home_2018.html",
        nature="oem-brochure (factory website)", lang="sl"),
    "tomos_si_models_2012": dict(
        title="tomos.si model pages with 'Tehnični podatki' (Alpino 45, Flexer 25 SM, Youngst'r Full, Racing 25, "
        "Revival TS 45, Streetmate 45, Classic XL 25, Funsport'R 25, E-lite; Racing TT 25 2013; Funtastic 25 2013; "
        "Standard 25 2015; Hip Hop (IT site) 2014; Alpino 2018)",
        archive=WB + "20120421032504/http://www.tomos.si:80/modeli/moped/alpino-45 (and siblings, see LINEUP.md)",
        local="raw/wayback/models/*.{html,txt}", nature="oem-brochure (factory website)", lang="sl/it/en"),
    "tomos_nl_menu_2007": dict(title="tomos.nl model menu (Wayback capture nearest 2007-06)",
        archive=WB + "2007/http://www.tomos.nl/", local="raw/wayback/tomos.nl_home_2007.html",
        nature="oem-brochure (importer website, Tomos Nederland)", lang="nl"),
    "tomos_nl_menu_2010": dict(title="tomos.nl model menu (Wayback capture nearest 2010-06)",
        archive=WB + "2010/http://www.tomos.nl/", local="raw/wayback/tomos.nl_home_2010.html",
        nature="oem-brochure (importer website)", lang="nl"),
    "tomos_nl_menu_2013": dict(title="tomos.nl model menu (Wayback capture nearest 2013-06)",
        archive=WB + "2013/http://www.tomos.nl/", local="raw/wayback/tomos.nl_home_2013.html",
        nature="oem-brochure (importer website)", lang="nl"),
    "tomos_nl_menu_2016": dict(title="tomos.nl model list 'Modellen' (capture 2016-10-27)",
        archive=WB + "20161027155200/http://tomos.nl/nl/modellen", local="raw/wayback/tomos.nl_modellen_2016.html",
        nature="oem-brochure (importer website)", lang="nl"),
    "tomos_nl_youngstr_2007": dict(title="tomos.nl Youngst'R model page (spec + price)",
        archive=WB + "2007/http://www.tomos.nl/pages/model/youngstr", local="raw/wayback/tomos.nl_youngstr_2007.html",
        nature="oem-brochure (importer website)", lang="nl"),
    # ---- museum / library ----
    "tms_brovinsky_2015": dict(
        title="Boris Brovinsky, 'Motorcycles from Koper: an overview of the development of the Slovenian motorcycle "
        "industry', permanent exhibition of the Technical Museum of Slovenia (TMS), Ljubljana 2015, ISBN 978-961-6464-45-1",
        url="http://www.tms.si/fck_files/file/Motorcycles_from_Koper.pdf", archive=DL + "URN:NBN:SI:DOC-8N2BUC8S",
        local="raw/dlib/brovinsky-2015-motorcycles-from-koper.{pdf,text}; normalised raw/dlib/brovinsky.txt",
        nature="secondary (national museum; text pp.1-58, Appendix of Tables pp.64ff cite Tomos production data and brochures)",
        lang="en"),
    "kok_apn6_1986": dict(title="Tomos APN 6 leaflet, code T-01-038-SL, Gorenjski tisk Kranj 1986 (Osrednja knjižnica Koper collection)",
        archive=DL + "URN:NBN:SI:IMG-TRJJISDI", local="raw/dlib/items/IMG-TRJJISDI.txt (OCR text only)",
        nature="oem-brochure", lang="sl"),
    "kok_apn4m_ms": dict(title="Tomos APN 4 M / APN 4 MS leaflet with 'Motor APN 4 M, 4 MS' tech table (c.1981)",
        archive=DL + "URN:NBN:SI:IMG-MN9BGCRL", local="raw/dlib/items/IMG-MN9BGCRL.txt (OCR)", nature="oem-brochure", lang="sl"),
    "kok_range_1976": dict(title="Tomos range brochure 1976 (APN 4, Automatic NT, 14 TLS, 14 TLC, 15 SL, Cross 50, 90 Electronic, Tricikel)",
        archive=DL + "URN:NBN:SI:IMG-0MZHJFCF", local="raw/dlib/URN_NBN_SI_IMG-0MZHJFCF_tomos-1976.pdf (4 pp) + items/IMG-0MZHJFCF.txt",
        nature="oem-brochure", lang="sh/sl"),
    "kok_colibri_giugiaro": dict(title="Tomos COLIBRI leaflet ('Giugiaro design', reed valve, 2-speed automatic), late 1980s",
        archive=DL + "URN:NBN:SI:IMG-EPZCKUKE", local="raw/dlib/items/IMG-EPZCKUKE.txt (OCR)", nature="oem-brochure", lang="sl"),
    "kok_a3_nl": dict(title="Tomos snorfiets A3 DG 'Disco' / A3 B leaflet (Dutch market)",
        archive=DL + "URN:NBN:SI:IMG-ARV7CDV6", local="raw/dlib/items/IMG-ARV7CDV6.txt (OCR)", nature="oem-brochure", lang="nl"),
    "kok_a3_1984_87": dict(title="Tomos Automatic leaflets 1984-1987: A3 M, A3 MS, A3 ML (EN/NL), A3 GB/BS/BK/AR/AL and A3 S/N (IT)",
        archive=DL + "URN:NBN:SI:IMG-NDHROROQ ; IMG-PMBP4IWB ; IMG-16W0GYAI ; IMG-SIPK2BWW ; IMG-OARWCZET ; IMG-2F0YMPIT ; IMG-5BETKIIO ; IMG-RKFMUU9N ; IMG-HVEFETHT",
        local="raw/dlib/items/IMG-*.txt (OCR)", nature="oem-brochure", lang="en/nl/it/sl"),
    "kok_bt50_1985": dict(title="Tomos BT 50 leaflet 1985", archive=DL + "URN:NBN:SI:IMG-FLKE8JYG",
        local="raw/dlib/items/IMG-FLKE8JYG.txt (OCR)", nature="oem-brochure", lang="sl"),
    "kok_bt50_atx_1988": dict(title="Tomos BT 50, BT 50 S, ATX 50 C leaflet 1988", archive=DL + "URN:NBN:SI:IMG-WXYNCRAW",
        local="raw/dlib/items/IMG-WXYNCRAW.txt (OCR)", nature="oem-brochure", lang="sl"),
    "kok_cross50_1973": dict(title="Tomos Cross 50 Junior leaflet (1973/74)", archive=DL + "URN:NBN:SI:IMG-MJEO4GJE",
        local="raw/dlib/items/IMG-MJEO4GJE.txt (OCR)", nature="oem-brochure", lang="sh"),
    "kok_cross50_1978": dict(title="Tomos Cross 50 Junior / Senior brochure 1978", archive=DL + "URN:NBN:SI:IMG-DXZFWZHH",
        local="raw/dlib/items/IMG-DXZFWZHH.txt (OCR)", nature="oem-brochure", lang="sl/sh"),
    "kok_14tl_1980": dict(title="Tomos 14 TL brochure 1980", archive=DL + "URN:NBN:SI:IMG-VCL7IJQH",
        local="raw/dlib/items/IMG-VCL7IJQH.txt (OCR)", nature="oem-brochure", lang="sl"),
    "kok_ptt77_1977": dict(title="Tomos PTT '77 leaflet 1977", archive=DL + "URN:NBN:SI:IMG-X3F9TXED",
        local="raw/dlib/items/IMG-X3F9TXED.txt (OCR)", nature="oem-brochure", lang="sh"),
    "nuk_poster": dict(title="'TOMOS plakat z modeli koles in motorjev' (NUK, digitised 2021; not downloaded)",
        archive=DL + "URN:NBN:SI:IMG-EDGTXJNA", nature="oem-brochure (poster)", lang="sl"),
    # ---- club / wiki / dealer / database ----
    "dvotaktol_archive": dict(title="Oldtimer klub Dvotaktol: 'Tomos arhiv vozil' (copy of the factory archive with links to catalogues)",
        url="https://www.dvotaktol.com/tomos-arhiv-vozil?dept_id=1", nature="secondary (club)", lang="sl",
        note="Same data as tomos_si_archive_2004 but APN 4MS power corrected to 1,8 (2,5) @5000."),
    "dvotaktol_catalogues": dict(title="Oldtimer klub Dvotaktol: 'Tomos katalogi' (parts catalogues, manuals, leaflets, posters)",
        url="https://www.dvotaktol.com/tomos-katalogi", nature="manual-archive (club)", lang="sl"),
    "slwiki_tomos": dict(title="Slovenian Wikipedia: Tomos", url="https://sl.wikipedia.org/wiki/Tomos", nature="secondary", lang="sl"),
    "slwiki_apn6": dict(title="Slovenian Wikipedia: Tomos APN 6", url="https://sl.wikipedia.org/wiki/Tomos_APN_6", nature="secondary", lang="sl"),
    "slwiki_apn4": dict(title="Slovenian Wikipedia: Tomos APN 4", url="https://sl.wikipedia.org/wiki/Tomos_APN_4", nature="secondary", lang="sl"),
    "slwiki_ctx80": dict(title="Slovenian Wikipedia: Tomos CTX 80 (tagged for cleanup)", url="https://sl.wikipedia.org/wiki/Tomos_CTX_80", nature="secondary", lang="sl"),
    "enwiki_tomos": dict(title="English Wikipedia: Tomos", url="https://en.wikipedia.org/wiki/Tomos", nature="secondary", lang="en"),
    "myrons_vin": dict(title="Myron's Mopeds: Tomos VIN / model-code table (US models 1975-2018)",
        url="https://www.myronsmopeds.com/2018/01/tomos-vehicle-identification-numbers/", nature="secondary (US dealer)", lang="en"),
    "puch66_history": dict(title="Puch66 (Puch en Tomos Club Hollands Midden): 'Geschiedenis Tomos'",
        url="https://www.puch66.nl/artikelen/geschiedenis-tomos/", nature="secondary (club)", lang="nl"),
    "puch66_frameno": dict(title="Puch66: Tomos framenummers / bouwjaar", url="https://www.puch66.nl/tomos-framenummers-bouwjaar-model/",
        nature="secondary (club)", lang="nl"),
    "vintagemoped_frameno": dict(title="Puch66-Utrecht list 'Tomos Frame- en Motornummers' incl. NL type-approval numbers (via vintagemoped.nl)",
        url="http://www.vintagemoped.nl/tomos/frameno2.htm", local="(read in scratch, not kept)", nature="secondary (club)", lang="nl"),
    "bikez_models": dict(title="bikez.com Tomos model overview", url="https://bikez.com/models/tomos_models.php",
        nature="secondary (database; low reliability)", lang="en"),
    "tomosmotorji": dict(title="tomosmotorji.weebly.com (fan site; APN 4, APN 6, APN 7, Electronic 90, 15 SLC, 14 M pages)",
        url="https://tomosmotorji.weebly.com/apn-6.html", nature="secondary (fan site)", lang="sl"),
    "tomoshop_a35_a52": dict(title="tomoshop.nl parts listings: 'Tomos A35 / A52' engine parts and model fitment",
        url="https://tomoshop.nl/en-gb/crankcase-tomos-a35-a52-with-large-ports-nos.html", nature="aftermarket-spec (dealer)", lang="en/nl"),
    "tomosforum_youngstr": dict(title="tomosforum.nl thread 'Youngster of Funtastic en welk blok?' (post by 'ief', 2017-05-09)",
        url="https://www.tomosforum.nl/forum/viewtopic.php?t=24988", nature="owner-forum", lang="nl"),
    "motorradundreisen_apn6": dict(title="motorradundreisen.de Tomos APN 6 Datenblatt (UNRELIABLE: generated-looking text, "
        "contradicts factory data: '2-speed', '1975', '17 inch')", url="https://www.motorradundreisen.de/motorraddatenbank/tomos/apn-6-24357.html",
        nature="secondary (database; rejected)", lang="de"),
    "bikez_se_sm125": dict(title="bikez.com / motorcycledb.com Tomos SE 125 F, SM 125 F, SM 125 Replica Cup 2007-08",
        url="https://bikez.com/motorcycles/tomos_sm_125_replica_cup_2007.php", nature="secondary (database)", lang="en"),
    "bikez_mc50": dict(title="bikez.com Tomos MC 50 Junior / Senior / Senior Pro 2005",
        url="https://bikez.com/motorcycles/tomos_mc_50_senior_pro_2005.php", nature="secondary (database)", lang="en"),
}


def F(k, v, src, quote, loc="", unit="", tag=None, verified=None):
    s = SOURCES[src]
    if tag is None:
        tag = "oem-brochure" if s["nature"].startswith("oem-brochure") else "secondary"
    if verified is None:
        verified = tag == "oem-brochure" or src == "tms_brovinsky_2015"
    d = {"k": k, "v": v}
    if unit:
        d["unit"] = unit
    d.update({"src": src, "loc": loc, "quote": quote, "tag": tag, "verified": verified})
    return d


ENTRIES = []


def E(id, name, family, category, years, markets, eng, notes, facts=(), aka=(), status="production",
      confidence="medium", year_evidence=(), sources=None):
    srcs = sources or sorted({f["src"] for f in list(facts) + list(year_evidence)})
    ENTRIES.append({
        "id": id, "name": name, "aka": list(aka), "years": years, "markets": markets,
        "engine": eng, "family": family, "category": category, "status": status,
        "notes": notes, "confidence": confidence,
        "yearEvidence": list(year_evidence), "facts": list(facts), "sources": srcs,
    })


def ENG(type, cc, gears, cooling, shift=None, bore_stroke=None, intake=None, designation=None):
    d = {"type": type, "cc": cc, "gears": gears, "cooling": cooling}
    if shift:
        d["shift"] = shift
    if bore_stroke:
        d["boreStroke_mm"] = bore_stroke
    if intake:
        d["intake"] = intake
    if designation:
        d["designation"] = designation
    return d


A = "tomos_si_archive_2004"
T = "tms_brovinsky_2015"
R76 = "kok_range_1976"
NG = "2T single, Tomos 'new generation' engine (in-house, 1969-)"
PU = "2T single, Puch MS 50 / VS 50 licence engine"
AUTO = "2T single, Tomos Automatic (A3 family) with 2-speed automatic (two centrifugal clutches)"

# =====================================================================================
# FAMILY apn: APN / A-ON / Alpino / Hip Hop, 4-speed foot-shift mopeds, pressed-steel frame
# =====================================================================================
E("colibri_a_on", "Tomos Colibri A-ON", "apn", "moped", "1972", ["YU"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43]),
  "First 'cycle with auxiliary motor' with the new-generation Tomos engine; created so 50 cc mopeds avoided the 1968 "
  "category-A licence. Direct ancestor of the APN range (TMS: 'their eventual successors (the APN range)').",
  facts=[F("vmax", 48, A, "Colibri A-ON (1972) Max hitrost/ prestave 48 km/h, nožne-4", "A-ON entry", "km/h"),
         F("power", "1,6 (2,2)", A, "Moč motorja 1,6 (2,2)", "A-ON entry", "kW (KM)"),
         F("mass_dry", 55, A, "Masa 55 kg (brez goriva)", "A-ON entry", "kg"),
         F("power_alt", "2.25 KM", T, "Colibri A-ON ... Engine output 2.25 KM", "Appendix Table 4", ""),
         F("tyres", "18\" x 2.5\"", T, "Tyre size 18\" x 2.5\"", "Appendix Table 4")],
  year_evidence=[F("year", 1972, T, "Colibri A-ON ... Year 1972", "Appendix Table 4")], confidence="high")

E("apn_4", "Tomos APN 4", "apn", "moped", "1973-1981 (variants to c.1984)", ["YU"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43]),
  "Pedal-start 'cycle with motor'; pressed-steel frame of Puch MS 50 lineage (TMS: 'the last to resemble the Puch MS 50', sl.wiki). "
  "Variants listed separately: 4 H, 4 K/KS, 4 M/MS. sl.wiki gives the whole series as 1970-1984; the TMS table gives model years "
  "1973, 1975, (1976), 1981. Tuned 'primorska štirka' folklore (sl.wiki: 75 km/h).",
  aka=["APN-4", "Colibri APN 4 (parts-catalogue title)"],
  facts=[F("power", "1.84 kW / 2.5 KM / 5000", T, "Tomos APN 4 ... 1.84 kW 2.5 KM/5000", "Appendix Table 4", ""),
         F("vmax", 48, T, "Maximum speed (km/h) 48 48 48", "Appendix Table 4", "km/h"),
         F("mass_dry", 55, T, "APN 4: 55 (dry weight)", "Appendix Table 4", "kg"),
         F("tank", 5.5, T, "APN 4 – pedals/ fuel tank 5.5 l", "Appendix Table 4", "l"),
         F("tyres", "18\" x 2.5\"", T, "Tyre size 18\" x 2.5\"", "Appendix Table 4"),
         F("power_archive", "1,8 (2,5) @ 5000", A, "Tomos APN 4/4H (1973, 1975, 1976, 1975) ... 1,8 (2,5)@ 5000 /min-1", "APN 4/4H entry", "kW (KM)"),
         F("compression_ratio", "6,5 : 1", R76, "TOMOS APN 4 ... Prečnik cilindra 38 mm, hod klipa 43 mm, radna zapremina 49 ccm, stepen kompresije 6,5 : 1, maksimalna snaga motora 2,5 KS kod 5000 obrt./min, maksimalna brzina 48 km/h", "APN 4 text (OCR)")],
  year_evidence=[F("years", "1973, 1975, (1976), 1981", T, "APN 4: 1973, 1975, (1976), 1981", "Appendix Table 4"),
                 F("years_series", "1970-1984", "slwiki_apn4", "v več različicah so motocikle serije APN 4 izdelovali med letoma 1970–1984", "lead")],
  confidence="high")

E("apn_4h", "Tomos APN 4 H ('Hippie')", "apn", "moped", "1975 (archive also 1973, 1976)", ["YU"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43]),
  "Youth-market dress-up of the APN 4: high-rise handlebar, mirrors, seat with backrest, plastic panniers, chromed front mudguard and tank.",
  aka=["APN 4/4H", "APN-4 H"],
  facts=[F("mass_dry", 62, T, "APN 4 H: 62 (dry weight)", "Appendix Table 4", "kg"),
         F("equipment", "high-rise handlebar, rear-view mirrors, luggage carrier with plastic pannier, single seat with backrest, front mudguard and fuel tank are chromed",
           T, "APN 4 H – pedals / fuel tank 5.5 l, high-rise handlebar, rear-view mirrors ... chromed", "Appendix Table 4")],
  year_evidence=[F("year", 1975, T, "APN 4 H: 1975", "Appendix Table 4")], confidence="high")

E("apn_4k_ks", "Tomos APN 4 K / APN 4 KS", "apn", "moped", "1977", ["YU"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43]),
  "Kick-start versions of the APN 4 (K = monochrome, horn; KS = two-colour, leg shield, footrests, optional panniers).",
  facts=[F("power", "1,8 (2,5) @ 5000", A, "Tomos APN 4K/4KS (1977) ... 1,8 (2,5)@ 5000 /min-1", "APN 4K/4KS entry", "kW (KM)"),
         F("mass", "~62", A, "Masa ~ 62 kg", "APN 4K/4KS entry", "kg")],
  year_evidence=[F("year", 1977, T, "APN 4 K in KS: 1977", "Appendix Table 4")], confidence="high")

E("apn_4m_ms", "Tomos APN 4 M / APN 4 MS", "apn", "moped", "1981", ["YU"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43]),
  "Last APN 4 generation (immediate predecessor of the APN 6; TMS: 'Tomos APN 6 is the successor of Tomos APN 4M'). "
  "Leaflet tech table is the best primary APN-engine data found so far (CR 6.5:1, torque, suspension travel).",
  aka=["APN-4MS"],
  facts=[F("compression_ratio", "6,5 : 1", "kok_apn4m_ms", "Kompresijsko razmerje: ... 6,5 :1", "tech table"),
         F("power", "1,84 kW pri 5000 min-1", "kok_apn4m_ms", "Moč motorja: ... 1,84 kW pri 5000 min\"1", "tech table"),
         F("torque", "4,02 (N·m, printed 'J') pri 3500 min-1", "kok_apn4m_ms", "Navor: ... 4,02 J pri 3500 min\"1", "tech table"),
         F("vmax", 48, "kok_apn4m_ms", "Največja hitrost: ... 48 km/h", "tech table", "km/h"),
         F("tank", 5.4, "kok_apn4m_ms", "Rezervoar: ... 5,4 I z rezervo", "tech table", "l"),
         F("fork_travel", 65, "kok_apn4m_ms", "Hod prednjih vilic: ... 65 mm", "tech table", "mm"),
         F("shock_travel", 60, "kok_apn4m_ms", "Hod zadnjih blažilcev: ... 60 mm", "tech table", "mm"),
         F("ignition", "magnetni vžigalnik 6 V 17 W; svečka BOSNA F 70", "kok_apn4m_ms", "Vžig — magnetni vžigalnik ... 6 V 17 W BOSNA F 70", "tech table"),
         F("length", 1810, "kok_apn4m_ms", "Celotna dolžina vozila: ... 1810 mm", "tech table", "mm"),
         F("mass_dry", "55 (4 M) / 61 (4 MS)", "kok_apn4m_ms", "55 kg (APN 4 M), 61 kg (APN 4 MS)", "tech table", "kg"),
         F("fuel_mix", "1:25 (4 %), 86-octane", "kok_apn4m_ms", "v razmerju 1 :25 (4 %)", "tech table")],
  year_evidence=[F("year", 1981, A, "Tomos APN 4MS (1981)", "APN 4MS entry"),
                 F("year_tms", 1981, T, "APN 4: 1973, 1975, (1976), 1981", "Appendix Table 4")], confidence="high")

E("apn_6", "Tomos APN 6", "apn", "moped", "1981-1987", ["YU", "NL"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43], intake="piston-port (to verify)"),
  "FLAGSHIP. First product of the modernised 1980s range (en.wiki). New frame, seat, front mudguard, 4 l tank vs APN 4 M (TMS). "
  "1986 leaflet T-01-038-SL gives the full spec block. Carburettor: Bing 12 on early, Dell'Orto 14-12 on later bikes (sl.wiki, unverified). "
  "Compression: factory leaflet 6,5:1 vs sl.wiki 5.5:1 (use the leaflet).",
  aka=["APN-6", "APN6"],
  facts=[F("power", "1,85 kW pri 5000 min-1", "kok_apn6_1986", "Moč motorja ... 1,85 kW pri 5000 min", "tech table"),
         F("compression_ratio", "6,5 : 1", "kok_apn6_1986", "Kompresijsko razmerje ... 6,5 : 1", "tech table"),
         F("torque", "4,02 (N·m, printed 'J') pri 3500 min-1", "kok_apn6_1986", "4,02 J pri 3500 min-1", "tech table"),
         F("vmax", 48, "kok_apn6_1986", "Največja hitrost ... 48 km/h", "tech table", "km/h"),
         F("fuel_consumption", 2.2, "kok_apn6_1986", "Poraba goriva ... 2,2 1/100 km", "tech table", "l/100 km"),
         F("tank", 4, "kok_apn6_1986", "Rezervoar za gorivo ... 4 I z rezervo", "tech table", "l"),
         F("tyre_pressure", "1,7 / 2,2", "kok_apn6_1986", "Tlak v prednji zračnici ... 1,7 bar 2,2 bar", "tech table", "bar"),
         F("tyres", "18\" x 2,50\" front and rear", "kok_apn6_1986", "Dimenzije gum: spredaj zadaj ... 18\" X 2,50\" 18\" X 2,50\"", "tech table"),
         F("length", 1820, "kok_apn6_1986", "Celotna dolžina vozila ... 1820 mm", "tech table", "mm"),
         F("mass_dry", 55, "kok_apn6_1986", "Teža vozila brez goriva ... 55 kg", "tech table", "kg"),
         F("payload", 150, "kok_apn6_1986", "Nosilnost ... 150 kg", "tech table", "kg"),
         F("engine_desc", "enovaljni, dvotaktni, zračno hlajen z ventilatorjem; štiristopenjski menjalnik", "kok_apn6_1986",
           "Motor enovaljni, dvotaktni, zračno hlajen z ventilatorjem", "tech table"),
         F("ignition", "magneto 12V / 50W", T, "Tomos APN 6 ... Ignition magneto, 12V / 50W", "Appendix Table 4"),
         F("carburettor", "Bing 12 (older) / Dell'Orto 14-12 (newer)", "slwiki_apn6",
           "Starejši modeli delujejo s uplinjačem Bing 12, novejši pa s Dell'ortom 14-12", "infobox", tag="secondary", verified=False),
         F("compression_ratio_alt", "5.5:1", "slwiki_apn6", "Kompresijsko razmerje 5.5:1", "infobox", tag="secondary", verified=False)],
  year_evidence=[F("years", "1981-1987", "slwiki_apn6", "Model APN 6 so izdelovali od leta 1981 do 1987", "lead"),
                 F("intro", 1981, "enwiki_tomos", "APN 6 which was introduced in 1981", "History"),
                 F("model_years", "1986, 1989", T, "APN 6 1986, 1989", "Appendix Table 4"),
                 F("leaflet", 1986, "kok_apn6_1986", "T-01-038-SL EP TOMOS TK GORENJSKI TISK, KRANJ 1986", "imprint")],
  confidence="high")

E("apn_6_nl", "Tomos APN-6 (Dutch version)", "apn", "moped", "1981-", ["NL"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43]),
  "Dutch-market APN-6 differs from the Slovenian bike in bottom bracket/pedal crank and tank ('trapas, tank') - puch66. "
  "Built/assembled for Tomos Nederland (Epe). Exact differences and type-approval number still to find.",
  facts=[F("differences", "trapas, tank", "puch66_history", "Verschillen met de Sloveense versie (trapas, tank)", "APN-6 paragraph", tag="secondary", verified=False)],
  year_evidence=[F("year", 1981, "puch66_history", "APN-6 | 1981 | Nederlandse versie", "model table", tag="secondary", verified=False)],
  confidence="medium")

E("apn_6s", "Tomos APN 6S", "apn", "moped", "1988-2012", ["YU", "SI", "export"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43]),
  "S version: rear-view mirror, stitched seat, new front forks and rear suspension, improved frame and swing-arm, square headlight "
  "(model 1996: 5.8 l tank, 17\" wheels 2.25/2.75). Exhibited by Tomos at Post Expo Paris 2005 together with Flexer and Hip Hop.",
  aka=["APN-6S", "APN 6 S"],
  facts=[F("power", "1.85 kW / 2.5 KM / 5000", T, "Tomos APN 6S ... 1.85 kW 2.5 KM/5000", "Appendix Table 4"),
         F("tyres_1996_98", "front 2.25\" x 17\"; rear 2.75\" x 17\"", T, "APN 6S, model 1996, 1998: front 2.25\" x 17\"; rear 2.75\" x 17\"", "Appendix Table 4"),
         F("vmax", 49, A, "Tomos APN 6S (1987, 1996) Max hitrost/ prestave 49 km/h, nožne-4", "APN 6S entry", "km/h"),
         F("mass_dry", 55, A, "Masa 55 kg (brez goriva)", "APN 6S entry", "kg"),
         F("tank_1996", 5.8, T, "square headlight (model 1996, 5.8-litre fuel tank)", "Appendix Table 4 notes", "l")],
  year_evidence=[F("years", "1988-2012", "slwiki_apn6", "različico APN 6S pa od leta 1988 do 2012", "lead", tag="secondary", verified=False),
                 F("model_years", "1987, 1996", A, "Tomos APN 6S (1987, 1996)", "APN 6S entry"),
                 F("expo_2005", 2005, "tomos_si_home_2006", "Razstavila je svoj najnovejši model Hip Hop ter že uveljavljena modela Flexer in APN 6.", "news 18.10.2005")],
  confidence="high")

E("apn_6_alpino_1988", "Tomos Alpino (APN 6 Alpino)", "apn", "moped", "1988", ["YU"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43]),
  "Differs from APN 6S by new mudguard design, headlight and 4 l tank (TMS). Owner's manual 'Navodilo za uporabo Tomos APN 6S Alpino' on dvotaktol.",
  aka=["APN 6 Alpino", "APN 6S Alpino"],
  facts=[F("vmax", 48, A, "Tomos Alpino (1988) Max hitrost/ prestave 48 km/h, nožne-4", "Alpino entry", "km/h"),
         F("power", "1,8 (2,5) @ 5000", A, "Moč motorja 1,8 (2,5)@ 5000 /min-1", "Alpino entry", "kW (KM)"),
         F("mass_dry", 55, A, "Masa 55 kg (brez goriva)", "Alpino entry", "kg"),
         F("tyres", "front 2,25\" x 17\"; rear 2.75\" x 17\"", T, "Tyre size ... front 2,25\" x 17\" ... rear 2.75\" x 17\"", "Appendix Table 4")],
  year_evidence=[F("year", 1988, T, "Alpino ... 1988", "Appendix Table 4")], confidence="high")

E("alpino_45", "Tomos Alpino / Alpino 45 (2000s)", "apn", "moped", "c.2006-2016 (listed on tomos.si 2009-2018)", ["SI", "EU"],
  ENG(NG + ", CDI", 49, 4, "air", "foot", [38, 43], designation="APN-type 4-speed"),
  "Late APN-6 derivative sold until the end ('Tomosov najbolj avanturistični model', limited series 2014). 2012 factory page: "
  "Dell'Orto PHVA 14, CDI, CR 10.0:1 (geometric? APN 6 leaflet says 6.5:1 - different measuring convention or later head). "
  "The 2018 page shows 'available only with an automatic generator' and copies automatic data - do not use the 2018 table.",
  aka=["Alpino 45", "APN 6 Alpino"],
  facts=[F("bore_stroke", "38.0 x 43.0", "tomos_si_models_2012", "Premer in hod 38.0mm x 43.0mm", "alpino-45 page", "mm"),
         F("compression_ratio", "10.0 : 1", "tomos_si_models_2012", "Kompresijsko razmerje 10.0 : 1", "alpino-45 page"),
         F("carburettor", "14mm Dell'Orto PHVA", "tomos_si_models_2012", "Uplinjač 14mm Dell’Orto PHVA", "alpino-45 page"),
         F("ignition", "CDI", "tomos_si_models_2012", "Vžigalnik CDI", "alpino-45 page"),
         F("gearbox", "4 stopenjski, nožno prestavljanje", "tomos_si_models_2012", "Menjalnik 4 stopenjski, nožno prestavljanje", "alpino-45 page"),
         F("vmax", 45, "tomos_si_models_2012", "Maksimalna hitrost 45 km/h", "alpino-45 page", "km/h"),
         F("tyres", "2.5-16'' / 2.75-16''", "tomos_si_models_2012", "Prednja pnevmatika 2.5-16’’ Zadnja pnevmatika 2.75-16’’", "alpino-45 page"),
         F("mass", 62, "tomos_si_models_2012", "Teža vozila 62 kg", "alpino-45 page", "kg"),
         F("tank", "4 l (0,5 l reserve)", "tomos_si_models_2012", "Prostornina rezervoarja goriva 4 l, od tega 0,5 l rezerva", "alpino-45 page")],
  year_evidence=[F("menu_2009", "ALPINO", "tomos_si_home_2009", "STREET LINIJA 50 CCM| ... ALPINO", "menu"),
                 F("menu_2016", "ALPINO 45", "tomos_si_home_2016", "ALPINO 45", "menu"),
                 F("menu_2018", "Alpino", "tomos_si_home_2018", "Mopedi | Flexer | Standard | Luxe | Sprint Sport | Quadro | Classic | Roadie | Racing TT | Funtastic | Alpino", "menu"),
                 F("bikez", "2006-2016", "bikez_models", "Tomos Alpino 2006-2016", "model list", tag="secondary", verified=False)],
  confidence="medium")

E("hip_hop", "Tomos Hip Hop (delivery / postal moped)", "apn", "moped", "2005-2017", ["SI", "IT", "postal fleets"],
  ENG(NG + ", CDI", 49, 4, "air", "foot", [38, 43]),
  "Delivery moped launched at Post Expo Paris, Oct 2005; listed under 'Dostavna vozila'. Engine data identical to Alpino 45 "
  "(38x43, CR 10:1, PHVA 14, CDI, 4-speed foot) - APN-type engine in a delivery chassis. Parts catalogue title 'Tomos A8-HIP HOP PTT'.",
  aka=["Hip Hop 45", "Hip-Hop", "A8 Hip Hop PTT"],
  facts=[F("gearbox", "4 stopenjski, nožno prestavljanje", "tomos_si_models_2012", "Menjalnik 4 stopenjski, nožno prestavljanje", "hip-hop page (IT site, SL table)"),
         F("bore_stroke", "38.0 x 43.0", "tomos_si_models_2012", "Premer in hod 38.0mm x 43.0mm", "hip-hop page", "mm"),
         F("tyres", "80/80-16'' / 90/80-16'' ali 2,75x16''", "tomos_si_models_2012", "Prednja pnevmatika 80/80-16'' Zadnja pnevmatika 90/80-16'' ali 2,75x16''", "hip-hop page"),
         F("mass", 80, "tomos_si_models_2012", "Teža vozila (brez goriva) 80kg", "hip-hop page", "kg"),
         F("tank", 5.5, "tomos_si_models_2012", "Prostornina rezervoarja goriva 5,5l", "hip-hop page", "l")],
  year_evidence=[F("launch", 2005, "tomos_si_home_2006", "Hip Hop na največjem sejmu poštne industrije ... Razstavila je svoj najnovejši model Hip Hop", "news 18.10.2005"),
                 F("bikez", "2006-2017", "bikez_models", "Tomos Hip Hop 2006-2017", "model list", tag="secondary", verified=False)],
  confidence="medium")

E("tricikel_1976", "Tomos Tricikel (cargo tricycle)", "apn", "moped", "1976", ["YU"],
  ENG(NG, 49, 4, "air, forced (fan)", "foot", [38, 43]),
  "THREE-WHEELER (cargo platform 1000x1000 mm, 150 kg load). Same 1.8 kW @5000 rating as APN 4 - APN-type engine. "
  "Out of scope for two-wheeler modelling but kept for completeness.",
  aka=["Tomos Tricycle"],
  facts=[F("power", "1.8 (2.4) / 5000", T, "Tomos Tricycle ... 1.8 (2.4) / 5000", "Appendix Table 3", "kW (KM)"),
         F("vmax", 40, A, "Tomos Tricikel (1976) ... 40 km/h, nožne-4", "Tricikel entry", "km/h"),
         F("mass", 100, T, "Weight (kg) ... 100", "Appendix Table 3", "kg"),
         F("tyres", "front 8\" x 3.5\"; rear 16\" x 2.75\"", T, "front: 8\" x 3.5\" rear: 16\" x 2.75\"", "Appendix Table 3"),
         F("compression_ratio", "8 : 1", R76, "TOMOS TRICIKEL ... stepen kompresije 8:1, maksimalna snaga motora 2,4 KS kod 5000 obrt./min, maksimalna brzina 40 km/h", "Tricikel text (OCR)")],
  year_evidence=[F("year", 1976, T, "Tomos Tricycle ... 1976", "Appendix Table 3")], confidence="high")

E("apn_7", "Tomos APN 7 (unverified)", "apn", "moped", "unknown", ["?"],
  ENG(NG, 49, 4, "air", "foot", [38, 43]),
  "Name appears only on a fan site menu and an sl.wiki reference list. Not in the factory archive or TMS tables. Verify before use.",
  status="unverified", confidence="low",
  facts=[F("exists", "menu item 'APN 7'", "tomosmotorji", "Other models listed in the site menu: APN 4, APN 7, Electronic 90, 15 SLC, 14 M", "menu", tag="secondary", verified=False)])

# =====================================================================================
# FAMILY automatic_a3: Tomos Automatic / A3 / A35 era 1968-2006
# =====================================================================================
E("automatic_t_tt", "Tomos Automatic / Automatic T / TT (Anker Laura)", "automatic_a3", "moped", "1968-1970", ["YU"],
  ENG("2T single, Anker Laura (NL) M48 engine, licence/supply contract 1967", 48, 1, "air", "automatic (centrifugal)", [40, 38]),
  "Assembled from imported parts: Anker Laura engine (Dutch), Piraci (IT) frame; 23\" and 20\" frame sizes. T has front carrier; TT and N also a basket.",
  aka=["Automatic", "Tomos Laura", "M48 (NL name)"],
  facts=[F("bore_stroke", "40 x 38", T, "Bore and stroke (mm) 40 x 38", "Appendix Table 5", "mm"),
         F("power", "1.8 KM/4500", T, "Engine output ... 1.8 KM/4500", "Appendix Table 5"),
         F("vmax", 40, A, "Tomos Automatic T / TT (1968, 69, 70 T, TT 1970) Max hitrost/ prestave 40 km/h, 1", "Automatic T/TT entry", "km/h"),
         F("mass", 43, A, "Masa 43 kg", "Automatic T/TT entry", "kg"),
         F("tyres", "23\" x 2\" & 20\" x 2.25\"", T, "Tyre size 23\" x 2\" & 20\" x 2.25\"", "Appendix Table 5")],
  year_evidence=[F("years", "1968, 1969, 1970", T, "Automatic 1968, 1969, 1970 Automatic T, TT, 1970", "Appendix Table 5")], confidence="high")

E("automatic_n_nt", "Tomos Automatic N / NT", "automatic_a3", "moped", "1971-1977", ["YU"],
  ENG("2T single, Anker Laura M48 engine", 48, 1, "air", "automatic (centrifugal)", [40, 38]),
  "Laura-engined Automatic with Tomos front forks; NT has a 5.4 l tank mounted at the front. The only non-Tomos engine in the 1973 catalogue (TMS).",
  facts=[F("vmax", 40, A, "Tomos Automatic N / NT (N 1971, NT 1973, 75, 76, 77) ... 40 km/h, 1", "Automatic N/NT entry", "km/h"),
         F("power", "1,3 (1,8) @ 4500", A, "Moč motorja 1,3 (1,8)@ 4500 /min-1", "Automatic N/NT entry", "kW (KM)"),
         F("compression_ratio", "6,7 : 1", R76, "TOMOS AUTOMATIC NT ... Prečnik cilindra 40 mm, hod klipa 38 mm, radna zapre-mina 43 [OCR; 40x38 = 47.8 cc, factory archive says 48] ccm, stepen kompresije 6,7 : 1, maksimalna snaga motora 1,8 KS kod 4500 obrt./min", "Automatic NT text (OCR)")],
  year_evidence=[F("years", "N 1971, NT 1973, 1975, 1976, 1977", T, "Automatic N 1971, NT 1973, 1975, 1976, 1977", "Appendix Table 5")], confidence="high")

E("automatic_c", "Tomos Automatic C (Piaggio Ciao)", "automatic_a3", "moped", "1970-1971 (catalogue only)", ["YU (catalogue)"],
  ENG("2T single, Piaggio Ciao", 49, 1, "air", "automatic"),
  "Piaggio Ciao shown in Tomos 1970-71 catalogues under the name Automatic C; never seen on the local market (TMS).",
  status="rebadge (catalogue only)", confidence="medium",
  facts=[F("identity", "Piaggio Ciao", T, "Tomos catalogues from 1970-71 featured under the name Tomos Automatic C a popular Italian model, the Piaggio Ciao, however this was never seen on the local market.", "p.29")])

E("automatic_1", "Tomos Automatic 1", "automatic_a3", "moped", "1973", ["YU"],
  ENG("2T single, Tomos A3-type engine, single-speed version", 49, 1, "air", "automatic (centrifugal)", [38, 43]),
  "Stop-gap: new Tomos (Klement Vuga) engine in single-speed form, in an adapted tubular frame of the older Automatic, while the A3 "
  "pressed-steel frame line was tooled up.",
  aka=["A1"],
  facts=[F("power", "2 KM/5500", T, "Automatic 1 ... 2 KM/5500", "Appendix Table 5"),
         F("vmax", 42, A, "Tomos Automatic 1 (1973) Max hitrost/ prestave 42 km/h, 1", "Automatic 1 entry", "km/h"),
         F("mass", 43, A, "Masa 43 kg", "Automatic 1 entry", "kg"),
         F("origin", "single-speed engine in adapted tubular frame", T, "initially offer only a single-speed engine and temporarily assemble this around an adapted tubular frame from the older Automatic model. The result was the Automatic 1", "p.30-31")],
  year_evidence=[F("year", 1973, T, "Automatic 1 ... 1973", "Appendix Table 5")], confidence="high")

E("automatic_a3", "Tomos Automatic 3 (A3) / A3K", "automatic_a3", "moped", "1973-1978 (A3K kick 1975-1978); A3 engine family to 1991", ["YU", "NL", "IT", "US"],
  ENG(AUTO, 49, 2, "air (circulation)", "automatic", [38, 43], designation="A3"),
  "In-house design by Klement Vuga (documentation 1970). Two centrifugal clutches, two sprocket pairs; 2nd gear engages at 15-25 km/h "
  "depending on version. New welded sheet-metal frame incorporating the tank; production line with automatic frame welding 1973. "
  "A3 still in the range at the start of the 2000s (TMS). US engine years 1974-1991 (Myron's).",
  aka=["A3", "Automatic 3", "A3K", "A3 Automatic"],
  facts=[F("power", "1.5 kW / 2 KM / 5500", T, "Automatic 3 ... 1.5 kW 2 KM/5500", "Appendix Table 5"),
         F("vmax", 45, A, "Tomos Automatic 3/3K ... 45 km/h, 2 avtomatski", "Automatic 3/3K entry", "km/h"),
         F("mass", 44, A, "Masa 44 kg", "Automatic 3/3K entry", "kg"),
         F("tyres", "20\" x 2.25\"", T, "Tyre size ... 20\" x 2.25\"", "Appendix Table 5"),
         F("tank", 4, T, "A3: pedals / fuel tank 4 l", "Appendix Table 5", "l"),
         F("compression_ratio", "8,5 : 1", R76, "TOMOS AUTOMATIC 3 ... Prečnik cilindra 38 mm, hod klipa 43 mm, radna zapremina 49 ccm, stepen kompresije 8,5 : 1, maksimalna snaga motora 2 KS kod 5500 obrt./min, maksimalna brzina 45 km/h", "Automatic 3 text (OCR)"),
         F("gearbox_design", "two centrifugal clutches; 2nd at 15-25 km/h", T, "two- speed automatic gearbox with two centrifugal clutches ... second gear when the speed increased to between 15 and 25 km/h, depending on the version", "p.30")],
  year_evidence=[F("years", "1973-1978; A3K 1975-1978", T, "Automatic 3 1973, 1974, 1975, 1976, 1977, 1978 ... A3K: 1975, 1976, 1977, 1978", "Appendix Table 5"),
                 F("us_engine_years", "1974-1991", "myrons_vin", "the A3 engine ran from 1974 to 1991", "notes", tag="secondary", verified=False)],
  confidence="high")

E("automatic_a3m_ms_ml", "Tomos Automatic 3M / 3MS / 3ML", "automatic_a3", "moped", "A3M 1982; A3MS 1986; A3ML brochures 1984-1987", ["YU", "export (EN/NL brochures)"],
  ENG(AUTO, 49, 2, "air", "automatic", [38, 43], designation="A3"),
  "A3M: fixed handlebars, banana saddle with under-seat tool storage; export A3MS: improved forks, direction indicators, speedometer. "
  "English/Dutch leaflets 1984-87 for A3 M, A3 MS, A3 ML.",
  aka=["A3M", "A3MS", "A3ML", "Automatic 3 ML"],
  facts=[F("power", "1.5 kW (2 KM)/5500", T, "Automatic 3M ... 1.5 kW (2 KM)/5500", "Appendix Table 5"),
         F("vmax", 45, A, "Tomos Automatic 3M (1982) ... 45 km/h, 2 avtomatski", "A3M entry", "km/h")],
  year_evidence=[F("years", "A3M 1982, A3MS 1986", T, "A3M: 1982 ... A3MS: 1986", "Appendix Table 5"),
                 F("brochures", "1984-1987", "kok_a3_1984_87", "AUTOMATIC 3 ML ... 1987 - Gorenjski tisk. Kranj", "OCR")], confidence="high")

E("automatic_a3s_l_sl", "Tomos Automatic 3S / 3L / 3SL", "automatic_a3", "moped", "1989", ["YU", "export"],
  ENG(AUTO, 49, 2, "air", "automatic", [38, 43], designation="A3"),
  "A3S: new front fork and square headlight; A3L = export A3MS without carrier/indicators; A3SL = export A3MS with alloy wheels and panniers. "
  "17\" x 2.25\" tyres. Basis of 'Standard' (TMS).",
  aka=["A3S", "A3L", "A3SL"],
  facts=[F("vmax", 48, A, "Tomos Automatic 3S (1989) ... 48 km/h, 2 avtomatski", "A3S entry", "km/h"),
         F("tyres", "17\" x 2.25\"", T, "Tyre size ... 17\" x 2.25\"", "Appendix Table 5"),
         F("ignition", "magneto 6V/20W or 12V/50W", T, "magneto, 6V/20W or 12V/50W", "Appendix Table 5")],
  year_evidence=[F("year", 1989, T, "Automatic 3S ... 1989", "Appendix Table 5")], confidence="high")

E("automatic_a3_it", "Tomos Automatic A3 (Italian market: GB, BS, BK, AR, AL, S, N)", "automatic_a3", "moped", "1987 brochures; A35 50 BS/BK/AL later", ["IT"],
  ENG(AUTO, 49, 2, "air", "automatic", [38, 43], designation="A3 / A35"),
  "Italian-language 1987 leaflets list A3 GB, A3 BS, A3 BK, A3 AR, A3 AL and A3 S / A3 N 'Automatico'. moto.it lists later "
  "'A35 50 BS / BK / AL / BS limited'. Suffix meanings not yet decoded.",
  aka=["Automatico A3", "A35 50 BS"], confidence="medium",
  facts=[F("variants", "A3 GB, A3 BS, A3 BK, A3 AR, A3 AL; A3 S, A3 N", "kok_a3_1984_87", "A3 GB ... A3 BS ... A3 BK ... A3 AR ... A3 AL ... A3 S ... A3 N", "OCR IMG-5BETKIIO / IMG-RKFMUU9N")],
  year_evidence=[F("year", 1987, "kok_a3_1984_87", "TOMOS Stampa ... 1987", "OCR IMG-5BETKIIO")])

E("automatic_a3_nl", "Tomos A3 B / A3 DG 'Disco' (Dutch snorfiets/bromfiets)", "automatic_a3", "moped", "1980s (leaflet undated)", ["NL"],
  ENG(AUTO, 49, 2, "air", "automatic", [38, 43], designation="A3"),
  "Dutch leaflet 'Tomos snorfiets A3 DG Disco / A3 B' with 'Rijkskeurnummer' (type approval) field. Snorfiets = 25 km/h class.",
  aka=["A3 Disco", "A3 DG"], confidence="medium",
  facts=[F("models", "SNORFIETS A3 DG DISCO; A3 B", "kok_a3_nl", "TOMOS SNORFIETS A3 DG DISCO A3 B Een sportieve bromfiets", "OCR")])

E("s1_nl", "Tomos S1 (Dutch snorbrommer)", "automatic_a3", "moped", "late 1970s (short-lived)", ["NL"],
  ENG("2T single, A3-like engine", 49, 1, "air", "automatic"),
  "Small 25 km/h snorbrommer with 12-inch wheels and an engine comparable to the A3; not a success in NL (puch66).",
  confidence="low",
  facts=[F("description", "12-inch wheels, A3-like engine, 1 speed", "puch66_history", "een kleine snorbrommer met 12-inch wielen en een vergelijkbaar motorblok als de A3", "model text", tag="secondary", verified=False)])

E("us_a3_automatic", "Tomos A3 Automatic (US: A3SP / A3GM / A3SL)", "automatic_a3", "moped", "1975-1978", ["US"],
  ENG(AUTO, 49, 2, "air", "automatic", [38, 43], designation="A3"),
  "First US models; pedal start; 30/25/20 mph state versions (SP/GM/SL). US debut 1975-76.",
  aka=["A3SP", "A3GM", "A3SL"], confidence="medium",
  facts=[F("versions", "pedal (30/25/20)", "myrons_vin", "00 | A3SP / A3GM / A3SL | 1976-78 | pedal (30/25/20)", "A3 table", tag="secondary", verified=False)],
  year_evidence=[F("years", "1975-76 A3 Automatic; 1976-78 A3SP/GM/SL", "myrons_vin", "00 | A3 Automatic | 1975-76 | pedal (30)", "A3 table", tag="secondary", verified=False)])

E("us_bullet", "Tomos Bullet / Silver Bullet / Golden Bullet / Bullet TT / Golden Bullet TTLX (US)", "automatic_a3", "moped", "1979-1993", ["US"],
  ENG(AUTO, 49, 2, "air", "automatic", [38, 43], designation="A3 -> A3E (1989-91) -> A35 (1991-93)"),
  "US A3-family line. TT Bullet (1986) was the styling basis of the later Targa LX (TMS). A3E 1989-91 incl. kick versions; A35 Bullet 1991-93.",
  aka=["Bullet SP/GM/SL", "Silver Bullet", "Golden Bullet", "TT Bullet", "TTLX", "A3E Bullet", "A35 Bullet"], confidence="medium",
  facts=[F("codes", "VIN model codes 01-33 (A3), 34-50 (A35)", "myrons_vin", "Bullet SP / GM / SL | 1979-80 ... A35 Bullet | 1991-93", "tables", tag="secondary", verified=False),
         F("tt_bullet", 1986, T, "the Tomos TT Bullet produced for the USA market in 1986", "p.31")])

E("colibri_1989", "Tomos Colibri (Giugiaro design, automatic)", "automatic_a3", "moped", "1989-1997", ["YU", "SI", "US (A35 Colibri 1991-95)"],
  ENG("2T single, improved Automatic engine with reed valve ('lamelni ventil')", 49, 2, "air", "automatic", [38, 43], intake="reed valve", designation="A5 (sl.wiki) / A35 Colibri (US)"),
  "Giugiaro-styled successor intended to replace the A3 (became its contemporary). Tubular frame with centrally sprung rear, adjustable "
  "seat (45 mm height + fore-aft), folding indicators, under-seat storage, 1 % mix oil. Its engine was carried over to Targa/Sprint/Standard and, modified, to the Flexer (TMS).",
  aka=["Colibri A5", "A35 Colibri", "Colibri 1995 (parts catalogue)"],
  facts=[F("power", "1.8 kW (2.4 KM)/5200", T, "Colibri ... 1.8 kW (2.4 KM)/5200", "Appendix Table 5"),
         F("vmax", 49, A, "Tomos Colibri (1989, 1997) Max hitrost/ prestave 49 km/h, 2 avtomatski", "Colibri entry", "km/h"),
         F("mass", 57, A, "Masa 57 kg", "Colibri entry", "kg"),
         F("tyres", "16\" x 2.25\"", T, "Tyre size ... 16\" x 2.25\"", "Appendix Table 5"),
         F("intake", "reed valve", "kok_colibri_giugiaro", "Lamelni ventil v sesalnem delu sesalno-izpušnega sistema preprečuje izgube", "OCR"),
         F("fuel_consumption", 1.8, "kok_colibri_giugiaro", "COLIBRI porabi le 1,8 litra goriva na 100 prevoženih kilometrov", "OCR", "l/100 km"),
         F("designer", "Giugiaro Design", "kok_colibri_giugiaro", "GIUGIARO DESIGN — je visoko priznana italijanska oblikovalska firma", "OCR")],
  year_evidence=[F("model_years", "1989, 1997", T, "Colibri 1989, 1997", "Appendix Table 5"),
                 F("slwiki", "Colibri A5 1989–1997", "slwiki_tomos", "Colibri A5 | 1989–1997 | 49 cc | 2 automatic", "model list", tag="secondary", verified=False)],
  confidence="high")

E("targa", "Tomos Targa / Targa LX", "automatic_a3", "moped", "US 1994-2002; YU/SI 1997-1998 (archive)", ["US", "SI", "EU"],
  ENG("2T single, A35 (Colibri-improved Automatic engine)", 49, 2, "air", "automatic", [38, 43], designation="A35"),
  "Modernised A3: alloy wheels and a footrest panel covering the engine; LX/TT Classic add a dummy tank, seat and side covers for a "
  "motorcycle look. Renamed Tomos ST / LX in the US from 2003 (Myron's). sl.wiki mentions Funky and Targa versions of the A35 (1994, cat converter).",
  aka=["Targa LX", "A35 Targa"],
  facts=[F("power", "1,8 (2,4) @ 5200", A, "Tomos Targa LX (1997/98) ... 1,8 (2,4)@ 5200 /min-1", "Targa LX entry", "kW (KM)"),
         F("vmax", 49, A, "49 km/h, 2 avtomatski", "Targa LX entry", "km/h"),
         F("mass", 51, A, "Masa 51 kg", "Targa LX entry", "kg"),
         F("tyres", "16\" x 2.25\"", T, "Targa (Targa LX, TT Classic) ... 16\" x 2.25\"", "Appendix Table 5"),
         F("us_years", "Targa 1994-95, 1996-2002", "myrons_vin", "44 / 45 | A35 Targa (white/green; white/red) | 1994-95", "A35 table", tag="secondary", verified=False)],
  year_evidence=[F("model_years", "1997/98", T, "Targa (Targa LX, TT Classic) ... 1997/98", "Appendix Table 5")], confidence="high")

E("sprint_a35", "Tomos Sprint (A35)", "automatic_a3", "moped", "US 1993-2006", ["US", "EU"],
  ENG("2T single, A35", 49, 2, "air", "automatic", [38, 43], designation="A35"),
  "A35 sport moped; oil-injected Sprint TT 1994-95. Continued with A55 engine from 2007 (see sprint_a55). TMS lists Sprint with Targa (51 kg).",
  aka=["A35 Sprint", "Sprint TT"],
  facts=[F("mass", 51, T, "Weight (kg) Sprint, Targa 51", "Appendix Table 5", "kg")],
  year_evidence=[F("us_years", "1993-95, 1996-2002, 2003-06", "myrons_vin", "42 | A35 Sprint | 1993-95 | pedal (30) ... 61 | A35 Sprint | 1996-02 / 2003-06", "A35 table", tag="secondary", verified=False)],
  confidence="medium")

E("st_lx_a35", "Tomos ST / Tomos LX / LX Limited (A35, US)", "automatic_a3", "moped", "2003-2006", ["US"],
  ENG("2T single, A35", 49, 2, "air", "automatic", [38, 43], designation="A35"),
  "US renaming of Targa (ST) and Targa LX (LX); LX Limited 2005-06. en.wiki: 'Sprint, Targa, Targa LX ... later renamed ST and LX'.",
  aka=["Tomos ST", "Tomos LX", "LX Limited"], confidence="medium",
  year_evidence=[F("years", "2003-06; Limited 2005-06", "myrons_vin", "62 | A35 Targa LX / Tomos LX | 1996-02 / 2003-06 ... A35 Tomos LX Limited | 2005-06", "A35 table", tag="secondary", verified=False)])

E("tt_classic", "Tomos TT Classic", "automatic_a3", "moped", "1998-1999", ["US", "YU/SI"],
  ENG("2T single, A35", 49, 2, "air", "automatic", [38, 43], designation="A35"),
  "Targa-based, motorcycle-look version (TMS groups it with Targa LX).", confidence="medium",
  year_evidence=[F("year", 1999, T, "TT Classic 1999", "Appendix Table 5"),
                 F("us_years", "1998-99", "myrons_vin", "69 | A35 TT Classic | 1998-99 | pedal (30)", "A35 table", tag="secondary", verified=False)])

E("classic_1999", "Tomos Classic", "automatic_a3", "moped", "1999 (NL 'classic' page 2005)", ["SI", "NL"],
  ENG("2T single, A35", 49, 2, "air", "automatic", [38, 43], designation="A35"),
  "Factory archive's last entry (1999). Same rating as Targa LX. Later Classic XL (2011-2016) is a different, A52-era model.",
  facts=[F("power", "1,8 (2,4) @ 5200", A, "Tomos Classic (1999) ... 1,8 (2,4)@ 5200 /min-1", "Classic entry", "kW (KM)"),
         F("mass", 51, A, "Masa 51 kg", "Classic entry", "kg")],
  year_evidence=[F("year", 1999, A, "Tomos Classic (1999)", "Classic entry")], confidence="high")

E("revival_a35", "Tomos Revival (A35)", "automatic_a3", "moped", "2002-2004", ["US", "SI"],
  ENG("2T single, A35", 49, 2, "air", "automatic", [38, 43], designation="A35"),
  "Retro moped; tomos.si 2003 announces a new two-seat version. Continued as Revival TS with A55 (see revival_ts).",
  confidence="medium",
  year_evidence=[F("us_years", "2002-04", "myrons_vin", "72 | A35 Revival | 2002-04 | pedal (30)", "A35 table", tag="secondary", verified=False),
                 F("news_2003", "two-seat Revival", "tomos_si_home_2003", "novo različico priljubljenega modela Revival, ki je odslej na voljo tudi z dvema sedežema", "home news")])

E("funky_a35", "Tomos Funky (A35, unverified)", "automatic_a3", "moped", "c.1994", ["?"],
  ENG("2T single, A35 with catalytic converter", 49, 2, "air", "automatic", [38, 43], designation="A35"),
  "Only sl.wiki: A35 (1994) with catalytic converter, 1.8 kW, 'Funky and Targa versions'. Verify.",
  status="unverified", confidence="low",
  facts=[F("mention", "A35 1994, Funky and Targa versions", "slwiki_tomos", "A35 | 1994 | 49 cc | ... Catalytic converter; 1.8 kW; Funky and Targa versions", "model list", tag="secondary", verified=False)])

E("tx50_super_tom", "Tomos TX 50 / Super Tom (off-road automatic)", "automatic_a3", "enduro", "TX50 1997-98; Super Tom 1998-2002", ["US", "EU"],
  ENG("2T single, A35 (kick start)", 49, 2, "air", "automatic", [38, 43], designation="A35"),
  "Small off-road/dirt mopeds on the A35 automatic; sl.wiki refs list 'TX 50 / TX 50 Super Tom'. Years from US parts/magneto listings only.",
  aka=["TX50", "Super Tom", "TX 50 Super Tom"], confidence="low",
  facts=[F("engine", "Tomos A35 two stroke", "myrons_vin", "Super Tom (1997-2005 range; described as 'Tomos A35 two stroke')", "off-road list", tag="secondary", verified=False)])

# =====================================================================================
# FAMILY colibri_puch: Puch MS 50 licence Colibri 1956-1972 + Dutch 2L/3L line
# =====================================================================================
E("colibri_vs50", "Tomos Colibri VS 50 / VS 50 K / VS 50 S (Puch MS 50 / VS 50 licence)", "colibri_puch", "moped", "1956-(1958)", ["YU"],
  ENG(PU, 49, 2, "air, forced", "hand (twist grip)", [38, 43]),
  "First Colibri: VS 50 pedals; VS 50 K kick-start; VS 50 S elongated tank, long single seat. TMS holds a 1957 VS 50 K. "
  "Price 1957 (Colibri 03) ~10 average monthly wages.",
  aka=["Puch MS 50", "Colibri MS VS 50 (parts-catalogue title)"],
  facts=[F("power", "2 KM", T, "Colibri VS 50 ... Engine output ... 2 KM", "Appendix Table 2"),
         F("vmax", 50, A, "Colibri VS / 50 K/ 50 S (1956) Max hitrost/ prestave 50 km/h, ročne-2", "VS 50 entry", "km/h"),
         F("mass", 43, A, "Masa 43 kg (z gorivom)", "VS 50 entry", "kg"),
         F("tyres", "23\" x 2.25\"", T, "Tyre size 23\" x 2.25 \"", "Appendix Table 2"),
         F("tank", 4.6, T, "pedals / fuel tank 4.6 l", "Appendix Table 2", "l"),
         F("ignition", "magneto 6V/17W", T, "magneto, 6V/17W", "Appendix Table 2"),
         F("dims", "1790 x 625 x 990", T, "Dimensions ... 1790 x 625 x 990", "Appendix Table 2", "mm")],
  year_evidence=[F("year", 1956, T, "Colibri VS 50 ... Year 1956", "Appendix Table 2")], confidence="high")

E("colibri_01_04", "Tomos Colibri 01 / 02 / 03 / 04", "colibri_puch", "moped", "1958-1962", ["YU", "SE (1959 export)"],
  ENG(PU, 49, 2, "air, forced", "hand", [38, 43]),
  "Versions by equipment: 02 two-colour; 03 + horn and carrier; 04 two-colour + horn, legshield, carrier (1962: 55 km/h). "
  "1959: >17,000 built, first big export (1,750 to Sweden). sl.wiki: Colibri 03 = licensed Puch VS 50 L.",
  facts=[F("vmax", 50, A, "Colibri 01/02/03/04 (1958/59) Max hitrost/ prestave 50 km/h, rocne-2", "01-04 entry", "km/h"),
         F("tank", 5.5, T, "pedals / fuel tank 5.5 l", "Appendix Table 2", "l"),
         F("export_1959", "1,750 units to Sweden; >17,000 built in 1959", T, "In 1959, they manufactured over 17,000 such models and signed a contract for the first significant export to Sweden (1,750 units)", "p.20")],
  year_evidence=[F("years", "1958/59", T, "Colibri 01 ... Year ... 1958/59", "Appendix Table 2")], confidence="high")

E("colibri_11_12", "Tomos Colibri 11 / Colibri 12", "colibri_puch", "moped", "1958/59-1962", ["YU"],
  ENG(PU, 49, 2, "air, forced", "hand", [38, 43]),
  "Kick-start 2-speed Colibris (11 monochrome, 12 two-colour with legshield and carrier). Colibri 12 1962: 2.3 KM, 60 km/h. "
  "TMS exhibit: Colibri 12 ridden by Stane Tavčar 12,000 km through the Middle East and Africa (1961).",
  facts=[F("power_1962", "2.3 KM", T, "Colibri 12 ... 2 KM (2.3 KM*)", "Appendix Table 2"),
         F("vmax_1962", 60, T, "Maximum speed (km/h) 50 50 (60)", "Appendix Table 2", "km/h")],
  year_evidence=[F("years", "1958/59 (1962*)", T, "Colibri 12 ... 1958/59 (1962*)", "Appendix Table 2")], confidence="high")

E("colibri_t11", "Tomos Colibri T 11", "colibri_puch", "moped", "1963-1965", ["YU"],
  ENG(PU, 49, 3, "air, forced", "hand", [38, 43]),
  "3-speed hand-shift, horizontal 8.5 l tank, banana saddle; 1965 model new tank and seat (as T12 after 1964).",
  facts=[F("vmax", 60, A, "Colibri T11 (1963, 1965) Max hitrost/ prestave 60 km/h, rocne-3", "T11 entry", "km/h"),
         F("mass", 55, T, "Weight (kg) ... 55 (with fuel)", "Appendix Table 2", "kg")],
  year_evidence=[F("years", "1963 (1965*)", T, "Colibri T 11 ... 1963 (1965*)", "Appendix Table 2")], confidence="high")

E("colibri_t12", "Tomos Colibri T 12", "colibri_puch", "moped", "1961/62-c.1971", ["YU", "export"],
  ENG(PU, 49, 3, "air, forced", "hand (twist grip)", [38, 43]),
  "ICON of 1960s Yugoslavia: first shown at the Belgrade Engineering Fair 1961; 31,950 built in 1966 = 70.2 % of Tomos moped output. "
  "After 1964 new tank, legshield and seat; after 1969 new handlebars (3 versions), forks, suspension, headlight. Price unchanged Feb 1965-1971. "
  "Arctic/Greenland trip 1967 (Fornezzi, Pleterski).",
  aka=["T12", "Colibri 12 T", "Kolibri T-12"],
  facts=[F("power", "2.3 KM (2.5 KM from 1965)", T, "Colibri T12 ... 2.3 KM; Colibri T12 1965 ... 2.5 KM", "Appendix Table 2"),
         F("vmax", 60, A, "Colibri T12 (1962, 63) Max hitrost/ prestave 60 km/h, rocne-3", "T12 entry", "km/h"),
         F("mass", 55, A, "Masa 55 kg (z gorivom)", "T12 entry", "kg"),
         F("tyres", "23\" x 2.25\"", T, "Tyre size ... 23\" x 2.25 \"", "Appendix Table 2"),
         F("tank", "8.5 l (13 l on 1965 model)", T, "horizontally fitted fuel tank 8.5 l ... horizontally fitted fuel tank 13 l", "Appendix Table 2"),
         F("dims", "1810 x 725 x 1003", T, "1810 x 725 x 1003", "Appendix Table 2", "mm"),
         F("production_1966", 31950, T, "In 1966, Tomos manufactured 31,950 T12’s which accounted for 70.2% of total moped production", "p.21", "units")],
  year_evidence=[F("shown", 1961, T, "the Colibri T12, first shown at the Belgrade Engineering Fair in 1961", "p.20"),
                 F("model_years", "1962, 1963; 1965 (1969*, 1970*)", T, "Colibri T12 ... 1962, 1963 ... Colibri T12 1965 (1969*, 1970*)", "Appendix Table 2")],
  confidence="high")

E("colibri_t13", "Tomos Colibri T 13", "colibri_puch", "moped", "1963-1970", ["YU"],
  ENG(PU, 49, 3, "air, forced", "hand", [38, 43]),
  "Kick-start 3-speed, single height-adjustable seat; after 1969 silencer replaced by exhaust pipe.",
  facts=[F("vmax", 60, A, "Colibri T13 (1963, 1965, 1969, 1970) Max hitrost/ prestave 60 km/h, ročne-3", "T13 entry", "km/h")],
  year_evidence=[F("years", "1963 (1965*, 1969*, 1970*)", T, "Colibri T 13 ... 1963 (1965*, 1969*, 1970*)", "Appendix Table 2")], confidence="high")

E("colibri_t03", "Tomos Colibri T 03", "colibri_puch", "moped", "1963-1970", ["YU"],
  ENG(PU, 49, 3, "air, forced", "hand", [38, 43]),
  "Pedal-start 3-speed sister of T 13.",
  facts=[F("vmax", 60, A, "Colibri T03 (1963, 1965) Max hitrost/ prestave 60 km/h, rocne-3", "T03 entry", "km/h")],
  year_evidence=[F("years", "1963, 1965 (1969*, 1970*)", T, "Colibri T 03 ... 1963, 1965 (1969*, 1970*)", "Appendix Table 2")], confidence="high")

E("colibri_scooter", "Tomos Colibri Scooter", "colibri_puch", "scooter", "1960-1961", ["YU"],
  ENG(PU, 49, 3, "air, forced", "hand", [38, 43]),
  "Full Puch-licence 'moped-scooter' answer to the Zagreb Švrćo 50: open engine, chain drive, 12\" x 3\" wheels, legshield. Not popular.",
  facts=[F("tyres", "12\" x 3\"", T, "Colibri Scooter ... Tyre size ... 12\" x 3\"", "Appendix Table 2"),
         F("power", "2.3 KM", T, "2.3 KM", "Appendix Table 2"),
         F("mass", 63, A, "Colibri Scooter (1960/61) ... Masa 63 kg", "Scooter entry", "kg")],
  year_evidence=[F("years", "1960/61", T, "Colibri Scooter ... 1960/61", "Appendix Table 2")], confidence="high")

E("colibri_mosco", "Tomos Colibri Mosco (unverified)", "colibri_puch", "moped", "1960-1961", ["YU"],
  ENG(PU, 49, 3, "air", "hand", [38, 43]),
  "Only in sl.wiki list (48 km/h, 63 kg). Not in factory archive or TMS tables.", status="unverified", confidence="low",
  facts=[F("mention", "Colibri Mosco 1960–1961, 3-speed, 48 km/h, 63 kg", "slwiki_tomos", "Colibri Mosco | 1960–1961 | 49 cc | 3 | 48 km/h; 63 kg", "model list", tag="secondary", verified=False)])

E("colibri_a_os", "Tomos Colibri A-OS", "colibri_puch", "moped", "1972", ["YU"],
  ENG(PU, 49, 3, "air, forced", "hand", [38, 43]),
  "'Cycle with auxiliary motor' (no licence) version with the old Puch-design engine; sister of A-ON. Used to clear unsold Colibri T14 stock (TMS).",
  facts=[F("vmax", 42, A, "Colibri A-OS (1972) Max hitrost/ prestave 42 km/h, rocne-3", "A-OS entry", "km/h"),
         F("power", "1.8 KM", T, "Colibri A-OS ... 1.8 KM", "Appendix Table 2")],
  year_evidence=[F("year", 1972, T, "Colibri A-OS (bicycle with an auxiliary motor) ... 1972", "Appendix Table 2")], confidence="high")

E("nl_standaard_supersport", "Tomos Standaard / Supersport / Tour De Luxe (NL, Vedezo)", "colibri_puch", "moped", "1961-1963 (Supersport facelift 1964)", ["NL"],
  ENG(PU, 49, 2, "air", "hand (Standaard) / foot (Supersport)"),
  "First Dutch Tomos models, imported by NV Vedezo (later Tomos Nederland, Epe). Standaard based on Puch VS50L (1958). "
  "Supersport: first in NL with standard foot shift; 1964 facelift square tank + foam buddyseat.",
  confidence="medium",
  facts=[F("history", "1961 Vedezo: Standaard, Supersport, Tour De Luxe", "puch66_history", "In 1961 bracht Vedezo drie Tomos-modellen op de markt: de Standaard, de Supersport en de Tour De Luxe", "text", tag="secondary", verified=False)])

E("nl_silverstreak_2l_3l", "Tomos Silverstreak / 2L / 3L / 3P / T3P / 2E / 3E / 3L Sport (NL)", "colibri_puch", "moped", "1963-c.1974", ["NL"],
  ENG(PU + " (NL naming: number of gears + L = forced air / E = ram-air)", 49, "2/3", "air, forced (L) or ram-air (E)", "hand"),
  "Dutch-market Colibri derivatives. Type 03P (NL B 0027, 1960), 2L (NL B 6029, 1966); 3P/T3P names from 1965; 2E/3E and 3L Sport 1968. "
  "2- and 3-speed models dropped c.1973-74 (puch66).",
  aka=["Silverstreak", "2L", "3L", "3P", "T3P", "03P", "2E", "3E", "3L Sport"], confidence="medium",
  facts=[F("naming", "gears + L (forced air) / E (ram-air)", "puch66_history", "Het aantal versnellingen, gevolgd door “L” (geforceerde luchtkoeling) of “E” (rijwindkoeling).", "text", tag="secondary", verified=False),
         F("type_approvals", "NL B 0027 1960 Type 03P; NL B 6029 1966 Type 2L", "vintagemoped_frameno", "NL B 0027 1960 Type 03P ... NL B 6029 1966 Type 2L", "Goedkeuringsnummers", tag="secondary", verified=False)])

# =====================================================================================
# FAMILY t14_t15: 'new generation' Colibri 14 / 15, Sprint, 90 Electronic, Dutch 4L
# =====================================================================================
E("colibri_14v", "Tomos Colibri 14V", "t14_t15", "moped", "1969-1970", ["YU"],
  ENG(NG, 49, 4, "air, forced (fan on flywheel)", "foot", [38, 43]),
  "First Tomos in-house engine (dev. from 1966, production 1969): 1-6 hp versions, 3-5 gears, in-house foot gear-change and reverse "
  "mechanism (Erik Mihevc). Looks like a T12 (inherited frame, tank, seat, legshield). Stane Tavčar's 14,400 km Sahara trip 1969 (TMS exhibit).",
  aka=["T 14V", "14 V"],
  facts=[F("power", "2 (2.7)", T, "Colibri 14V ... 2 (2.7)", "Appendix Table 3", "kW (KM)"),
         F("vmax", 65, T, "Maximum speed (km/h) 65", "Appendix Table 3", "km/h"),
         F("mass", 64, T, "64 (with fuel)", "Appendix Table 3", "kg"),
         F("tyres", "18\" x 2.5\"", T, "Tyre size 18\" x 2.5\"", "Appendix Table 3"),
         F("tank", 13, T, "kickstarter / fuel tank 13 l", "Appendix Table 3", "l")],
  year_evidence=[F("year", 1969, T, "Colibri 14V ... Year 1969", "Appendix Table 3")], confidence="high")

E("colibri_14vn_14", "Tomos Colibri 14 VN / Colibri 14", "t14_t15", "moped", "1971-1972", ["YU"],
  ENG(NG, 49, 4, "air, forced", "foot", [38, 43]),
  "14 VN: improved engine (2.6 kW/3.5 KM, 68 km/h; 1972: 3 kW/4.2 KM, 72 km/h). Colibri 14 (1971/72): new fashionable tank, tools under seat.",
  aka=["14 VN", "14VN"],
  facts=[F("power", "2.6 (3.5); 3 (4.2)*", T, "Colibri 14 VN ... 2.6 (3.5) ... Colibri 14 ... 2.6 (3.5) 3 (4.2)*", "Appendix Table 3", "kW (KM)"),
         F("vmax", "68 (72)", A, "Colibri 14VN (1971/1972) ... 68 km/h, nožne-4 72 km/h, nožne-4", "14VN entry", "km/h"),
         F("tyres_14vn", "23\" x 2.5\"", T, "Tyre size 18” x 2.5” 23” x 2.5” 18” x 2.5”", "Appendix Table 3 (14 VN column)")],
  year_evidence=[F("years", "14 VN 1971; 14 1971 (1972*)", T, "Colibri 14 VN 1971 Colibri 14 1971 (1972*)", "Appendix Table 3")], confidence="high")

E("colibri_14tl", "Tomos Colibri 14 TL (pressed-steel frame)", "t14_t15", "moped", "1973", ["YU"],
  ENG(NG, 49, 4, "air, forced", "foot", [38, 43]),
  "'New commercial code' for the 14; welded steel-sheet frame.",
  facts=[F("power", "3 (4.2) / 6500", T, "Colibri 14TL ... 3 (4.2) / 6500", "Appendix Table 3", "kW (KM)/rpm"),
         F("vmax", 72, T, "72", "Appendix Table 3", "km/h"),
         F("mass_dry", 61, T, "61 (dry weight)", "Appendix Table 3", "kg")],
  year_evidence=[F("year", 1973, T, "Colibri 14TL ... 1973", "Appendix Table 3")], confidence="high")

E("colibri_14tls", "Tomos Colibri 14 TLS", "t14_t15", "moped", "1973-1977", ["YU"],
  ENG(NG, 49, 5, "air, forced", "foot", [38, 43]),
  "Five-speed 14 (compared to Colibri 12/14 it is five-speed).",
  facts=[F("vmax", 72, A, "Colibri 14TLS (1973, 74, 75, 76, 77) Max hitrost/ prestave 72 km/h, nožne-5", "14TLS entry", "km/h"),
         F("mass", 65, A, "Masa 65 kg", "14TLS entry", "kg")],
  year_evidence=[F("years", "1973-1977", T, "Colibri 14TLS 1973, 1974, 1975, 1976, 1977", "Appendix Table 3")], confidence="high")

E("tomos_14tlc", "Tomos 14 TLC (tubular frame)", "t14_t15", "moped", "1974-1976", ["YU"],
  ENG(NG, 49, 4, "air, forced", "foot", [38, 43]),
  "First road models on the new tubular frame (C = tubular), 16\" x 2.75\" wheels, front fork and headlight as 15 SL.",
  aka=["14TLC", "Colibri 14TLC"],
  facts=[F("tyres", "16\" x 2.75\"", T, "Tomos 14TLC ... 16” x 2.75”", "Appendix Table 3"),
         F("vmax", 72, A, "Colibri 14TLC (1974, 75, 76) ... 72 km/h, nožne-4", "14TLC entry", "km/h"),
         F("naming", "C = tubular frame", T, "The T14 and T15 vehicles when fitted with tubular frames had a letter C in their name (for example 14 TLC or 15 SLC).", "p.34")],
  year_evidence=[F("years", "1974-1976", T, "Tomos 14TLC 1974, 1975, 1976", "Appendix Table 3")], confidence="high")

E("tomos_14tl_1980", "Tomos 14 TL (1980) / 14 M", "t14_t15", "moped", "1980-early 1980s", ["YU"],
  ENG(NG, 49, 4, "air, forced", "foot", [38, 43]),
  "1980 14 TL: tubular frame, new forks and headlight, speedometer on handlebar, 12V/50W magneto (TMS). 1980 brochure in Koper library. "
  "'14 M' has its own parts catalogue and shares a technical manual with 15 SLC (dvotaktol); sl.wiki dates 14M to 1980 - relation to 14 TL to be checked.",
  aka=["14 M", "14M"],
  facts=[F("ignition", "magneto 12V/50W", T, "Tomos 14TL ... magneto, 12V/50W", "Appendix Table 3"),
         F("mass_dry", 62, T, "62 (dry weight)", "Appendix Table 3", "kg"),
         F("brochure", "TOMOS 14 TL 1980", "kok_14tl_1980", "TOMOS 14 TL ... Oblikovanje in realizacija EP TOMOS ... 1980", "OCR")],
  year_evidence=[F("year", 1980, T, "Tomos 14TL ... 1980", "Appendix Table 3")], confidence="high")

E("colibri_15_touring_sport", "Tomos Colibri 15 Touring / 15 Sport", "t14_t15", "moped", "1971", ["YU"],
  ENG(NG + ", direct (ram-air) cooled big-fin cylinder on Sport", 49, 5, "air (forced on Touring, circulation on Sport)", "foot", [38, 43]),
  "15 = 14 engine with better performance, 5 speeds, stronger forks/shocks, bigger brakes (Sport 140/125 mm). 15 Sport: 3.9 kW (5.3 KM), 80 km/h.",
  aka=["T 15", "Colibri 15"],
  facts=[F("power_sport", "3.9 (5.3)", T, "Colibri 15 Sport ... 3.9 (5.3)", "Appendix Table 3", "kW (KM)"),
         F("vmax_sport", 80, A, "Colibri 15 Sport (1971) ... 80 km/h, nožne-5", "15 Sport entry", "km/h"),
         F("vmax_touring", 76, A, "Colibri 15 Touring (1971) ... 76 km/h, nožne-5", "15 Touring entry", "km/h")],
  year_evidence=[F("year", 1971, T, "Colibri 15 Touring 1971 Colibri 15 Sport 1971", "Appendix Table 3")], confidence="high")

E("colibri_15tl", "Tomos Colibri 15 TL", "t14_t15", "moped", "1973", ["YU"],
  ENG(NG, 49, 5, "air, forced", "foot", [38, 43]), "New commercial code (15 TL).",
  facts=[F("vmax", 78, A, "Colibri 15TL (1973) ... 78 km/h, nožne-5", "15TL entry", "km/h")],
  year_evidence=[F("year", 1973, T, "Colibri 15TL ... 1973", "Appendix Table 3")], confidence="high")

E("colibri_15sl", "Tomos Colibri 15 SL", "t14_t15", "moped", "1973-1977", ["YU", "export"],
  ENG(NG + ", circulation (ram-air) cooled", 49, 5, "air (circulation)", "foot", [38, 43]),
  "Top 'sport moped' of the 1970s: 4.4 kW (6 KM) @ 8200, 85 km/h - same power as the 147 cc Galeb SR 150 scooter (specific output 122 hp/l, TMS). "
  "Pressed-steel Puch-lineage frame. Owner's manual and leaflet on dvotaktol.",
  aka=["15 SL", "15SL"],
  facts=[F("power", "4.4 (6) / 8200", T, "Colibri 15 SL ... 4.4 (6) / 8200", "Appendix Table 3", "kW (KM)/rpm"),
         F("vmax", 85, T, "85", "Appendix Table 3", "km/h"),
         F("mass", 65, T, "65", "Appendix Table 3", "kg"),
         F("brakes", "140/125 mm drums", T, "drum (140/125 mm)", "Appendix Table 3"),
         F("tank", 11, T, "fuel tank 11 l", "Appendix Table 3", "l"),
         F("compression_ratio", "11 : 1", R76, "TOMOS 15 SL ... stepen kompresije 11:1, maksimalna snaga motora 6 KS kod 8200 obrt./min, maksimalna brzina 85 km/h", "15 SL text (OCR)")],
  year_evidence=[F("years", "1973-1977", T, "Colibri 15 SL 1973, 1974, 1975, 1976, 1977", "Appendix Table 3")], confidence="high")

E("colibri_15slh", "Tomos Colibri 15 SLH", "t14_t15", "moped", "1974", ["YU"],
  ENG(NG, 49, 5, "air (circulation)", "foot", [38, 43]),
  "15 SL dressed for youth: semi-rise bars with mirror, plastic panniers, seat with backrest (73 kg).",
  facts=[F("mass", 73, A, "Colibri 15SLH (1974) ... Masa 73 kg", "15SLH entry", "kg")],
  year_evidence=[F("year", 1974, T, "Colibri 15 SLH 1974", "Appendix Table 3")], confidence="high")

E("tomos_15_sprint", "Tomos 15 Sprint ('Sprint Electronic')", "t14_t15", "moped", "1974/75-1979", ["YU", "NL", "export"],
  ENG(NG + ", electronic HV thyristor ignition", 49, 5, "air (circulation)", "foot", [38, 43]),
  "Announced 1974: thyristor ignition, new tubular frame, imported Marzocchi forks, better shocks/brakes, tank, indicators, rev counter; "
  "some export versions with front disc. Production of Sprint and 90 Electronic ceased 1979 (TMS). Dutch 'Sprint' 1974-75 with 4L block, "
  "ram-air, tubular frame, 16\" wheels, Lucia lamps (puch66). Poster 'Tomos Sprint Electronic' on dvotaktol.",
  aka=["15 Sprint", "Sprint Electronic", "Sprint (NL 1974-75)"],
  facts=[F("power", "4.4 (6)", T, "Tomos 15 Sprint ... 6 (4.4)", "Appendix Table 3 (printed '6 (4.4)')", "kW (KM)"),
         F("vmax", 85, T, "85", "Appendix Table 3", "km/h"),
         F("mass_dry", 67, T, "67 (dry weight)", "Appendix Table 3", "kg"),
         F("tyres", "16\" x 2.75\"", T, "16” x 2.75”", "Appendix Table 3"),
         F("ignition", "electronic 6V/25/18W", T, "electronic 6V/ 25/18W", "Appendix Table 3"),
         F("compression_ratio", "11 : 1", R76, "TOMOS SPRINT sa jednocilinadrskim, dvotaktnim motorom ... stepen kompresije 11:1, maksimalna snaga motora 6 KS kod 8200 obrt./min, maksimalna brzina 85 km/h", "Sprint text (OCR)"),
         F("end", 1979, T, "The production of both motorcycles ceased in 1979", "p.37")],
  year_evidence=[F("years", "1975, 1976", T, "Tomos 15 Sprint 1975, 1976", "Appendix Table 3"),
                 F("announced", 1974, T, "In 1974 the company also announced the 15 Sprint", "p.34")], confidence="high")

E("tomos_15slc", "Tomos 15 SLC", "t14_t15", "moped", "1981-c.1983", ["YU", "export"],
  ENG(NG, 49, 5, "air (circulation)", "foot", [38, 43]),
  "15 Sprint successor on tubular frame: forks, tank and engine as 15 SL, carburettor above; 12V/50W. Last of the 15 line (bikez lists 1983).",
  aka=["15SLC"],
  facts=[F("power", "4.4 (6)", T, "Tomos 15 SLC ... 4.4 (6)", "Appendix Table 3", "kW (KM)"),
         F("vmax", 85, T, "85", "Appendix Table 3", "km/h"),
         F("mass_dry", 65, T, "65 (dry weight)", "Appendix Table 3", "kg"),
         F("tyres", "16\" x 2.75\"", T, "16” x 2.75”", "Appendix Table 3")],
  year_evidence=[F("year", 1981, T, "Tomos 15 SLC 1981", "Appendix Table 3"),
                 F("bikez", 1983, "bikez_models", "Tomos 15 SLC 1983", "model list", tag="secondary", verified=False)], confidence="high")

E("tomos_ptt_77", "Tomos PTT 77 (postal)", "t14_t15", "moped", "1977", ["YU (PTT)"],
  ENG(NG, 49, 4, "air, forced", "foot", [38, 43]),
  "14 TLS customised for the Yugoslav post: Colibri 15 brakes and forks, APN tank (5.5 l), reinforced carrier, panniers; 75 kg.",
  aka=["PTT '77"],
  facts=[F("vmax", 65, T, "Tomos PTT 77 ... 65", "Appendix Table 3", "km/h"),
         F("mass_dry", 75, T, "75 (dry weight)", "Appendix Table 3", "kg"),
         F("leaflet", "TOMOS PTT '77, 1977", "kok_ptt77_1977", "TOMOS PTT ... 1977. Dizajn i realizacija EP TOMOS", "OCR")],
  year_evidence=[F("year", 1977, T, "Tomos PTT 77 1977", "Appendix Table 3")], confidence="high")

E("tomos_90_electronic", "Tomos 90 Electronic (E90)", "t14_t15", "motorcycle", "1976-1979 (archive to 1980)", ["YU"],
  ENG("2T single, enlarged new-generation engine, thyristor ignition", 90, 5, "air (circulation)", "foot", [48, 48]),
  "Best-performing in-house production motorcycle; announced Zagreb Fair 1975 (a modular 175 cc twin was in testing). Sprint-like "
  "tubular frame, 17\" wheels, ignition switch, Sprint brakes. Its engine (reduced) became the CTX 80. Two wiring diagrams on dvotaktol (battery / dry cell).",
  aka=["E90", "Electronic 90", "Tomos 90"],
  facts=[F("bore_stroke", "48 x 48", T, "Tomos 90 Electronic ... 48 x 48", "Appendix Table 3", "mm"),
         F("power", "6.6 (9) / 7500", T, "6.6 (9) / 7500", "Appendix Table 3", "kW (KM)/rpm"),
         F("vmax", "104 (text) / 100 (table) / 105 (archive)", T, "a higher maximum speed of 104km/h", "p.37", "km/h"),
         F("mass_dry", 70, T, "70 (dry weight)", "Appendix Table 3", "kg"),
         F("tyres", "17\" x 2.75\"", T, "17” x 2.75”", "Appendix Table 3"),
         F("tank", 11.6, T, "fuel tank 11.6 l", "Appendix Table 3", "l"),
         F("compression_ratio", "9,5 : 1", R76, "Prečnik cilindra 48 mm, hod klipa 48 mm, radna zapremina 90 ccm, stepen kompresije 9,5 : 1, maksimalna snaga motora 9 KS kot 7500 obrt./min, maksimalna brzina 100 km/h", "90 Electronic text (OCR)"),
         F("ignition_1976", "Ducati magneto CDI without breaker, 6 V; plug Bosch W 260 T1; battery 6 V 4.5 Ah", R76, "elektronsko paljenje pomoću magnetske visokonaponske kondenzatorske sprave Ducati bez prekidača ... Svećica Bosch W 260 T1 ... akumulator 6 V/4,5 Ah", "90 Electronic text (OCR)"),
         F("fuel_mix", "1:25 (4 %), 98-100 octane", R76, "98—100 oktanskog benzina (super) u odnosu 1 : 25 (4 %) ... TEŽINA VOZILA: bez goriva 70 kg", "OCR block between 90 Electronic and Tricikel; attribution to E90 inferred from the 70 kg", verified=False)],
  year_evidence=[F("years", "1976, 1977", T, "Tomos 90 Electronic 1976, 1977", "Appendix Table 3"),
                 F("archive", "1976-1980", A, "Tomos 90 Electronic (1976, 1977, 1978, 1979, 1980)", "dvotaktol/factory archive")], confidence="high")

E("nl_4l", "Tomos 4L / 4TL (NL, Epe)", "t14_t15", "moped", "late 1968-1983", ["NL"],
  ENG(NG + " (4-speed, forced-air 'L')", 49, 4, "air, forced", "foot"),
  "Most popular Dutch Tomos: new frame, reinforced swing-arm, hydraulically damped rear suspension. '4TL' is a logo-induced misnomer (puch66). "
  "Type approvals NL B 1133 (1971) and NL B 9102 (1979) for Type 4L. en.wiki: 4L 1969-1980.",
  aka=["4L", "4TL"],
  facts=[F("description", "4 speed foot shift, forced air", "puch66_history", "Deze bromfiets met voetgeschakelde motor en vier versnellingen was erg geliefd", "text", tag="secondary", verified=False),
         F("type_approvals", "NL B 1133 1971 Type 4L; NL B 9102 1979 Type 4L", "vintagemoped_frameno", "NL B 1133 1971 Type 4L ... NL B 9102 1979 Type 4L", "Goedkeuringsnummers", tag="secondary", verified=False)],
  year_evidence=[F("years_puch66", "eind 1968 tot 1983", "puch66_history", "4L | Eind 1968 tot 1983", "model table", tag="secondary", verified=False),
                 F("years_enwiki", "1969-1980", "enwiki_tomos", "4L | 1969–1980 | 'A very good-selling model'", "Products", tag="secondary", verified=False)],
  confidence="medium")

E("st50_nl", "Tomos ST 50 (NL)", "t14_t15", "motorcycle", "1960s/70s", ["NL"],
  ENG("2T single (engine type to verify)", 49, "?", "air"),
  "50 cc light motorcycle later re-homologated as a moped because it did not sell (puch66). Parts catalogue 'Tomos ST50' on dvotaktol. Family assignment provisional.",
  confidence="low",
  facts=[F("history", "50cc motorcycle, later moped", "puch66_history", "Omgebouwd tot bromfiets door gebrek aan populariteit.", "model table", tag="secondary", verified=False)])

# =====================================================================================
# FAMILY bt50_ctx: 5-speed sport/enduro 1973-1999 (Cross 50 frame lineage)
# =====================================================================================
E("cross_50_junior", "Tomos Cross 50 Junior", "bt50_ctx", "enduro", "1973 (small series), mass production 1976-1978+", ["YU", "export"],
  ENG(NG + ", modified timing, larger main jet", 49, 5, "air (circulation)", "foot", [38, 43]),
  "Motocross bike also equipped for road; designer Janez Imperl; tubular frame later adapted for AT/ATX/BT; one-piece reinforced-polyester "
  "tank+seat+rear mudguard. 80 km/h standard sprockets, up to 110 km/h with road sprockets.",
  aka=["Cross 50 Junior", "Junior"],
  facts=[F("power", "5.51 kW / 7.5 KM / 7500", T, "Tomos Cross 50 Junior ... 5.51 kW 7.5 KM / 7500", "Appendix Table 3"),
         F("vmax", 80, T, "80 (with standard sprocket kit)", "Appendix Table 3", "km/h"),
         F("mass_dry", 65, T, "65 (dry weight)", "Appendix Table 3", "kg"),
         F("tyres", "front 19\" x 2.5\"; rear 18\" x 3\"", T, "front: 19” x 2.5” rear: 18” x 3”", "Appendix Table 3"),
         F("tank", 8, T, "fuel tank 8 l", "Appendix Table 3", "l"),
         F("gradient", "80 %", T, "Steepest gradient (%) 80", "Appendix Table 3"),
         F("compression_ratio", "10 : 1", R76, "TOMOS CROSS 50 JUNIOR ... stepen kompresije 10:1, maksimalna snaga motora 7,5 KS kod 7500 obrt./min", "Cross 50 Junior text (OCR)")],
  year_evidence=[F("years", "1973 (1978)", T, "Tomos Cross 50 Junior 1973 (1978)", "Appendix Table 3"),
                 F("mass_prod", 1976, T, "The first Cross 50 Junior motorcycles were made in small quantities from 1973, but mass production only commenced in 1976", "p.37")],
  confidence="high")

E("cross_50_senior", "Tomos Cross 50 Senior", "bt50_ctx", "enduro", "1978", ["YU"],
  ENG(NG + ", competition", 49, 5, "air (circulation)", "foot", [38, 43]),
  "Competition-only successor of the Junior: 7.8 kW (10.6 KM) @ 9800, 21\"/18\" wheels.", status="competition",
  facts=[F("power", "7.8 (10.6) / 9800", T, "Tomos Cross 50 senior ... 7.8 (10.6) / 9800", "Appendix Table 3", "kW (KM)/rpm"),
         F("tyres", "front 21\" x 2.5\"; rear 18\" x 3.5\"", T, "front: 21” x 2.5” rear: 18” x 3.5”", "Appendix Table 3"),
         F("mass", 67, T, "67", "Appendix Table 3", "kg")],
  year_evidence=[F("year", 1978, T, "Tomos Cross 50 senior 1978", "Appendix Table 3")], confidence="high")

E("bt_50", "Tomos BT 50 / BT 50 S / BT 50 N", "bt50_ctx", "motorcycle", "1985-c.1991", ["YU"],
  ENG(NG + ", electronic ignition 12V 90W", 49, 5, "air (circulation)", "foot", [38, 43]),
  "First of the new 1980s motorcycles: cast alloy wheels, direction indicators, rev counter, hydraulic front disc 220 mm; BT 50 S has square "
  "instrument panel and seat grip. 9.5 l tank. sl.wiki: Yugoslav market only, visually identical to AT 50; in film 'Poletje v školjki' (1985).",
  aka=["BT50", "BT 50S", "BT 50 N"],
  facts=[F("power", "4 kW/8000", T, "Tomos BT 50 (BT 50 S) ... 4 kW/8000", "Appendix Table 'transmission engines after 1981'"),
         F("vmax", 80, T, "Maximum speed (km/h) 80", "same table", "km/h"),
         F("mass", 70, T, "Weight (kg) 70", "same table", "kg"),
         F("tyres", "front 2.5 x 17\"; rear 2.75 x 17\"", T, "front: 2.5 x 17” rear: 2.75 x 17”", "same table"),
         F("brakes", "hydraulic disc 220 / drum 125", T, "disc (hydraulic) / foot-operated, drum (220/125 mm)", "same table"),
         F("tank", 9.5, T, "fuel tank volume 9.5 l", "same table notes", "l")],
  year_evidence=[F("years", "1985 (1988, 1989)", T, "Tomos BT 50 (BT 50 S) 1985 (1988, 1989)", "same table"),
                 F("leaflet", 1985, "kok_bt50_1985", "TOMOS BT 50 ... 1985", "OCR"),
                 F("bikez", "1986-1991", "bikez_models", "Tomos BT 1986-1991", "model list", tag="secondary", verified=False)], confidence="high")

E("at_50", "Tomos AT 50 (NL road version)", "bt50_ctx", "moped", "1985-", ["NL"],
  ENG(NG, 49, 5, "air", "foot", [38, 43]),
  "Dutch-market road 50 of the BT family (sl.wiki CTX page: first produced 1985). Shares workshop manual 'Navodilo za popravilo Tomos AT 50, BT 50, ATX 50, NTX 50'.",
  aka=["AT50", "AT 50 NL/UK"], confidence="medium",
  facts=[F("mention", "Dutch road model; first produced in 1985", "slwiki_ctx80", "Tomos AT 50: Dutch road model; first produced in 1985", "related models", tag="secondary", verified=False)])

E("atx_50", "Tomos ATX 50 / ATX 50 C / ATX 50 UK", "bt50_ctx", "enduro", "1988-1989 (1996, 1998); bikez 1998-1999", ["YU", "UK", "EU"],
  ENG(NG, 49, 5, "air (circulation)", "foot", [38, 43]),
  "Enduro-styled BT 50 derivative in the moped category: spoked 18\" wheels, drum brakes, different mudguards/forks/instruments. "
  "YU ATX 50 C: 1.6 kW, 50 km/h. Separate UK parts catalogue.",
  aka=["ATX50", "ATX 50C", "ATX 50 C"],
  facts=[F("power", "1.6 kW/5500", T, "Tomos ATX 50 C ... 1.6 kW/5500", "Appendix Table 'after 1981'"),
         F("vmax", 50, T, "50", "same table", "km/h"),
         F("mass", "70 (75)", T, "70 (75)", "same table", "kg"),
         F("tyres", "front 2.5 x 18\"; rear 2.75 x 18\"", T, "front: 2.5 x 18” rear: 2.75 x 18”", "same table")],
  year_evidence=[F("years", "1988, 1989 (1996, 1998)", T, "Tomos ATX 50 C 1988, 1989 (1996, 1998)", "same table"),
                 F("leaflet", 1988, "kok_bt50_atx_1988", "TOMOS ATX 50 ... ATX 50 C ... 1988. TOVARNA MOTORNIH VOZIL TOMOS KOPER", "OCR")], confidence="high")

E("ntx_50", "Tomos NTX 50 (NL / IT / UK enduro)", "bt50_ctx", "enduro", "late 1980s-1990s", ["NL", "IT", "UK"],
  ENG(NG, 49, 5, "air", "foot", [38, 43]),
  "Export enduro 50 sharing colour scheme with CTX 80; power 1.3-1.09 kW by market (sl.wiki). Separate UK parts catalogue on dvotaktol.",
  aka=["NTX50", "NTX 50 UK"], confidence="medium",
  facts=[F("mention", "Dutch/Italian market enduro, 49 cc, 1.3–1.09 kW depending on market", "slwiki_ctx80", "Tomos NTX 50: Dutch/Italian market enduro, 49 cc, 1.3–1.09 kW", "related models", tag="secondary", verified=False)])

E("ctx_80", "Tomos CTX 80", "bt50_ctx", "enduro", "1988-1993 (TMS); sl.wiki 1988-1998", ["YU"],
  ENG("2T single, from 90 Electronic engine (smaller bore)", 80, 5, "air (circulation)", "foot", [46, 48]),
  "Enduro (Paris-Dakar look by Igor Rosa) on Cross 50 lineage frame in square tube; Marzocchi fork and central shock, 220 mm hydraulic disc, "
  "19 l tank. Only Tomos in-house mass-produced >50 cc model besides the 90 Electronic (TMS). Yugoslav market got 80 cc; others 49 cc (ATX/NTX).",
  aka=["CTX80"],
  facts=[F("power", "5.5 kW/6000", T, "Tomos CTX 80 ... 5.5 kW/6000", "Appendix Table 'after 1981'"),
         F("vmax", 85, T, "85", "same table", "km/h"),
         F("mass", 74, T, "74", "same table", "kg"),
         F("tyres", "front 2.75 x 18\"; rear 3 x 18\"", T, "front: 2.75 x 18” rear: 3 x 18”", "same table"),
         F("brakes", "hydraulic disc 220 / drum 110", T, "disc (hydraulic) / foot-operated, drum (220/110 mm)", "same table"),
         F("tank", 19, T, "fuel tank volume of 19 l", "same table notes", "l"),
         F("bore_stroke", "46 x 48", "slwiki_ctx80", "Bore × stroke: 46 × 48 mm", "infobox", "mm", tag="secondary", verified=False),
         F("ignition", "Iskra magneto 12 V 80 W", T, "magneto 12V 80W", "same table")],
  year_evidence=[F("years_tms", "1988-1993", T, "Tomos also manufactured the CTX 80 (between 1988 and 1993)", "p.38"),
                 F("years_slwiki", "1988-1998", "slwiki_ctx80", "Production: 1988–1998", "infobox", tag="secondary", verified=False)], confidence="high")

E("ts_50", "Tomos TS 50 (unverified)", "bt50_ctx", "moped", "unknown", ["?"],
  ENG("2T single (unknown)", 49, "?", "air"),
  "Name only in the en.wikipedia product list; no catalogue, archive or dealer evidence found.", status="unverified", confidence="low",
  facts=[F("mention", "TS 50 in product list", "enwiki_tomos", "Other two-wheeler names listed without details: ... TS 50", "Products", tag="secondary", verified=False)])

# =====================================================================================
# FAMILY automatic_modern: A52 / A55 era 1998-2018
# =====================================================================================
MOD = "2T single, Tomos A52/A55 automatic (Colibri/A35 descendant), oil pump"
E("flexer", "Tomos Flexer (25 / 45 / SM / XL / EX / Delivery)", "automatic_modern", "moped", "1998-2018", ["SI", "NL", "EU"],
  ENG("2T single, modified Colibri automatic engine (later A52)", 49, 2, "air", "automatic", [38, 43], designation="A52 (tomoshop fitment)"),
  "New tubular frame incorporating a 3.4 l tank; 'bicycle with auxiliary motor' category (1998 Road Traffic Safety Act). Long-running "
  "volume model: Flexer 25 SM (SI), Flexer XL/EX 25/45 (NL), Flexer Delivery (2018). Exhibited at Post Expo Paris 2005.",
  aka=["Flexer 25", "Flexer 45", "Flexer 25 SM", "Flexer XL", "Flexer EX", "Flexer Delivery"],
  facts=[F("power", "0,7 (1) @ 3800", A, "Tomos Flexer (1998) ... 0,7 (1) @ 3800 /min-1", "Flexer entry", "kW (KM)"),
         F("power_tms", "1 kW (0.7 KM)/3800 (as printed - units swapped vs archive)", T, "1 kW (0.7 KM)/3800", "Appendix Table 5"),
         F("vmax", 25, A, "25 km/h, 2 avtomatski", "Flexer entry", "km/h"),
         F("mass", 47, A, "Masa 47 kg", "Flexer entry", "kg"),
         F("tyres_2012", "2.5-16'' / 2.5-16''", "tomos_si_models_2012", "Prednja pnevmatika 2.5-16’’ Zadnja pnevmatika 2.5-16’’", "flexer-25-sm page"),
         F("mass_2012", 55, "tomos_si_models_2012", "Teža vozila 55 kg", "flexer-25-sm page", "kg"),
         F("engine_origin", "modified Colibri engine", T, "Powered by a modified Colibri engine. New tubular frame incorporates a 3.4 l fuel tank.", "Appendix Table 5")],
  year_evidence=[F("year", 1998, A, "Tomos Flexer (1998)", "Flexer entry"),
                 F("menu_2018", "Flexer, Flexer Delivery", "tomos_si_home_2018", "Flexer | ... | Flexer Delivery", "menu"),
                 F("bikez", "2003-2017", "bikez_models", "Tomos Flexer 2003-2017", "model list", tag="secondary", verified=False)], confidence="high")

E("standard", "Tomos Standard / Standard XL (25 / 45)", "automatic_modern", "moped", "c.2007-2018", ["NL", "SI"],
  ENG(MOD, 49, 2, "air", "automatic", designation="A52"),
  "Dutch-market staple (tomos.nl menus 2007-2016); in SI Standard XL 25 special offer 799 EUR (2012) and Standard 25 (2015-2018). "
  "TMS: 'Standard (same as with A3S, 1989)' - name also used earlier for an A3S-based model.",
  aka=["Standard 25", "Standard XL", "Standard XL 25", "Standard XL 45", "Standaard"],
  facts=[F("tyres", "2.5-16'' / 2.5-16''", "tomos_si_models_2012", "Prednja pnevmatika 2.5-16’’", "standard-25 page (2015)"),
         F("mass", 55, "tomos_si_models_2012", "Teža vozila 55 kg", "standard-25 page", "kg"),
         F("price_2012", "799 EUR incl. VAT", "tomos_si_home_2012", "Posebna cena znaša 799 € z vključenim DDV", "news")],
  year_evidence=[F("nl_2007", "Standard", "tomos_nl_menu_2007", "Over Tomos | Flexer | Standard | 25-Luxe e-start", "menu"),
                 F("nl_2016", "Standard 25, Standard XL 25, Standard XL 45", "tomos_nl_menu_2016", "Standard 25 | Standard XL 25 | Luxe EX 25 | Quadro EX 25 | Standard XL 45", "menu")], confidence="medium")

E("luxe", "Tomos Luxe (25-Luxe, 25-Luxe e-start, Luxe EX)", "automatic_modern", "moped", "2005-2018", ["NL", "SI"],
  ENG(MOD, 49, 2, "air", "automatic", designation="A52"),
  "Dutch 'snorfiets' (25 km/h) model; e-start version 2006/07; Luxe EX 25 to 2016 (NL) and 'Luxe' on tomos.si 2018.",
  aka=["25-Luxe", "Luxe e-start", "Luxe EX 25", "Luxe EX"],
  facts=[F("mass_ex", 54, "tomos_si_models_2012", "Gewicht van het voertuig 54 kg", "nl luxe-ex-25 page", "kg")],
  year_evidence=[F("nl_page_2005", "25luxe", "tomos_nl_menu_2007", "pages/model/25luxe (captured 2005-10-13)", "Wayback CDX"),
                 F("si_2018", "Luxe", "tomos_si_home_2018", "Flexer | Standard | Luxe", "menu")], confidence="medium")

E("quadro", "Tomos Quadro (e-start / EX, 25 / 45)", "automatic_modern", "moped", "c.2003-2018", ["NL", "SI"],
  ENG(MOD, 49, 2, "air", "automatic", designation="A52"),
  "Moped (bikez wrongly calls the 2003 Quadro 50 a scooter). Quadro e-start (NL 2007), Quadro EX 25/45 (2010-2016), 'Quadro' on tomos.si 2018.",
  aka=["Quadro 25", "Quadro 45", "Quadro e-start", "Quadro EX"],
  year_evidence=[F("nl_2007", "Quadro e-start", "tomos_nl_menu_2007", "Quadro e-start", "menu"),
                 F("si_2018", "Quadro", "tomos_si_home_2018", "Sprint Sport | Quadro | Classic", "menu"),
                 F("bikez", 2003, "bikez_models", "Tomos Quadro 50 2003 Scooter, 49 ccm", "model list", tag="secondary", verified=False)], confidence="medium")

E("classic_xl", "Tomos Classic XL (25) / Classic (2018)", "automatic_modern", "moped", "2011-2018", ["NL", "SI", "IT"],
  ENG(MOD, 49, 2, "air", "automatic", designation="A52"),
  "Retro moped with 2.5-16 wheels, 55 kg, oil pump ('serijsko vgrajena oljna črpalka'). Ridden across Spain (tomos.si 2016 news).",
  aka=["Classic XL 25", "Classic"],
  facts=[F("tyres", "2.5-16'' / 2.5-16''", "tomos_si_models_2012", "Prednja pnevmatika 2.5-16’’ Zadnja pnevmatika 2.5-16’’", "classic-xl-25 page"),
         F("mass", 55, "tomos_si_models_2012", "Teža vozila 55 kg", "classic-xl-25 page", "kg"),
         F("tank", "3,5 l (0,5 l reserve)", "tomos_si_models_2012", "3,5 l, od tega 0,5 l rezerva", "classic-xl-25 page")],
  year_evidence=[F("nl_2011", "classicxl page", "tomos_nl_menu_2010", "pages/model/classicxl (captured 2011-05-29)", "Wayback CDX"),
                 F("si_2012", "CLASSIC XL 25", "tomos_si_home_2012", "CLASSIC XL 25", "menu")], confidence="medium")

E("pack_r", "Tomos Pack'R (e-start / EX / 45)", "automatic_modern", "moped", "c.2006-2010", ["NL", "SI"],
  ENG(MOD, 49, 2, "air", "automatic", designation="A52"),
  "Utility moped with large carriers; tomoshop lists A35/A52 parts for Pack'R.",
  aka=["Pack'R e-start", "Pack'R EX", "Pack R 45"],
  year_evidence=[F("nl_2007", "Pack'R e-start", "tomos_nl_menu_2007", "Pack'R e-start", "menu"),
                 F("si_2009", "PACK R 45", "tomos_si_home_2009", "PACK R 45", "menu")], confidence="medium")

E("sport_r", "Tomos Sport'R / FunSport'R", "automatic_modern", "moped", "c.2007-2012", ["NL", "SI"],
  ENG(MOD, 49, 2, "air", "automatic", designation="A52"),
  "Sporty 16\" moped; FunSport'R 25 (SI 2009-2012): 2.5-16 tyres, 55 kg, 0.8 l oil tank.",
  aka=["Sport'R", "FunSport'R e-start", "Funsport R 25", "Fun sport"],
  facts=[F("oil_tank", 0.8, "tomos_si_models_2012", "Prostornina oljnega rezervoarja 0,8 l", "funsportr-25 page", "l")],
  year_evidence=[F("nl_2007", "Sport'R; FunSport'R e-start", "tomos_nl_menu_2007", "Sport'R | 25-Luxe e-start | Quadro e-start | Pack'R e-start | FunSport'R e-start", "Youngst'R page menu"),
                 F("si_2012", "FUNSPORT'R 25", "tomos_si_home_2012", "FUNSPORT'R 25", "menu")], confidence="medium")

E("youngst_r", "Tomos Youngst'R (25 / 45, Full, Racing, EX)", "automatic_modern", "moped", "2005-c.2013", ["NL", "SI"],
  ENG(MOD, 49, 2, "air", "automatic", designation="A55 (forum) / A35-A52 (dealer fitment)"),
  "Wide 12\" scooter-tyre moped: 120/70x12, front disc, mono-shock, 2-stage automatic, Euro-2 25/45 km/h; 1,149 EUR (NL 2007). "
  "Colours magic silver met./copper met. and black (25: also magic blue met.).",
  aka=["Youngster", "Youngst'R Full", "Youngst'R Racing 45", "Youngst'R EX"],
  facts=[F("tyres", "120/70 x 12", "tomos_nl_youngstr_2007", "Bandenmaat:| 120/70 x 12", "spec block"),
         F("mass", 55, "tomos_nl_youngstr_2007", "Gewicht:| 55 kg", "spec block", "kg"),
         F("tank", 3.5, "tomos_nl_youngstr_2007", "Tankinhoud:| 3,5 liter", "spec block", "l"),
         F("price_nl", "1.149 euro", "tomos_nl_youngstr_2007", "Prijs:| 1.149 euro", "spec block"),
         F("colours", "magic silver metallic/copper metallic, zwart; 25 km/h also magic blue metallic", "tomos_nl_youngstr_2007",
           "Verkrijgbaar in de kleurencombinatie magic silver metallic/copper metallic en zwart. De 25 km/u versie is ook leverbaar in magic blue metallic.", "text"),
         F("block", "A55", "tomosforum_youngstr", "verder heb je een A55 blok", "post 2017-05-09", tag="owner-measured", verified=False),
         F("mass_full_2012", 65, "tomos_si_models_2012", "Teža vozila 65 kg", "youngstr-full page", "kg")],
  year_evidence=[F("nl_2007", "Youngst'R page", "tomos_nl_youngstr_2007", "De nieuwe rage in Nederland. Dit volledig nieuwe ... model", "text"),
                 F("bikez", "2006-2008", "bikez_models", "Tomos Youngstr 2006-2008", "model list", tag="secondary", verified=False)], confidence="medium")

E("funtastic", "Tomos Funtastic (25 / 45)", "automatic_modern", "moped", "c.2006-2018", ["NL", "SI"],
  ENG(MOD, 49, 2, "air", "automatic", designation="A52/A55"),
  "12\" wide-tyre sister of Youngst'R (120/70-12, 65 kg); engine spec shared with Revival TS (forum).",
  aka=["FunTastic", "Funtastic 25"],
  facts=[F("tyres", "120/70-12''", "tomos_si_models_2012", "Prednja pnevmatika 120/70-12’’", "funtastic-25 page (2013)"),
         F("mass", 65, "tomos_si_models_2012", "Teža vozila 65 kg", "funtastic-25 page", "kg")],
  year_evidence=[F("nl_2007", "FunTastic", "tomos_nl_menu_2007", "FunTastic", "menu"),
                 F("si_2018", "Funtastic", "tomos_si_home_2018", "Racing TT | Funtastic | Alpino", "menu")], confidence="medium")

E("revival_ts", "Tomos Revival TS (A55)", "automatic_modern", "moped", "2004-2013", ["US", "SI", "NL"],
  ENG(MOD, 49, 2, "air", "automatic", [38, 43], designation="A55"),
  "Retro moped (US codes 81/82 2004-11); SI Revival TS 25/45: 2.5-17 front, 3.25-16 rear, 71 kg, oil pump.",
  aka=["Revival TS 25", "Revival TS 45", "Revival"],
  facts=[F("tyres", "2.5-17'' / 3.25-16''", "tomos_si_models_2012", "Prednja pnevmatika 2.5-17’’ Zadnja pnevmatika 3.25-16’’", "revival-ts-45 page"),
         F("mass", 71, "tomos_si_models_2012", "Teža vozila 71 kg", "revival-ts-45 page", "kg")],
  year_evidence=[F("us", "2004-07, 2008-09, 2010-11", "myrons_vin", "81 / 82 | Revival TS | 2004-07", "A55 table", tag="secondary", verified=False)], confidence="medium")

E("streetmate", "Tomos Streetmate / Streetmate R (25 / 45)", "automatic_modern", "moped", "2003-2013", ["SI", "NL", "US"],
  ENG(MOD, 49, 2, "air", "automatic", [38, 43], designation="A55 (US 2005-)"),
  "Youth moped with a tank-shaped storage box able to hold a helmet (tomos.si 2003). SI Streetmate 45: 2.75-17 / 3.25-16, 72 kg. US Streetmate 2005-11, R 2008-13.",
  aka=["Streetmate 25", "Streetmate 45", "Streetmate R"],
  facts=[F("tyres", "2.75-17'' / 3.25-16''", "tomos_si_models_2012", "Prednja pnevmatika 2.75-17’’ Zadnja pnevmatika 3.25-16’’", "streetmate-45 page"),
         F("mass", 72, "tomos_si_models_2012", "Teža vozila 72 kg", "streetmate-45 page", "kg"),
         F("storage", "tank shaped as storage for a helmet", "tomos_si_home_2003", "Njegov rezervoar je poudarjen in oblikovan tako, da lahko služi za odlaganje, vanj lahko shranimo celo čelado.", "home news")],
  year_evidence=[F("si_2003", "Streetmate news", "tomos_si_home_2003", "Streetmate je zaradi svojega zanimivega videza pisan na kožo predvsem mlajšim voznikom", "home news"),
                 F("us", "2005-11; R 2008-13", "myrons_vin", "79 / 80 | Streetmate | 2005-07 ... 93 / 94 | Streetmate R | 2008-09 ... 2010-13", "A55 table", tag="secondary", verified=False)], confidence="medium")

E("arrow", "Tomos Arrow / Arrow R", "automatic_modern", "moped", "2005-2008", ["US", "EU"],
  ENG(MOD, 49, 2, "air", "automatic", [38, 43], designation="A55"),
  "US A55 models (Arrow 2005-06, Arrow-R 2006-08).", aka=["Arrow-R"], confidence="medium",
  year_evidence=[F("us", "Arrow 2005-06; Arrow-R 2006-08", "myrons_vin", "76 / 77 | Arrow-R | 2006-08 ... 78 | Arrow | 2005-06", "A55 table", tag="secondary", verified=False)])

E("racing", "Tomos Racing / Racing TT (25 / 45)", "automatic_modern", "moped", "c.2006-2018", ["SI", "NL", "US (Racing TT 2017-18)"],
  ENG(MOD, 49, 2, "air", "automatic", [38, 43], designation="A55"),
  "12\" sport moped (120/70-12, 65 kg, oil pump). Racing TT from 2013 (SI) and US 2017-18 ('Agresiven in dinamičen').",
  aka=["Racing 25", "Racing 45", "Racing TT", "Racing TT 25"],
  facts=[F("tyres", "120/70-12''", "tomos_si_models_2012", "Prednja pnevmatika 120/70-12’’", "racing-25 page"),
         F("mass", 65, "tomos_si_models_2012", "Teža vozila 65 kg", "racing-25 page", "kg")],
  year_evidence=[F("si_2009", "RACING 25, RACING 45", "tomos_si_home_2009", "RACING 25| RACING 45", "menu"),
                 F("si_2018", "Racing TT", "tomos_si_home_2018", "RACING TT | Agresiven in dinamičen.", "home"),
                 F("us", "Racing TT 2017-18", "myrons_vin", "B1 | Racing TT | 2017-18 | pedal or kick (30)", "A55 table", tag="secondary", verified=False)], confidence="medium")

E("sprint_a55", "Tomos Sprint / Sprint Classic / Sprint Sport (A55)", "automatic_modern", "moped", "2007-2018", ["US", "SI", "EU"],
  ENG(MOD, 49, 2, "air", "automatic", [38, 43], designation="A55"),
  "Continuation of the A35 Sprint with A55 (US 2007-13 and 2017-18; Sprint Classic 2017-18); 'Sprint Sport' on tomos.si 2018. "
  "Cyclechaos gives 38.0 x 43.0 mm.",
  aka=["Sprint", "Sprint Classic", "Sprint Sport"],
  year_evidence=[F("us", "2007-13; 2017-18", "myrons_vin", "87 / 88 | Sprint | 2007-08 ... 2010-13 ... B1 | Sprint | 2017-18", "A55 table", tag="secondary", verified=False),
                 F("si_2018", "Sprint Sport", "tomos_si_home_2018", "Luxe | Sprint Sport | Quadro", "menu")], confidence="medium")

E("st_lx_a55", "Tomos ST / LX (A55, US)", "automatic_modern", "moped", "2007-2013", ["US"],
  ENG(MOD, 49, 2, "air", "automatic", [38, 43], designation="A55"),
  "Targa/Targa LX descendants with A55.", confidence="medium",
  year_evidence=[F("us", "2007-13", "myrons_vin", "89 / 90 | ST | 2007-08 ... 91 / 92 | LX | 2010-13", "A55 table", tag="secondary", verified=False)])

E("roadie", "Tomos Roadie", "automatic_modern", "moped", "2017-2018", ["SI", "EU"],
  ENG(MOD, 49, 2, "air", "automatic", designation="A55"),
  "Compact retro design ('Kompakten retro dizajn z občutkom', tomos.si 2018); bikez files it as a 49 cc scooter.",
  year_evidence=[F("si_2018", "Roadie", "tomos_si_home_2018", "ROADIE | Kompakten retro dizajn | z občutkom.", "home"),
                 F("bikez", 2017, "bikez_models", "Tomos Roadie 2017 Scooter, 49 ccm", "model list", tag="secondary", verified=False)], confidence="medium")

E("street_soul", "Tomos Street Soul (prototype)", "automatic_modern", "moped", "2005 (EICMA)", ["-"],
  ENG(MOD, 49, 2, "air", "automatic"),
  "Prototype shown at EICMA Milan, Nov 2005: new twin-tube frame concept ('nov koncept okvirja, dvocevni').", status="prototype", confidence="medium",
  facts=[F("eicma", "Stret Soul prototype, twin-tube frame", "tomos_si_home_2006", "Prva izmed Tomosovih novosti je model Stret Soul, prototip kolesa z motorjem popolnoma nove zasnove. Tomos je razvil nov koncept okvirja, dvocevni", "news 15.11.2005")])

E("xl45_taxxity", "Tomos XL45 Classic / Taxxity / Wizard (names to verify)", "automatic_modern", "moped", "unknown (2000s?)", ["NL?"],
  ENG(MOD, 49, 2, "air", "automatic"),
  "Names appear only in the en.wikipedia product list; not in tomos.nl/tomos.si menus captured (2007, 2010, 2013, 2016). Verify.",
  status="unverified", confidence="low",
  facts=[F("mention", "XL45 Classic, Taxxity, Wizard", "enwiki_tomos", "Quadro, Wizard, 2L, 3L, 4LT, XL45 Classic, Luxe, Funtastic / Fun sport, Pack'R, Youngst'R, Taxxity, Standaard", "Products", tag="secondary", verified=False)])

# =====================================================================================
# FAMILY puch_licence: Puch licence motorcycles & scooters 1955-1961, Norton 1970
# =====================================================================================
E("puch_sg_250", "Tomos-Puch 250 SG / SGA / SGS / SGSA", "puch_licence", "motorcycle", "1955-1961", ["YU"],
  ENG("2T, Puch 250 (licence) - TMS prints '45 x 78 single cylinder'; Puch 250 SG is generally described as a split-single (Doppelkolben) - VERIFY", 248, 4, "air (circulation)", "foot", [45, 78]),
  "First vehicle assembled by Tomos (1955: 137 built). A = electric starter. SG 13.8 KM / SGS 16.5 KM; 105/110 km/h; 16\" x 3.5\"; welded steel-sheet frame.",
  aka=["Puch SG 250", "Tomos Puch 250"],
  facts=[F("power", "SG/SGA 13.8 KM/5400; SGS/SGSA 16.5 KM/5800", T, "SG, SGA: 13.8 KM/5400 ... SGS, SGSA: 16.5 KM/5800", "Appendix Table 1"),
         F("vmax", "105 / 110", T, "SG, SGA: 105 ... SGS, SGSA: 110", "Appendix Table 1", "km/h"),
         F("mass_dry", "139 / 151", T, "SG / SGA: 139 /151 (dry weight)", "Appendix Table 1", "kg"),
         F("tyres", "16\" x 3.5\"", T, "16” x 3.5 ”", "Appendix Table 1"),
         F("dims", "1985 x 645 x 920", T, "1985 x 645 x 920", "Appendix Table 1", "mm"),
         F("production_1955", 137, T, "the first vehicle assembled was a Puch SG 250 motorcycle ... manufactured a total of 137 of these", "p.6", "units")],
  year_evidence=[F("first", 1955, T, "Production commenced on site in 1955; the first vehicle assembled was a Puch SG 250 motorcycle", "p.6"),
                 F("archive", "1956-1961", "dvotaktol_archive", "Tomos Puch 250 SG/SGA/SG/SGSA: 1956, 1957, 1958, 1959, 1960, 1961", "archive list", tag="secondary", verified=False)], confidence="high")

E("puch_sv_175", "Tomos-Puch 175 SV / SVS", "puch_licence", "motorcycle", "1956-c.1960", ["YU"],
  ENG("2T single, Puch 175 SV (licence)", 172, 4, "air (circulation)", "foot", [42, 62]),
  "Added 1956 (147 built that year). SV 10 KM / SVS 12.3 KM; 95/100 km/h; 111 kg dry; 16\" x 3.25\"; 11.5 l tank.",
  aka=["Puch SV 175", "Tomos Puch 175"],
  facts=[F("power", "SV 10 KM/5800; SVS 12.3 KM/6200", T, "SV: 10 KM/5800 ... SVS: 12.3 KM/6200", "Appendix Table 1"),
         F("vmax", "95 / 100", T, "SV: 95 SVS: 100", "Appendix Table 1", "km/h"),
         F("mass_dry", 111, T, "111 (dry weight)", "Appendix Table 1", "kg"),
         F("tyres", "16\" x 3.25\"", T, "16” x 3.25 ”", "Appendix Table 1"),
         F("production_1956", 147, T, "615 motorcycles (of which 147 were the SV 175s)", "p.7", "units")],
  year_evidence=[F("intro", 1956, T, "In 1956 the range was completed with the introduction of the SV 175 motorcycle", "p.9"),
                 F("table", 1957, T, "Tomos Puch 175 SV ... Year 1957", "Appendix Table 1")], confidence="high")

E("puch_rl_125_galeb", "Tomos-Puch RL 125 Galeb (scooter)", "puch_licence", "scooter", "1955-1957", ["YU"],
  ENG("2T single, Puch RL 125 (licence)", 121, 3, "air, forced", "hand", [52, 57]),
  "Scooter; 124 built in 1955; replaced by SR/SRA 150. 'Galeb' = seagull.",
  aka=["Puch RL 125", "Galeb"],
  facts=[F("power", "5.1 KM/5100", T, "5.1 KM/5100", "Appendix Table 1"),
         F("vmax", 75, T, "75", "Appendix Table 1", "km/h"),
         F("mass", 100, T, "100 (with fuel)", "Appendix Table 1", "kg"),
         F("tyres", "12\" x 3.25\"", T, "12” x 3.25 ”", "Appendix Table 1"),
         F("production_1955", 124, T, "together with 124 RL 125 scooters and 100 mopeds", "p.7", "units")],
  year_evidence=[F("table", 1957, T, "Tomos Puch RL 125 Galeb ... 1957", "Appendix Table 1")], confidence="high")

E("puch_sr_150_galeb", "Tomos-Puch SR / SRA 150 Galeb (scooter)", "puch_licence", "scooter", "1958-1960 (TMS text: 1955-1960)", ["YU"],
  ENG("2T single, Puch SR 150 (licence)", 147, 3, "air, forced", "hand", [57, 57]),
  "Better-performing replacement of RL 125; SRA = electric starter. TMS (p.35) compares it to the 50 cc 15 SL: 'They both deliver 4.4 kW (6hp) of power and offer a maximum speed of 85km/h' (the table gives 80 km/h).",
  aka=["Puch SR 150", "SRA 150", "Galeb 150"],
  facts=[F("power", "6 KM/5500", T, "6 KM/5500", "Appendix Table 1"),
         F("vmax", 80, T, "80", "Appendix Table 1", "km/h"),
         F("mass", 102, T, "102 (with fuel)", "Appendix Table 1", "kg")],
  year_evidence=[F("table", 1958, T, "Tomos Puch SR / SRA 150 Galeb ... 1958", "Appendix Table 1"),
                 F("text", "1955-1960", T, "the Tomos-Puch Galeb SR 150 scooter (engine capacity 147cm3) manufactured between 1955-1960", "p.35")], confidence="high")

E("norton_tn750_fastback", "Tomos Norton TN 750 Fastback", "puch_licence", "motorcycle", "1970", ["YU"],
  ENG("4T parallel twin, Norton Commando 750 (cooperation)", 745, 4, "air", "foot", [73, 89]),
  "Cooperation product (TMS Table 1 'from cooperation'): Norton Commando Fastback sold as Tomos. 43 kW (58.5 KM)/6800, 200 km/h, 185 kg dry.",
  status="rebadge / cooperation",
  facts=[F("power", "43 kW (58.5 KM) / 6800", T, "43 kW (58.5 KM) / 6800", "Appendix Table 1"),
         F("vmax", 200, T, "200", "Appendix Table 1", "km/h"),
         F("mass_dry", 185, T, "185 (dry weight)", "Appendix Table 1", "kg"),
         F("tyres", "front 19\" x 3\"; rear 19\" x 3.5\"", T, "front 19” x 3”, rear 19” x 3.5”", "Appendix Table 1")],
  year_evidence=[F("year", 1970, T, "Tomos Norton TN 750 Fastback ... Year 1970", "Appendix Table 1")], confidence="high")

# =====================================================================================
# FAMILY misc_special: scooters, electric, kids off-road, 4T 125s, racing, prototypes
# =====================================================================================
E("tsr_50", "Tomos TSR 50 (scooter)", "misc_special", "scooter", "1997", ["SI"],
  ENG("2T single, CVT scooter engine (cooperation product)", 49.4, "CVT", "air, forced", "variator", [41, 37.4]),
  "Listed by TMS under 'from cooperation' - not a Tomos-designed engine. Disc front, 10\" x 3.5\" wheels, electric + kick start, under-seat storage.",
  status="cooperation",
  facts=[F("bore_stroke", "41 x 37.4", T, "TSR 50 ... 41 x 37.4", "Appendix Table 1", "mm"),
         F("power", "2.5 kW (3.4 KM) / 6800", T, "2.5 kW (3.4KM) / 6800", "Appendix Table 1"),
         F("power_archive", "2,2 (3,4) @ 6800", A, "TSR 50 (1997) ... 2,2 (3,4)@ 6800 /min-1", "TSR 50 entry", "kW (KM)"),
         F("vmax", 50, A, "50 km/h, brezstopenjski variator", "TSR 50 entry", "km/h"),
         F("mass_dry", 78, T, "78 (dry weight)", "Appendix Table 1", "kg")],
  year_evidence=[F("year", 1997, T, "TSR 50 Year ... 1997", "Appendix Table 1")], confidence="high")

E("meri_4", "Tomos Meri 4 (scooter, unverified)", "misc_special", "scooter", "unknown", ["YU"],
  ENG("2T single", 49, 4, "air", "foot"),
  "sl.wiki only: 49 cc scooter, 4-speed foot shift, 48 km/h, 65 kg, built at Tori. Verify.", status="unverified", confidence="low",
  facts=[F("mention", "Meri 4 scooter 4-speed 48 km/h 65 kg built at Tori", "slwiki_tomos", "Meri 4 | not stated | 49 cc | 4 (foot) | Scooter; 48 km/h; 65 kg; built at Tori", "model list", tag="secondary", verified=False)])

E("nitro_twister", "Tomos Nitro 50 / 125 and Twister 50 / 125 (scooters)", "misc_special", "scooter", "2011-2016", ["SI", "IT"],
  ENG("scooter engines, origin not verified (likely bought-in)", "50 / 125", "CVT", "?"),
  "Scooter line on tomos.si 2011-2016 menus ('SCOOTER LINIJA'); summer promotion 2011. Manufacturer of the engines/chassis not documented.",
  aka=["Nitro 50", "Nitro 125", "Twister 50", "Twister 125"], status="bought-in (to verify)", confidence="medium",
  year_evidence=[F("si_2011", "NITRO 125| NITRO 50| TWISTER 125| TWISTER 50", "tomos_si_home_2011", "SCOOTER LINIJA| ... NITRO 125| NITRO 50| TWISTER 125| TWISTER 50", "menu"),
                 F("si_2016", "NITRO 50 | NITRO 125 | TWISTER 50 | TWISTER 125", "tomos_si_home_2016", "NITRO 50 | NITRO 125 | TWISTER 50 | TWISTER 125", "menu")])

E("whizzrd_50", "Tomos Whizzr'd 50 (scooter, unverified)", "misc_special", "scooter", "2003", ["?"],
  ENG("2T scooter", 49, "CVT", "?"), "bikez only.", status="unverified", confidence="low",
  year_evidence=[F("bikez", 2003, "bikez_models", "Tomos Whizzr'd 50 2003 Scooter, 49 ccm", "model list", tag="secondary", verified=False)])

E("e_lite", "Tomos E-lite / E-lite 45 (electric scooter)", "misc_special", "e-bike", "2011-2018", ["SI", "NL"],
  ENG("electric, brushless DC motor", None, "1 (automatic) + reverse", "-"),
  "Electric scooter: 25/45 km/h, reverse gear, electric stand, cruise control (NL); range 60 km (1 battery) / 110 km (2) at 17 km/h avg; "
  "80/100-10 tyres; 63 kg. NL price 3,548 EUR, 3,099 EUR with second 20 Ah pack offer.",
  aka=["E-lite 25", "E-lite 45", "Elite"],
  facts=[F("motor", "Elektro motor DC brezščetni", "tomos_si_models_2012", "MOTOR| Elektro motor DC brezšcetni", "elite page"),
         F("vmax", "25/45", "tomos_si_models_2012", "Maksimalna hitrost| 25/45 km/h", "elite page", "km/h"),
         F("range", "60 km (1 bat.) / 110 km (2 bat.) @ 17 km/h", "tomos_si_models_2012", "Ena baterija:| 60 km|(ob povprecni hitrosti 17 km/h)| Dve bateriji:| 110 km", "elite page"),
         F("tyres", "80/100-10", "tomos_si_models_2012", "Prednja pnevmatika| 80/100-10", "elite page"),
         F("mass", 63, "tomos_si_models_2012", "Teža| 63 kg", "elite page", "kg"),
         F("price_nl", "3548 EUR; 3099 EUR with 20 Ah dual pack", "tomos_nl_menu_2013", "Tomos E-lite met dubbel accu pakket voor € 3099,-", "news")],
  year_evidence=[F("si_2011", "E-LITE 25, E-LITE 45; Miss Slovenia 2011 handover", "tomos_si_home_2011", "PREDAJA TOMOSOVEGA E-LITA NAJLEPŠI SLOVENKI | 11.7.2011", "news"),
                 F("si_2018", "E-lite under 'Električna vozila'", "tomos_si_home_2018", "Električna vozila | E-lite", "menu")], confidence="high")

E("mc_series", "Tomos MC 36 / MC 50 Junior / MC 50 Senior / MC 50 Senior Pro / MC 80 (kids off-road)", "misc_special", "enduro", "2003-2010", ["SI", "NL", "US"],
  ENG("2T single, automatic (MC 50: 38x43, CDI, Dell'Orto 14-12 per bikez)", "36 / 49 / 80", 2, "air", "automatic", [38, 43]),
  "Three versions of a new MC series announced 2003 (tomos.si); MC 50 Junior ages 4-7, Senior/Senior Pro 7-10 (Tomos text via bikez). MC 50 Senior Pro (NL 2007).",
  aka=["MC36", "MC50 Junior", "MC50 Senior", "MC 50 Senior Pro", "MC80"],
  facts=[F("announcement", "three versions of a new MC series", "tomos_si_home_2003", "Oblikovali smo tri različice, popolnoma nove serije majhnih dvokoles Tomos MC", "home news"),
         F("engine", "49 cc, 38.0 x 43.0, CDI, 2-speed", "bikez_mc50", "49.0 ccm single cylinder, two-stroke ... 38.0 x 43.0 mm ... CDI ... 2-speed", "2005 MC 50 Senior Pro", tag="secondary", verified=False)],
  year_evidence=[F("nl_2007", "MC 50 Junior; MC 50 Senior Pro", "tomos_nl_menu_2007", "MC 50 Junior | MC 50 Senior Pro", "menu"),
                 F("bikez", "MC 50 2005-2010; MC 80 2005-2010; MC 36 2005", "bikez_models", "Tomos MC 36 2005 ... MC 50 2005-2010 ... MC 80 2005-2010", "model list", tag="secondary", verified=False)], confidence="medium")

E("se_sm_125", "Tomos SE 125 F / SM 125 F / SM 125 Replica Cup (4-stroke)", "misc_special", "enduro", "2007-2008", ["SI", "EU"],
  ENG("4T single 125 cc (supplier not verified)", 125, 5, "air", "foot"),
  "Off-road 125 line ('OFF ROAD 125CCM' on tomos.si 2009); Replica Cup tied to the Tomos supermoto cup. Engine maker unknown - check. SM = supermoto, SE = enduro.",
  aka=["Enduro SE 125 F", "Supermotard SM 125 F", "SM 125 Replica Cup", "125 Replica Cup"],
  facts=[F("spec", "125 cc air-cooled 4T single, 5-speed, e+kick start; Replica Cup 116 kg dry", "bikez_se_sm125", "125cc, air-cooled, single-cylinder four-stroke ... 5-speed ... Dry weight is 116 kg", "2007 SM 125 Replica Cup", tag="secondary", verified=False)],
  year_evidence=[F("si_2009", "ENDURO SE 125 F| SM 125 REPLICA CUP| SUPERMOTARD SM 125 F", "tomos_si_home_2009", "ENDURO SE 125 F| SM 125 REPLICA CUP| SUPERMOTARD SM 125 F", "menu"),
                 F("bikez", "2007-2008", "bikez_models", "Tomos SE 125 2007-2008 ... Tomos SM 125 2007-2008", "model list", tag="secondary", verified=False)], confidence="medium")

E("racer_colibri_special_d3_d5", "Tomos Colibri Special / D3 / D5 (works road racers)", "misc_special", "motorcycle", "1959-1961", ["racing"],
  ENG("2T single, Puch MS 50 based racing engine", 49, "3-5", "air", "foot", [38.5, 43.0]),
  "First international winners. D3 (1959, 2 built, 3-speed, ~95 km/h); D5 (1960-61, 4+4 built, 5-speed, 7-8 hp @12000, 120-130 km/h). "
  "Dell'Orto 18 mm.", status="racing", aka=["Colibri Special", "D3", "D5"],
  facts=[F("d5_power", "1st ver.: 5.1 (7) / 12000; 2nd ver.: 5.9 (8) / 12000", T, "1st ver.: 5.1 (7) / 12000 ... 2nd ver.: 5.9 (8) / 12000", "Table 6", "kW (HP)/rpm")],
  year_evidence=[F("years", "D3 1959; D5 1960/1961", T, "D3 ... 1. – 1959 ... D5 1. – 1960 2. – 1961", "Table 6")], confidence="high")

E("racer_d5s", "Tomos D5 S (production racer)", "misc_special", "motorcycle", "1962", ["racing (sold)"],
  ENG("2T single racing", 49, 5, "air", "foot", [38.0, 43.0]),
  "Mass-produced racer (100 built) to popularise motor sport: 6.2 kW (8.5 HP) @12000, Dell'Orto 18.", status="racing (production)",
  facts=[F("built", 100, T, "No. of produced vehicles ... 100", "Table 6", "units"),
         F("power", "6.2 (8.5) / 12000", T, "6.2 (8.5) / 12000", "Table 6", "kW (HP)/rpm")],
  year_evidence=[F("year", 1962, T, "D5S ... 2nd series – 1962", "Table 6")], confidence="high")

E("racer_d6_d7_d9_dm", "Tomos D7 / D9 / D6 / DMS / DM GP (works racers)", "misc_special", "motorcycle", "1962-1980", ["racing"],
  ENG("2T single racing (air then water cooled; rotary disc on later)", 49, "6-9", "air / water", "foot"),
  "D7 1962 (7-speed, ~140 km/h); D9 1965 (9-speed, fibreglass monocoque, 39 kg); D6 1967-69 (12 built 1st ver.); D6 1971-72; DMS 1976-77 "
  "(20 built for sale); DM GP 1977-80 (water-cooled, rotary disc, up to 13.2 kW/18 HP @15500, ~185 km/h; European champion 1982).",
  status="racing", aka=["D7", "D9", "D6", "DMS", "DM GP", "GP 78/79"],
  facts=[F("dms_built", 20, T, "DMS ... 20 ... For sale to the factory team", "Table 6 (gen. 8)", "units"),
         F("dmgp_power", "13.2 (18) / 15500", T, "2nd and 3rd ver.: 13.2 (18) / 15500", "Table 6 (gen. 10)", "kW (HP)/rpm")],
  year_evidence=[F("years", "1962-1980", T, "D7 1. – 1962 ... DM GP 1. - 1978 2. – 1979 3. - 1980", "Table 6")], confidence="high")

E("proto_scooter_1961", "Tomos CVT scooter prototype (50 / 100 cc)", "misc_special", "scooter", "c.1961", ["-"],
  ENG("2T single, CVT belt drive, electric start", "50 / 100", "CVT", "air"),
  "Own-design scooter with variable belt transmission, electric starter, metal or plastic legshields; never mass-produced (TMS).",
  status="prototype", confidence="high",
  facts=[F("description", "CVT, e-start, 50 or 100 cm3", T, "fitted with a variable belt transmission (CVT), an electric starter and either metal or plastic legshields and was to be offered in two versions (engine capacity 50 or 100cm3)", "p.23")])

E("proto_mobi", "Tomos Mobi 1 / Mobi 2 (prototypes)", "misc_special", "moped", "early 1960s; Mobi 2 1965", ["-"],
  ENG("2T auxiliary motor (Mobi 1 friction roller, Velosolex-like; Mobi 2 centrifugal clutch + chain)", 49, 1, "air"),
  "Two bicycle-with-auxiliary-motor prototypes; neither produced (TMS).", status="prototype", confidence="high",
  facts=[F("mobi2", 1965, T, "The Mobi 1 prototype was however followed by the Mobi 2 prototype in 1965.", "p.25")])

E("proto_175_twin", "Tomos 175 cc modular twin (T 175 prototype)", "misc_special", "motorcycle", "1975", ["-"],
  ENG("2T parallel twin made of two 90 Electronic units", 175, 5, "air"),
  "In final testing when the 90 Electronic was announced (Zagreb Fair 1975); sl.wiki cites 'Tomos T 175 prototip'.", status="prototype", confidence="high",
  facts=[F("description", "two-cylinder 175 cm3 from paired 90 cc units", T, "a motorcycle based around the same design but fitted with a two-cylinder engine built in a modular fashion with a capacity of 175cm3 was in the final stages of testing", "p.37")])


# =====================================================================================
FAMILIES = [
    dict(id="apn", priority=1,
         name="APN / A-ON / Alpino - 4-speed foot-shift mopeds (1972-2017)",
         engine="Tomos 'new generation' 49 cc 2T, 38 x 43 mm, fan-cooled, 4-speed foot shift; 1.84-1.85 kW @5000 (APN 4M-6S); "
                "late versions CDI + Dell'Orto PHVA 14",
         frame="welded steel-sheet (pressed) spine frame of Puch MS 50 lineage; APN 6 new frame; APN 6S improved frame and swing-arm",
         why="User's flagship (APN-6). One engine and one frame concept spanning 45 years: A-ON -> APN 4 (H/K/KS/M/MS) -> APN 6 -> 6S -> Alpino -> "
             "Alpino 45 / Hip Hop. Best primary data in this pass: factory 1986 APN 6 leaflet and APN 4 M/MS tech table (CR, torque, suspension travel), "
             "TMS Table 4, factory archive, parts catalogues APN 4 / 4 H / APN 6 / Alpino + 'Tehnično navodilo Tomos APN 6' on dvotaktol. "
             "Tuning culture documented (TMS p.32: young owners 'often re-tuned them in their garages to increase their power')."),
    dict(id="automatic_a3", priority=2,
         name="Automatic A3 / A35 / Colibri - 2-speed automatic mopeds (1968-2006)",
         engine="Anker Laura 48 cc (1968-77); then Tomos A3 49 cc 38 x 43 (2 centrifugal clutches, 2-speed automatic), A3E, A35 (Colibri-improved, reed), "
                "Colibri ('A5')",
         frame="Automatic 1: tubular; A3: welded sheet-metal frame incl. tank; Colibri/Targa/Sprint: new tubular / panelled frames",
         why="The automatic family sold in YU, NL, IT and the US ('Bullet'/Targa/Sprint), 1968-2006. Many documents (TMS Table 5, factory "
             "leaflets 1984-87 EN/NL/IT, A3 parts catalogue + 'Navodilo za popravilo agregata Tomos A3', US VIN tables). Big tuning "
             "aftermarket (tomoshop lists A35/A52 65 cc 44 mm and 70 cc 45 mm cylinders)."),
    dict(id="colibri_puch", priority=3,
         name="Colibri (Puch MS 50 licence) and Dutch 2L/3L line (1956-1972)",
         engine="Puch MS 50 / VS 50 licence 49 cc 38 x 43, fan-cooled, 2- or 3-speed hand (twist-grip) shift",
         frame="welded steel-sheet (pressed) frame, 23\" wheels (Scooter 12\")",
         why="Origin of Tomos and the T12 - most popular moped in 1960s Yugoslavia (31,950 built in 1966). Very well documented: TMS Table 2, "
             "factory archive, 1959 repair manuals, 1960-65 owner's manuals, Colibri parts catalogues SLO/ENG, special-tool catalogue 1964."),
    dict(id="t14_t15", priority=4,
         name="Colibri 14 / 15 'new generation', Sprint, 90 Electronic, Dutch 4L (1969-1983)",
         engine="Tomos new-generation 49 cc 38 x 43, 4-5-speed foot, forced (14, 4L) or ram-air (15, Sprint) cooling, 3-6 hp; 90 cc 48 x 48 (E90)",
         frame="pressed-steel (14V-15 SL) then tubular 'C' frames from 1974 (14 TLC, 15 Sprint, 15 SLC, E90)",
         why="The sporty 1970s Tomos (15 SL 85 km/h, 122 hp/l; Sprint with thyristor ignition; 90 Electronic) and the Dutch 4L, the most popular "
             "NL Tomos. Same engine core as APN, so most engine geometry is shared with family 1. Docs: TMS Table 3, archive, 14TL/15 SLC/15 Sprint/"
             "90 Electronic parts catalogues, 15 SL owner's manual, 1976 range brochure, E90 wiring diagrams."),
    dict(id="bt50_ctx", priority=5,
         name="BT 50 / AT / ATX / NTX / CTX 80 and Cross 50 - 5-speed sport & enduro (1973-1999)",
         engine="new-generation 49 cc 38 x 43, 5-speed (Cross: competition timing); CTX 80: 80 cc from 90 Electronic",
         frame="Cross 50 Junior tubular frame (Janez Imperl), developed for AT/ATX/BT; CTX square tube",
         why="Enduro DNA that fits the app (big-single enduros already in the garage): CTX 80, ATX 50 C, Cross 50 Junior. Workshop manual "
             "'Navodilo za popravilo Tomos AT 50, BT 50, ATX 50, NTX 50' and 'Navodilo za popravilo Tomos CTX 80', parts catalogues BT 50 N/S, "
             "ATX 50c, ATX/NTX 50 UK, CTX 80, Cross 50 Junior; factory leaflets 1973/78/85/88."),
    dict(id="automatic_modern", priority=6,
         name="Late automatic mopeds A52 / A55 (1998-2018)",
         engine="A52 / A55 49 cc 2-speed automatic with oil pump (Colibri/A35 descendants)",
         frame="tubular 16\" (Flexer, Standard, Luxe, Quadro, Classic XL), 12\" wide-tyre (Youngst'R, Funtastic, Racing), 16-17\" retro (Revival, Streetmate, Sprint)",
         why="Final Koper/Epe range, sold to 2018 (NL, SI, US). Factory web pages (2005-2018) with spec tables; parts catalogues for Flexer, Classic XL, "
             "Quadro, Racing, Standard 25 XL, Streetmate 45, Youngstr XL, Revival TS 45 on dvotaktol. Lower 'original look' interest, but easy wins."),
    dict(id="puch_licence", priority=7,
         name="Puch licence motorcycles & scooters (1955-1961) + Norton TN 750 (1970)",
         engine="Puch 250 SG/SGS (248 cc), 175 SV/SVS (172 cc), RL 125 / SR 150 Galeb scooters; Norton 745 cc 4T twin",
         frame="welded steel-sheet (SG, SV), tubular (Galeb)",
         why="Historically important first products (first vehicle 1955 = SG 250) but few documents found so far beyond TMS Table 1 and the archive; "
             "Puch's own documentation can fill engine data (licence)."),
    dict(id="misc_special", priority=8,
         name="Scooters, electric, kids off-road, 125 4T, racing and prototypes",
         engine="various: CVT scooters (TSR 50, Nitro/Twister - bought-in), electric E-lite, MC kids automatics, 125 4T (SE/SM), D-series racers",
         frame="various",
         why="Completeness. Racing D-series (TMS Table 6) is great for 'Tomos history' content and sound (rotary-valve water-cooled 50 at 15,500 rpm). "
             "Bought-in scooters and the 125 4T line are low priority for OEM-accurate modelling."),
]


def main():
    ids = [e["id"] for e in ENTRIES]
    assert len(ids) == len(set(ids)), "duplicate ids"
    fam_ids = {f["id"] for f in FAMILIES}
    cats = {"moped", "motorcycle", "enduro", "scooter", "e-bike"}
    for e in ENTRIES:
        assert e["family"] in fam_ids, e["id"]
        assert e["category"] in cats, e["id"]
        for f in e["facts"] + e["yearEvidence"]:
            assert f["src"] in SOURCES, (e["id"], f["src"])
    for f in FAMILIES:
        f["members"] = [e["id"] for e in ENTRIES if e["family"] == f["id"]]
    used = sorted({s for e in ENTRIES for s in e["sources"]})
    nfacts = sum(len(e["facts"]) + len(e["yearEvidence"]) for e in ENTRIES)
    nver = sum(1 for e in ENTRIES for f in e["facts"] + e["yearEvidence"] if f["verified"])
    out = {
        "meta": {
            "title": "Tomos two-wheeler lineup (Tomos d.o.o., Koper, 1954-2019)",
            "task": "tomos-lineup", "compiled": "2026-12-17",
            "schema": "entry = {id, name, aka[], years (display string), markets[], engine{type, cc, gears, cooling, shift?, boreStroke_mm?, intake?, designation?}, "
                      "family, category (moped|motorcycle|enduro|scooter|e-bike), status, notes, confidence (high|medium|low), yearEvidence[], facts[], sources[]}; "
                      "fact = {k, v, unit?, src, loc, quote, tag, verified}",
            "verifiedRule": "verified=true only for values read by this task in a factory document (leaflet, factory web page) or in the TMS museum book "
                            "(which cites factory production data). Wikipedia, club, dealer and database values are verified=false.",
            "counts": {"entries": len(ENTRIES), "families": len(FAMILIES), "facts": nfacts, "factsVerified": nver,
                       "sourcesUsed": len(used)},
            "markets": "YU = Yugoslavia (to 1991), SI = Slovenia, NL = Netherlands (Tomos Nederland, Epe), US, DE, IT, UK, SE, CH, EU = generic export",
        },
        "families": sorted(FAMILIES, key=lambda f: f["priority"]),
        "entries": ENTRIES,
        "sources": {k: v for k, v in SOURCES.items()},
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print(f"wrote {OUT}: {len(ENTRIES)} entries, {len(FAMILIES)} families, {nfacts} facts ({nver} verified), {len(used)} sources used")
    for f in sorted(FAMILIES, key=lambda f: f["priority"]):
        print(f"  {f['priority']}. {f['id']}: {len(f['members'])}")


if __name__ == "__main__":
    sys.exit(main())
