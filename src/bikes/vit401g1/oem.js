// Selected Husqvarna Vitpilen 401 Gen 1 (373 cc, MY2020–23) OEM references.
//
// Primary source: research/husqvarna-vitpilen401/parts.json
//   C8-WCM-2020-VIT = PRIMARY BOM 2020–2023 (used for base and MY2020 silver parts)
//   C8-WCM-2023-VIT = cross-check MY2023 colour/parts differences, used only for the
//                     documented MY2022–23 white ABA/BH painted panels.
//
// Every entry is [partNo, "<catalogue> <group> <assembly> #<ref>"]. The location
// names the exact primary-bom assembly and diagram reference so it can be checked
// without loading the research JSON in the app.
//
// Deliberately omitted where one selectable 3D part spans several distinct service
// parts or where no single part number uniquely identifies it:
// crankcase halves (one cpl. case), cam chain guides (three refs), exhaust link,
// the two exhaust clamps (two different clamp refs), silencer hanger, coolant hoses
// (three hoses, several refs), rims/hubs/spokes/tyres (wheel cpl. only), frame and
// plate-carrier hardware groups, passenger pegs (hanger + peg), shift lever (lever
// + rod), front fork outer/inner (one complete leg each), and heat shields/clamps
// whose exact catalogue allocation is ambiguous. Also omitted: fasteners as
// stand-ins for assemblies, 2018–19 E4 parts, and Gen 2/MY2024 parts.

const C20 = 'C8-WCM-2020-VIT';
const C23 = 'C8-WCM-2023-VIT';
const loc = (catalogue, group, assembly, ref) => `${catalogue} ${group} ${assembly} #${ref}`;
const c20 = (group, assembly, ref) => loc(C20, group, assembly, ref);
const c23 = (group, assembly, ref) => loc(C23, group, assembly, ref);

