# Thumper Garage – exhaust & intake catalogue

Companion to `EXHAUSTS.json` (same folder). Built 2026-12-16 for the configurator and the sound sim. The tables below are generated from the JSON (`_scripts/build_exhausts_md.py`), so the two cannot drift apart.

## How to read it

* **Geometry**: every number in `geometry` has a `geometry_notes[field] = {pm, basis, source}` entry. `basis` is `maker` (spec sheet or retailer), `measured` (a third party measured it), `derived` (arithmetic on sourced numbers) or `est` (my estimate; read it as value ±pm). In the tables an estimate shows as `38 ±4 (est)`.
* **header_od_mm** is the OD of the pipe leaving the head (per primary on the twin-port heads). **header_len_mm** runs from the port flange to the silencer inlet. Nobody publishes header ODs for these bikes, with one exception: the DR650 stock header is 1.5 in (38.1 mm), and ProCycle's replacement is 1.75 in. ProCycle also lists its XR650L Pro-Flow header at 1.25 in primaries, a 1.75 in collector and a 1.625 in secondary. Every other header OD is an estimate.
* **core**: `straight-through` (perforated tube in packing: absorptive, broadband, loud), `reverse-flow` (gas turns through chambers: reactive, strong low-pass, chamber "boom"), `disc-stack` (SuperTrapp/White Bros radial diffuser: the outlet area grows with the number of discs), `baffled` (multi-chamber with baffles and perforated tubes: stock-style or "quiet" cans).
* **dB**: `value` + `method` + `source`. Most aftermarket figures are maker claims with no method stated. US off-road practice is SAE J1287: stationary, 0.5 m away at 45°, at a fixed fraction of the rpm for peak power. Only one figure was **measured by a third party**: ProCycle got 84 dB for the LeoVince X3 Enduro on a DR650 (USFS J1287). Values from different methods cannot be compared directly.
* **status**: `current`, `discontinued`, `historic`, `virtual` (a sim-only preset; it is not a product), `DIY`. **confidence**: `high` (I read the product page or document), `medium` (retailer or search data), `low` (forum mention, or only proof that it exists).
* **sim**: suggested changes to the bike's stock voice in `src/audio/voices.js`. These are ESTIMATES. See "Sim mapping" below.

## Key findings

