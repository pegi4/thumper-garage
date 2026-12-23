// Early 6 V model. Source keys and variant differences in research/tomos/apn/MODELING-SHEET.md.
// TN pp. 2, 5 for dimensions, rating and speeds. OM4 for estimated gearing,
// dynamic tyre diameter and drums. PC6 for assemblies shared with the late bike.
export const apn6 = {
  id: 'tomos_apn6', name: 'Tomos APN 6', maker: 'Tomos', years: '1981–c. 1986',
  variant: 'Early APN 6 with 18-inch wheels, 6 V points ignition and four-speed foot shift.',
  engine: {
    type: 'Fan-cooled two-stroke single', cycle: 2, displacement_cc: 49, bore_mm: 38, stroke_mm: 43,
    compression: 6.5, valves: 0, valvetrain: 'Piston-controlled ports', cooling: 'air',
    fuel_system: 'Carburettor', carb: 'Bing 1/12/346, 12 mm slide',
    ignition: '6 V magneto, breaker points fixed at 1.5 mm BTDC', spark_cut: false, starter: 'kick',
    power_hp: 1.85 / 0.7457, power_rpm: 5000, torque_nm: 4.02, torque_rpm: 3500,
    idle_rpm: 1700, redline_rpm: 6500, limiter_rpm: 7500,
    conrod_mm: 90, cylinder_tilt_deg: 60, balancer: false, inertia_kgm2: 0.0028,
    valve_lift_in_mm: 0, valve_lift_ex_mm: 0, oil_system: 'Premix, 1 part oil to 25 parts petrol',
    // Estimated brake torque between factory anchors. Port and pipe losses
    // above peak power, then weak sparks and fan drag at no-load speed.
    torque_curve: [
      [1000, 1.5], [1700, 2.45], [2500, 3.45], [3000, 3.86], [3500, 4.02],
      [4000, 3.96], [4500, 3.8], [5000, 3.533], [5500, 3.04], [6000, 2.35],
      [6400, 1.8], [7000, 1.1], [7500, 0.65], [8000, 0.34], [8750, 0], [9500, -0.5],
    ],
    notes: 'Rated 1.85 kW at 5,000 rpm. The estimated 7,500 rpm threshold guides shifts only. The magneto has no rev limiter.',
  },
  transmission: {
    // Primary folded into gear reductions as in src/audio/physical/bikes.js.
    gears: 4, primary_ratio: 1, ratios: [17.647, 9.176, 6.529, 5.047], final_drive: { front: 12, rear: 34 },
    clutch: 'Wet multi-plate, cable operated', chain: 'Left-side chain drive',
    shift_pattern: '1-N-2-3-4, foot shift',
  },
  chassis: {
    frame: 'Pressed steel backbone', rake_deg: 27, trail_mm: 85, wheelbase_mm: 1180,
    seat_height_mm: 800, footpeg_height_mm: 221, dry_weight_kg: 55, wet_weight_kg: 58.5,
    fuel_l: 4, length_mm: 1820, top_speed_kmh: 48,
  },
  suspension: {
    front: { type: 'Telescopic fork', travel_mm: 60 },
    rear: { type: 'Swingarm with twin oil dampers', travel_mm: 60, linkage: false },
  },
  wheels: {
    front_tire: '2.50-18', rear_tire: '2.50-18', front_rim: '18-inch steel', rear_rim: '18-inch steel',
    spokes_front: 36, spokes_rear: 36,
  },
  brakes: {
    front: { type: 'Mechanical drum', drum_mm: 105 },
    rear: { type: 'Mechanical drum', drum_mm: 105 },
  },
  electrical: { headlight: '6 V 15/15 W', battery: 'None', generator_w: 17 },
  colors: [{ name: 'Fire red / Black', primary: '#d43022', frame: '#d43022', secondary: '#202126', accent: '#c9c8c0', rims: '#c8c9ca', seat: '#1e1e21' }],
  sound: {
    notes: 'One firing opportunity per crank revolution, with a crank-driven cooling fan.',
    exhaust: 'single', muffler: 'Tapered right-side silencer with removable baffle',
    intake_notes: 'Piston-port intake with frame air filter',
  },
  modelNotes: 'Early red frame with black tank, saddle and side covers. The 12/34 gearing and 570 mm rolling diameter are APN 4 estimates.',
  sources: [
    'https://dvotaktol.com/images/katalogi/tehnicno_navodilo_tomos_apn_6/tehnicno_navodilo_tomos_apn_6.html',
    'https://dvotaktol.com/images/katalogi/2025/navodila_za_uporabo_in_vzdrzevanje_motornega_kolesa_tomos_14tls_14_tlc_apn4_apn4h/navodila_za_uporabo_in_vzdrzevanje_motornega_kolesa_tomos_14tls_14_tlc_apn4_apn4h.html',
    'https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6.pdf',
  ],
  estimated: [
    'years', 'engine.carb', 'engine.idle_rpm', 'engine.redline_rpm', 'engine.limiter_rpm', 'engine.torque_curve',
    'engine.conrod_mm', 'engine.cylinder_tilt_deg', 'engine.inertia_kgm2',
    'transmission.primary_ratio', 'transmission.ratios', 'transmission.final_drive',
    'chassis.rake_deg', 'chassis.trail_mm', 'chassis.seat_height_mm', 'chassis.footpeg_height_mm',
    'chassis.wet_weight_kg', 'brakes.front.drum_mm', 'brakes.rear.drum_mm', 'colors',
  ],
};
