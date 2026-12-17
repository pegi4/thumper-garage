# Tomos misc_special: verification pass (verify-misc_special, 2026-12-17)

This pass independently and adversarially checked the researcher's output in this folder. I fetched every cited source again myself rather than trusting the researcher's local copies, and I did not execute anything from the downloads.

- **PDFs:** 11 PDFs were downloaded again from Wayback using the raw `id_` form. All 11 are **byte-identical** (sha256) to `raw/pdf/`:
  - both owner's manuals;
  - all 3 parts catalogues;
  - the US 2003 and SI 2005 off-road brochures;
  - the SM 125 F brochure;
  - the E-lite catalogue;
  - the Avto magazin test.
- **Web pages:** 12 Wayback web captures were fetched again (SI 2012 Nitro/Twister/E-lite, SI 2008 SE/SM 125, NL 2005/2010, SI archive 2017).
- **How they were read:** text was extracted with `pdftotext -layout`, and HTML was parsed with a `python3 -I` script kept outside the download folder. Two schedule pages were also read as page images (`raw/verify/om53crop-053.png`, `tw53crop-053.png`).
- **Museum book (TMS-2015):** the tables on pp.69 and 78-79 and the prototype text on pp.27-29 and 56-57 were read from `../raw/dlib/brovinsky-2015-motorcycles-from-koper.pdf`.

**Script:** `_scripts/verify_update.py`. Run `python3 -I _scripts/verify_update.py .` from this folder. It must run **after** `build_outputs.py`, because the build regenerates the JSON from scratch. The script is idempotent: it restarts from `raw/verify/preverify/`, the researcher's files as they were before this pass.

**What the pass adds to the JSON:**
- Every row in dimensions and service-data has a `verifierCheck` object: `{by, date, result: verified|corrected|unverifiable, how, what?}`.
- When a value was changed, the original is kept in `valueAsResearched` or `quoteAsResearched`.
- Rows added by this pass carry `addedBy`.
- `parts.json`, `service-data.json`, `colours.json` and `sound-tuning.json` each have a top-level `verification` block.

## 1. Summary

| file | rows | verified | corrected | unverifiable | added |
|---|---|---|---|---|---|
| dimensions.json | 291 (265 + 26 added) | 267 | 19 | 5 | 26 |
| service-data.json | 256 (252 + 4 added) | 230 | 19 | 7 | 4 |
| parts.json | 1,319 (1,299 + 20 added) | 20-row sample: 20 | 1 (empty name) | 0 | 20 missed rows |
| colours.json | 6 codes + 9 model lists | 6 codes, 9 lists | 0 | 4 photo liveries | - |
| sound-tuning.json | 9 recordings, tuning | 3 Commons + 3 Freesound licences re-checked | 2 A35 wordings | - | - |

**Key numbers are correct.** That covers bore and stroke, cc, power and torque, CR, tyre sizes, rims, brake sizes, wheelbase, L/W/H, weights, tanks, gearbox counts, carburettors, paint codes and prices. **I found no wrong number transcribed from a source.** The errors were of four kinds:
- one misread table (the maintenance schedule);
- schedule and applicability mix-ups between Nitro and Twister, and between D6 versions;
- an inference presented as data ("A35");
- incomplete parts parsing (20 rows missed).

Conflicts between sources were also missing from the JSON, even where MODELING-SHEET.md already mentioned them.

## 2. Numbers checked by hand (sample of 63 key values)

The flags in the last column mean:
- **V** = verified in the freshly fetched source.
- **C** = corrected (value, applicability, quote or conflict).
- **U** = unverifiable.

