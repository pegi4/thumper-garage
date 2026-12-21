// MY2024 EU Vitpilen 401, model F1303X1. References use the exact diagram
// locations from research/husqvarna-vitpilen401/parts.json (C8-WCM-2024-VIT).
// Each direct reference identifies the named part sold by Husqvarna. Parent
// references identify the larger service assembly for a modeled subpart.
// Grouped selections list individual parts when there is no one-to-one match.
const diagram = (group, assembly) => (ref, partNo, label) =>
  [partNo, `C8-WCM-2024-VIT ${group} ${assembly} #${ref}`, label];
const crank = diagram('engine', 'crankshaft-piston');
const balance = diagram('engine', 'balancer-shaft');
const cylinder = diagram('engine', 'cylinder');
const head = diagram('engine', 'cylinder-head');
const timing = diagram('engine', 'timing-drive');
const valve = diagram('engine', 'valve-drive');
const ignition = diagram('electrical', 'ignition-system');
const caseHalves = diagram('engine', 'engine-case');
const clutchCover = diagram('engine', 'clutch-cover');
const water = diagram('engine', 'water-pump');
const oil = diagram('engine', 'lubricating-system');
const starter = diagram('drivetrain', 'electric-starter');
const clutch = diagram('drivetrain', 'clutch');
const input = diagram('drivetrain', 'transmission-i-main-shaft');
const output = diagram('drivetrain', 'transmission-ii-countershaft');
const shift = diagram('drivetrain', 'shifting-mechanism');
const frame = diagram('frame', 'frame');
const fork = diagram('front', 'front-fork-triple-clamp');
const swingarm = diagram('rear', 'swing-arm');
const shock = diagram('electrical', 'shock-absorber');
const stand = diagram('controls', 'side-center-stand');
const frontWheel = diagram('wheels', 'front-wheel');
const rearWheel = diagram('wheels', 'rear-wheel');
const frontCaliper = diagram('brakes', 'front-brake-caliper');
const rearCaliper = diagram('brakes', 'rear-brake-caliper');
const frontBrake = diagram('brakes', 'front-brake-control');
const rearBrake = diagram('brakes', 'rear-brake-control');
const abs = diagram('electrical', 'abs');
const exhaust = diagram('exhaust', 'exhaust-system');
const cooling = diagram('cooling', 'cooling-system');
const intake = diagram('fuel', 'air-filter');
const throttle = diagram('fuel', 'throttle-body');
const pump = diagram('fuel', 'fuel-pump');
const evap = diagram('fuel', 'evaporative-canister');
const battery = diagram('electrical', 'battery');
const wiring = diagram('electrical', 'wiring-harness');
const tankSeat = diagram('fuel', 'tank-seat');
const cover = diagram('bodywork', 'cover');
const plastics = diagram('bodywork', 'mask-fenders');
const lights = diagram('electrical', 'lighting-system');
const controls = diagram('controls', 'handlebar-controls');
const footpegs = diagram('controls', 'footpegs');
const instruments = diagram('electrical', 'instruments-lock-system');

const balanceAssembly = balance(1, '96330057033', 'Balance shaft assembly');
const crankAssembly = crank(1, '96330018033', 'Crankshaft assembly with balance drive gear');
const intakeCam = timing(1, '96336009033', 'Intake camshaft assembly');
const exhaustCam = timing(2, '96336010033', 'Exhaust camshaft assembly');
const mainshaft = input(1, '96333001000', 'Input shaft with integral first gear');
const thirdFourth = input(10, '96333003000', 'Combined third/fourth drive gear');
const rearMaster = rearBrake(1, 'A61713060033', 'Rear master cylinder and reservoir assembly');
const wheelSensor = abs(16, '96342025000', 'Wheel speed sensor with lead');
const eThrottle = controls(17, 'A61711012044', 'Electronic throttle and right switch set');
const leftSwitch = controls(18, '96311070000', 'Left handlebar switch with lead');
const clutchCable = controls(21, '28802090000', 'Clutch cable assembly');
const mainLoom = wiring(1, '96311075000', 'Main wiring harness');
const indicatorPair = [
  lights(2, '28114025000', 'Left turn signal'),
  lights(3, '28114026000', 'Right turn signal'),
];