* **Akrapovič**: only one real product fits any of the five bikes. It is the **S-H6SO4-MTT titanium slip-on for the Honda XR650R**, early 2000s, now **discontinued**. Carpimoto lists it as "Racing Exhaust for Honda XR 650 – DISCONTINUED", eBay AU has a catalogue entry "Akrapovic Honda XR650R Slip-on All Years Titanium", and a YouTube clip "AKRAPOVIC SOUND HONDA XR 650 R" exists (link only). I found **no Akrapovič** for the XR650L, DR650, XT600 or NX650. The closest real Akrapovič parts for big singles are the KTM 690 Enduro R slip-on (A60605979001) and the Suzuki DR-Z4S/SM 2025-26 slip-on. Neither fits these bikes. For those four bikes the catalogue has a clearly labelled **virtual** option, "Akrapovič-style titanium slip-on" (`*-akrapovic-style-virtual`, status `virtual`). It exists so the user can still hear that character in the sim. The UI must not present it as a purchasable part.
* **Disc mufflers** (SuperTrapp IDS2 / 4", White Brothers E-Series) are the most useful option for the sound sim, because the sound changes with a single integer, the disc count. More discs means a bigger outlet area: louder, brighter, more top end, leaner. Four discs flow about the same as stock. A SuperTrapp open end cap is worth 3–6 extra discs and removes the spark-arrestor function. The White Bros table of disc count against equivalent straight-through hole diameter is in `notes.disc_stack`.
* **NX650**: the stock system is 2-into-2 with two cans. The GPR mid-line is **2-into-1, right-hand side only**, so fitting it turns the twin-pipe stereo voice into one can (sim: `pipes=1` after the merge). Arrow Paris-Dakar 72602PD is homologated, but the listing does not say whether it is a pair or a single can.
* **XR650R port count**: `src/data/specs.js` says "single port". The research data (`research/xr650r/service-data.json`, 4 header joint nuts) shows a **twin-port head with a 2-into-1 head pipe**. That is a discrepancy for the specs owner; I did not edit specs.js.
* **Stock dB**: no measured stationary values were found. The XR650L and DR650 were certified to the US EPA street limit, 80 dB(A) drive-by. The XT600 2KF and NX650 RD02 were homologated under EU 78/1015/EEC: 86 dB(A), then 82 dB(A) from about 1988-89. The stationary value is printed in each bike's registration papers (field U.1).

## Sim mapping (how `sim` was chosen; all values are estimates)

| field | meaning | how it was set |
|---|---|---|
| `dB_vs_stock` | change in level at about half of redline under load | maker dB minus estimated stock J1287 level (about 82–85 dB for the street bikes, about 90+ for the XR650R). Quiet inserts and dB-killers give −3 to −6 dB |
| `mufFc_scale` | multiplier on `mufFc` (silencer low-pass corner) | reverse-flow/baffled 1.0–1.3; straight-through 1.3–1.6; disc stack 1.6–1.8 (radial gaps add broadband hiss) |
| `openness` | absolute 0..1 (outlet radiation, crack) | quiet cans 0.45–0.6; race cans 0.85–0.95 |
| `bark`, `crackle` | absolute 0..1 | louder and leaner cans pop more on overrun |
| header changes | `header_od_mm` up = lower gas velocity, softer low end, slightly louder; quarter-wave pipe resonance f = c/(4L), c ≈ 500–560 m/s | header-only options carry `openness: null` (the silencer is unchanged) |
| disc stack | discs → equivalent hole diameter (WB table): 4→0.96 in, 8→1.36, 12→1.66, 16→1.92, 18→2.03, 24→2.35, 28→2.54 | scale `openness` and `mufFc` with the square of the hole diameter relative to 12 discs |

Intake options (`intake[]`) carry `honk_scale`, `hiss_scale` and `airboxHz_scale` against the voice's `honk`, `hiss` and `airboxHz`. A pod filter removes the airbox Helmholtz "honk" and swaps it for broadband snarl and hiss.

## Honda XR650R (2000-07)

**Stock.** Twin exhaust ports (RFVC head, 2 x 32 mm exhaust valves, 4 joint nuts) -> short 2-into-1 stainless head pipe down the RIGHT side -> repackable aluminium-body silencer with spark arrester high on the right under the side number plate. US (U) model: restrictive muffler insert (Honda P/N 18317-MBN-640) + airbox snorkel/restrictor + 40 mm carb spec; ED/DK (Europe) model is the "open" version (42 mm PE78C carb, #175 main).

* Layout: 2-into-1, single silencer RIGHT; exhaust ports: 2; spark arrestor: yes
* Geometry: header_od_mm 38 ±4 (est), header_len_mm 1000 ±150 (est), canister_len_mm 480 ±60 (est), canister_od_mm 120 ±15 (est), outlet_mm 30 ±8 (est), collector_od_mm 45 ±5 (est), muffler_volume_l 4.5 ±1.5, primary_len_mm 250 ±80 (est); core straight-through, packing fiberglass
* Weight: 4.0 kg (EST +/-1 kg - no published figure found)
* dB: –. not published
* Sound: Big, hard, barky 650 thump even stock; un-corked (insert out) it becomes the loud open "Baja" bark the bike is famous for.
* Variant `xr650r-stock-us-insert`: US stock with muffler insert 18317-MBN-640
* Variant `xr650r-stock-uncorked`: Insert removed (ED-spec outlet) + snorkel out + #175 main
* ⚠ src/data/specs.js says "Single port -> single header"; research/xr650r/service-data.json + SM torque table (4 joint nuts) show TWO ports into a 2-into-1 head pipe.

| id | brand / model | type | core | header OD | can L × OD | dB (method) | kg | status | conf. |
|---|---|---|---|---|---|---|---|---|---|
| `xr650r-akrapovic-ti-slipon` | **Akrapovic** Slip-On (titanium) S-H6SO4-MTT "Racing exhaust for Honda XR 650" | slip-on (muffler + link pipe) | straight-through | 38 ±4 (est) | 430 ±60 (est) × 125 ±15 (est) | – | – | discontinued | low |
| `xr650r-fmf-q4` | **FMF** Q4 spark-arrestor slip-on (XR650R 2000-07) | slip-on | baffled | 38 ±4 (est) | 450 ±60 (est) × 110 ±15 (est) | 96 (maker/retailer claim) | 2.8 (est) | current | medium |
| `xr650r-fmf-powercore4` | **FMF** PowerCore 4 spark-arrestor slip-on, item 041023 | slip-on | straight-through | 38 ±4 (est) | 430 ±60 (est) × 105 ±15 (est) | 99 (maker/retailer claim) | 2.2 | current | medium |
| `xr650r-fmf-powerbomb-q4` | **FMF** PowerBomb stainless header 040021 (+ Q4 or PowerCore 4) | full system (header + slip-on) | baffled | 41 ±4 (est) | 450 ±60 (est) × 110 ±15 (est) | – | – | current | medium |
| `xr650r-procircuit-t4-full` | **Pro Circuit** T-4 complete exhaust system 4H04650 | full system | straight-through | 42 ±5 (est) | 440 ±60 (est) × 115 ±15 (est) | – | – | current | medium |
| `xr650r-procircuit-t4-slipon` | **Pro Circuit** T-4 slip-on | slip-on | straight-through | 38 ±4 (est) | 440 ±60 (est) × 115 ±15 (est) | – | – | current | medium |
| `xr650r-biggun-evor-slipon` | **Big Gun** EVO R slip-on 09-1632 | slip-on | straight-through | 38 ±4 (est) | 420 ±60 (est) × 115 ±15 (est) | 97 (maker/retailer claim) | – | current | medium |
| `xr650r-dg-v2` | **DG Performance** V2 slip-on | slip-on | straight-through | 38 ±4 (est) | 400 ±60 (est) × 105 ±15 (est) | 98 (maker/retailer claim) | 2.5 | current | medium |
| `xr650r-twobrothers-m7-vale` | **Two Brothers Racing** M-7 V.A.L.E. slip-on 005-540406V (canister 005-54-206M) | slip-on | straight-through | 38 ±4 (est) | 430 ±60 (est) × 110 ±15 (est) | – | – | current | high |
| `xr650r-gpr-furore` | **GPR** Homologated slip-on H.83 (Furore Nero / Satinox / Trioval) | slip-on | straight-through | 38 ±4 (est) | 400 × 120 | – | 1.8 | current | high |
| `xr650r-supertrapp-ids2` | **SuperTrapp** IDS2 Racing Series 3" internal-disc 613-3651 | slip-on | disc-stack | 38 ±4 (est) | 400 ±60 (est) × 89 ±6 (est) | – | – | catalogued 2012 (likely discontinued) | high |
| `xr650r-whitebros-eseries` | **White Brothers** E-Series elliptical disc muffler (S-Bend or Meg core) | slip-on | disc-stack | 38 ±4 (est) | 400 ±60 (est) × 115 ±15 (est) | – | – | discontinued (used market) | medium |
| `xr650r-moriwaki` | **Moriwaki** XR650R exhaust (details unknown) | unknown | – | – | – | – | – | historic, unverified | low |
| `xr650r-supertrapp-4in-universal` | **SuperTrapp** 4" Aluminum Racing Series universal disc muffler (1.75" core, part 412-17500) | slip-on (universal, needs custom link pipe) | disc-stack | 38 ±4 (est) | 330 ±60 (est) × 101.6 | – | – | current (2012 catalogue) | medium |

Sound notes:

* `xr650r-akrapovic-ti-slipon`: Only real Akrapovic for any of the five bikes. Expect the typical Akrapovic off-road tone: deep, crisp, less raspy than disc mufflers; a YouTube sound clip exists (link only).
* `xr650r-fmf-q4`: Quiet, deep, muffled thump - "quiet performance" muffler with chambers + baffles + multistage packing; less bark than stock un-corked.
* `xr650r-fmf-powercore4`: Louder and sharper than the Q4: open, crackly thumper bark with strong popping on decel when lean.
* `xr650r-fmf-powerbomb-q4`: Bomb chamber smooths the sharp blowdown edge: a rounder, slightly deeper bark; more mid-range flow.
* `xr650r-procircuit-t4-full`: Crisp, loud race-bred bark; removable USFS screen ("race tip" when removed) - louder and more open without it.
* `xr650r-procircuit-t4-slipon`: As T-4 full but keeps the stock header: a bit less top-end rasp.
* `xr650r-biggun-evor-slipon`: Loud, raw, raspy; Big Gun claims "4-8 hp on most models" (generic claim). Power: claim +4-8 hp "most models" (generic).
* `xr650r-dg-v2`: Loud, open; DG quiet cores (1.0-1.5 in) tune it from barky to near-stock.
* `xr650r-twobrothers-m7-vale`: Open, deep "M-7" note; P-tip end caps trade 3-8 dB.
* `xr650r-gpr-furore`: Road-homologated Italian can: deeper and fuller than stock with dB-killer, much louder without it.
* `xr650r-supertrapp-ids2`: Disc-stack rasp, tunable: 4-6 discs ~ stock restriction (torquey, quiet), 12+ loud and crackly. Internal discs do not clog with mud.
* `xr650r-whitebros-eseries`: Loud, raspy, radial "hiss-bark" from the disc gaps; owners called it the number-one pipe for the 650R. Soots the rear fender.
* `xr650r-moriwaki`: Existence only (ThumperTalk thread title "Moriwaki XR650R Exhaust").
* `xr650r-supertrapp-4in-universal`: Classic 80s/90s thumper "SuperTrapp bark": raspy, crackly, very open at 12+ discs; tame and torquey at 4-6 discs. Discs ARE the spark arrestor.

Not found / no fitment: **FMF Megabomb**: no XR650R listing found (Megabomb is for modern MX 4-strokes); **Yoshimura**: no XR650R RS-2/RS-4 listing found (only XR650L/DR650); **Leo Vince, Arrow, Remus, Sebring, Devil, Giannelli, Staintune, Hindle, Delkevic, Black Widow, Wings, Scorpion**: no XR650R fitment found

Intake / airbox options: `xr650r-intake-stock` (Stock airbox, lid + snorkel fitted); `xr650r-intake-snorkel-out` (Airbox snorkel / inlet restrictor removed, lid on); `xr650r-intake-lid-off` (Airbox lid removed / holed, snorkel out); `xr650r-intake-pod` (Pod (cone) filter on the carb, airbox removed); `xr650r-intake-us-uncork` (US uncork: remove small rubber snorkel + rectangular plastic restrictor in airbox (+ muffler insert, #175 main / #68 pilot)); `xr650r-intake-twinair-powerflow` (Twin Air Powerflow kit (cage + filter, opens the airbox side))

## Honda XR650L

**Stock.** RFVC twin exhaust ports (2 joint flanges, 4 nuts) -> two short primaries joining 2-into-1 in front of the engine -> single pipe along the RIGHT side -> large upswept steel silencer with heat shield + spark arrester under the right side panel. EPA street-legal, heavily muffled.

* Layout: 2-into-1, single silencer RIGHT; exhaust ports: 2; spark arrestor: yes
* Geometry: header_od_mm 30 ±3 (est), header_len_mm 1050 ±150 (est), canister_len_mm 560 ±60 (est), canister_od_mm 110 ±30 (est), outlet_mm 25 ±6 (est), collector_od_mm 41 ±3 (est), secondary_od_mm 38 ±3 (est), muffler_volume_l 5 ±1.5; core baffled, packing fiberglass
* Weight: 6.4 kg (DERIVED +/-1 kg: ProCycle says FMF Q4 is "8 pounds lighter than the stock muffler"; Q4 weighs 6.1 lb -> stock ~14 lb)
* dB: 80. US EPA street-motorcycle drive-by limit (40 CFR 205) - regulatory limit the bike was certified to; actual label not read
* Sound: Soft, muffled, low "thud-thud" thump with lots of mechanical clatter (air-cooled RFVC); very tame in stock form.

| id | brand / model | type | core | header OD | can L × OD | dB (method) | kg | status | conf. |
|---|---|---|---|---|---|---|---|---|---|
| `xr650l-fmf-q4` | **FMF** Q4 slip-on 041597 | slip-on | baffled | 30 ±3 (est) | 450 ±60 (est) × 110 ±15 (est) | 96 (maker/retailer claim) | 2.77 | current | high |
| `xr650l-fmf-powercore4` | **FMF** PowerCore 4 slip-on 041596 (041425 with spark arrestor) | slip-on | straight-through | 30 ±3 (est) | 430 ±60 (est) × 105 ±15 (est) | 99 (maker/retailer claim) | 2.2 | current | high |
| `xr650l-fmf-powerbomb` | **FMF** PowerBomb header (2-into-1 with "bomb" chamber) | header | – | 32 ±3 (est) | – | – | – | current | high |
| `xr650l-procycle-proflow` | **ProCycle** SS Pro-Flow 2-into-1 header (3-piece welded) | header | – | 31.75 | – | – | – | current | high |
| `xr650l-yoshimura-rs2` | **Yoshimura** RS-2 stainless slip-on (also full system 2235703) | slip-on | straight-through | 30 ±3 (est) | 420 ±60 (est) × 115 ±15 (est) | – | – | current | high |
| `xr650l-biggun-evor-full` | **Big Gun** EVO R full system (also slip-on + header separately) | full system | straight-through | 36 ±4 (est) | 420 ±60 (est) × 115 ±15 (est) | 97 (maker/retailer claim) | – | current | high |
| `xr650l-biggun-exo` | **Big Gun** EXO slip-on | slip-on | straight-through | 30 ±3 (est) | 400 ±60 (est) × 110 ±15 (est) | – | – | current | low |
| `xr650l-dg-v2` | **DG Performance** V2 slip-on | slip-on | straight-through | 30 ±3 (est) | 400 ±60 (est) × 105 ±15 (est) | 98 (maker/retailer claim) | 2.49 | current | high |
| `xr650l-dg-rst` | **DG Performance** RST (Reduced Sound Technology) slip-on | slip-on | baffled | 30 ±3 (est) | 450 ±60 (est) × 110 ±15 (est) | 89 (maker/retailer claim) | – | current | high |
| `xr650l-leovince-x3evo` | **LeoVince** X3 EVO slip-on (also LV-X EVO) | slip-on | straight-through | 30 ±3 (est) | 400 ±60 (est) × 110 ±15 (est) | – | – | current | high |
| `xr650l-procircuit-t4-slipon` | **Pro Circuit** T-4 slip-on (XR600R/XR650L) | slip-on | straight-through | 30 ±3 (est) | 440 ±60 (est) × 115 ±15 (est) | – | – | current | medium |
| `xr650l-whitebros-eseries` | **White Brothers** E-Series elliptical disc muffler (12 discs supplied) | slip-on | disc-stack | 30 ±3 (est) | 400 ±60 (est) × 115 ±15 (est) | – | – | discontinued | high |
| `xr650l-supertrapp-ids2` | **SuperTrapp** IDS2 3" internal disc: Racing 613-3601 / Quiet 611-3601 | slip-on | disc-stack | 30 ±3 (est) | 400 ±60 (est) × 89 ±6 (est) | – | – | catalogued 2012 | high |
| `xr650l-supertrapp-4in-813` | **SuperTrapp** 4" Aluminum Racing Series external disc 813-3601 | slip-on | disc-stack | 30 ±3 (est) | 330 ±60 (est) × 101.6 | – | – | catalogued 2012 | high |
| `xr650l-delkevic-350-oval-ss` | **Delkevic** 350 mm oval stainless silencer kit KIT04K4 | slip-on | straight-through | 30 ±3 (est) | 350 × 120 ±15 (est) | – | 1.92 | current | high |
| `xr650l-delkevic-343-xoval-ti` | **Delkevic** 343 mm X-Oval titanium silencer kit KIT05K4 | slip-on | straight-through | 30 ±3 (est) | 343 × 120 ±15 (est) | – | 1.724 | current | high |
| `xr650l-delkevic-reverse-cone` | **Delkevic** Reverse-cone stainless silencer KIT50K4 | slip-on | baffled | 30 ±3 (est) | 300 ±60 (est) × 100 ±15 (est) | – | 1.7 | current | high |
| `xr650l-akrapovic-style-virtual` | **Akrapovic-style (VIRTUAL)** Titanium slip-on, carbon end cap (NOT a real product for this bike) | slip-on (virtual) | straight-through | 30 ±3 (est) | 400 ±20 (est) × 125 ±20 (est) | 95 (est.) | 1.8 | virtual | low |

Sound notes:

* `xr650l-fmf-q4`: Quiet-performance: deeper and a little louder than stock, smooth, no harsh rasp.
* `xr650l-fmf-powercore4`: Louder than the Q4: open, punchy, popping thumper.
* `xr650l-fmf-powerbomb`: Rounds off the blowdown edge; pairs with Q4/PowerCore.
* `xr650l-procycle-proflow`: Header only: slightly fuller, freer note.
* `xr650l-yoshimura-rs2`: Larger core + more packing volume = "quieter system"; owners: "a bit louder than stock", adds low/mid.
* `xr650l-biggun-evor-full`: "sound tremendously better than stock": loud, open, raspy.
* `xr650l-biggun-exo`: Open, loud.
* `xr650l-dg-v2`: Loud, barky; tunable with quiet cores.
* `xr650l-dg-rst`: Quietest DG; dual-sport friendly, mellow.
* `xr650l-leovince-x3evo`: "Direct interior ... to unleash a deep sound"; unmistakable at low revs.
* `xr650l-procircuit-t4-slipon`: Race-style crisp bark.
* `xr650l-whitebros-eseries`: Loud radial disc rasp; 1998 test bike ran best with 6-15 discs. Power: see notes.disc_stack.xr650l_dyno_WB (not exhaust-only).
* `xr650l-supertrapp-ids2`: Tunable rasp; owners on XR650L found ~5 discs near stock restriction, 10+ loud.
* `xr650l-supertrapp-4in-813`: Classic exposed-disc look and crackle; open end cap = +3-6 discs.
* `xr650l-delkevic-350-oval-ss`: Road-style can; deeper and louder than stock; dB-killer removable.
* `xr650l-delkevic-343-xoval-ti`: Moderately aggressive (maker); closest Akrapovic-LOOKING real option for the XR650L (titanium oval).
* `xr650l-delkevic-reverse-cone`: Retro reverse-cone look; louder, hollower tone.
* `xr650l-akrapovic-style-virtual`: Sim-only "what an Akrapovic would sound like": deep, crisp, refined - less rasp than disc mufflers, more bass than stock.

Not found / no fitment: **Hindle, Arrow, Remus, Sebring, Devil, Giannelli, Staintune, Black Widow, Wings, Scorpion, GPR**: no XR650L fitment found; **Two Brothers M-7**: socalpowersports lists M-7 V.A.L.E. 005-640406 - bike not confirmed

Intake / airbox options: `xr650l-intake-stock` (Stock airbox, lid + snorkel fitted); `xr650l-intake-snorkel-out` (Airbox snorkel / inlet restrictor removed, lid on); `xr650l-intake-lid-off` (Airbox lid removed / holed, snorkel out); `xr650l-intake-pod` (Pod (cone) filter on the carb, airbox removed); `xr650l-intake-3x3` ("3x3 mod": cut ~3 x 3 in hole in airbox top (under seat) + remove snorkel, rejet (larger main, e.g. from #152) )

## Suzuki DR650SE

**Stock.** Single exhaust port -> 2-piece stainless/steel head pipe (1.5 in OD) in front of the crankcase, back along the RIGHT side -> mid-pipe joint -> long oval silencer with black end cap and spark arrester, upswept along the right subframe. Very muffled.

* Layout: single port, single silencer RIGHT; exhaust ports: 1; spark arrestor: yes
* Geometry: header_od_mm 38.1, header_len_mm 1000 ±150 (est), canister_len_mm 560 ±60 (est), canister_od_mm 130 ±15 (est), outlet_mm 25 ±6 (est), muffler_volume_l 6 ±2 (est), midjoint_id_mm 51 ±3 (est); core baffled, packing fiberglass
* Weight: 4.6 kg (Delkevic: OEM silencer 4.6 kg, OEM full system 6.0 kg (maker comparison table). Forum: "stock DR exhaust nearly 15 lb" (whole system, consistent).)
* dB: 80. US EPA street drive-by limit (regulatory, not measured); ProCycle notes LeoVince X3 (84 dB J1287) is "a bit louder than stock" -> stock ~80-83 dB J1287
* Sound: Quiet, smooth, muted thud - the most muffled of the five; oil-cooled engine is also mechanically quiet.

| id | brand / model | type | core | header OD | can L × OD | dB (method) | kg | status | conf. |
|---|---|---|---|---|---|---|---|---|---|
| `dr650-fmf-q4` | **FMF** Q4 slip-on | slip-on | baffled | 38.1 | 450 ±60 (est) × 110 ±15 (est) | 96 (maker/retailer claim) | 2.77 | current | high |
| `dr650-fmf-q4-powerbomb` | **FMF** Q4 + PowerBomb header full system | full system | baffled | 41 ±3 (est) | 450 ±60 (est) × 110 ±15 (est) | 96 (maker/retailer claim) | – | current | high |
| `dr650-fmf-powercore4` | **FMF** PowerCore 4 slip-on | slip-on | straight-through | 38.1 | 430 ±60 (est) × 105 ±15 (est) | 99 (maker/retailer claim) | 2.2 | current | high |
| `dr650-leovince-x3-enduro` | **LeoVince** X3 Enduro slip-on | slip-on | reverse-flow | 38.1 | 400 ±60 (est) × 110 ±15 (est) | 84 (measured J1287) | 3.86 | current | high |
| `dr650-leovince-x3evo` | **LeoVince** X3 EVO slip-on (also LV-X EVO) | slip-on | straight-through | 38.1 | 400 ±60 (est) × 110 ±15 (est) | – | – | current | high |
| `dr650-dg-v2` | **DG Performance** V2 slip-on | slip-on | straight-through | 38.1 | 400 ±60 (est) × 105 ±15 (est) | 98 (maker/retailer claim) | 2.49 | current | high |
| `dr650-dg-rst` | **DG Performance** RST slip-on | slip-on | baffled | 38.1 | 450 ±60 (est) × 110 ±15 (est) | 84 (maker/retailer claim) | 3.49 | current | high |
| `dr650-yoshimura-rs2` | **Yoshimura** RS-2 stainless slip-on 116502C350 | slip-on | straight-through | 38.1 | 420 ±60 (est) × 115 ±15 (est) | – | – | current | high |
| `dr650-twobrothers-s1r` | **Two Brothers Racing** S1R slip-on (aluminium, black or carbon variants) | slip-on | straight-through | 38.1 | 400 ±60 (est) × 110 ±15 (est) | – | – | current | medium |
| `dr650-procycle-proflow` | **ProCycle** SS Pro-Flow 2-piece header 1.75 in | header | – | 44.45 | – | – | – | current | high |
| `dr650-procycle-gsxr-midpipe` | **ProCycle (+ any Suzuki GSX-R/Hayabusa can)** GSXR mid-pipe adapter kit + used GSX-R silencer | slip-on (adapter) | straight-through | 38.1 | 450 ±80 (est) × 130 ±20 (est) | – | – | current | high |
| `dr650-supertrapp` | **SuperTrapp** IDS2 3" Racing 613-5653 / Quiet 611-5653; 4" aluminium 813-5653; E.A.R. 811-5653 (Euro 96-00) | slip-on | disc-stack | 38.1 | 400 ±60 (est) × 89 ±6 (est) | – | – | catalogued 2012 | high |
| `dr650-delkevic-gl10-full` | **Delkevic** Full exhaust, 350 mm round stainless GL10 silencer COM31BF | full system | straight-through | 42 ±4 (est) | 350 × 100 ±10 (est) | – | 3.96 | current | high |
| `dr650-delkevic-gl10-slipon` | **Delkevic** 350 mm round stainless GL10 slip-on kit KIT31G7 | slip-on | straight-through | 38.1 | 350 × 100 ±10 (est) | – | 2.58 | current | high |
| `dr650-gpr` | **GPR** Homologated slip-on (Furore Nero / Satinox / Trioval / Albus Ceramic), DR650SE SP46 1996-2011 and 2012-2016 | slip-on | straight-through | 38.1 | 400 ±50 (est) × 120 | – | – | current | medium |
| `dr650-akrapovic-style-virtual` | **Akrapovic-style (VIRTUAL)** Titanium slip-on, carbon end cap (NOT a real product for this bike) | slip-on (virtual) | straight-through | 38.1 | 400 ±40 (est) × 125 ±15 (est) | – | 1.8 | virtual | low |

Sound notes:

* `dr650-fmf-q4`: Quiet performance - deeper, fuller than stock without drone.
* `dr650-fmf-q4-powerbomb`: Popular owner combo ("Q4 + Powerbomb"); smooth, deeper, more mid.
* `dr650-fmf-powercore4`: Louder than Q4, open bark.
* `dr650-leovince-x3-enduro`: "Quiet too": a bit louder than stock but far quieter than other aftermarket cans; mellow chambered tone.
* `dr650-leovince-x3evo`: "Direct interior ... deep sound".
* `dr650-dg-v2`: Loud and open.
* `dr650-dg-rst`: Dual-sport quiet; mellow.
* `dr650-yoshimura-rs2`: Deeper than stock, adds low/mid; still civil.
* `dr650-twobrothers-s1r`: Sporty, open; maker dyno sheet +2.24 hp. Power: +2.24 hp max, -10 lb (maker spec sheet via search).
* `dr650-procycle-proflow`: Header only: freer, slightly louder, more top-end (dyno chart on page).
* `dr650-procycle-gsxr-midpipe`: Big-volume road can: deep, quiet-ish, smooth; popular budget DR mod.
* `dr650-supertrapp`: Tunable disc rasp; IDS2 is a tunable silencer with spark arrestor (DRRiders).
* `dr650-delkevic-gl10-full`: Road-style round can; louder, deeper.
* `dr650-delkevic-gl10-slipon`: Louder than stock; road-can tone.
* `dr650-gpr`: Road-legal Italian can; deeper with dB-killer, loud without.
* `dr650-akrapovic-style-virtual`: Sim-only. Closest REAL Akrapovic for a Suzuki big single: DR-Z4S/SM 2025-26 slip-on (different bike).

Not found / no fitment: **Staintune**: not found in search (Australian maker; DR650 product not confirmed); **Akrapovic**: none for DR650 (only V-Strom 650, DR-Z4S); **Arrow, Remus, Sebring, Devil, Giannelli, Hindle, Black Widow, Wings, Scorpion, Pro Circuit, White Brothers**: no DR650 fitment found

Intake / airbox options: `dr650se-intake-stock` (Stock airbox, lid + snorkel fitted); `dr650se-intake-snorkel-out` (Airbox snorkel / inlet restrictor removed, lid on); `dr650se-intake-lid-off` (Airbox lid removed / holed, snorkel out); `dr650se-intake-pod` (Pod (cone) filter on the carb, airbox removed); `dr650-intake-snorkel-out` (Pop out the airbox snorkel (no cutting, no rejet))

## Yamaha XT600 2KF (1987-89)

**Stock.** Twin exhaust ports (2 port gaskets 5Y1-14613, 4 x M6 flange nuts) -> single header assembly 43F-14611 with two downpipes looping forward/down and merging (2-into-1) -> pipe back along the RIGHT side -> silencer 2KF-14711 high on the right under the side cover, heat shields 34K-14628 / 34L-14728, outlet (tail) pipe 2KF-14752.

* Layout: 2-into-1, single silencer RIGHT; exhaust ports: 2; spark arrestor: no
* Geometry: header_od_mm 38 ±4 (est), header_len_mm 1100 ±150 (est), canister_len_mm 520 ±60 (est), canister_od_mm 115 ±15 (est), outlet_mm 25 ±6 (est), link_od_mm 45 ±3 (est), muffler_volume_l 5 ±1.5; core baffled, packing fiberglass
* Weight: 5.0 kg (EST +/-1.5 kg)
* dB: –. EU homologation 78/1015/EEC drive-by limit 86 dB(A) (>500 cc) / 82 dB(A) from ~1988-89; stationary value in papers (U.1) not found; "usually below 95 dB(A)" (motorradundreisen)
* Sound: Classic 80s Yamaha 4-valve thump: hollow, slightly honky, more open than the Hondas, with loud valve tick and fin ring.

| id | brand / model | type | core | header OD | can L × OD | dB (method) | kg | status | conf. |
|---|---|---|---|---|---|---|---|---|---|
| `xt600-gpr` | **GPR** Homologated slip-on Y.58 (Furore Nero / Satinox / Trioval) | slip-on | straight-through | 38 ±4 (est) | 400 × 120 | – | – | current | high |
| `xt600-gpr-collettore` | **GPR** Racing header (collettore) CO.Y.58.DEC | header | – | 40 ±4 (est) | – | – | – | current | high |
| `xt600-marving-amacal` | **Marving** Amacal silencer Y/AAA/34/BC (chrome + aluminium), XT600/Tenere 84-88 | slip-on | baffled | 38 ±4 (est) | 450 ±60 (est) × 110 ±15 (est) | – | – | current | medium |
| `xt600-sebring-enduro` | **Sebring** Enduro / Enduro G (gold) silencer, ABE variant 29043 | slip-on | baffled | 38 ±4 (est) | 480 ±60 (est) × 120 ±20 (est) | – | – | discontinued (used market) | low |
| `xt600-devil-header` | **Devil** Stainless header for XT600 | header | – | 40 ±5 (est) | – | – | – | discontinued (used market) | low |
| `xt600-laser` | **Laser** Laser end silencer (period) | slip-on | straight-through | 38 ±4 (est) | – | – | – | discontinued | low |
| `xt600-leovince` | **LeoVince** Leo Vince silencer for TT600 (fitted to 2KF) | slip-on | – | 38 ±4 (est) | – | – | – | needs modification | low |
| `xt600-remus-typ80` | **Remus** Typ 80 silencer (listing for XT600) | slip-on | – | 38 ±4 (est) | – | – | – | used market | low |
| `xt600-arrow-paris-dakar` | **Arrow** Paris-Dakar Replica silencer (XT600 Tenere 1986-92 / XT600E 1990-94 versions) | slip-on | straight-through | 38 ±4 (est) | 450 ±60 (est) × 110 ±15 (est) | – | – | current (other variants) | medium |
| `xt600-delkevic` | **Delkevic** Silencer kits (350/450 mm stainless/carbon, 343 X-oval Ti) | slip-on | straight-through | 38 ±4 (est) | 350 × 120 ±15 (est) | – | – | current (other variant) | high |
| `xt600-akrapovic-style-virtual` | **Akrapovic-style (VIRTUAL)** Titanium slip-on, carbon end cap (NOT a real product for this bike) | slip-on (virtual) | straight-through | 38 ±4 (est) | 400 ±40 (est) × 125 ±15 (est) | – | 1.8 | virtual | low |
| `xt600-supertrapp-4in-universal` | **SuperTrapp** 4" Aluminum Racing Series universal disc muffler (1.75" core, part 412-17500) | slip-on (universal, needs custom link pipe) | disc-stack | 38 ±4 (est) | 330 ±60 (est) × 101.6 | – | – | current (2012 catalogue) | medium |

Sound notes:

* `xt600-gpr`: Fuller, deeper road-legal tone; loud with dB-killer out.
* `xt600-gpr-collettore`: Header only, racing use.
* `xt600-marving-amacal`: Period-correct 80s Italian can; fuller than stock.
* `xt600-sebring-enduro`: Period German favourite; one 43F owner found it "too loud with the original insert". Larger resonance chamber can touch the front disc on 2KF if jumped.
* `xt600-devil-header`: Forum: fitted without length problems; a can mount needed moving on a 43F.
* `xt600-laser`: xt-foren: "Den Laser Endtopf gibt es nirgends mehr zu kaufen".
* `xt600-leovince`: Forum: link pipe did not fit, needs rework + individual approval (Einzelabnahme).
* `xt600-remus-typ80`: Existence only; 2KF fit unverified.
* `xt600-arrow-paris-dakar`: Rally-replica look; listed for Tenere/XT600E, NOT for 2KF - shown for completeness.
* `xt600-delkevic`: Listed for XT600E 1990-2005 only - NOT 2KF.
* `xt600-akrapovic-style-virtual`: Sim-only.
* `xt600-supertrapp-4in-universal`: Classic 80s/90s thumper "SuperTrapp bark": raspy, crackly, very open at 12+ discs; tame and torquey at 4-6 discs. Discs ARE the spark arrestor.

Not found / no fitment: **Giannelli**: no XT600 fitment found (Giannelli lists small-cc, e.g. TDR125); **FMF, Yoshimura, Pro Circuit, Big Gun, DG, White Brothers, Two Brothers, Staintune, Hindle, Black Widow, Wings, Scorpion**: none for XT600 2KF

Intake / airbox options: `xt600-intake-stock` (Stock airbox, lid + snorkel fitted); `xt600-intake-snorkel-out` (Airbox snorkel / inlet restrictor removed, lid on); `xt600-intake-lid-off` (Airbox lid removed / holed, snorkel out); `xt600-intake-pod` (Pod (cone) filter on the carb, airbox removed); `xt600-intake-duct-out` (Remove airbox inlet DUCT 34L-14437 (2KF 1987-88 part, deleted for 1989))

## Honda NX650 Dominator RD02 (1988-94)

**Stock.** RFVC twin exhaust ports -> TWO separate header pipes, PIPE A 18320-MN9-000 and PIPE B 18321-MN9-000 (2-into-2), with heat protector 18325 -> TWO short upswept silencers: RIGHT 18310 and LEFT 18410, each with muffler protector 18355 (qty 2), high under the seat. Same system for all RD02 (1988-94); RD08 (1995/96-2002) is different.

* Layout: 2-into-2, twin silencers LEFT + RIGHT; exhaust ports: 2; spark arrestor: no
* Geometry: header_od_mm 35 ±4 (est), header_len_mm 900 ±150 (est), canister_len_mm 400 ±60 (est), canister_od_mm 100 ±15 (est), outlet_mm 25 ±6 (est), header_len_B_mm 1050 ±150 (est), muffler_volume_l_each 2.6 ±1, silencers 2; core baffled, packing fiberglass
* Weight: 5.5 kg (EST +/-1.5 kg for both silencers)
* dB: –. EU drive-by limit era 86/82 dB(A); stationary value not found
* Sound: Two pipes = two pulse paths of different length: a softer, richer, slightly "doubled" thump than the XR650L, stereo L/R at the rear.
* User target years 1990-91 and specs.js J/K (1988-89) are all RD02: identical exhaust.

| id | brand / model | type | core | header OD | can L × OD | dB (method) | kg | status | conf. |
|---|---|---|---|---|---|---|---|---|---|
| `nx650-arrow-paris-dakar` | **Arrow** Paris-Dakar Replica silencer 72602PD (homologated OM9) | slip-on | straight-through | 35 ±4 (est) | 450 ±60 (est) × 110 ±15 (est) | – | – | current | high |
| `nx650-gpr-midline-2in1` | **GPR** Homologated mid-line 2-in-1 RHS (Furore Nero / Poppy / Ghisa / Satinox / Trioval) H.154 | mid system (2-into-1 conversion) | straight-through | 35 ±4 (est) | 350 × 120 | – | – | current | high |
| `nx650-gpr-collettore` | **GPR** Racing header (collettore) CO.H.154.DEC | header | – | 38 ±4 (est) | – | – | – | current | high |
| `nx650-marving-amacal` | **Marving** Amacal silencers H/AAA/401/BC (chrome + aluminium) | slip-on (pair assumed) | baffled | 35 ±4 (est) | 400 ±60 (est) × 100 ±15 (est) | – | – | current | medium |
| `nx650-dominator-gp1` | **Dominator Exhaust (PL)** GP1 slip-on with dB-killer medium, RD02 1988-1994 | slip-on | straight-through | 35 ±4 (est) | – | – | – | current | low |
| `nx650-delkevic-twin` | **Delkevic** Twin silencer system (historic listing) | slip-on (pair) | straight-through | 35 ±4 (est) | 350 ±60 (est) × 100 ±15 (est) | 97 (maker/retailer claim) | – | historic | low |
| `nx650-xr650l-2into1-conversion` | **DIY (Honda XR650L/SLR650 header)** XR650L 2-into-1 header + single silencer conversion | full system (conversion) | straight-through | 30 ±3 (est) | 450 ±60 (est) × 110 ±15 (est) | – | – | DIY | low |
| `nx650-akrapovic-style-virtual` | **Akrapovic-style (VIRTUAL)** Twin titanium slip-ons, carbon end caps (NOT a real product) | slip-on (virtual pair) | straight-through | 35 ±4 (est) | 330 ±40 (est) × 110 ±15 (est) | – | 2.6 | virtual | low |
| `nx650-supertrapp-4in-universal` | **SuperTrapp** 4" Aluminum Racing Series universal disc muffler (1.75" core, part 412-17500) | slip-on (universal, needs custom link pipe) | disc-stack | 35 ±4 (est) | 330 ±60 (est) × 101.6 | – | – | current (2012 catalogue) | medium |

Sound notes:

* `nx650-arrow-paris-dakar`: Rally-replica can. Whether 72602PD is a pair or a single replacing both stock cans is not stated - check Arrow diagram.
* `nx650-gpr-midline-2in1`: Converts the twin system to ONE right-side can: the twin-pipe stereo character merges into a single, punchier bark.
* `nx650-gpr-collettore`: "fits both original silencers and GPR pipes".
* `nx650-marving-amacal`: Period Italian replacement pair; slightly freer than stock.
* `nx650-dominator-gp1`: Budget aftermarket; twin or single not confirmed (page rate-limited).
* `nx650-delkevic-twin`: Owner found it too loud. Current Delkevic site lists only NX650 1995-2002 (single can, 51 mm inlet, "LOUD even with the DB killer").
* `nx650-xr650l-2into1-conversion`: HUBB: headers off SLR650/FMX650/XR600/XR650L fit (same engine family); opens up the whole XR650L slip-on catalogue.
* `nx650-akrapovic-style-virtual`: Sim-only: keeps the twin-pipe stereo character with a crisper, deeper Akrapovic-type tone.
* `nx650-supertrapp-4in-universal`: Classic 80s/90s thumper "SuperTrapp bark": raspy, crackly, very open at 12+ discs; tame and torquey at 4-6 discs. Discs ARE the spark arrestor.

Not found / no fitment: **Devil**: no NX650 product found (Devil made headers for XT600); **Sebring, Remus, Laser**: none found for RD02 in this pass; **Leo Vince**: custom builds only (bikeexif); **FMF, Yoshimura, Pro Circuit, Big Gun, DG, White Brothers, Two Brothers, Staintune, Hindle, Black Widow, Wings, Scorpion, Giannelli, Akrapovic**: none found

Intake / airbox options: `nx650-intake-stock` (Stock airbox, lid + snorkel fitted); `nx650-intake-snorkel-out` (Airbox snorkel / inlet restrictor removed, lid on); `nx650-intake-lid-off` (Airbox lid removed / holed, snorkel out); `nx650-intake-pod` (Pod (cone) filter on the carb, airbox removed); `nx650-intake-snorkel-out` (Snorkel removal (HUBB "NX650 snorkel removal - good idea?"))

## Gaps and what to do next

* **Header OD and length**: every header OD is an estimate except the DR650 (stock 1.5 in, maker data) and the ProCycle XR650L/DR650 replacement headers. Owner measurements would close this gap: calipers on the primaries, the collector and the silencer inlet, and a tape along the pipe.
* **Canister dimensions**: published only for Delkevic (length), GPR (length, 90×120 elliptical section) and SuperTrapp (3 in / 4 in disc diameter). Every other canister dimension is an estimate.
* **dB**: FMF, DG and Big Gun give maker claims; ProCycle measured the LV X3 Enduro. No figures exist for Akrapovič XR650R, Pro Circuit T-4, Two Brothers, GPR, Arrow or Marving. Measured stock stationary dB was not found for any of the five bikes.
* **Weights**: maker figures exist for FMF Q4 (6.1 lb), DG V2 (5.5 lb), DG RST (7.7 lb installed), LV X3 Enduro (8.5 lb installed), GPR XR650R Satinox (1.8 kg) and the Delkevic kits. The DR650 OEM silencer is 4.6 kg and the full system 6.0 kg (Delkevic). Every other weight is an estimate or null.
* **Not resolved**: Yoshimura for the XR650R; Staintune for the DR650; Devil, Sebring and Remus for the NX650 RD02; Giannelli, Hindle, Black Widow, Wings and Scorpion for any of the five bikes. Wings makes exhausts for the KTM 690 and Husqvarna, not for these bikes. FMF Megabomb fits none of them; the FMF header option for the XR650R, XR650L and DR650 is the PowerBomb.
* **Blocked sources**: fmfracing.com, yoshimura-rd.com, biggunexhaust.com and msliders.com (Shopify) all returned HTTP 429. ThumperTalk sits behind a TollBit paywall for bots, and HUBB, carpimoto and RevZilla returned 403. Those facts come from search-result snippets (confidence `medium` or `low`).
* **Audio**: I downloaded no sound files. Exhaust sound clips found were all on YouTube (Akrapovič XR650R), which is link only under the rules.

## Saved source documents

`research/sounds/raw/exhaust-docs/`: White Brothers E-Series manual (XR600R/XR650L, disc table and dyno), SuperTrapp 2012 dirt catalogue (IDS2 and 4 in part numbers and fitments), Two Brothers XR650R M-7 V.A.L.E. instructions, and text extracts of the ProCycle DR650 and XR650L exhaust listings. These are untrusted downloads, stored as data only.
