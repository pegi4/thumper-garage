# BMW F 900 XR (K84, MY2020-2027): sources

## What the bike is

"BMW XR900" = **BMW F 900 XR**, development code K84 (the sister roadster F 900 R is K83).

- Launched at EICMA 11/2019 for MY2020. It was revised for MY2025, with production from 10/2024. MY2026 and MY2027 are still current.
- Wikimedia Commons file "Bmw xr900.png" is an F 900 XR (MotorideTV still).

Type codes come from the official manual index `raw/bmw-rm-0K21/Nav_01_2026-12-17.xml`:

| Years | Variant | Type code | Engine |
|---|---|---|---|
| 2020-24 | EU 77 kW | 0K21 | A24A09A |
| 2020-24 | EU A2 (70 kW, 35 kW reduction possible) | 0K41 | A24A09A |
| 2020-24 | USA | 0K23 | A24A09A |
| 2020-24 | EU (other) | 0K24 | A24A09A |
| 2025+ | EU | 0R01 | A24A09B, EU5+ |
| 2025+ | A2 | 0R11 | A24A09B, EU5+ |
| 2025+ | USA | 0R03 | A24A09B, EU5+ |
| 2025+ | EU (other) | 0R04 | A24A09B, EU5+ |

Alternative reading: the **S 1000 XR** (inline four) — see section F.

## A. Documents found and downloaded

All files are in `raw/`, which is gitignored. Text extracts are in `text/`.

| # | Type | Document | Local file | URL |
|---|---|---|---|---|
| 1-5 | Rider's manual (official, EN) | F 900 XR EU 0K21/0K41, editions 11/2019, 05/2020, 03/2021, 06/2022, 06/2023 | `raw/bmw-rm-0K21/F_0K21_RM_{1119,0520,0321,0622,0623}_01.pdf` | https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/<file> |
| 6-8 | Rider's manual (official, EN) | F 900 XR 2025+ 0R01/0R11, editions 11/2024, 07/2025, 03/2026 | `raw/bmw-rm-0R01/F_0R01_RM_{1124,0725,0326}_01.pdf` | same pattern |
| 9-12 | Rider's manual (official, US EN) | 0K23 11/2019 and 05/2020; 0K21_0623_07 (US 2023-24); 0R03 03/2026 | `raw/bmw-rm-us/` | same pattern |
| 13 | Manual index | BMW Motorrad rider-manual navigation XML (lists every type key and edition) | `raw/bmw-rm-0K21/Nav_01_2026-12-17.xml` | https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/01/Nav.xml |
| 14 | Rider's manual (S 1000 XR) | S 1000 XR 0P11, 03/2026 (for the alternative) | `raw/bmw-rm-s1000xr/S_0P11_RM_0326_01.pdf` | same pattern |
| 15 | Press kit | "The new BMW F 900 R and F 900 XR", 11/2019, EN (41 pp), plus FR and ES | `raw/press-global-2019-T0301997/press-kit-2019-{EN,FR,ES}.pdf` | https://www.press.bmwgroup.com/global/article/detail/T0301997EN |
| 16 | Press kit | "BMW Motorrad presents the new BMW F 900 R and F 900 XR", 11/2024 (MY2025 revision, 18 pp) | `raw/press-global-2024-T0446319/press-2024.pdf` | https://press.bmwgroup.com/global/article/detail/T0446319EN |
| 17 | Press release | Model maintenance measures MY2023 (T0401533EN): HTML + PDF | `raw/press-modelyear/T0401533EN.*` → `text/press-MY2023-T0401533EN.txt` | https://press.bmwgroup.com/global/article/detail/T0401533EN |
| 18 | Press release | Model update measures MY2024 (T0422235EN) | `raw/press-modelyear/T0422235EN.html` → `text/press-MY2024-T0422235EN.txt` | https://press.bmwgroup.com/global/article/detail/T0422235EN |
| 19-20 | Press release | MY2026 revision measures (T0451071EN) and Model Update 2026 (T0453992EN); no F 900 XR change listed | `raw/press-modelyear/T045*.pdf` | press.bmwgroup.com |
| 21 | Press release | Model update MY2027 (T0458673EN): XR Comfort Package now includes the M Endurance Chain | `raw/press-modelyear/T0458673EN.pdf` | https://www.press.bmwgroup.com/global/article/detail/T0458673EN |
| 22 | Service bulletin (USA, via NHTSA) | SIB 11 11 21 "Inaccurate oil level reading on dipstick" (engines before 3721116N; max 4 l oil) | `raw/nhtsa/MC-10205097-9999.pdf` | https://static.nhtsa.gov/odi/tsbs/2021/MC-10205097-9999.pdf |
| 23 | Service bulletin (USA) | DME intermittent faults | `raw/nhtsa/MC-11005280-0001.pdf` | static.nhtsa.gov |
| 24 | Service bulletin (USA) | Rattling rear side panels | `raw/nhtsa/MC-11006754-0001.pdf` | static.nhtsa.gov |
| 25 | Recall (USA) | 20V-146: 0K23 emergency-stop brake-light flashing | `raw/nhtsa/RCMN-20V146-2121.pdf` | static.nhtsa.gov |
| 26 | Parts fiche (BMW ETK via dealer) | F 900 XR 0K21/0K23 ECE: 25 groups, 283 diagrams, 1518 rows | `raw/bobs-f-900-xr-0k21-0k23-ece/` (HTML) → `fiche/f-900-xr-0k21-0k23-ece/` (283 JPG + fiche.json) | https://www.bobsbmw.com/microfiche/series/f-900-xr-0k21-0k23-ece |
| 27 | Parts fiche (BMW ETK via dealer) | F 900 XR 2025 0R01/0R03 ECE: 249 diagrams, 1270 rows | `raw/bobs-f-900-xr-25-0r01-0r03-ece/` → `fiche/f-900-xr-25-0r01-0r03-ece/` | https://www.bobsbmw.com/microfiche/series/f-900-xr-25-0r01-0r03-ece |
| 28 | Press photos | 2019 press set: 261 photo ids listed, 145 thumbnails (800 px) | `raw/press-global-2019-T0301997/photos.tsv`, `photos800/` | BMW PressClub |
| 29 | Press photos | 2024 press set: 27 thumbnails | `raw/press-global-2024-T0446319/photos800/` | BMW PressClub |
| 30 | Press photos (full res) | 18 images, listed below | `raw/press-fullres/` | BMW PressClub |
| 31-34 | Commons images | 4 images, listed below | `references/commons/` | commons.wikimedia.org |
| 35-44 | Sound recordings | 10 Freesound HQ previews | `raw/sounds/fs-*/` | see `references/sound/RECORDINGS.json` |

