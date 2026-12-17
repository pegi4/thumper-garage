# Tomos APN family: verification pass (verify-apn, 2026-12-17)

This pass re-opened the cited sources independently and checked the researcher's numbers, part rows and model/year applicability. It then corrected the JSON.

- **Script:** `_scripts/verify_update.py`. It is idempotent. Run it with `python3 -I research/tomos/apn/_scripts/verify_update.py research/tomos/apn`.
- **Row marks:** every re-checked row has `verifiedBy: "verify-apn 2026-12-17"` plus a `verification` note. Rows that could not be confirmed have `verified: false`.
- **Reproducibility:** the live sources were fetched again into `raw/verify/` (gitignored). Nothing downloaded was executed.

## 1. Are the sources genuine and are the local copies faithful?
| Check | Result |
|---|---|
| TN-APN6 flipbook pages 4 and 7, fetched live from dvotaktol | sha256 identical to `raw/dvotaktol/apn6_tn/p004.jpg` and `p007.jpg` |
| OM-APN6S-ALP flipbook page 9, live | sha256 identical to the raw copy |
| OM-APN4 flipbook page 11, live | sha256 identical to the raw copy |
| PC-APN6 PDF on obnovi.si, HEAD request | 200, `application/pdf`, 4,216,127 bytes: the same size as `raw/obnovi/APN6.pdf` |
| `pages/*.jpg` against `raw/` | byte-identical copies |
| 4L wiki technical data (`action=raw`, live) | bore 38, CR 7,0, 1st 59,91, 4th 17,14, 57 kg and main jet 66 all present |
| Freesound #166717 (live page) | CC0 confirmed. The saved pages for #699628 and #787922 (CC BY 4.0), #22041 (CC BY 3.0) and #587860 (CC BY-NC 4.0) carry the licences claimed |
| Commons metadata (`raw/web/commons_apn.json`) | the licence and author of all 9 photos and the PD sound match the claims |

## 2. Numeric values: 64 key numbers re-read on the source page
Unless noted, "✓" means the value was re-read on the cited page image or text layer and matches.

