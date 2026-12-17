# Tomos (Koper, Slovenia): sources hub

This file was compiled by the `tomos-sources-hub` research task on 2026-12-17. It maps **where original Tomos documents live** (archives, libraries, museums, club wikis, dealers, official-site copies, people) so that the per-family researchers (`research/tomos/<family-id>/`) can go straight to the right files.

- Machine-readable list of every document found: [`_hub/document-index.json`](_hub/document-index.json) (118 entries; each has title, type, language, family, URL, size, holder, access, licence, status). Builder: `_hub/_scripts/build_document_index.py`, which reads only the hub's raw captures.
- Raw captures (index pages, file lists, OCR texts, HEAD results) are under `_hub/raw/` (gitignored, 22 MB). Nothing downloaded was executed. Downloaded text was read with `python3 -I` scripts kept in `_hub/_scripts/`.
- Family ids used below (`apn6`, `automatic-a3`, `colibri-t12` …) are **provisional**. `LINEUP.md` / `lineup.json` (a separate task) defines the canonical ids.
- Source-tag vocabulary as in `research/INDEX.md`: `oem-manual`, `oem-brochure`, `aftermarket-spec`, `owner-measured`, `derived`, `estimated`. Two extra tags are used here: `archive` (an institution holding originals) and `community` (club or forum material that is not a factory document).

Access codes used in the tables:

| Code | Meaning |
|---|---|
| **P** | Public, direct download, no login |
| **P\*** | Public, but needs a trick (session cookie, browser headers, Wayback). The trick is described in §9. |
| **V** | View only (online viewer; download behind a captcha form, so not used) |
| **L** | Login or lending account needed. Not used, per the rules. |
| **$** | Paid |
| **O** | Offline: physical archive or museum, visit or request needed |

---

## 1. Best documents first (quick start)