| # | value | applies | source (page) | result |
|---|---|---|---|---|
| 1 | L/W/H 1800/700/1125 mm, wheelbase 1300 | Nitro 50/125 | OM-NITRO p.54-55 | V |
| 2 | Net weight 96 / 106 kg (web: 92 / 102) | Nitro 50 / 125 | OM-NITRO p.54/55; SI web 2012, NL 2010 "92 kg." | V (conflicts already recorded) |
| 3 | 49.5 cc, CR 11.8:1, 2.1 kW/7500, 2.9 Nm/6500 | Nitro 50 | OM-NITRO p.54 | V |
| 4 | 125 cc, CR 10,1:1, 5,4 kW/7000, 7,8 Nm/4500 (web 9.7:1, 7,8 Nm/6000) | Nitro 125 | OM-NITRO p.55; SI web | V |
| 5 | Tyres 120/70-12 56J both; rims 2,75x12 / 3,00x12 | Nitro | OM-NITRO p.54-55 | V |
| 6 | Disc Ø180; drum Ø110 (50) / Ø130 (125) | Nitro | OM-NITRO p.54-55; SI web | V |
| 7 | Tank 1.35 gallon = 5.11 l (SI and NL web: 5 l) | Nitro | OM-NITRO; NL 2010 "5 liter" | V |
| 8 | Rear suspension "Single swing arm" (50) / "two obsorber" (125) | Nitro | OM-NITRO p.54-55 | C (the quote was a composite; single shock comes from the SI web page) |
| 9 | L/W/H 1986/690/1137 (1340 with visor), wheelbase 1355 (web: 2000 / 1300) | Twister | OM-TWISTER p.54-55; SI web | V |
| 10 | 100 kg (40/60) and 109 kg (43/66); web 97 / 106 kg | Twister 50 / 125 | OM-TWISTER p.54/55; SI web | V |
| 11 | CG 542 / 535 mm from the rear axle | Twister | derived | V (recomputed: 1355·40/100, 1355·43/109) |
| 12 | 49,9 cc, CR 12,6:1, 2,3 kW/7500, idle 2100±100 | Twister 50 | OM-TWISTER p.54 | V |
| 13 | 125 cc, CR 10.5±0.2, 6.5 kW/7500, 8.6 Nm/6500, idle 1800±100 | Twister 125 | OM-TWISTER p.55 | V |
| 14 | 90/80-16 51J, rim 1,85x16, disc Ø226, drum Ø130, tank 4.80 l | Twister | OM-TWISTER p.54-55 | V |
| 15 | Seat 760 (Nitro), 780 (Twister) | | SI web 2012 | V |
| 16 | 85 km/h | Nitro 125 and Twister 125 | both SI web pages | V |
| 17 | 45 km/h | Nitro 50, Twister 50 | SI web | C (note added: NL sold a 25 km/h version, "25 en 45 km/u") |
| 18 | Engine oil 0,76 l (25 oz change); gearbox "1 l (25 oz)" | Nitro | OM-NITRO p.54; p.44 text "29 oz" | V (internal conflict already flagged) |
| 19 | Gear oil 180±5 cc (170 change) | Twister | OM-TWISTER p.54 | V |
| 20 | Gear-oil change 6000 km / 6 months | was "all" | OM-NITRO p.53 | **C**: Nitro only. Twister is **5000 km (5 months)** (OM-TWISTER p.53, row added) |
| 21 | Air-cleaner element: I 300, C 1000, R 3000 + 6000 | all | OM-NITRO p.53 | **C**: page image shows **R every 6000 and every 10000 km**; nothing in the 3000 column |
| 22 | Spark plug: I, I, R | was "all" | OM-NITRO p.53 | **C**: Nitro is I 300 / I 3000 / R 10000. Twister is only I 300 / I 1000 (row added) |
| 23 | Plug A7RC (manual); NGK CR6HSA (T50 cat. E-02 ref 18); CR7HSA (N125 ref 21) | | OM; catalogues p.3/p.7 | V. Twister 125 CR7HSA added (p.3 ref 25, 244454) |
| 24 | Plug gap 0.6~0.7; DOT 3; lever 10~20 / pedal 20~30 mm; SAE 85W-140; 10W-30 | all | OM-NITRO p.44-51; same text in OM-TWISTER | V |
| 25 | E-lite: wheelbase 1170, L 1665, bar 1005, W 630, 63 / 163 kg, 80/100-10, drums 80/95 | E-lite | SI web 2012; AM-2011-12 "1.005 mm" | V |
| 26 | E-lite: LiFePO4 48V/10Ah, 1350 W, 2 h, 17,5 %, ranges 60/110 and 40/70 km | E-lite | SI web 2012 | V |
| 27 | Battery 8,5 kg; 2000 charges; steel tube frame; 2,749 EUR | E-lite | ELITE-CAT-SLO; AM-2011-12 | V |
| 28 | TSR 50: 41 x 37.4, 49.4 cc, 2.5 kW (3.4 KM)/6800, CVT, 10"x3.5", 78 kg dry, 1770x660x1080, 4.8 l, 50 km/h | TSR 50 | TMS p.69 Table 1 | V (museum transcription; archive says 2,2 kW, conflict already flagged) |
| 29 | MC36: 36.5 x 34.0, CR 8.8, Dell'Orto 14-12P, 94 rollers, 37.4" / 21.5" / 5.8", 97 lb, 3.00-10, drums 90/90 | MC36 | US 2003 p.7 | V (rear drum 90 added) |
| 30 | MC50: 38.0 x 43.0, CR 10.0; WB 40.5" (Jr) / 43.7" (Sr); seats 24.6 / 28.3"; 101 / 103 lb; "197 lb" Jr misprint | MC50 | US 2003 p.7 | V |
| 31 | MC50 engine "A35 two-stroke" | MC50 US | US 2003 p.7 | **C**: the brochure never names the engine. A35 is inferred from 38 x 43; this is now stated in a note |
| 32 | Fork travel 2.0 / 4.5 / 4.9"; rear 0 / 1.7"; 0.66 gal (0.13 reserve) = 2.5 l | MC | US 2003 p.7 | V |
| 33 | MC Jr/Sr brakes: US drum 95/95 vs SI drum 80/80 | MC50 | US 2003 p.7; SI 2005 p.10 | **C**: conflict added both ways; SI rows added |
| 34 | Senior Pro: discs 180/180 (US) vs 180/160 (SI) | MC50 SP | both | **C**: conflict added; US rear disc row added |
| 35 | SI 2005 table: seats 630/720/720/720/820, weights 48/49/49/50/60, tyres 2,5-10 / 2,5-14 + 3,0-12 / 2,5-16 + 3,0-14 | MC | SI 2005 p.10 | V (value). **C** (quote): the researcher wrote "2,50 / 3,00", the table prints "2,5 / 3,0" |
| 36 | 1,6 kW/5750 and 3,5 Nm/3500; Senior X PHVA14 2,3 kW/7000 and 3,8 Nm/4500; MC80 79 cc, VM 15 SC, 3,2 kW/6000, 6,5 Nm/5250, 3 semi-auto, drums 105 | MC | SI 2005 p.10 | V (the gearbox quotes were English paraphrases and are now verbatim) |
| 37 | NL: MC50 Jr 44 kg, 63 cm, 1,099 EUR; Senior Pro 46 kg, 72 cm, 1,399 EUR; 40 km/h; blue/silver | MC | NL 2005 re-fetched | V |
| 38 | SE/SM 125 2005: Yamaha YBR 125 E, 8,0 kW/8000, 10,41 Nm/6500, VM20, 5-speed (p.5 text says 6), 950 seat, 10 l, 107 kg | SE/SM 125 | SI 2005 p.5, 10 | V. Missing 2005 rows added: disc 240 (SE) / 300 radial (SM), fork 40 (SM), tyres, 107 kg, 10 l |
| 39 | 2008 web: SE 90/90-21 (or 80/90-21) and 110/80-18; SM 100/90-17 and 130/70-17; RC 120/70-17 and 150/60-17; discs 260 / 300 / 315 and 220; 9,5+1 l; 108 kg; 7,8 kW (RC 8,2 kW) | 2008 F models | SI web 2008 | V. **C**: conflicts added for SM front tyre (brochure and 2005 say **100/80-17**), mass (brochures **116 kg dry**) and RC power (web 8,2 vs brochure 7,8) |
| 40 | SM 125 F brochure: 123,7 cc, 7,8 kW/8200, seat 880, USD 40, Mikuni "UCAL 5 NH", AJP calipers | SM 125 F | SM125F-BR p.2 | V |
| 41 | Prices: SE 2,499, SM 2,590, RC 3,995, Akrapovič 299,00 EUR | | SI web 2008 | V |
| 42 | Bore/stroke 54 x 54 (YBR125) | SE/SM 125 | estimated | U (not in any Tomos source) |
| 43 | Racers bore/stroke: D3/D5 38.5x43.0; D7/D9 42.0x36.0; D5S/D6/DMS 38.0x43.0; D6 (1971-72) 40.0x39.6; DM GP2/DM GP 40.0x39.7 | racers | TMS p.78-79 Table 6 | V |
| 44 | Racer outputs 3.7(5)/8000 … 13.2(18)/15500; gears 3/5/7/5/9/6; carbs Φ18-30 | racers | TMS p.78-79 | V |
| 45 | Racer tyres 2.00/19 (D3-D5S, D5S rear 2.25/19), 2.00/18 (D9, D6), 2.00/18 + 2.25/18 (DMS, DM GP2, DM GP) | racers | TMS p.78-79 | V |
| 46 | Weights ~47 / ~50 / ~52 / ~48 / ~50 / "39 - lean" / ~55 | racers | TMS p.78-79 | V |
| 47 | D6 1967-69 drums 105/105 | D6 | TMS p.79 | **C**: 105/105 applies only to the 1st and 2nd versions; the **3rd version (1969) has 140/125** (rows added) |
| 48 | D6 (1971-72) drums 140/125; DMS / DM GP2 double disc 180 + drum 125; DM GP disc 200 | racers | TMS p.79 | V |
| 49 | D6 results "Italian champion 1969, 1970 (Parlotti)" | D6 | TMS p.79 | **C**: Parlotti is not named in that cell; the 1st and 2nd version results were added |
| 50 | Prototypes: 1961 scooter CVT, e-start, 50/100 cc; Mobi 1 ceramic roller; Mobi 2 centrifugal clutch + chain; T175 174 cm3, 13.7 / 16.2 kW, Belgrade 1977 | prototypes | TMS p.27-29, 56-57 | V |
| 51 | Colibri Scooter tyre 470 mm (context only) | | TMS p.27 | V |
| 52 | All derived tyre ODs (58 rows) | | arithmetic | V |
| 53 | D6 3rd-version wheelbase ~1220 ±120 from a photo | D6 | photo | U |
| 54 | Meri 4 (65 kg), Whizzr'd 50 (55 kg) | | sl.wiki, bikez | U |
| 55 | D6S placard; WWS firing-frequency estimates | | photo, signal analysis | U |

