# BMW F 900 XR (K84): verification pass (verify-bmw-f900xr, 2026-12-17)

This was an adversarial check of the research pass in this folder. Cited sources were re-opened, numbers re-read on the cited page, and year/variant/model mix-ups were hunted for.

- **Script:** `_scripts/verify_update.py`. It is idempotent: `python3 -I _scripts/verify_update.py <bike_dir>`.
- **Check scripts:** the per-page quote re-check and the independent fiche parser ran from a scratch directory outside `raw/`. Only `pdftotext` and Pillow (pixel reads) touched downloaded files.

## 1. JSON validity and schema
- All four JSON files parse before and after the pass.
- Changes are additive:
  - `adversarialCheck` on checked rows.
  - `valueNote`, `yearCorrection` and `photoCheck` where needed.
  - `adversarialVerification` blocks in `service-data.json` and `colours.json`.
  - `verification.adversarial` in `parts.json`.
  - `totals.adversarialChecked` in `dimensions.json`.
- `dimensions.json` now has 167 entries: 163 plus 4 new derived ones.

## 2. Method
| Data | How checked | Result |
|---|---|---|
| `service-data.json`, all 188 rows | Each quote searched again on its cited PDF page with `pdftotext -raw -f N -l N`. This is an independent extraction, not the builder's text files. Numbers in `value` were compared with the quote. | 188/188 quotes on the cited page: 185 exact, 3 differ only by a line-break hyphen. 1 unsupported annotation removed. |
| Maintenance intervals (5 rows) | Text layer has only the legend; the interval chart was read from `pages/rm0623-p245_maintenance-schedule-251.png` | Correct: running-in 500-1200 km; valves, plugs and air filter every 20 000 km; fork oil every 30 000 km; brake fluid 1 y, then every 2 y |
| Key numbers (45 `dimensions.json` entries, listed in §3) | Read by hand on the RM 11/2019 pdf pp.220-230, RM 11/2024 pp.230-237, PK2019 pp.15/36-38 and PK2024 pp.17-18 | All quoted correctly. 1 value is physically disputed (head angle 60.5°); 1 applicability error (775 mm seat) |
| Parts, 32 rows | Own HTML parser, not `build_parts.py`, over the cached dealer pages. Checked ref, P/N, name, supplement and qty. 20 random rows (seed 20261217) plus 12 chosen rows in both catalogues: con-rod bolt, muffler, clamp D=53, chain 122, sprocket Z=44. | 32/32 correct. 2 rows have an empty qty on the dealer page; `null` in the JSON is right. |
| Parts, live | `bobsmotorcycles.com/.../f-900-xr-0k21-0k23-ece/33/33_2083/` fetched again | 15/15 rows identical (chain 122 / 122GL, sprocket Z=44, seal 58X40X8, …). bobsbmw.com now 301-redirects to bobsmotorcycles.com. |
| Colours | All 11 group-51 diagram titles; 84/84 per-part allocations cross-matched with `parts.json`; dated BMW model-year releases MY2023, MY2024 and MY2027 re-read; press photo P90579158 viewed | 1 year-range error fixed (YNB5) |
| Power/torque curve | Chart image p.36 read again at 3000, 6000, 6500 and 9000 rpm; P = T·ω checked at all 13 points | Within 0.5 Nm / 0.4 kW. Black curve = F 900; it is not mixed up with the grey F 850 GS curve. |
| Side-view photo | Own pixel scans of P90579160 and P90373128 | Scale confirmed. Fork angle **not** reproduced (§4). |
| Secondary web values | motorradundreisen.de, Freesound 881965, 1000ps.com and motorcyclespecs.co.za fetched again | See §4 |
| S 1000 XR data | `text/S_0P11_RM_0326_01.raw.txt` | 999 cc, 80 x 49.7, 12.5:1, 125 kW, 114 Nm, 12 000 / idle 1270 rpm: correct |

