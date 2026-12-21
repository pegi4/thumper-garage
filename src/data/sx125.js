import { engineDef } from '../audio/physical/bikes.js';

const physical = engineDef('sx125');
const { timing, valves } = physical;

// Estimated timing at 1 mm of valve lift, in degrees from firing TDC.
export const sx125ValveTimingDeg = Object.freeze({
  ivo: 360 - timing.ivo,
  ivc: 540 + timing.ivc,
  evo: 180 - timing.evo,
  evc: 360 + timing.evc,
});

// 2021 Aprilia SX 125 4T Euro 5 (KT). See research/aprilia-sx125/
// MODELING-SHEET.md and VERIFICATION.md for sources and cross-generation evidence.
export const sx125 = {
  id: 'sx125',
  name: 'Aprilia SX 125 4T',
  maker: 'Aprilia',
  years: '2021 (2021–2024 Euro 5 generation)',
  variant: 'SX 125 4T supermoto, Euro 5 KT (KTB00), 11 kW and six speeds.',
  engine: {
    type: 'Liquid-cooled 4-stroke single, DOHC 4-valve, gear-driven balancer',
    cycle: 4,
    displacement_cc: 124.2,
    bore_mm: physical.bore,
    stroke_mm: physical.stroke,
    compression: physical.cr,
    valves: valves.nIn + valves.nEx,
    valvetrain: 'Chain-driven DOHC, two intake and two exhaust valves, shim-adjusted bucket tappets',
    cooling: physical.cooling,
    fuel_system: 'Fuel injection',
    carb: 'Electronic fuel injection, single 32 mm butterfly throttle body',
    ignition: 'ECU-controlled electronic ignition',
    starter: physical.starter,
    power_hp: 11 / 0.7457,
    power_rpm: 10000,
    torque_nm: 11.2,
    torque_rpm: 8000,
    idle_rpm: physical.idle,
    redline_rpm: physical.redline,
    limiter_rpm: physical.limiter,
    conrod_mm: physical.rod,
    cylinder_tilt_deg: 10,
    crank_center_m: [...physical.pos.engine],
    inertia_kgm2: physical.J,
    balancer: physical.balanceShafts > 0,
    valve_lift_in_mm: valves.liftIn,
    valve_lift_ex_mm: valves.liftEx,
    valve_head_in_mm: valves.dIn,
    valve_head_ex_mm: valves.dEx,
    oil_system: 'wet-sump',
    torque_curve: [
      [1900, 4], [3000, 5.2], [4000, 6.5], [5000, 7.8], [6000, 9.2],
      [7000, 10.4], [8000, 11.2], [9000, 11], [9500, 10.85],
      [10000, 10.504], [10500, 9.65], [11000, 8.6],
    ],
    notes: 'Euro 5 rated output is 11 kW at 10,000 rpm and 11.2 Nm at 8,000 rpm. The full-throttle curve is estimated from these peaks. Compression sits at the low end of the published 12.0–12.6 range. Idle is carried over from the E4 family workshop manual. Redline, limiter, rod and valve timing/lift use the calibrated physical SX estimates.',
  },
  transmission: {
    gears: 6,
    primary_ratio: 69 / 29,
    ratios: [33 / 11, 30 / 15, 27 / 18, 24 / 20, 27 / 25, 22 / 23],
    final_drive: { front: 13, rear: 62 },
    clutch: 'Wet multi-plate, cable operated',
    shift_pattern: '1-N-2-3-4-5-6, left foot',
  },
  chassis: {
    frame: 'Steel double-cradle frame, gloss black',
    rake_deg: 26,
    trail_mm: 95,
    wheelbase_mm: 1430,
    seat_height_mm: 880,
    dry_weight_kg: 127,
    wet_weight_kg: 134,
    fuel_l: 7,
    length_mm: 2080,
    width_mm: 820,
    height_mm: 1140,
    footpeg_height_mm: 340,
    top_speed_kmh: 110,
    notes: 'Wheelbase and length use the rounded RDW homologation values (press data gives 1425 and 2075 mm). The 127 kg value is the homologation empty mass and 134 kg is the running-order mass. Rake, trail and peg height are modelling estimates.',
  },
  suspension: {
    front: { type: 'Upside-down fork', dia_mm: 41, travel_mm: 240 },
    rear: { type: 'Single shock with progressive linkage, steel swingarm', travel_mm: 210, linkage: true },
  },
  wheels: {
    front_tire: '100/80-17 CST, tube type',
    rear_tire: '130/70-17 CST, tube type',
    front_rim: '17 × 2.50 spoked',
    rear_rim: '17 × 3.50 spoked',
    spokes_front: 36,
    spokes_rear: 36,
    front_radius_m: 0.2959,
    rear_radius_m: 0.3069,
    radius_m: 0.3069,
    rolling_radius_m: 0.3069,
  },
  brakes: {
    front: { type: 'Hydraulic disc, twin-piston floating caliper, Bosch ABS', disc_mm: 300, pistons: 2, abs: true },
    rear: { type: 'Hydraulic disc with floating caliper', disc_mm: 220 },
  },
  electrical: {
    headlight: 'Halogen',
    battery: '12 V',
  },
  colors: [
    { name: 'Red Raceway', primary: '#d92d31', secondary: '#131111', accent: '#eae9e6', frame: '#171717', rims: '#161616', seat: '#d92d31' },
    { name: 'Rally Tribute', primary: '#dc3234', secondary: '#ffffff', accent: '#283a66', frame: '#171717', rims: '#161616', seat: '#dc3234' },
  ],
  sound: {
    stockExhaustId: 'sx125-stock-e5',
    variant: 'E5 (2021–24, KT)',
    // Side-view position from the 2021 photograph. Offset estimated to clear
    // the brake caliper throughout the rear suspension stroke.
    outlet_m: [-.172, .818, .191],
    notes: 'Small, balanced 4-stroke single. Short, muted pulses at 1,900 rpm and a quicker, buzzy note under load. Euro 5 homologation records 88 dB at 5,000 rpm in the stationary test.',
    exhaust: 'single',
    muffler: 'One front exhaust port, catalytic pipe 2B007781 routed under the engine, right-side upswept stainless steel silencer 2B007007.',
    intake_notes: 'Single 32 mm EFI throttle body and under-seat airbox.',
  },
  modelNotes: 'Gloss black frame, engine cases, swingarm, wheel rims and handlebar. High stainless silencer on the right, left-side chain, 41 mm inverted fork and 17-inch spoked wheels. Red Raceway has black side panels and red graphics. Rally Tribute has white panels with red/blue graphics. Both have red seats.',
  sources: [
    'https://press.piaggiogroup.com/en_EN/post/show/203579/new-aprilia-sx-and-rx-125.html',
    'https://visordown.com/news/new-bikes/new-125cc-motorcycles-2021-aprilia-rx-125-and-sx-125-enduro-supermotard',
    'https://opendata.rdw.nl/resource/m9d7-ebf2.json',
    'https://opendata.rdw.nl/resource/8ys7-d773.json',
  ],
  estimated: [
    'engine.idle_rpm', 'engine.redline_rpm', 'engine.limiter_rpm', 'engine.conrod_mm',
    'engine.cylinder_tilt_deg', 'engine.crank_center_m', 'engine.inertia_kgm2',
    'engine.valve_lift_in_mm', 'engine.valve_lift_ex_mm', 'engine.valve_head_ex_mm',
    'engine.torque_curve', 'chassis.rake_deg', 'chassis.trail_mm', 'chassis.footpeg_height_mm',
    'wheels.front_radius_m', 'wheels.rear_radius_m', 'wheels.radius_m', 'wheels.rolling_radius_m',
    'sound.outlet_m', 'colors',
  ],
};
