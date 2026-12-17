#!/usr/bin/env python3
import json, sys
d = json.load(open(sys.argv[1]))
NAMES = {'xr650r': 'Honda XR650R (2000-07)', 'xr650l': 'Honda XR650L', 'dr650se': 'Suzuki DR650SE', 'xt600': 'Yamaha XT600 2KF (1987-89)', 'nx650': 'Honda NX650 Dominator RD02 (1988-94)'}

def fmt(v, note=None):
    if v is None: return '–'
    s = f'{v:g}' if isinstance(v, (int, float)) else str(v)
    if note and note.get('basis') in ('est', 'derived') and note.get('pm'):
        s += f' ±{note["pm"]:g}'
    if note and note.get('basis') == 'est': s += ' (est)'
    return s

L = []
P = L.append
P('# Thumper Garage – exhaust & intake catalogue')
P('')
P('Companion to `EXHAUSTS.json` (same folder). Built 2026-12-16 for the configurator and the sound sim. '
  'The tables below are generated from the JSON (`_scripts/build_exhausts_md.py`), so the two cannot drift apart.')
P('')
P('## How to read it')
P('')
P('* **Geometry**: every number in `geometry` has a `geometry_notes[field] = {pm, basis, source}` entry. '
  '`basis` is `maker` (spec sheet or retailer), `measured` (a third party measured it), `derived` (arithmetic on sourced numbers) or `est` (my estimate; read it as value ±pm). '
  'In the tables an estimate shows as `38 ±4 (est)`.')
P('* **header_od_mm** is the OD of the pipe leaving the head (per primary on the twin-port heads). **header_len_mm** runs from the port flange to the silencer inlet. '
  'Nobody publishes header ODs for these bikes, with one exception: the DR650 stock header is 1.5 in (38.1 mm), and ProCycle\'s replacement is 1.75 in. ProCycle also lists its XR650L Pro-Flow header at 1.25 in primaries, a 1.75 in collector and a 1.625 in secondary. Every other header OD is an estimate.')
P('* **core**: `straight-through` (perforated tube in packing: absorptive, broadband, loud), `reverse-flow` (gas turns through chambers: reactive, strong low-pass, chamber "boom"), '
  '`disc-stack` (SuperTrapp/White Bros radial diffuser: the outlet area grows with the number of discs), `baffled` (multi-chamber with baffles and perforated tubes: stock-style or "quiet" cans).')
P('* **dB**: `value` + `method` + `source`. Most aftermarket figures are maker claims with no method stated. US off-road practice is SAE J1287: stationary, 0.5 m away at 45°, at a fixed fraction of the rpm for peak power. '
  'Only one figure was **measured by a third party**: ProCycle got 84 dB for the LeoVince X3 Enduro on a DR650 (USFS J1287). Values from different methods cannot be compared directly.')
P('* **status**: `current`, `discontinued`, `historic`, `virtual` (a sim-only preset; it is not a product), `DIY`. **confidence**: `high` (I read the product page or document), `medium` (retailer or search data), `low` (forum mention, or only proof that it exists).')
P('* **sim**: suggested changes to the bike\'s stock voice in `src/audio/voices.js`. These are ESTIMATES. See "Sim mapping" below.')
P('')
P('## Key findings')
P('')
P('* **Akrapovič**: only one real product fits any of the five bikes. It is the **S-H6SO4-MTT titanium slip-on for the Honda XR650R**, early 2000s, now **discontinued**. Carpimoto lists it as "Racing Exhaust for Honda XR 650 – DISCONTINUED", eBay AU has a catalogue entry "Akrapovic Honda XR650R Slip-on All Years Titanium", and a YouTube clip "AKRAPOVIC SOUND HONDA XR 650 R" exists (link only). '
  'I found **no Akrapovič** for the XR650L, DR650, XT600 or NX650. The closest real Akrapovič parts for big singles are the KTM 690 Enduro R slip-on (A60605979001) and the Suzuki DR-Z4S/SM 2025-26 slip-on. Neither fits these bikes. '
  'For those four bikes the catalogue has a clearly labelled **virtual** option, "Akrapovič-style titanium slip-on" (`*-akrapovic-style-virtual`, status `virtual`). It exists so the user can still hear that character in the sim. The UI must not present it as a purchasable part.')