## 3. Key numbers re-checked by hand (≥ 30)
| # | Item | Value | Where re-read | OK |
|---|---|---|---|---|
| 1-4 | Bore / stroke / displacement / CR | 86 / 77 mm / 895 cm³ / 13.1:1 | RM 1119 p.220; PK2019 p.37; PK2024 p.17 (bore/stroke 86/77); CR also in RM 0623 and RM 1124 | yes (π/4·8.6²·7.7·2 = 894.6) |
| 5-6 | Crankpin offset / firing interval | 90° / 270-450° | PK2019 p.9-10 ("90 degree offset crankpins and an ignition distance of 270/450 degrees"); PK2024 | yes; the pulse-comb arithmetic (0.77, 1.41, 1.85, 0, …) was recomputed |
| 7-9 | Idle / max rpm | 1250±50 / 9000 (2020-24) / 9250 (2025+) | RM 1119 p.221-222; RM 1124 p.231 | yes |
| 10-13 | Power / torque | 77 kW @ 8500; 92 Nm @ 6500 (2020-24); 93 Nm @ 6750 (2025+); A2 70 kW @ 8000 (2020-24) and @ 7500 (2025+) | RM pages above; US 99 hp (11/2019) → 98 hp (05/2020 and 06/2023 US) → 103 hp (2025 US) | yes |
| 14-20 | Primary ratio and gears 1-6 | 1.821; 2.833 / 2.067 / 1.600 / 1.308 / 1.103 / 0.968 | RM 1119 p.222; also present in RM 0520, 0321 and 0622; absent from RM 0623 and 2025+; PK2024 p.17 identical | yes |
| 21 | Final drive | 17/44 = 2.588 | RM 1119 p.223; RM 1124 ("2.588 (44/17 teeth)"); fiche 33_2083 sprocket Z=44 (live) | yes |
| 22 | Chain | 122 links | fiche 33_2083 live | yes |
| 23-24 | Wheelbase | 1521 (2020-24) / 1535 (2025+) | PK2019 p.15 table, XR column (F 800 R 1526 / F 900 R 1518 / XR 1521), p.38; PK2024 p.18 (R 1514 / XR 1535) | quotes yes; see §4 |
| 25-27 | Head angle / offset / trail | 60.5° / 31 / 105.2 (2019); 64° / 105 (2024) | PK2019 p.15 and p.38; PK2024 p.18 | quotes yes; **60.5° disputed** (§4) |
| 28-29 | Travel | 170 / 172 mm (lowered 150 / 152) | RM 1119 p.223-224; RM 1124 | yes |
| 30-33 | Rims / tyres | 3.50x17, 5.50x17; 120/70 ZR17 (58W), 180/55 ZR17 (73W) | RM 1119 p.226; RM 1124; PK2019 p.38 | yes |
| 34-35 | Discs | 2 x 320 mm, 4-piston radial; 265 mm, 1-piston; thickness 4.5 / 5.0 mm | PK2019 p.38; RM 1119 p.224-225 | yes |
| 36-38 | Kerb weight / GVW / wheel loads | 219 kg (2020-24), 216 kg (2025+); 438 kg; 112 + 107 = 219 kg | RM 1119 p.230; RM 1124 p.236 | yes |
| 39-41 | Seat height | 825 (2020-24) / 820 (2025+); low 795; lowered 775; high 845 (2025) | RM 1119 p.229; RM 1124 p.235; PK2019 p.38 | values yes; 775 applicability fixed (§5) |
| 42 | Length | 2160 mm (both) | RM 1119 p.229; RM 1124 p.235 | yes |
| 43 | Fuel tank | 15.5 l, reserve 3.5 l (2020-24) / 4 l (2025+) | RM 1119 p.137 and p.60; RM 1124 p.67 | yes |
| 44 | Valve heads | 33.5 / 27.2 (PK2019) vs 33.5 / 27.3 (PK2024) | PK2019 p.37; PK2024 p.17 | quotes yes (0.1 mm press-kit difference, unresolved) |
| 45 | Throttles | 2 x 48 mm | PK2019 p.37; PK2024 p.17 | yes |
| 46 | Spark plug by edition | LMAR8J-9E (11/2019) → LMAR9J-9E (05/2020-06/2023, EU and US) → LMAR8J-9E (2025+) | grep across all 12 RM texts | yes |
| 47 | Rear axle torque | 100 Nm (11/2019, 05/2020, 03/2021) → 125 Nm (06/2022 onward, incl. 2025+) | all 7 EU editions | yes |
| 48 | Battery | 12 Ah AGM (2020-24) / 9 Ah AGM (2025+) | RM 1119 p.227; RM 1124 p.234 | yes |
| 49 | Colours | Section 6 | | 1 fix |