export const fiche = {
  // engine - crank, piston, cylinder, head, valvetrain
  crankshaft: ['94330018044', c20('engine', 'crankshaft-piston', 1)],
  conrod: ['93830015044', c20('engine', 'crankshaft-piston', 13)],
  piston: ['90230007200', c20('engine', 'crankshaft-piston', 17)],
  wrist_pin: ['90230033000', c20('engine', 'crankshaft-piston', 20)],
  crank_timing_gear: ['90236014000', c20('engine', 'crankshaft-piston', 8)],
  primary_gear: ['90232023030', c20('engine', 'crankshaft-piston', 7)],
  balancer_drive: ['90230055000', c20('engine', 'crankshaft-piston', 2)],
  balancer: ['94330057044', c20('engine', 'balancer-shaft', 1)],
  cylinder: ['93830038000C1', c20('engine', 'cylinder', 1)],
  cylinder_head: ['93836020033C1', c20('engine', 'cylinder-head', 1)],
  valve_cover: ['93336052100C1', c20('engine', 'cylinder-head', 2)],
  camshaft_intake: ['93836009033', c20('engine', 'timing-drive', 1)],
  camshaft_exhaust: ['93836010033', c20('engine', 'timing-drive', 2)],
  cam_chain: ['90236013000', c20('engine', 'timing-drive', 14)],
  valve_intake_left: ['90236030000', c20('engine', 'valve-drive', 2)],
  valve_intake_right: ['90236030000', c20('engine', 'valve-drive', 2)],
  valve_exhaust_left: ['93836031000', c20('engine', 'valve-drive', 1)],
  valve_exhaust_right: ['93836031000', c20('engine', 'valve-drive', 1)],
  valve_spring_intake_left: ['90236028010', c20('engine', 'valve-drive', 5)],
  valve_spring_intake_right: ['90236028010', c20('engine', 'valve-drive', 5)],
  valve_spring_exhaust_left: ['90236028010', c20('engine', 'valve-drive', 5)],
  valve_spring_exhaust_right: ['90236028010', c20('engine', 'valve-drive', 5)],
  spark_plug: ['93839093000', c20('electrical', 'ignition-system', 13)],
  ignition_coil: ['93339006033', c20('electrical', 'ignition-system', 10)],

  // engine - covers, ignition, starting, lubrication
  clutch_cover: ['28630001033', c20('engine', 'clutch-cover', 1)],
  stator_cover: ['28130002044JA', c20('electrical', 'ignition-system', 1)],
  water_pump_cover: ['91235052000C1', c20('engine', 'water-pump', 1)],
  oil_pump: ['90238010044', c20('engine', 'lubricating-system', 1)],
  magneto_rotor: ['90839005000', c20('electrical', 'ignition-system', 4)],
  stator: ['28645051033', c20('electrical', 'ignition-system', 3)],
  starter_motor: ['28140001000', c20('drivetrain', 'electric-starter', 1)],

  // drivetrain - clutch, gearbox, final drive
  clutch_basket: ['93832101033', c20('drivetrain', 'clutch', 1)],
  clutch_pressure_plate: ['90232103000', c20('drivetrain', 'clutch', 9)],
  mainshaft: ['90233001000', c20('drivetrain', 'transmission-i-main-shaft', 1)],
  countershaft: ['90233010010', c20('drivetrain', 'transmission-ii-countershaft', 1)],
  gear_2_input: ['90233002000', c20('drivetrain', 'transmission-i-main-shaft', 13)],
  // One combined 3rd/4th drive gear in the catalogue serves the two 3D pinions.
  gear_3_input: ['90233003000', c20('drivetrain', 'transmission-i-main-shaft', 10)],
  gear_4_input: ['90233003000', c20('drivetrain', 'transmission-i-main-shaft', 10)],
  gear_5_input: ['90233005000', c20('drivetrain', 'transmission-i-main-shaft', 7)],
  gear_6_input: ['90233006000', c20('drivetrain', 'transmission-i-main-shaft', 12)],
  gear_1_output: ['90233011000', c20('drivetrain', 'transmission-ii-countershaft', 12)],
  gear_2_output: ['90233012000', c20('drivetrain', 'transmission-ii-countershaft', 3)],
  gear_3_output: ['90233013000', c20('drivetrain', 'transmission-ii-countershaft', 7)],
  gear_4_output: ['90233014000', c20('drivetrain', 'transmission-ii-countershaft', 5)],
  gear_5_output: ['90233015000', c20('drivetrain', 'transmission-ii-countershaft', 10)],
  gear_6_output: ['90233016000', c20('drivetrain', 'transmission-ii-countershaft', 4)],
  shift_drum: ['93834012000', c20('drivetrain', 'shifting-mechanism', 23)],
  front_sprocket: ['90833029044', c20('drivetrain', 'transmission-ii-countershaft', 17)],
  rear_sprocket: ['95810051045', c20('wheels', 'rear-wheel', 22)],
  drive_chain: ['76910065118', c20('wheels', 'rear-wheel', 30)],

  // frame, suspension, chassis hardware
  frame: ['28103001000C1', c20('frame', 'frame', 1)],
  subframe: ['28103002000C1', c20('frame', 'frame', 2)],
  footpeg_left: ['93003140033', c20('frame', 'frame', 5)],
  footpeg_right: ['93003141033', c20('frame', 'frame', 4)],
  triple_top: ['28601034033', c20('front', 'front-fork-triple-clamp', 13)],
  triple_lower: ['28601032033', c20('front', 'front-fork-triple-clamp', 7)],
  front_axle: ['93009081000', c20('wheels', 'front-wheel', 16)],
  'fork_reflector_-1': ['90212582001', c20('front', 'front-fork-triple-clamp', 12)],
  fork_reflector_1: ['90212582001', c20('front', 'front-fork-triple-clamp', 12)],
  swingarm: ['28104030044C1', c20('rear', 'swing-arm', 1)],
  swingarm_pivot_bolt: ['90104037000', c20('rear', 'swing-arm', 25)],
  rear_axle: ['90210085000', c20('wheels', 'rear-wheel', 2)],
  rear_shock: ['01585T32', c20('electrical', 'shock-absorber', 1)],
  chain_guard: ['28104062000', c20('rear', 'swing-arm', 19)],
  sidestand: ['93003023100', c20('controls', 'side-center-stand', 1)],
  rear_brake_pedal: ['28113050144', c20('brakes', 'rear-brake-control', 1)],

  // wheels and brakes
  front_disc: ['28109060000', c20('wheels', 'front-wheel', 12)],
  front_abs_ring: ['28142020000', c20('wheels', 'front-wheel', 14)],
  rear_disc: ['90110060000', c20('wheels', 'rear-wheel', 9)],
  rear_abs_ring: ['28142021000', c20('wheels', 'rear-wheel', 7)],
  front_caliper: ['93713015000', c20('brakes', 'front-brake-caliper', 1)],
  front_brake_pads: ['90813030000', c20('brakes', 'front-brake-caliper', 5)],
  rear_caliper: ['94513080000', c20('brakes', 'rear-brake-caliper', 1)],
  rear_brake_pads: ['90113090000', c20('brakes', 'rear-brake-caliper', 3)],

  // exhaust - E5 2020–23 system
  header: ['94305007031', c20('exhaust', 'exhaust-system', 2)],
  exhaust_gasket: ['90105004000', c20('exhaust', 'exhaust-system', 13)],
  lambda_sensor: ['94341090000', c20('exhaust', 'exhaust-system', 15)],
  premuffler: ['28105050044', c20('exhaust', 'exhaust-system', 10)],
  muffler: ['28605083033', c20('exhaust', 'exhaust-system', 1)],
  silencer_protection: ['28605011033', c20('exhaust', 'exhaust-system', 5)],

  // cooling
  radiator: ['28135010033', c20('cooling', 'cooling-system', 6)],
  radiator_cap: ['90135016100', c20('cooling', 'cooling-system', 7)],
  radiator_shroud_left: ['28635031000', c20('cooling', 'cooling-system', 9)],
  radiator_shroud_right: ['28635032000', c20('cooling', 'cooling-system', 8)],
  cooling_fan: ['93535141044', c20('cooling', 'cooling-system', 26)],
  thermostat: ['90135017000', c20('cooling', 'cooling-system', 10)],
  coolant_reservoir: ['28635065000', c20('cooling', 'cooling-system', 1)],

  // fuel, intake, electrical
  airbox: ['94306001000', c20('fuel', 'air-filter', 1)],
  air_filter: ['93006015000', c20('fuel', 'air-filter', 2)],
  air_filter_cover: ['93006002000', c20('fuel', 'air-filter', 4)],
  intake_snorkel: ['28106040000', c20('fuel', 'air-filter', 7)],
  intake_boot: ['93006001060', c20('fuel', 'air-filter', 6)],
  intake_fitting: ['90241002000', c20('fuel', 'throttle-body', 11)],
  throttle_body: ['28641001000', c20('fuel', 'throttle-body', 1)],
  fuel_injector: ['90241023000', c20('fuel', 'throttle-body', 3)],
  ecu: ['94341031000', c20('fuel', 'throttle-body', 18)],
  battery: ['90611053000', c20('electrical', 'battery', 1)],
  regulator: ['28111034000', c20('electrical', 'wiring-harness', 27)],
  horn: ['28111060000', c20('electrical', 'wiring-harness', 2)],

  // cockpit controls, instruments and switchgear
  clipon_left: ['93802001000', c20('controls', 'handlebar-controls', 1)],
  clipon_right: ['93802001100', c20('controls', 'handlebar-controls', 2)],
  mirror_left: ['28112040000', c20('controls', 'handlebar-controls', 9)],
  mirror_right: ['28112041000', c20('controls', 'handlebar-controls', 3)],
  switch_left: ['28511070000', c20('controls', 'handlebar-controls', 5)],
  switch_right: ['28611012044', c20('controls', 'handlebar-controls', 4)],
  grip_left: ['28102039000', c20('controls', 'handlebar-controls', 6)],
  bar_end_left: ['28102004000', c20('controls', 'handlebar-controls', 7)],
  bar_end_right: ['28102004000', c20('controls', 'handlebar-controls', 7)],
  clutch_perch: ['28102031033', c20('controls', 'handlebar-controls', 10)],
  clutch_lever: ['93502031100', c20('controls', 'handlebar-controls', 11)],
  clutch_cable: ['28502090000', c20('controls', 'handlebar-controls', 15)],
  speedometer: ['28514069100', c20('electrical', 'instruments-lock-system', 1)],
  speedometer_bracket: ['28114060000', c20('electrical', 'instruments-lock-system', 3)],
  ignition_switch: ['28111066044', c20('electrical', 'instruments-lock-system', 11)],
  headlight: ['28114001000', c20('electrical', 'lighting-system', 1)],
  headlight_bracket: ['28114010000', c20('electrical', 'lighting-system', 20)],
  front_indicator_left: ['28114025000', c20('electrical', 'lighting-system', 12)],
  front_indicator_right: ['28114026000', c20('electrical', 'lighting-system', 13)],

  // brake hydraulics and ABS
  abs_modulator: ['28142031044', c20('electrical', 'antiblock-system-abs', 1)],
  front_master_hose: ['28642003044', c20('electrical', 'antiblock-system-abs', 13)],
  rear_master_hose: ['28142001044', c20('electrical', 'antiblock-system-abs', 18)],
  rear_brake_hose: ['28142002044', c20('electrical', 'antiblock-system-abs', 17)],
  front_master_cylinder: ['28513001033', c20('brakes', 'front-brake-control', 1)],
  front_brake_lever: ['93713002033', c20('brakes', 'front-brake-control', 2)],
  rear_master_cylinder: ['28113060033', c20('brakes', 'rear-brake-control', 10)],
  rear_brake_reservoir: ['90113009000', c20('brakes', 'rear-brake-control', 8)],

  // bodywork and lighting (non-paint-specific)
  tank: ['28107013000', c20('fuel', 'tank-seat', 1)],
  seat: ['28607040000', c20('fuel', 'tank-seat', 20)],
  belly_guard: ['28108020000', c20('bodywork', 'mask-fenders', 35)],
  rear_fender: ['28104050000', c20('bodywork', 'mask-fenders', 6)],
  tail_light: ['28114040000', c20('electrical', 'lighting-system', 18)],
  'rear_indicator_-1': ['28114025000', c20('electrical', 'lighting-system', 12)],
  rear_indicator_1: ['28114026000', c20('electrical', 'lighting-system', 13)],
};