export const fiche = {
  crankshaft: crankAssembly,
  conrod: crank(13, '96330015033'),
  piston: crank(17, '90230007200'),
  wrist_pin: crank(20, '90230033000'),
  crank_timing_gear: crank(8, '90236014000'),
  primary_gear: crank(9, '96332023033'),
  balancer: balanceAssembly,
  magneto_rotor: ignition(13, '96339005000'),
  stator: ignition(9, '96339004000'),
  starter_motor: starter(1, '96340001000'),
  oil_pump_idler: oil(18, '96338006000'),
  oil_pump_driven: oil(8, '96338001000'),
  oil_pump_shaft: oil(19, '96338002000'),
  oil_filter_cover: oil(15, '96338041000C1'),
  water_pump_rotor: water(8, '96235055000'),
  water_pump_cover: water(1, '96335052000C1'),
  clutch_cover: clutchCover(1, '96330001033JA'),
  clutch_release: clutchCover(2, '96332048033'),
  oil_filler: clutchCover(6, '96330020000'),
  stator_cover: ignition(1, '96330002133JA'),
  cylinder_head: head(1, '96336020033C1'),
  valve_cover: head(10, '96336052000C1'),
  valve_intake_left: valve(2, '90236030000'),
  valve_intake_right: valve(2, '90236030000'),
  valve_exhaust_left: valve(1, '93836031000'),
  valve_exhaust_right: valve(1, '93836031000'),
  camshaft_intake: intakeCam,
  camshaft_exhaust: exhaustCam,
  cam_chain: timing(14, '96336013000'),
  clutch_basket: clutch(1, '96332001000'),
  clutch_friction_plates: clutch(6, '96332011044'),
  clutch_pressure_plate: clutch(9, '90232103000'),
  mainshaft,
  countershaft: output(1, '96333010033'),
  gear_2_input: input(13, '90233002000'),
  gear_5_input: input(7, '96333005000'),
  gear_6_input: input(12, '96333006000'),
  gear_1_output: output(12, '90233011000'),
  gear_2_output: output(3, '96333012000'),
  gear_3_output: output(7, '96333013000'),
  gear_4_output: output(5, '96333014000'),
  gear_5_output: output(10, '96333015000'),
  gear_6_output: output(4, '96333016000'),
  shift_shaft: shift(1, '96334005033'),
  shift_drum: shift(23, '96334012000'),

  frame: frame(1, '96303001000C1'),
  subframe: frame(2, 'A61703002000C1'),
  triple_top: fork(5, 'A61701034032C1'),
  triple_lower: fork(3, '96301031032C1'),
  swingarm: swingarm(1, '96304030000C1'),
  swingarm_pivot_bolt: swingarm(14, '96304037000'),
  rear_shock: shock(1, 'A617C432X313102'),
  sidestand: stand(1, '96303023000'),

  front_rim: frontWheel(1, 'A61609001044C1'),
  front_valve: frontWheel(6, '90109076000'),
  front_right_disc: frontWheel(8, 'A61709060000'),
  front_right_caliper: frontCaliper(1, '96313015000'),
  front_right_brake_pads: frontCaliper(3, '90813030000'),
  front_abs_ring: frontWheel(10, '94542020000'),
  front_abs_sensor: wheelSensor,
  rear_rim: rearWheel(1, 'A61610001044C1'),
  rear_valve: rearWheel(16, '90109076000'),
  rear_sprocket: rearWheel(23, '96310051043'),
  front_sprocket: output(17, '96333029014'),
  drive_chain: rearWheel(97, '76910065118'),
  rear_disc: rearWheel(9, '96310060000'),
  rear_caliper: rearCaliper(1, '96313080000'),
  rear_brake_pads: rearCaliper(2, '90113090000'),
  // The rear-wheel diagram calls this the front sensor wheel and assigns it
  // to the rear encoder here. Both wheel diagrams use the same part number.
  rear_abs_ring: rearWheel(7, '94542020000'),
  rear_abs_sensor: wheelSensor,

  exhaust_gasket: exhaust(11, '96305004000'),
  header: exhaust(12, '96305107000'),
  oxygen_sensor_upstream: exhaust(9, '96341190000'),
  oxygen_sensor_downstream: exhaust(10, '96341090000'),
  header_shield: exhaust(23, 'A61705030000'),
  muffler: exhaust(1, '96305050000'),

  radiator: cooling(1, '96335010000'),
  radiator_cap: cooling(2, '90135016100'),
  coolant_reservoir: cooling(14, '96335065000'),
  air_filter: intake(2, '96306015000'),
  airbox_lid: intake(4, '96306003010'),
  throttle_body: throttle(1, '96341001033'),
  fuel_injector: throttle(8, '96341023000'),
  fuel_pump: pump(1, 'A61707088000'),
  fuel_hose: pump(7, '96307016000'),
  evap_canister: evap(1, '96315001000'),
  battery: battery(7, '90611053000'),
  horn: wiring(17, '28111060000'),
  horn_bracket: frame(7, 'A61711061033'),
  starter_relay: wiring(28, '93011058000'),
  ecu: throttle(17, '96341031000'),
  regulator: wiring(19, '96311034000'),
  wire_loom: mainLoom,

  fuel_tank: tankSeat(1, 'A61707013000C1'),
  tank_cover: cover(9, 'A61708052000AC'),
  headlight: lights(1, 'A61714001000'),
  taillight: lights(7, 'A61714040000'),
  rear_hugger: swingarm(19, 'A61704050000'),

  handlebar: controls(1, 'A61702101000'),
  grip_left: controls(15, 'A61702039000'),
  bar_end_left: controls(11, '28102004000'),
  bar_end_right: controls(11, '28102004000'),
  switch_left: leftSwitch,
  clutch_lever: controls(13, '96302042000'),
  mirror_left: controls(20, 'A61712040000'),
  mirror_right: controls(19, 'A61712041000'),
  grip_right: controls(16, 'A61702010044'),
  footpeg_left: footpegs(10, '93003140033'),
  footpeg_right: footpegs(9, '93003141033'),
  passenger_footpeg_left: footpegs(12, '93003150033'),
  passenger_footpeg_right: footpegs(11, '93003151033'),
  rear_brake_pedal: rearBrake(9, 'A61713050044'),
  shift_lever: shift(10, 'A61734031033'),
  shift_rod: shift(9, 'A61734036033'),
  shift_arm: shift(7, '93034031010'),
  speedometer: instruments(1, 'A61714069000'),
  instrument_mount: plastics(56, 'A61714060000'),
  front_master_cylinder: frontBrake(1, '96313001033'),
  front_brake_lever: frontBrake(2, '96313002044'),
  abs_modulator: abs(1, '96342031044'),
  front_master_hose: abs(3, 'A61742001010'),
  front_brake_hose: abs(5, 'A61742003010'),
  rear_master_hose: abs(4, 'A61742002010'),
  rear_brake_hose: abs(6, '96342004010'),
  clutch_cable: clutchCable,
};

