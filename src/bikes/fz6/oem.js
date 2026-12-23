// Selected Yamaha FZ6-S Fazer 2005 5VX6 (EU/UK) OEM references.
//
// Primary source: research/yamaha-fz6-fazer/data/catalogue_fz6fazer_2005_5vx6.json
// (Yamaha parts catalogue 1D5VX-352S1 / 5VX6). Every entry is
// [partNo, "5VX6 fig <fig> <figTitle> #<ref>"], naming the exact catalogue
// figure, assembly title and reference so it can be checked without loading the
// research JSON in the app.
//
// Deliberately omitted where one selectable 3D part spans several distinct
// service parts or where no separate service part exists: crankcase upper/lower/
// sump/cylinder block (one cpl. crankcase), oil filter + cooler, coolant hoses,
// battery box/cover, ignition coils (two different coils), ignition switch/ECU
// immobilizer kit, fuel injector rack + rail, fuel feed/return hoses, intake
// manifolds (two joint numbers), air induction valve + reed covers, main wiring
// harness battery/starter cables, meter/switch leads and meter mounting
// hardware, timing-chain guides/tensioner, crank timing sprocket (not listed
// separately), primary gears integral with shafts or basket, oil-pump drive
// sprocket, shift forks, silencer stays, exhaust link (part of muffler assy),
// exhaust slip-joint bands, frame hardware, and handlebar lower risers. Also
// omitted: fasteners as stand-ins for assemblies and parts from other FZ6 years
// or the naked FZ6-N.

const CAT = '5VX6';
const titles = {
  1: 'CILINDRO',
  2: 'CIGUENAL & PISTON',
  3: 'VALVULA',
  4: 'ARBOL DE LEVAS & CADENA',
  5: 'BOMBA DE AGUA',
  6: 'RADIADOR & MANGUERA',
  7: 'BOMBA DE ACEITE',
  8: 'FILTRO ACEITE',
  9: 'ADMISION',
  10: 'ADMISION 2',
  11: 'SYSTEMA DE INDUCCION DE AIRE',
  12: 'DESCARGA',
  13: 'CARTER',
  14: 'CUBIERTA DE CARTER 1',
  15: 'ARRANQUE',
  16: 'EMBRAGUE',
  17: 'TRANSMISION',
  18: 'LEVA DE CAMBIO & HORQUILLA',
  19: 'EJE DE CAMBIO & PEDAL',
  20: 'CUADRO',
  21: 'GUARDABARRO',
  22: 'CUBIERTA LATERAL',
  23: 'BRAZO TRASERO',
  24: 'SUSPENSION TRASERO',
  25: 'DIRECCION',
  26: 'HORQUILLA DELANTERA',
  27: 'DEPOSITO DE COMBUSTIBLE',
  28: 'ASIENTO',
  29: 'RUEDA DELANTERA',
  30: 'CALIBRE FRENO DELANTERA',
  31: 'RUEDA TRASERA',
  32: 'CALIBRE FRENO TRASERA',
  33: 'MANILLAR & CABLE',
  34: 'CILINDRO MAESTRO DELANTERO',
  35: 'SOPORTE & APOYAPIE',
  36: 'CILINDRO MAESTRO TRASERO',
  37: 'BOVEDA 1',
  38: 'GENERADOR',
  39: 'MOTOR DE ARRANQUE',
  40: 'LUZ DE DESTELLADOR',
  41: 'MEDIDOR',
  42: 'FARO DELANTERO',
  43: 'LUZ DE COLA',
  44: 'INTERRUPTOR DE MANILLAR&PALANC',
  45: 'EQUIPO ELECTRICO 1',
  46: 'EQUIPO ELECTRICO 2',
};
const f = (fig, ref) => `${CAT} fig ${fig} ${titles[fig]} #${ref}`;

