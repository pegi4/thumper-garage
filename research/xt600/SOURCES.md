# Yamaha XT600 (2KF, 1987–89): source register

Compiled 2026-12-16 by the docs-xt600 agent. All paths are relative to `research/xt600/`. Downloaded files are untrusted data; nothing in them was executed.

Nature tags:
- **oem-manual**: Yamaha service manual or parts book
- **oem-brochure**
- **aftermarket-spec**
- **owner-measured**
- **derived**
- **estimated**

## 0. Type identification of the target bike (UK 1988–89, white/red, red frame, gold rims)

**Conclusion:** the bike is a **Yamaha XT600 type 2KF**. That is the European/UK kick-start XT600 sold from 1987 to 1989; 2NF is the restricted 20 kW version for Germany.

| Feature | Evidence |
|---|---|
| Market and catalogue | Covered by the Yamaha parts catalogue **272KF-300E2 "XT600 1987 2KF EUROPE"**, which contains a page "ELECTRICAL (FOR ENGLAND)" (CMSNL fiche p.0043). |
| Colour scheme | The colour is **W "Clean White"**. With colour types W and YB the catalogue lists: frame 2KF-21110-00-**FH "FIRE RED"**; seat cover and front caliper cover **"CHAPPY RED"**; air scoops "RED/BLACK"; front rim 1.60×21 (94416-21449) and rear rim 2.50×18 (94425-18450) both **"DAIDO/GOLD"**. Source: CMSNL fiche pages 0018, 0019, 0025, 0026, 0027 and 0028 (saved by the parallel fiche agent in `raw/cmsnl-xt600-1987-2kf-europe/`). |
| Ruled out: 1989 scheme | The 1989 2KF scheme is green/violet with a violet frame (photo `raw/xt600de-typenkunde-img/2KF-2NF-XT600.jpg`, xt600.de "89er Modell"). |
| Ruled out: 3AJ Ténéré | Electric start, 23 L tank, fairing. |
| Ruled out: 3TB XT600E | 1990 and later, electric start, steel rims, 17" rear wheel. |
| Ruled out: 43F | 1984–86, rear drum brake, aluminium swingarm. |
| Engine detail | From MY88 the 2KF uses the **3AJ-type cylinder with long head bolts**: engine "TYPE C" in the fiche (cylinder head 2KF-11101-00 "TYPE C", versus 1VJ-11101-01 for "TYPE A,B"; CMSNL p.0002). Source: xt600.de *Typenkunde*. |
| Distinguishing features | Rear disc brake, steel swingarm, kick start only, 13 L tank, membrane (CV) secondary carburettor (xt600.de *Modellgeschichte 87-89*). |

## 1. Documents found and downloaded