Full-resolution press photos in `raw/press-fullres/`:

- **Studio RH profiles:**
  - 2020: P90373128 Racing Red, P90373138 Light White.
  - 2025: P90579158 Sport, P90579159 Triple Black, P90579160 Racing Red (used for calibration).
- **Other angles:** P90373129, P90373139, P90373153, P90382731 (LH action shot), P90382738, P90382753, P90382755, P90382756, P90579155-157.
- **Frame/engine phantom:** P90373173.
- **Akrapovič sports silencer:** P90579142.

Commons images in `references/commons/`:

| File | Licence | Credit / note |
|---|---|---|
| `BMW_F900XR_(1).png` | CC BY 3.0 | MotorNL video still, RH |
| `Bmw_xr900.png` | CC BY 3.0 | MotorideTV |
| `BMW_F900XR_2026.jpg` | CC BY-SA 4.0 | MotorideSA |
| `BMW_F_900_XR_Heck_(2024-05-04_Sp_ret).JPG` | CC BY-SA 3.0 de | Photographer attribution per the Commons file page is required on reuse; the name is not repeated here |

Document counts by type:

| Type | Count |
|---|---|
| Rider's manuals | 12 F 900 XR + 1 S 1000 XR |
| Manual index | 1 |
| Press kits | 2 (2019 in 3 languages; 2024) |
| Model-year press releases | 5 |
| SIB/TSB | 3 |
| Recall | 1 |
| Dealer ETK fiche catalogues | 2 (532 diagrams) |
| Full-resolution press photos | 18 (+172 thumbnails) |
| Commons images | 4 |
| Sound recordings | 10 |
| Exhaust maker pages | 6 (web only) |

## B. Derived outputs (this folder)

**Data files:**

