# automatic_modern: verification log (2026-12-17)

## Automated checks

| Check | Result |
|---|---|
| Every parsed catalogue row's verbatim `raw` line is present in the pdftotext output of its catalogue | **4698 / 4698** across 10 catalogues |
| Unparsed lines kept in `parts.json` -> `catalogues[].unparsedLines` | 67 (address footers, rows without a part number such as "FORK BUTTOM LH") |
| Diagrams linked to assemblies | 157 of 159 assemblies |
| `grep "MAIN JET 55"` in Streetmate 45 catalogue text | 1 hit |
| `grep "PHVA 10"` in Racing SLO catalogue | 1 hit |
| `grep "A56-B"` in Streetmate 45 catalogue | 2 hits (cylinder, piston) |
| `grep "1155 mm"` in NL 2011 catalogue (Pack'R EX wheelbase) | hit |
| `grep "1080 mm"` in tomos.si 2017 Roadie page | hit |
| `grep "57 kg"` in KATALOG-2016 (Flexer SM) | hit |
| `grep "Z=33"` Flexer 25-XL / `SPOCKET Z20` Youngst'R XL / `BRAKE DISC 190` Youngst'R XL | 1 / 1 / 1 hits |

## Visual checks (page images read at full resolution)

| Item | Page | Read value |
|---|---|---|
| Streetmate US OM technical specifications | pages/streetmate_workshop_manual/..._24.jpg, _25.jpg | 49 cc, 38 / 43 mm, CR 10 (+-1):1, 2.3 kW at 5700, 4.7 Nm at 3800, 14 mm PHVA, tank 0.92 gal (0.13 reserve), oil 0.2 gal. Fork travel 2.8 in, shock 1.6 in, 2¾-17 / 3¼-16, disc 230 / drum 105, 34 / 37 PSI, 12 V 80 W magneto, NGK BR8ES 0.8 mm. WB 47 in, L 71 in, dry 153 lb, capacity 340 lb, seat 30.3 in |
| Streetmate OM gearbox oil | _11.jpg (manual p.14) | ATF A or ATF F, approx. 10 fl oz; SAE 30 + LIS 2 grease |
| Streetmate OM chain / levers | _16.jpg (manual p.19) | chain yields 0.39 in (10 mm) up or down; lever figure 10-15 mm and 3 mm |
| Revival US OM specs | pages/revival_owners_manual/Tomosrevivalom004.jpg, 005.jpg | 1.5 kW at 5000, 3.5 Nm at 2800, 30 mph, 20 % grade, starter 12 V 170 W. Tank 1 gal (0.1 reserve), oil 0.2 gal. Travel 70 / 40 mm, 2½-17 / 2¾-16, 41 / 41 PSI. Spark advance 1.5 mm before TDC, Bosna F75 0.8 mm. WB 1195, L 1825, 180 lb, GVW 350 lb |
| Colour tab mapping on tomos.si 2017 | _work/si2017_sheet.jpg | Swatch order matches photo colours for racing-tt (black / lime / orange), quadro (black / baby blue), standard (blue / red), luxe (black / silver), classic (black / mint), flexer (black / blue / ivory) |
| Wheel-scale auto detection | _work/wheel_check.jpg | Front-tyre lines are correct on standard_00, flexer_ex_07 and racing_00. flexer_ex_01 is unreliable (white fender) |

## Conflicts kept side by side (not resolved silently)

1. **Standard / Classic XL tyres.** KATALOG-2016 gives 2,5-16. NL-KAT11, TSI-WEB17 and the Classic XL catalogue (2¼-16 38J) give 2.25-16. Primary: 2.25-16.
2. **Classic XL and Standard on tomos.si 2012-16 pages.** These show 1115 / 1695 / 800 mm and 55 kg, identical to the Flexer, which is likely a template copy. They are marked `verified:false` in dimensions.json.
3. **Classic XL payload.** 160 kg (NL-KAT11), 106 kg (KATALOG-2016) and 98 kg (TSI-WEB17).
4. **Streetmate dry mass.**
   - 72 kg (tomos.si 2012-16)
   - 60 kg (tomos.nl)
   - 143 lb / 65 kg (US 2004/2007)
   - 153 lb / 69 kg (US OM, empty fuel tank)
   - The differences are probably market and equipment related.
5. **Revival TS front tyre.**
   - 2.5-17 (NL-KAT11, Myron's, Revival OM)
   - 2.75-17 (TUSA-04 techdata; and the Revival TS catalogue front tyre row is shared with the Streetmate, "TIRE 2.3/4 17")
   - 2.25-17 (TUSA-07)
6. **Streetmate rear sprocket.** 31T (MD-A55, TF-SMTUNE) vs "27T" (MD-A55 derestriction text, US 30-mph spec?).
7. **Racing rear sprocket 45 km/h.** Printed as Z26 with part 209078, which is the engine Z26 number elsewhere. Kept verbatim; verify on the PDF diagram (fiche/racing_si/*zadnje-kolo*).
8. **A55 power.** 2.3 kW (EURO 4 / US) vs 1.7 kW (EURO 2 for the SHA models on the 2017 pages).

## Not verified / limits

- The Myron's Mopeds US colour, VIN and price tables are secondary sources (`verified:false`).
- The Marctraider tuning manual is a community source (`verified:false`).
- Hard points in MODELING-SHEET / dimensions.json `estimated` entries come from a schematic owner's-manual drawing (tol 20-50 mm).
- Youngst'R XL engine rows sometimes lack the C-column qty in the text layer.