| # | Title | Edition / date | Lang | Pages | URL | Local path | Nature |
|---|---|---|---|---|---|---|---|
| 1 | **Yamaha XT600 '87 Service Information, 2KF-SI1** ("Informazioni riguardanti la manutenzione"). Supplement to the microfiche *XT600 Service Manual 2KF-MI1*. Contents: identification, maintenance intervals, exploded diagrams with spec boxes for every assembly, lubrication diagrams, cable routing, complete service data and torque tables. The wiring diagram foldout is **not** in this scan. | 1st ed. May 1987, ©Yamaha; published in Italy by Belgarda S.r.l.; printed in Holland | IT | 60 | https://www.4shared.com/office/IIYmjidr/Manuale_yamaha_XT_600_2kf-_ser.html (user upload by "davide.fipaldini"). Fetched through the public, no-login preview viewer https://www.4shared.com/web/preview/pdf/IIYmjidr | `raw/4shared-xt600-2kf-service-manual-ita/Manuale_yamaha_XT_600_2kf-service_manual_ITA.pdf`; images `pages/2KF-SI1_ita_p-01..60.png` (110 dpi); text layer is empty (scan) | oem-manual (**primary source for service-data.json**) |
| 2 | **Yamaha XT600Z(U) '88 Service Information, 3AJ-SE1** (Ténéré 3AJ). Supplement to *XT600Z(U) Service Manual 3AJ-ME1*. Same structure as #1, plus the XT600Z(U) wiring-diagram reference. | 1st ed. Dec 1987, printed in Japan | EN | 63 | Original http://xt600.ru/files/XT600Z_1988_Service-manual.pdf, now dead. Archived: https://web.archive.org/web/20180419103959/http://xt600.ru:80/files/XT600Z_1988_Service-manual.pdf | `raw/xt600ru-xt600z_1988_service-manual/XT600Z_1988_Service-manual.pdf`; images `pages/3AJ-SE1_eng_p-01..63.png` | oem-manual (sister model, same engine family; English terminology check) |
| 3 | "Explosionszeichnungen Yamaha XT 600 Bj. 83-89": Yamaha parts-catalogue drawings and parts lists. US-based (43F/49N/49R, plus "1986-" and "1989-" pages), re-laid out by "Bad Boy" for xt600.de. | c. 2003 compilation | EN | 50 | Archived: https://web.archive.org/web/2018/http://xt600.ru:80/files/XT600_1983-89_Parts-catalogue.pdf (also on xt600.de as xt-600-83-89.pdf) | `raw/xt600ru-xt600_1983-89_parts-catalogue/XT600_1983-89_Parts-catalogue.pdf`; `text/XT600_1983-89_Parts-catalogue.txt` | oem-manual drawings in a community compilation |
| 4 | Yamaha XT600Z Ténéré 1988–90 (3AJ) parts catalogue, scanned on a Xerox | n/a | EN | 101 | Archived: https://web.archive.org/web/2018/http://xt600.ru:80/files/XT600Z_1988-90_Tenere_Parts-catalogue.pdf | `raw/xt600ru-xt600z_1988-90_tenere_parts-catalogue/` (no text layer) | oem-manual |
| 5 | XT600E 3TB parts list, same "Bad Boy" layout | c. 2003 | EN | 46 | Archived: https://web.archive.org/web/2018/http://xt600.ru:80/files/XT600_3TB_Parts-catalogue.pdf | `raw/xt600ru-xt600_3tb_parts-catalogue/` | oem drawings, compilation (later model, reference only) |
| 6 | **Official wiring diagram, XT600 2KF 1987–89** (German Yamaha edition, "Farbenkodierung"). 33 numbered components, with a German flasher-relay variant. | scan | DE | 1 image | https://www.xt600.de/xt_werkstatt/_technische-referenz/-schaltplan/xt600_87_90_2kf.jpg | `raw/xt600de-schaltplan/xt600_87_90_2kf.jpg`; copy `pages/wiring_2KF_1987-89_xt600de.jpg` | oem-manual (scan hosted by owner club) |
| 7 | Wiring diagrams for the related types: 43F 1984–86, 3AJ 1988–90, and 3AJ without sidestand switch | scans | DE | 3 images | https://www.xt600.de/xt_werkstatt/_technische-referenz/-schaltplan/ (xt600_84_86.jpg, xt600z_88_90.jpg, xt600z_ab_bj_88_ohne_seitenstaenderschalter.jpg) | `raw/xt600de-schaltplan/` | oem-manual (owner-club hosted) |
| 8 | xt600.de "Wartungsdaten XT600-Modelle": table of 2002/1998/1991/**1987 2KF**/2NF/43F/XT550 service data, supplied by MiGa-Tech | web page | DE | n/a | https://www.xt600.de/xt_werkstatt/_technische-referenz/-wartungsdaten/wartungsdaten_xt600.htm (also wartungsdaten_tenere.htm) | `raw/xt600de-wartungsdaten/` | aftermarket-spec / club (secondary; agrees with #1, see `service-data.json` section `cross_check_secondary_xt600de`) |
| 9 | xt600.de type photos (2KF 1989, 43F, 3AJ) | n/a | n/a | images | https://www.xt600.de/xt_stammbaum/2KF-2NF-XT600.jpg etc. | `raw/xt600de-typenkunde-img/` | reference photos |

Downloaded by the **parallel parts/fiche agent** in the same folder. I used these, but did not download them:

