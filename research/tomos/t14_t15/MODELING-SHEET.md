# Tomos t14_t15: modeling sheet

**Units.** mm. Hard-point coordinates: x is forward from the rear axle; y is up from the ground; the bike stands upright with no rider.

**Status per value.** **F** = factory number (manual, leaflet or catalogue); **E** = estimated from a factory line drawing using a pixel grid (tolerance given); **?** = unknown, needs an owner measurement.

Sources by doc id are listed in SOURCES.md. Every value is traceable in `dimensions.json` / `service-data.json`.

## 0. Platform split: model three chassis and two engines, not 16 bikes

| platform | members | frame | wheels | front brake / rear brake | fork travel |
|---|---|---|---|---|---|
| **A: pressed-steel spine, 18"** (Puch MS50 lineage) | colibri_14v, colibri_14vn_14, colibri_14tl, colibri_14tls, colibri_15_touring_sport, colibri_15tl, colibri_15sl, colibri_15slh, tomos_ptt_77 (17" wheels), nl_4l, st50_nl (?) | welded closed-profile sheet steel, engine hung under the spine (F, OM14TLS p.10) | 2.50-18 F+R (F) | 14: 105x25 drums (F). 15: 140/125 (F) | 14: 65 / 60. 15: 90 / 60 (F) |
| **B: tubular, 16"** | tomos_14tlc, tomos_15_sprint | welded tube cradle, engine hung (F, OMSPRINT p.3) | 2.75-16 F+R (F) | 136 (TMS), or 140/125 (Sprint OM) | 14TLC 65 (?), Sprint 90 / 60 (F) |
| **C: tubular, 17"** | tomos_14tl_1980, tomos_15slc, tomos_90_electronic | welded tube (TMS, TN14M) | 2.50-17 F / 2.75-17 R (F, TN14M p.4; PC14TL80 044.967/044.968) | 14TL 105 (F). 15SLC / 90E 140/125 (F) | 14TL 65, 15SLC 90, 90E 105 (F) |

**Engines.**
- **38x43, 49 cc** (all except the 90E), in three variants:
  - fan-cooled "14": CR 9:1, Bing 1/13/11, 4 speeds, Iskra magneto;
  - ram-air "15": CR 11:1, Bing 1/18/23, 5 speeds, finned head and cylinder;
  - 4L: CR 7:1, 4 speeds, Bosch.
- **48x48, 90 cc** (E90): Ducati CDI.

The crankcase geometry is shared within each speed count. Model the 4-speed and 5-speed cases as two parts.

## 1. Hard points per platform

### Platform A (pressed steel, 18")
Calibrated from `references/drawing_colibri15_om_005.jpg` (OMC15, Colibri 15). The scale is 1.64 mm/px ±2%, taken from the factory 1850 mm length arrow and the 930 mm height arrow. Grid image: `references/grid_colibri15_om_005.jpg`.

| hard point | value | status |
|---|---|---|
| wheelbase | 1185 (PTT 77 leaflet) / drawing 1186 ±25 | F / E |
| overall length | 1850 | F |
| width (handlebar) | 14: 660 (OM14TLS drawing); 15: 610 (OMC15); PTT 810 | F |
| height (mirror/bars) | 14: 960; 15: 930-960 (two values in the same manual) | F |
| wheel / tyre | 2.50-18, dynamic OD 570; spokes Ø2.75x178 (14, small hub) / x150 (15, big hub), 2x36 | F |
| steering head angle | 14VN 65°, Colibri 15 63° from horizontal (rake 25° / 27°) | F |
| trail | 85 | F |
| steering head top | x≈1185, y≈853 (±30) | E |
| steering head bottom | drawing ≈(460,300) px → x≈956, y≈656 (±30) | E |
| swingarm pivot | x≈454, y≈372 (±30) | E |
| seat top | y≈820 (±30) | E |
| tank | drawing x 527-787 px, y 160-340 px → about 420 mm long, top y≈885, 11 l (15/14TLS), 10 l (14VN), 13 l (14V, TMS), 5.5 l (PTT, 4L) | E/F |
| engine | 38x43 barrel inclined forward; cylinder axis and crank position ? (read from catalogue p.28 frame diagram + side view) | ? |
| axle height | 285 (half of 570 OD) | derived |

### Platform C (tubular, 17")
Calibrated from `references/drawing_14m_15slc_tn_005.jpg` (TN14M, 15 SLC side view sl.3). The scale is 2.33 mm/px, taken from the factory wheelbase of 1160 mm. The tyre in the drawing scales about 6% large, so the drawing is not strictly to scale and hard points carry ±40 mm. Grid image: `references/grid_tn_005.jpg`.

