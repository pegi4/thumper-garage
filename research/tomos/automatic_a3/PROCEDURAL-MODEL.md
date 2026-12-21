# Tomos Automatic A35 model

The 1990s high-bar build in `src/bikes/tomos_a35.js` combines the A35 S/L/SL fiche with the black example in both `references/commons/*high-rise_handlebars*` photos. Both views show the chain side. The high bars, two saddles, five pairs of slim cast wheel ribs per wheel and different wheel finishes describe that individual machine. These details do not identify a factory trim level. The graphics are drawn with geometry. The owner's custom sticker and wear are omitted.

## Mechanical references

- [Modelling sheet](MODELING-SHEET.md) and WM-A35 pp. 5–7, 38–39 supply the engine dimensions, ratios and brake data. Family dimensions give a 1080 mm wheelbase, 2¼–16 tyres and 259 mm rolling radius.
- Fiche A–C (pp. 3–5) inform the crankcase, windowed piston, finned head, twin centrifugal clutches and reduction train. Gear pairs are 17 driving 66 and 24 driving 53, followed by 11 driving 72. The left chain connects a 26-tooth output to a 22-tooth rear sprocket. The 66-tooth wheel overruns in second.
- Fiche F–I (pp. 8–11) inform the carburettor, right exhaust 227571 with removable tube 227565, pressed frame, seat support, carrier, swingarm and twin shocks. J–M (pp. 12–15) inform the telescopic fork and 90 × 18 mm drum assemblies.

## Estimates and limits

The bar and saddle heights, swingarm pivot, engine mount, 30° bore angle above horizontal, 25° rake, 76 mm trail, 65/40 mm suspension travel and trim colours are visual or family estimates. The 90 mm rod agrees with the sound model. Gear spacing, internal clearances, reed lift, clutch shoe expansion and cable flex are illustrative. No port castings, fluid galleries or bearing race internals are represented. The 1667 mm overall length includes the rear flap on the high-bar build. Workshop exhaust joints are at x = 424 mm for the elbow and −152 mm for the insert, with y = 165 mm and z = 99 mm.

Run `node tools/tomos-a35-geometry-test.mjs` to check geometry, gearing, crank motion, explosion, suspension and sampled tyre clearances. The tyre test samples the centre and shoulders with the fork straight and at ±0.45 radians through three travel settings. It does not certify every possible contact.