// Paint index 0: MY2022 white (documented by the MY2023 fiche white ABA/BH rows
// and the MY22–23 press photos/colour notes). Do not use MY2018 ABB white or the
// MY2020 silver BGA/KDA numbers here.
export const white = {
  'side_panel_-1': ['28108041000BH', c23('bodywork', 'side-trim', 6)],
  side_panel_1: ['28108042000BH', c23('bodywork', 'side-trim', 5)],
  front_fender: ['28108010000ABA', c23('bodywork', 'mask-fenders', 1)],
};

// Paint index 1: MY2020 adventure-silver-satin / dark-galvano scheme.
export const silver = {
  'side_panel_-1': ['28108041000KDA', c20('bodywork', 'side-trim', 6)],
  side_panel_1: ['28108042000KDA', c20('bodywork', 'side-trim', 5)],
  front_fender: ['28108010000KDB', c20('bodywork', 'mask-fenders', 1)],
};

export function applyFiche(b, colorIndex) {
  const paint = colorIndex === 1 ? silver : white;
  for (const [id, [partNo, ficheRef]] of Object.entries({ ...fiche, ...paint })) {
    const part = b.partById.get(id);
    if (!part) continue;
    if (!part.info) part.info = {};
    Object.assign(part.info, { partNo, fiche: ficheRef });
  }
}
