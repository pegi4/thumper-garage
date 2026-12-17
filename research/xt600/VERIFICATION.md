# XT600 2KF research: independent verification (verify-xt600, 2026-12-16)

Scope: adversarial re-check of `service-data.json`, `dimensions.json`, `parts.json`, `colours.json`, and the bike-type identification. Files written by the two earlier agents (docs and bom) were corrected in place. Every checked entry now has `verified: true/false` and a `verification` / `verificationNote` field. Scripts used are in `_scripts/` (`verify_parts.py`, `verify_names.py`, `apply_verification.py`, `geometry.py`). No network data was executed; all parsing was read-only.

**Web search budget:** the shared WebSearch budget (200 calls per turn, shared by all agents) was already exhausted when this pass started, so no new web searches could be run. Gap-filling used only:
- the documents already downloaded;
- one product-page fetch from CMSNL (`raw/cmsnl-verify-xt600/`), which listed no dimensions;
- direct fetches of de.wikipedia "Yamaha XT 600" and bikez.com.

## 1. JSON validity

All four JSON files parse (`json.load`). No schema breakage was found. Added top-level `verification` blocks to `service-data.json`, `dimensions.json` and `parts.json`.

## 2. Bike-type identification: confirmed

Both agents conclude **type 2KF, Europe/UK catalogue 272KF-300E2**, and I confirmed this from the raw CMSNL data in `raw/cmsnl-xt600-1987-2kf-europe/`:

| Evidence | Where in the CMSNL data |
|---|---|
| Model colour list: `0033 YAMAHA BLACK / 0036 WHITE / 00NJ FARAWAY BLUE` | model description |
| Frame 2KF2111000FH, note `FOR W,YB FIRE RED` | page 0018 |
| Tank 2KF-24110-00-01 CLEAN WHITE | page 0025 |
| Rims DAIDO/GOLD | pages 0027 and 0028 |
| Head 2KF1110100 marked `TYPE C`; 1VJ1110101 marked `TYPE A,B` | page 0002 |

**Naming detail:** the colour *type* is "0036 WHITE" (W). "Clean White" is the paint name of the tank and other white parts. The docs agent's "colour W 'Clean White'" and the bom agent's "type B WHITE 0036" describe the same scheme.

**Still an inference:** that a 1988–89 UK bike has the TYPE C engine (3AJ cylinder). The catalogue gives no frame-number break, so a VIN or engine number is needed to confirm it.

## 3. service-data.json (source: 2KF-SI1 Italian scans)

| Check | Result |
|---|---|
| Entries re-read against page images | 265 entries on PDF pages 27, 41, 42, 43, 46, 47, 48, 49, 52, 53, 54 and 56 (general dims, fuel/carb, transmission, chassis geometry, tyres, brakes, suspension, piston/rings/crank, clutch, carb jetting, engine torques, chassis torques, wheels, chain, ignition/CDI) |
| Transcription errors | **0** |
| Errors in the derived section | 2 |

Corrections to the derived section:
- **Front and rear axle "diameter" 14 and 16 mm was wrong.** Those are the *thread* sizes (M14×1.5 and M16×1.5). The hub bearings give the axle body diameter:
  - front: 93306-20209 = 6202 (15×35×11), so the body is **15 mm**;
  - rear: 93306-20310 = 6203 (17×40×12), so the body is **17 mm**.
  - The 6202 code and qty 2 are confirmed in the 43F parts book (`text/XT600_1983-89_Parts-catalogue.txt` line 764).
- **Swingarm pivot 14 mm** is flagged as thread size only, a lower bound.
- **Fork damper-rod bolt M14×1.5 at 62 Nm** (flagged by the docs agent) is confirmed as printed: table PDF p.54, and the diagram box on PDF p.25 shows 62 Nm on the bottom bolt with LOCTITE. The 3AJ-SE1 English table (`pages/3AJ-SE1_specs-56.png`) does not list this bolt, so no cross-check was possible.

## 4. dimensions.json (bom agent)

**Checked:** 78 of the 277 original entries, plus 17 new entries added by this pass (294 in total now). Of the 95 entries that now carry a verdict, 81 are verified true (64 original + 17 added) and 14 were corrected or rejected.

**Verified true, with the reference used:**
- 3AJ-SE1 page images (`pages/3AJ-SE1_specs-44/48/54.png`): valve springs, piston, rings, gear ratios, 3AJ caster/trail, 3AJ fork and shock data, swingarm limits.
- XT600E text: caster 27.75°, trail 116 mm, fork spring 478 mm, shock travel 71 mm, rotor nut 120 Nm, stem nut 72 Nm.
- xt600.de table: transcriptions are faithful.
- CMSNL: bearing and part numbers.

**Errors found (mostly applicability errors, not transcription errors).** The bom agent used the xt600.de "1987 2KF" column without noticing that it is the **German-market (G) set-up**. The OEM 2KF-SI1 shows separate UK/EUR values.