| hard point | value | status |
|---|---|---|
| wheelbase | 1160 (14 M and 15 SLC) | F |
| length | 1850 (E90: 1880) | F / TMS |
| tyres | 2.50-17 F, 2.75-17 R; E90 2.75-17 (brochure) or 2.5-17 front (PCE90) | F (conflict) |
| tyre pressure | 1.7 / 2.1 bar | F |
| head angle, trail, pivot, seat height | ?: measure on sl.3 with the grid, or ask an owner | ? |
| mass | 14TL 1980 62 kg; 15 SLC 65; E90 70 | F |

### Platform B (tubular, 16")
`references/drawing_sprint_om_007.jpg` is a schematic control diagram and is not to scale.
- Known: length 1850, width 610, height 960 (OM); TMS gives 930.
- Use the brochure p.4 photo (`references/brochure1976_004.jpg`) with the 2.75-16 tyre (OD about 546 mm) as the scale bar.
- Wheelbase not published: ?.

## 2. Part-per-part inventory sources
- The `parts.json` catalogue rows give part numbers and names for every assembly. Painted/unpainted alternatives give the visual split.
- The `fiche/` diagrams give the exploded views per group (frame, fork, wheels, engine halves, carb, electrics).
- Use the PC14TLS diagrams for platform A, PC15SLC80 / PC14TL80 for platform C, and PCE90 for the 90E.
- The 4L uses the TF4L diagrams (`fiche/TF4L_*`).
- Platform B (Sprint) only has the untranscribed image catalogue `raw/dvotaktol/katalog-nadomestnih-delov-tomos-15-sprint/`.

## 3. Per-member checklist

| member | platform | engine | key distinguishing parts | data quality |
|---|---|---|---|---|
| colibri_14v | A | 14 fan, 4-sp | 13 l tank (TMS), 6V 17W | TMS only, low |
| colibri_14vn_14 | A | 14 fan, 4-sp, 3.5 KM, Bing 1/13/11 jet 70; IV = 1:11,6 (not 14 TLS 11,50) | 10 l tank, Ø105 lamp, 65° head; Colibri 14 (Touring) 60 kg, 72 km/h (LFC15T) | OM14VN + image catalogue |
| colibri_14tl | A | 14 fan, 4-sp, 4.2 KM | as 14TLS without leg shield | PC14TLS |
| colibri_14tls | A | 14 fan, 4-sp | leg shield, closed chain guard, 11 l | OM14TLS + PC14TLS, good |
| tomos_14tlc | B | 14 fan, CR 10 | tube frame, 16" | brochure only, low |
| tomos_14tl_1980 | C | 14 fan, 3.1 kW | 17", Ø105 lamp, Bosna F80 | PC14TL80 (2 pages verified) + TN14M, best |
| colibri_15_touring_sport | A | **two specs under one id** (entry.variant): Sport = 15 ram-air, 5.3 KM, CR 11, Bing 1/18/23; Touring = 14-type fan engine, 4.2 KM, CR 10, 5-sp, 76 km/h | Sport: 140/125 brakes, 90 mm fork, Ø130 lamp, 610 wide, 13/32. Touring: Ø105 brakes and lamp, 65 mm fork, 650 x 1020, 61 kg | OMC15 + LFC15S (Sport), LFC15T leaflet (Touring), PCC15 |
| colibri_15tl | A | 4.2 KM, 5-sp | 105 brakes | PC14TLS, TMS |
| colibri_15sl | A | 15, 6 KM@8200 | Ø130 lamp, 140/125, 90 mm fork | OM15SL + leaflet |
| colibri_15slh | A | as 15 SL | high bars, mirror, panniers, backrest, 73 kg | TMS only |
| tomos_15_sprint | B | 15, 6 KM, Ducati CDI | tube frame, 16", indicators | OMSPRINT + image catalogue |
| tomos_15slc | C | 15, 4.4 kW | 17", Ø130, carrier, new silencer 213.566 | PC15SLC80 + TN14M, good |
| tomos_ptt_77 | A (17") | 14, 4.2 KM | 5.5 l APN tank, panniers, 810 bars, wheelbase 1185 | leaflet only |
| tomos_90_electronic | C | 48x48 90 cc, 9 KS | VDO speedo+tach, battery, 105 fork | PCE90 + brochure, good |
| nl_4l | A | 4L 38x43 CR 7, 4-sp | 5.5 l tank, 18", 1150 high bars | WIKI4L (community) |
| st50_nl | A? | ? | ? | image catalogue only, no data |

## 4. Owner measurements still needed
- Steering head bottom/top, swingarm pivot and engine mounting bolt coordinates on a real platform A frame (pressed steel). Platform C as well.
- Seat height for all members (no factory figure).
- Port timing: transfer/exhaust opening in mm from TDC or degrees, for the 14 (CR 9) and 15 (CR 11) cylinders.
- Paint samples (see colours.json).
