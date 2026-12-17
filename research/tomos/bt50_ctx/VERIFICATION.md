# Tomos BT 50 / AT / ATX / NTX / CTX 80 / Cross 50: verification pass (verify-bt50_ctx, 2026-12-17)

This was an adversarial check of the first research pass in this folder. Every check below was made by re-opening the cited document and reading the value on the page image. The researcher's own transcriptions were not used as evidence.

**Renders.**
- The workshop manual (WM) pages 6, 7, 8, 21, 24, 26, 28, 30, 36, 42, 46 and 52, and owner's manual (OM) pages 3-4 (rotated), were re-rendered at 170 dpi into `raw/render/verify/` through `tools/heavy.sh`.
- Catalogue tables were read from the existing 150 dpi renders in `raw/render/{ctx_hi,bt_hi,atx_hi}/`.
- Leaflets were read from `pages/` and the high-resolution dLib images in `raw/dlib/img/`.
- The museum book (TMS) was read from `../raw/dlib/brovinsky.txt`.
- No OCR was used.

**Marks.** `_scripts/verify_update.py` applies the marks to the JSON. It is idempotent and must be re-run after `build_data.py` / `build_parts.py`, because those scripts regenerate the JSON:

```
python3 -I _scripts/verify_update.py <bike_dir>
```

Each checked row or entry now carries:
- `"check": {"status": "verified|corrected|unverifiable", "by": "verify-bt50_ctx 2026-12-17", "note": <page and quote>}`
- an updated `verified` flag.

The `service-data.json` conventions string now says `verified=true` means one of two things: two or more independent documents agree, or this pass re-read the value on the cited page and found it exact. Values from a single secondary source (TMS) stay `verified=false` even when the quote is right.

## 1. Totals

| Data | Checked | Verified | Corrected | Unverifiable | Value actually wrong |
|---|---|---|---|---|---|
| service-data.json rows | 158 of 173 | 142 | 14 | 2 | 0 numbers wrong. The 14 corrections are attribution, applicability or page errors, plus 2 unsupported secondary claims (below) |
| dimensions.json entries | 53 of 54 | 43 | 7 | 3 | 0 numbers wrong. 4 photo estimates had the WM cited instead of the Commons photo; 3 Cross values were applied to the Junior although only the Senior page gives them |
| colours.json model/year records | 12 of 12 | 8 | 3 | 1 | **1 wrong colour** (BT 50 S 1988 "white", really silver) and 1 invented year range ("1983-1990 (WM)") |
| parts.json rows | 295 of 1,377 (7 complete table pages) | 295 | 2 names completed | 0 | **0 wrong part numbers, 0 wrong quantities** |
| Sound licences | 4 downloaded files | 4 | 0 | 0 | 0 |
| Commons photo licences | 3 | 3 | 0 | 0 | 0 |

**Error rate.**
- Numeric values: 0 wrong out of about 200 read by hand.
- Metadata and applicability: about 10 % of checked rows needed a fix. The most common cause is the 1978 Cross leaflet: page 2 is the Senior and page 3 the Junior, and both were cited as "p2".
- Colours: 1 wrong out of 12.
- Part numbers: 0 errors in 295 rows.

## 2. Key numbers checked (sample of the most important ones)