| # | Item | Value | Source re-read | Result |
|---|---|---|---|---|
| 1-3 | bore / stroke / displacement, APN 6 | 38 / 43 / 49 cm³ | TN p.2 (flipbook p004) | ✓ |
| 4-6 | bore / stroke / cc, 6S/Alpino | 38 / 43 / 49 | OM6S p.7 | ✓ |
| 7-9 | bore / stroke / cc, APN 4 | 38 / 43 / 49 | OM4 p.8 | ✓ |
| 10 | CR, APN 6 | 6,5:1 | TN p.2; 1986 leaflet text | ✓ |
| 11 | CR, 6S/Alpino | 9:1 | OM6S p.7 | ✓ |
| 12 | CR, APN 4 (and 9:1 for the 14 TLS) | 6,5:1 | OM4 p.8 | ✓ |
| 13 | CR, Tricikel | 8:1 | BR-1976 text | ✓ |
| 14 | CR, 4L (sibling) | 7,0:1 | 4L wiki (live) | ✓ |
| 15-16 | power / torque, APN 6 | 1,85 kW @5000; 4,02 J @3500 | TN p.2, 1986 leaflet | ✓ |
| 17 | power, 6S/Alpino | 1.8 kW @6000 | OM6S p.7 | ✓ |
| 18 | power, APN 4 M/MS | 1,84 kW @5000 | 1981 leaflet | ✓ |
| 19 | top speed, APN 6 | 48 km/h | TN p.2 | ✓ |
| 20 | top speed, 6S/Alpino | 49 km/h | OM6S p.7 | ✓ |
| 21 | per-gear speeds, APN 6 | 15/25/35/48 | TN p.5 (flipbook p007) | ✓ |
| 22 | overall ratios, APN 4 | 1:50 / 26 / 18,50 / 14,30 | OM4 p.9 | ✓. Check: 7,50 km/h per 1000 rpm at 14.3 with OD 570 = 7.51 ✓ |
| 23 | km/h per 1000 rpm, APN 4 | 2,15 / 4,10 / 5,86 / 7,50 | OM4 p.9 | ✓ |
| 24 | 4L overall ratios | 59,91 / 31,34 / 21,99 / 17,14 | 4L wiki | ✓ |
| 25-26 | sprockets, APN 4 | 12 / 34 | OM4 p.10 | ✓ |
| 27 | front sprocket, APN 6 | Z13, 207.130 | PC6 PDF p.12 | ✓ (page was cited as p.11) |
| 28 | rear sprocket, APN 6 | Z32, 207.797 | PC6 PDF p.38 | ✓ (page was cited as p.37) |
| 29 | chain, APN 6 | 94 rollers, 200.633 | PC6 PDF p.40 | ✓ (page was cited as p.37) |
| 30-32 | sprockets, A6G 2010 / Hip Hop 2010 | 12/33; 12/37 | PDF text layers (206303, 231349, 232937) | ✓ |
| 33-34 | tyres, APN 6 | 2½-18 front and rear | TN p.2; 1986 leaflet "18" x 2,50"" | ✓ |
| 35-36 | tyres, 6S/Alpino | 2½-17 / 2¾-17 | OM6S p.7 | ✓ |
| 37 | front tyre, late APN 6 | 2½-17, 044.967 | PC6 PDF p.36 | ✓ (page was cited as p.35) |
| 38 | **rear tyre, late APN 6** | **2¾-17, 044.969** | PC6 PDF p.38 | **missing → added** |
| 39 | tyre dynamic OD, APN 4 | 570 mm | OM4 p.11 | ✓ |
| 40 | spokes, APN 4 | Ø2,75 × 178, 2 × 36 | OM4 p.11 | ✓ |
| 41 | spokes, APN 6 | 219.462 ×36 per wheel | PC6 PDF p.36 and p.38 | ✓ |
| 42 | Hip Hop wheels | rim 1.85-16, tube 3.00/3.25-16, disc D230 | PDF text layer | ✓ |
| 43-44 | brake drum / shoe width | 105 / 25 | OM4 p.11; BR-1976 "105 X 25" | ✓ |
| 45 | wheelbase, APN 6 | 1180 | TN p.2 | ✓ |
| 46 | wheelbase, 6S/Alpino | 1175 | OM6S p.7 | ✓ |
| 47 | wheelbase, Tricikel | 1450 | BR-1976 | ✓ |
| 48 | length, APN 6 / 6S | 1820 / 1820 | TN p.2, OM6S p.7, 1986 leaflet | ✓ |
| 49 | length, APN 4 M/MS | 1810 | 1981 leaflet | ✓ |
| 50 | length × width × height, A-ON and APN 4 family | 1810 × 625 × 990 | TMS-2015 App. Table 4 | ✓. **Applicability widened** (see 4.4) |
| 51 | mass, APN 6 / 6S | 55 / 55 kg | TN p.2; OM6S p.7; 1986 leaflet ("brez goriva", without fuel) | ✓ |
| 52 | mass, 4 M / 4 MS / 4 H | 55 / 61 / 62 kg | 1981 leaflet; OM4 p.8; BR-1976 | ✓ |
| 53 | payload | 150 kg | TN p.2, OM6S p.7 | ✓ |
| 54-55 | suspension travel, APN 6 / 6S | 60/60; 70/56 | TN p.2; OM6S p.7 | ✓ |
| 56 | suspension travel, APN 4 | 65/60 | OM4 p.11; 1981 leaflet | ✓ |
| 57 | fork oil / damper oil, APN 6 | 40 cm³ SAE 30 per leg; 48 cm³ per damper | TN p.9 | ✓ |
| 58 | gearbox oil | 400 cm³ | TN p.7 and p.9, OM4 p.9 and p.19 | ✓ |
| 59 | tank, APN 6 / 6S / Alpino / APN 4 | 4 / 5,8 / 4,8 / 5,5 l | TN p.2; OM6S p.7; OM4 p.11 | ✓ (the conflict stays open) |
| 60 | ignition timing, points gap, plug gap | 1,5 mm BTDC; 0,35-0,45; 0,5 | TN p.2 and p.8 | ✓ |
| 61 | flywheel nut torque | 28-30 Nm | TN p.8 item 31 | ✓ |
| 62 | APN 4 carburettor | Bing 1/12/226, Ø12, MJ 64, clip in 2nd groove | OM4 p.9 | ✓ |
| 63 | APN 6 carburettor | 219.999, MJ 60 (209.998), needle jet 2,17 A | PC6 PDF p.20 | ✓ |
| 64 | 6S/Alpino Dell'Orto SHA 14-12P | MJ 51 on B and E; MJ 49 on C and D; on B-E | PC98 PDF p.23 X columns | ✓ |
| - | head-bearing balls | 42 × Ø5, 044.535 | PC6 | ✓ (page was cited as p.29; corrected to p.30) |
| - | small-end bush / main bearings | 10×14×13; 17×40×12 ×2 | PC6 PDF p.8 | ✓ (page was cited as p.7) |
| - | lights, APN 6 | headlamp Ø105 6 V 15/15 W; tail 6 V 3 W | TN p.2 | ✓ |
| - | lights, late APN 6 | 12 V 25/25 W (044.701); tail 12 V 5 W; regulator 221.582 | PC6 PDF p.42 | ✓ |
| - | maintenance intervals | APN 6: 500 … 18000 km; 6S: 300/1500/3000/6000 | TN p.7-8; OM6S service-record page | ✓ |
| - | 2010 colour codes | M71 = RAL 9006, S91/S92 = RAL 9017, S01 = RAL 9003, + LAK/GRU/KOM/C51/Z51 | Hip Hop 2010 text layer | ✓ (9 codes) |
| - | estimated geometry | head angle 27°, seat ~850 mm and the others | PC98 cover line art, re-measured | reproducible: fork line 27.8°, axles at (217,985)/(627,990) px. **Both wheels are ~7 % oversize** in the drawing. Scaled by the wheels, the seat is ~810 mm. Kept as `verified: false`, with tolerances |
| - | derived values | chain 94 × 12.7 = 1193.8; 2½-17 OD ≈ 559.8 | recomputed | arithmetic ✓ (the OD remains an estimate) |

