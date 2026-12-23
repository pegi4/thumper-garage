// DR650SE — OEM part numbers for the procedural parts (inspector "partNo" / "oemName" / "fiche" rows).
// Every number below is in src/data/catalog/dr650se.catalog.json (Suzuki parts catalogue DR650SEM1 E24, 2020-5,
// mechanically = 1996–2027); fiche = catalogue figure · ref. Colour-coded parts carry the catalogue's colour suffix
// for the scheme being rendered (the catalogue lists 019 Solid Black and 30H Solid Special White; other years'
// body colours are not in it, so those keep the base number + "-***").
//
// partId → [partNo, OEM name, 'FIG.xxxA ref'] ; '{c}' = body-colour suffix
export const OEM_PARTS = {
  // exhaust (FIG.163A)
  exhaust_header: ['14150-32E20', 'PIPE, EXHAUST', 'FIG.163A ref 1'],
  exhaust_gasket: ['14181-22D01', 'GASKET,EXHAUST PIPE', 'FIG.163A ref 2'],
  exhaust_heat_shield: ['14180-32E00', 'COVER,EXH PIPE', 'FIG.163A ref 4'],
  silencer: ['14310-32E21', 'BODY,MUFFLER', 'FIG.163A ref 9'],
  exhaust_midpipe: ['14771-32E00', 'CONNECTOR,MUF', 'FIG.163A ref 13'],
  // wheels (FIG.530A / 550A)
  front_tyre: ['55110-32E00', 'TIRE,FRONT (90/90-21 54S)', 'FIG.530A ref 10'],
  front_inner_tube: ['55200-32E01', 'TUBE ASSY,WHEEL INNER', 'FIG.530A ref 11'],
  front_rim: ['55311-44B00', 'RIM,FRONT WHEEL (21X1.85)', 'FIG.530A ref 13'],
  front_spokes: ['55320-31D00', 'SPOKE SET,FRONT WHEEL', 'FIG.530A ref 14'],
  front_hub: ['54111-31D01', 'HUB,FRONT WHEEL', 'FIG.530A ref 1'],
  front_axle: ['54711-05D01', 'AXLE,FRONT', 'FIG.530A ref 5'],
  front_brake_disc: ['59220-32E00', 'DISC,FRONT BRAKE', 'FIG.530A ref 8'],
  rear_tyre: ['65110-32E00', 'TIRE,REAR (120/90-17 64S)', 'FIG.550A ref 24'],
  rear_inner_tube: ['65200-32E01', 'TUBE ASSY,WHEEL INNER', 'FIG.550A ref 25'],
  rear_rim: ['65311-32E01', 'RIM,RR WHEEL (17M/CXMT2.50)', 'FIG.550A ref 22'],
  rear_spokes: ['65320-32E00', 'SPOKE SET,REAR WHEEL', 'FIG.550A ref 23'],
  rear_hub: ['64111-15D10', 'HUB,REAR WHEEL', 'FIG.550A ref 1'],
  rear_axle: ['64710-32E00', 'AXLE,REAR', 'FIG.550A ref 7'],
  rear_brake_disc: ['69211-32E01', 'DISC,REAR BRAKE', 'FIG.550A ref 5'],
  rear_sprocket: ['64511-32E00', 'SPROCKET,REAR (NT:42)', 'FIG.550A ref 12'],
  // brakes
  front_brake_caliper: ['59300-13E01-999', 'CALIPER ASSY,FRONT LH', 'FIG.535A ref 1'],
  rear_brake_caliper: ['69100-32E00-999', 'CALIPER ASSY,REAR', 'FIG.555A ref 1'],
  rear_brake_pedal: ['43110-32E00', 'PEDAL,BRAKE', 'FIG.407A ref 6'],
  front_brake_lever: ['57421-13001', 'LEVER,BRAKE', 'FIG.468A ref 5'],
  // chassis
  swingarm: ['61000-32E30', 'SWINGING ARM ASSY, REAR', 'FIG.541A ref 1'],
  chain_guide: ['61340-15E00', 'GUIDE,CHAIN', 'FIG.541A ref 21'],
  chain_guard: ['61311-01A03', 'CASE,CHAIN', 'FIG.541A ref 19'],
  cushion_lever: ['62600-32840', 'LEVER SET,REAR CUSHION', 'FIG.543A ref 1'],
  cushion_rods: ['62641-32E00', 'ROD,REAR CUSHION LEVER', 'FIG.543A ref 15'],
  rear_shock: ['62100-32E21-019', 'ABSORBER ASSY,REAR SHOCK (BLACK)', 'FIG.543A ref 20'],
  fork_tube_left: ['51110-32E00', 'TUBE,INNER', 'FIG.521A ref 31'],
  fork_tube_right: ['51110-32E00', 'TUBE,INNER', 'FIG.521A ref 9'],
  fork_slider_left: ['51140-32E00', 'TUBE,OUTER LH', 'FIG.521A ref 24'],
  fork_slider_right: ['51130-32E00', 'TUBE,OUTER RH', 'FIG.521A ref 2'],
  fork_gaiter_left: ['51571-32E01', 'BOOT,FRONT FORK', 'FIG.521A ref 46'],
  fork_gaiter_right: ['51571-32E01', 'BOOT,FRONT FORK', 'FIG.521A ref 46'],
  triple_clamp_lower: ['51311-32E00', 'HEAD,STEERING STEM', 'FIG.524A ref 7'],
  sidestand: ['42310-32E20', 'STAND,PROP', 'FIG.407A ref 1'],
  footpeg_right: ['43550-03B00-019', 'FOOTREST,FR RH (BLACK)', 'FIG.415A ref 3'],
  footpeg_left: ['43560-03B00-019', 'FOOTREST,FR LH (BLACK)', 'FIG.415A ref 4'],
  footpeg_bracket_right: ['43510-32E00', 'BRACKET,FRONT FOOTREST RH', 'FIG.415A ref 1'],
  footpeg_bracket_left: ['43520-32E00', 'BRACKET,FRONT FOOTREST LH', 'FIG.415A ref 2'],
  passenger_peg_right: ['43610-23E00', 'BAR,PILLION FOOTREST RH', 'FIG.415A ref 14'],
  passenger_peg_left: ['43710-23E00', 'BAR,PILLION FOOTREST LH', 'FIG.415A ref 15'],
  tool_holder: ['41550-32E00', 'HOLDER,TOOL', 'FIG.401A ref 20'],
  // controls
  handlebar: ['56110-32E00-291', 'HANDLEBAR (BLACK)', 'FIG.462A ref 1'],
  grip_left: ['57211-12D00', 'GRIP,L', 'FIG.469A ref 1'],
  throttle_grip: ['57110-12D11', 'GRIP,THROTTLE', 'FIG.468A ref 1'],
  throttle_housing: ['57100-14D00', 'CASE ASSY,THROTTLE', 'FIG.468A ref 2'],
  clutch_lever: ['57500-12E30', 'LEVER ASSY,CLUTCH', 'FIG.469A ref 2'],
  knuckle_cover_right: ['57341-05D10-{c}', 'COVER,KNUCKLE RH', 'FIG.468A ref 10'],
  knuckle_cover_left: ['57541-31D20-{c}', 'COVER,KNUCKLE LH', 'FIG.469A ref 12'],
  mirror_right: ['56500-06G30', 'MIRROR ASSY,REAR VIEW RH', 'FIG.462A ref 7'],
  mirror_left: ['56600-06G30', 'MIRROR ASSY,REAR VIEW LH', 'FIG.462A ref 8'],
  clutch_cable: ['58200-32E01', 'CABLE ASSY,CLUTCH', 'FIG.462A ref 9'],
  throttle_cables: ['58300-32E00', 'CABLE ASSY,THROTTLE', 'FIG.462A ref 13'],
  speedometer: ['34120-32E20', 'SPEEDOMETER (KILO)', 'FIG.330A ref 1'],
  speedometer_cable: ['34910-32E00', 'CABLE ASSY,SPEEDOMETER', 'FIG.330A ref 12'],
  shift_lever: ['25600-32E00', 'LEVER ASSY,GEAR SHIFT', 'FIG.212A ref 28'],
  // fuel / intake
  fuel_tank: ['49100-32E60-{c}', 'TANK ASSY,FUEL', 'FIG.420A ref 1'],
  fuel_cap: ['44200-13831', 'CAP SET,FUEL TANK FILLER', 'FIG.420A ref 3'],
  fuel_petcock: ['44300-32E01', 'COCK ASSY,FUEL', 'FIG.421A ref 1'],
  carburettor: ['13200-32E31', 'CARBURETOR ASSY', 'FIG.130A ref 1'],
  intake_boot: ['13110-32E00', 'PIPE,INTAKE', 'FIG.103A ref 25'],
  airbox: ['13700-32E00', 'CLEANER ASSY,AIR', 'FIG.155A ref 1'],
  air_filter: ['13780-32E00', 'FILTER', 'FIG.155A ref 2'],
  airbox_boot: ['13881-32E00', 'TUBE,OUTLET', 'FIG.155A ref 15'],
  tank_front_cover: ['44271-32E00', 'COVER,FUEL TANK,FRONT', 'FIG.420A ref 7'],
  // bodywork
  side_cover_right: ['47111-32E10-{c}', 'COVER,FRAME RH', 'FIG.445A ref 1'],
  side_cover_left: ['47211-32E10-{c}', 'COVER,FRAME LH', 'FIG.445A ref 4'],
  headlight_cowl: ['51811-29F50-{c}', 'COVER,HEADLAMP', 'FIG.451A ref 1'],
  front_fender: ['53111-13E00-{c}', 'FENDER,FRONT', 'FIG.451A ref 5'],
  rear_fender: ['63113-32E20-{c}', 'BODY,REAR FENDER REAR', 'FIG.474A ref 2'],
  seat: ['45100-32E40-BYD', 'SEAT ASSY (GRAY,BLACK,SILVER)', 'FIG.505A ref 1'],
  rear_rack: ['43970-32E10-YPT / 43980-32E10-YPT', 'GRIP,RR RH / LH (GRAY)', 'FIG.416A refs 1, 2'],
  license_plate_bracket: ['35927-00A10', 'BRACKET,LICENSE PLATE', 'FIG.339A ref 22'],
  // engine
  cylinder_head: ['11100-32E22', 'HEAD ASSY, CYLINDER', 'FIG.103A ref 1'],
  cylinder: ['11211-32E10-0F0', 'CYLINDER', 'FIG.107A ref 1'],
  clutch_cover: ['11340-32E00', 'COVER,CLUTCH', 'FIG.112A ref 1'],
  magneto_cover: ['11351-32E01', 'COVER,MAGNETO', 'FIG.112A ref 12'],
  sprocket_cover: ['11361-32E00', 'COVER,ENG SPROCKET', 'FIG.112A ref 20'],
  cam_sprocket: ['12741-32E00', 'SPROCKET,CAM SHAFT (NT:38)', 'FIG.126A ref 2'],
  cam_chain: ['12760-32E00', 'CHAIN,CAM SHAFT DRIVE (120LE)', 'FIG.127A ref 1'],
  cam_chain_guide: ['12771-32E00', 'GUIDE,CAM CHAIN', 'FIG.127A ref 2'],
  cam_chain_tensioner: ['12811-32E00', 'TENSIONER,CAM CHAIN', 'FIG.127A ref 3'],
  front_sprocket: ['27511-31D00', 'SPROCKET,ENGINE (NT:15)', 'FIG.206A ref 32'],
  drive_chain: ['27600-32C90-110', 'CHAIN, DRIVE', 'FIG.206A ref 36'],
  shift_shaft: ['25510-32E00', 'SHAFT,GEAR SHIFT', 'FIG.212A ref 22'],
  oil_cooler: ['16600-32E00', 'COOLER ASSY,OIL', 'FIG.178A ref 1'],
  // electrical
  battery: ['33630-32C00', 'BATTERY (YTX9-BS,12V,8AH)', 'FIG.310A ref 1'],
  headlight: ['35100-12ED0-999', 'HEADLAMP ASSY', 'FIG.333A ref 1'],
  taillight: ['35710-32E01', 'LAMP ASSY, TAIL', 'FIG.339A ref 1'],
  turn_signal_front_left: ['35601-29E30', 'LAMP ASSY,FRONT TURNSIGNAL', 'FIG.334A ref 1'],
  turn_signal_front_right: ['35601-29E30', 'LAMP ASSY,FRONT TURNSIGNAL', 'FIG.334A ref 1'],
  turn_signal_rear_left: ['35603-29E90', 'LAMP ASSY,REAR TURNSIGNAL', 'FIG.334A ref 10'],
  turn_signal_rear_right: ['35603-29E90', 'LAMP ASSY,REAR TURNSIGNAL', 'FIG.334A ref 10'],
};

/** Body-colour suffix per specs.colors index (catalogue colour codes; null = not in the catalogue). */
const BODY_SUFFIX = ['019', '019', '019', '019', '30H', null];

/** Write partNo / oemName / fiche into the parts' info (inspector rows). */
export function applyOemInfo(b, colorIndex = 0) {
  const suf = BODY_SUFFIX[colorIndex] ?? null;
  for (const [id, row] of Object.entries(OEM_PARTS)) {
    if (!row) continue;
    const p = b.partById.get(id);
    if (!p) continue;
    const [no, name, fig] = row;
    const colour = no.includes('{c}');
    p.info.partNo = colour ? no.replace('{c}', suf || '***') : no;
    p.info.oemName = name;
    p.info.fiche = `Suzuki DR650SEM1 E24 parts catalogue ${fig}${colour ? (suf ? ` (catalogued body colour ${suf})` : ' (this scheme\'s colour code is not in the catalogue)') : ''}`;
  }
}