P('* **Disc mufflers** (SuperTrapp IDS2 / 4", White Brothers E-Series) are the most useful option for the sound sim, because the sound changes with a single integer, the disc count. More discs means a bigger outlet area: louder, brighter, more top end, leaner. Four discs flow about the same as stock. A SuperTrapp open end cap is worth 3–6 extra discs and removes the spark-arrestor function. The White Bros table of disc count against equivalent straight-through hole diameter is in `notes.disc_stack`.')
P('* **NX650**: the stock system is 2-into-2 with two cans. The GPR mid-line is **2-into-1, right-hand side only**, so fitting it turns the twin-pipe stereo voice into one can (sim: `pipes=1` after the merge). Arrow Paris-Dakar 72602PD is homologated, but the listing does not say whether it is a pair or a single can.')
P('* **XR650R port count**: `src/data/specs.js` says "single port". The research data (`research/xr650r/service-data.json`, 4 header joint nuts) shows a **twin-port head with a 2-into-1 head pipe**. That is a discrepancy for the specs owner; I did not edit specs.js.')
P('* **Stock dB**: no measured stationary values were found. The XR650L and DR650 were certified to the US EPA street limit, 80 dB(A) drive-by. The XT600 2KF and NX650 RD02 were homologated under EU 78/1015/EEC: 86 dB(A), then 82 dB(A) from about 1988-89. The stationary value is printed in each bike\'s registration papers (field U.1).')
P('')
P('## Sim mapping (how `sim` was chosen; all values are estimates)')
P('')
P('| field | meaning | how it was set |')
P('|---|---|---|')
P('| `dB_vs_stock` | change in level at about half of redline under load | maker dB minus estimated stock J1287 level (about 82–85 dB for the street bikes, about 90+ for the XR650R). Quiet inserts and dB-killers give −3 to −6 dB |')
P('| `mufFc_scale` | multiplier on `mufFc` (silencer low-pass corner) | reverse-flow/baffled 1.0–1.3; straight-through 1.3–1.6; disc stack 1.6–1.8 (radial gaps add broadband hiss) |')
P('| `openness` | absolute 0..1 (outlet radiation, crack) | quiet cans 0.45–0.6; race cans 0.85–0.95 |')
P('| `bark`, `crackle` | absolute 0..1 | louder and leaner cans pop more on overrun |')
P('| header changes | `header_od_mm` up = lower gas velocity, softer low end, slightly louder; quarter-wave pipe resonance f = c/(4L), c ≈ 500–560 m/s | header-only options carry `openness: null` (the silencer is unchanged) |')
P('| disc stack | discs → equivalent hole diameter (WB table): 4→0.96 in, 8→1.36, 12→1.66, 16→1.92, 18→2.03, 24→2.35, 28→2.54 | scale `openness` and `mufFc` with the square of the hole diameter relative to 12 discs |')
P('')
P('Intake options (`intake[]`) carry `honk_scale`, `hiss_scale` and `airboxHz_scale` against the voice\'s `honk`, `hiss` and `airboxHz`. A pod filter removes the airbox Helmholtz "honk" and swaps it for broadband snarl and hiss.')
P('')

