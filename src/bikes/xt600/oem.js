// OEM part numbers for the XT600 (2KF) model parts, from the dealer fiche transcribed in
// src/data/catalog/xt600.catalog.json (CMSNL 2KF-EUR87; England pages for the UK lamp / speedo).
// Every number below is checked against the catalogue by `node src/bikes/xt600/slots.test.mjs`.
//
// Entry: partId → [[fig, ref, partNo | [scheme0, scheme1], oemName, note?], …]
//   fig/ref  = catalogue page "2KF-EUR87-<fig>" and reference number on that page
//   partNo   = a string, or one number per colour scheme where the fiche lists colour variants:
//              colorIndex 0 → catalogue scheme 1988_eu_white_firered (exact match)
//              colorIndex 1 → catalogue scheme 1987_eu_faraway_blue (closest match, see src/config/data/bikes.js)
// Fiche pairs whose left/right assignment is not stated ("… 1 / … 2") are given as the pair.

export const OEM_SCHEMES = ['1988_eu_white_firered', '1987_eu_faraway_blue'];

const FRAME = [['0018', '01', ['2KF-21110-00-FH', '2KF-21110-00-UJ'], 'FRAME COMP.', 'welded part of the frame']];

export const OEM_PARTS = {
  // ── frame ──
  steering_head: FRAME, frame_backbone: FRAME, frame_downtube: FRAME, downtube_mount_boss: FRAME, head_gussets: FRAME,
  frame_rear_downtube_left: FRAME, frame_rear_downtube_right: FRAME, frame_pivot_plate_left: FRAME, frame_pivot_plate_right: FRAME,
  subframe_rail_left: FRAME, subframe_rail_right: FRAME, subframe_strut_left: FRAME, subframe_strut_right: FRAME,
  frame_crossmembers: FRAME, shock_mount_bracket: FRAME, linkage_frame_bracket: FRAME, sidestand_bracket: FRAME, frame_welds: FRAME,
  lower_cradle: [['0018', '12', ['2KF-W2147-00-FH', '2KF-W2147-00-UJ'], 'PROTECTOR, ENGINE']],
  engine_mount_brackets: [['0018', '03', ['1VJ-21316-00-FH', '1VJ-21316-00-UJ'], 'STAY, ENGINE 3'], ['0018', '05', '34L-21315-00-00', 'STAY, ENGINE 2 (×2)']],
  footpeg_bracket_left: [['0032', '02/08', '34L-27412-00-R4 / 2KF-27422-00-R4', 'BRACKET, FOOTREST 1 / 2']],
  footpeg_bracket_right: [['0032', '02/08', '34L-27412-00-R4 / 2KF-27422-00-R4', 'BRACKET, FOOTREST 1 / 2']],
  // ── engine ──
  crankcase_left: [['0011', '01', '2KF-15100-00-00', 'CRANKCASE ASSY']],
  crankcase_right: [['0011', '01', '2KF-15100-00-00', 'CRANKCASE ASSY']],
  cylinder: [['0003', '01', '3AJ-11310-00-00', 'CYLINDER ASSY', 'engine type C (1988–89 builds)']],
  base_gasket: [['0003', '04', '1VJ-11351-00-00', 'GASKET, CYLINDER']],
  head_gasket: [['0003', '12', '2KF-11181-01-00', 'GASKET, CYLINDER HEAD 1']],
  cylinder_head: [['0002', '01', '2KF-11101-00-00', 'CYLINDER HEAD ASSY']],
  camshaft: [['0006', '01', '1JK-12171-00-00', 'CAMSHAFT ASSY 1']],
  cam_sprocket: [['0006', '02', '34K-12176-00-00', 'SPROCKET, CAM CHAIN']],
  cam_chain_tensioner: [['0006', '09', '34K-12210-00-00', 'TENSIONER ASSY, CAM CHAIN']],
  cam_chain_guides: [['0006', '05', '34K-12231-00-00', 'GUIDE, STOPPER 1'], ['0006', '06', '34K-12241-00-00', 'GUIDE, STOPPER 2']],
  valve_in_left: [['0005', '01', '1VJ-12111-00-00', 'VALVE, INTAKE']],
  valve_in_right: [['0005', '01', '1VJ-12111-00-00', 'VALVE, INTAKE']],
  valve_ex_left: [['0005', '02', '1VJ-12121-00-00', 'VALVE, EXHAUST']],
  valve_ex_right: [['0005', '02', '1VJ-12121-00-00', 'VALVE, EXHAUST']],
  ...Object.fromEntries(['valve_spring_in_left', 'valve_spring_in_right', 'valve_spring_ex_left', 'valve_spring_ex_right'].map((id) => [id,
    [['0005', '03', '5Y1-12113-00-00', 'SPRING, VALVE INNER'], ['0005', '04', '5Y1-12114-00-00', 'SPRING, VALVE OUTER']]])),
  decompressor_lever: [['0013', '27', '3Y1-1561A-02-00', 'LEVER DECOMP ASSY']],
  piston: [['0004', '12', '34L-11631-02-Y0', 'PISTON (STD)']],
  piston_ring_top: [['0004', '13', '34L-11610-00-00', 'PISTON RING SET']],
  piston_ring_second: [['0004', '13', '34L-11610-00-00', 'PISTON RING SET']],
  piston_ring_oil: [['0004', '13', '34L-11610-00-00', 'PISTON RING SET']],
  wrist_pin: [['0004', '14', '1JK-11633-01-00', 'PIN, PISTON']],
  conrod: [['0004', '07', '1VJ-11651-00-00', 'ROD, CONNECTING']],
  crankshaft: [['0004', '01', '2NX-11400-01-00', 'CRANKSHAFT ASSY']],
  balancer_drive_gear: [['0004', '21', '2JT-11536-00-00', 'GEAR, DRIVE']],
  balancer_shaft: [['0004', '22', '5Y1-11531-00-00', 'GEAR, BALANCE WT 44T'], ['0004', '23', '34K-11454-00-00', 'WEIGHT 1']],
  magneto_rotor: [['0035', '02', '34L-81450-50-00', 'ROTOR ASSY']],
  stator: [['0035', '01', '34L-81410-51-00', 'STATOR ASSY']],
  oil_pump: [['0007', '01', '1VJ-13300-01-00', 'OIL PUMP ASSY']],
  oil_strainer: [['0007', '06', '5Y1-W1343-00-00', 'STRAINER COMP.']],
  oil_filter: [['0007', '14', '4X7-13440-90-00', 'ELEMENT ASSY, OIL CLEANER']],
  primary_drive_gear: [['0014', '01', '34K-16111-00-00', 'GEAR, PRIMARY DRIVE']],
  clutch_basket: [['0014', '05', '34K-16150-00-00', 'PRIMARY DRIVEN GEAR COMP.']],
  clutch_hub: [['0014', '07', '2JN-16371-00-00', 'BOSS, CLUTCH']],
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`clutch_friction_plate_${i}`, [['0014', '08', '5Y1-16321-00-00', 'PLATE, FRICTION 1']]])),
  ...Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`clutch_steel_plate_${i}`, [['0014', '09', '360-16325-00-00', 'PLATE, CLUTCH']]])),
  clutch_pressure_plate: [['0014', '11', '5Y1-16351-00-00', 'PLATE, PRESSURE 1']],
  clutch_push_rod: [['0014', '15', '34K-16356-00-00', 'ROD, PUSH 1']],
  clutch_release_lever: [['0014', '21', '5Y1-16381-00-00', 'PUSH LEVER COMP.']],
  gearbox_mainshaft: [['0015', '01', '2RW-17411-00-00', 'AXLE, MAIN']],
  gearbox_countershaft: [['0015', '10', '2NX-17402-00-00', 'DRIVE AXLE ASSY']],
  shift_drum: [['0016', '01', '2KF-18540-00-00', 'SHIFT CAM ASSY']],
  shift_fork_1: [['0016', '06', '5Y1-18511-00-00', 'FORK, SHIFT 1']],
  shift_fork_2: [['0016', '07', '5Y1-18512-00-00', 'FORK, SHIFT 2']],
  shift_fork_3: [['0016', '08', '5Y1-18513-00-00', 'FORK, SHIFT 3']],
  shift_shaft: [['0017', '02', '5Y1-18101-01-00', 'SHIFT SHAFT ASSY']],
  shift_lever: [['0017', '10', '34L-18110-00-00', 'CHANGE PEDAL ASSY']],
  kickstart_gear: [['0013', '02', '34K-15641-00-00', 'GEAR, KICK']],
  kickstart_idler_gear: [['0013', '17', '5Y1-15651-01-00', 'GEAR, SPROCKET IDLE 31T']],
  kickstart_lever: [['0013', '20', '5Y1-15620-02-00', 'KICK CRANK ASSY']],
  // ── fuel / intake / exhaust / oil ──
  carburettor: [['0009', '01', '2KF-14301-11-00', 'CARBURETOR ASSY 1']],
  intake_manifolds: [['0008', '01', '43F-13586-01-00', 'JOINT, CARBURETOR 1'], ['0008', '02', '1VJ-13596-00-00', 'JOINT, CARBURETOR 2']],
  airbox: [['0008', '08', '43F-14401-00-00', 'AIR CLEANER CASE ASSY']],
  air_filter: [['0008', '11', '34L-14451-00-00', 'ELEMENT, AIR CLEANER']],
  airbox_boot: [['0008', '09', '43F-14453-00-00', 'JOINT, AIR CLEANER 1']],
  petcock: [['0025', '03', '2KF-24500-00-00', 'FUEL COCK ASSY 1']],
  fuel_tank: [['0025', '01', ['2KF-24110-00-01', '2KF-24110-00-03'], 'FUEL TANK COMP.']],
  fuel_cap: [['0025', '11', '48Y-24602-00-00', 'CAP ASSY']],
  exhaust_header_left: [['0010', '01', '43F-14611-00-00', 'PIPE, EXHAUST 1', 'one-piece twin downpipe + link pipe; superseded by 34K-14611-00-00']],
  exhaust_header_right: [['0010', '01', '43F-14611-00-00', 'PIPE, EXHAUST 1', 'one-piece twin downpipe + link pipe; superseded by 34K-14611-00-00']],
  exhaust_collector: [['0010', '01', '43F-14611-00-00', 'PIPE, EXHAUST 1', 'one-piece twin downpipe + link pipe; superseded by 34K-14611-00-00']],
  exhaust_heat_shield: [['0010', '02', '34K-14628-01-00', 'PROTECTER, EXHAUST PIPE']],
  silencer: [['0010', '06', '2KF-14711-00-00', 'MUFFLER 1'], ['0010', '07', '34L-14728-00-00', 'PROTECTER, MUFFLER 2'], ['0010', '11', '2KF-14752-00-00', 'PIPE, OUTLET']],
  oil_tank: [['0020', '24', '34L-21750-02-00', 'OIL TANK ASSY']],
  oil_feed_hose: [['0007', '25/31', '2KF-13464-00-00 / 43F-13465-00-00', 'HOSE, OIL 1 / 2']],
  oil_return_hose: [['0007', '25/31', '2KF-13464-00-00 / 43F-13465-00-00', 'HOSE, OIL 1 / 2']],
  // ── wheels / brakes / suspension ──
  front_rim: [['0027', '08', '94416-21449-00', 'RIM (1.60-21) DAIDO / GOLD']],
  rear_rim: [['0028', '16', '94425-18450-00', 'RIM (2.50-18) DAIDO / GOLD']],
  front_tire: [['0027', '09', '94130-214F8-00', 'TIRE (3.00-21)']],
  rear_tire: [['0028', '17', '94146-181N2-00', 'TIRE (4.60-18)']],
  front_hub: [['0027', '01', '34L-25111-00-98', 'HUB, FRONT']],
  rear_hub: [['0028', '01', '2KF-25311-00-98', 'HUB, REAR']],
  front_spokes: [['0027', '07', '34L-25104-00-00', 'SPOKE SET, FRONT']],
  rear_spokes: [['0028', '15', '5Y1-25304-00-00', 'SPOKE SET, REAR']],
  front_brake_disc: [['0027', '05', '43F-25831-00-00', 'DISC, BRAKE (RIGHT)']],
  rear_brake_disc: [['0029', '01', '2KF-25831-50-00', 'DISC, BRAKE']],
  front_caliper: [['0027', '21', '1VJ-25810-10-00', 'CALIPER ASSY (LEFT)']],
  rear_caliper: [['0029', '03', '2KF-25810-50-00', 'CALIPER ASSY']],
  front_brake_pads: [['0027', '27', '55W-W0045-00-00', 'BRAKE PAD KIT, FRONT']],
  rear_brake_pads: [['0029', '09', '34X-W0046-01-00', 'BRAKE PAD KIT, 2']],
  rear_caliper_bracket: [['0028', '30', '2KF-25819-00-00', 'BRACKET, CALIPER']],
  front_axle: [['0027', '16', '34L-25181-00-00', 'AXLE, WHEEL']],
  rear_axle: [['0028', '24', '43F-25381-00-00', 'AXLE, WHEEL']],
  speedo_drive: [['0027', '20', '34L-25190-00-00', 'GEAR UNIT ASSY']],
  rear_sprocket: [['0028', '10', '5Y1-25439-20-33', 'SPROCKET, DRIVEN']],
  chain_adjusters: [['0028', '25', '3Y1-25388-01-00', 'PULLER, CHAIN 1'], ['0028', '26', '3Y1-25389-00-00', 'PULLER, CHAIN 2']],
  swingarm: [['0021', '01', '2KF-22110-01-00', 'REAR ARM COMP.']],
  swingarm_pivot_shaft: [['0021', '48', '34K-22141-01-00', 'SHAFT, PIVOT']],
  linkage_rocker: [['0021', '22', '34L-2217A-00-00', 'ARM, RELAY']],
  linkage_dogbones: [['0021', '30', '34L-2217F-00-00', 'ROD, CONNECTING 1']],
  rear_shock: [['0022', '01', '2KF-22210-00-33', 'SHOCK ABSORBER ASSY, REAR']],
  fork_tube_left: [['0024', '08', '2KF-23110-00-00', 'INNER TUBE COMP.1']],
  fork_tube_right: [['0024', '30', '2KF-23110-00-00', 'INNER TUBE COMP.1']],
  fork_slider_left: [['0024', '02', '2KF-23126-00-00', 'TUBE, OUTER 1']],
  fork_slider_right: [['0024', '24', '2KF-23136-00-00', 'TUBE, OUTER 2']],
  fork_cap_left: [['0024', '13', '43F-23111-10-00', 'BOLT, CAP']],
  fork_cap_right: [['0024', '35', '43F-23111-10-00', 'BOLT, CAP']],
  fork_gaiter_left: [['0024', '49', ['43F-23191-10-00', '2KF-23191-10-00'], 'BOOT']],
  fork_gaiter_right: [['0024', '49', ['43F-23191-10-00', '2KF-23191-10-00'], 'BOOT']],
  bottom_triple_clamp: [['0024', '51', '2KF-23340-00-00', 'UNDER BRACKET COMP.']],
  top_triple_clamp: [['0023', '18', '43F-23435-00-35', 'CROWN, HANDLE']],
  // ── bodywork / electrics ──
  front_fender: [['0019', '01', ['34K-21511-00-00', '2KF-21511-30-00'], 'FENDER, FRONT']],
  tail_section: [['0019', '04', ['2KF-21611-00-00', '2KF-21611-40-00'], 'FENDER, REAR']],
  licence_plate: [['0019', '09', '2KF-21685-00-00', 'BRACKET, LICENSE']],
  rear_reflectors: [['0019', '18', '3G1-85130-01-00', 'REAR REFLECTOR ASSY']],
  side_panel_left: [['0020', '01/05', ['2KF-21711-00-1X / 2KF-21721-00-00', '2KF-21711-20-1X / 2KF-21721-20-00'], 'COVER, SIDE 1 / 2']],
  side_panel_right: [['0020', '01/05', ['2KF-21711-00-1X / 2KF-21721-00-00', '2KF-21711-20-1X / 2KF-21721-20-00'], 'COVER, SIDE 1 / 2']],
  tank_shroud_left: [['0025', '20/21', ['2KF-W2131-00-00 / 2KF-W2132-00-00', '2KF-W2131-10-00 / 2KF-W2132-10-00'], 'SCOOP COMP. AIR 1 / 2']],
  tank_shroud_right: [['0025', '20/21', ['2KF-W2131-00-00 / 2KF-W2132-00-00', '2KF-W2131-10-00 / 2KF-W2132-10-00'], 'SCOOP COMP. AIR 1 / 2']],
  seat: [['0026', '01', ['2KF-24770-00-00', '2KF-24770-20-00'], 'SEMI-DOUBLE SEAT ASSY']],
  rear_rack: [['0026', '09', '33G-24850-00-00', 'CARRIER BOX ASSY'], ['0026', '10', '33G-24833-00-00', 'BRACKET, CARRIER 2']],
  headlight_cowl: [['0034', '01', ['1VJ-W2834-00-00', '1VJ-W2834-30-00'], 'BODY, COWLING']],
  cowl_top_panel: [['0034', '02', ['1VJ-28368-00-00', '1VJ-28368-20-00'], 'EMBLEM']],
  headlight: [['0043', '06', '43F-84303-H0-00', 'HEADLIGHT UNIT ASSY', 'England (UK) page; other markets 43F-84303-G0-00']],
  speedometer: [['0043', '02', '43F-83570-G1-00', 'SPEEDOMETER ASSY', 'England (UK) page; km/h markets 34L-83570-F1-00']],
  tachometer: [['0037', '04', '34L-83540-01-00', 'TACHOMETER ASSY']],
  tail_light: [['0039', '01', '1XL-84710-E0-00', 'TAILLIGHT UNIT ASSY']],
  turn_signal_front_left: [['0036', '01/10', '2KF-83310-00-00 / 2KF-83320-00-00', 'FRONT FLASHER LIGHT ASSY 1 / 2']],
  turn_signal_front_right: [['0036', '01/10', '2KF-83310-00-00 / 2KF-83320-00-00', 'FRONT FLASHER LIGHT ASSY 1 / 2']],
  turn_signal_rear_left: [['0036', '19/26', '2KF-83330-00-00 / 2KF-83340-00-00', 'REAR FLASHER LIGHT ASSY 1 / 2']],
  turn_signal_rear_right: [['0036', '19/26', '2KF-83330-00-00 / 2KF-83340-00-00', 'REAR FLASHER LIGHT ASSY 1 / 2']],
  cdi_unit: [['0041', '01', '2KF-85540-50-00', 'C.D.I. UNIT ASSY']],
  ignition_coil: [['0041', '04', '2KF-82310-50-00', 'IGNITION COIL ASSY']],
  ht_lead_plug_cap: [['0041', '06', '371-82370-00-00', 'PLUG CAP ASSY']],
  regulator_rectifier: [['0041', '07', '1JK-81960-A1-00', 'RECTIFIER & REGULATOR ASSY']],
  fuse_box: [['0041', '15', '1E2-82150-00-00', 'FUSE HOLDER ASSY']],
  wiring_loom: [['0041', '20', '2KF-82590-00-00', 'WIRE HARNESS ASSY']],
  ignition_switch: [['0041', '17', '55V-82501-00-00', 'MAIN SWITCH STEERING LOCK']],
  horn: [['0042', '05', '1VJ-83371-00-00', 'HORN']],
  // ── controls ──
  handlebar: [['0030', '01', '47N-26111-00-00', 'HANDLEBAR']],
  grip_right: [['0030', '02', '33G-26242-00-00', 'GRIP (R.H)']],
  grip_left: [['0030', '05', '33G-26241-00-00', 'GRIP (L.H)']],
  throttle_cables: [['0030', '06', '1VJ-26302-00-00', 'THROTTLE CABLE ASSY']],
  clutch_cable: [['0030', '08', '5Y1-26335-01-00', 'WIRE, CLUTCH']],
  decompressor_cable: [['0002', '33', '2KF-12292-00-00', 'CABLE, DECOMPRESSION']],
  speedo_cable: [['0037', '14', '48Y-83550-00-00', 'SPEEDOMETER CABLE ASSY']],
  mirror_left: [['0030', '11', '55V-26280-00-00', 'REAR VIEW MIRROR ASSY (LEFT)']],
  mirror_right: [['0030', '12', '55V-26290-00-00', 'REAR VIEW MIRROR ASSY (RIGHT)']],
  handguard_left: [['0030', '14/15', ['1LN-26141-00-00 / 1LN-26142-00-00', '1VJ-26141-00-00 / 1VJ-26142-00-00'], 'GUARD, BRUSH 1 / 2']],
  handguard_right: [['0030', '14/15', ['1LN-26141-00-00 / 1LN-26142-00-00', '1VJ-26141-00-00 / 1VJ-26142-00-00'], 'GUARD, BRUSH 1 / 2']],
  front_brake_lever: [['0040', '03', '5Y1-83912-00-00', 'LEVER 1']],
  clutch_lever: [['0040', '09', '1KH-83922-01-00', 'LEVER 2']],
  front_master_cylinder: [['0031', '01', '2KF-25850-00-00', 'MASTER CYLINDER ASSY']],
  front_brake_hose: [['0031', '07', '1VJ-25872-00-00', 'HOSE, BRAKE 1']],
  rear_master_cylinder: [['0033', '10', '2KF-25850-50-00', 'MASTER CYLINDER ASSY']],
  rear_brake_hose: [['0033', '31', '2KF-25872-50-00', 'HOSE, BRAKE 1']],
  rear_brake_pedal: [['0033', '01', '2KF-27200-00-90', 'PEDAL, BRAKE']],
  footpeg_left: [['0032', '01/07', '22W-27411-01-90 / 22W-27421-01-90', 'FOOTREST 1 / 2']],
  footpeg_right: [['0032', '01/07', '22W-27411-01-90 / 22W-27421-01-90', 'FOOTREST 1 / 2']],
  sidestand: [['0032', '13', '55W-27311-00-R4', 'STAND, SIDE']],
  passenger_peg_left: [['0032', '22', '120-27431-00-00', 'ARM, REAR FOOTREST']],
  passenger_peg_right: [['0032', '22', '120-27431-00-00', 'ARM, REAR FOOTREST']],
};