## 4. Findings

### 4a. Head angle 60.5° (PK2019) is almost certainly wrong. Model with 65 ± 1°.
- **The quote is genuine.** PK2019 prints 60.5° for both the F 900 R and the XR (p.15 table and p.38). The trail does not fit it, though: with BMW's own offsets, 60.5° gives 134 mm of trail (stated 105.2).
- **BMW's offset/trail pairs point to 65°.** Solved with the nominal 120/70 ZR17 radius of 299.9 mm:
  - F 900 R (23 mm / 114.3 mm) → 65.0°.
  - F 900 XR (31 mm / 105.2 mm) → 65.1°.

  Two independent pairs agreeing this closely means the offsets and trails are internally consistent and the stated angle is the outlier. The pairs are now in `dimensions.json` as `chassis.geometry_check.head_angle_for_*`.
- **Both photos show about 65° as well.**
  - 2025 photo P90579160: the fork outer-tube front edge against the white background is 24.0° from vertical (rows 1413-1553; two sub-windows agree). The front edge of the fork leg against the red mudguard is 25.6° (200 rows, residual sd 0.35 px).
  - 2020 photo P90373128: the gold outer-tube front edge is 23.8-24.3° (sd 0.3 px).
  - Mean ≈ 65° from horizontal.
- **The researcher's 27.6° / 62.4° was not reproduced.** `chassis.fork_angle_photo_2025` is now 65.2 ± 1.5°.
- **The 2024 press kit and the databases agree.** PK2024 gives 64°, and motorradundreisen gives 64° for 2025-27.
- **Modelling value:** `chassis.head_angle_model` = 65 ± 1° for both generations, offset 31 mm, trail ≈105 mm. Note that motorradundreisen copies 60.5° for 2020-24, so it is not independent evidence.

### 4b. Wheelbase 2025+: 1535 mm (PK2024) is the best-supported value
| Source | Value |
|---|---|
| PK2024 p.18 | 1535 |
| 1000ps.com (fetched again) | 1535 |
| motorcyclespecs.co.za | 1534 (its trail figure "119.4 mm / 4.1 in" is internally inconsistent) |
| motorradundreisen.de (fetched again) | 1523 for 2025-27; 1521 for 2020-24 |
| Photo P90579160 | 1531 at the tyre-OD scale. On the same scale the tyre-to-tyre length is 2146 mm against 2160 mm in the RM (−0.65 %), so rescaling gives 1541. Range 1531-1541. |

`chassis.wheelbase_secondary_2025` (1523) stays `verified: false` and is marked "do not use".

### 4c. Other checks
- **Power/torque curve.** It is the 2020-24 curve (A24A09A). The 2025+ engine makes 93 Nm @ 6750 rpm and its curve is not published. Applicability was added to all 13 `engine.curve_*` entries.
- **"Gear ratios and compression omitted from 06/2023 and 2025+" (SOURCES.md) was half wrong.** Compression 13.1:1 is printed in every edition. Only the gear ratios are missing from 06/2023 and 2025+; the 06/2022 edition still has them. SOURCES.md is corrected.
- **Stock noise 92 / 77 dB(A).** The motorradundreisen page was fetched again and the values are confirmed for all years. It is still secondary, so it stays unverified.
- **Freesound 881965** is confirmed as "Attribution 4.0", CFMOTO 450MT, inline twin 450 cc.
- **Model/year mix-ups looked for and not found:**
  - The F 900 R columns are not used for the XR anywhere: PK2019 p.15/38 and PK2024 p.18 tables were checked column by column.
  - The F 850 GS curve is not mixed in.
  - The S 1000 XR values are kept separate.
  - The A2 (0K41/0R11) and US (0K23/0R03) values are labelled correctly.
  - The 2025+ A2 0R11 torque is 93 Nm @ 6750 rpm (RM 1124). This is not a row in `service-data.json`; it can be added if needed.

