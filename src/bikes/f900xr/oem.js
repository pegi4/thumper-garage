// MY2020 K84, 0K21 ECE. References point to rows in the early BMW dealer
// fiche in research/bmw-f900xr/parts.json. A callout can have several rows.
export const catalogue = 'f-900-xr-0k21-0k23-ece';

const ref = (diagram, callout, partNo, label) =>
  [partNo, `${catalogue} ${diagram} #${callout}`, label];

const crank = ref('11_6698', '01', '11211541097', 'Crankshaft with drive gears');
const mainshaft = ref('23_1368', '01', '23008568647', 'Input shaft and gears');
const countershaft = ref('23_1368', '04', '23008568655', 'Output shaft and gears');
const clutch = ref('21_0335', '01', '21218565058', 'Complete clutch assembly');
const alternator = ref('12_2266', '01', '12317722639', 'Complete alternator');
const head = ref('11_6692', '01', '11129830233', 'Cylinder head');
const intakeBox = ref('13_1962', '01', '13718404341', 'Intake muffler');
const fuelPump = ref('16_1466', '01', '16149829183', 'Fuel pump assembly');
const throttle = ref('13_1968', '01', '13548564772', 'Throttle housing assembly');
const injectors = ref('13_1968', '02', '13648546484', 'Injection valve (two shown)');
const manifold = ref('18_1765', '01', '18518394361', 'EU5 manifold assembly');
const frontOutlet = ref('34_2527', '01', '34328402049', 'Front brake line with branches to both calipers');
const frontDisc = ref('34_2289', '07', '34118526575');
const frontPads = ref('34_2289', '09', '34118548028');
const barEnd = ref('32_2507', '02', '32718526494');
const barClamp = ref('32_2507', '06', '32718565014', 'Handlebar bridge');
const frontSensor = ref('34_2530', '02', '34528404803', 'Front wheel speed sensor with lead');
const rearSensor = ref('34_2531', '02', '34528404803', 'Rear wheel speed sensor with lead');
const rocker = ref('11_6703', '01', '11338405623');
const indicator = (diagram) => [ref(diagram, '01', '63138557188', 'LED turn indicator (each side)')];