export const fiche = {
  // engine - crank, piston, cylinder head, valvetrain
  crankshaft: ['5SL-11411-00', f(2, 1)],
  conrod_1: ['5VX-11650-00', f(2, 2)],
  conrod_2: ['5VX-11650-00', f(2, 2)],
  conrod_3: ['5VX-11650-00', f(2, 2)],
  conrod_4: ['5VX-11650-00', f(2, 2)],
  piston_1: ['5SL-11631-00', f(2, 6)],
  piston_2: ['5SL-11631-00', f(2, 6)],
  piston_3: ['5SL-11631-00', f(2, 6)],
  piston_4: ['5SL-11631-00', f(2, 6)],
  cylinder_head: ['5VX-11101-01', f(1, 1)],
  valve_cover: ['5VX-11191-00', f(1, 14)],
  valve_intake_1_1: ['5SL-12111-10', f(3, 1)],
  valve_intake_1_2: ['5SL-12111-10', f(3, 1)],
  valve_intake_2_1: ['5SL-12111-10', f(3, 1)],
  valve_intake_2_2: ['5SL-12111-10', f(3, 1)],
  valve_intake_3_1: ['5SL-12111-10', f(3, 1)],
  valve_intake_3_2: ['5SL-12111-10', f(3, 1)],
  valve_intake_4_1: ['5SL-12111-10', f(3, 1)],
  valve_intake_4_2: ['5SL-12111-10', f(3, 1)],
  valve_exhaust_1_1: ['5SL-12121-10', f(3, 2)],
  valve_exhaust_1_2: ['5SL-12121-10', f(3, 2)],
  valve_exhaust_2_1: ['5SL-12121-10', f(3, 2)],
  valve_exhaust_2_2: ['5SL-12121-10', f(3, 2)],
  valve_exhaust_3_1: ['5SL-12121-10', f(3, 2)],
  valve_exhaust_3_2: ['5SL-12121-10', f(3, 2)],
  valve_exhaust_4_1: ['5SL-12121-10', f(3, 2)],
  valve_exhaust_4_2: ['5SL-12121-10', f(3, 2)],
  camshaft_intake: ['5VX-12170-00', f(4, 1)],
  camshaft_exhaust: ['5VX-12180-00', f(4, 2)],
  cam_chain: ['94591-49120', f(4, 5)],
  spark_plug_1: ['94701-00403', f(1, 12)],
  spark_plug_2: ['94701-00403', f(1, 12)],
  spark_plug_3: ['94701-00403', f(1, 12)],
  spark_plug_4: ['94701-00403', f(1, 12)],

  // engine - covers, ignition, starting, lubrication
  alternator_cover: ['5VX-15411-00', f(14, 1)],
  ignition_cover: ['5VX-15418-00', f(14, 6)],
  clutch_cover: ['5VX-15421-00', f(14, 8)],
  sprocket_cover: ['5VX-15418-00', f(14, 6)],
  water_pump: ['5VX-12421-00', f(5, 1)],
  alternator_rotor: ['5VX-81450-00', f(38, 1)],
  stator: ['5VX-81410-00', f(38, 6)],
  starter_motor: ['5EB-81890-00', f(39, 1)],
  oil_pump: ['5MT-13300-00', f(7, 1)],
  pump_chain: ['94580-25080', f(7, 6)],

  // drivetrain - clutch, gearbox, final drive
  clutch_basket: ['5VX-16150-00', f(16, 1)],
  clutch_hub: ['5VX-16371-00', f(16, 3)],
  clutch_pressure_plate: ['5EB-16351-01', f(16, 9)],
  mainshaft: ['5SL-17411-00', f(17, 1)],
  countershaft: ['5SL-17421-00', f(17, 16)],
  main_gear_2: ['5SL-17121-00', f(17, 11)],
  // One combined 3rd/4th pinion in the catalogue serves the two 3D gears.
  main_gear_3: ['5SL-17131-20', f(17, 6)],
  main_gear_4: ['5SL-17131-20', f(17, 6)],
  main_gear_5: ['5VX-17151-00', f(17, 3)],
  main_gear_6: ['5SL-17161-00', f(17, 8)],
  counter_gear_1: ['5SL-17211-00', f(17, 31)],
  counter_gear_2: ['5VX-17221-00', f(17, 20)],
  counter_gear_3: ['5SL-17231-00', f(17, 28)],
  counter_gear_4: ['5SL-17241-00', f(17, 25)],
  counter_gear_5: ['5VX-17251-00', f(17, 29)],
  counter_gear_6: ['5VX-17261-00', f(17, 23)],
  shift_drum: ['5VX-18540-00', f(18, 1)],
  selector_shaft: ['5VX-18101-11', f(19, 9)],
  shift_lever: ['5VX-18110-00', f(19, 13)],
  front_sprocket: ['5VX-17460-00', f(17, 33)],
  rear_sprocket: ['5VX-25446-00', f(31, 15)],
  drive_chain: ['94582-11118', f(31, 20)],

  // frame, suspension, chassis hardware
  frame: ['5VX-21110-00', f(20, 1)],
  subframe: ['5VX-21190-01', f(20, 2)],
  triple_top: ['5VX-23435-00', f(25, 9)],
  triple_lower: ['5VX-23340-00', f(26, 42)],
  fork_inner_left: ['5VX-23110-00', f(26, 2)],
  fork_inner_right: ['5VX-23110-00', f(26, 22)],
  fork_outer_left: ['5VX-23126-00', f(26, 5)],
  fork_outer_right: ['5VX-23136-00', f(26, 25)],
  front_axle: ['4XV-25181-00', f(29, 9)],
  swingarm: ['5VX-22110-10', f(23, 1)],
  swingarm_pivot_bolt: ['4FN-22141-00', f(23, 8)],
  rear_shock: ['5VX-22210-00', f(24, 1)],
  rear_axle: ['5VX-25381-00', f(31, 27)],
  footpeg_left: ['4BH-27451-01', f(35, 22)],
  footpeg_right: ['4BH-27461-01', f(35, 31)],
  passenger_peg_left: ['3VR-27431-01', f(35, 53)],
  passenger_peg_right: ['3VR-27441-01', f(35, 54)],
  rear_brake_pedal: ['5VX-27200-00', f(36, 1)],
  sidestand: ['5VX-27311-01', f(35, 13)],
  centerstand: ['5VX-27111-03', f(35, 1)],

  // wheels, tyres and brakes
  front_tire: ['94112-17066', f(29, 5)],
  rear_tire: ['94118-17041', f(31, 9)],
  front_valve: ['93900-00030', f(29, 6)],
  rear_valve: ['93900-00030', f(31, 10)],
  front_left_disc: ['5VX-2581T-00', f(30, 1)],
  front_right_disc: ['5VX-2581T-00', f(30, 1)],
  rear_disc: ['5VX-2582W-00', f(32, 1)],
  front_left_caliper: ['5VX-2580T-00', f(30, 5)],
  front_right_caliper: ['5VX-2580U-00', f(30, 14)],
  front_left_brake_pads: ['5VX-W0045-00', f(30, 10)],
  front_right_brake_pads: ['5VX-W0045-00', f(30, 19)],
  rear_caliper: ['5VX-2580W-00', f(32, 3)],
  rear_brake_pads: ['5VX-W0046-00', f(32, 12)],

  // exhaust - 2005 5VX6 stock system
  header: ['5VX-14602-00', f(12, 1)],
  exhaust_gasket: ['3YF-14613-01', f(12, 2)],
  exhaust_catalyst: ['5VX-14740-00', f(12, 6)],
  muffler: ['5VX-14710-00', f(12, 11)],
  silencer_protection: ['5VX-14708-10', f(12, 19)],

  // cooling, intake, fuel, electrical
  radiator: ['5VX-12461-00', f(6, 7)],
  radiator_cap: ['4FL-12462-00', f(6, 21)],
  radiator_fan: ['5VX-12405-00', f(6, 8)],
  radiator_trim: ['5VX-1240J-00', f(6, 17)],
  thermostat: ['5SL-12410-00', f(6, 1)],
  coolant_reservoir: ['5VX-21871-00', f(22, 8)],
  airbox: ['5VX-14411-00', f(9, 5)],
  airbox_lid: ['5VX-14421-00', f(9, 6)],
  air_filter: ['5VX-14451-00', f(9, 9)],
  throttle_body: ['5VX-13750-01', f(10, 1)],
  fuel_pump: ['5VX-13907-01', f(27, 8)],
  fuel_cap: ['5JJ-24602-00', f(27, 20)],
  battery: ['4TX-82100-02', f(46, 1)],
  starter_relay: ['4BH-81940-01', f(46, 2)],
  ecu: ['5VX-8591A-00', f(46, 30)],
  regulator: ['5VX-81960-00', f(46, 18)],
  wire_loom: ['5VX-82590-00', f(46, 9)],

  // cockpit controls, instruments and lighting
  handlebar: ['5VX-26111-00', f(33, 2)],
  handlebar_cap_left: ['4H7-23441-01-35', f(25, 14)],
  handlebar_cap_right: ['4H7-23441-01-35', f(25, 14)],
  grip_left: ['4YR-26241-02', f(33, 3)],
  grip_right: ['4YR-26240-02', f(33, 4)],
  bar_end_left: ['51J-26246-01', f(33, 5)],
  bar_end_right: ['51J-26246-01', f(33, 5)],
  switch_left: ['5VX-83969-00', f(44, 11)],
  switch_right: ['5VX-83975-00', f(44, 14)],
  clutch_perch: ['5VX-82910-00', f(44, 1)],
  clutch_lever: ['5EB-83912-02', f(44, 2)],
  clutch_cable: ['5VX-26335-00', f(33, 1)],
  throttle_pull_cable: ['5VX-26311-00', f(33, 6)],
  throttle_return_cable: ['5VX-26312-00', f(33, 7)],
  speedometer: ['5VX-83500-00', f(41, 1)],
  mirror_left: ['5VX-26280-00', f(37, 32)],
  mirror_right: ['5VX-26290-00', f(37, 33)],
  // The catalogue front hose 5VX-25872-00 is one complete three-line assembly
  // with splitter; the model splits it into four selectable pieces.
  front_master_hose: ['5VX-25872-00', f(34, 16)],
  front_brake_hose_left: ['5VX-25872-00', f(34, 16)],
  front_brake_hose_right: ['5VX-25872-00', f(34, 16)],
  front_brake_hose_joint: ['5VX-25872-00', f(34, 16)],
  front_master_cylinder: ['5VS-W2587-00', f(34, 1)],
  front_brake_lever: ['5VS-83922-00', f(34, 9)],
  rear_master: ['5VX-2583V-00', f(36, 7)],
  rear_brake_reservoir: ['5SL-25894-00', f(36, 14)],
  rear_brake_hose: ['5VX-2581K-00', f(36, 24)],
  front_indicator_left: ['5PW-83310-01', f(40, 1)],
  front_indicator_right: ['5PW-83320-01', f(40, 5)],
  rear_indicator_left: ['5VX-83330-00', f(40, 10)],
  rear_indicator_right: ['5VX-83340-00', f(40, 14)],
  // One combined headlight unit serves the two 3D lamp halves.
  headlight_left: ['5VX-84310-00', f(42, 1)],
  headlight_right: ['5VX-84310-00', f(42, 1)],
  tail_light: ['5VX-84710-00', f(43, 1)],

  // bodywork and trim (non-paint-specific)
  windscreen: ['5VX-28381-00', f(37, 1)],
  fairing_stay: ['5VX-28356-00', f(37, 14)],
  seat: ['5VX-24730-01', f(28, 1)],
  rear_fender: ['5VX-21629-00', f(21, 40)],
  rear_hugger: ['5VX-21650-00', f(23, 11)],
};