**Result:** 64 numbers were checked, with **0 wrong values**. Everything wrong was metadata:
- **One omission:** the late APN 6 rear tyre (4.1).
- **Page numbers:** 9 PC-APN6 citations were off by one (or by three for the chain), and 5 PC-APN6S-ALP rows cited p.30 instead of p.31 (4.2).
- **Paraphrased quotes:** 6 rows (4.5).
- **One unsupported side claim:** the kick and shift lever sides (4.3).

**Unverifiable in this pass:**
- **Tricikel rear tyre width "2,75":** the dLib OCR cuts the text after "16". The row is now `verified: false`.
- **OM-APN6S-ALP wiring-diagram bulb wattages (p.24):** "Pozicijska 12V 4W" and "Stop 12V 10W" were not re-read. Note that they disagree with the tech page, which gives 3 W and 15 W.
- **TN p.10-12 rows** (chain slack, lever free play, wiring) were not re-read; their marks are unchanged.

## 3. Part-number rows: 267 PC-APN6 rows and 110 PC-APN6S-ALP applicability rows checked against page images
| Catalogue | Pages re-read (1-based PDF page; image `p-NNN` = page NNN+1) | Rows | Errors |
|---|---|---|---|
| PC-APN6 (visual transcription) | p.8 cylinder/crank/clutch (35), p.10 clutch (15), p.12 gearbox (32), p.20 carb (31), p.22 exhaust (15), p.24 frame (30), p.28 swingarm (19), p.36 front wheel (26), p.38 rear wheel (38), p.40 chain (2), p.42 electrics (24) | 267 | **0 transcription errors** |
| PC-APN6S-ALP (OCR + visual applicability) | p.3 model codes; p.23 Dell'Orto (43); p.29 frame/mudguards (34); p.31 tank/seat/decals (33): part numbers and X/. columns | 110 | **0 errors** in part numbers or applicability |
| PC-APN6S-ALP p.33 swingarm/shocks/stand | read from the image; applicability had **not** been captured (OCR) | 29 | applicability added; 12 missing rows appended |
| 2010 A6G / Hip Hop | 14 spot rows against the PDF text layer | 14 | 0 |