| # | Document | Why it matters | Where | Access |
|---|---|---|---|---|
| 1 | **26 factory parts catalogues "Katalog rezervnih delov Tomos …"** (PDF scans, 0.6 to 8.7 MB each). They include **APN6** (4.2 MB) and **APN6S Alpino** (8.7 MB), APN4, Colibri T12/T12N, Colibri 15, Colibri A5, 14TL, 14TL/15TL/14TLS, 15 SLC, 90 Electronic, A3 SL/L/S, A3MS/A3ML, A35S/L/SL, ATX 50C, BT 50 S, CTX 80, Alpino, Sprint/Targa, Racing, Flexer 25 XL, Hip Hop, Youngster, 3 outboard catalogues and the UMO 04 engine. | These are original Slovenian factory parts books with exploded views and part numbers, i.e. the "fiche" equivalent of the big bikes. They give the most model coverage of any single source. | https://obnovi.si/sl-si/information/katalogi-rezervnih-delov. Files are at `https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20<model>.pdf`. All 26 answered HEAD 200 on 2026-12-17 (`_hub/raw/obnovisi/heads.tsv`). | P |
| 2 | **tomosforum.nl wiki: 13 PDFs plus about 12 page-image series**. The PDFs are exploded views for **APN 6**, APN 4, Colibri T12, Colibri ATM, ATX, BT 50 N, BT 50 S, TX 50/Super Tom, Flexer and the Tomos 3 outboard; the Tomos A3 werkplaatsboek (9.3 MB); the AT50/BT50/ATX/NTX workshop manual; and the AT50/ATX instruction manual. The image series are the 4L werkplaatsboek (40 pp), "Alles over 4L" (49), the bedienings- en onderhoudshandleiding (49), Streetmate parts (44) and workshop (25) manuals, A35 manual pages (43), the AT50 onderdelencatalogus (23), 4L exploded views (18) and Revival 2003 exploded views (16). | Second independent copy of factory parts books (a cross-check source), plus workshop manuals in Dutch and English. | https://wiki.tomosforum.nl (category pages *Handleidingen*, *Exploded Views*, *Elektrische Schema's*). The full file list (831 files) came from the MediaWiki API and is saved in `_hub/raw/tomosforum/allimages_full.json`. | P |
| 3 | **APN 6 S (227.110) "REZERVNI DELI"**, 42 pages, A4, scanned 2008 (watermark www.obnovi-si.si). | The flagship's parts book. I opened it to identify it: page 1 is the cover, page 3 an engine-case exploded view with reference numbers. | https://wiki.tomosforum.nl/images/7/7b/APN_6_Exploded_V.pdf (986 KB) | P |
| 4 | **dLib.si: 46 digitised Tomos factory leaflets and brochures, 1966-1992** (Koper central library collection), each with PDF and OCR text. 23 are vehicle brochures. They include the **1986 APN 6 leaflet** (print code `T-01-038-SL`, Gorenjski tisk Kranj 1986) with a spec table, a 1976 range brochure (APN 4/4H/4K, 14 TLS/TLC, 15 SL, Sprint, 90 Electronic, Automatic, Cross 50), APN 4 M/MS (1981), 14 TL (1980), PTT '77, Cross 50 Junior (1973, 1978), BT 50 (1985), BT 50 S + ATX 50 C (1988), Colibri A5 (1989), Automatic 3M/3MS/3ML (EN 1984-87, IT 1987) and NL Snorfiets A3 DG Disco/A3 B/ATX (1989). | Original side photos and original spec tables for "the original look". All are free to view. | https://www.dlib.si (search `keywords=tomos`). The index with year, holder and file sizes is in `_hub/raw/dlib_index.json`; OCR texts are in `_hub/raw/dlib_txt/`. | P\* |
| 5 | **Brovinsky, B. (2015) *Motorcycles from Koper***, Technical Museum of Slovenia, ISBN 978-961-6464-45-1. It has an appendix of spec tables for every production model, drawn from the factory brochures. | The authoritative lineup and history from the national museum curator. It is the backbone for `LINEUP.md`. | https://www.dlib.si/details/URN:NBN:SI:DOC-8N2BUC8S (PDF 7.3 MB + TXT 152 KB). Original URL (per its CIP record): `http://www.tms.si/fck_files/file/Motorcycles_from_Koper.pdf`. A Slovenian edition is mentioned in search results ("an English and a Slovenian edition … sold out … now freely accessible online") but was not found on dLib. | P |
| 6 | **Tomos Colibri / A35 workshop manual** (Tomos Koper, English, distributor stamp 1977mopeds.com). It contains technical data, special tools, transmission, magneto, carburettor, exhaust, cylinder/piston/reed valve, crankshaft, frame, wheels and the oil pump. | The factory workshop manual for the A35 automatic engine. Its first page already gives "38 x 43 mm / 49 ccm / 9,1:1 / 1,45 kW (5200 min-1) / 3,5 Nm (3500 min-1)" for the Colibri. | https://archive.org/download/manualzilla-id-6026062/6026062.pdf (12.2 MB) | P |
| 7 | **Official tomos.si "Prenosi" (downloads) page, 2016-2018, via the Wayback Machine**: factory spare-parts manuals for Streetmate 45 (236260-A26BBC), Revival TS 45 (236360-A26BBB), Flexer 25 (236820-A24D), Youngst'r XL (A26BAC), Classic XL (A34BAE), Standard 25 XL (A34DAA), Quadro 25 EX (A34DAG), Racing 25/45 (A26BAF00), Alpino 45, Hip Hop (241100-A86BAA), Nitro 125, Twister 50/125; owner's manuals for Nitro and Twister; product catalogue 2016; press tests. | Late-model (A35/A55 era) factory parts books carrying factory model codes. | `_hub/raw/wayback/cdx_pdf_tomos.si.txt` (49 archived PDFs, 30 of them on the 2016 WordPress site). Example: `https://web.archive.org/web/20180820134151/http://www.tomos.si:80/wp-content/uploads/2016/12/236260-A26BBC-STREETMATE-45-Spare-parts-manuals.pdf` | P\* |
| 8 | **Zagradnik, M. (1986) "Tehnična dokumentacija delovne organizacije Tomos Koper"**, *Arhivi* IX/1-2, pp. 12-14. | Describes the factory's drawing archive. See §3. | https://www.arhivsko-drustvo.si/wp-content/uploads/Arhivi_p/Arhivi_1986_1-2.pdf. Downloaded to `_hub/raw/arhivi1986/` with a text extract. | P |
| 9 | **Lucky 2 Strokes free PDFs**: Tomos A3 Engine Repair Manual (6.2 MB), Bullet Owners Manual (1.7 MB), Targa/Targa LX Spare Parts (3.3 MB), Tomos Moped Advertisements (5.4 MB). | US-market A3 workshop manual, plus an ad collection useful for the look. | Index: https://www.lucky2strokes.com/Free-Moped-Repair-Manuals-s/2067.htm. Files: `http://www.luckymopedmanuals.com/manuals/tomos/<name>.pdf` | P\* |
| 10 | **RDW open data** (Dutch vehicle register): 67,395 registered Tomos vehicles, 185 trade names, and 416 distinct type/variant/execution rows carrying EU type-approval numbers (e.g. `e12*92/61*0011*02` for A3), wheelbase (cm), kerb and ready-to-ride mass, and max design speed (25/45 km/h). | Homologation-level data for the post-1990s models, one row per variant. | API: `https://opendata.rdw.nl/resource/m9d7-ebf2.json?merk=TOMOS`. Aggregates are saved in `_hub/raw/rdw/`. | P |

---

## 2. Online repositories (holdings, by site)

### 2.1 Slovenian and ex-Yugoslav