Together these are more than 130 individual numbers.

## 3. Parts (parts.json)

- **Authenticity of the catalogues.** All 3 catalogues were downloaded again. They are sha256-identical to `raw/pdf/`.
- **Sample of 20 rows.** I drew 20 rows at random (seed 20261217) and checked ref, part number, name and quantity against the fresh page text. For F-09 Twister 125 I also checked the page render `fiche/twister125/twister125-24.jpg`. **20/20 correct.** The rows checked:
  - Nitro 125: 237652, 237599, 244887, 244652, 244662, 237536.
  - Twister 50: 244190, 244338, 244111, 244307, 244176, 244291, 244333, 244079, 244006.
  - Twister 125: 244290 (ball 8, qty 19), 244506, 244145, 244213, 244036.
- **Full coverage scan.** I compared every 6-digit code on every catalogue page with parts.json. **20 rows were missing** and 1 name was empty:
  - **Twister 125 E-08 "Pokrov motorja levi" (p.9):** only 2 of 15 rows had been parsed, because in the text layer the codes are glued to the names. 13 rows were added, including the kick-start gear, shaft and springs and 8x screw M6x30, and the empty name of ref 5 (244514 "Vodilo bovdna zadnje zavore") was filled in.
  - **7 rows marked "*"** (listed in the table but not drawn) had been dropped. Three of them matter for the **original look**: the **decal kits 237778 "Decals Nitro 125 CPL", 244987 "Stickers TWISTER 50" and 244988 "Nalepke okrasne TWISTER 125 KPL."** The other four are airbox parts 237741/742/744 and the bolt 237772.
  - After the fix, the only codes left unmatched are the 3 catalogue type numbers on the cover pages (237505, 237510, 237515). These are not parts.
