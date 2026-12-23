// Selected Aprilia SX 125 4T Euro 5 (type KT, 2021 EU/UK) OEM references from
// research/aprilia-sx125/parts.json (MSP 2021 SX 125 E5 EU catalogue) and the
// applicability notes in research/aprilia-sx125/VERIFICATION.md.
//
// Only independently selectable parts with one unambiguous 2021-EU part number are
// listed. Location strings are "<assembly id> #<reference>" in parts.json, where the
// assembly id identifies the fiche figure. Shared SX/RX rows are included when the SX
// 2021 EU page explicitly lists them.
//
// Deliberately omitted (see test/caveats): crankshaft Cat.1/Cat.2, piston classes M-P,
// base-gasket 0.4/0.5 mm, complete crankcase classes, gear clusters that combine
// several gears, saddle alternatives, left/right side-cover pair without a stated
// side assignment, and the front/rear brake discs (absent from MSP's 2021 EU wheel
// pages; VERIFICATION.md recommends 865533 for the SX front disc from other SX pages).
export const fiche = {
  // engine - cylinder head, valvetrain, timing
  cylinder: ['1A007851', 'a_cylinder_piston #3'],
  cylinder_head: ['1A020310', 'a_cylinder_head_valves #1'],
  cylinder_head_cover: ['1A019105', 'a_cylinder_head_cover #1'],
  valve_cover: ['1A019105', 'a_cylinder_head_cover #1'],
  valve_intake_left: ['1A017492', 'a_cylinder_head_valves #2'],
  valve_intake_right: ['1A017492', 'a_cylinder_head_valves #2'],
  valve_exhaust_left: ['1A017493', 'a_cylinder_head_valves #3'],
  valve_exhaust_right: ['1A017493', 'a_cylinder_head_valves #3'],
  valve_spring_intake_left: ['1A020414', 'a_cylinder_head_valves #5'],
  valve_spring_intake_right: ['1A020414', 'a_cylinder_head_valves #5'],
  valve_spring_exhaust_left: ['1A020414', 'a_cylinder_head_valves #5'],
  valve_spring_exhaust_right: ['1A020414', 'a_cylinder_head_valves #5'],
  valve_retainer: ['1A017500', 'a_cylinder_head_valves #7'],
  camshaft_intake: ['1A017388', 'a_cylinder_head_valves #20'],
  camshaft_exhaust: ['1A017389', 'a_cylinder_head_valves #21'],
  cam_chain_guides: ['AP3DDA000379', 'a_timing_system #1'],
  spark_plug: ['1A015311', 'a_cylinder_head_cover #5'],
  thermostat_cover: ['898431', 'a_cylinder_head_valves #17'],

  // engine - lubrication, cooling, clutch cover
  oil_pump: ['871451', 'a_oil_pump #7'],
  oil_pump_gear: ['871454', 'a_oil_pump #6'],
  water_pump_cover: ['1A017960', 'a_water_pump #1'],
  water_pump_impeller: ['871358', 'a_water_pump #3'],
  water_pump_shaft: ['1A008740', 'a_water_pump #9'],
  water_pump_gear: ['1A008736', 'a_water_pump #11'],
  clutch_cover: ['1A008734', 'a_clutch_cover #1'],
  oil_filter_cover: ['1A019107', 'a_clutch_cover #3'],
  oil_filter: ['874081', 'a_clutch_cover #6'],
  clutch_spring: ['879285', 'a_clutch #6'],
  primary_gear: ['1A008738', 'a_clutch #14'],

  // engine - intake, ignition, starting, gearbox selector
  throttle_body: ['CM316209', 'a_throttle_body #1'],
  intake_fitting: ['1A017577', 'a_throttle_body #2'],
  fuel_injector: ['890225', 'a_throttle_body #5'],
  shift_drum: ['1A007531', 'a_gearbox_selector #1'],
  shift_cam_plate: ['899154', 'a_gearbox_selector #16'],
  magneto_rotor: ['641009', 'a_cdi_magneto_ignition #6'],
  starter_motor: ['1A005897', 'a_starter #3'],
  front_sprocket: ['1A011741', 'a_engine_completing_lever #2'],

  // cooling system
  radiator: ['2R000399', 'a_cooling_system #1'],
  coolant_temp_sensor: ['584715', 'a_cooling_system #11'],
  coolant_reservoir: ['2B004307', 'a_cooling_system #14'],
  cooling_fan: ['2R000524', 'a_cooling_system #16'],
  radiator_cap: ['2R000526', 'a_cooling_system #25'],

  // fuel and air intake
  fuel_tank: ['2B007270', 'a_fuel_tank #1'],
  fuelCap: ['2R000548', 'a_locks #5'],
  fuel_hose: ['2B004711', 'a_fuel_tank #9'],
  fuel_pump: ['2B007538', 'a_fuel_tank #10'],
  airbox: ['2B007500', 'a_air_box #1'],
  air_filter: ['861130', 'a_air_box #2'],
  intake_boot: ['2B007389', 'a_air_box #6'],
  air_filter_frame: ['2B007499', 'a_air_box #12'],
  blow_by_pipe: ['2B007966', 'a_air_box #10'],
  evap_canister: ['2B005487', 'a_evap_system #1'],
  purge_valve: ['2B007941', 'a_evap_system #8'],

  // exhaust - E5 complete front pipe and stainless silencer
  header: ['2B007781', 'a_exhaust #1'],
  muffler: ['2B007007', 'a_exhaust #2'],
  exhaust_gasket: ['2B007065', 'a_exhaust #14'],
  exhaust_clamp: ['2B007855', 'a_exhaust #15'],
  muffler_protection: ['2B008170', 'a_exhaust #16'],
  heat_shield: ['2B004444', 'a_exhaust #17'],
  silencer_protection: ['2B008359', 'a_exhaust #18'],

  // frame, suspension, chassis hardware
  frame: ['2B007469', 'a_frame #1'],
  rear_shock: ['2R000397', 'a_shock_absorber #1'],
  swingarm: ['2B004739', 'a_swingarm #1'],
  chain_guide: ['00H01807331', 'a_swingarm #9'],
  triple_lower: ['2R000378', 'a_fork #7'],
  sidestand: ['2R000392', 'a_stand_footrests #9'],
  front_axle: ['2R000362', 'a_front_wheel #8'],
  rear_axle: ['2R000529', 'a_rear_wheel #8'],

  // wheels (spokes and brake discs omitted: see header)
  front_rim: ['2R000442', 'a_front_wheel #18'],
  front_hub: ['2R000465', 'a_front_wheel #17'],
  front_tire: ['2R000354', 'a_front_wheel #7'],
  front_inner_tube: ['2R000364', 'a_front_wheel #4'],
  front_abs_ring: ['2B004213', 'a_front_wheel #22'],
  rear_rim: ['2R000432', 'a_rear_wheel #26'],
  rear_hub: ['2R000429', 'a_rear_wheel #27'],
  rear_tire: ['2R000355', 'a_rear_wheel #7'],
  rear_inner_tube: ['2R000370', 'a_rear_wheel #4'],
  rear_sprocket: ['2R000371', 'a_rear_wheel #11'],
  drive_chain: ['2B005406', 'a_rear_wheel #12'],
  chain_slider: ['865736', 'a_rear_wheel #14'],
  rear_abs_ring: ['2B004207', 'a_rear_wheel #28'],

  // brakes and controls
  front_caliper: ['2R000489', 'a_abs_brake_system #5'],
  front_brake_pads: ['2R000503', 'a_abs_brake_system #6'],
  abs_module: ['2D000384', 'a_abs_brake_system #3'],
  rear_caliper: ['2R000372', 'a_rear_brake_system #4'],
  rear_brake_pads: ['2R000504', 'a_rear_brake_system #5'],
  rear_brake_hose: ['2R000361', 'a_rear_brake_system #1'],
  rear_master_cylinder: ['2R000490', 'a_rear_brake_system #21'],
  handlebar: ['2B008250', 'a_handlebar_controls #1'],
  front_brake_lever: ['2B008249', 'a_handlebar_controls #2'],
  front_master_cylinder: ['CM074913', 'a_handlebar_controls #5'],
  mirror_right: ['2R000359', 'a_handlebar_controls #7'],
  mirror_left: ['2R000353', 'a_handlebar_controls #9'],
  grip_left: ['00H00930071', 'a_handlebar_controls #10'],
  clutch_lever: ['2R000446', 'a_handlebar_controls #17'],
  speedometer: ['2D000642', 'a_instruments #1'],

  // electrical and lighting
  wire_loom: ['2D000636', 'a_electrical_system #1'],
  main_harness: ['2D000636', 'a_electrical_system #1'],
  starter_relay: ['642318', 'a_electrical_system #2'],
  battery_holder: ['2B004470', 'a_electrical_system #17'],
  horn: ['2R000367', 'a_electrical_system #18'],
  headlight: ['2R000505', 'a_lights #13'],
  headlight_bulb: ['00G01000131', 'a_lights #15'],
  headlightMask: ['86420600W0N', 'a_lights #5'],
  indicator_front_right: ['2R000345', 'a_lights #16'],
  indicator_front_left: ['2R000344', 'a_lights #17'],
  tailLight: ['2R000506', 'a_lights #36'],

  // bodywork - black front mudguard is the only 2021 EU SX fiche option
  frontFender: ['86693000W0N', 'a_front_body #8'],
  frame_cover_right: ['865963', 'a_front_body #1'],
  frame_cover_left: ['865964', 'a_front_body #2'],
  engine_guard: ['865990', 'a_front_body #7'],
};

// Red Raceway (colourIndex 0): black tank/shroud covers and black tail body.
const red = {
  radiatorShroud_right: ['86596000W0N', 'a_front_body #4'],
  radiatorShroud_left: ['86596100W0N', 'a_front_body #5'],
  rearFender: ['86596200W0N', 'a_rear_body #1'],
};

// Rally Tribute (colourIndex 1): white tank/shroud covers and white tail body.
const rally = {
  radiatorShroud_right: ['86596000W0B', 'a_front_body #4'],
  radiatorShroud_left: ['86596100W0B', 'a_front_body #5'],
  rearFender: ['86596200W0B', 'a_rear_body #1'],
};

export function applyFiche(b, colorIndex) {
  const selected = { ...fiche, ...(colorIndex === 1 ? rally : red) };
  // The EU list only identifies black service plastics. The white launch
  // photo establishes the appearance but gives no matching service number.
  if (colorIndex === 1) {
    delete selected.headlightMask;
    delete selected.frontFender;
  }
  for (const [id, [partNo, ref]] of Object.entries(selected)) {
    const part = b.partById.get(id);
    if (!part) continue;
    if (!part.info) part.info = {};
    Object.assign(part.info, { partNo, fiche: ref });
  }
}