| Site | What it holds | Models | Doc types | Years | Lang | Format / quality | Licence / access | URL |
|---|---|---|---|---|---|---|---|---|
| **obnovi.si** (Slovenian Tomos parts shop; formerly obnovi-si.si; phone 041 316 512 on the site) | 26 factory **Katalog rezervnih delov** PDFs (list in §1 #1). The shop categories also cover Colibri 01-04, Colibri T11/T12/T13, Colibri 14 V/14 TLS, APN 4S/4M/4MS/7, APN 6/6S (479 items), Alpino, ATX 50, 14M/15 SLC/15 SL/E90, BT 50, CTX 80, Avtomatik A3/A35/A5, Avtomatik T/TT (Laura), Flexer, Junior, Puch MS 50/DS 50, outboards, Rog Pony Express. | About 25 families from Colibri to Youngster | `oem-manual` parts catalogues; shop listings with photos | 1950s-2010s | sl (Tomos catalogues are often multilingual; check each) | PDF scans, 0.6 to 8.7 MB, file dates 2026-11-03 | No licence stated; factory copyright. P | https://obnovi.si/sl-si/information/katalogi-rezervnih-delov |
| **dLib.si** (Digital Library of Slovenia, NUK) | 51 image-type "Tomos" records: 46 with PDF+TXT from **Osrednja knjižnica Srečka Vilharja Koper** (factory leaflets 1966-1992, covering vehicles, outboards, chainsaws, pumps and UMO engines) and 5 NUK records (posters/photos: Cross 50 Junior 1974, range poster 1976 "TOMOS plakat z modeli koles in motorjev", AT 50 1985, Colibri 1989, SV3 ski-lift) with metadata but no file. Also 8 books/articles: *Motorcycles from Koper* (2015), *Zajec na motorju / A rabbit on a motorbike* (2015 children's book), *Izgradnja socialističnega Kopra: pečat Tomosa…* (2021), *Strokovna ekskurzija v Tomos* (1986), *CITROEN-TOMOS servis* (1975). dLib also holds Yugoslav-era patent specifications (seen under keyword "motorna kolesa"; Tomos-assigned patents not yet searched). | APN 4, APN 6, 14 TL, 15 SL, Sprint, 90 Electronic, Automatic A3 (3M/3MS/3ML/A3 DG/B), Colibri T12/A5, Cross 50/Junior, BT 50/BT 50 S, ATX 50 C, PTT '77, AT 50 | `oem-brochure` | 1966-1992 | sl, sr-hr, en, it, nl, de, fr | PDF 0.3-5 MB, OCR text | "Prost dostop" (free access); dLib terms of use; no reuse licence. P\* | https://www.dlib.si/results/?query=%27keywords%3dtomos%27&pageSize=100 |
| **Technical Museum of Slovenia (TMS), Bistra** | *Motorcycles from Koper* permanent exhibition and the **TMS TOMOS collection**: brochures, the photo collection, the Motorcycle collection (e.g. a 1957 Herkul 192 brochure), the prototype collection, and **"TMS archive, Tomos technical documentation"**. Examples from the book: a file and drawing by Erik Mihevc of a combined spring/hydraulic shock absorber (book note 22); a 1978 drawing of the Tomos 350 Military by Viktor Jakomin, "original held by TMS". | All | `archive`, `oem-brochure`, drawings | 1954-2019 | sl | Physical | O. Contact the museum. | https://www.tms.si/?p=3795 ; 2025 Colibri A5 article: https://www.tms.si/en/2025/12/03/tomos-a5-colibri-slovenian-technology-and-italian-design-at-the-technical-museum-of-slovenia/ |
| **Pokrajinski arhiv Koper / Regional Archives Koper** | Fonds **SI_PAK/1046 "TOMOS Koper archive collection"**. "Construction and technical documentation" was found in the Tomos Institute building before its 2023 demolition, along with "technical drawings" and "thousands of negatives, slides and photographs". The page says "water leaks, mould, and pests left irreparable damage" and that archiving and digitising are "far from complete". Exhibition *Tomos Drives into (Oblivion) Archives* (2025; also shown in Maribor and Pivka). | All | `archive`: drawings, photos | 1954-2019 | sl | Physical, partly being digitised | O. Contact the archive (Kapodistriasov trg 1, Koper). | https://www.parkvojaskezgodovine.si/en/tomos-drives-into-oblivion-archives/ |
| **Osrednja knjižnica Srečka Vilharja Koper** (local-studies dept.) | The physical originals behind the 46 dLib leaflets. Probably more uncatalogued Tomos ephemera. | | `oem-brochure` | | | Physical | O | (dLib "Izvor" field) |
| **slo-tech.com forum** (sub-forum "Na cesti") | Owner threads: APN 6s problems (t672315), APN6 exhaust (t750478), Tomos points ignition to electronic (t144805), "Friziranje avtomatika" (tuning, t62871), carburettor (t526500), Flexer magneto (t628731) | APN 6, Automatic, Flexer | `community` | 2000s-2020s | sl | HTML | Public read | https://slo-tech.com/forum/t672315/0 |
| **Official tomos.si (Wayback)** | 2001-2018 official site: "Arhiv Tomosovih mopedov" (2004) and "Arhiv vozil" (2017) model archive with year, top speed, gears, cc, power and mass for every model since 1956 (already captured by the lineup task in `research/tomos/raw/wayback/`); "Prenosi"/downloads (2012-2018) with parts manuals; `downloadfile.aspx?fileid=…` PDFs 2008-2011 (16 files, 0.15-3.1 MB, titles not yet resolved); NL downloads page 2014 with *Katalog_NL_2011_LR.pdf*. | Mostly 1990s-2018 | `oem-manual`, `oem-brochure` | 2001-2018 | sl/en/nl/it | PDF | P\* via web.archive.org | `_hub/raw/wayback/cdx_pdf_tomos.si.txt` |
| **olx.ba "PIK SHOP"** (Bosnian Tomos parts seller) | Individual new parts listings for APN 6, T12 and others | | `aftermarket-spec` (part photos) | current | bs | HTML | Public | e.g. https://olx.ba/artikal/75613705 |

### 2.2 Netherlands and Belgium

Tomos Nederland B.V. assembled at **Epe** from 1966. The NL-only snorfiets (S1) and 4L were built there.

| Site | What it holds | Doc types | Lang | Access | URL |
|---|---|---|---|---|---|
| **tomosforum.nl**: forum (phpBB, sub-forums *Techniek, Opvoeren, Uitlaten, Uiterlijk, Elektra, Crossers, Sprinters/racers, English/Deutsch*) and **wiki** (MediaWiki) | 831 wiki files. Categories: *Handleidingen* (4L, A3, A35, AT50/BT50/ATX/NTX, Revival workshop manuals; Streetmate info and tuning), *Exploded Views* (4L, A35 I/II, A3, A5 membraan engine data, APN 4, **APN 6**, AT 50, ATX, BT 50 N, BT 50 S, Colibri ATM, Colibri T12, Dellorto SHA, Flexer, Revival 2003, Streetmate, T3, TX 50/Super Tom), *Elektrische Schema's* (A3, A35, A35 e-start, Revival, Revival 2009, Streetmate, universal), *Verschillen* (A3 vs A5 block, spark-plug table, brom/snor/HD head differences, Tomos engine-block differences), *Opvoeren* (about 40 tuning how-tos including port maps and timings, squish, carb 14/15 mm, Puch cylinder on Tomos, choosing an exhaust) | `oem-manual` copies + `community` | nl (some en/de) | P. API: `https://wiki.tomosforum.nl/api.php?action=query&list=allimages` | https://wiki.tomosforum.nl/index.php?title=Hoofdpagina |
| **Tomoshop.nl** (Dutch webshop; NL/EN/DE) | Info-center: **exploded views** for Tomos A3, Classic (A35), Classic XL, Flexer, Flexer XL and Funsport'R, split into per-assembly pages (electronics, lighting, wheels, fork, frame/swingarm, seat/exhaust, carb intake, kickstart axle, main shaft, crankshaft, engine). Clickable diagram numbers link to products with part numbers. Also a wiring diagram, a 25-vs-45 km/h differences article, oil mixture, spark plugs, and aftermarket ignition manuals (PVL, HPI, MVT, Selettra KZ). Model shops cover Classic, Deluxe, Flexer, Funtastic, NTX50/AT50, Oldtimer 2L/4L, Pack'R, Quadro, Revival, Standard, Streetmate, Youngst'r. | `aftermarket-spec` + reproduced `oem-manual` diagrams | nl/en/de | P | https://www.tomoshop.nl/en-gb/info-center/tomos-exploded-views |
| **tomos-parts.nl** (shop linked from tomosforum), **freshparts.nl** ("Tomos original products" collection), **tomosmopedparts.nl** (4L/4TL/T4L, 2L/2E, 3L/3E oldtimers) | Current part numbers and photos | `aftermarket-spec` | nl | P | https://www.tomos-parts.nl , https://freshparts.nl/en/collections/tomos-original-products |
| **RDW open data** | See §1 #10. Note that old mopeds (first admitted before 2006 re-registration) mostly have 0 or "N.v.t." in the technical fields. The register has no colour for mopeds ("eerste_kleur" = N.v.t. for all 67,395). | homologation | nl | P | https://opendata.rdw.nl/resource/m9d7-ebf2.json |
| **Dutch club** | **No formal Tomos club or vereniging found** (3 searches). Meets are organised through tomosforum ("Tomos Meet Brabant", sub-forum *Meetings*). | | | | https://forum.tomosforum.nl/viewforum.php?f=18 |

### 2.3 Germany, Austria, Italy and others

| Site | Holds | Access | URL |
|---|---|---|---|
| **mofakult.de / .at / .ch / .lu** | Tomos engine and gearbox parts (A3/A35/A55) with dimensions | P | https://www.mofakult.de/en/manufacturers/tomos |
| **motorradundreisen.de** Motorrad-Datenbank | Spec sheets (e.g. APN 6 sheet; it states the APN 6 was presented in 1975 as a development of the APN 4, a date that conflicts with the 1981 date given elsewhere, so it needs a factory check) | P (secondary) | https://www.motorradundreisen.de/motorraddatenbank/tomos/apn-6-24357.html |
| **eBay.de** | Paper "Tomos Automatik A3 Mofa Ersatzteilkatalog" (see §6) | $ | https://www.ebay.de/itm/126827318436 |
| Tomos Italia Srl (Trieste; from a moto.it price list) and **moto.it** | 2012 range brochure PDF | P | https://asset.moto.it/pricelist/moto/1eb4e33eec6795e3450b97a72b9ce4e8/brochure_tomos_2012.pdf |
| Puch (Steyr-Daimler-Puch) sources | Tomos built under Puch licence from 1954 to 1959 (Zagradnik 1986). Puch MS 50/DS 50 documents apply to the earliest Colibri/Puch-Tomos models. | (not searched) | |

### 2.4 USA and English-language

| Site | Holds | Access | URL |
|---|---|---|---|
| **Myron's Mopeds** | The owner holds **44 Tomos USA parts catalogues** privately (9 for A3 1974-91, 12 for A35 1992-2006, 11 for A55 wide-tyre 2004-13, 12 for A55 thin-tyre 2007-13). Only the cover photos are online. Derived web pages: a parts directory by size/spec, "17 versions of A3 engines on US models", "16 versions of A55 engines", a parts/applications grid, US model pages with colour names "from Tomos parts and owners manuals up to 2002", flywheel/puller tables (Ducati/ZEM 1974-85, CEV 1985-88, Iskra 1989-95, IDM, Iskra-AET 1996-2008, Kinetic 2008-13). | P (catalogues are not shared) | https://www.myronsmopeds.com/2020/11/tomos-parts-2/ , https://myronsmopeds.com/?p=42259 , https://www.myronsmopeds.com/?p=73741 , https://myronsmopeds.com/category/tomos-models |
| **Lucky 2 Strokes** | 4 free Tomos PDFs (§1 #9) | P\* | https://www.lucky2strokes.com/Free-Moped-Repair-Manuals-s/2067.htm |
| **Internet Archive** | Colibri/A35 workshop manual (manualzilla mirror, P). The Haynes A3 manual (106 pp, 1984-88) is lending-only (L). About 10 Tomos-related Thingiverse CAD items mirrored (CC licences vary; e.g. A35 intake manifold, Flexer bearing, tail-light gasket, APN/Alpino tank mounts). 2 YouTube mirrors (NL). | P / L | https://archive.org/details/manualzilla-id-6026062 , https://archive.org/details/tomosa3a3ma3msa30000pete |
| **ManualsLib** | 17 Tomos manuals: A3 E Golden Bullet OM (26 and 25 pp), A35 WM (45/52/45 pp), A3 1988 WM (31), **AT 50 / ATX 50 / BT 50 / NTX 50 WM (63 pp)**, Classic XL 45 UM (86), Nitro 50 UM (116), Revival UM (26), Flexer 45 UM (22), E-Cargo UM (69), T-3 and T-4 outboard WM (66) | V | https://www.manualslib.com/brand/tomos/ |
| manualmachine.com, manuals.online, manualshive.com | Mirrors: A3 1988 WM ("modified English-only version of the classiccycles.org manual"), Classic XL 45 UM, Flexer 45 | V | https://manualmachine.com/tomos/a31988/20055439-workshop-manual |
| **Moped Army** wiki | "Repair manual links" page and Tomos pages. Returns 403 to scripted fetches, so not read. | P (browser only) | https://www.mopedarmy.com/wiki/Repair_manual_links |
| "Project Moped Manual" Google Drive folders (linked from Myron's) | General moped manual folders. The two linked folder ids are `1A-VWZahNUwwOMdH_KvlOAo8Pie0a2C6L` and `19abAGCd2kURN-1JrxrAP_wNMPc0OZUd7` (the latter is labelled Peugeot). Tomos content is unknown. | P (not opened) | https://drive.google.com/drive/folders/1A-VWZahNUwwOMdH_KvlOAo8Pie0a2C6L |
| Wikibooks "Tomos Moped" | Community repair book (partial) | P, CC BY-SA | https://en.wikibooks.org/wiki/Tomos_Moped/Repair |
| mopeddivision.com | "Tomos A35 Technical and Tuning" article | P | https://www.mopeddivision.com/tomos-a35-technical-and-tuning/ |
| Tomos USA (Wayback) | Streetline brochure 2005 (3.2 MB), Offroad line brochure 2004 (0.5 MB) | P\* | `_hub/raw/wayback/cdx_pdf_tomosusa.com.txt` |
| MOTAT (NZ museum) | Catalogue entry "Tomos Mopeds 49 cc. 1982 to 1984 owners workshop manual" (physical copy) | O | https://collection.motat.org.nz/objects/58681 |
| cybermotorcycle.com | Tomos history page, visitor posts and a gallery; "Tomos Collection Slovenia" contributor page (Egon Fornazarič) | P (secondary) | https://cybermotorcycle.com/euro/brands/tomos.htm |

---

## 3. Who holds the factory drawings (references only, no contact made)

- **What existed (1986).** Zagradnik (1986), *Arhivi* IX, pp. 12-14, describes the central technical archive ("centralni tehnični arhiv") of TOZD Inštitut:
  - Design drawings were on tracing paper ("pavs papir"), sizes A5 to A0.
  - "Omar za tehnične risbe je … 130, ena omara sprejme približno 1500 risb, … samo v omarah približno 200.000" (about 200,000 drawings in 130 cabinets). Total holdings were "približna ocena je 400 tekočih metrov" (about 400 running metres).
  - "Do sedaj je presneta vsa konstrukcijska dokumentacija" (all design documentation had already been **microfilmed**, in seven copies: a security archive, the central technical archive and five working archives).
  - Prototype originals that never reached production were kept separately in the TPP (technological preparation) archive.
  - One product could need "do 5000 ali celo več risb" (up to 5,000 or more drawings).
  - Bills of materials ("kosovnice") were filed separately by serial number.
- **Where it is now:**
  1. **Regional Archives Koper, SI_PAK/1046**, rescued from the Tomos Institute building before its 2023 demolition, partly damaged, digitisation ongoing.
  2. **Technical Museum of Slovenia**: "Tomos technical documentation" in the TMS archive, the prototype collection, and original drawings (Viktor Jakomin's Tomos 350 Military drawing, 1978). Curator and author: **Boris Brovinsky**.
  3. The fate of the 1986 **microfilm sets** is unknown. Ask the archive and TMS.
- **People and groups** named in public sources:
  - **Igor Rosa**: private archive with ergonomics studies of the T 175 (1974), cited by Brovinsky.
  - **Viktor Jakomin**: designer, drawing held at TMS.
  - **Erik Mihevc**: shock-absorber drawing.
  - **Dušan Čebohin**: former head of outboard-motor development, more than 20 years at Tomos (RTV SLO).
  - **Stevo Vujić / Društvo Tomos**: founder of the Tomos History Museum in Koper; co-authored an outboard-motor exhibition with **Uroš Hribar**, curator at the Pomorski muzej Sergej Mašera, Piran.
  - **Egon Fornazarič**: private Tomos collection and museum in Koper, restorations, racing team (cybermotorcycle; may be dated).
  - **Janez Peter Grom**: author of *Tomos: skozi zgodovino z 204 km/h* (SVAMZ, Vransko 2013, ISBN 978-961-269-993-2).
  - **Myron (Myron's Mopeds, USA)**: holds 44 US parts catalogues.
- **Other institutions with objects:**
  - **Muzej novejše zgodovine Celje**: Tomos Colibri VS 50 (1957), https://www.muzej-nz.si/en/predmet-stalne/tomos-colibri-vs-50-moped-1957/
  - **Obalne galerije Piran**: exhibition "Tomos: On the saddle of memories", https://www.obalne-galerije.si/en/?p=5840
  - **Koper Regional Museum**.
  - A Berlin museum is mentioned as displaying a Tomos 4 outboard (unnamed in the source).

---

## 4. Clubs and community (Slovenia and ex-YU first)

| Country | Group | Activity (source) | URL |
|---|---|---|---|
| SI | **Društvo Tomos** (Stevo Vujić) / Tomos History Museum, Koper | Museum and exhibitions (slovenia.si, RTV SLO) | https://www.rtvslo.si/znanost-in-tehnologija/tomos-motor-ki-je-osvojil-svet/364039 |
| SI | **Društvo Adria Classic**, Koper | Organises the "Srečanje Tomosovih starodobnikov" (24ur) | https://www.24ur.com/mnozica-tomosovih-starodobnikov-romalo-na-srecanje.html |
| SI | **Klub Tomos Goričko** | 4th moped meeting at Večeslavci, about 140 riders (Svet24) | https://svet24.si/sport/foto-v-veceslavcih-se-je-zbralo-140-mopedistov-1068955 |
| SI | **Klub ljubiteljev starih vozil Moped** (president Silvo Mlinarič) | 7th meeting at Bukovce, more than 250 vehicles, mostly Tomos (Svet24) | https://svet24.si/sport/najlepsi-moped-je-tisti-ki-ga-lastnik-obnovi-sam-1398169 |
| SI | Vransko Tomos meeting (with museums and clubs) | Svet24 | https://svet24.si/lokalno/savinjska/druzabno/tomos-vransko-srecanje-1929083 |
| SI | slo-tech.com forum | Repair and tuning threads (§2.1) | https://slo-tech.com/forum/t672315/0 |
| HR | **Tomos Klub Varaždin** (registered association) | Restoring and maintaining Tomos mopeds, gatherings (fininfo register) | https://www.fininfo.hr/Poduzece/Pregled/tomos-klub-varazdin/Detaljno/874284 |
| HR | **Oldtimer Moto Club Adria**, Kaštel Sućurac | "17. susret Tomosa" (portal.hr) | https://www.portal.hr/en/novosti/aktualnosti/98701-ljubitelji-legendarnih-tomosa-svih-uzrasta-uzivali-u-17-susretu-tomosa |
| RS | **Tomosijada**, Novi Sad | Annual Tomos event (novisad.travel) | https://novisad.travel/en/kalendar-dogadjaja/tomosijada/ |
| BA | PIK SHOP (olx.ba) | Parts dealer | https://olx.ba/artikal/75613705 |
| NL | tomosforum.nl | Largest Tomos wiki and forum (§2.2) | https://forum.tomosforum.nl |
| US | Moped Army, Myron's Mopeds, 1977mopeds.com (US Tomos dealer whose stamp is on the A35 WM) | §2.4 | |

Facebook groups were not searched (login wall). Members of the Slovenian and Croatian groups are the most likely holders of owner's manuals ("navodila za uporabo") for APN 6, Colibri and 14 TL.

---

## 5. Sound, photo and CAD sources (for the sound and look tasks)

- **Freesound**, searches "tomos", "tomos moped", "tomos automatic", "tomos apn" and "brommer" (2026-12-17). Index: `_hub/raw/freesound/freesound_tomos_index.json`.
  - `dibko` #699628 **"Old Tomos.wav"**, CC BY 4.0: https://freesound.org/people/dibko/sounds/699628/
  - `klankbeeld` #787922 **"moped tomos automatic passing 259 PM 170218_1087"**, CC BY 4.0: https://freesound.org/people/klankbeeld/sounds/787922/
  - `Charel Sytze` #22041 "brommer.mp3", CC BY 3.0, brand unknown.
  - `hanstimm` #270 and #271 "BROMMER", CC BY-NC 4.0 (non-commercial; avoid).
  - "tomos apn" returned 0 hits. No audio files were downloaded here; that is left to the sounds task (`research/tomos/sounds/raw/`).
- **Wikimedia Commons**:
  - *Category:Tomos (company)* has 23 files and subcategories *Tomos vehicles*, *Tomos outboard motors* and *Franc Pečar*.
  - *Category:Tomos mopeds* has 129 files and model subcategories TOMOS 14M, NTX 50, BT 50, ATX 50, CTX 80 and Hip Hop. Licences vary per file.
  - A Commons search found **no Tomos engine audio** (21 "tomos" audio hits, all pronunciation clips).
  - The category tree is in `_hub/raw/commons/`. A deeper walk hit HTTP 429 and should be retried later.
- **Thingiverse via archive.org**: about 10 Tomos-related CAD items (CC BY / BY-SA / BY-NC). These are community-modelled parts, not factory geometry.
- **Brochure images for the original look**: dLib leaflets (§1 #4), the Lucky 2 Strokes ad collection, the Tomos USA 2004/2005 brochures, the 2016 product catalogue and the 2012 moto.it brochure.

---

## 6. Paid, login or physical-only options (prices where found)

| Item | Where | Price / status |
|---|---|---|
| Haynes *Tomos A3K, A3M, A3MS & A3ML Mopeds 1982-91 Owners Workshop Manual* (Shoemark/Churchill), ISBN 9781850108252 | Blackwell's (out of print); used copies on eBay; archive.org lending (L) | No current new price (Blackwell's: "unavailable"). Used copies: check eBay. |
| "Tomos Automatik A3 Mofa Ersatzteilkatalog" (German paper catalogue) | eBay.de item 126827318436 | US $49.99 (search snippet, 2026-12) |
| Tomos A35 Engine Service Manual, 45 pp colour reprint | eBay | US $16.95 (search snippet) |
| eManuals.com: Tomos A3 WM + operation/maintenance + parts catalogue (3 manuals); A35 WM; Sprint Targa/Targa LX OM + parts (2 manuals) | emanuals.com | Membership required; price not shown |
| Grom, J. P. (2013) *Tomos: skozi zgodovino z 204 km/h*, ISBN 978-961-269-993-2 | Publisher SVAMZ, Vransko | Price not found |
| Paper "Tomos 4 instruksjonsbok" 1970 (NO), Super Tom parts manual 2001 | finn.no, eBay | Listings seen, prices not captured |
| Regional Archives Koper SI_PAK/1046 and TMS archive (drawings, microfilm) | On site | Reading-room visit or request; reproduction fees likely |

---

## 7. Big PDFs for the family researchers to fetch

These were **not downloaded by this task**, except where marked. Sizes come from HEAD requests or the source page.

| Family | File | Size | URL |
|---|---|---|---|
| **apn6** | Katalog rezervnih delov Tomos APN6 | 4.2 MB | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6.pdf |
| **apn6** | Katalog rezervnih delov Tomos APN6S Alpino | 8.7 MB | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6S%20Alpino.pdf |
| **apn6** | APN 6 S (227.110) Rezervni deli, 42 pp (a copy was opened for identification in `_hub/raw/tomosforum/peek/`; the family task should store its own copy under `apn6/raw/`) | 1.0 MB | https://wiki.tomosforum.nl/images/7/7b/APN_6_Exploded_V.pdf |
| **apn6** | dLib APN 6 leaflet 1986 | 2.4 MB | https://www.dlib.si/details/URN:NBN:SI:IMG-TRJJISDI |
| apn4 | Katalog … APN4 (5.3 MB); tomosforum APN_4_Exploded_V.pdf (1.2 MB); dLib APN 4 M/MS 1981 (0.8 MB) | | obnovi.si / wiki.tomosforum.nl / dlib IMG-MN9BGCRL |
| automatic-a3 | Katalog … A3 SL L S (7.2 MB), A3MS A3ML (7.0 MB); Tomos_A3_werkplaatsboek.pdf (9.3 MB); Lucky A3 Engine Repair (6.2 MB); 8 dLib Automatic brochures | | |
| automatic-a35 | Katalog … A35S A35L A35SL (2.9 MB); Colibri/A35 WM (12.2 MB, archive.org) | | |
| colibri-t12 | Katalog … Colibri T12 T12N (8.5 MB); Colibri_T12_Exploded_V.pdf (2.0 MB); dLib "Sa Tomosom na Arktik" 1968 | | |
| colibri (early) | Katalog … Colibri 15 (6.7 MB), Colibri A5 (3.1 MB); Colibri_ATM_Exploded_V.pdf (0.7 MB); dLib Colibri 1989 | | |
| 14tl / 15slc / 90e / sprint | Katalog … 14TL (5.9 MB), 14TL 15TL 14TLS (6.0 MB), 15 SLC (5.6 MB), 90 Electronic (7.6 MB); dLib 14 TL 1980; dLib 1976 range brochure (5.0 MB) | | |
| bt50 / atx50 / at50 / ntx50 / ctx80 | Katalog … BT 50 S (4.4 MB), ATX 50C (6.8 MB), CTX 80 (8.1 MB); tomosforum ATX/BT 50 N/BT 50 S/TX 50 exploded views; Workshopmanual_NTX_ATX.pdf (1.3 MB); AT50 onderdelencatalogus (23 images) | | |
| 4l (NL) | 4L werkplaatsboek (40 images), "Alles over 4L" (49), 4L onderhoud en bediening (15), 4L exploded views (18) | about 30 MB of images | wiki.tomosforum.nl |
| late models | tomos.si 2016-18 spare-parts manuals (Streetmate 45, Revival TS 45, Flexer 25, Youngst'r XL, Classic XL, Standard 25 XL, Quadro 25 EX, Racing, Alpino 45, Hip Hop), 1.5-3.4 MB each; Sprint/Targa (5.1 MB), Racing (1.0 MB), Flexer 25 XL (1.0 MB), Youngster (1.1 MB), Hip Hop (1.8 MB) from obnovi.si | | §1 #7 |

---

## 8. Coverage matrix: which document types exist publicly per family

PC = factory parts catalogue, WM = workshop manual, OM = owner's manual, BR = factory brochure with spec table. The number of independent copies is in brackets. This is a first pass from this hub only.

| Family | PC | WM | OM | BR | Notes |
|---|---|---|---|---|---|
| Colibri early (01-04, VS 50, 15) | 1 | – | – | – | Puch-licence era; ask TMS |
| Colibri T12 / T12N | 2 | – | – | 1 (1968 expedition) | |
| APN 4 / 4M / 4MS | 2 | – | – | 2 (1976 range, 1981) | |
| **APN 6 / 6S / Alpino** | **3** (obnovi APN6, obnovi APN6S Alpino, tomosforum APN 6 S 227.110) | **none found** | **none found** | **1** (1986 leaflet) | Main gap: the APN 6 workshop manual and owner's manual ("navodila za uporabo"). |
| 14 TL / TLS / TLC, 15 SL/SLC, Sprint, 90 Electronic | 4 | – | – | 2 (1976, 1980) | |
| Automatic A3 (all suffixes) | 3 + 9 US (Myron, private) | 3 (tomosforum NL, Lucky US, Haynes L) | 1 (Bullet US) | 9 | best covered family |
| Automatic A35 / Colibri A5 | 2 | 2 (archive.org EN, ManualsLib) | several (Classic XL, Revival, Flexer) | 1 (1989) | |
| A55 (Streetmate, Revival, Arrow, Targa LX, Sprint ST/LX) | 2-3 (tomos.si 2016, tomosforum, Lucky Targa) | 1 (Streetmate, tomosforum images) | via ManualsLib | US 2004/05 brochures | |
| BT 50 / ATX 50 / AT 50 / NTX 50 / CTX 80 / TX 50 | 5 | 1 (shared AT/BT/ATX/NTX WM) | 1 (AT50/ATX instruction) | 3 | |
| Cross 50 / Junior | – | – | – | 2 | |
| 4L / 2L / 3L (NL) | 1 (images) | 1 (images) | 2 (images) | – | Epe-built |
| Outboards (T3…T20) | 4 | 2 | – | several | out of scope? |

---

## 9. Access notes (what worked)

- **dLib streams** (`/stream/URN:…/<uuid>/PDF|TEXT`) return the HTML details page unless the request carries the session cookie from a prior GET of `/details/URN:…` plus a matching `Referer`. Use `curl -c cj -b cj` on the details page first, then fetch the stream with `-e <details URL>`. Search: `https://www.dlib.si/results/?query=%27keywords%3dtomos%27&pageSize=100`. Parser: `_hub/_scripts/dlib_parse.py`, `dlib_details.py`.
- **luckymopedmanuals.com**: the PDFs download with a browser User-Agent. The directory listing is blocked by mod_security (406).
- **tomosforum wiki**: the MediaWiki API works without login (`api.php?action=parse&page=…&prop=images|wikitext`, `list=allimages`).
- **Wayback Machine**: the CDX API (`/cdx/search/cdx?url=tomos.si/*&filter=mimetype:application/pdf`) was intermittently "Temporarily Offline"; retrying after 20 s worked. tomos.de, tomos.hr and tomos.com returned no PDFs; tomos-moto.com did not respond.
- **Moped Army** returns 403 to scripts. **ManualsLib** downloads sit behind a captcha form (view only). The **Commons** API rate-limited (429) a recursive category walk.
- **Not used**: archive.org lending (Haynes), eManuals membership, Facebook.

---

## 10. Gaps and next steps

1. **APN 6**: no public workshop manual or owner's manual was found. Try Slovenian/Croatian Facebook groups (login, so not possible here), Društvo Tomos, TMS, and the obnovi.si owner (who scanned the catalogues). The APN 4 workshop manual may share the engine chapters; check obnovi.si and tomosforum.
2. **Port timing / tuning data**: there is no factory source yet. The tomosforum *Opvoeren* pages (port maps and timings) are `community`. The factory catalogues will give cylinder part numbers only.
3. **Paint and colour codes**: no Tomos paint-code list was found. Myron's US model pages give colour names (to 2002). RDW has no moped colours. The factory catalogues may list frame and tank colour suffixes; check per family.
4. **Homologation sheets** for Yugoslav-era models: none found online. RDW covers EU type approvals (`e12*92/61*…`) only.
5. **Patents**: the Yugoslav patent specifications on dLib and Espacenet (applicant "TOMOS") were not searched. These are public and carry drawings.
6. **Resolve the 16 `downloadfile.aspx?fileid=` PDFs** (2008-2011) archived from tomos.si. Their titles are unknown; fetch the archived "Prenosi" HTML of 2009-2011 to map the ids.
7. **Slovenian edition** of *Motorji iz Kopra* and the 2025 Regional Archives Koper exhibition catalogue: not found online.
8. Retry the Commons category walk and the Moped Army wiki (browser), and open the "Project Moped Manual" Drive folder.

---

## 11. Files written by this task

- `research/tomos/SOURCES-HUB.md` (this file)
- `research/tomos/_hub/document-index.json`: 118 documents. By type: 56 parts-catalogue, 23 factory brochure/leaflet, 9 workshop-manual, 7 owner-manual, 7 press article, 6 product brochure, 4 poster/photo record, 6 other.
- `research/tomos/_hub/_scripts/`: `build_document_index.py`, `dlib_parse.py`, `dlib_details.py`, `fs_parse.py`
- `research/tomos/_hub/raw/` (gitignored): dLib search/details/OCR texts (59 records, 54 TXT), the tomosforum wiki file list and API pages, the obnovi.si catalogue page and HEAD results, Tomoshop info-center pages, Myron's pages, the Lucky 2 Strokes index, archive.org metadata and the manualzilla OCR text, Wayback CDX lists, RDW aggregates, Freesound pages, the Commons category JSON, the *Arhivi* 1986 PDF and text, and one APN 6 S catalogue (identification only).