- **Shared part numbers recomputed.** Twister 50 and 125 share 215 codes (confirmed). Nitro 125 and the Twisters now share 30 codes, up from 29 because the added rows include one shared code. 972 codes are unique.
- **Metadata limits (documented, not changed):**
  - The Twister 125 book is Slovenian-only, so `oemName` holds the Slovenian name.
  - `partNumberConventions` says "2375xx Nitro 125", but the Nitro book also uses 2376xx-2377xx and many 2440xx-2449xx codes.

## 4. Applicability and mix-up checks

| check | finding |
|---|---|
| Puch vs Tomos | TSR 50 is in TMS **Table 1, "from cooperation"**, the same table as the Puch-licence 250/175/125/150. The researcher's "supplier not named" is right. The D3/D5 racers are "Colibri special" machines on the Puch-licence Colibri base. The 470 mm tyre is the Colibri *Scooter*, correctly marked "context only". |
| A3 vs A35 | The MC series was labelled "A35" without a source. This is now marked as an inference in service-data, sound-tuning, SOURCES.md and MODELING-SHEET.md. |
| Nitro vs Twister | Maintenance rows from the Nitro manual were applied to "all". The Twister schedule differs (gear oil 5000 km / 5 months, plug inspect-only, engine oil R at 300 km). This is fixed and the Twister rows are added. |
| Country variants | The Nitro is 25 and 45 km/h in NL. The MC50 is 40 km/h in NL. The E-lite is 25 or 45 km/h. US 2003 and SI 2005 MC specs differ on brakes and weights, so both are kept as conflicts. |
| Generations | SE/SM 125 **2005** (Yamaha YBR engine, 107 kg, 10 l, 950 mm seat, SE disc 240, 120/80-18) is now separated from the **2007-08 "F"** models (108 kg web / 116 kg dry brochure, 9,5+1 l, 880 seat, SE disc 260, 110/80-18). |
| Racer versions | D6 1st and 2nd versions (105/105 drums) vs 3rd version (140/125) are now separated. "D6¹" (1971-72) is the generation-7 column with footnote 1, not a separate model name. |
| Source nature | TMS-2015 rows keep the tag `oem-brochure` because the dimensions schema only allows that set of tags. They now carry `sourceNature: museum monograph`. Treat them as a secondary transcription of factory data. |

