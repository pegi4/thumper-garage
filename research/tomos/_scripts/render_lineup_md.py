#!/usr/bin/env python3
"""Render research/tomos/LINEUP.md from research/tomos/lineup.json (our own file) + fixed narrative.
Run: python3 -I render_lineup_md.py
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
d = json.load(open(os.path.join(ROOT, "lineup.json"), encoding="utf-8"))
E = d["entries"]
FAM = d["families"]
SRC = d["sources"]
C = d["meta"]["counts"]

SHORT = {
    "tms_brovinsky_2015": "TMS", "tomos_si_archive_2004": "ARH04", "tomos_si_archive_2017": "ARH17",
    "tomos_si_models_2012": "SI-web", "myrons_vin": "Myron", "bikez_models": "bikez", "puch66_history": "P66",
    "slwiki_tomos": "slwiki", "slwiki_apn6": "slwiki", "slwiki_apn4": "slwiki", "slwiki_ctx80": "slwiki",
    "enwiki_tomos": "enwiki", "dvotaktol_archive": "DVT", "dvotaktol_catalogues": "DVT-cat",
    "vintagemoped_frameno": "P66U", "puch66_frameno": "P66", "tomosmotorji": "fan", "tomoshop_a35_a52": "tomoshop",
    "tomosforum_youngstr": "forum", "bikez_se_sm125": "bikez", "bikez_mc50": "bikez",
}


def short(s):
    if s in SHORT:
        return SHORT[s]
    if s.startswith("kok_"):
        return "KOK:" + s[4:]
    if s.startswith("tomos_si_home"):
        return "SI-web" + s[-5:].replace("_", "")
    if s.startswith("tomos_nl"):
        return "NL-web"
    return s


def keydata(e):
    want = ["power", "compression_ratio", "vmax", "mass_dry", "mass", "tyres", "bore_stroke"]
    got = {}
    for f in e["facts"]:
        if f["k"] in want and f["k"] not in got:
            u = f.get("unit", "")
            got[f["k"]] = f"{f['v']}{(' ' + u) if u and u not in ('kW (KM)', '') else ''}"
    lab = {"power": "P", "compression_ratio": "CR", "vmax": "v", "mass_dry": "m", "mass": "m", "tyres": "tyres", "bore_stroke": "BxS"}
    parts = []
    for k in want:
        if k in got and not (k == "mass" and "mass_dry" in got):
            parts.append(f"{lab[k]} {got[k]}")
    return "; ".join(parts)


def eng(e):
    g = e["engine"]
    cc = g.get("cc")
    cc = "-" if cc is None else f"{cc} cc"
    bs = g.get("boreStroke_mm")
    bs = f" {bs[0]}x{bs[1]}" if bs else ""
    sh = g.get("shift", "")
    des = g.get("designation", "")
    return f"{cc}{bs}, {g['gears']}-sp {sh}".strip() + (f" [{des}]" if des else "")


L = []
w = L.append
w("# Tomos two-wheeler lineup (Tomos d.o.o., Koper, 1954-2019)")
w("")
w("Compiled by the `tomos-lineup` research task on 2026-12-17. Machine-readable twin: [`lineup.json`](lineup.json) "
  "(built by `_scripts/build_lineup.py`; this file is rendered from it by `_scripts/render_lineup_md.py`).")
w("")
w(f"**Counts:** {C['entries']} lineup entries in {C['families']} families; {C['facts']} sourced facts "
  f"({C['factsVerified']} verified in a factory document or the TMS museum book); {C['sourcesUsed']} sources.")
w("")
w("Rules followed: public sources only; every value in `lineup.json` carries `src` + `loc` + `quote` + `tag` + `verified`. "
  "Downloads are under `research/tomos/raw/` (gitignored) and were read only with `python3 -I` scripts in `_scripts/`. "
  "An entry is one model or one tight model group as the factory documents group it (e.g. 'APN 4 K / KS'); "
  "market-only renames are separate entries when they have their own documents (US Bullet, Dutch 4L).")
w("")
w("## 1. Key sources (what the lineup rests on)")
w("")
w("| Short | Source | Why it matters |")
w("|---|---|---|")
w("| TMS | Brovinsky, *Motorcycles from Koper*, Technical Museum of Slovenia 2015 (dLib `URN:NBN:SI:DOC-8N2BUC8S`, PDF + text in `raw/dlib/`) | Museum history plus **Appendix of Tables**: per-model year, bore x stroke, power, gears, ignition, brakes, tyres, weight, dims for every production family 1955-1999 and the racers. Cites factory production data. Backbone of this file. |")
w("| ARH04 / ARH17 | tomos.si 'Arhiv Tomosovih mopedov' (Wayback 2004-06-25) and 'Arhiv vozil' (2017) | The factory's own model archive 1956-1999 (model years, vmax/gears, cc, power, mass). Same list later copied by the Dvotaktol club. |")
w("| KOK:* | Tomos leaflets digitised by Osrednja knjižnica Srečka Vilharja Koper on dLib.si (free access; ~40 items incl. outboards, saws) | Primary factory spec blocks: APN 6 1986 (T-01-038-SL), APN 4 M/MS, 1976 range brochure (CR, power, rpm for APN 4, A3, NT, 15 SL, Sprint, Cross, E90, Tricikel), Colibri (Giugiaro), A3 1984-87 EN/NL/IT, BT 50 1985, BT/ATX 1988, Cross 1973/78, 14 TL 1980, PTT 77. |")
w("| SI-web / NL-web | tomos.si menus and model pages 2003-2018; tomos.nl 2005-2016 (Wayback) | Late range: which names existed when, with factory spec tables (Alpino 45, Hip Hop, Flexer, Racing, Revival TS, Streetmate, E-lite...). |")
w("| Myron | Myron's Mopeds US VIN/model-code table | US model names and years (A3, A3E, A35, A55; Bullet, Targa, Sprint, Arrow, Streetmate...). |")
w("| P66 / P66U | Puch66 club history; Puch66-Utrecht frame/type-approval list | Dutch line (Standaard, Silverstreak, 2L/3L, 4L, Sprint, S1, APN-6 NL) and NL type-approval numbers. |")
w("| slwiki / enwiki / bikez / fan / forum | Wikipedia, bikez.com, tomosmotorji, tomosforum.nl | Secondary; used for gaps only and flagged `verified:false`. |")
w("")
w("## 2. Company timeline (sourced)")
w("")
w("| Date | Event | Source |")
w("|---|---|---|")
for row in [
    ("16/27 Jul 1954", "Tomos founded (Sežana district decision; name TOMOS first in a council decision of 27.7.1954)", "slwiki_tomos"),
    ("1954", "Licence contract with Steyr-Daimler-Puch signed by first director Franc Pečar; contract range: MS 50 moped, RL 125 scooter, 250 SG / SGS motorcycles. Factory moved to Koper (5 Oct 1954, sl.wiki)", "TMS ch.1-2; slwiki_tomos"),
    ("1955", "Production starts in Koper; first vehicle a Puch SG 250; 137 SG 250 + 124 RL 125 + 100 mopeds built", "TMS ch.1"),
    ("1956", "SV 175 added; 1,721 mopeds, 615 motorcycles, 532 scooters built; Moto Guzzi-licence Herkul tricycle 1956-61 (310 units)", "TMS ch.1-2"),
    ("1959", "Factory opened by Tito; >17,000 Colibris, first export (1,750 to Sweden); Citroën assembly contract 21 Jul 1959", "slwiki_tomos; TMS ch.2, p.20"),
    ("1961", "Colibri T 12 shown at Belgrade fair; 1966: 31,950 T12 = 70.2 % of moped output", "TMS p.20-21"),
    ("1966", "Tomos Nederland (ex-NV Vedezo, importer since 1960) starts production in Epe", "puch66_history; enwiki_tomos"),
    ("1967", "Supply contract with Anker Laura (NL) -> Tomos Automatic", "TMS p.28"),
    ("1969", "Own 'new generation' engine in production (Colibri 14V)", "TMS p.26"),
    ("1970-73", "A3 Automatic documented 1970 (Klement Vuga), Automatic 1 then A3 in 1973", "TMS p.30-31"),
    ("1972", "A-OS / A-ON 'cycles with auxiliary motor' -> APN line", "TMS p.31-32"),
    ("1974", "Tubular 'C' frames on road models; 15 Sprint announced", "TMS p.34"),
    ("1975-79", "90 Electronic (announced Zagreb 1975, ended 1979); US distribution from 1975-76", "TMS p.37; myrons_vin"),
    ("1981", "APN 6, first of the modernised range", "enwiki_tomos; slwiki_apn6"),
    ("1985-88", "BT 50 (1985), ATX 50 C and CTX 80 (1988)", "TMS tables"),
    ("1989", "Giugiaro-styled Colibri automatic", "TMS Table 5; KOK"),
    ("1998", "Company joins Hidria group; Flexer launched", "slwiki_tomos; ARH04"),
    ("2005", "EICMA: Street Soul prototype; Post Expo Paris: Hip Hop", "tomos_si_home_2006"),
    ("2011", "E-lite electric scooter; Nitro/Twister scooter line", "tomos_si_home_2011"),
    ("2013", "Last year Tomos USA sold mopeds (2014-16 no US importer; 2017-18 return)", "myrons_vin"),
    ("23 Nov 2015", "Sold to MPO Moto d.o.o., Celje", "slwiki_tomos"),
    ("2018", "Last factory web range: Flexer, Standard, Luxe, Sprint Sport, Quadro, Classic, Roadie, Racing TT, Funtastic, Alpino, Hip Hop, Flexer Delivery, E-lite", "tomos_si_home_2018"),
    ("3 Jan 2019", "Bankruptcy proceedings opened (end of production). Later brand owner (e.g. 'Tomos Worldwide B.V.') NOT verified", "slwiki_tomos; enwiki_tomos"),
]:
    w(f"| {row[0]} | {row[1]} | {row[2]} |")
w("")
w("## 3. Model families (research and modelling order)")
w("")
w("| # | Family id | Members | Engine | Frame | Why this priority |")
w("|---|---|---|---|---|---|")
for f in FAM:
    w(f"| {f['priority']} | `{f['id']}` | {len(f['members'])} | {f['engine']} | {f['frame']} | {f['why']} |")
w("")
w("Per-family research folders (same file set as a big bike) should be `research/tomos/<family-id>/`, e.g. `research/tomos/apn/` with the APN 6 (1986, YU) as the first target variant.")
w("")
w("## 4. Lineup by family")
w("")
w("Columns: id | model | years | markets | engine (cc, bore x stroke, gears, shift, [designation]) | key factory data (P power kW (KM) or KM @ rpm, CR compression, v top speed km/h, m mass kg, tyres) | confidence | sources (short codes, §1). Full quotes are in `lineup.json`.")
for f in FAM:
    w("")
    w(f"### {f['priority']}. `{f['id']}`: {f['name']}")
    w("")
    w("| id | Model | Years | Markets | Engine | Key data | Conf. | Sources |")
    w("|---|---|---|---|---|---|---|---|")
    for e in E:
        if e["family"] != f["id"]:
            continue
        name = e["name"]
        if e["status"] != "production":
            name += f" *({e['status']})*"
        srcs = ", ".join(sorted({short(s) for s in e["sources"]}))
        w(f"| `{e['id']}` | {name} | {e['years']} | {', '.join(e['markets'])} | {eng(e)} | {keydata(e)} | {e['confidence']} | {srcs} |")
    w("")
    w("<details><summary>Notes</summary>")
    w("")
    for e in E:
        if e["family"] == f["id"]:
            aka = f" (aka {', '.join(e['aka'])})" if e["aka"] else ""
            w(f"- **{e['name']}**{aka}: {e['notes']}")
    w("")
    w("</details>")

w("")
w("## 5. Engine designations (cheat sheet)")
w("")
w("| Designation | What | Used in | Source / confidence |")
w("|---|---|---|---|")
for row in [
    ("Puch MS 50 / VS 50 licence", "49 cc 38x43, fan-cooled, 2-speed then 3-speed hand (twist-grip) shift", "Colibri VS 50 ... T 12, T 13, T 03, Scooter, A-OS, NL 2L/3L", "TMS Table 2 - high"),
    ("'New generation' (14V, 1969)", "49 cc 38x43, 3-6 speed foot shift with Tomos gear-change/reverse mechanism, 1-6 hp, forced or ram-air cooling", "14/15, A-ON, APN 4/6/6S, Alpino, Hip Hop, PTT 77, Tricikel, Cross 50, BT/AT/ATX/NTX, NL 4L", "TMS p.25-26 - high"),
    ("90 cc (E90)", "48x48 enlargement of the new-generation engine; modular 175 cc twin prototype; reduced to 80 cc for CTX 80", "90 Electronic, CTX 80", "TMS p.37; KOK 1976 - high"),
    ("Anker Laura M48", "48 cc 40x38, single-speed automatic", "Automatic T/TT/N/NT (1968-77), NL M48", "TMS Table 5; KOK 1976 - high"),
    ("A3", "49 cc 38x43, 2-speed automatic with two centrifugal clutches; CR 8.5:1, 2 KS @5500 (1976)", "Automatic 1 (1-speed), A3/K/M/MS/ML/S/L/SL, US A3/Bullet to 1989", "TMS; KOK 1976 - high"),
    ("A3E", "A3 update (US 1989-91)", "US A3E Bullet / TT / TTLX", "Myron - medium"),
    ("Colibri engine ('A5')", "improved Automatic engine with reed valve, 1.8 kW (2.4 KM) @5200", "Colibri 1989-97; carried to Targa/Sprint/Standard; modified in Flexer", "TMS; KOK Colibri - high (designation 'A5' only sl.wiki - low)"),
    ("A35", "US/EU 1991/92-2006 successor of A3 (Colibri-derived)", "A35 Bullet, Colibri (US), Sprint, Targa/LX, ST/LX, TT Classic, Revival, TX50/Super Tom", "Myron - medium"),
    ("A52", "late 2-speed automatic sharing parts with A35", "Flexer, Sport'R, Pack'R, Youngst'R, Funtastic, Standard... (dealer fitment)", "tomoshop - low/medium"),
    ("A55", "2004-2018 automatic with oil pump; all US models by 2007", "Arrow, Streetmate, Revival TS, Sprint, ST, LX, Racing TT, Youngst'R (forum)", "Myron; forum - medium"),
]:
    w(f"| {row[0]} | {row[1]} | {row[2]} | {row[3]} |")
w("")
w("## 6. Conflicts found and how they are recorded")
w("")
for t in [
    "**APN 6 compression**: factory leaflet 1986 and APN 4 M/MS leaflet both say **6,5 : 1**; sl.wiki says 5.5:1. The 2012 factory page for Alpino 45 / Hip Hop says 10.0 : 1 (later engine or a different measuring convention). All three are kept with their sources.",
    "**APN 4 MS power** in the factory web archive reads '4,4 (6) @ 8200' - a copy-paste of the 15 SLC line. Dvotaktol and TMS give 1.8 kW (2.5 KM) @5000. The typo is noted in the source record.",
    "**motorradundreisen.de APN 6** (2-speed, 1975, 17\", Sežana) contradicts every factory document; rejected (source kept with 'rejected').",
    "**APN 6 years**: sl.wiki 1981-1987 (APN 6S 1988-2012); TMS/archive model years 1986, 1989 (6S 1987, 1996); museum Žeravica 1981-1986 (search snippet only). Display: APN 6 1981-1987, APN 6S 1988-2012.",
    "**CTX 80**: TMS text 1988-1993; sl.wiki 1988-1998; archive model years 1988, 1989, 1996, 1998.",
    "**90 Electronic top speed**: 104 km/h (TMS text), 100 km/h (TMS table and 1976 brochure), 105 km/h (archive). Years 1976-1979 (TMS text) vs archive list to 1980.",
    "**Flexer power**: archive '0,7 (1) @ 3800' (kW (KM)) vs TMS table '1 kW (0.7 KM)' - units swapped in one of them; 0.7 kW / 1 KM is self-consistent.",
    "**Galeb SR 150 years**: TMS table 1958; TMS text 'manufactured between 1955-1960'.",
    "**Puch 250 SG engine**: TMS prints '45 x 78 (two-stroke, single cylinder)'; Puch's 250 SG is generally known as a split-single - flagged for the Puch documentation pass, not changed.",
    "**Automatic NT displacement**: 1976 brochure OCR reads '43 ccm' with 40 x 38 mm (= 47.8 cc); archive and TMS say 48 cc. Treated as an OCR error.",
    "**4L years**: puch66 'eind 1968 tot 1983'; en.wiki 1969-1980.",
]:
    w(f"- {t}")
w("")
w("## 7. Deliberately not in the two-wheeler lineup")
w("")
w("- Moto Guzzi-licence **Herkul** delivery tricycle (1956-61, 310 built) - three-wheeler (TMS p.9). The 1976 **Tomos Tricikel** is kept (APN-engined) but flagged.")
w("- Citroën cars (1959-1972, then Cimos), outboard motors (T 3.5 ... T 18), UMO stationary engines, chain saws (Tomos 650 etc.), Husqvarna co-operation, SV 3 ski lift - all in the Koper library dLib set but not two-wheelers.")
w("- Third-party bikes with Tomos engines (e.g. Finnish **Solifer**, TMS p.38; Rog Pony Express used Laura/Puch engines, not Tomos).")
w("")
w("## 8. Best documents found for the next (per-family) tasks")
w("")
w("All on public pages; Dvotaktol items are on https://www.dvotaktol.com/tomos-katalogi (download area `index.php?option=com_osdownloads`). Not downloaded in this task except where a local path is given.")
w("")
w("| Family | Parts catalogues (katalog rezervnih/nadomestnih delov) | Manuals | Leaflets / photos |")
w("|---|---|---|---|")
for row in [
    ("apn", "Colibri APN 4; APN-4 / APN-4 H; APN 4; **APN 6**; Alpino; A8-Hip Hop PTT", "**Tehnično navodilo Tomos APN 6**; Navodila 14 TLS/TLC/APN 4/APN 4H; Navodilo za uporabo **APN 6S Alpino**", "KOK APN 6 1986 (T-01-038-SL), KOK APN 4 M/MS, 1976 range brochure, APN 6 poster (DVT), SI-web Alpino 45/Hip Hop pages"),
    ("automatic_a3", "Automatic N (Anker Laura); A3; A3M; Colibri 1995; Targa LX; Classic XL", "Navodila Automatic N; Anker Laura M48 repair; **Automatic 3 tehnično navodilo**; **Navodilo za popravilo agregata Tomos A3**", "KOK A3 1984-87 (EN/NL/IT), A3 Disco NL, Colibri Giugiaro, Automatic 1 leaflet (DVT)"),
    ("colibri_puch", "Colibri MS VS 50; Colibri SLO; Colibri 03/12/T03/T12 ENG", "Priročnik za popravilo Colibri VS 50 (1959); Navodila za popravilo Colibri 01-04, 11-12 (1959); owner's manuals 1960, 1963, 1964, 1965; Colibri tehnično navodilo; special-tool catalogue 1964", "Colibri VS/K/S/MS 50 leaflet; 'Moped Colibri 50 ccm' leaflet; KOK 'Sa Tomosom na Arktik' (T12)"),
    ("t14_t15", "Colibri 14 VN; 14M; 14TL; Colibri 15; 15 SLC; 15 Sprint; 90 Electronic; ST50", "Navodila Colibri 14 VN; **Tehnično navodilo 14 M, 15 SLC**; Colibri 15; Colibri 15 SL; Sprint owner's manual", "KOK 14 TL 1980, KOK PTT 77, 1976 brochure; Colibri 15 SL/Sport/Touring leaflets; E90 poster and wiring diagrams (DVT)"),
    ("bt50_ctx", "Cross 50 Junior; BT 50 N; BT 50 S; ATX 50c; ATX 50 UK; NTX 50 UK; CTX 80 (DVT, also slwiki ref)", "**Navodilo za popravilo Tomos AT 50, BT 50, ATX 50, NTX 50**; BT 50 S tehnično navodilo; **Navodilo za popravilo CTX 80**", "KOK Cross 50 1973/1978, KOK BT 50 1985, KOK BT/ATX 1988, BT 50 - ATX 50 poster (DVT)"),
    ("automatic_modern", "Flexer (25); Quadro; Racing; Standard 25 XL; Streetmate 45; Youngstr XL; Revival TS 45", "Revival owner's manual; Sprint owner's manual", "SI-web and NL-web model pages 2005-2018 (`raw/wayback/models/`)"),
    ("puch_licence", "(none found yet; use Puch factory documents)", "-", "TMS Table 1; archive photos"),
    ("misc_special", "-", "Nitro 50 owner's manual; Twister owner's manual (DVT)", "TMS Table 6 (racers); SI-web E-lite"),
]:
    w(f"| `{row[0]}` | {row[1]} | {row[2]} | {row[3]} |")
w("")
w("## 9. Gaps")
w("")
for t in [
    "Exact production start/end per model is mostly 'model years shown' (factory archive) - real spans need factory production overviews (TMS cites 'Overview of production 1955-1962 / 1963-69 / 1970-77', not public).",
    "1990s-2000s Slovenian domestic range between Colibri (1997) and the 2009 web menu is thin (tomos.si captures before 2009 show news only; 'Katalog dvokoles' PDF link on the 2006 site not yet fetched).",
    "Dutch range 1975-2005 (Epe production, A3/A35 NL variants, AT 50, NTX 50, S1, Classic, 25-Luxe) - needs Tomos Nederland brochures/RDW type approvals; tomosforum.nl has the Dutch NTX/ATX workshop manual PDF (cited by sl.wiki).",
    "German market (Mofa/Mokick names) and Italian market suffixes (GB/BS/BK/AR/AL) not decoded.",
    "Unverified names kept as `status: unverified`: APN 7, Colibri Mosco, Meri 4, Funky, TS 50, XL45 Classic/Taxxity/Wizard, Whizzr'd 50.",
    "Supplier of the 125 cc 4-stroke SE/SM line and of the Nitro/Twister scooters not documented.",
    "Post-2019 brand owner and any electric products after 2019 not verified.",
    "Moped Army wiki (Tomos pages) is behind a Cloudflare browser check - not used (no captcha solving).",
]:
    w(f"- {t}")
w("")
w("## 10. Paid / library-only items (not bought)")
w("")
w("| Item | Where | Price |")
w("|---|---|---|")
w("| J. P. Grom, *Tomos: skozi zgodovino z 204 km/h* (2013; 576 pp, >500 photos; racing history) | Slovenian bookshops / COBISS libraries | not found |")
w("| Glavić & Vidmar, *Tomos (1954-2019): naši mopedi* (cited by sl.wiki; title/authors unconfirmed by search) | bookshops / libraries | not found |")
w("| Vlasta Beltram, *Moped, ki te ne pusti na cedilu* (2012) | libraries | not found |")
w("| *20 let Tomosa* (Tomos, 1974) - TMS source for development history | Dvotaktol has a scan listed ('20 let Tomosa ... 1974') | free (club site) |")
w("")
w("## 11. Files written by this task")
w("")
w("- `research/tomos/LINEUP.md` (this file), `research/tomos/lineup.json`")
w("- `research/tomos/_scripts/build_lineup.py`, `render_lineup_md.py`, `html2text.py`, `dlib_results.py`, `dlib_item_summary.py`")
w("- `research/tomos/raw/` (gitignored): `wayback/` (tomos.si 2003-2018, tomos.nl 2004-2016, archive pages, `models/` 2012-2018 model pages), "
  "`dlib/` (Brovinsky 2015 PDF + text, 1976 range brochure PDF, `items/` OCR text of 51 Koper-library Tomos items, search result pages)")
w("")
open(os.path.join(ROOT, "LINEUP.md"), "w", encoding="utf-8").write("\n".join(L))
print("wrote LINEUP.md", len(L), "lines")