**Sample rows, checked one by one** (catalogue, page, ref, part number, qty, name):

| # | Row | Result |
|---|---|---|
| 1 | PC6 p.8, 1, 208.868, 1, Valj Ø38 z batom kpl. | ✓ |
| 2 | PC6 p.8, 9, 207.405, 1, Bat Ø38 kpl. / 202.420 Ø38.5 1st oversize | ✓ |
| 3 | PC6 p.8, 14, 211.641, 1, Puša ojnice 10×14×13 | ✓ |
| 4 | PC6 p.8, 16, 035.074, 2, ležaj 17×40×12 | ✓ |
| 5 | PC6 p.8, 8, 044.509, Svečka BOSNA F 70 | ✓ |
| 6 | PC6 p.10, 38/39/42, 208.014 ×2, 200.114 ×2, 208.015 ×2 (clutch plates) | ✓. Counts differ from the APN 4 figure (4.6) |
| 7 | PC6 p.12, 20, 207.130, Verižno kolo Z = 13 | ✓ |
| 8 | PC6 p.12, 4, 205.639, Predležni zobnik III. prestave | ✓ |
| 9 | PC6 p.20, -, 219.999, Uplinjač | ✓ |
| 10 | PC6 p.20, 24, 209.998, Glavna šoba št. 60 | ✓ |
| 11 | PC6 p.20, 8, 206.364, Pritiskač lopute | ✓ |
| 12 | PC6 p.22, -, 217.748, Izpušni glušnik kpl. | ✓ |
| 13 | PC6 p.22, 7, 211.697, "Kočnik" | ✓ as printed (sic for končnik); annotated |
| 14 | PC6 p.24, 1, 223.074 grund / 223.078 lakiran, Okvir | ✓ |
| 15 | PC6 p.24, -, 217.579 ×2, Nalepka APN 6 | ✓ |
| 16 | PC6 p.24, 8, 217.581, Plastični pokrov | ✓ |
| 17 | PC6 p.28, 3, 706.489 ×3, Izravnalna podložka | ✓ as printed; probably a misprint for 206.489 (PC98 p.33); annotated |
| 18 | PC6 p.28, 9, 025.?09 ×4, Vijak M10×35 | resolved to 025409 from PC98 p.33 |
| 19 | PC6 p.28, 10, 219.190 ×2, Vzmetni blažilec | ✓ |
| 20 | PC6 p.36, 19/20, 044.967 Plašč 2½-17 / 044.969 Zračnica 2¾-17 | ✓ |
| 21 | PC6 p.36, 4, 205.899, Ohišje tesnila | ✓ |
| 22 | PC6 p.38, 34/35, 044.968 Zračnica 2¾-17 / 044.969 Plašč 2¾-17 | ✓. 044.969 is printed as the front tube and as the rear tyre: an inconsistency in the book itself |
| 23 | PC6 p.38, 15, 207.797, Verižno kolo Z= 32 | ✓ |
| 24 | PC6 p.40, 36, 200.633, Veriga - 94 valjčkov | ✓ |
| 25 | PC6 p.42, 4, 044.701, Žarnica 12 V 25/25 W | ✓ |
| 26 | PC6 p.42, 22, 221.582, Regulator napetosti | ✓ |
| 27 | PC98 p.23, 2, 217879 MJ 49 on C,D / 219581 MJ 51 on B,E | ✓ |
| 28 | PC98 p.29, 1-2a, frames 223074 (A, "za Bing"), 226664 (B), 226793 (C), 226778 (D), 226684 (E) | ✓ |
| 29 | PC98 p.29, 10, 217452 on A,B,D,E / 226729 (D12) on C | ✓ |
| 30 | PC98 p.31, 1, 217575 on A,B,E / 21, 226756 on C,D | ✓ |
| 31 | PC98 p.31, 11, 044531, fuel hose 0,14/0,14/0,21/0,21/0,14 m | ✓ |
| 32 | PC98 p.31, -, 227112 APN-6S on A,B,E / 226746 ALPINO on C,D / 226757 ON-OFF-RES on C,D | ✓ |
| 33 | PC98 p.33, 9*, 219190 on A; 9, 226601 on B,C,D; 9a, 221032 on E | ✓ (applicability added) |