// Dark index 0 is a photographic estimate. These finished and decalled
// pieces apply only to the stock white/yellow model at index 1.
export const stockPaint = {
  tank_cover_l: cover(2, 'A61708062010ACA'),
  tank_cover_r: cover(1, 'A61708063010ACA'),
  radiator_trim_l: cover(16, 'A61735031000CCB'),
  radiator_trim_r: cover(15, 'A61735032000CCB'),
};

const crankcase = caseHalves(1, '96330000144C1', 'Complete crankcase');
const lockKit = instruments(6, 'A61711066044', 'Matched lock set');
const leftFork = fork(2, 'A61701001000', 'Complete left fork leg');
const rightFork = fork(1, 'A61701002000', 'Complete right fork leg');

export const parentFiche = {
  balancer_drive: crankAssembly,
  crankcase_left: crankcase,
  crankcase_right: crankcase,
  cylinder: cylinder(1, '96330038000C1', 'Cylinder and piston kit'),
  cam_sprocket_intake: intakeCam,
  cam_sprocket_exhaust: exhaustCam,
  gear_1_input: mainshaft,
  gear_3_input: thirdFourth,
  gear_4_input: thirdFourth,
  fork_outer_left: leftFork,
  fork_inner_left: leftFork,
  fork_outer_right: rightFork,
  fork_inner_right: rightFork,
  fuel_cap: lockKit,
  ignition_switch: lockKit,
  switch_right: eThrottle,
  clutch_perch: controls(12, '96302031000', 'Complete clutch perch and lever'),
  rear_master: rearMaster,
  rear_brake_reservoir: rearMaster,
  clutch_cable_ferrule: clutchCable,
  clutch_inner_wire: clutchCable,
  switch_loom_left: leftSwitch,
  throttle_loom: eThrottle,
  meter_loom: mainLoom,
  front_abs_sensor_lead: wheelSensor,
  rear_abs_sensor_lead: wheelSensor,
};