// Paint index 0: type A DPBML Galaxy Blue (0865), SL silver wheels.
export const blue = {
  front_fender: ['5VX-21511-00', f(21, 1)],
  grab_rail: ['5VX-24773-00-P1', f(21, 9)],
  side_panel_left: ['5VX-21710-00', f(22, 1)],
  side_panel_right: ['5VX-21720-00', f(22, 3)],
  fuel_tank: ['5VX-Y2410-30-02', f(27, 1)],
  front_rim: ['5SL-25168-00-35', f(29, 1)],
  rear_rim: ['5SL-25338-00-35', f(31, 1)],
  fairing_upper: ['5VX-2835G-00', f(37, 5)],
  fairing_left: ['5VX-2830C-00-P1', f(37, 9)],
  fairing_right: ['5VX-2830D-00-P1', f(37, 11)],
};

// Paint index 1: type B DNMB Diamond Black (0853), LGB low-gloss black wheels.
export const black = {
  front_fender: ['5VX-21511-10', f(21, 1)],
  grab_rail: ['5VX-24773-00-P4', f(21, 9)],
  side_panel_left: ['5VX-21710-10', f(22, 1)],
  side_panel_right: ['5VX-21720-10', f(22, 3)],
  fuel_tank: ['5VX-Y2410-30-06', f(27, 1)],
  front_rim: ['5SL-25168-00-98', f(29, 1)],
  rear_rim: ['5SL-25338-00-98', f(31, 1)],
  fairing_upper: ['5VX-2835G-10', f(37, 5)],
  fairing_left: ['5VX-2830C-00-P3', f(37, 9)],
  fairing_right: ['5VX-2830D-00-P3', f(37, 11)],
};

// Paint index 2: type C BS4 Silver Storm (0820), LGB low-gloss black wheels.
export const silver = {
  front_fender: ['5VX-21511-10', f(21, 1)],
  grab_rail: ['5VX-24773-00-P5', f(21, 9)],
  side_panel_left: ['5VX-21710-10', f(22, 1)],
  side_panel_right: ['5VX-21720-10', f(22, 3)],
  fuel_tank: ['5VX-Y2410-30-07', f(27, 1)],
  front_rim: ['5SL-25168-00-98', f(29, 1)],
  rear_rim: ['5SL-25338-00-98', f(31, 1)],
  fairing_upper: ['5VX-2835G-10', f(37, 5)],
  fairing_left: ['5VX-2830C-00-P4', f(37, 9)],
  fairing_right: ['5VX-2830D-00-P4', f(37, 11)],
};

export function applyFiche(b, colorIndex) {
  const paint = colorIndex === 1 ? black : colorIndex === 2 ? silver : blue;
  for (const [id, [partNo, ficheRef]] of Object.entries({ ...fiche, ...paint })) {
    const part = b.partById.get(id);
    if (!part) continue;
    if (!part.info) part.info = {};
    Object.assign(part.info, { partNo, fiche: ficheRef });
  }
}
