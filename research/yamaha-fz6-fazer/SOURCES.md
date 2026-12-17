# Yamaha FZ6-S Fazer (S1, 2004–2007; target 2005 5VX6): source register

Compiled 2026-12-17 by the res-yamaha-fz6-fazer agent. Paths are relative to `research/yamaha-fz6-fazer/`. Downloaded files are untrusted data. Nothing in them was executed. They were read with `python3 -I` scripts kept in `_scripts/`, outside the download folders. `raw/` is gitignored.

Nature tags follow `../DATA-MODEL.md`: `oem-manual`, `oem-brochure`, `dealer-fiche`, `aftermarket-spec`, `owner-measured`, `derived`, `estimated`, `secondary`.

## 0. Type identification: S1 FZ6 vs FZS600 vs S2

| Generation | Years | Engine | Model codes (EU unless noted) | How to tell |
|---|---|---|---|---|
| FZS600 Fazer (not this bike) | 1998–2003 | 599 cc carburettor inline-4 (press PR03a: FZ6 is "the first full model change in six years"; the new engine is "developed directly from the 2003 YZF-R6") | 5DM1…5DMD 1998–2001, 5RT1…5RT5 2002–03 (club sheet `codigo_de_modelos_fazer_98_04.pdf`) | Pre-FZ6 frame and dimensions per PR03a: wheelbase 1,415, caster 24°, trail 88.6, rear arm 516.5 mm, fork pitch 190 mm, 41 mm forks, 110/70 + 160/60 tyres |
| **FZ6-S Fazer / FZ6-N, S1 (this bike)** | **MY2004–2006 (EU 5VXL/4P53 2007 keeps the S1 body, but on the S2-family frame 4S8-21110-29 and the 4S8 header/catalyst with an O2 sensor: verifier, PDF 1F5VX-352S1)** | **600 cc fuel-injected inline-4 from the 2003 YZF-R6: 65.5 × 44.5 mm, 12.2:1, 72 kW @ 12,000** | FZ6-S: **5VX1 2004, 5VX6 2005, 5VXB 2006 (5VXC AUS), 5VXD 2006 FZ6-SS, 5VXL 2007**. FZ6-SA ABS: 4P51/4P52 2006, 4P53/4P54 2007. FZ6-N: 1B31 2004, 1B33/1B35 2005, 1B37/1B39 2006, 1B3D 2007. US "FZ6" (half-faired = Fazer body): 5VX3/5VX4 CAL 2004; 5VX8/5VX9 CAL/5VXA CDN 2005 | CF die-cast aluminium frame (two halves), **underseat "up-muffler"**, 4-into-2-into-1 header |
| FZ6 Fazer S2 (not this bike) | 2007–2010 | Same 600 cc R6-derived engine family (S2 tuning not researched here) | FZ6-SHG 4S8, FZ6-SAHG, FZ6-S2 etc. (OM names `u4s8s0`, `u5s2s0` …) | Different body; mid-pipe length differs (a used LeoVince S1 full system is described as fitting "2004 2005 2006 FZ6 only due to the length of the midpipe") |

Target: **2005 FZ6-S Fazer, model code 5VX6**, EU/UK. The base workshop manual is the US FZ6-SS (5VX3/5VX4). The US 2004 "FZ6" is the half-faired bike with the same chassis, engine and body. EU differences (lights, speedometer, catalyst variants, restricted Spanish "78 CV" 2007 model) are flagged per row.

## 1. Documents found and downloaded

The club library *Fazer Hispania* (`fazer-hispania.com`, "Biblia Fazero" page) hosts Yamaha factory PDFs. They were downloaded without a login. Saved index pages: `raw/fazer-hispania/biblia_fazero.htm`, `historico.htm`.

