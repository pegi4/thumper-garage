# Tomos misc_special: sources

Compiled 2026-12-17 by the `tomos-misc_special` research task. Paths are relative to `research/tomos/misc_special/` unless they start with `../`.

**Nature codes:** oem-manual, oem parts catalogue, oem-brochure (factory or importer print or web), press-test, secondary, derived, estimated.

**How sources were fetched.**
- Wayback captures were fetched with the raw `id_` form. The timestamp is in each URL.
- `raw/` is gitignored. It holds the downloaded PDFs (`raw/pdf/`), the text extractions (`raw/text/`, made with pdftotext -layout; `\f` = page break) and the HTML/text captures (`raw/wayback/`).

## A. Documents (downloaded)

| id | document | pages | URL | local | nature |
|---|---|---|---|---|---|
| TOMOS-NITRO125-SPC-2010 | **Nitro 125 spare parts catalogue**, type 237505. 39 sections; diagram and table on the same page. | 44 | https://web.archive.org/web/20180820134036/http://www.tomos.si:80/wp-content/uploads/2016/12/NITRO-125-Spare-parts-manual.pdf?x80001 | raw/pdf/nitro125_spare_parts.pdf; renders `fiche/nitro125/nitro125-01..44.jpg` | oem parts catalogue (born-digital) |
| TOMOS-TWISTER50-KRD-2010 | **Twister 50 katalog rezervnih delov**, type 237510, SI/EN. Colour palette p.1; sections E-01..E-14, F-01..F-21. | 36 | https://web.archive.org/web/20180820134059/http://www.tomos.si:80/wp-content/uploads/2016/12/TWISTER-50-Katalog-RD.pdf?x80001 | raw/pdf/twister50_katalog_rd.pdf; `fiche/twister50/` | oem parts catalogue |
| TOMOS-TWISTER125-KRD-2010 | **Twister 125 katalog rezervnih delov**, type 237515 | 36 | https://web.archive.org/web/20180820133931/http://www.tomos.si:80/wp-content/uploads/2016/12/TWISTER-125-KATALOG-RD.pdf?x80001 | raw/pdf/twister125_katalog_rd.pdf; `fiche/twister125/` | oem parts catalogue |
| OM-NITRO | **Nitro 50 / 125 owner's manual** (SI/EN/DE/IT). EN spec pp.54-55; maintenance pp.43-53. | 116 | https://web.archive.org/web/20180820134521/http://www.tomos.si:80/wp-content/uploads/2016/12/Tomos-NITRO-web.pdf?x80001 | raw/pdf/nitro_owner_manual.pdf | oem-manual |
| OM-TWISTER | **Twister 50 / 125 owner's manual** (SI/EN/DE/IT). EN spec pp.54-55. | 116 | https://web.archive.org/web/20180820134537/http://www.tomos.si:80/wp-content/uploads/2016/12/Tomos-TWISTER-web.pdf?x80001 | raw/pdf/twister_owner_manual.pdf | oem-manual |
| ELITE-CAT-SLO | E-lite catalogue (SLO): range, battery 8.5 kg, 2000 charges | 2 | https://web.archive.org/web/20180820134107/http://www.tomos.si:80/wp-content/uploads/2016/12/Tomos-E-lite-Catalogue-SLO-web-.pdf?x80001 | raw/pdf/elite_catalogue_slo.pdf; `pages/elite/` | oem-brochure |
| AM-2011-12 | Avto magazin 12/2011 test "Tomos E-lite" (Peter Kavčič). Price 2,749 EUR; steel tube frame. | 1 | https://web.archive.org/web/20180820134311/http://www.tomos.si:80/wp-content/uploads/2016/12/AM_2011_12-Tomos-E-lite.pdf?x80001 | raw/pdf/elite_avtomagazin_2011_12.pdf | press-test |
| US-OFFROAD-2003 | **Tomos USA Off-Road Line brochure**: MC36, MC50 Junior/Senior/Senior Pro. Formitas BBDO, January 2003. Spec table p.7. | 7 | https://web.archive.org/web/20040611024841/http://www.tomosusa.com:80/models/offroad/offroadline_brochure.pdf | raw/pdf/tomosusa_offroadline_brochure_2004.pdf; `pages/mc_offroad_2003/` | oem-brochure (importer) |
| SI-OFFROAD-2005 | **Tomos Off Road brochure (SI)**: MC50 Junior/Senior/Senior X/Senior PRO, MC80, SE/SM 50, SE/SM 125. Table p.10; SE/SM 125 (Yamaha YBR 125 E) p.5. PDF created May 2005. | 12 | https://web.archive.org/web/20060430144301/http://www.tomos-twowheelers.com:80/Assets/datoteke/brosure/TomosOffRoad.pdf | raw/pdf/tomos_offroad_brochure_2006.pdf; `pages/offroad_brochure_2005/` | oem-brochure |
| SM125F-BR | Supermoto SM 125 F brochure (EN) | 2 | https://web.archive.org/web/20090820233605/http://www.tomos.si:80/downloadfile.aspx?fileid=15 | raw/pdf/sm125f_brochure_fileid15.pdf; `pages/se_sm_125_brochures/sm125f-*.jpg` | oem-brochure |
| SM125RC-BR | SM 125 Replica Cup brochure (EN, "TOMOS CUP 2007") | 2 | https://web.archive.org/web/20090820184844/http://www.tomos.si:80/downloadfile.aspx?fileid=74 | raw/pdf/sm125_replica_cup_brochure_fileid74.pdf; `pages/se_sm_125_brochures/sm125_replica_cup-*.jpg` | oem-brochure |
| KATALOG-2016 | Tomos range catalogue 2016. Image-only; not OCR'd. Nitro/Twister/E-lite pages are probably inside. | 11 | https://web.archive.org/web/20180820134026/http://www.tomos.si:80/wp-content/uploads/2016/12/KATALOG-2016.pdf?x80001 | raw/pdf/tomos_katalog_2016.pdf | oem-brochure |
| TMS-2015 | **B. Brovinsky, Motorcycles from Koper** (Technical Museum of Slovenia 2015). TSR 50 is Table 1 (p.69); the racers are Table 6 (pp.78-79); prototypes are on pp.27-29 and 56-59. | 79 | https://www.dlib.si/details/URN:NBN:SI:DOC-8N2BUC8S | ../raw/dlib/brovinsky-2015-motorcycles-from-koper.pdf (downloaded earlier by the hub task) | museum monograph |

