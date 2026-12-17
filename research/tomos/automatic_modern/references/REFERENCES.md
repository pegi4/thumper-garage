# automatic_modern reference images: index and scale notes

Scale rule: mm/px = tyre overall diameter (mm) / tyre height in px. Measure the height vertically, from the ground contact to the top of the tread. In a 3/4 view the vertical diameter of the wheel nearer the camera is closest to true. Its horizontal width is foreshortened.

Nominal tyre ODs (derived, new tyre, ±2 %; dimensions.json `wheel.tyre.od`):

| Tyre | OD mm |
|---|---|
| 2.25-16 | 520.7 |
| 2.50-16 | 533.4 |
| 2.75-16 | 546.1 |
| 2.50-17 | 558.8 |
| 2.75-17 | 571.5 |
| 3.25-16 | 571.5 |
| 120/70-12 | 472.8 |
| 3.00-12 | 457.2 |

## side_views/: the only near-orthographic side views found (owner's-manual line art)

| File | Bike | View | Scale (estimated) | Notes |
|---|---|---|---|---|
| side_views/revival_om_fig4_rightside.png (585 x 574) | Revival (US, A35-era; same 1195 mm chassis family as Revival TS) | left side, bike facing left | x: 3.57 mm/px (wheelbase 1195 mm = axle 131 to axle 466 px); y: 3.43 mm/px (front tyre 2½-17 ~164 px; rear 2¾-16 ~158 px) | The drawing is about 4 % shorter horizontally than spec, so x and y are scaled separately. Ground line at y ≈ 400 px. Source OM-REV p.8 Fig.4. |
| side_views/revival_om_fig3_leftside.png | Revival | right side, bike facing right | measure as above | OM-REV p.7 Fig.3 |
| side_views/streetmate_om_fig3_rightside.png (580 x 380) | Streetmate (A55, US) | right side (exhaust side), facing right | about 3.4 mm/px (first guess from front-tyre width ~158-166 px vs 2.75-17 = 571.5 mm) | Slight perspective; OM-SM p.5 Fig.3 |
| side_views/streetmate_om_fig3_leftside.png | Streetmate | left side, facing left | as above | OM-SM p.5 Fig.3 |

## tomos_si_2017/: factory studio photos, 2017-18 web site (1000 x 869, white background)

These are 3/4 front-right views, **not orthographic**. They are colour-accurate renders, one per colour (see colours.json `colourCharts.si2017_tabs`).

Files: classic_02 (black), classic_03 (mint), flexer (silver/white), flexer_xl (black), flexer_ex_01 (ivory), flexer_ex_07 (blue), flexer_delivery (yellow), funtastic_00 (black), funtastic_03 (orange), luxe_01 (black), luxe_03 (silver), quadro_00 (baby blue), quadro_02 (black), racing_00 (black/orange), racing_01 (black/lime), sprint_00 (black), sprint_04 (white), standard_00 (blue), standard_04 (red). Also alpino_02 and hip_hop_00/02, which belong to other families.

Front-tyre vertical height was auto-measured by `_scripts/wheel_scale.py` (`_work/wheel_px.json`). Only the three checked visually are listed:

| Image | Front tyre px | Tyre | mm/px at the front-wheel plane |
|---|---|---|---|
| standard_00.jpg | 350 | 2.25-16 (520.7) | 1.49 |
| flexer_ex_07.jpg | 333 | 2.25/2.50-16 (520.7-533.4) | 1.56-1.60 |
| racing_00.jpg | 300 | 120/70-12 (472.8) | 1.58 |

Treat these as ±5 % and valid only near the front-wheel plane. Use them for proportions and paint, not for hard points.

## tomos_nl/: tomos.nl 2005-2012 model photos (about 500 px wide, 3/4 front-right)

classic, flexer, funtastic, packrestart (Pack'R), quadroestart, revival, revivalts, standard (action shot), streetmate, taxxity, youngstr. Scale them like the studio photos; expect about 2.5-3 mm/px at the front wheel.

## Brochure page renders

- katalog2016/p-01..11.jpg (80 dpi): 2016 range with colour dots per model; spec table on p-10.
- katalog_nl_2011/p-01..19.jpg (60 dpi): NL 2011 models in their colours.
- usa_brochure_2004/p-*.jpg (60 dpi): US Street Line 2004-05.
- catalogue_covers/<catalogue>/: covers of the 10 parts catalogues, which are 3/4 photos of each model in its catalogue colour, plus the embedded images.

## Exploded diagrams (../fiche/)

There are 165 PNGs at 120 dpi greyscale, one per catalogue section. The frame pages show the frame tube layout, swingarm, stand and footrest positions with ref numbers, but they are **not to scale**. Examples:
- fiche/classic_xl/p23_frame-*.png: A34 1080 mm frame
- fiche/streetmate45/*frame*: A26 1195 mm frame
- fiche/youngstr_xl/*frame*: 12-inch mono-shock frame