| key | was | now (UK/EUR 2KF, target bike) | evidence |
|---|---|---|---|
| main_jet_primary | #135 | **#125** (#135 = G, #138 = 2NF) | 2KF-SI1 PDF p.47 |
| jet_needle_primary | 5C42 clip 3 | **5C41-4/5** | PDF p.48 |
| jet_needle_secondary | 5X74 clip 4 | **5X74-3/5** | PDF p.48 |
| pilot_jet | #48 | **#46** | PDF p.48 |
| pilot_screw | 3 turns | **1½ turns** | PDF p.48 |
| needle_jet | V00/00 | **Ø2.6** (V00/00 are Teikei codes) | PDF p.48 |
| fuel_level | 6–8 mm | **5.0–7.0 mm** | PDF p.48 |
| ignition timing | 12° @1300 | **12° @1200**, 36° @4500 | PDF p.56 |
| overall_width | 845 mm (motorcyclespecs) | **885 mm** (the site's own "34.8 in" equals 885 mm) | PDF p.41 |
| weight wet | 154 kg | **153 kg** with oil and full tank | PDF p.41 |
| weight dry 140 kg | spec site | marked estimated, unsupported | – |
| weight 163 kg (Wikipedia 1987) | – | rejected | de.wikipedia now says 153 kg for the 2KF |
| fork stanchion 41 mm | cited as "oem-brochure", from Motorrad&Reisen | re-typed **estimated** | M&R page is unreliable: it also claims a rear drum brake and a 17" rear wheel. de.wikipedia says 41 mm (generic). Consistent with the M38×1.0 cap thread. |
| spoke count 36 | estimated | still unconfirmed | – |

**Other fixes:**
- Overall length, height, wheelbase, seat height and ground clearance were sourced from a spec site. They were re-sourced to OEM 2KF-SI1 p.36 (PDF 41); the values were unchanged and correct.
- Carb primary bore 27 mm was re-typed from "oem-brochure" to "derived" (from the Y27PV designation).
- Values the bom agent only had for 3AJ or XT600E now carry the 2KF value:
  - clutch spring 34.6 mm;
  - primary reduction 74/31;
  - rotor nut **90 Nm** (XT600E: 120);
  - steering stem nut **95 Nm** (XT600E: 72; 3AJ: 77).

**Added 2KF-specific OEM entries** (17 in total; the bom agent had no access to 2KF-SI1):
- caster 27.25° and trail 109 mm;
- fork spring 414.5 mm at 4.6 N/mm, oil level 140 mm, travel 255 mm;
- shock stroke 82 mm, spring 253.5 / 241.5 mm at 100 N/mm;
- swingarm side clearance 0.4–0.7 mm;
- turning radius 2200 mm, weight 153 kg;
- axle body diameters 15 and 17 mm (derived);
- total fork offset 60 mm (derived);
- sprocket centre distance 592 mm (derived).

**Error rate.** Of 78 checked original entries, 0 numbers were mis-copied from their cited source. 12 were wrong for the target bike (wrong market/model variant, a secondary-site error, or a mis-typed source). That is **about 15% wrong-for-target, 0% fabricated**.

## 5. parts.json (bom agent)

- **Every row checked automatically.** `_scripts/verify_parts.py` parsed the CMSNL embedded fiche JSON (`fieldcollection_CMSPartBlockList`: partCode, quantity, reference) for every assembly page and compared all 1,253 rows on ref + part number + qty.
  - **1,251 of 1,253 match exactly.**
  - The 2 non-matching rows are the bom agent's own flagged inferred rows:
    - front-wheel bearing 93306-20209 ×2: now **supported** by the 43F parts book;
    - Faraway Blue frame 2KF-21110-00-UJ: not part of the target bike.
- **Names:** a random sample of 40 rows was checked against the CMSNL product titles. 39 of 40 match. The one miss is a row whose description is honestly marked "description missing in CMSNL".
- **Error rate:** 0 fabricated rows; 0 qty or ref errors.
- Each row now carries `verified` and `verification`; sampled rows also carry `nameVerified`.

## 6. Remaining known weak points

- No OEM side-view or dimension drawing exists for the 2KF. All 3D coordinates in `MODELING-SHEET.md` beyond the OEM table values (wheelbase, caster, trail, seat height, ground clearance, L/W/H, wheel/tyre/rim/disc sizes) are **derived or estimated**, and each value is labelled.
- Not found anywhere:
  - fork tube OD (OEM);
  - inner tube length;
  - triple-clamp offset as a separate figure;
  - shock eye-to-eye;
  - swingarm length;
  - footpeg position;
  - handlebar width;
  - tank dimensions;
  - engine overall dimensions;
  - exhaust pipe diameters.
- More web searching (aftermarket fork tubes, shocks, headers, owner measurements) needs a follow-up turn with a fresh search budget.