| # | Item | Stored value | Evidence (page, quote) | Result |
|---|---|---|---|---|
| 1 | Bore × stroke, 50 cc | 38 × 43 mm | WM p8 "Premer bata 38 mm / Hod bata 43 mm"; L85 "38 × 43"; L73 "38 mm ... 43 mm"; L78 p2/p3 | verified |
| 2 | Displacement | 49 cm³ | WM p6 and p8 "49 cm³"; L85; L88 | verified |
| 3 | CTX 80 bore | 46 mm | CAT_CTX p6 ref 9 "219132 BAT D46X54/14 KPL" | verified (single document) |
| 4 | CTX 80 stroke | 48 mm | no factory source. CTX has its own crankshaft 221903 (BT 50 S 207131, ATX 221962) and crankcase 226004 (BT 50 S 221669). 46×48 = 79.8 cm³; 46×43 = 71.5 cm³ | **unverifiable** (plausible) |
| 5 | Compression and power table by market | 11:1 / 9:1 / 7.5:1 / 7:1; 4 / 1.6 / 1.3 / 1.09 kW | WM p6 table re-read row by row | verified. The 9:1 "YU" applies to the ATX only: **applies narrowed** |
| 6 | 1.6 kW rpm | 5000 | WM p6 5000; OM p3 "1.63 KW at 5500"; L88 "1,6 kW pri 5500"; TMS 5500 | **corrected**: rpm conflict added |
| 7 | BT 50 torque | 5 Nm @ 7500 | L85 "5 Nm kod 7500 min⁻¹" | verified |
| 8 | AT/ATX torque | 3.39 Nm @ 3000 | OM p3 | verified |
| 9 | Primary drive | 61:15 = 4.066 | WM p8; L78 p2 "15-61, i = 4,066" | verified |
| 10-14 | Gears 1-5 | 38:10, 34:15, 35:22, 31:25, 29:27 | WM p8; L78 p2 (5th printed 1:1,073, which is rounding) | verified |
| 15 | Chain | 1/2 × 3/16 in, 100 links | WM p8 "1/2.3/16, 100 členov" | verified |
| 16 | Sprocket range | Z10-15 / Z30-33 | WM p8 | verified |
| 17 | BT 50 S sprockets | 14 / 33, chain 101 | CAT_BT p8 "207829 VERIŽNIK Z14"; p30 "221595 Z33", "221836 VERIGA 101 VALJČEK" | verified |
| 18 | CTX 80 sprockets | 13 / 49 (47/46/42), chain 118 | CAT_CTX p36 refs 5, -, -, -, 28 | verified |
| 19 | Junior sprockets | 15/50 = 3.33 | L78 **p3** (not p2) | **corrected** (page) |
| 20 | Senior factory ratio | 12:50 | L78 p2 "Tovarniško je vgrajeno prestavno razmerje 12 : 50" | verified |
| 21 | Tyres AT/BT | 2.50-17 / 2.75-17 | WM p7, p46; L85; L88; NL89; CAT_BT p28/p30 | verified |
| 22 | Tyres ATX 50 C | 2.50-18 / 2.75-18 | OM p3; L88; TMS. WM p7/p46 say 17" (conflict kept: early ATX) | verified |
| 23 | Tyres NTX / CTX | 2.75-18 / 3.00-18 | WM p7; CAT_CTX p34/p36 | verified |
| 24 | Tyres Junior / Senior | 2.5-19 / 3-17 (TMS 18); 2.50-21 / 3.50-18 | L73 p2; L78 p2; TMS | verified, conflict kept |
| 25 | Rims AT/BT | 1/1.35×17, 1/1.6×17 | WM p46; L85 | verified |
| 26 | Rims NTX/CTX | 1.60×18 | WM p46 gives 1.6×18 for the NTX **front** only (the rear is printed "2,75 × 18", a tyre size). CTX 295596 is front and rear (CAT_CTX p34/p36) | **corrected** |
| 27 | Wheelbase AT/BT/NTX | 1225 | WM p7; OM p4 (AT) | verified |
| 28 | Wheelbase ATX | 1235 (OM) / 1320 (WM) | both re-read | verified, conflict kept. See hypothesis in §4 |
| 29 | Length/height/width AT/BT | 1815 / 1125 / 670 | WM p3; L85; L88 | verified |
| 30 | Length ATX | 1950 / 1860 / 2010 | OM p4, NL89, L88, TMS, WM p4 | verified (3 values) |
| 31 | Dry weights | AT 68, BT 70, ATX 70, NTX 74 | WM p7; OM p4; L85; L88; NL89 | verified |
| 32 | Weights Junior / Senior / CTX | 65 / 67 / 74 | L73, L78 p3, TMS; Senior and CTX TMS only | verified (Senior and CTX: single secondary source) |
| 33 | Gross weight | 220 / 225 | L85 220 (BT). NL89 225 is printed for ATX and NTX only, not the AT | **corrected** |
| 34 | Brakes | disc Ø220; drums 90 / 125 / 105 / 110 | WM p7; L85; NL89 | verified. CTX support is TMS plus CAT_CTX "ZAVORNI DISK", not the WM |
| 35 | ATX rear drum | 125 (WM, L88) / 105 (NL89) | L88 prints only "bobnasta", with no diameter | **corrected** (L88 removed as support) |
| 36 | Fork travel | BT 90 / AT-ATX 100 / NTX 160 / ATX 50 C 140 | WM p6, p42; OM p3; L85; L88 | verified |
| 37 | Rear travel | 60 / 95 / 35 | WM p6; OM p3; L88 | verified |
| 38 | Cross fork 32 mm, 175 travel; rear 100 mm, 12° | applied to "cross_50" | L78 **p2 = Senior page** | **corrected**: Senior only; the Junior is undocumented |
| 39 | Carburettors and jets | BING 18/12/110, jet 58; BING 1/19/23, jet 75; BING 1/18/109/II, jet 88, idle 40, slide 5; BING 21/20/128; VHB 26 BS, jet 105 | WM p36 (the EN column misprints "18/12/10"); CAT_BT p16; CAT_CTX p16; L78 p2 | verified |
| 40 | Ignition timing | 1.8 ± 0.1 (contact) / 0.8 ± 0.25 (BT breakerless) | WM p28, p30. The OM gives 1.5 ± 0.1 (conflict kept) | verified |
| 41 | Spark plugs | F75/W5AC T1/CV225; F80/W4AC; F100/W3AC; gap 0.5 | WM p26; OM p4; CAT_CTX p6 | verified |
| 42 | Piston size classes, oversize | 38.01/38.02; d1-d4; 38.50 | WM p21 | verified |
| 43 | Engine torques | 10 / 12-15 / 30 / 30 / 35 / 20-25 Nm | WM p24 | verified |
| 44 | Tank capacities | 9.5 / 16 / 8 / 19 | WM p7, p52; NL89; L73; TMS (CTX) | verified (CTX: TMS only) |
| 45 | Junior top speed | "75 / up to 110" | L73 75 and L78 p3 ~75. The 110 (road sprockets) and "about 80" are **TMS only** | **corrected** (attribution) |
| 46 | Tyre OD arithmetic (9 sizes) | 552-654 mm | recomputed | verified |