## B. Web pages (Wayback captures, all oem-brochure unless noted)

| id | page | capture |
|---|---|---|
| SI-WEB-NITRO50-2012 | tomos.si NITRO 50 tech data | https://web.archive.org/web/20120408003546/http://www.tomos.si:80/modeli/scooter/nitro-50 (raw/wayback/nitro50_2012.*) |
| SI-WEB-NITRO125-2012 | tomos.si NITRO 125 | https://web.archive.org/web/20120408003540/http://www.tomos.si:80/modeli/scooter/nitro-125 |
| SI-WEB-TWISTER50-2012 | tomos.si TWISTER 50 | https://web.archive.org/web/20120407223732/http://www.tomos.si:80/modeli/scooter/twister-50 |
| SI-WEB-TWISTER125-2012 | tomos.si TWISTER 125 | https://web.archive.org/web/20120408003616/http://www.tomos.si:80/modeli/scooter/twister-125 |
| SI-WEB-ELITE-2012 | tomos.si E-LITE (range, battery, motor, dims) | https://web.archive.org/web/20120408003510/http://www.tomos.si:80/modeli/elektricna-vozila/elite |
| SI-WEB-ELITE45-2014 | tomos.si E-LITE 45 | https://web.archive.org/web/20140312064855/http://www.tomos.si:80/modeli/elektricna-vozila/e-lite-45 |
| SI-WEB-ELITE-EN-2017 | tomos.si/en/moped/elite. **Do not use its TECHNICAL DATA block**: it is copied from a 49 cc 2-stroke moped. | https://web.archive.org/web/20170105005027/http://www.tomos.si:80/en/moped/elite/ |
| SI-WEB-SM125F-2008 | SUPERMOTARD SM 125 F: specs, black, 2,590 EUR, Akrapovič 299 EUR | https://web.archive.org/web/20080410155241/http://www.tomos.si:80/article.aspx?articleid=57140 |
| SI-WEB-SE125F-2008 | ENDURO SE 125 F: blue and black, 2,499 EUR | https://web.archive.org/web/20080410155246/http://www.tomos.si:80/article.aspx?articleid=57141 |
| SI-WEB-SM125RC-2008 | SM 125 REPLICA CUP: 3,995 EUR | https://web.archive.org/web/20080410155251/http://www.tomos.si:80/article.aspx?articleid=66138 |
| NL-WEB-MC50J-2003 / -2005 | tomos.nl MC 50 Junior: 44 kg, 1,099 EUR, blue/silver | https://web.archive.org/web/20030404001947/http://www.tomos.nl:80/home/tomos/MC50Junior/MC50Junior.htm ; https://web.archive.org/web/20051013072330/http://www.tomos.nl:80/pages/model/mc50junior |
| NL-WEB-MC50SP-2005 | tomos.nl MC 50 Senior Pro: 46 kg, 1,399 EUR | https://web.archive.org/web/20051013065350/http://www.tomos.nl:80/pages/model/mc50seniorpro (2003 version: .../20030404002751/http://www.tomos.nl:80/home/tomos/MC50SeniorPro/MC50SeniorPro.htm) |
| NL-WEB-NITRO-2010 / NEWS-2011 | tomos.nl Nitro (92 kg, 1,249 EUR); news (black and blue metallic) | https://web.archive.org/web/20100511021727/http://www.tomos.nl:80/pages/model/nitro ; https://web.archive.org/web/20110714040823/http://www.tomos.nl:80/pages/nieuws/nieuwdetomosnitro |
| NL-WEB-ELITE-2011 | tomos.nl Elite: 63 kg, 2,749 EUR | https://web.archive.org/web/20110529133402/http://www.tomos.nl:80/pages/model/elite |
| SI-ARH-2004 / SI-ARH-2017 | tomos.si vehicle archive lists (TSR 50: 2,2 (3,4) @ 6800, 78 kg) | https://web.archive.org/web/20040625130621/http://www.tomos.si:80/arhivTomosovihMopedov.asp ; https://web.archive.org/web/20170718151826/http://www.tomos.si:80/arhiv-vozil/ (local ../raw/wayback/) |
| SLWIKI | sl.wikipedia Tomos (Meri 4, racer list): secondary | https://sl.wikipedia.org/wiki/Tomos |
| BIKEZ | bikez.com (Whizzr'd 50, 125 SE): secondary, low reliability | https://bikez.com/models/tomos_models.php |
| other | 2008 tomos.si node pages (`raw/wayback/aspx/nodeid=*.html`) and colour swatches / product images (`raw/img/`) from http://www.tomos.si/Content/ProductColor/ (2014 captures) and /wp-content/uploads/2016/12/elite_*.jpg (2017-18 captures) | see `raw/wayback/cdx_*.txt` for exact timestamps |

## C. Reference images (`references/`)
Wikimedia Commons, downloaded as 1280 px thumbnails. The licence is as stated on each file page. View angles and mm/px are in MODELING-SHEET.md section 3.

| file | Commons page | licence | author, date |
|---|---|---|---|
| commons_Tomos_D6S_50_GP.jpg | https://commons.wikimedia.org/wiki/File:Tomos_D6S_50_GP.jpg | CC BY-SA 3.0 | Midnight bird, 2007-05 |
| commons_Tomos_D6S.jpg | https://commons.wikimedia.org/wiki/File:Tomos_D6S.jpg | CC BY-SA 4.0 | Shabicht, 2022-09-21 |
| commons_Tomos_D6_GP_1972.jpg | https://commons.wikimedia.org/wiki/File:Tomos_D6_GP_1972.jpg | public domain | Midnight bird, 2007 |
| commons_Tomos_Colibri_D3.jpg | https://commons.wikimedia.org/wiki/File:Tomos_Colibri_D3.jpg | CC0 | Shabicht, 2026-02-15 |
| commons_TOMOS_E-lite.jpg | https://commons.wikimedia.org/wiki/File:TOMOS_E-lite.jpg | CC0 | Shabicht, 2024-09-06 |
| commons_Tomos_MC50_Cross.jpg | https://commons.wikimedia.org/wiki/File:Tomos_MC50_Cross.jpg | CC BY-SA 4.0 | Shabicht, 2023-07-15 |
| commons_Tomos_MS_80_Senior.jpg | https://commons.wikimedia.org/wiki/File:Tomos_MS_80_Senior.jpg | CC0 | Shabicht, 2026-01-12 |
| commons_Tomos_Meri_6.jpg | https://commons.wikimedia.org/wiki/File:Tomos_Meri_6.jpg | CC BY-SA 4.0 | Shabicht, 2023-07-15 |
| commons_Tomos_Tori1.jpg | https://commons.wikimedia.org/wiki/File:Tomos_Tori1.jpg | CC0 | Shabicht, 2025-05-23 |
| commons_Tomos_Tori_motorcycle.jpg | https://commons.wikimedia.org/wiki/File:Tomos_Tori_motorcycle.jpg | CC BY-SA 4.0 | TMOS125, 2026-06-14 |
| brochure_tomosusa2003_mc50_senior_pro_side_R.jpg | crop of US-OFFROAD-2003 p.3 (200 dpi) | (c) Tomos USA, research copy only | 2003 |

**Seen but not downloaded (copyright).** Muzej motociklov Vransko (GROM collection) photo pages:
- `https://muzej-motociklov.com/motorcycles/<slug>/` with slugs tomos-d5-factory-racer, tomos-d5-serija-i, tomos-d5-serija-ii, tomos-d6, tomos-gp71-prototype, tomos-gp72-prototype, tomos-dmgp-record-breaking-204kmh.
- Each page has 5-7 photos (`slika1..7.avif`). These are the best public images of the racers.

## D. Sound (`../sounds/raw/misc_special/`; metadata also in `sound-tuning.json`)

| file | what | licence and attribution | real Tomos? |
|---|---|---|---|
| commons_WWS_MotorcycleTOMOSColibrispecialD-3.ogg | Tomos Colibri special D-3, start and run, 83.4 s, Ogg 48 kHz stereo | CC BY 4.0: Work With Sounds / Technical Museum of Slovenia, rec. Dušan Oblak 2014-12-18. https://commons.wikimedia.org/wiki/File:WWS_MotorcycleTOMOSColibrispecialD-3.ogg | yes |
| commons_WWS_MotorcycleTOMOSD7.ogg | Tomos D7, 75.2 s | CC BY 4.0: WWS / TMS, Dušan Oblak 2014-12-18. https://commons.wikimedia.org/wiki/File:WWS_MotorcycleTOMOSD7.ogg | yes |
| commons_WWS_MotorcycleTOMOSD-9.ogg | Tomos D-9, 75.9 s | CC BY 4.0: WWS / TMS, Boštjan Troha 2014-03-18. https://commons.wikimedia.org/wiki/File:WWS_MotorcycleTOMOSD-9.ogg | yes |
| fs_127592_*-hq.mp3 | Derbi GPR 50 with Metrakit Pro race kit, 67.6 s (proxy: 50 cc racer) | CC0, ahnoj, https://freesound.org/s/127592/ | no |
| fs_591372_*-hq.mp3 | Aprilia SR-50 start, 12.4 s (proxy: TSR 50 / 2T scooter) | CC0, dif1891, https://freesound.org/s/591372/ | no |
| fs_97159_*-hq.mp3 | CPI Aragon 125 4T scooter start and acceleration, 9 s (proxy: Nitro/Twister 125) | CC BY 3.0, loljames, https://freesound.org/s/97159/ | no |
| fs_705810_*-hq.mp3 | 50 cc scooter, suburban night NL, 56.4 s (proxy) | CC BY 4.0, klankbeeld, https://freesound.org/s/705810/ | no |
| fs_622408_*-hq.mp3 | slow 50 cc scooter street, 61.3 s (proxy) | CC BY 4.0, klankbeeld, https://freesound.org/s/622408/ | no |
| fs_587511_*-hq.mp3 | electric scooter loop, 17.4 s (proxy: E-lite; may be a kick e-scooter) | CC0, pkri, https://freesound.org/s/587511/ | no |

**Search coverage and notes.**
- Freesound files are the public HQ previews (mp3), not the originals; the originals need a login.
- These three are the only Tomos files in the Commons "Work With Sounds" set. 642 audio and 911 media files were checked.
- No freely licensed recording was found of a Nitro, Twister, E-lite, MC, SE/SM 125 or TSR.
- No YouTube or social links were curated. The search terms are in `sound-tuning.json`.
- Rough firing-frequency estimates from the three WWS files are in `service-data.json` section `racers_sound_analysis`. These are low confidence; the script is `_scripts/quick_f0.py`.

## E. Tuning
Details are in `sound-tuning.json` under `tuning`.
- **Factory options:**
  - Akrapovič exhaust for SE/SM 125 F: 299.00 EUR incl. VAT (tomos.si 2008). It is standard on the SM 125 Replica Cup.
  - MC50 Senior X: Dell'Orto PHVA14, 2.3 kW/7000, instead of 1.6 kW/5750.
- **Unverified inferences, not data:**
  - Nitro/Twister engines are probably 139QMB / 152QMI-157QMJ GY6-type.
  - SE/SM 125 engine is YBR125.
  - The MC series probably uses an A35-type bottom end. This is inferred from the 38 x 43 mm bore and stroke; no source names the engine. See `../automatic_a3/sound-tuning.json`.

## F. Paid or offline items (not bought)
- **Janez Peter Grom, *Skozi zgodovino z 204 km/h*** (SVAMZ Vransko, 2013, 576 pp, SI/IT, ISBN 978-961-269-993-2). This is the Tomos racing history; COBISS lists it in NUK. No online price was found: ask the Vransko museum shop or check a library.
- **TMS book *Motorcycles from Koper*** (print edition, TMS shop). The PDF is free on dLib; price unknown.
- **Muzej motociklov Vransko** entry (museum ticket) to photograph D5/D6/GP71/GP72/DMGP side-on. This is the only route to true side views.
- **"Katalog rezervnih delov - Tomos 125 (xls)"**, the SE/SM 125 parts list linked from tomos.si 2008 (downloadfile.aspx fileid 31/32/33). It was not archived. A Tomos dealer or Tomos parts sellers may still have it.

## G. Not yet explored
- Archived tomos.si downloads `downloadfile.aspx?fileid=` 27, 28, 3, 5, 533, 538, 541, 542, 611, 638, 772, 777 (content unknown; see `raw/wayback/cdx_*.txt`).
- Scooterxpress "Mega eco test" PDF (tomos.si uploads, 2018 capture) may cover the E-lite.
- KATALOG-2016: OCR it with `tools/heavy.sh` if Nitro/Twister/E-lite 2016 colours are needed.
- ManualsLib Nitro 50 user manual (listed in the hub index). It is probably the same as OM-NITRO.

## H. Scripts (`_scripts/`; never run from `raw/`)
- `wb.sh`: polite curl with retries for Wayback.
- `h2t.py`: HTML to text and link lister.
- `parse_catalogues.py`: the 3 catalogues to `raw/parsed_catalogue_rows.json`.
- `build_outputs.py`: builds all JSON deliverables.
- `quick_f0.py`: numpy-only firing-frequency tracker.

All are run with `python3 -I`.