export const fiche = {
  crankshaft: crank,
  camshaft_intake: ref('11_6701', '01', '11318387901'),
  camshaft_exhaust: ref('11_6701', '02', '11318387903'),
  cam_chain: ref('11_6701', '03', '11008404492'),
  oil_pump: ref('11_6761', '01', '11418359987'),
  water_impeller: ref('11_6705', '07', '11518392099'),
  cylinder_head: head,
  alternator_cover: ref('11_6696', '01', '11149829369'),
  oil_filler: ref('11_6757', '01', '11438526089'),
  starter_motor: ref('12_2211', '01', '12418567852'),
  water_pump: ref('11_6705', '05', '11518561947'),
  oil_cooler: ref('11_6780', '01', '17218389253'),
  oil_filter: ref('11_3820', '02', '11427721779'),

  frame: ref('46_2305', '01', '46518404143'),
  subframe: ref('46_2307', '01', '46518404202'),
  triple_top: ref('31_1356', '11', '31428404211'),
  triple_lower: ref('31_1356', '01', '31428404214'),
  fork_inner_left: ref('31_1866', '01', '31429467921'),
  fork_inner_right: ref('31_1866', '02', '31429467922'),
  front_valve: ref('36_2476', '03', '36317693061'),
  front_left_disc: frontDisc,
  front_right_disc: frontDisc,
  front_left_brake_pads: frontPads,
  front_right_brake_pads: frontPads,
  front_left_caliper: ref('34_2289', '01', '34118556205'),
  front_right_caliper: ref('34_2289', '02', '34118556206'),
  front_abs_ring: ref('34_2530', '01', '34529480186'),
  front_abs_sensor: frontSensor,
  swingarm: ref('33_2085', '01', '33357924406'),
  swingarm_pivot_bolt: ref('33_2085', '08', '33358389086'),
  rear_shock: ref('33_2086', '01', '33548394307'),
  rear_valve: ref('36_2480', '07', '36317693061'),
  front_sprocket: ref('33_2083', '14', '23008404494'),
  rear_sprocket: ref('33_2083', '09', '33818522841'),
  drive_chain: ref('33_2083', '01', '33818522842'),
  rear_disc: ref('34_2535', '01', '34217664102'),
  rear_brake_pads: ref('34_2535', '04', '34217107625'),
  rear_abs_ring: ref('34_2531', '01', '34529480186'),
  rear_abs_sensor: rearSensor,
  rear_master: ref('34_2526', '01', '34217692190'),
  sidestand: ref('46_2308', '05', '46538404253'),
  centerstand: ref('46_2324', '01', '46528404256'),

  exhaust_gasket: ref('18_1765', '22', '18518542088'),
  exhaust_heat_shield: ref('18_1765', '05', '18519899020'),
  exhaust_clamp: ref('18_1765', '11', '18518553721'),
  muffler: ref('18_1765', '08', '18518565022'),
  silencer_end_cap: ref('18_1765', '09', '18518358802'),
  silencer_protection: ref('18_1765', '10', '18518358801'),
  radiator_cap: ref('17_1763', '02', '17117914010'),
  airbox: intakeBox,
  air_filter: ref('13_1962', '02', '13728561572'),
  throttle_body: throttle,
  battery: ref('61_6257', '01', '61218389126'),
  starter_relay: ref('61_5404', '01', '61368354778'),
  regulator: ref('12_2259', '01', '12319467618'),

  fuel_tank: ref('16_1447', '01', '16118396860'),
  seat: ref('52_4670', '01', '52539480752'),
  grab_rail: ref('46_2299', '01', '46728409642'),
  chain_guard: ref('33_2084', '03', '46628396360'),

  handlebar: ref('32_2507', '01', '32719443134'),
  multicontroller: ref('32_2740', '04', '61317727498'),
  bar_end_left: barEnd,
  bar_end_right: barEnd,
  mirror_left: ref('51_8063', '01', '51169457555'),
  mirror_right: ref('51_8063', '01', '51169457556'),
  footpeg_left: ref('46_2309', '13', '46717700913'),
  footpeg_right: ref('46_2309', '13', '46717700914'),
  passenger_footpeg_left: ref('46_2309', '18', '46717728903'),
  passenger_footpeg_right: ref('46_2309', '18', '46717728904'),
  front_brake_lever: ref('32_2400', '07', '32728566734'),
  shift_arm: ref('23_1353', '01', '35218565167'),
  shift_rod: ref('23_1353', '05', '23418565157'),
  speedometer: ref('62_0796', '01', '62115B3EE98'),
  front_master_hose: ref('34_2527', '02', '34328402050'),
  rear_master_hose: ref('34_2528', '01', '34328402046'),
  rear_brake_hose: ref('34_2528', '05', '34328564350'),
  clutch_cable: ref('32_2510', '01', '32738405175'),
};

export const parentFiche = {
  cam_drive_sprocket: crank,
  primary_drive_gear: crank,
  primary_driven_gear: clutch,
  mainshaft,
  countershaft,
  selector_shaft: ref('23_1366', '07', '23008405397', 'Internal shift operating set'),
  shift_drum: ref('23_1366', '01', '23009443875', 'Cover with selector drum'),
  balance_drive: crank,
  alternator_rotor: alternator,
  stator: alternator,
  clutch_cover: ref('11_6697', '01', '11148392356', 'Black clutch cover'),
  front_master_cylinder: ref('32_2400', '01', '32728563845', 'Front brake master cylinder and lever assembly'),
  header: manifold,
  exhaust_catalyst: manifold,
  exhaust_link: manifold,
  fuel_injectors: throttle,
  front_brake_hose_joint: frontOutlet,
  front_abs_output: frontOutlet,
  front_brake_hose_left: frontOutlet,
  front_brake_hose_right: frontOutlet,
  front_abs_sensor_lead: frontSensor,
  rear_abs_sensor_lead: rearSensor,
};