- `service-data.json`: 188 rows, all quotes machine-verified in the PDF text. Edition coverage is recorded in presentIn/quoteNotFoundIn. Built by `_scripts/build_service_data.py`.
- `parts.json`: 532 assemblies and 2788 rows (1275 unique P/Ns). It includes a P/N diff between 2020-24 and 2025+, and a 40-row sample re-check passed 40/40. Built by `_scripts/build_parts.py`.
- `dimensions.json`: 163 entries. Built by `_scripts/build_dimensions.py`.
- `colours.json`: 9 paint codes, 11 model-year colour rows and 84 per-part allocations. Built by `_scripts/build_colours.py`.
- `MODELING-SHEET.md`.

**References:**

- `references/power-torque-presskit2019-digitised.json`: power and torque curve 3000-9250 rpm, with P = T·ω check. Built by `_scripts/trace_presskit_curve.py`.
- `references/sideview-2025-P90579160-points.json`: 23 side-view points. Built by `_scripts/fit_wheels.py` and `_scripts/sideview_points.py`.
- `references/sound/RECORDINGS.json` and `references/sound/EXHAUSTS.json`: same schema as `research/sounds/*.json`, key `f900xr`.
- `references/sound-analysis/fs-*.orders.json`: cycle-harmonic and order analysis. Built by `_scripts/twin_orders.py` (numpy only; scipy is not installed, so `research/sounds/scripts/analyse_recording.py` could not run).

**Pages** (`pages/`, 110 dpi):

- Press kit 2019 p.36 (output/torque chart) and pp.37-38 (technical data).
- RM 06/2023 general views (pdf 24-27) and maintenance schedule (p.251).
- RM 03/2026 general views (pdf 24-27).

**Text** (`text/`): page-marked layout and raw extracts of all manuals, press kits, releases and SIBs.

## C. Key facts and conflicts noticed

- **Firing:** BMW: "crankshaft with 90 degree offset crankpins and an ignition distance of 270/450 degrees" (PK2019 p.9). Valve timing and lift are **not published** anywhere public.
- **Rated-power rpm:** PK2019 short text says 77 kW at **8 750** rpm. The long text, spec table and chart all give 8 500, so 8 750 is treated as a typo.
- **Chassis geometry:**
  - PK2019: 1521 mm wheelbase, 60.5° head angle, 31 mm offset, 105.2 mm trail. These are inconsistent with each other (≈134 mm trail implied).
  - PK2024: 1535 mm, 64°, 105 mm.
  - motorradundreisen database: 1523 mm.
  - Photo of the 2025 bike: 1531-1541 mm and ≈65° (the earlier ≈62.4° was not reproduced; see VERIFICATION.md).
- **Exhaust valve diameter:** 27.2 mm (PK2019) vs 27.3 mm (PK2024).
- **Rider's-manual changes across editions:**
  - Spark plug: LMAR8J-9E, then LMAR9J-9E (05/2020-06/2023), then LMAR8J-9E again (2025+).
  - Rear axle torque: 100 Nm, raised to 125 Nm from 06/2022.
  - Gear ratios are omitted from the 06/2023 and 2025+ EU manuals (the 06/2022 edition still has them); PK2024 still lists the same ratios. Compression 13.1:1 is printed in every edition, including 06/2023 and 2025+ (corrected in the verify pass).
- **Colour codes:** MY2022 Triple Black is "Blackstorm met." per BMW's MY2024 release ("Black: Blackstorm met. No longer available"), but paultan.org says "Black Storm Metallic 2".
- **Stock silencer mass:** 6.8 kg (SC-Project, Mivv), 6.82 kg (LeoVince-derived), 7.41 kg (Akrapovič −1.6 kg = 21.6 %).
- **Comfort Package chain:** the MY2023 release already mentions "M Endurance Chain is content of comfort package (not for BR)", while MY2027 calls it "new content".

## D. Sound and exhaust sources

- **Recordings:** see `references/sound/RECORDINGS.json`. No freely licensed F 900 R/XR or F 750/850 GS recording was found on Freesound or Wikimedia Commons.
  - The proxies are 270° twins: CFMOTO 450MT (CC BY 4.0), Africa Twin, Interceptor 650 and Bonneville.
  - F 800 GS 360° twins are included as contrast.
  - YouTube and social clips were not collected; they are links-only by rule and none were needed for the analysis.
