// Honda NX650 Dominator (RD02) — OEM part numbers for the inspector, from the Honda parts catalogue as
// transcribed in src/data/catalog/nx650.catalog.json (cmsnl 1988 J England primary BOM + 1989–1991 England
// supersessions; figure numbers are the fiche pages, "#" the reference on that page).
// applyOemPartNumbers(model, colorIndex) writes info.partNo (+ info.fiche) on parts the catalogue has a number
// for. Colour-coded parts get the suffix of the matching catalogue scheme only for scheme 0 (white / blue —
// the 1991 M England catalogue default, NH-196 Ross White panels); other schemes get the colourless base.

/** partId → [partNo, oemName, fiche, colour-coded?] */
const OEM = {
  // exhaust (F-2000)
  silencer_right: ['18310-MW2-780', 'MUFFLER COMP.,R.EX (1991; 1988–90: 18310-MN9-010/-020/-030)', 'F-2000 #5'],
  silencer_left: ['18410-MW2-780', 'MUFFLER COMP.,L.EX (1991; 1988–90: 18410-MN9-010/-020/-030)', 'F-2000 #13'],
  exhaust_header_right: ['18320-MN9-670', 'PIPE A,EX. (1990–91; 1988–89: 18320-MN9-000)', 'F-2000 #6'],
  exhaust_header_left: ['18321-MN9-670', 'PIPE B,EX. (1990–91; 1988–89: 18321-MN9-000)', 'F-2000 #7'],
  heat_shield_front: ['18325-MN9-870ZB', 'PROTECTOR *YR140M*', 'F-2000 #8'],
  exhaust_clamps: ['18373-MN1-670 / 18374-MN1-670', 'BAND R. / BAND L.,EX.PIPE (+ 4 × 18231-MN1-670 JOINT,EX.PIPE)', 'F-2000 #10, #11, #1'],
  // wheels (F-1000 / F-1400)
  front_rim: ['44701-MN9-003', 'RIM,FRONT WHEEL', 'F-1000 #10'],
  rear_rim: ['42701-MN9-003', 'RIM,REAR WHEEL', 'F-1400 #12'],
  front_tire: ['44711-MN9-013', 'TIRE FRONT (BS) — Dunlop: 44711-MN9-015', 'F-1000 #11'],
  rear_tire: ['42711-MN9-013', 'TIRE REAR (BS)', 'F-1400 #13'],
  front_brake_disc: ['45351-MN9-020', 'DISK,FR BRAKE', 'F-1000 #17'],
  rear_brake_disc: ['43351-MN9-020', 'DISK,RR BRAKE', 'F-1400 #17'],
  rear_sprocket: ['41200-MW2-780', 'SPROCKET COMP.,FINAL DRIVEN (1991)', 'F-1400 #1'],
  speedo_drive: ['44800-MK5-013', 'BOX ASSY.,SPEEDOMETER GEAR', 'F-1000 #14'],
  // chassis
  skid_plate: ['50351-MN9-000', 'PLATE SKID', 'F-2900 #18'],
  rear_rack: ['50310-MN9-000 / 50320-MN9-000', 'CARRIER,REAR,R / L (+ 50313-MK5-000 PIPE,CARRIER CROSS, 50315-MK5-000 BASE, 50311-MN9-000 GRIP,PASSENGER)', 'F-1600 #2, #7, #4, #5, #3'],
  swingarm: ['52100-MW2-780ZA', 'ARM *NH146M/TYPE2* (rear fork)', 'F-2300 #5'],
  rear_shock: ['52400-MN9-871ZA', 'CUSHION ASSY *NH1*', 'F-2400 #1'],
  prolink_rocker: ['52460-MN9-840', 'ARM ASSY.,CUSHION', 'F-2300 #9'],
  prolink_pull_rods: ['52470-MN9-840', 'ROD ASSY.,CUSHION CONNECTING', 'F-2300 #12'],
  chain_slider: ['52170-MW2-780', 'SLIDER,CHAIN', 'F-2300 #15'],
  drive_chain: ['405A3-MW2-782', 'CHAIN SET,DRIVE', 'F-2200 #1'],
  fork_brace: ['53240-MN9-000', 'BRACE,FR.FORK', 'F-0700 #8'],
  handlebar: ['53100-MN9-000', 'PIPE,STEERING HANDLE (1990–94: 53100-MN9-670ZA *NH-105*)', 'F-0500 #13'],
  sidestand: ['50540-MN9-000', 'BAR ASSY.,SIDE STAND', 'F-2100 #15'],
  shift_lever: ['24700-MN9-000', 'PEDAL ASSY.,GEAR CHANGE', 'F-2100 #1'],
  rear_brake_pedal: ['46500-MN9-000', 'PEDAL ASSY.,BRAKE', 'F-2100 #10'],
  pillion_peg_right: ['50711-MN9-000', 'BAR,R.PILLION STEP', 'F-2200 #15'],
  pillion_peg_left: ['50712-MN9-000', 'BAR,L.PILLION STEP', 'F-2200 #16'],
  // brakes
  front_brake_caliper: ['45100-MW2-781', 'CALIPER ASSY.,L.FR', 'F-0900 #3'],
  front_brake_pads: ['45105-MS8-008', 'PAD COMP,FR', 'F-0900 #5'],
  rear_brake_caliper: ['43100-MN9-036', 'CALIPER ASSY,RR', 'F-1300 #2'],
  rear_disc_cover: ['43330-MN9-000', 'COVER,RR.DISK', 'F-1300 #14'],
  rear_brake_pads: ['43105-KT7-762 / 43106-KT7-762', 'PAD COMP.,A / B RR', 'F-1300 #4, #5'],
  rear_master_cyl: ['43500-MN9-016', 'M/C ASSY.,REAR', 'F-1200 #5'],
  front_brake_lever: ['53175-MN9-670', 'LEVER,R.HANDLE', 'F-0400 #19'],
  // controls & cables
  grip_left: ['53166-MK5-010', 'GRIP L,HANDLE (1990–94)', 'F-0300 #12'],
  throttle_grip: ['53165-MK5-010', 'GRIP,R HANDLE (1990–94) on 53141-429-000 PIPE,THROT,GRIP', 'F-0300 #11, #10'],
  clutch_cable: ['22870-MN9-000', 'CABLE COMP.,CLUTCH', 'F-0300 #6'],
  throttle_cables: ['17910-MW2-000 / 17920-MN9-000', 'CABLE COMP.A / B,THROTTLE', 'F-0300 #1, #3'],
  speedo_cable: ['44830-MN9-000', 'CABLE ASSY.,SPEEDOMETER', 'F-0200 #14'],
  handguard_left: ['53185-MN9-000', 'GUARD,L.KNUCKLE', 'F-0300 #21', { 0: 'ZE' }],
  handguard_right: ['53180-MN9-000', 'GUARD,R.KNUCKLE', 'F-0400 #23', { 0: 'ZE' }],
  // fuel / intake
  fuel_tank: ['17500-MN9-000', 'TANK SUB ASSY (13 L, 1988–89; 1990–91 16 L: 17510-MN9-872)', 'F-1500 #7', { 0: 'ZC' }],
  fuel_cap: ['17620-MN9-013', 'CAP COMP,FUEL FILLER', 'F-1500 #12'],
  fuel_petcock: ['16950-MN9-015', 'COCK ASSY,FUEL', 'F-1500 #3'],
  carburettor: ['16100-MW2-900', 'CARBURETOR ASSY.', 'E-1700 #11'],
  airbox: ['17210-MN9-010', 'CASE COMP.,AIR/C', 'F-1900 #12'],
  air_filter: ['17213-MW2-780', 'ELEMENT COMP.,AIR', 'F-1900 #15'],
  // bodywork
  seat: ['77200-MW2-000ZD', 'SEAT COMP. *PB27L* (1991)', 'F-1600 #9'],
  tank_shroud_right: ['64200-MW2-000', 'COWL (right side cowl)', 'F-3100 #11', { 0: 'ZF' }],
  tank_shroud_left: ['64210-MW2-000', 'COWL (left side cowl)', 'F-3100 #16', { 0: 'ZF' }],
  front_fender: ['61100-MN9-000', 'FENDER,FR.', 'F-0700 #9', { 0: 'ZJ' }],
  rear_fender: ['80100-MN9-000', 'FENDER ASSY (rear)', 'F-2500 #5', { 0: 'ZJ' }],
  fork_guards: ['45340-MN9-000', 'COVER,BOTTOM CASE (right; the left one is part of the disc cover)', 'F-0700 #6', { 0: 'ZH' }],
  front_disc_cover: ['45330-MN9-000', 'COVER,FR.DISK (1988–89 number; + 45331-MN9-000 MESH, 1990–94 stopper 45335-MW2-000)', 'F-0700 #2, #3', {}],
  windscreen: ['61330-MN9-010', 'VISOR ASSY.', 'F-3100 #9', {}],
  // electrics
  headlight: ['33100-MN9-601', 'LIGHT ASSY,HEAD', 'F-0100 #2'],
  tail_light: ['33700-MN9-702', 'TAIL LIGHT ASSY.', 'F-2700 #2'],
  speedometer: ['37110-MN9-701', 'METER ASSY.,SPEED', 'F-0200 #8'],
  turn_signal_fr: ['33300-MN9-641', 'WINKER SET,R FR', 'F-2600 #1'],
  turn_signal_fl: ['33350-MN9-641', 'WINKER SET,L FR', 'F-2600 #2'],
  turn_signal_rr: ['33500-MN9-640', 'WINKER ASSY.,R RR', 'F-2600 #7'],
  turn_signal_rl: ['33550-MN9-640', 'WINKER ASSY.,L RR', 'F-2600 #8'],
  cdi_unit: ['30410-MN9-791', 'C.D.I. UNIT', 'F-2800 #2'],
  ignition_coil: ['30500-MN9-006', 'COIL,IGNITION', 'F-2800 #3'],
  regulator_rectifier: ['31600-MN9-000', 'REG.RECT.ASSY.', 'F-2800 #5'],
  wiring_loom: ['32100-MW2-900', 'HARNESS,WIRE', 'F-2800 #7'],
  horn: ['38120-MR5-661', 'HORN COMP (LOW)', 'F-2800 #8'],
  fuse_box: ['38200-MW2-901', 'BOX ASSY.,FUSE', 'F-2800 #9'],
  starter_relay: ['35850-KR0-007', 'SW ASSY.,STARTER MAGNETIC', 'F-1800 #7'],
  starter_cable: ['32410-MN9-000', 'CABLE,STARTER MOTOR', 'E-1000 #20'],
};

export const OEM_PARTS = OEM;

/** Write info.partNo / info.oemName / info.fiche on the model's parts. @returns {number} parts numbered */
export function applyOemPartNumbers(model, colorIndex = 0) {
  let n = 0;
  for (const [id, [no, name, fiche, colour]] of Object.entries(OEM)) {
    const p = model.partById.get(id);
    if (!p) continue;
    const suffix = colour ? colour[colorIndex] : '';
    p.info = { ...(p.info || {}), partNo: suffix ? `${no}${suffix}` : colour ? `${no}Z· (colour suffix per scheme)` : no, oemName: name, fiche };
    n++;
  }
  return n;
}