const valveHardware = [
  ref('11_6703', '07', '11348396366', 'Valve spring'),
  ref('11_6703', '10', '11348562212', 'Upper spring plate'),
];

const piston = [
  ref('11_6700', '01', '11259829370', 'Piston (early fiche, listed NLA)'),
  ref('11_6700', '02', '11259829368', '86 mm ring set'),
  ref('11_6700', '03', '11258555206', '19 × 11 × 48 mm wrist pin'),
  ref('11_6700', '04', '11258555210', 'Wrist pin circlip'),
];

export const groupedFiche = {
  piston_1: piston,
  piston_2: piston,
  cam_chain_guides: [
    ref('11_6701', '10', '11008404491', 'Timing chain tensioner kit'),
    ref('11_6701', '11', '11008404490', 'Timing chain guide rail kit'),
  ],
  clutch_basket: [
    clutch,
    ref('21_0335', '03', '21219444590', 'Clutch package'),
  ],
  clutch_hub: [
    clutch,
    ref('21_0335', '04', '21218406741', 'Clutch disc set'),
  ],
  clutch_pressure_plate: [
    ref('21_0335', '05', '21219444591', 'Pressure plate kit'),
    ref('21_0335', '06', '21219444592', 'Retaining plate and spring kit'),
  ],
  shift_forks: [ref('23_1366', '04', '23008405398', 'Shift fork set')],
  sump: [ref('11_6695', '01', '11137107956', 'Outer oil pan')],
  frame_hardware: [
    ref('46_2305', '02', '46519909513', 'Front frame M12 × 100 screw'),
    ref('46_2305', '10', '46519909367', 'Front frame M12 × 40 screw'),
    ref('46_2307', '04', '46519909507', 'Rear frame M10 × 35 screw'),
    ref('33_2086', '03', '07119908207', 'Rear shock M12 × 75 screw'),
  ],
  handlebar_riser_left: [barClamp],
  handlebar_riser_right: [barClamp],
  airbox_lid: [ref('13_1962', '03', '13718561571', 'Filter retaining frame')],
  footrest_carrier_left: [
    ref('46_2309', '01', '46718404015', 'Left footrest plate'),
    ref('46_2309', '10', '46718404018', 'Left heel guard'),
  ],
  footrest_carrier_right: [
    ref('46_2309', '10', '46718404021', 'Right heel guard'),
  ],
  ignition_switch: [
    ref('51_0602', '01', '51257108720', 'Keyed ignition lock with immobilizer ECU'),
    ref('51_0602', '05', '51258405082', 'Steering lock'),
  ],
  front_axle: [
    ref('36_2476', '02', '36317925192', 'Quick-release axle'),
    ref('36_2476', '06', '36318551385', 'Wheel spacer bush'),
    ref('36_2476', '07', '36318544127', 'Axle bush'),
  ],
  rear_axle: [
    ref('36_2480', '10', '33177718528', 'Rear axle shaft'),
    ref('36_2480', '05', '36318562657', 'Inner spacer bush'),
    ref('36_2480', '09', '36318555423', 'Outer spacer bush'),
  ],
  rear_caliper: [
    ref('34_2535', '03', '34219467615', 'Rear caliper'),
    ref('34_2535', '08', '34219467609', 'Rear caliper carrier'),
  ],
  oxygen_sensors: [
    ref('18_1765', '02', '11788405117', '625 mm oxygen sensor'),
    ref('18_1765', '03', '11788393838', '500 mm oxygen sensor'),
  ],
  silencer_hanger: [
    ref('18_1765', '12', '18217717852', 'Mount isolator'),
    ref('18_1765', '15', '18518393198', 'Exhaust bracket'),
    ref('18_1765', '17', '18518358803', 'Holder'),
  ],
  thermostat: [
    ref('11_6762', '01', '11518534215', 'Thermostat housing'),
    ref('11_6762', '03', '11518534213', 'Thermostat cover'),
    ref('11_6762', '04', '11518534211', 'Thermostat insert'),
    ref('11_6762', '06', '13627580635', 'Coolant temperature sensor'),
  ],
  coolant_hoses: [
    ref('17_1243', '01', '17128404411', 'Coolant supply hose'),
    ref('17_1243', '03', '17128404412', 'Coolant bleed hose'),
    ref('17_1243', '09', '17128404410', 'Coolant return hose'),
  ],
  coolant_reservoir: [
    ref('17_1244', '01', '17139480180', 'Coolant expansion tank'),
    ref('17_1243', '07', '17138565246', 'Overflow hose'),
  ],
  intake_snorkels: [
    ref('13_1962', '11', '13718558947', 'Left intake snorkel'),
    ref('13_1962', '11', '13718558948', 'Right intake snorkel'),
  ],
  fuel_pump: [fuelPump, ref('16_1466', '03', '16148394224', 'Float level sensor')],
  intake_manifolds: [
    ref('11_6779', '01', '11008569335', 'Intake manifold'),
    ref('11_6779', '03', '11617680689', '61 mm manifold clamp'),
  ],
  fuel_injectors: [injectors],
  battery_holder: [
    ref('61_6640', '01', '61218404130', 'Battery hold-down'),
    ref('61_6640', '02', '61218404131', 'Battery hold-down cover'),
  ],
  plate_holder: [
    ref('46_2292', '02', '46628396362', 'Rear wheel cover extension'),
    ref('63_2208', '01', '63148564665', 'Licence plate adaptor'),
    ref('63_2208', '03', '63147671349', 'Rear reflector'),
  ],
  signals_front: indicator('63_2658'),
  signals_rear: indicator('63_2718'),
  meter_mounting_hardware: [
    ref('62_0796', '02', '62117921840', 'Instrument circlip'),
    ref('62_0796', '03', '46631233200', 'Instrument rubber grommet'),
  ],
  rear_brake_reservoir: [
    ref('34_2526', '07', '34318392259', 'Rear brake fluid expansion tank'),
    ref('34_2526', '05', '34322314742', '6 × 10 mm reservoir feed hose'),
  ],
};