**PC-APN6S-ALP OCR noise (not a data error):** the names on OCR-sourced rows stay garbled (e.g. "GLAVNA SOAN Ag" = GLAVNA ŠOBA 49). The part numbers on every checked page were correct. One garbled duplicate (`2195930S`) is now flagged `duplicate: true`.

**Catalogue quirk:** PC98 prints **226684** both as the model-E frame (p.29, pos 2a) and as the model-E prop stand (p.33, pos 13). Both readings were confirmed on the images and recorded as a conflict. Do not use 226684 as a unique key.

## 4. Corrections made
1. **Late APN 6 rear tyre added:** 2¾-17 (044.969), from PC6 PDF p.38. It was missing from `dimensions.json`, `service-data.json` and MODELING-SHEET, so the late APN 6 looked like 2½-17 on both wheels. It is in fact 2½-17 front and 2¾-17 rear, the same as the 1998 APN 6S.
2. **Page numbers:**
   - PC-APN6 citations in `dimensions.json`, `colours.json`, the service-data conflicts and MODELING-SHEET were 0-based image indices. They are now 1-based PDF pages: 7→8, 11→12, 23→24, 25→26, 29→30, 35→36, 37→38, and 37→40 for the chain.
   - PC-APN6S-ALP rows citing p.30 (the tank diagram) now cite p.31 (the parts list) in 5 rows.
   - `parts.json` `pdfPages` were already 1-based and correct.
   - The TSVs in `text/` keep their own convention: 0-based for PC-APN6, 1-based for PC98. This is noted in `parts.json` `verification`.
3. **Kick and shift lever sides:** the earlier claims were "kick lever on the left (TN fig. 2 item 20)" and "shift lever on the left (TN p.5)". TN gives neither side, and Fig. 2 is a **right-side** view that labels both gear lever 16 and kick lever 20. The claim was removed from the service row and from MODELING-SHEET and is marked "check on the real bike". OM4 states "left" for the APN 4 gear lever only.
4. **TMS 1810 × 625 × 990:** the museum table prints these dimensions in all three columns (A-ON; APN 4/4H/4K/4KS; APN 4 M/MS), not only for the A-ON. The `applies` field was widened in both JSONs.
5. **Paraphrased quotes:** the 1986 leaflet quotes ("Vrtina/gib", "Prostornina", "dolžina", "nosilnost") were paraphrases. They were replaced with the printed labels; the values were unchanged.
6. **Clutch plates:** the "3 outer + 5 inner" figure is APN 4 data (OM4 p.10) that MODELING-SHEET had applied to the APN 6. PC6 lists 200.114 ×2 outer and 208.014 ×2 + 208.015 ×2 inner. Both were added as separate `clutch.plates` rows.
7. **4L rear sprocket options:** the 4L wiki also lists a 30 T sprocket (207.777). It was added to the row and to the conflict.
8. **Applicability notes:**
   - The OD 570 mm figure is APN 4 data. It is applied to the early APN 6 only by inference, from the same 2½-18 size.
   - The years of the late APN 6 sub-variant (c.1987-89) are inferred; no document dates the 6 V→12 V / 18→17 in. change.
   - The TMS 6S column's "6V/17W electronic" contradicts OM6S "electronic 12V 50W". The OM is preferred.
