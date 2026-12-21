// ─────────────────────────────────────────────────────────────────────────────
// Thumper Garage — real technical data for the garage.
// Schema: see ARCHITECTURE.md ("Specs schema"). Owner: specs agent.
//
// Conventions
//  * Engine figures (power_hp / torque_nm) are CRANKSHAFT figures unless a note
//    says otherwise. power_kW = Nm · rpm / 9549. hp here = mechanical hp (1 hp = 0.7457 kW).
//  * torque_curve = full-throttle crank torque estimate [rpm, Nm], idle → limiter,
//    shaped from published peaks (and dyno charts where available). Its peak power
//    is within ~1 % of the published figure (checked with node, see bottom of file).
//  * Every value that is not directly published by the manufacturer / factory
//    service manual / a period spec database is listed in `estimated` (dot paths).
//  * Colours are approximate sRGB hex values picked from factory photos/paint names.
//  * Sides: "left"/"right" are the RIDER's left/right (left = −Z in scene space).
// ─────────────────────────────────────────────────────────────────────────────

import { apn6 } from './tomos-apn6.js';
import { a35 } from './tomos-a35.js';
import { sm610 } from './sm610.js';
import { sx125 } from './sx125.js';
import { vit401g1 } from './vit401g1.js';
import { fz6 } from './fz6.js';
import { vit401g2 } from './vit401g2.js';
import { f900xr } from './f900xr.js';