/** Part numbers (one string per fiche item) of a part for a colour scheme. */
export function oemEntries(partId, colorIndex = 0) {
  const ci = Math.max(0, Math.min(OEM_SCHEMES.length - 1, colorIndex | 0));
  return (OEM_PARTS[partId] || []).map(([fig, ref, no, name, note]) => ({
    fig, ref, partNo: Array.isArray(no) ? no[ci] : no, name, note: note || null, page: `2KF-EUR87-${fig}`,
  }));
}

/** Write partNo / oemName / fiche into the info of every mapped part (Inspector shows them as rows). */
export function applyOemInfo(model, colorIndex = 0) {
  let n = 0;
  for (const p of model.parts) {
    const e = oemEntries(p.id, colorIndex);
    if (!e.length) continue;
    p.info ||= {};
    p.info.partNo = e.map((x) => x.partNo).join(' + ');
    p.info.oemName = e.map((x) => x.name).join(' + ');
    p.info.fiche = [...new Set(e.map((x) => `${x.page} ref ${x.ref}`))].join(', ') + (colorIndex === 1 && OEM_PARTS[p.id].some((x) => Array.isArray(x[2])) ? ' (closest scheme: 1987 Faraway Blue)' : '');
    const notes = e.map((x) => x.note).filter(Boolean);
    if (notes.length) p.info.oemNote = [...new Set(notes)].join('; ');
    n++;
  }
  return n;
}
