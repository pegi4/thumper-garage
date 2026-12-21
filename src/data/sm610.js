import { engineDef } from '../audio/physical/bikes.js';

// Estimated crank angles at 1 mm of valve lift, measured from firing TDC.
// The calibrated physical voice stores the same marks relative to each dead centre.
const timing = engineDef('sm610').timing;
export const sm610ValveTimingDeg = Object.freeze({
  ivo: 360 - timing.ivo,
  ivc: 540 + timing.ivc,
  evo: 180 - timing.evo,
  evc: 360 + timing.evc,
});

// 2008–09 Husqvarna SM 610 i.e. (Cagiva / MV Agusta era, MY2007–2009).
// Factory data: research/husqvarna-sm610ie/{MODELING-SHEET,VERIFICATION}.md,
// service-data.json, colours.json, dimensions.json and sound-exhaust.json.
// Engine dimensions, idle, redline/limiter, gearbox ratios, primary and final
// drive agree with the calibrated sm610 preset in src/audio/physical/bikes.js.
// Values marked in `estimated` are not published by Husqvarna or the manuals.
export const sm610 = {
  id: 'sm610',
  name: 'Husqvarna SM 610 i.e.',
  maker: 'Husqvarna',
  years: '2008–2009 (MY2007–2009 generation)',
  variant: 'SM 610 i.e. supermoto, full-power 39 kW (A2 22 kW ECU variant also sold). 576 cc Mikuni EFI, Euro 3, six-speed. Red/white is the standard 2008–09 colour; dark grey was the alternative. Not the earlier carburettor SM 610 S or the later SMS 630.',
  engine: {
    type: 'Liquid-cooled 4-stroke single, SOHC 4-valve (2 intake / 2 exhaust), gear-driven balancer shaft, wet sump with common engine/gearbox oil',
    cycle: 4,
    displacement_cc: 576.28,
    bore_mm: 98.0,
    stroke_mm: 76.4,
    compression: 11.0,
    valves: 4,
    valvetrain: 'SOHC, chain-driven single camshaft, rocker arms with screw/locknut adjusters; 4 valves at 20° intake / 20° exhaust to the cylinder axis; two exhaust ports; cold valve clearance 0.05 mm intake and 0.05 mm exhaust; cam timing set by marks only',
    cooling: 'liquid',
    fuel_system: 'Fuel injection',
    carb: 'Mikuni electronic fuel injection (EFI), single Ø42 mm throttle body, single injector, M.A.Q.S. sensor block (MAP + TPS + intake air temperature), closed-loop lambda; under-seat airbox and foam filter; Euro 3 catalytic silencer',
    ignition: 'Electronic inductive discharge, ECU-controlled variable advance; NGK CPR8E, gap 0.55–0.65 mm',
    starter: 'electric',
    power_hp: 39 / 0.7457,
    power_rpm: 7500,
    torque_nm: 53,
    torque_rpm: 6000,
    idle_rpm: 1600,
    redline_rpm: 8250,
    limiter_rpm: 8500,
    conrod_mm: 135,
    cylinder_tilt_deg: 12,
    inertia_kgm2: 0.025,
    balancer: true,
    valve_lift_in_mm: 10.0,
    valve_lift_ex_mm: 9.5,
    valve_head_in_mm: 39,
    valve_head_ex_mm: 33,
    oil_system: 'wet-sump',
    // Estimated full-throttle crank curve, shaped through the homologation
    // power class (39 kW at 7500 rpm) and the estimated 53 Nm at 6000 rpm.
    // No OEM power or torque curve was published in the WM, OM or brochure.
    torque_curve: [
      [1600, 30], [2000, 36], [2500, 41], [3000, 44.5], [3500, 47],
      [4000, 49.5], [4500, 51.2], [5000, 52.2], [5500, 52.8], [6000, 53],
      [6500, 52.4], [7000, 51.4], [7500, 49.65], [8000, 45.5], [8500, 40],
    ],
    notes: 'Homologation classes: 39 kW (full power, 53 PS) and 22 kW (A2/learner ECU variant). 39 kW at 7500 rpm gives the curve peak power; the 53 Nm at 6000 rpm peak and its rpm are estimates from secondary data, not OEM figures. The workshop manual gives only the 1600 rpm idle; 8250 rpm is the tachometer full-scale / MAX ENGINE rpm warning threshold, not a published rev-limiter value; the 8500 rpm limiter is estimated. Engine: 11:1 compression, 576.28 cc from 98 × 76.4 mm (the 2008 brochure prints 97 mm, a typo). No valve timing degrees, valve head diameters, con-rod length or cylinder inclination are published; the valve lift/head/rod/tilt figures match the calibrated audio preset and are estimates.',
  },
  transmission: {
    gears: 6,
    primary_ratio: 75 / 32,
    ratios: [2.615, 1.812, 1.35, 1.091, 0.916, 0.769],
    final_drive: { front: 15, rear: 45 },
    clutch: 'Wet multi-plate in oil bath, cable operated',
    chain: '#520 O-ring, 112 links (SM), 1,778 mm',
    shift_pattern: '1-N-2-3-4-5-6, left foot',
    notes: 'Primary drive 32/75 = 2.34375; six-speed gearbox 34/13, 29/16, 27/20, 24/22, 22/24, 20/26; standard final drive 15/45 = 3.000. Total reductions in gears 1–6 are 18.389, 12.744, 9.492, 7.670, 6.445, 5.409. The 2008–09 parts fiche also lists 43T and 44T SM rear sprockets as alternatives to the standard 45T.',
  },
  chassis: {
    frame: 'Steel single-beam round-tube frame splitting into a closed double cradle; bolt-on light-alloy rear subframe',
    rake_deg: 27,
    trail_mm: 70,
    wheelbase_mm: 1485,
    seat_height_mm: 910,
    ground_clearance_mm: 245,
    dry_weight_kg: 142.5, //WM: kerb weight without fuel; OM calls it dry; BR08: kerb
    fuel_l: 12.5, // incl. 3.6 L reserve
    length_mm: 2080,
    width_mm: 820,
    height_mm: 1190,
    footpeg_height_mm: 360,
    top_speed_kmh: 175,
    notes: 'The 142.5 kg is the WM "kerb weight, without fuel" (OM: dry weight; BR08: kerb weight). Fuel tank 12.5 L including 3.6 L reserve; oil 2.0 L with filter change. Seat height 910 mm, ground clearance 245 mm, rake 27° and trail 70 mm are OEM. Footpeg height is a photo estimate (360 mm). Top speed is estimated from 6th gear at the 8250 rpm redline on the nominal 611.8 mm rear tyre OD.',
  },
  suspension: {
    front: {
      type: 'Marzocchi 45 mm upside-down leading-axle fork',
      dia_mm: 45,
      travel_mm: 250,
      adjust: 'compression and rebound damping',
    },
    rear: {
      type: 'Sachs single shock with progressive linkage, light-alloy swingarm',
      travel_mm: 290,
      linkage: true,
      adjust: 'spring preload, high- and low-speed compression, rebound',
    },
  },
  wheels: {
    front_tire: '120/70-17 Pirelli MTR 21 Diablo / Dunlop D208 F',
    rear_tire: '150/60-17 Pirelli MTR 22 Diablo / Dunlop D208 (MY2008 OM prints MTR 01)',
    front_rim: '17 × 3.50 Sanremo light alloy',
    rear_rim: '17 × 4.25 Sanremo light alloy',
    spokes_front: 36,
    spokes_rear: 36,
    radius_m: 0.3059, // nominal rear tyre OD 611.8 mm / 2
    rolling_radius_m: 0.3059,
  },
  brakes: {
    front: {
      type: 'Hydraulic floating drilled disc, fixed radial-mount caliper (Brembo 4-piston per photos); disc and caliper on LEFT fork leg',
      disc_mm: 320,
      pistons: 4,
    },
    rear: {
      type: 'Hydraulic floating drilled disc, floating caliper; disc on RIGHT',
      disc_mm: 220,
      pistons: 1,
    },
  },
  electrical: {
    headlight: '12 V 55/60 W halogen H4 two-filament + 12 V 5 W parking bulb',
    battery: '12 V 12 Ah',
    generator_w: 340,
  },
  colors: [
    {
      name: 'Red / White (standard 2008–09 "rosso/bianco", red shrouds, white fenders and tail, black frame and seat)',
      primary: '#d61b26',
      secondary: '#f8f8f5',
      accent: '#161619',
      frame: '#323236',
      rims: '#c8cacc',
      seat: '#1d1d1f',
    },
    {
      name: 'Dark grey (2008–09 alternative "grigio scura" / "nero", grey bodywork and graphics, black frame and seat)',
      primary: '#4b4d50',
      secondary: '#2c2d2f',
      accent: '#161616',
      frame: '#1a1a1a',
      rims: '#c8cacb',
      seat: '#151515',
    },
    {
      name: 'Photo · Road trim', reference: 'road',
      primary: '#df2325', secondary: '#f5f6f7', accent: '#15191f',
      frame: '#202125', rims: '#bec1c5', seat: '#18191d',
    },
    {
      name: 'Photo · Track trim', reference: 'track',
      primary: '#cf1b20', secondary: '#f5f6f7', accent: '#14161b',
      frame: '#202125', rims: '#c8cacc', seat: '#17181a',
    },
  ],
  sound: {
    notes: 'High-compression (11:1) liquid-cooled 576 cc single with a Euro 3 catalytic silencer: deep, lumpy 1600 rpm thump, strong single-cylinder pulses and a hard bark when the 42 mm Mikuni EFI throttle opens. The water jacket mutes mechanical noise; the two-into-one exhaust gives a broad, slightly hollow single-can note.',
    exhaust: 'single',
    muffler: 'Two exhaust ports → left and right front header pipes (8000A5251 / 8000A5252) → central Y pipe with O2 sensor (8000A7907 / 8000A6741) → single high silencer with Euro 3 catalyst (8000A7909) on the LEFT, under the side panel; a factory off-road "FULL POWER" silencer (8000A8485) was offered.',
    intake_notes: '42 mm Mikuni EFI throttle body behind an under-seat airbox and foam filter: suppressed induction honk at part throttle, deeper intake roar at full throttle; closed-loop lambda control is part of the EFI.',
  },
  modelNotes: 'Red/white is the standard 2008–09 scheme, with an alternative dark-grey finish. The bike has brushed-alloy 17-inch spoked wheels, a single high exhaust outlet on the left, left-side chain and front disc/caliper, and a right-side rear brake pedal and master cylinder. It is recognisable by its black steel round-tube frame, silver swingarm, compact black headlamp mask, black Marzocchi upside-down fork and red/white or grey bodywork. The WM A.15 and BR08 img-005 side photos are mirrored left-side views; use them for x/y only, never for side placement.',
  sources: [
    'https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html',
    'https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html?page=14',
    'https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html?page=17',
    'https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html?page=19',
    'https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html?page=25',
    'https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html?page=68',
    'https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html?page=395',
    'https://www.manualslib.com/manual/1072625/Husqvarna-Dual-Purpose-Te-610-I-E.html',
    'https://www.huntervalleymotorsports.com.au/c8/husqvarna/2009/te-sm-ie-610/',
    'https://www.huntervalleymotorsports.com.au/c8/husqvarna/2008/te-sm-ie-610/',
    'https://www.huntervalleymotorsports.com.au/c8/husqvarna/2007/te-e-dual-purpose-sm-s-ie-610/',
    'https://web.archive.org/web/2008/http://www.husqvarna-motorcycles.com/cataloghi/22_29_3.pdf',
    'https://web.archive.org/web/20080327164345/http://www.husqvarna-motorcycles.com/ver/_vti_g5_41.html',
  ],
  estimated: [
    'engine.power_rpm', 'engine.torque_nm', 'engine.torque_rpm', 'engine.torque_curve',
    'engine.limiter_rpm', 'engine.conrod_mm', 'engine.cylinder_tilt_deg', 'engine.inertia_kgm2',
    'engine.valve_lift_in_mm', 'engine.valve_lift_ex_mm',
    'engine.valve_head_in_mm', 'engine.valve_head_ex_mm',
    'chassis.footpeg_height_mm', 'chassis.top_speed_kmh',
    'wheels.spokes_front', 'wheels.spokes_rear', 'wheels.radius_m', 'wheels.rolling_radius_m',
    'brakes.front.pistons', 'brakes.rear.pistons',
    'colors', 'colors[1]', 'colors[2]', 'colors[3]',
  ],
};