export const SPECS = {
  // ═══════════════════════════════════════════════════════════════════════════
  xr650r: {
    id: 'xr650r',
    name: 'Honda XR650R',
    maker: 'Honda',
    years: '2000–2007',
    variant: 'XR650R (RE01 frame), 2000–2007 off-road competition model — data from the Feb-2000 Honda factory service manual (ED/DK European types) with US 2005 press-sheet figures where noted. Kick start only, aluminium frame, liquid cooled.',
    engine: {
      type: 'Liquid-cooled 4-stroke single, SOHC 4-valve (conventional parallel-valve head, NOT RFVC), dry sump, gear-driven balancer',
      displacement_cc: 649,
      bore_mm: 100.0,
      stroke_mm: 82.6,
      compression: 10.0,
      valves: 4,
      valvetrain: 'SOHC, single chain-driven camshaft, rocker arms with screw/locknut adjusters (IN 0.15 / EX 0.20 mm), 4 valves; cable-operated manual decompressor (valve-lifter lever) for kick starting. Timing: IVO 15° BTDC, IVC 45° ABDC, EVO 45° BBDC, EVC 15° ATDC.',
      cooling: 'liquid',
      fuel_system: 'Carburettor',
      carb: 'Keihin PE78C piston-valve (round-slide) carburettor, 42 mm throttle bore per service manual (Honda US press sheets say "Keihin 40 mm piston-valve"); with accelerator pump. Main jet #175 (ED).',
      ignition: 'CDI (AC/flywheel-magneto fed), electronic advance: 6° BTDC @ 1,300 rpm → 31° BTDC @ 3,500 rpm; NGK BKR7E-11',
      starter: 'kick',
      power_hp: 61.2,
      power_rpm: 6750,
      torque_nm: 64,
      torque_rpm: 5500,
      idle_rpm: 1400,
      redline_rpm: 7500,
      limiter_rpm: 8000,
      conrod_mm: 140,
      cylinder_tilt_deg: 13,
      balancer: true,
      valve_lift_in_mm: 9.5,
      valve_lift_ex_mm: 9.0,
      oil_system: 'dry-sump',
      // Peak 64 Nm held flat 5500–6750 → 64·6750/9549 = 45.2 kW = 60.7 hp (published 61.2 hp / 45.4 kW crank, unrestricted).
      torque_curve: [
        [1400, 40], [2000, 47], [2500, 51.5], [3000, 55], [3500, 57.5], [4000, 59.5],
        [4500, 61.5], [5000, 63], [5500, 64], [6000, 64], [6500, 64], [6750, 64],
        [7000, 61.5], [7500, 56], [8000, 48],
      ],
      notes: 'Published 61.2 hp @ 6,750 / 64 Nm @ 5,500 are Honda crank figures for the unrestricted engine. US-spec bikes came with a restrictive airbox snorkel and muffler insert; a stock US 2006 bike measured ~45 hp at the rear wheel (~50 rwhp uncorked). Cylinder inclined 13° forward. Engine dry weight 40.9 kg.',
    },
    transmission: {
      gears: 5,
      primary_ratio: 1.651, // 71/43
      ratios: [3.083, 2.125, 1.666, 1.333, 1.115], // 37/12, 34/16, 30/18, 28/21, 29/26
      final_drive: { front: 14, rear: 48 },
      clutch: 'Wet multi-plate (6 friction discs), cable operated',
      chain: '#520 O-ring, 110 links (DID520VM / RK520KZO)',
      shift_pattern: '1-N-2-3-4-5, left foot',
    },
    chassis: {
      frame: 'Aluminium semi-double-cradle (twin-spar style) main frame with removable aluminium subframe; engine oil carried in the frame backbone/downtube (oil-in-frame, dipstick in the frame)',
      rake_deg: 27.5, // 27°32' (service manual); Honda US press: 27.8°
      trail_mm: 108, // service manual; Honda US press: 111 mm
      wheelbase_mm: 1485, // ED/DK; US press 58.3 in = 1481 mm
      seat_height_mm: 939,
      ground_clearance_mm: 305,
      dry_weight_kg: 131, // ED/DK (with lights); US 277 lb = 126 kg
      wet_weight_kg: 142, // curb, ED/DK
      fuel_l: 10.0, // incl. 4.5 L reserve (manual) — US press: 2.6 gal incl 0.5 gal reserve
      length_mm: 2255,
      width_mm: 825,
      height_mm: 1245,
      footpeg_height_mm: 411,
      top_speed_kmh: 160,
    },
    suspension: {
      front: { type: 'Kayaba 46 mm leading-axle cartridge fork (conventional, non-USD)', dia_mm: 46, travel_mm: 285, adjust: 'compression & rebound damping' },
      rear: { type: 'Pro-Link Kayaba single shock, nitrogen-charged piggyback reservoir, aluminium swingarm', travel_mm: 307, linkage: true, adjust: 'spring preload, compression & rebound damping' },
    },
    wheels: {
      front_tire: '80/100-21 (US); 3.00-21 51P IRC TR8 (ED)',
      rear_tire: '110/100-18 (US); 4.50-18 70P IRC TR8 (ED)',
      front_rim: '21 × 1.60 aluminium, spoked',
      rear_rim: '18 × 2.15 aluminium, spoked',
      spokes_front: 32,
      spokes_rear: 36,
    },
    brakes: {
      front: { type: 'Hydraulic single disc, twin-piston floating caliper (2 × 27 mm)', disc_mm: 240, pistons: 2 },
      rear: { type: 'Hydraulic single disc, single-piston caliper (27 mm)', disc_mm: 240, pistons: 1 },
    },
    electrical: {
      headlight: '12 V 35/35 W (ED/DK; US competition model has no lights)',
      battery: 'none (AC lighting, regulated 13.5–14.5 V)',
      generator_w: 100,
    },
    colors: [
      { name: 'Red (Extreme Red) — all years', primary: '#c8102e', secondary: '#f2f2ef', accent: '#151515', frame: '#b9bcbf', rims: '#c2c5c8', seat: '#7d1f22' },
      { name: 'Red with black "XR" tank graphic (2000–2002 style, as in reference photo)', primary: '#c5121f', secondary: '#f0f0ed', accent: '#0e0e0e', frame: '#b4b8bb', rims: '#c0c3c6', seat: '#6f2420' },
    ],
    sound: {
      notes: 'Big-bore high-compression (10:1) liquid-cooled single: deep, hard-edged “BRAAP” with strong pulses and audible mechanical clatter muted by the water jacket. Idle is a lumpy ~11.7 Hz thump (1,400 rpm); revs pick up quickly (light flywheel vs XR650L). Throttle-closed decel pops are common. Kick start: heavy compression, decompressor lever click, 1–3 kicks hot.',
      exhaust: 'single',
      muffler: 'Single port → single header down the RIGHT side of the cylinder → upswept aluminium-bodied silencer with spark arrester on the right, tucked under the side number plate; US version restricted by an insert/“plug”.',
      intake_notes: 'Large 42 mm round-slide Keihin: loud raspy intake honk under load through the airbox snorkel, accelerator-pump squirt on snap throttle.',
    },
    modelNotes: 'Lean race-bred desert enduro. FRAME: polished-silver aluminium twin-spar/semi-double cradle with a cast steering head, boxed aluminium side spars running down to the swingarm pivot, single round-section downtube splitting under the engine (frame carries the engine oil — dipstick cap on the frame backbone just behind the steering head); removable bolt-on aluminium subframe. ENGINE: silver/grey cast cases, cylinder inclined ~13° forward, natural-aluminium cylinder with water jacket (NO cooling fins), radiator hoses from the head to TWO radiators, one each side of the frame downtube, hidden behind large red radiator shrouds with black "XR" graphics. TANK: narrow red plastic tank (10 L), ≈ 520 mm long, low and between the shrouds, black cap at the centre. SEAT: long flat MX seat ≈ 900 mm long, red/maroon or black cover, running from tank-top to rear fender. SIDE PANELS: white number-plate side panels under the seat, both sides (the right one is cut around the silencer). EXHAUST: right side; header exits the head front-right, sweeps down and back over the right crankcase, then up along the right subframe into an aluminium oval silencer that ends just behind the rear axle at fender height. KICKSTARTER: RIGHT side (lever folds forward of the right footpeg). Gear-shift lever LEFT, rear brake pedal RIGHT, chain + sprockets LEFT, sidestand LEFT (bolt-on). FRONT: high-mounted red MX front fender under the bottom triple clamp; 46 mm conventional silver fork tubes with black plastic fork guards on the lower legs (no gaiters); front disc and twin-piston caliper on the LEFT, behind the left leg. Wheels: silver aluminium rims, 32-spoke front / 36-spoke rear, natural-aluminium hubs; rear disc on the RIGHT. HEADLIGHT (ED/DK & dual-sported bikes): small red plastic number-plate style headlight cowl with a rectangular headlight lens, low (≈ 1.0 m) in front of the bars; Renthal-style tapered bars; US model = plain race number plate. REAR: long red MX rear fender sweeping up, small taillight on the fender tip (ED). Footpegs: steel serrated folding MX pegs. Skid plate: aluminium (accessory, very common). Approx dims: tank top ≈ 0.98 m high, seat top 0.94 m, bars ≈ 1.18 m, overall length 2.25 m.',
    sources: [
      'https://www.cyclechaos.com/images/3/30/Honda_XR650R_service_manual.pdf',
      'https://hondanews.com/en-US/releases/release-830e7f8b6c3ae5cc542e50004c34c3f1-2005-honda-xr650r-specifications',
      'https://hondanews.com/en-US/powersports/releases/release-a7ce51a7682d3f2ab47fbb004c34c554-2004-honda-xr650r-specifications',
      'https://www.ultimatespecs.com/motorcycles-specs/honda/honda-xr-650-r-2001',
      'https://www.motorcyclespecs.co.za/model/Honda/honda_xr650r_04.html',
      'https://off-road.com/dirtbike/2000-honda-offroad-motorcycles-22438.html',
      'https://pulpmx.com/2024/05/01/maxxis-tires-classic-steel-194-2000-honda-xr650r/',
      'https://www.bikebound.com/bike-reviews/honda-xr650r/',
    ],
    estimated: [
      'engine.redline_rpm', 'engine.limiter_rpm', 'engine.conrod_mm', 'engine.valve_lift_in_mm', 'engine.valve_lift_ex_mm',
      'engine.torque_curve', 'chassis.top_speed_kmh', 'wheels.front_rim', 'wheels.rear_rim',
      'wheels.spokes_front', 'wheels.spokes_rear', // manual torque table lists 68 spokes total; 32/36 split is Honda practice
      'electrical.generator_w', 'colors', 'colors[1]',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  xr650l: {
    id: 'xr650l',
    name: 'Honda XR650L',
    maker: 'Honda',
    years: '1993–present',
    variant: 'XR650L current generation (2023–2025 US model, white with black rims) — mechanically essentially unchanged since 1993 (RFVC air-cooled, electric start only).',
    engine: {
      type: 'Air-cooled 4-stroke single, SOHC RFVC (Radial Four-Valve Combustion) 4-valve, dry sump with oil tank in the frame, 15° forward-inclined cylinder, gear-driven balancer',
      displacement_cc: 644,
      bore_mm: 100.0,
      stroke_mm: 82.0,
      compression: 8.3,
      valves: 4,
      valvetrain: 'RFVC: single chain-driven camshaft working 4 radially-arranged valves through rocker arms with sub-rockers (screw adjusters); two exhaust ports (twin header pipes), automatic + manual decompressor',
      cooling: 'air',
      fuel_system: 'Carburettor',
      carb: 'Keihin 42.5 mm diaphragm-type CV (constant velocity) carburettor (Honda spec sheet)',
      ignition: 'CD with electronic advance',
      starter: 'electric',
      power_hp: 43.6,
      power_rpm: 6000,
      torque_nm: 51.9,
      torque_rpm: 5000,
      idle_rpm: 1300,
      redline_rpm: 7000,
      limiter_rpm: 7500,
      conrod_mm: 140,
      cylinder_tilt_deg: 15,
      balancer: true,
      valve_lift_in_mm: 8.5,
      valve_lift_ex_mm: 8.0,
      oil_system: 'dry-sump',
      // 32.4 kW @ 6000 = 43.5 hp (published 43.6 hp crank claim).
      torque_curve: [
        [1300, 36], [2000, 41], [2500, 44], [3000, 46.5], [3500, 48.5], [4000, 50],
        [4500, 51.2], [5000, 51.9], [5500, 51.9], [6000, 51.7], [6500, 47], [7000, 42.5], [7500, 37],
      ],
      notes: 'Honda USA publishes no power figure. 43.6 hp @ 6,000 / 51.9 Nm @ 5,000 are crank claims from spec databases (European homologation era). Rear-wheel dyno of a 2023 bike: 34.1 hp @ 6,100 rpm and 31.4 lb-ft (42.6 Nm) @ 5,300 rpm (Cycle World / Dirt Rider) — the US emissions-tuned bike feels softer than the curve here.',
    },
    transmission: {
      gears: 5,
      primary_ratio: 2.029,
      ratios: [2.666, 1.647, 1.25, 1.0, 0.84],
      final_drive: { front: 15, rear: 45 },
      clutch: 'Wet multi-plate, cable operated',
      chain: '#520 O-ring sealed',
      shift_pattern: '1-N-2-3-4-5, left foot',
    },
    chassis: {
      frame: 'Steel semi-double cradle (single large downtube splitting into twin cradle rails under the engine), silver painted; downtube/backbone double as the dry-sump oil tank',
      rake_deg: 27.0,
      trail_mm: 102,
      wheelbase_mm: 1455,
      seat_height_mm: 940,
      ground_clearance_mm: 330,
      dry_weight_kg: 147,
      wet_weight_kg: 157, // curb, US, full tank
      fuel_l: 10.5, // incl. 2.3 L reserve
      length_mm: 2190,
      width_mm: 855,
      height_mm: 1245,
      top_speed_kmh: 150,
    },
    suspension: {
      front: { type: 'Showa 43 mm air-adjustable leading-axle cartridge fork (conventional), black gaiters', dia_mm: 43, travel_mm: 295, adjust: '16-position compression damping, air pressure' },
      rear: { type: 'Pro-Link Showa single shock with piggyback reservoir, aluminium box-section swingarm', travel_mm: 280, linkage: true, adjust: 'spring preload, 20-pos compression, 20-pos rebound' },
    },
    wheels: {
      front_tire: '3.00-21 (51P, tube)',
      rear_tire: '4.60-18 (63P, tube)',
      front_rim: '21 × 1.60 aluminium, black',
      rear_rim: '18 × 2.15 aluminium, black',
      spokes_front: 32,
      spokes_rear: 36,
    },
    brakes: {
      front: { type: 'Hydraulic single disc, twin-piston caliper', disc_mm: 256, pistons: 2 },
      rear: { type: 'Hydraulic single disc, single-piston caliper', disc_mm: 220, pistons: 1 },
    },
    electrical: {
      headlight: '12 V 60/55 W H4 halogen, rectangular lens in white number-plate cowl',
      battery: 'YTX9-BS 12 V 8 Ah',
      generator_w: 220,
    },
    colors: [
      { name: 'White (2024–present: red & blue tank stripes, black rims)', primary: '#f1f1ee', secondary: '#c8102e', accent: '#1d3c96', frame: '#a9adb1', rims: '#1b1b1b', seat: '#141414' },
      { name: 'White (2023: red & black graphics, black rims)', primary: '#f1f1ee', secondary: '#c8102e', accent: '#121212', frame: '#a9adb1', rims: '#1b1b1b', seat: '#141414' },
      { name: 'White (≈2009–2022: red/black "XR" graphics, silver rims — reference photos)', primary: '#f0f0ec', secondary: '#c41a24', accent: '#141414', frame: '#a9adb1', rims: '#bfc3c7', seat: '#161616' },
      { name: 'Red (1990s–2000s: red tank, shrouds, fender & cowl, white side panels, silver rims — reference photo 1, with handguards, rack & tail bag)', primary: '#c8102e', secondary: '#f1f1ee', accent: '#141414', frame: '#a9adb1', rims: '#bfc3c7', seat: '#4a2a24', panels: '#f1f1ee', accessories: true },
    ],
    sound: {
      notes: 'Low-compression (8.3:1) air-cooled RFVC: soft, deep, “potato-potato” thud at idle (≈10.8 Hz firing at 1,300 rpm), strongly muffled by the EPA silencer; audible valvetrain tick, fin ring and cam-chain whirr because there is no water jacket. Heavy flywheel → slow, lazy revs. Electric starter whine + decompressor-assisted cranking, catches after 1–2 s.',
      exhaust: 'single',
      muffler: 'RFVC twin exhaust ports → two short header pipes that merge (2-into-1) in front of/right of the cylinder → single pipe along the RIGHT side → large upswept black/silver silencer on the right, under the side panel, with heat shield; spark arrester.',
      intake_notes: 'Muted CV-carb intake (diaphragm slide + quiet airbox) — mild intake hum on load, no rasp.',
    },
    modelNotes: 'Tall, slim dual-sport. FRAME: silver (Accurate Silver Metallic NH146M) steel semi-double cradle, big single round downtube from the steering head (part of the oil tank — oil filler/dipstick cap at the top of the frame behind the headstock), splitting into two rails under the engine; bolt-on steel subframe; aluminium Pro-Link swingarm. ENGINE: air-cooled with deep horizontal fins, silver-grey cases, cylinder tilted ~15° forward; RFVC head has TWO exhaust ports at the front with two chromed/black header pipes that join below the head; oil lines (steel) run from the frame downtube to the crankcase. Small black alternator cover LEFT, clutch cover RIGHT. No kickstarter (electric only). TANK: white plastic, ≈ 560 mm long, sits high between white radiator-style SHROUDS (air-cooled, shrouds only), red/blue or red/black stripes and "XR" logo. SEAT: long flat black dual-sport seat ≈ 870 mm long. SIDE PANELS: white, with "XR650L" decal; black tool bag behind/under the left side. EXHAUST: right side, upswept silencer high on the right, ending near the rear fender. FRONT: high white front fender on the lower triple clamp; black fork gaiters on 43 mm conventional fork; front disc + caliper on the LEFT; small white headlight cowl/number-plate with rectangular headlight at ≈ 1.05 m; small speedometer (to 85 mph/140 km/h) with indicator console; mirrors on stalks. REAR: long white rear fender with taillight & licence-plate bracket, orange turn signals front and rear, passenger pegs. Chain LEFT, gear-shift LEFT, rear brake pedal RIGHT, sidestand LEFT. Footpegs: rubber-topped steel serrated pegs. Wheels: black aluminium rims (current) with silver spokes, natural-aluminium hubs; rear disc on the RIGHT. Seat top 0.94 m, bars ≈ 1.20 m.',
    sources: [
      'https://hondanews.com/en-US/powersports/releases/2024-honda-xr650l-specifications',
      'https://hondanews.com/en-US/powersports/releases/release-8952349198b42b1ae9f70e004c34bea3-2008-honda-xr650l-specifications',
      'https://www.bike-parts.fr/thumbs/pdf_url/img/owner_manuals/owner_XR650LC_EN/2500_2500/0114.pdf',
      'https://www.dirtrider.com/tests/honda-xr650l-dyno-test-2023',
      'https://www.cycleworld.com/bikes/honda-xr650l-first-look/',
      'https://motorcyclespecs.co.za/model/Honda/honda_xr650l_15.html',
      'https://www.revzilla.com/oem/honda/2002-honda-xr650l/frame',
      'https://motorcyclistonline.com/news/honda-xr650l-dual-sport-preview',
    ],
    estimated: [
      'engine.power_hp', 'engine.power_rpm', 'engine.torque_nm', 'engine.torque_rpm', // spec-database crank claims, not Honda USA
      'engine.idle_rpm', 'engine.redline_rpm', 'engine.limiter_rpm', 'engine.conrod_mm',
      'engine.valve_lift_in_mm', 'engine.valve_lift_ex_mm', 'engine.torque_curve',
      'chassis.dry_weight_kg', 'chassis.top_speed_kmh', 'wheels.front_rim', 'wheels.rear_rim',
      'wheels.spokes_front', 'wheels.spokes_rear', 'electrical.generator_w', 'electrical.headlight',
      'colors', 'colors[2]',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  xt600: {
    id: 'xt600',
    name: 'Yamaha XT600',
    maker: 'Yamaha',
    years: '1987–1989 (2KF); XT600 family 1984–2003',
    variant: 'XT600 type 2KF (full-power 33 kW European model, 1987–89; 2NF = same bike restricted to 20 kW). Reference photos: UK "F" registration (Aug-1988 → Jul-1989), white/red with red frame, gold rims, red seat, round headlight in small fairing, rear DISC brake, 18-inch rear → 2KF. Kick start ONLY (electric start arrived with the 1990 XT600E 3TB).',
    engine: {
      type: 'Air-cooled 4-stroke single, SOHC 4-valve, dry sump (oil tank in the frame), gear-driven balancer',
      displacement_cc: 595,
      bore_mm: 95.0,
      stroke_mm: 84.0,
      compression: 8.5,
      valves: 4,
      valvetrain: 'SOHC, chain-driven single camshaft, 4 valves via forked rocker arms with screw adjusters; twin intake ports fed separately by the dual-stage carburettor (YDIS); twin exhaust ports; manual decompressor lever on the left bar',
      cooling: 'air',
      fuel_system: 'Carburettor (YDIS — Yamaha Dual Intake System)',
      carb: 'Teikei Y27PV dual-stage “register” carburettor: 27 mm primary slide-throttle barrel + 27 mm vacuum-operated (CV) secondary barrel that opens from ~½ throttle; one barrel per intake port',
      ignition: 'CDI (flywheel magneto)',
      starter: 'kick',
      power_hp: 44.4, // 45 PS = 33.1 kW
      power_rpm: 6500,
      torque_nm: 50,
      torque_rpm: 5500,
      idle_rpm: 1300,
      redline_rpm: 7000,
      limiter_rpm: 7500,
      conrod_mm: 146,
      cylinder_tilt_deg: 10,
      balancer: true,
      valve_lift_in_mm: 8.4,
      valve_lift_ex_mm: 8.2,
      oil_system: 'dry-sump',
      // 48.6·6500/9549 = 33.1 kW = 44.4 hp (published 45 PS / 33.1 kW crank).
      torque_curve: [
        [1300, 33], [2000, 37.5], [2500, 40.5], [3000, 43], [3500, 45], [4000, 46.8],
        [4500, 48.3], [5000, 49.4], [5500, 50], [6000, 49.8], [6500, 48.6], [7000, 44.5], [7500, 38],
      ],
      notes: 'Published: 45 PS (33.1 kW) @ 6,500 and 50 Nm @ 5,500 (Motorrad datasheet); moto-data lists 46 hp/34 kW @ 6,500 & 51 Nm @ 5,750, rear-wheel 38 hp @ 6,000. Tach redline 7,000 rpm. Ratios below are from the same engine family (Yamaha TT600R service data) — no 2KF manual page was reachable; they reproduce the tested 164 km/h top speed with 15/45 sprockets.',
    },
    transmission: {
      gears: 5,
      primary_ratio: 2.088, // 71/34
      ratios: [2.583, 1.588, 1.2, 0.955, 0.792],
      final_drive: { front: 15, rear: 45 },
      clutch: 'Wet multi-plate, cable operated',
      chain: '#520 (DID 520)',
      shift_pattern: '1-N-2-3-4-5, left foot',
      notes: 'Ratios from Yamaha TT600R service data (same 95×84 SOHC engine family) used as proxy; 15/45 sprockets per owner reports for a 1988 XT600; overall top gear 4.96:1 → 164 km/h @ 6,500 rpm matches the period test.',
    },
    chassis: {
      frame: 'Steel tube single-downtube semi-double cradle (downtube splits into twin cradle rails under the engine), large-diameter backbone/downtube serving as the dry-sump oil tank, painted red; extruded aluminium box-section swingarm',
      rake_deg: 28, // steering-head angle 62°
      trail_mm: 109,
      wheelbase_mm: 1440,
      seat_height_mm: 885,
      ground_clearance_mm: 265,
      dry_weight_kg: 140,
      wet_weight_kg: 154,
      fuel_l: 13.0, // incl. 2.5 L reserve
      length_mm: 2210,
      width_mm: 845,
      height_mm: 1230,
      top_speed_kmh: 164,
    },
    suspension: {
      front: { type: '41 mm conventional telescopic fork, aluminium lower legs, rubber gaiters', dia_mm: 41, travel_mm: 255, adjust: 'none (air valve caps on some markets)' },
      rear: { type: 'Monocross single shock with progressive linkage, aluminium swingarm', travel_mm: 235, linkage: true, adjust: 'spring preload (rebound on some)' },
    },
    wheels: {
      front_tire: '3.00-21 (51P)',
      rear_tire: '4.60-18 (63P)',
      front_rim: '21 × 1.60 aluminium, gold anodised',
      rear_rim: '18 × 2.15 aluminium, gold anodised',
      spokes_front: 36,
      spokes_rear: 36,
    },
    brakes: {
      front: { type: 'Hydraulic single disc, single-piston sliding caliper, red plastic disc guard', disc_mm: 267, pistons: 1 },
      rear: { type: 'Hydraulic single drilled disc, single-piston caliper', disc_mm: 220, pistons: 1 },
    },
    electrical: {
      headlight: '12 V 60/55 W H4, round 7-inch-class headlight in a small handlebar-height fairing/number-board cowl',
      battery: '12 V 5 Ah (lights/indicators only, kick start)',
      generator_w: 200,
    },
    colors: [
      { name: 'Competition White / Vivid Red (1988–89, reference photos)', primary: '#f3f2ed', secondary: '#d3202b', accent: '#141414', frame: '#c81d27', rims: '#c9a24c', seat: '#c71f29' },
      { name: 'White / Yamaha Blue (2KF/2NF alternative scheme)', primary: '#f3f2ed', secondary: '#1b4fa8', accent: '#d3202b', frame: '#1f4fa6', rims: '#c9a24c', seat: '#1d3f8f' },
    ],
    sound: {
      notes: 'Classic long-stroke (84 mm) air-cooled Yamaha thumper: slow, heavy idle beat (~10.8 Hz at 1,300 rpm) with a tappety SOHC top end and noticeable piston slap/ring when cold; mid-range “thud-thud” turns into a hard bark once the secondary carb barrel opens past half throttle. Kick start with decompressor: lever clack, compression “whoomph”.',
      exhaust: 'single',
      muffler: 'Twin exhaust ports → two short header pipes joining (2-into-1) under the front of the cylinder → single pipe sweeping down and back along the RIGHT side → upswept aluminium/silver-bodied silencer with black end cap, high on the right under the side panel/seat.',
      intake_notes: 'Dual-stage Teikei: soft hiss at small openings (primary only), distinct deeper intake roar and stronger pulse when the CV secondary opens.',
    },
    modelNotes: 'Late-80s Paris-Dakar-styled trail bike. FRAME: glossy RED steel tube frame — single large-diameter downtube from the headstock (doubles as oil tank; oil filler & dipstick on the frame top just behind the steering head) splitting into twin cradle rails under the engine, red rear subframe; red engine bash-plate/cradle guard under the crankcase (red tubular + plate). Swingarm: polished/silver extruded aluminium with red "MONOCROSS" decal on both sides. ENGINE: air-cooled, natural-aluminium finned cylinder and head nearly upright (~10° forward), silver-grey cases; dual-stage carb behind the cylinder feeding the twin intake ports. TANK: large white tank ≈ 600 mm long with big red "XT" logo (outlined) on the side, angular front that blends into red front cowl panels; red "radiator-scoop"-style plastic tank panels/knee covers (red) on the lower tank sides. SEAT: one-piece RED seat ≈ 800 mm long, flat, rising slightly to the rear, white "YAMAHA" on the red rear section; black rear luggage rack with grab handle. SIDE PANELS: white with red outline stripe and "600" + "Ténéré-style" graphics, under the seat. TAIL: white tail section with red stripe, rectangular red taillight, orange indicators on stalks, UK plate hanging low. EXHAUST: right side, silver silencer high under the seat. FRONT: small white headlight fairing / number-board cowl with tiny clear screen holding a ROUND headlight (≈ 1.05 m high), orange indicators each side, Renthal-style bars with black handguards; HIGH white front fender (mounted on the lower triple clamp) with long downward beak; black rubber FORK GAITERS on 41 mm silver fork; front disc on the LEFT behind a RED plastic disc guard, caliper behind the left leg. WHEELS: GOLD anodised aluminium rims, dark/black spokes (as in reference photos), silver hubs, 21" front / 18" rear; rear drilled disc on the RIGHT with caliper on top. Kickstarter RIGHT, gear-shift LEFT, rear brake pedal RIGHT, chain LEFT with chain guard, sidestand LEFT. Footpegs: steel serrated with removable rubbers. Seat top 0.885 m, tank top ≈ 1.02 m.',
    sources: [
      'https://www.moto-data.net/yamaha/xt-600-1988-1989',
      'https://www.motorcyclespecs.co.za/model/yamaha/yamaha_xt600%2088.htm',
      'https://www.motorradundreisen.de/motorraddatenbank/yamaha/xt-600-2kf-26298.html',
      'https://en.wikipedia.org/wiki/Yamaha_XT_600',
      'https://www.ultimatespecs.com/motorcycles-specs/yamaha/yamaha-xt-600-2kf-1988',
      'https://ridermagazine.com/retrospective-yamaha-xt600-1984-1989/',
      'https://www.horizonsunlimited.com/hubb/yamaha-tech/xt600-model-codes-71714',
      'https://www.manualslib.com/manual/817726/Yamaha-Tt600r.html?page=21',
      'https://jtsprockets.com/catalogue/model/s3344',
    ],
    estimated: [
      'engine.idle_rpm', 'engine.limiter_rpm', 'engine.conrod_mm', 'engine.cylinder_tilt_deg',
      'engine.valve_lift_in_mm', 'engine.valve_lift_ex_mm', 'engine.torque_curve',
      'transmission.primary_ratio', 'transmission.ratios', 'transmission.final_drive', 'transmission.chain',
      'chassis.wet_weight_kg', 'suspension.front.adjust', 'suspension.rear.adjust',
      'wheels.front_rim', 'wheels.rear_rim', 'wheels.spokes_front', 'wheels.spokes_rear',
      'electrical.headlight', 'electrical.battery', 'electrical.generator_w', 'colors', 'colors[1]',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  dr650se: {
    id: 'dr650se',
    name: 'Suzuki DR650SE',
    maker: 'Suzuki',
    years: '1996–present',
    variant: 'DR650SE/DR650S current generation (2025–2027 model years; sold as DR650S in the US/Canada, DR650SE elsewhere). Carburetted, electric start only. Differences vs the 1996 original: mostly colours/graphics; 2000s revisions to carb tuning, 2014+ lighter-action clutch, 13 L US tank (12 L CA/global), 166 kg curb. Mechanicals per 1996–2009 shop manual remain current.',
    engine: {
      type: 'Air/oil-cooled (SACS) 4-stroke single, SOHC 4-valve, wet sump with external oil cooler, gear-driven balancer, automatic decompressor',
      displacement_cc: 644,
      bore_mm: 100.0,
      stroke_mm: 82.0,
      compression: 9.5,
      valves: 4,
      valvetrain: 'SOHC, chain-driven camshaft, 4 valves via rocker arms with screw/locknut adjusters (IN 0.08–0.13 / EX 0.17–0.22 mm); single exhaust port; automatic decompression on the exhaust cam',
      cooling: 'air-oil',
      fuel_system: 'Carburettor',
      carb: 'Mikuni BST40 constant-velocity (40 mm), single, with throttle-position sensor',
      ignition: 'Digital CDI, 10° BTDC @ 1,500 rpm; NGK DR8EA',
      starter: 'electric',
      power_hp: 43,
      power_rpm: 6400,
      torque_nm: 54,
      torque_rpm: 4600,
      idle_rpm: 1500,
      redline_rpm: 7500,
      limiter_rpm: 7800,
      conrod_mm: 140,
      cylinder_tilt_deg: 10,
      balancer: true,
      valve_lift_in_mm: 8.6,
      valve_lift_ex_mm: 8.0,
      oil_system: 'wet-sump',
      // 47.8·6400/9549 = 32.0 kW = 43.0 hp (published 43 hp / 32 kW crank).
      torque_curve: [
        [1500, 40], [2000, 43.5], [2500, 46.5], [3000, 49], [3500, 51.2], [4000, 52.9],
        [4600, 54], [5000, 53.6], [5500, 52.3], [6000, 50.2], [6400, 47.8], [7000, 42.5], [7500, 37], [7800, 33],
      ],
      notes: 'Crank claims: 43 hp (32 kW) @ 6,400 and 54 Nm @ 4,600 (spec databases; moto-data rear-wheel 37.4 hp @ 6,500). Suzuki no longer publishes power. Idle spec 1,400–1,600 rpm. SACS = oil jets cooling the piston/head + front-mounted oil cooler.',
    },
    transmission: {
      gears: 5,
      primary_ratio: 2.178, // 61/28
      ratios: [2.416, 1.625, 1.238, 1.0, 0.826], // 29/12, 26/16, 26/21, 21/21, 19/23
      final_drive: { front: 15, rear: 42 }, // USA/Canada (E03/E28/E33); other markets 15/41
      clutch: 'Wet multi-plate, cable operated',
      chain: 'DID 525V9 O-ring, 110 links',
      shift_pattern: '1-N-2-3-4-5, left foot',
    },
    chassis: {
      frame: 'Steel semi-double cradle (single downtube splitting into twin cradle rails), black; bolt-on rear subframe; aluminium swingarm',
      rake_deg: 28.5, // 28°30'
      trail_mm: 111,
      wheelbase_mm: 1490,
      seat_height_mm: 885, // 845 with Suzuki lowering kit
      ground_clearance_mm: 265,
      dry_weight_kg: 147,
      wet_weight_kg: 166,
      fuel_l: 13.0, // US; 12.0 L California / global
      length_mm: 2255,
      width_mm: 865,
      height_mm: 1195,
      top_speed_kmh: 160,
    },
    suspension: {
      front: { type: '43 mm conventional telescopic fork, coil spring, oil damped, gold-coloured lower legs, black gaiters', dia_mm: 43, travel_mm: 260, adjust: 'spring preload (via cap spacers); otherwise non-adjustable damper-rod type' },
      rear: { type: 'Link-type single shock, coil spring, gas/oil damped, aluminium swingarm', travel_mm: 260, linkage: true, adjust: 'spring preload (threaded collar), compression damping' },
    },
    wheels: {
      front_tire: '90/90-21 M/C 54S, tube type',
      rear_tire: '120/90-17 M/C 64S, tube type',
      front_rim: '21 × 1.60 aluminium, silver, stainless spokes',
      rear_rim: '17 × 2.15 aluminium, silver, stainless spokes',
      spokes_front: 36,
      spokes_rear: 36,
    },
    brakes: {
      front: { type: 'Hydraulic single floating disc, twin-piston sliding caliper', disc_mm: 290, pistons: 2 },
      rear: { type: 'Hydraulic single disc, twin-piston caliper (per Suzuki)', disc_mm: 240, pistons: 2 },
    },
    electrical: {
      headlight: '12 V 60/55 W H4 halogen, rectangular, in black number-plate cowl',
      battery: '12 V 8 Ah (YTX9-BS class)',
      generator_w: 200,
    },
    colors: [
      { name: 'Solid Black & Iron Gray (2025–26)', primary: '#141414', secondary: '#5b5f63', accent: '#8d9196', frame: '#1a1a1a', rims: '#c4c7ca', seat: '#121212' },
      { name: 'Black with red/grey tank graphic (reference photo 1, ≈2021–23)', primary: '#131313', secondary: '#c2272d', accent: '#7a7e83', frame: '#1a1a1a', rims: '#c4c7ca', seat: '#121212' },
      { name: 'Black with orange graphic (reference photo 2, suzuki.ca)', primary: '#141414', secondary: '#e06a1b', accent: '#5e6266', frame: '#1a1a1a', rims: '#c4c7ca', seat: '#121212' },
      { name: 'Pearl black with blue "S" graphic (reference photo 3, ≈2009–10)', primary: '#16181c', secondary: '#2a56c6', accent: '#9aa0a8', frame: '#1c1c1c', rims: '#c4c7ca', seat: '#141414' },
      { name: 'Solid Special White No.2 (2025–26)', primary: '#f2f2ef', secondary: '#1b4fb0', accent: '#d42a2a', frame: '#1a1a1a', rims: '#c4c7ca', seat: '#121212' },
      { name: 'Champion Yellow No.2 / Solid Black (2027)', primary: '#f3c300', secondary: '#141414', accent: '#1f4fa6', frame: '#1a1a1a', rims: '#c4c7ca', seat: '#121212' },
    ],
    sound: {
      notes: 'Mid-compression (9.5:1) air/oil-cooled single: rounder, smoother and more muted than the Hondas at idle (~12.5 Hz at 1,500 rpm, higher idle), gear-driven balancer keeps mechanical noise low; mid-range “thump” with a slightly hollow tone from the stainless system, tops out early. Auto-decompressor + electric starter: quick, light cranking whirr then catch.',
      exhaust: 'single',
      muffler: 'Single exhaust port → bronze/gold heat-tinted stainless header exiting the front of the head, curving down and right in front of the crankcase, back along the RIGHT side under the frame rail → long silver/aluminium-finish oval silencer with black end cap, upswept along the right subframe.',
      intake_notes: 'BST40 CV carb behind a large airbox under the seat: muted intake hum; a faint induction “honk” at full throttle.',
    },
    modelNotes: 'Simple, low-slung (for its class) dual-sport. FRAME: BLACK steel semi-double cradle, single round downtube splitting under the engine; bolt-on black subframe; silver aluminium swingarm with chain slider. Wet sump, so NO oil-in-frame; a small finned OIL COOLER sits on the left/front of the frame (behind the left shroud) with lines to the head. ENGINE: silver/grey cases, finned cylinder & head (silver with black accents, near-upright ~10°), large round generator cover on the LEFT, clutch cover on the RIGHT. TANK: black, ≈ 560 mm long, with black side shrouds carrying the model graphic (red/grey, orange or blue per scheme) and a small "DR" logo; fuel cap at the front-centre. SEAT: long flat black seat ≈ 860 mm, "SUZUKI" white lettering on the black side panels below; passenger grab rails each side. EXHAUST: right side as above, silencer under the right side panel ending just past the rear fender tip. FRONT: black headlight cowl (number-board style, small smoked visor) with rectangular H4 headlight ≈ 1.05 m high, orange indicators; mirrors on tall stalks; HIGH black front fender on the lower triple clamp; black fork gaiters over chrome tubes, GOLD-coloured fork lower legs; 290 mm front disc with caliper on the LEFT (rear of left leg). REAR: black plastic rear fender with taillight & plate hanger, orange indicators; 240 mm rear disc on the RIGHT. WHEELS: silver aluminium rims, stainless spokes, silver hubs, 21"/17". No kickstarter. Chain LEFT, gear-shift LEFT, rear brake pedal RIGHT, sidestand LEFT. Footpegs: aluminium-style serrated pegs with rubbers. Seat top 0.885 m, bars ≈ 1.15 m.',
    sources: [
      'https://en.enduro.team/images/a/aa/SuzukiDr650se96-09ShopManual.pdf',
      'https://suzukicycles.com/dualsport/2025/dr650s',
      'http://www.globalsuzuki.com/motorcycle/smgs/products/2024dr650se/',
      'http://www.globalsuzuki.com/motorcycle/smgs/products/2027dr650se/',
      'https://www.moto-data.net/suzuki/dr-650se-2011-2012/m:amp',
      'https://www.totalmotorcycle.com/motorcyclespecshandbook/suzuki/1997-suzuki-DR650SE.htm',
      'https://www.ultimatespecs.com/motorcycles-specs/suzuki/suzuki-dr-650-se-2022',
      'https://www.gearpatrol.com/?p=1058455',
    ],
    estimated: [
      'engine.power_hp', 'engine.power_rpm', 'engine.torque_nm', 'engine.torque_rpm', // database figures, not current Suzuki
      'engine.redline_rpm', 'engine.limiter_rpm', 'engine.conrod_mm', 'engine.cylinder_tilt_deg',
      'engine.valve_lift_in_mm', 'engine.valve_lift_ex_mm', 'engine.torque_curve',
      'suspension.front.adjust', 'chassis.top_speed_kmh', 'wheels.front_rim', 'wheels.rear_rim',
      'wheels.spokes_front', 'wheels.spokes_rear', 'electrical.battery', 'electrical.generator_w', 'colors',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  nx650: {
    id: 'nx650',
    name: 'Honda NX650 Dominator',
    maker: 'Honda',
    years: '1988–2002 (RD02 1988–1994, RD08 1995–2002)',
    variant: 'NX650J/K Dominator, frame RD02, 1988–89 European model in white/blue (blue frame, gold rims, blue seat) — RFVC twin-exhaust-port engine with TWIN silencers, electric start only, rear disc brake (US NX650 had a rear drum).',
    engine: {
      type: 'Air-cooled 4-stroke single, SOHC RFVC 4-valve, dry sump with oil in the frame, gear-driven balancer',
      displacement_cc: 644,
      bore_mm: 100.0,
      stroke_mm: 82.0,
      compression: 8.3,
      valves: 4,
      valvetrain: 'RFVC: single chain-driven camshaft, rocker arms + sub-rockers operating 4 radially arranged valves; TWO exhaust ports feeding a 2-into-2 exhaust; automatic decompressor',
      cooling: 'air',
      fuel_system: 'Carburettor',
      carb: 'Keihin 40 mm CV (constant velocity, diaphragm slide), single',
      ignition: 'Digital CDI; NGK DPR8EA-9',
      starter: 'electric',
      power_hp: 44,
      power_rpm: 6000,
      torque_nm: 53,
      torque_rpm: 5000,
      idle_rpm: 1300,
      redline_rpm: 7000,
      limiter_rpm: 7500,
      conrod_mm: 140,
      cylinder_tilt_deg: 15,
      balancer: true,
      valve_lift_in_mm: 8.5,
      valve_lift_ex_mm: 8.0,
      oil_system: 'dry-sump',
      // 52·6000/9549 = 32.7 kW = 43.8 hp (published 44 hp / 32 kW crank).
      torque_curve: [
        [1300, 37], [2000, 42], [2500, 45], [3000, 47.5], [3500, 49.5], [4000, 51.2],
        [4500, 52.4], [5000, 53], [5500, 52.7], [6000, 52], [6500, 47.5], [7000, 41.5], [7500, 35],
      ],
      notes: 'Published (crank): 32 kW / 44 hp @ 6,000 and 53 Nm @ 5,000 (Wikipedia, motorcyclespecs; other sources 45 hp / 56.9 Nm). Same 100×82 RFVC bottom-end family as the later XR650L, tuned with a CV carb. No kickstarter: electric start only.',
    },
    transmission: {
      gears: 5,
      primary_ratio: 2.029,
      ratios: [2.666, 1.857, 1.25, 1.0, 0.8],
      final_drive: { front: 15, rear: 45 },
      clutch: 'Wet multi-plate, cable operated',
      chain: '#520 O-ring',
      shift_pattern: '1-N-2-3-4-5, left foot',
      notes: 'Primary/1st/3rd/4th assumed equal to the XR650L (shared RFVC gearbox family, XR650L owner-manual data); NX 2nd and 5th are known to differ (XR owners swap in NX 2nd/5th gears) — values estimated. Sprockets 15/45 per JT catalogue for NX650J RD02.',
    },
    chassis: {
      frame: 'Steel semi-double cradle (single large downtube = oil tank, twin rails under the engine), painted blue on the early white/blue model; aluminium Pro-Link swingarm',
      rake_deg: 28.5,
      trail_mm: 115,
      wheelbase_mm: 1435,
      seat_height_mm: 870,
      ground_clearance_mm: 250,
      dry_weight_kg: 152,
      wet_weight_kg: 168,
      fuel_l: 13.0, // incl. 2.5 L reserve
      length_mm: 2195,
      width_mm: 890,
      height_mm: 1220,
      top_speed_kmh: 160,
    },
    suspension: {
      front: { type: '41 mm leading-axle conventional fork, gaiters, fork brace moulded into the front fender', dia_mm: 41, travel_mm: 220, adjust: 'none' },
      rear: { type: 'Pro-Link single shock, aluminium swingarm', travel_mm: 195, linkage: true, adjust: 'spring preload' },
    },
    wheels: {
      front_tire: '90/90-21 54S',
      rear_tire: '120/90-17 64S',
      front_rim: '21 × 1.60 aluminium, gold anodised',
      rear_rim: '17 × 2.50 aluminium, gold anodised',
      spokes_front: 36,
      spokes_rear: 36,
    },
    brakes: {
      front: { type: 'Hydraulic single disc, twin-piston caliper', disc_mm: 256, pistons: 2 },
      rear: { type: 'Hydraulic single disc, single-piston caliper (European); US model: 130 mm drum', disc_mm: 220, pistons: 1 },
    },
    electrical: {
      headlight: '12 V 60/55 W H4, square-ish headlight in frame-mounted half fairing with short screen',
      battery: '12 V 12 Ah',
      generator_w: 230,
    },
    colors: [
      { name: 'Ross White / Shasta Blue (1988–89 RD02, reference photo 1)', primary: '#f2f2ef', secondary: '#2343b0', accent: '#e3b33a', frame: '#2445ad', rims: '#c49b47', seat: '#2a49b8' },
      { name: 'White / Teal-green with pink-orange stripes (≈1990–92 RD02, reference photo 2)', primary: '#f2f2ef', secondary: '#3a9db0', accent: '#e8622e', frame: '#3f9fb2', rims: '#c49b47', seat: '#3a9db0' },
      { name: 'Black with gold "Dominator" script (RD08 ≈1996–2002, reference photo 3)', primary: '#121212', secondary: '#2a2a2a', accent: '#d6a83c', frame: '#b5b8bb', rims: '#c3c6c9', seat: '#111111' },
    ],
    sound: {
      notes: 'Same soft 8.3:1 RFVC thump as the XR650L but split into TWO silencers: a broader, more mellow, slightly “stereo” bass note with a hollow, chuffing quality; heavy flywheel, lazy revs, ~10.8 Hz idle beat at 1,300 rpm. Electric start only (starter whine, decompressor-assisted). Cooling-fin ring and cam-chain whirr audible at idle.',
      exhaust: 'dual',
      muffler: 'Two exhaust ports → two separate chromed/black header pipes (2-into-2) exiting the front of the head, running down the RIGHT side, then splitting LEFT and RIGHT behind the engine to TWO short black upswept “shotgun” silencers with chrome/gold end caps, one on each side under the seat / along the rear fender (each roughly half the volume of a single silencer).',
      intake_notes: 'Keihin CV with a large airbox: very muted intake; mild hum under load.',
    },
    modelNotes: 'Road-biased Paris-Dakar-look single with a small frame-mounted fairing. FRAME (early RD02): BLUE steel semi-double cradle with a large single downtube (oil tank; filler cap on the frame behind the headstock), twin rails under the engine, blue subframe; silver aluminium swingarm with "PRO-LINK" decal. ENGINE: silver/grey finned RFVC air-cooled engine with dark perforated heat shield over the twin header pipes on the right front; alloy SKID PLATE with drilled holes under the crankcase; small black/blue engine side covers. TANK: big white 13 L tank ≈ 620 mm long with integral wide flanks (fairing-like side panels) carrying yellow-gold "Dominator" script and a short blue stripe; front of the tank flows into the fairing. SEAT: long BLUE one-piece seat ≈ 830 mm with white "HONDA" letters on the rear section; black alloy rear rack with grab handle. SIDE PANELS: white panels under the seat with black vent slot. FAIRING: small white frame-mounted half fairing (cockpit nose) with a short smoked/blue-tinted screen, single square/rectangular headlight ≈ 1.0 m high, orange indicators on the fairing flanks, mirrors on stalks. EXHAUST: TWIN black upswept silencers, one each side under the seat tail (bronze/gold end caps). FRONT: HIGH white front fender (with moulded fork brace) on the lower triple clamp — fender mounted low-ish on the fork brace; BLUE fork gaiters on 41 mm fork; front disc + twin-piston caliper on the LEFT. REAR: white rear fender/tail with rectangular taillight, black plate hanger, orange indicators; rear disc on the RIGHT. WHEELS: GOLD aluminium rims, silver spokes, silver hubs, 21"/17". No kickstarter. Chain LEFT, gear-shift LEFT, rear brake pedal RIGHT, sidestand LEFT (plus centre stand option). Footpegs: rubber-covered (removable to reveal serrated steel). Seat top 0.87 m, screen top ≈ 1.30 m.',
    sources: [
      'https://en.wikipedia.org/wiki/Honda_NX650_Dominator',
      'https://www.motorcyclespecs.co.za/model/Honda/honda_nx650_dominator_89.html',
      'https://www.ultimatespecs.com/motorcycles-specs/honda/honda-nx-650-dominator-1988',
      'https://www.cyclechaos.com/wiki/Nx650',
      'https://www.motorradundreisen.de/motorraddatenbank/honda/nx-650-dominator-leistungsreduziert-12718.html',
      'https://www.jtsprockets.com/catalogue/model/s622',
      'https://www.bike-parts.fr/thumbs/pdf_url/img/owner_manuals/owner_XR650LC_EN/2500_2500/0114.pdf',
    ],
    estimated: [
      'engine.idle_rpm', 'engine.redline_rpm', 'engine.limiter_rpm', 'engine.conrod_mm', 'engine.cylinder_tilt_deg',
      'engine.valve_lift_in_mm', 'engine.valve_lift_ex_mm', 'engine.torque_curve',
      'transmission.primary_ratio', 'transmission.ratios', // XR650L ratios with taller NX 2nd/5th (owners swap NX 2nd/5th into XRs)
      'chassis.length_mm', 'chassis.width_mm', 'chassis.height_mm',
      'wheels.front_rim', 'wheels.rear_rim', 'wheels.spokes_front', 'wheels.spokes_rear',
      'electrical.headlight', 'electrical.battery', 'electrical.generator_w', 'colors',
    ],
  },
  tomos_apn6: apn6,
  tomos_a35: a35,
  sm610,
  sx125,
  vit401g1,
  fz6,
  vit401g2,
  f900xr,
};

export const specsFor = (id) => SPECS[id];

/**
 * Per-bike hints for the audio engine.
 * @param {string} id
 * @returns {{ firingHzAtIdle:number, exhaustLayout:string, notes:string } | null}
 *   firingHzAtIdle — mean combustion events per second across all cylinders
 *   exhaustLayout  — 'single' | 'dual' plus a short routing description after a colon
 */
export function soundHints(id) {
  const s = SPECS[id];
  if (!s) return null;
  const e = s.engine;
  const extra = {
    xr650r: 'Liquid-cooled, 10:1 CR, big round-slide carb: hardest, most open bark; light flywheel, fast revs; least mechanical noise (water jacket). Kick start.',
    xr650l: 'Air-cooled RFVC, 8.3:1 CR, heavily muffled EPA silencer: soft deep thud, lazy revs, valvetrain/fin tick. Electric start.',
    xt600: 'Air-cooled long-stroke 95×84 Yamaha, 8.5:1: slow heavy beat, tappety top end, intake note deepens when the 2nd carb barrel opens (>½ throttle). Kick start.',
    dr650se: 'Air/oil-cooled 9.5:1, higher idle (1,500), smooth with balancer: rounder, more muted, slightly hollow stainless tone. Electric start.',
    nx650: 'XR650L-type RFVC engine through TWO small silencers: broad, mellow, slightly stereo chuff; lazy revs. Electric start.',
  }[id] || '';
  return {
    firingHzAtIdle: Math.round((e.idle_rpm * (e.cylinders || 1) / (e.cycle === 2 ? 60 : 120)) * 100) / 100,
    exhaustLayout: `${s.sound.exhaust}: ${s.sound.muffler}`,
    notes: `${extra} ${s.sound.notes}`.trim(),
  };
}

// Sanity checks performed (node): displacement ≈ π/4·bore²·stroke within 0.6 %;
// peak of Nm·rpm/9549 over each torque_curve within 1 % of power_hp·0.7457 (same rpm).