for (const n of [1, 2, 3, 4, 5, 6]) {
  parentFiche[`main_gear_${n}`] = mainshaft;
  parentFiche[`counter_gear_${n}`] = countershaft;
}
for (const [type, valve] of [
  ['intake', ref('11_6703', '04', '11349457142', 'Intake valve')],
  ['exhaust', ref('11_6703', '05', '11349457143', 'Exhaust valve')],
]) {
  for (const suffix of ['1_1', '1_2', '2_1', '2_2']) {
    groupedFiche[`valve_${type}_${suffix}`] = [valve, ...valveHardware];
    fiche[`follower_${type}_${suffix}`] = rocker;
  }
}

const finish = (diagram, front, rear) => ({
  tank_cover: ref(diagram, '02', '46639444484'),
  front_rim: ref('36_2476', '01', front),
  rear_rim: ref('36_2480', '01', rear),
});

const frontStay = ref('46_2311', '01', '46638403876', 'Front panel carrier');
const chin = ref('46_2279', '01', '46638403856', 'Lower front fairing cover');
const windscreenAdjuster = ref('46_2300', '01', '46638403954', 'Windscreen adjuster');
const forkCover = ref('46_2302', '01', '46618396358', 'Fork protector');
const lowerFender = ref('46_2302', '06', '46618396343', 'Lower front fender');
const outerForkHardware = [
  ref('31_1410', '02', '31428356856', 'Fork cap'),
  ref('31_1410', '08', '31428358657', 'Fork seal set'),
];
// Both outer selections include the cap and seals, and use the same tube.
const outerFork = tubeNo => [
  ref('31_1410', '01', tubeNo, 'Fixed outer fork tube'),
  ...outerForkHardware,
];
const fenderAndPanels = (diagram, left, right, bridge, tailLeft, tailRight, fender) => ({
  fairing_L: [
    ref(diagram, '03', left, 'Painted left side fairing'),
    ref('46_2276', '01', '46639480189', 'Left front-fairing panel'),
  ],
  fairing_R: [
    ref(diagram, '03', right, 'Painted right side fairing'),
    ref('46_2276', '02', '46639480190', 'Right front-fairing panel'),
  ],
  radiator_trim_L: [
    ref(diagram, '04', '46639444485', 'Granite Grey left grille cover'),
    ref('46_2312', '01', '46638403915', 'Left air duct cover'),
  ],
  radiator_trim_R: [
    ref(diagram, '04', '46639444486', 'Granite Grey right grille cover'),
    ref('46_2312', '01', '46638403916', 'Right air duct cover'),
  ],
  fairing_upper: [ref(diagram, '01', bridge, 'Painted upper trim cover'), frontStay, chin],
  tail: [
    ref(diagram, '05', tailLeft, 'Painted left rear side panel'),
    ref(diagram, '05', tailRight, 'Painted right rear side panel'),
    ref('46_2292', '01', '46628396361', 'Under-tail wheel cover'),
  ],
  front_fender: [ref(diagram, '06', fender, 'Painted upper front fender'), forkCover, lowerFender],
});

