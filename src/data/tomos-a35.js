// 1990s Tomos Automatic A35, high-rise black 50 km/h version.
// Local sources: research/tomos/automatic_a3/MODELING-SHEET.md and VERIFICATION.md
// (WM-A35 pp. 4-7, 38-39). The audio calibration target in
// src/audio/physical/bikes.js (tomos_a35) is the same 50 km/h calibration bike;
// this data sheet models a real stock bike that reaches about 45-46 km/h.
// Geometry values marked estimated are aligned with the model engineer's layout.
export const a35 = {
  id: 'tomos_a35', name: 'Tomos Automatic A35', maker: 'Tomos', years: '1990s',
  variant: 'High-rise black 50 km/h Automatic A35 with 38 x 43 mm reed-valve engine, magneto/points ignition and two-speed automatic gearbox.',
  engine: {
    type: 'Air-cooled two-stroke single, reed valve with piston window', cycle: 2, displacement_cc: 49,
    bore_mm: 38, stroke_mm: 43, compression: 9.1, valves: 0,
    valvetrain: 'Reed-valve intake with piston window; piston-controlled exhaust and transfer ports',
    cooling: 'air', fuel_system: 'Carburettor', carb: 'Dell\'Orto SHA 14/12 slide carburettor',
    ignition: 'Flywheel magneto with breaker points, fixed 20° BTDC; no spark cut or rev limiter',
    spark_cut: false, starter: 'kick',
    power_hp: 1.45 / 0.7457, power_rpm: 5200, torque_nm: 3.5, torque_rpm: 3500,
    idle_rpm: 1900, redline_rpm: 7500, limiter_rpm: 8500,
    conrod_mm: 90, cylinder_tilt_deg: 60, balancer: false, inertia_kgm2: 0.0022,
    valve_lift_in_mm: 0, valve_lift_ex_mm: 0, oil_system: 'Premix fuel and oil',
    // Estimated non-CDI curve between the WM-A35 anchors (3.5 Nm @ 3500,
    // 1.45 kW @ 5200) and a no-load zero near 8900 rpm. No limiter:
    // limiter_rpm 8500 is only the display red-zone/cap guide.
    torque_curve: [
      [1000, 1.55], [1900, 2.40], [2500, 3.10], [3000, 3.38], [3500, 3.50],
      [4000, 3.22], [4500, 3.00], [4800, 2.86], [5000, 2.74], [5200, 2.663],
      [5500, 2.50], [6000, 2.18], [6500, 1.82], [7000, 1.44], [7500, 1.08],
      [8000, 0.72], [8500, 0.36], [8900, 0],
    ],
    notes: 'The 50 km/h version makes 1.45 kW at 5,200 rpm and 3.5 Nm at 3,500 rpm. Exhaust, transfer and intake ports stay open for 135°, 94° and 180° of crank rotation respectively.',
  },
  transmission: {
    type: 'auto2', gears: 2, primary_ratio: 1,
    ratios: [25.4117, 16.1189],
    final_drive: { front: 26, rear: 22 },
    clutch: 'Automatic two-speed centrifugal clutches',
    chain: 'Left-side chain drive, 1/2 x 3/16 in',
    shift_pattern: 'N-D',
    notes: 'Two centrifugal clutches share the drive during the change to second. First gear freewheels on overrun. Overall reductions including the chain are 21.50 and 13.64 to one.',
  },
  chassis: {
    frame: 'Pressed-steel open frame with integrated tank spine', rake_deg: 25,
    trail_mm: 76, wheelbase_mm: 1080, seat_height_mm: 790, footpeg_height_mm: 205,
    dry_weight_kg: 48, wet_weight_kg: 53, fuel_l: 4, length_mm: 1640, top_speed_kmh: 50,
  },
  suspension: {
    front: { type: 'Telescopic fork', travel_mm: 65, adjust: 'none' },
    rear: { type: 'Swingarm with twin oil dampers', travel_mm: 40, linkage: false, adjust: 'spring preload' },
  },
  wheels: {
    front_tire: '2.25-16', rear_tire: '2.25-16',
    // Black high-rise reference photos. Five pairs of cast ribs on each
    // wheel, with different front and rear finishes on this custom build.
    front_rim: '16-inch cast alloy, 5 pairs', rear_rim: '16-inch cast alloy, 5 pairs',
    spokes_front: 10, spokes_rear: 10, radius_m: 0.259, rolling_radius_m: 0.259,
  },
  brakes: {
    front: { type: 'Mechanical drum', drum_mm: 90 },
    rear: { type: 'Mechanical drum', drum_mm: 90 },
  },
  electrical: { headlight: '12 V 25/25 W', battery: 'None', generator_w: 80 },
  colors: [{ name: 'Black', primary: '#1b1d22', frame: '#1b1d22', secondary: '#23252a', seat: '#1e1f23', rims: '#e1e2e3', rearRim: '#adafb2' }],
  sound: {
    notes: 'The two-stroke single fires once per revolution, about 32 times per second at idle. A short exhaust and reed intake give it a bright buzz under power.',
    exhaust: 'single',
    muffler: 'Low right-side exhaust with small cylindrical silencer and baffled tail pipe',
    intake_notes: 'Reed-valve intake through the carburettor and frame air filter; light reed flutter and induction honk on throttle opening.',
  },
  modelNotes: 'High handlebars, split saddle and black pressed-steel frame with an integrated tank. The forward-facing cylinder sits low between the frame and the front wheel.',
  sources: [
    'https://archive.org/download/manualzilla-id-6026062/6026062.pdf',
    'https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A35S%20A35L%20A35SL.pdf',
  ],
  estimated: [
    'engine.torque_curve', 'engine.conrod_mm', 'engine.cylinder_tilt_deg', 'engine.inertia_kgm2',
    'engine.idle_rpm', 'engine.redline_rpm', 'engine.limiter_rpm', 'engine.carb',
    'transmission.primary_ratio', 'transmission.clutch', 'transmission.chain',
    'chassis.wheelbase_mm', 'chassis.rake_deg', 'chassis.seat_height_mm', 'chassis.fuel_l',
    'suspension.front.travel_mm', 'suspension.rear.travel_mm', 'colors',
    'chassis.trail_mm', 'chassis.footpeg_height_mm', 'chassis.dry_weight_kg', 'chassis.wet_weight_kg',
    'chassis.length_mm', 'chassis.top_speed_kmh', 'suspension.front.type', 'suspension.rear.adjust',
    'wheels.radius_m', 'wheels.rolling_radius_m', 'electrical.battery',
    'wheels.front_rim', 'wheels.rear_rim', 'wheels.spokes_front', 'wheels.spokes_rear',
  ],
};