- CMSNL fiche HTML for 2KF Europe 1987 (272KF-300E2), 2WJ2 Switzerland 1989 and 3PW1 France 1989: `raw/cmsnl-*`, diagrams in `fiche/`.
- XT600E 1990 English workshop manual: `raw/angelofarina/XT600E_Workshop_Manual_verysmall.pdf`, `text/XT600E_workshop_manual_en.txt`. I used it for the procedure order in `assembly-order.md`.
- Italian 3TB service PDF.
- xt600.de history pages: `raw/xt600de/`.
- motorcyclespecs.co.za, motorradundreisen and EBC pages.

## 2. Page images that matter for modelling

### Dimension data and figures

- 2KF-SI1, PDF p.41 (manual p.36): general dimensions. The figures are:
  - length 2210 mm (2290 mm for D/DK/N/S);
  - width 885 mm;
  - height 1230 mm;
  - seat height 885 mm;
  - wheelbase 1440 mm;
  - ground clearance 265 mm;
  - wet weight 153 kg;
  - turning radius 2200 mm.

  **These are tables, not a side-view drawing.**
- 2KF-SI1, PDF p.42: caster 27.25° and trail 109 mm.
- Part-dimension figures in 2KF-SI1:
  - PDF p.44: cam lobe A/B/C figure and head-warp figure;
  - PDF p.45: valve A/B/C/D figure;
  - PDF p.46: piston D/H, ring B×T and crank A/C/D/F figures;
  - PDF p.51: cylinder-head and crankcase bolt tightening sequence drawings;
  - PDF p.58: nut across-flats table.
- 3AJ-SE1 has the same figures on PDF p.46–48 and p.53 (tightening sequence).
- **No full-bike dimension drawing** (side or front view with dimension lines) was found for the 2KF.

### Exploded diagrams with spec and torque boxes

2KF-SI1, PDF p.9–32. File names are `pages/2KF-SI1_ita_p-NN.png`.

| PDF page | Assembly |
|---|---|
| 9 | Valves and rocker arms |
| 10 | Camshaft and cam chain |
| 11 | Crankshaft, piston and balancer |
| 12 | Transmission |
| 13 | Shift cam and forks |
| 14 | Crankcase |
| 15 | Kickstarter |
| 16 | Clutch |
| 17 | Cylinder |
| 18 | Cylinder head |
| 19 | Oil pump and oil delivery line |
| 20 | Carburettor |
| 21 | Front wheel |
| 22 | Rear wheel |
| 23–24 | Front and rear brakes |
| 25 | Front fork |
| 26 | Steering head and handlebar |
| 27–28 | Rear shock and swingarm |
| 29 | CDI magneto |
| 30 | Meters |
| 31–32 | Electrical components |

3AJ-SE1 has the Ténéré equivalents on PDF p.10–34.

### Cable, hose and wire routing (for realism)

- 2KF-SI1, PDF p.**37–40** (manual p.32–35, "Percorso cavi"). These are the 2KF's own routings for the handlebar, headstock, frame left and right, and the harness along the frame spine.
- 2KF-SI1, PDF p.**33–36** (manual p.28–31): lubrication diagrams showing the oil-tank hose routing (feed and scavenge).
- 3AJ-SE1, PDF p.39–42 (cable routing) and p.35–38 (lubrication): Ténéré versions.
- The wiring diagram is `pages/wiring_2KF_1987-89_xt600de.jpg`.

## 3. Searched for, not obtained