export const paintFiche = [
  finish('51_z010', '36318531205', '36318567893'),
  finish('51_a906', '36318550395', '36319457007'),
];
export const paintGroupedFiche = [
  {
    ...fenderAndPanels('51_z010', '46639444493', '46639444494', '46639444480',
      '46639444509', '46639444510', '46619444428'),
    fork_outer_left: outerFork('31428358765'),
    fork_outer_right: outerFork('31428358765'),
    windscreen: [ref('46_2301', '01', '46638403847', '320 mm clear windscreen'), windscreenAdjuster],
  },
  {
    ...fenderAndPanels('51_a906', '46639444495', '46639444496', '46639444481',
      '46639444511', '46639444512', '46619444477'),
    fork_outer_left: outerFork('31429467894'),
    fork_outer_right: outerFork('31429467894'),
    windscreen: [windscreenAdjuster],
  },
];

// Some callouts are drawn without a corresponding orderable row (for example
// the connecting rods, pump drive and tail lamp). The launch spark plug is
// LMAR8J-9E, while the sole plug row in the early series fiche is LMAR9J-9E.
// Other rows lack the options needed to identify the modeled variant, such as
// the fuel lid, control switches, wiring looms and headlamp.
const notes = {
  frame: 'BMW service replacement frame without VIN.',
  speedometer: 'This TFT entry is listed as no longer available by the dealer.',
  front_master_cylinder: 'Callout 01 is the complete assembly in the illustration, labelled Handbrake lever in the catalogue.',
};
const formatReference = ([partNo, location, label]) => `${label} ${partNo} (${location})`;

export function applyFiche(b, colorIndex = 0) {
  const painted = paintFiche[colorIndex];
  const paintedGroups = paintGroupedFiche[colorIndex];
  for (const [id, part] of b.partById) {
    const direct = painted?.[id] ?? fiche[id];
    const parent = parentFiche[id];
    const group = paintedGroups?.[id] ?? groupedFiche[id];
    if (!direct && !parent && !group) continue;
    const info = part.info ??= {};
    if (direct) [info.partNo, info.fiche] = direct;
    if (parent) info.OEM_parent = formatReference(parent);
    if (group) info.OEM_components = group.map(formatReference).join(' · ');
    if (id === 'windscreen') {
      if (colorIndex === 1) info.OEM_note = 'The early fiche does not list a part number for the tinted Sport screen.';
      else delete info.OEM_note;
    }
    if (notes[id]) info.OEM_note = notes[id];
  }
}