- **Exhausts** (`references/sound/EXHAUSTS.json`):
  - Akrapovič Slip-On S-B9SO1-HAPLT (chromeburner, rideapart)
  - SC-Project B36D-34T (shop.sc-project.com)
  - Mivv B.037.LC4T and others (mivv.com)
  - LeoVince 14353STU (leovince.com)
  - BMW/Akrapovič sports silencer (PK2024, fiche 77_1794)
- **Stock noise:** stationary 92 dB(A) and drive-by 77 dB(A) per https://www.motorradundreisen.de/motorraddatenbank/bmw/f-900-xr-11334.html. This is a secondary source; it is unverified against the type approval.

## E. Accessories (fiche group 77, both catalogues, 55 distinct diagrams)

- **Luggage:** Touring case, Topcase 30 l, Soft luggage / Softbag 3, Atacama luggage (2020-24), tank-top bag, rear pocket, luggage grid, Duffle bag.
- **Seats:** Comfort, high, and low-profile bench seats.
- **Screens:** Sport windscreen, tinted windshield, high windshield retrofit (2025).
- **Engine and protection:** engine spoiler, engine protection bar, axle protectors (2025).
- **Controls:** HP milled hand levers, HP/milled footrests, shift/brake lever retrofit.
- **Electronics:** Shift Assistant Pro, cruise control / Dynamic cruise control retrofit (2025), heated grips (2020-24), alarm, RDC tyre-pressure sensors, LED auxiliary headlights, USB charger.
- **Navigation:** ConnectedRide Navigator / Cradle, Navigator VI.
- **Other:** M Endurance chain, centre stand, hand guards, handlebar-end mirrors (2025), "Nachrüstung Abgasanlage" (2025 retrofit exhaust = sports silencer).
- **Press-kit accessories:** milled parts, sports silencer with Akrapovič, high windshield, high seat, soft cases, engine spoiler in body colour / Racing Red / Granite Grey matt (2019).

## F. S 1000 XR (alternative reading of "XR")

From `raw/bmw-rm-s1000xr/S_0P11_RM_0326_01.pdf` (pdf p.230):

- Engine A11A10C: 999 cc inline four, 80 x 49.7 mm, CR 12.5:1.
- 125 kW @ 11000 rpm and 114 Nm @ 9250 rpm.
- Max 12000 rpm; idle 1270 ± 50 rpm.

Generations: K49 (2015-19; 0D03/0D13…) and K69 (2020-23 0E41/0E43; 2024+ 0P11/0P13). These are not researched further; this folder is the F 900 XR.

## G. Searched for but NOT found, or not accessible

- **BMW repair manual (RSD/RepROM) and TIS/AOS workshop data:** not public; it needs a BMW dealer or AOS subscription. Valve timing, valve clearances and tightening torques beyond the RM are therefore missing.
  - A Scribd upload shows valve clearances (inlet 0.11-0.20, exhaust 0.30-0.35 mm), but the model is unconfirmed and it needs a login, so the values were **not used**.
- **BMW country websites** (bmw-motorrad.*, bmwmotorcycles.com tech-data pages) time out for scripts (HTTP 000). Wunderlich and motorworks return 403.
  - The Akrapovič site search was an error page, and its fact-sheet link returned HTML instead of a PDF.
- **ManualsLib** copies of the RM are behind a captcha; the official PDFs were used instead.
- **Homologation:** no public EU type-approval / CoC values were found (fiche 01_1141 "EC Certificate of Conformity" lists no parts). The noise value is secondary only.
- **The MY2022 BMW release (T0336232EN)** is no longer served; its content is quoted from paultan.org and motorradonline.de.
- **Not checked yet:** Arrow, Remus, GPR, Zard, HP Corse, Bodis exhausts; intake/airbox dimensions; a calibrated 2020-24 side view.

## H. Paid options (not bought)

| Item | Price | Note |
|---|---|---|
| BMW Motorrad repair manual / AOS (Aftersales Online System) time-based access for independent repairers | price not found publicly (time-based subscription) | would give valve timing and clearances, torques, wiring |
| Haynes / Clymer manual for F 900 R/XR | none exists (searched 2026-12-17) | Haynes covers only S1000RR/R/XR 2010-17: US$59.95 print+online (us.haynes.com) — wrong bike unless the S 1000 XR is meant |
| Freesound lossless originals | free, but need a login | only HQ OGG previews were downloaded |
| Used printed BMW workshop literature (eBay) | about US$20-200 | coverage of the F 900 XR unconfirmed |