| Document | Result |
|---|---|
| **XT600 Service Manual 2KF-ME1** (English microfiche base manual, 1987), and the Italian 2KF-MI1 it references | Listed on xt600.ru as `/files/XT600_Service-manual_1987_2KF-ME1.pdf` (manuals index, archived https://web.archive.org/web/2018/http://xt600.ru/content/stati/instrukci-i-manualy-na-xt600.html). The file was **never captured by the Wayback Machine**, and the domain is now a spam site (404). **Not obtained: this is the biggest gap** (step-by-step procedures, special tools, base-manual-only data). |
| XT600 Service Manual 1988 3AJ-AE1; "XT600_Repair-manual_EN.zip"; xt600z-3aj6_spec.rar; XT600A/AC 1990 service manual | Same xt600.ru index; not archived. The XT600A/AC 1990 manual exists elsewhere (manualslib, captcha download; the parallel agent obtained an equivalent XT600E 1990 manual from angelofarina.it). |
| Yamaha XT600 1984 Service Manual (43F; US LIT-11616-04-22), plus the "1988 amendment" | Only paid copies found (retromotorcyclemanuals.com, repairmanual.com, emanualonline). The idoc.pub copy "Yamaha Xt600 43f - Manuale Officina" is dead (domain for sale). |
| 2KF owner's manual (2KF-28199-xx) | Not found. Probed the Yamaha Europe owner-manual CDN (`cdn2.yamaha-motor.eu/prod/owner-manuals/Motorcycles/P{2KF,2NF,43F,3AJ,2WJ,3TB}28199{E,G,F}{0-9,A-D}E.PDF`): all 404. Probed bike-parts-yam.com `/thumbs/y/pdf/u{model}{lang}{n}.pdf`: all 404. eBay paper copies only. |
| Dealer set-up / pre-delivery manual; service bulletins | None found. |
| 1987–89 XT600 brochure or press kit with a dimension drawing | Not found before the WebSearch budget (200/turn, shared) ran out. |
| Scribd: "Yamaha xt600 2kf Manuale" (60 pp, the same 2KF-SI1 as #1); "XT600 Service Manual German" (98 pp, model unverified); "Manual de Taller Yamaha Xt600" (ES) | Scribd returns a JS/client challenge, and downloads need a login. Not bypassed. |
| Horizons Unlimited HUBB threads ("Yamaha XT600 2KF service manual", "XT600E service manual download", which point to Moto Andalucia free manuals) | Cloudflare challenge. Not bypassed. |
| bike-parts-yam.com fiche for XT600 1988 | Captcha ("Verification required"). Not bypassed. CMSNL used instead. |
| Haynes "Yamaha XT600 & TT600 1983–89", Clymer M416 "XT600/TT600 1983–89", Bucheli 1789 | Commercial books; not obtained (secondary only). |
| archive.org | No XT600 2KF/43F service manual items. Items exist only for the XT600E 1990 German Bucheli repair guide (printermanual-yamaha-xt-600-e-reparatur-anleitung-ab-bj.-1990-), the 3TB exploded views, and a 2-page 3AJ wiring sheet (topmanuais-…-xt-600-z-tenere-198). Not downloaded because they are a different type or a trivial extract. |

## 4. Files written by this agent

- `service-data.json`: 417 entries in 43 sections, built by `_scripts/build_service_data.py` from `_work/2kf_spec_transcript.tsv`.
- `assembly-order.md`
- `SOURCES.md`
- `pages/2KF-SI1_ita_p-*.png` and `pages/3AJ-SE1_eng_p-*.png`
- `pages/wiring_2KF_1987-89_xt600de.jpg`
- `raw/4shared-xt600-2kf-service-manual-ita/`
- `raw/xt600ru-*`
- `raw/xt600de-schaltplan/`, `raw/xt600de-wartungsdaten/`, `raw/xt600de-typenkunde-img/`
- `text/XT600_1983-89_Parts-catalogue.txt`, `text/XT600_3TB_Parts-catalogue.txt`, `text/XT600_2KF_service_manual_ITA.txt` (empty: image-only scan)

## 5. Added by the verification pass (verify-xt600, 2026-12-16)

The shared WebSearch budget was already used up, so no new searches were run. Only these direct fetches were made:

| Source | URL / local path | Nature | Result |
|---|---|---|---|
| CMSNL product page, fork oil seal 43F-23145-10 | https://www.cmsnl.com/yamaha-xt600-1987-2kf-europe-272kf-300e2_model37387/oil-seal_43f2314510/ ; `raw/cmsnl-verify-xt600/` | dealer fiche | No dimensions listed. |
| de.wikipedia "Yamaha XT 600" | https://de.wikipedia.org/wiki/Yamaha_XT_600 | secondary | Gives "Standrohrdurchmesser 41 mm" (not model-specific) and 2KF 153 kg. Its disc sizes (298 mm) contradict OEM (267 mm), so treat it as a weak source. |
| bikez.com XT600 1988 | https://bikez.com/motorcycles/yamaha_xt_600_1988.php | secondary | US-model data (drum rear, 11 L). Not applicable; not used. |

Verification results are in `VERIFICATION.md`. The modeller-ready sheet is `MODELING-SHEET.md`.