for bike in ['xr650r', 'xr650l', 'dr650se', 'xt600', 'nx650']:
    b = d[bike]; s = b['stock']; gm = s['geometry']; gn = s['geometry_notes']
    P(f'## {NAMES[bike]}')
    P('')
    P(f'**Stock.** {s["description"]}')
    P('')
    P(f'* Layout: {s["layout"]}; exhaust ports: {s["ports"]}; spark arrestor: {"yes" if s.get("spark_arrestor") else "no"}')
    geo_items = ', '.join(f'{k} {fmt(v, gn.get(k))}' for k, v in gm.items() if v is not None and k not in ('core', 'packing'))
    P(f'* Geometry: {geo_items}; core {gm["core"]}, packing {gm["packing"]}')
    P(f'* Weight: {s["weightKg"]} kg ({s.get("weight_note", "")})')
    P(f'* dB: {s["dB"]["value"] if s["dB"]["value"] is not None else "–"}. {s["dB"]["method"]}')
    P(f'* Sound: {s["sound"]}')
    if s.get('variants'):
        for v in s['variants']: P(f'* Variant `{v["id"]}`: {v["name"]}')
    if s.get('specs_js_discrepancy'): P(f'* ⚠ {s["specs_js_discrepancy"]}')
    if s.get('variant_note'): P(f'* {s["variant_note"]}')
    P('')
    P('| id | brand / model | type | core | header OD | can L × OD | dB (method) | kg | status | conf. |')
    P('|---|---|---|---|---|---|---|---|---|---|')
    for o in b['options']:
        g = o['geometry']; n = o['geometry_notes']
        dbv = o['dB']['value']
        dbs = f'{dbv:g}' if dbv is not None else '–'
        meth = o['dB']['method']
        if dbv is not None:
            short = 'measured J1287' if 'MEASURED' in meth else ('maker/retailer claim' if any(w in meth for w in ['maker', 'retailer', 'seller']) else ('est.' if 'EST' in meth else meth[:30]))
            dbs += f' ({short})'
        can = f'{fmt(g.get("canister_len_mm"), n.get("canister_len_mm"))} × {fmt(g.get("canister_od_mm"), n.get("canister_od_mm"))}' if g.get('canister_len_mm') or g.get('canister_od_mm') else '–'
        P(f'| `{o["id"]}` | **{o["brand"]}** {o["model"]} | {o["type"]} | {g.get("core") or "–"} | {fmt(g.get("header_od_mm"), n.get("header_od_mm"))} | {can} | {dbs} | {(str(o['weightKg']) + (' (est)' if 'EST' in (o.get('weight_note') or '') else '')) if o['weightKg'] is not None else '–'} | {o["status"]} | {o["confidence"]} |')
    P('')
    P('Sound notes:')
    P('')
    for o in b['options']:
        P(f'* `{o["id"]}`: {o["sound"]}' + (f' Power: {o["power"]}.' if o.get('power') else ''))
    P('')
    P('Not found / no fitment: ' + '; '.join(f'**{k}**: {v}' for k, v in b.get('not_found', {}).items()))
    P('')
    P('Intake / airbox options: ' + '; '.join(f'`{i["id"]}` ({i["name"]})' for i in b['intake']))
    P('')

P('## Gaps and what to do next')
P('')
P('* **Header OD and length**: every header OD is an estimate except the DR650 (stock 1.5 in, maker data) and the ProCycle XR650L/DR650 replacement headers. Owner measurements would close this gap: calipers on the primaries, the collector and the silencer inlet, and a tape along the pipe.')
P('* **Canister dimensions**: published only for Delkevic (length), GPR (length, 90×120 elliptical section) and SuperTrapp (3 in / 4 in disc diameter). Every other canister dimension is an estimate.')
P('* **dB**: FMF, DG and Big Gun give maker claims; ProCycle measured the LV X3 Enduro. No figures exist for Akrapovič XR650R, Pro Circuit T-4, Two Brothers, GPR, Arrow or Marving. Measured stock stationary dB was not found for any of the five bikes.')
P('* **Weights**: maker figures exist for FMF Q4 (6.1 lb), DG V2 (5.5 lb), DG RST (7.7 lb installed), LV X3 Enduro (8.5 lb installed), GPR XR650R Satinox (1.8 kg) and the Delkevic kits. The DR650 OEM silencer is 4.6 kg and the full system 6.0 kg (Delkevic). Every other weight is an estimate or null.')
P('* **Not resolved**: Yoshimura for the XR650R; Staintune for the DR650; Devil, Sebring and Remus for the NX650 RD02; Giannelli, Hindle, Black Widow, Wings and Scorpion for any of the five bikes. Wings makes exhausts for the KTM 690 and Husqvarna, not for these bikes. FMF Megabomb fits none of them; the FMF header option for the XR650R, XR650L and DR650 is the PowerBomb.')
P('* **Blocked sources**: fmfracing.com, yoshimura-rd.com, biggunexhaust.com and msliders.com (Shopify) all returned HTTP 429. ThumperTalk sits behind a TollBit paywall for bots, and HUBB, carpimoto and RevZilla returned 403. Those facts come from search-result snippets (confidence `medium` or `low`).')
P('* **Audio**: I downloaded no sound files. Exhaust sound clips found were all on YouTube (Akrapovič XR650R), which is link only under the rules.')
P('')
P('## Saved source documents')
P('')
P('`research/sounds/raw/exhaust-docs/`: White Brothers E-Series manual (XR600R/XR650L, disc table and dyno), SuperTrapp 2012 dirt catalogue (IDS2 and 4 in part numbers and fitments), Two Brothers XR650R M-7 V.A.L.E. instructions, and text extracts of the ProCycle DR650 and XR650L exhaust listings. These are untrusted downloads, stored as data only.')
open(sys.argv[2], 'w').write('\n'.join(L) + '\n')
print('ok', len(L), 'lines')