Values recorded as conflicts and not resolved (all quotes re-read and correct):
- AT 50 NL compression: 7.5:1 (WM) vs 7:1 (NL89).
- ATX/AT mixture: 1:50 (WM) vs 25:1 (L88).
- Timing: 1.8 (WM) vs 1.5 (OM).
- ATX magneto: 50 W (L88, NL89, TMS) vs 90 W (OM).
- BT carburettor: WM (BT 50) vs CAT_BT (BT 50 S). These are probably two model years, not an error.
- Junior rear tyre: 17" (L73) vs 18" (TMS).

## 3. Applicability and model mix-ups found

1. **Cross 50 Junior vs Senior (L78).** Page 2 of the "Pot 3/1978" leaflet is the Senior and page 3 the Junior. Four Junior values were cited as p2; their page is now 3. Five values from the Senior page had been applied to "cross_50" as a whole: fork 32 mm / 175 mm, rear shocks 100 mm / 12°, clutch 4+3 plates, chain 12.7 × 5.20 × 7.8, and the 8 l tank (this one is also in L73, so it stands). These are now marked Senior-only, with the Junior unconfirmed.
2. **CTX 80 values sourced to the WM.** The WM covers only the AT, BT, ATX and NTX. The CTX disc 220 / drum 110, rims 1.60×18 and 25/25 W headlamp now cite TMS or the CTX catalogue instead.
3. **Headlamp 25/25 W.** L88 covers only the ATX 50 C. The AT 50 value comes from OM p4 and the CTX 80 value from CAT_CTX p38.
4. **9:1 / 1.6 kW markets.** The WM gives "AT 50 GB, N / ATX 50 GB, N, YU / NTX 50 GB, N", so only the ATX was sold in YU in this form.
5. **WM photos are AT 50, not BT 50.** WM p3 shows the AT 50 and says the BT 50 is "in appearance similar". The BT 50 hard points correctly come from the Commons BT 50 photo, but dimensions.json cited the WM for them. The source is now re-attributed for head rake, head top, swingarm pivot and seat height.
6. **Puch vs Tomos.** No Puch value was found in this family's data. The Puch Maxi reference appears only in the aftermarket tuning list (Gilardoni 74 cc), where SOURCES.md already says it is for A3/A35 engines, not this 5-speed engine.
7. **A3 vs A35 vs 5-speed.** The aftermarket cylinder kits listed in SOURCES.md §D are correctly flagged as A3/A35/A52/A55 fitments, not AT/BT/ATX. No mix-up in the JSON.
8. **L73 language.** The 1973 Junior leaflet text is Serbo-Croatian ("Tehnički podaci ... vazdušno hlađen"), not Slovenian. The metadata is corrected in service-data.json and SOURCES.md.

## 4. Hypotheses raised (recorded in notes, NOT applied as corrections)