## 5. Colours, sound and tuning

- **Paint codes.** R010CA, BK5560, CY419S and Y7499C were re-read on p.1 of **both** Twister catalogues.
- **Web swatch file names.** These are on the fetched SI 2012 pages, under `ProductColor/<name>.jpg`:
  - Nitro: black_BK5560, blueBU298, red_R010CA, silver_S880S.
  - Twister: Graffit_CY419S, white_Y7499C.
  - E-lite: black_BK5560, elite_BEZ, elite_MODRA, elite_SREB.
- **S880S and BU298** are file names only; colours.json already says so.
- **Other colour lists.** MC "Blue/Silver" was confirmed in US 2003 and NL. The SE/SM colours ("modra in črna", "črna") were confirmed on the 2008 pages. The AM-2011-12 E-lite colour text (black, blue, pink) was confirmed.
- **Photo liveries.** These are unverifiable by nature. I viewed the Colibri D3 photo: red, a tan seat and a gold "Colibri" script, as described.
- **Sound.**
  - Commons API, queried again: the 3 WWS files are CC BY 4.0, 83.4 / 75.2 / 75.9 s, and the byte sizes match the local files.
  - Freesound pages fetched again: 127592 is CC0 and really is "Derbi GPR 50 Racing w/ Metrakit Pro Race Kit"; 97159 is CC BY 3.0; 705810 is CC BY 4.0.
- **Tuning.** The Akrapovič price of 299,00 EUR, the Senior X PHVA14 entry and the Replica Cup price were re-read in the sources.

## 6. Other fixes

- **Broken Wayback links.** SOURCES.md, `service-data.json` `sources` and `parts.json` `catalogueSources` gave the 2018 Wayback links in a form that **returns 404**. The captures are keyed on `http://www.tomos.si:80/...pdf?x80001`. All 8 PDF links are corrected and tested (HTTP 200).
- **Accidental overwrite, now restored.** During this pass I accidentally overwrote `raw/wayback/twister125_2012.txt` with a bad decode. I regenerated it with the researcher's own `_scripts/h2t.py` from the gzip HTML, and the regenerated file was checked against the re-fetched page, which is identical.

## 7. Error rate

| data | checked | wrong value | wrong applicability / scope | missing conflict / bad quote | inference shown as data |
|---|---|---|---|---|---|
| numbers (dims + service) | about 130 by hand, plus 58 derived rows recomputed | 1 (air-cleaner schedule; the other schedule rows were ambiguous rather than wrong) | 4 (Nitro→Twister schedule ×2, D6 brakes ×2) | 10 conflicts, 15 quotes | 1 (A35) |
| parts rows | 20 sample + full code scan | 0 | 0 | 20 missing rows (1.5 %), 1 empty name | - |

**Transcription accuracy is high; I found no misread number in any spec table.** The weak points were how the tables were interpreted (schedule columns, version columns), applicability across sibling models, and completeness of the parts parsing.

## 8. Remaining gaps (unchanged by this pass)

- **Missing geometry.** No steering-head angle, trail, swingarm pivot or engine position for any member. No MC80 wheelbase. No SE/SM 125 wheelbase.
- **Missing catalogues.** No parts catalogue for the Nitro 50, E-lite, MC, SE/SM 125, TSR 50 or the racers. The 2008 SE/SM 125 xls was never archived.
- **Unconfirmed engine identities.** The engines of the Nitro/Twister (GY6-type?) and the TSR 50 are not named in any source.
- **SM 125 F front tyre is unresolved.** 100/80-17 (brochure and 2005) vs 100/90-17 (2008 web). Treat the value as low-confidence.