9. **Commons APN 7 photos:** `File:Tomos APN7.jpg` is only 664×458 and looks like a copied sales-ad photo, so its CC0 "own work" claim cannot be checked. Use the APN 7 photos as evidence that the badge exists, not as textures. The "APN 7" lettering is visible.

## 5. Model/year mix-ups checked
| Risk | Finding |
|---|---|
| Puch vs Tomos | All APN data comes from Tomos documents. The A-ON/APN engine is the Tomos "new generation" engine, not a Puch design (TMS-2015 p.61: the APN 6 frame "replaced the old Puch one"). No Puch figures were found in the JSON |
| APN 4 data applied to the APN 6 | Clutch plates and lever side were corrected (items 3 and 6 above). OD 570 is labelled as an inference. Spokes Ø2,75 × 178 are APN 4 figures; the APN 6 has its own spoke part number 219.462 |
| Early vs late APN 6 | TN and the 1986 leaflet (6 V, 18 in.) vs PC6 (12 V, 2½/2¾-17, Bing 1/12/346 = 219.999, still points + Bosch HT coil 219.509). Both are confirmed on the pages. PC98 model A (226 600) keeps the APN 6 frame 223074, swingarm 219643, dampers 219190 and chain guard 219115, which links the late APN 6 to the first APN 6S |
| 6S vs Alpino | Tank, tap, decals, carb jets, slides, rear mudguard and frames per model A-E were all re-checked against the X/. columns: correct |
| A3/A35 (Automatic) mixed in | None in the APN JSON. SOURCES already flags the A35/A55 70 cc kits as non-APN, and the #787922 recording as an Automatic |
| 14 TLS drawing (OM4 Sl. 1, 1850/660/960) | The drawing has a leg shield and a two-person seat, which matches the 14 TLS description on OM4 p.8. The attribution stands |
| OM-APN6S-ALP edition | The dealer list uses post-1990s "+386 5" numbers, so this is a late edition of the manual. Its 5.8 l tank therefore probably describes the 1996+ bike (TMS: "model 1996, 5.8-litre"). The conflict with tank part 217575 stays open |

## 6. Gaps confirmed
- **Port timing:** none published. The researcher's search was repeated: nothing in the tomosforum/Tomoshop results; the only figure is a generic "≈85° ATDC" in a general NL expansion-chamber guide. The cylinder must be measured.
- **Rod length, squish and head volume:** not documented.
- **Steering geometry and seat height:** not in any factory source. The line-art estimates reproduce but carry a 6-7 % scale ambiguity.
- **Pre-2010 paint codes:** none found.

## 7. Error rate
| Data | Checked | Wrong value | Wrong metadata (page, applicability, quote) | Omission |
|---|---|---|---|---|
| Numbers | 64 | 0 | 22 (16 page citations, 6 quotes), plus 3 applicability scopes | 1 (late APN 6 rear tyre) |
| Part rows | 267 PC6 + 110 PC98 + 14 (2010) | 0 | 0 | 12 PC98 p.33 rows missing from the OCR (now added) |
| Claims | 3 checked (lever sides, clutch plates, APN 7 licence) | 2 unsupported or misapplied (lever sides, clutch plates) | – | – |

The researcher's values are reliable. The weaknesses are page numbering and some APN 4 → APN 6 carry-overs.