- **WM ATX/NTX dimension blocks.** WM p4 (ATX) and p5 (NTX) print the identical block 2010 / 1120 / 760 mm. WM p7 gives the long-travel, 18"-wheel NTX a 1225 mm wheelbase and the ATX 1320 mm. NL89 gives ATX 1950 and NTX 2080, and the OM gives ATX 1235. The WM ATX/NTX cells look copied or swapped. **Use OM 1235 for the ATX 50 C. The NTX wheelbase is effectively unknown until someone measures one.**
- **NTX rear "35 mm".** This is the shock stroke, not wheel travel (the mono-shock linkage multiplies it).
- **BT head angle.** Re-measured on the Commons photo it comes out at 28-31° (31° stored). The tolerance was widened from ±3° to ±4°.

## 5. Colours (colours.json)

| Record | Stored | Evidence | Result |
|---|---|---|---|
| AT/BT tank (WM) | black/white/silver, "1983-1990 (WM)" | WM p52 "srebrna, črna, bela, AT, BT 50"; the WM gives **no years** | **corrected** (years removed) |
| ATX tank (WM) | red/black/white | WM p52; NL89 "Rood, Wit"; L88 photo | verified |
| NTX tank (WM) | white/green/red | WM p52 "bela, zelena, rdeča"; NL89 "Army-green" | verified |
| AT 50 NL, ATX NL, NTX NL 1989 | KLEUR boxes | NL89 | verified |
| BT 50 1985 | silver, blue/red stripes | L85 photos; Commons | verified |
| **BT 50 S 1988** | **white** | L88 p2 colour photo: **metallic silver-grey**, red/blue/light-blue stripes, black frame, silver cast wheels | **corrected → silver** |
| ATX 50 C 1988 | red | L88 photos | verified |
| CTX 80 | white/blue | Commons only; the "1984?" date cannot be right for a 1988-93 model | **unverifiable** |
| Cross 50 Junior | yellow unit, green frame | L78 p3 colour photo | verified |
| Cross 50 Senior | red tank, frame "green?" | L78 p2 colour photos: green frame and swingarm, red-orange tank and tail, dark seat, white front mudguard | **corrected** (frame confirmed green) |

No paint codes exist in any document checked, which confirms the researcher's finding.

## 6. Part-number rows (parts.json)

Seven complete table pages were re-read row by row against the 150 dpi renders: ref, part number, quantity and name, and for the ATX the per-model quantities A-D.

| Catalogue | Page (pdf) | Group | Rows | Wrong |
|---|---|---|---|---|
| CTX 80 | 6 | 2 cylinder/crank/clutch | 48 | 0 (2 truncated names completed: ref 30 "PESTO SKLOPKE KPL (z deli 24,31-41)", ref 42 "AKSIALNI KROGLIČNI LEŽAJ 10X24X9") |
| CTX 80 | 16 | 7 carburettor | 36 | 0 |
| CTX 80 | 36 | 14 rear wheel | 36 | 0 |
| BT 50 S | 16 | 7 carburettor | 32 | 0 |
| BT 50 S | 30 | 14 rear wheel | 38 | 0 |
| ATX 50 C | 11 | 2 cylinder/crank/clutch (A-D quantities) | 58 | 0 |
| ATX 50 C | 27 | 9 frame/tank/swingarm (A-D quantities) | 47 | 0 |
| **Total** | | | **295** | **0** |

These 295 rows now have `verified=true`; the other 1,082 stay `verified=false`. The two names were also fixed in `parts/ctx80_221900.tsv`, so a rebuild keeps them. Two catalogue misprints were found and left as printed: CTX "MATICA M14X11 L" (the ATX catalogue has M14x1 L), and CTX main jet "(ST.6203)".

## 7. Sound and photo licences

- **Freesound.** Pages were re-fetched on 2026-12-17: #378349 CC0, #378347 CC0, #675214 CC0, #553396 CC BY 4.0. All match SOURCES.md §C and the files in `../sounds/raw/bt50_ctx/`.
- **Commons.** Checked through the API on 2026-12-17: Tomos_BT_50_02.jpg CC0 (Shabicht), Tomos_BT50.jpg CC0 (Shabicht), Bt50org.jpg CC BY-SA 4.0 (Nejc1971). All match references/index.json.

## 8. Not checked in this pass (remain as the researcher left them)

- **WM pages not checked:** p22, p40, p44, p48, p50 and p54. These cover small-end, crank run-out, frame, handlebar, shock and pivot torques, wheel torques, lining data and chain slack (15 service rows, 1 dimension).
- **NL89 NTX panel top:** length, height and width (2080 / 1110 / 750) were not re-read.
- **Untranscribed catalogue rows:** 1,082. The untranscribed ATX groups and the BT 50 N catalogue are unchanged.
- **Tuning and aftermarket URLs** (SOURCES.md §D): not re-fetched.