## 5. Corrections made
1. `dimensions.json`:
   - `chassis.fork_angle_photo_2025`: 62.4° → 65.2° (re-measured; tol 1.5°).
   - `chassis.head_angle_2020_24`: marked disputed (`modellingUse`: do not use).
   - New entries: `chassis.head_angle_model`, two `chassis.geometry_check.head_angle_for_*` and `chassis.geometry_check.trail_at_60.5_offset31`.
   - The chassis note was replaced.
2. `dimensions.json` `vehicle.seat_height_lowered` (775 mm): applicability corrected. In 2020-24 it means lowered suspension with the standard seat. In 2025+ the RM lists 775 for lowered suspension **plus** the low seat.
3. `dimensions.json` `engine.curve_*`: `applies` set to MY2020-2024.
4. `service-data.json` "Wheels 2025 lighter": removed "(from S 1000 R per US press)", which no document in this folder supports.
5. `service-data.json`: `valueNote` added to "Battery (2025+)" (the 0.8 kg figure comes from PK2024, not the RM), to the 2019 head angle and to the 2024 wheelbase.
6. `colours.json`: Basic Light White YNB5 changed from "MY2020-2021" to **MY2020-2023**. The MY2024 release says "Version Basic: Lightwhite uni 2. Lightwhite uni no longer available". MODELING-SHEET already had it right.
7. `colours.json` 2025 Sport: photo check added. P90579158 shows white/blue bodywork, **red wheels**, gold-coloured fork tubes and a blue engine spoiler.
8. `SOURCES.md` and `MODELING-SHEET.md`: the steering-geometry and compression statements were corrected to match the points above.

## 6. Error rate
| Data | Checked | Wrong value | Wrong applicability / metadata | Unsupported text |
|---|---|---|---|---|
| Service rows | 188 quotes, ~60 values read by hand | 0 transcription errors | 0 | 1 |
| Dimensions | 45 OEM plus 13 curve plus photo/derived spot checks | 1 photo estimate (fork angle, 3° off) | 2 (775 seat, curve years) | 0 |
| Parts | 32 rows (15 live) | 0 | 0 | 0 |
| Colours | 11 codes, 11 year rows, 84 allocations | 0 | 1 (YNB5 years) | 0 |

The OEM transcription is reliable: no wrong OEM number was found. The weak spots were derived and photo values, plus one press-kit figure that BMW itself contradicts.

## 7. Remaining gaps (most important first)
1. **No BMW chassis drawing.** Head angle, swingarm pivot and the engine-mount coordinates are photo or derived values. An owner measurement of the steering-head angle (with an inclinometer on the fork, bike upright and unladen) would settle 64° vs 65°.
2. **No valve timing, lift or clearances**, and no exhaust pipe sizes. The fiche shows valve shims from 1.72 to 2.50 mm in 0.02 mm steps (11_6703), but that gives no clearance spec.
3. **No real F 900 recording under a free licence.** The sound references are only stand-ins from other 270° twins.
4. **MY2022 colour facts** still rest on two secondary sources, because BMW no longer serves T0336232EN.
5. **The 2020-24 side view is not calibrated.** P90373128 is usable for this; the fork angle was checked on it.
6. **Small unresolved conflicts:** the exhaust valve head is 27.2 mm in PK2019 and 27.3 mm in PK2024, and the stock silencer mass is 6.8 kg from makers against 7.41 kg implied by Akrapovič.