const springHardware = [
  valve(5, '90236028010', 'Valve spring set'),
  valve(3, '90236036000', 'Valve spring seat'),
  valve(6, '90236032000', 'Spring retainer'),
];
const follower = valve(9, '90136060000', 'Cam follower');
const coil = ignition(18, '96339006000', 'Ignition coil and plug lead');

const footrestCarrier = (holderRef, holderNo, guardRef, guardNo) => [
  footpegs(holderRef, holderNo, 'Footrest holder'),
  footpegs(guardRef, guardNo, 'Heel guard'),
];

export const groupedFiche = {
  oil_pump: [
    oil(3, '96338011000', 'Feed pump rotors'),
    oil(2, '96338009000', 'Evacuation pump rotors'),
    oil(1, '96338008000', 'Evacuation pump cover'),
  ],
  spark_plug: [
    ignition(22, '93839093000', 'Spark plug'),
    coil,
    ignition(21, '90239090001', 'Spark plug boot gasket'),
  ],
  valve_spring_intake_left: springHardware,
  valve_spring_intake_right: springHardware,
  valve_spring_exhaust_left: springHardware,
  valve_spring_exhaust_right: springHardware,
  rocker_intake: [follower, valve(10, '90236056000', 'Valve lever shaft')],
  rocker_exhaust: [
    follower,
    valve(13, '90236060000', 'Other exhaust valve lever'),
    valve(10, '90236056000', 'Valve lever shaft'),
  ],
  cam_chain_guides: [
    timing(11, '96336004000', 'Upper guide'),
    timing(13, '96336001000', 'Tight side guide'),
    timing(15, '96336002033', 'Slack side guide'),
  ],
  clutch_pack: [
    clutch(2, '90232102000', 'Clutch inner hub'),
    clutch(5, '90232010100', 'Intermediate disc A'),
    clutch(7, '90232110000', 'Intermediate disc B'),
    clutch(10, '96332005000', 'Clutch spring'),
  ],
  shift_forks: [
    shift(18, '96334001000', 'Input shift fork'),
    shift(16, '96334002000', 'Output shift fork (two shown)'),
  ],
  front_axle: [
    frontWheel(14, '93009081100', 'Front axle'),
    frontWheel(13, '94509012000', 'Collar'),
    frontWheel(5, '94509011000', 'Spacer'),
  ],
  rear_axle: [
    rearWheel(29, '96310085000', 'Rear axle'),
    rearWheel(14, 'A61710011000', 'Collar'),
    rearWheel(25, 'A61710016000', 'Spacer'),
  ],
  exhaust_clamp: [
    exhaust(15, '96305051000', 'Muffler clamp'),
    exhaust(14, '94305050172', 'Exhaust joint gasket'),
  ],
  silencer_protection: [
    exhaust(22, 'A61705032033', 'Outlet shield assembly'),
    exhaust(7, '96305090000', 'Muffler shield'),
  ],
  silencer_hanger: [
    exhaust(4, '90205068000', 'Bottom damper'),
    exhaust(16, '93805096000', 'Muffler damper'),
    exhaust(18, '90205086001', 'Mounting spacer'),
  ],
  radiator_fan: [cooling(8, '95835041044', 'Radiator fan (two shown)')],
  thermostat: [
    head(24, '96235014000', 'Thermostat cover'),
    head(25, '96335017000', 'Thermostat unit'),
  ],
  coolant_hoses: [
    cooling(12, '96335024000', 'Upper radiator pipe'),
    cooling(13, '96335025000', 'Lower radiator pipe'),
    cooling(23, 'J600001041700', 'Radiator to expansion tank pipe'),
  ],
  airbox: [
    intake(1, '96306001000', 'Air filter box'),
    intake(27, '96306040000', 'Intake duct'),
    intake(7, '90141071000', 'Pressure and temperature sensor'),
  ],
  intake_manifold: [
    throttle(11, '96336044000', 'Intake pipe'),
    intake(9, '96306026000', 'Connecting tube'),
  ],
  battery_holder: [
    battery(5, '96311054000', 'Battery case'),
    battery(3, '96311054010', 'Battery rubber holder'),
  ],
  ignition_coil: [coil, ignition(19, '96339006050', 'Ignition coil cover')],
  main_harness: [
    wiring(4, '96311059000', 'Starter cable'),
    wiring(5, '96311098000', 'Earth cable'),
    wiring(11, '96311097000', 'Earth cable'),
  ],
  seat: [
    tankSeat(12, 'A61707040000', 'Seat assembly'),
    tankSeat(21, 'A61707047080', 'Seat strap'),
  ],
  tail: [
    plastics(10, 'A61708019000', 'Undertray'),
    plastics(11, 'A61708018010', 'Seat cowl'),
    plastics(12, 'A61708013000', 'Rear fender'),
  ],
  plate_holder: [
    plastics(20, 'A61708015000', 'Rear plate holder'),
    plastics(16, 'A61708015010', 'Plate-holder cover'),
    plastics(17, 'A61708028000', 'Plate-holder structure'),
    lights(11, '28114047000', 'Plate light'),
    lights(13, '28112080000', 'Red rear reflector'),
  ],
  signals_front: indicatorPair,
  signals_rear: indicatorPair,
  front_fender: [
    plastics(1, 'A61708110000CC', 'Front fender'),
    plastics(2, 'A61708109020', 'Right fork-leg brace'),
    plastics(3, 'A61708109010', 'Left fork-leg brace'),
  ],
  chain_guard: [
    swingarm(17, '96304060000', 'Outer chain cover'),
    swingarm(10, '96304066000', 'Chain slider'),
    swingarm(15, '96304066010', 'Chain slider shield'),
  ],
  footrest_carrier_left: footrestCarrier(2, 'A61703038000', 4, 'A61703038050'),
  footrest_carrier_right: footrestCarrier(1, 'A61703039000', 3, 'A61703039050'),
  passenger_footrest_carrier_left: footrestCarrier(6, 'A61703048000', 8, 'A61703048050'),
  passenger_footrest_carrier_right: footrestCarrier(5, 'A61703049000', 7, 'A61703049050'),
};

// No sufficiently specific diagram reference for the model's mixed frame
// hardware, tyres, lower engine guard or the modeled fork brake hose guide.
const notes = {
  piston: 'The 89 mm piston kit includes rings, pin and clips.',
  oxygen_sensor_upstream: 'Upstream position inferred from the Gen 2 exhaust research.',
  oxygen_sensor_downstream: 'Downstream position inferred from the Gen 2 exhaust research.',
};

const formatReference = ([partNo, ficheRef, label]) => `${label} ${partNo} (${ficheRef})`;

export function applyFiche(b, colorIndex) {
  for (const [id, part] of b.partById) {
    const direct = (colorIndex === 1 ? stockPaint[id] : undefined) ?? fiche[id];
    const parent = parentFiche[id];
    const components = groupedFiche[id];
    if (!direct && !parent && !components) continue;
    const info = part.info ??= {};
    if (direct) [info.partNo, info.fiche] = direct;
    if (parent) info.OEM_parent = formatReference(parent);
    if (components) info.OEM_components = components.map(formatReference).join(' · ');
    if (notes[id]) info.OEM_note = notes[id];
  }
}