| ID | Document | Nature | Pages | Local file | Use |
|---|---|---|---|---|---|
| SM04 | **Yamaha FZ6-SS/FZ6-SSC Service Manual** LIT-11616-17-50 (5VX-28197-10), 1st ed. Nov 2003, EN | oem-manual | 432 | `raw/unz-5vx-28197-10/5vx-28197-10.pdf` (from `manuales/5vx-28197-10.zip`) | All specs (ch.2), torques, firing order (p.89 / 3-12), exhaust removal (p.222) |
| SM05 | FZ6-ST/STC Supplementary Service Manual LIT-11616-18-43 (5VX-28197-11), Aug 2004, EN. Also embeds the full base manual | oem-manual | 469 | `raw/fazer-hispania/5vx-28197-11.pdf` | 2005 changes: piston H 5 mm, 15-link chain check, con-rod bolt 15 Nm + 120°, pivot 125 Nm |
| SM06A | FZ6-SA 2006 supplementary manual 5VX-28197-S3, Dec 2005, ES | oem-manual | 113 | `raw/fazer-hispania/5vx-28197-s3.pdf` | ABS: 212 kg wet, 185 kg max load, 25 A rectifier |
| SM04N | FZ6-N 2004 supplementary manual 1B31-AS1, ES | oem-manual | 77 | `raw/unz-1b31-as1/1b31-as1.pdf` | Naked: 1,085 mm height, 201 kg |
| SET04 | FZ6-S 2004 set-up (assembly) manual 5VX1-AS2, ES | oem-manual | 36 | `raw/unz-5vx1-as2/5vx1-as2.pdf` | Crate assembly only, not used for data |
| OM04 | FZ6-S owner's manual 2004, 5VX-28199-S1, ES (EU) | oem-manual | 90 | `raw/fazer-hispania/fz6-s_2004_u5vxs1_2.pdf` | EU spec pages 8-1…8-3 (82–84) |
| OM05 | FZ6-S owner's manual 2005, 5VX-28199-S2, ES | oem-manual | 90 | `raw/fazer-hispania/fz6-s_2005_u5vxs2.pdf` | Same spec pages, 2005 |
| OM06 | FZ6-S/FZ6-SS owner's manual 2006, 5VX-28199-S3, ES | oem-manual | 90 | `raw/fazer-hispania/fz6-s___fz6-ss_2006_u5vxs3.pdf` | Tachometer red zone "a partir de 14000 rpm" |
| OM06A | FZ6-SA owner's manual 2006, ES | oem-manual | 92 | `raw/fazer-hispania/fz6-sa_2006_u4p5s0.pdf` | ABS |
| OM07 | FZ6-S owner's manual 2007, ES | oem-manual | 94 | `raw/fazer-hispania/fz6-s_2007_u5vxs4.pdf` | 2007 |
| OM04N | FZ6-N owner's manual 2004, ES | oem-manual | 90 | `raw/fazer-hispania/fz6-n_2004_u1b3s0_1.pdf` | Naked |
| PC05 | **Parts catalogue 1D5VX-352S1, FZ6-S 2005 5VX6** (Spanish print) | oem-manual (parts book) | 76 | `raw/fazer-hispania/fz6fazer_2005_5vx6.pdf` | Target BOM cross-check, colour table (p.5–6) |
| PC05US | Parts catalogue 1D5VX-100E1, FZ6 2005 5VX8/5VX9/5VXA (USA/CAL/CDN), EN | oem-manual | 78 | `…/fz6fazer_2005_EEUU_Canada_5vx8.pdf` | US variant |
| PC06 | Parts catalogue 1E5VX-300E1, FZ6-S 2006 5VXB/5VXC (EU/ZA/AUS), EN | oem-manual | 77 | `…/fz6fazer_2006_5vxb_Europa_Surafrica_Australia.pdf` | English part names, model-label country table |
| PC06A | Parts catalogue 1E4P5-352S1, FZ6-SA 2006 4P51/4P52 | oem-manual | 79 | `…/fz6fazerabs_2006_4p51.pdf` | ABS parts, DRMK/DPBMC colours |
| PC07 | Parts catalogue 1F5VX-352S1, FZ6-S 2007 5VXL | oem-manual | 75 | `…/fz6fazer_2007_5vxl.pdf` | 2007 |
| PC07A | Parts catalogue 1F4P5-352S1, FZ6-SA 2007 4P53/4P54 | oem-manual | 78 | `…/fz6fazerabs_2007_4p53.pdf` | 2007 ABS |
| PCN04…06 | Parts catalogues FZ6-N 1B31 (2004), 1B33 (2005), 1B37 / 1B39 (2006) | oem-manual | 73–74 each | `…/fz6_2004_1b31.pdf` etc. | Naked variant diffs and colours |
| BRO04 | **Yamaha Motor Europe brochure "Fazer 600" 2004, 3MC-IMB07001-04E**, EN | oem-brochure | 4 | `raw/fazer-hispania-brochures/2004-fz6_fazer-english.pdf` | Spec table, colours, accessories |
| PR03a | **Yamaha Motor Co. news release 21 Aug 2003**, "Release of the 2004 Yamaha Sports FZ6-S Fazer and FZ6-N FZ6" | oem-brochure (press) | HTML | `raw/yamaha-global-press/2003_0821_fz6.html` (https://global.yamaha-motor.com/news/2003/0821/fz6.html) | **Swing-arm 590 mm, fork pitch 210 mm, steering 35°, link-less Monocross, 4-2-1 up-muffler with No.2–No.3 balance pipe, twin-pipe-look protector, group injection, cam/duct changes vs R6** |
| PR03 | Yamaha Motor Co. Tokyo Motor Show press information, 22 Oct 2003 (FZ6 spec table) | oem-brochure (press) | HTML | `raw/yamaha-global-press/2003_1022_tms-03.html` | 72 kW (97.9 PS)/12,000; 63.1 N·m/10,000; dry 186 kg (Fazer) / 180 kg (FZ6) |
| CLUBCOL | Club colour-code sheet "Código de colores de Yamaha" | secondary | 4 | `raw/fazer-hispania/codigo_de_colores_de_yamaha.pdf` | Marketing names ↔ codes (Galaxy Blue 0865 etc.) |
| CLUBMOD | Club model-code sheet "Código de modelos Fazer 98–04" | secondary | 1 | `raw/fazer-hispania/codigo_de_modelos_fazer_98_04.pdf` | Model-code history |
| CLUBSPD | Club speed table "Tabla de velocidad Yamaha FZ6" | secondary | 1 | `raw/fazer-hispania/tabla_de_velocidad_yamaha_fz6.pdf` | Speed per gear/rpm (rear OD 629.8 mm). 234 km/h @ 12,000 in 6th |
| CMSNL ×6 | CMSNL dealer fiche (Yamaha catalogue data embedded in pages): FZ6-S 2004 5VX1 (x_model45346), **2005 5VX6 (45361)**, 2006 5VXB (45375), FZ6-SS 2006 5VXD (45391), 2007 5VXL (45406), FZ6-N 2005 1B33 (43060), all "England" | dealer-fiche | 48 blocks each | `raw/cmsnl-<tag>/`, parsed `data/cmsnl_*.json`; 48 GIF diagrams of 5VX6 in `fiche/fz6s-2005-5vx6-england/` | Primary BOM (English names, qty, supersessions) |
| PHOTO | 24 factory press photos, 2004–2007 per colour (3/4 front-right views) | oem-brochure (press photo) | – | `raw/fazer-hispania-historico/*.jpg` | Colours, wheel/frame finish (not calibrated) |
| COMMONS | 11 freely licensed Wikimedia Commons photos (licence and author in `references/commons/ATTRIBUTION.json`) | owner photos | – | `references/commons/` | **Calibrated side view**: `2009-02-10_2008_Yamaha_FZ6_on_stand.jpg` (US FZ6 with S1 body, right side, CC BY-SA 4.0). Naked right side: `Yamaha_FZ6.jpg` (CC BY 2.0). Rear view with outlets: `2008_Yamaha_FZ6_rear_…jpg` |
| AFT | LeoVince LV One 8422E product page; Two Brothers V.A.L.E. FZ6 install sheet (manualsdir); GPR Ghost (Hurtle Gear AU listing) | aftermarket-spec | HTML | not saved (WebFetch). URLs added by the verifier: leovince.com/en-be/product/8422e-lv-one-yamaha-fz6-fz6-ns-fazer-2004-2006; leovince.com/en-us/product/1811-3091-lv-one-yamaha-fz6-fz6-ns-fazer-2004-2006; manualsdir.com/manuals/628778/two-brothers-racing-yamaha-fz6.html | Exhaust options, LV One weight 5.10 kg = OEM −0.80 kg |
| FS | Freesound pages 146428, 855305 | – | HTML | `raw/freesound/` | Recording metadata |

Counts by type:

| Type | Count |
|---|---|
| Service manuals (incl. supplements, set-up manual) | 5 |
| Owner's manuals | 6 |
| Parts catalogues (PDF) | 10 |
| Dealer fiche (CMSNL) | 6 |
| Brochures | 1 |
| Press releases | 2 |
| Club sheets (secondary) | 3 |
| Aftermarket pages | 3 |
| Photo sets | 2 (24 press + 11 Commons) |
| **Total** | **38** |

## 2. Page images that matter for modelling (`pages/`, 110 dpi PNG, 72 files)

| File | Content |
|---|---|
| `SM-5VX-28197-10_p-028.png` (2-1) | General specs: L 2,095, W 750, H 1,215, seat 795, WB 1,440, GC 145, turning 2,800 mm, wet 207 kg. **Verified visually** |
| `…_p-029.png` … `p-036.png` (2-2…2-9) | Engine specs: bore/stroke, CR, valves, cams (lobe A/B), springs, crank widths A/B, clutch, gear ratios, Mikuni 36EIDW ×2. Visually verified except p.34 |
| `…_p-037.png` … `p-040.png` (2-10…2-13) | Chassis: caster 25°, trail 97.5, rims MT3.50/MT5.50, tyres, discs 298×5 / 245×5, fork 43 mm/130 mm, shock 50 mm, chain 50V4 ×118. **Verified** |
| `…_p-041.png` … `p-043.png` (2-14…2-16) | Electrical: ignition 5° BTDC @1,300, CR9EK, bulbs, fuses |
| `…_p-045.png` … `p-053.png` | Tightening torques (engine/chassis) |
| `…_p-056.png`, `p-063…075` | Cable/hose/wire routing diagrams (realism) |
| `…_p-089.png` (3-12) | **Firing order** chart: #1 0°, #2 180°, #4 360°, #3 540°. Cylinders numbered #1–#4 left to right in top view |
| `…_p-222.png`, `p-223.png` (5-1/5-2) | Exhaust system removal drawing and parts list |
| `SM-5VX-28197-11_p-007/008`, `SM-5VX-28197-S3_p-010/011`, `SM-1B31-AS1_p-009` | 2005 / ABS / FZ6-N spec changes |
| `OM-5VX-28199-S1/S2_p-082…084` | EU owner's manual specs 2004/2005 |
| `BRO-3MC-IMB07001-04E_p-001…004` | Brochure (spec table, colours, accessories) |
| `PC-1D5VX-352S1_p-005/006`, `PC-1E5VX-300E1_p-005/006`, `PC-1E4P5-352S1_p-006` | Colour code tables and colour types A/B/C per model code |
| `PC-…_p-022/023/062` | Exhaust / frame figures in the catalogues |
| `CLUB-speed-table_p-001.png` | Speed table |

Fiche diagrams: `fiche/fz6s-2005-5vx6-england/` holds 48 GIFs named `<tag>_<code>_<NAME>.gif`. PDF FIG n = CMSNL code n+2. The exhaust drawing `…_0014_EXHAUST.gif` (5VX1351-C120) shows the 4-into-2-into-1 header, the catalyst pipe (ref 6), muffler assy 1 (ref 11, twin end caps) and protector (ref 19).

## 3. Searched for, not obtained

| Item | Result |
|---|---|
| Dimensioned side-view drawing / homologation (EC WVTA, COC) sheet | Not found publicly. The calibrated reference is the Commons photo, scaled by wheelbase (see `dimensions.json`) |
| Power / torque curves (OEM) | **Not published** in any OEM document found. Only peaks: 72 kW @ 12,000, 63.1 N·m @ 10,000. Magazine dyno charts exist in paid back issues only |
| Valve timing (IVO/IVC/EVO/EVC) | **Not in the SM** (Yamaha gives only cam-lobe A/B dimensions and timing marks). Not found elsewhere |
| Rod length, cylinder tilt angle | Not published |
| Rev-limiter rpm | Not published. Red zone starts at 14,000 rpm (OM06) |
| European base SM 5VX1-AS1 (Spanish) | Listed on the club page (`manuales/5vx1-as1.zip`). Not downloaded because the English US base manual covers the same content |
| FZ6-N owner's manuals 2005–2007, FZ6-SA 2007 OM, parts catalogues FZ6-N 2007 1B3D and FZ6 ABS 2007 5S31 | Listed on the club page, not downloaded (not needed for the target) |
| CMSNL FZ6-SA ABS fiche | No ABS model id found on CMSNL (probed ids 45340–45411, 43040–43125). ABS covered by PDF catalogues PC06A/PC07A |
| Freely licensed FZ6 recording | **None found** on Freesound or Wikimedia Commons (searched "fz6", "fazer", "yamaha fz6", "yamaha fazer", "yamaha 600", "fz600", "r6 motorcycle", "yzf r6"). Proxies listed in `MODELING-SHEET.md` §7 |
| Aftermarket exhaust dimensions (can length/OD) | No maker published can dimensions. Only weights/legal status (LeoVince). Geometry is estimated |
| Haynes manual | The club page links a scanned copy (`manuales/FZ6_04-08_Haynes_Manual.pdf`). That is a copyright infringement of a paid book, so it was **deliberately not downloaded** |
| ybr.jp, 600riders.com threads, Revzilla, J&P | Timeouts or HTTP 403/410; not used |

## 4. Paid options (not purchased)

| Item | Price seen (Dec 2026 search snippets) | Value |
|---|---|---|
| Haynes Service & Repair Manual 4751 "Yamaha FZ6 Fazer 2004–2008" (ISBN 9781785210426) | US$ 26.14 (repairmanual.com, H4751); US$ 54.95 (haynes.com, out of stock); £24.73–25.80 (eBay UK new); AU$ 79.99 (Supercheap Auto) | Wiring colour diagrams, some extra dimensions; no valve timing expected |
| Yamaha paper service manual LIT-11616-17-50 / 5VX-28197-10 | used copies on eBay, typically US$ 40–80 (not price-checked in detail) | Same content as SM04 (already free) |
| Magazine dyno tests (e.g. MO Motorrad 12/2006 exhaust test "Sound am Heck"; MCN, Motorrad 2004 tests) | back issues ~€5–10 each (testberichte.de lists MO 12/2006) | Power/torque curves, stock vs aftermarket dB |
| LeoVince catalytic converter 6522K (needed for LV One homologation) | €141.30 (LeoVince web shop, −10 %) | – |

## 5. Files written by this agent

| File | Content | Count |
|---|---|---|
| `service-data.json` | Spec tables, torques, supplements, OM/brochure/press rows, engine-sound derived rows | 569 rows (243 verified visually or by arithmetic, 326 text-layer) |
| `parts.json` | 2005 5VX6 BOM (CMSNL England) with per-row applicability across 16 catalogues (6 CMSNL + 10 PDF), colour remarks, variant diff lists | 48 assemblies, 1,122 rows, 982 unique part numbers. Variant-difference lists: 1,297 rows |
| `dimensions.json` | Canonical keys (OEM, press, derived, photo-scaled with `tol`) | 90 entries |
| `colours.json` | 13 paint codes, 13 per-model colour tables, 2005 part-colour allocation, hex estimates | – |
| `MODELING-SHEET.md` | Anchors, coordinates, derivations, sound tables, exhaust options, recordings, accessories | – |
| `fiche/`, `pages/`, `references/` | 48 diagrams, 72 page PNGs, 11 Commons photos | – |
| `_scripts/` | `parse_catalogue_pdf.py`, `parse_spec_tables.py`, `parse_torques.py`, `cmsnl_scrape.py`, `compare_cmsnl_pdf.py`, `build_*.py`, `commons_fetch.py`, render/extract shell helpers | – |
| `data/`, `text/` | Parsed intermediates and pdftotext output | – |

## 6. Verification summary

- **Parts:** CMSNL England fiche and the Yamaha PDF of the same model code were compared per (FIG, ref) on partNo and qty:

  | Model | Identical groups | Notes |
  |---|---|---|
  | 5VX6 | 1,044 / 1,069 | The 25 differences are market differences: Spain-only fender refs 33–38 shift the numbering; UK mph speedometer and headlight alternates |
  | 5VXB | 1,069 / 1,071 | Stays swapped between refs 24/29 |
  | 5VXL | 1,076 / 1,080 | Supersession duplicates |
  | 1B33 | 1,027 / 1,051 | – |

  1,119 of the 1,122 target rows are confirmed in the PDF. The three unconfirmed rows are UK-only headlight and speedometer parts.
- **Specs:** SM04 spec pages 2-1, 2-2 … 2-6 and 2-8 … 2-13 were read on the page images. The SM05 copy of the base tables is identical (331 rows), but it comes from the same source text.
- **Dimensions:** the photo scale was checked against OEM values:

  | Check | Photo | OEM / nominal |
  |---|---|---|
  | Seat height | 790 mm | 795 mm |
  | Screen top / overall height | 1,225 mm | 1,215 mm |
  | Front tyre OD | 591 mm | 599.8 mm |
  | Rear tyre OD | 620 mm | 629.8 mm |
  | Swing-arm length | 597 mm | 590 mm (press) |
- **Conflicts recorded:**

  | Item | Values |
  |---|---|
  | Ground clearance | 145 mm (SM/OM) vs 130 mm (brochure) |
  | Dry weight | 187 kg (brochure) vs 186 kg (press) |
  | Piston height H | 4 mm (2004) vs 5 mm (2005) |
  | Swing-arm pivot torque | 120 vs 125 N·m |
  | Con-rod fastening | nut +150° vs bolt +120° |
  | Front turn signals | EU 10 W vs US 21/5 W |


## 7. Verification

The adversarial verification pass of 2026-12-17 (checks, corrections and remaining doubts) is in `VERIFICATION.md`.
