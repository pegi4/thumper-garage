// Selected SM 610 i.e. references from C8-HV-2009, also present in MY2008.
// Keep variant-dependent items separate and omit ambiguous supersessions.
// Gear 5 and 6 input pinions share one service part.
export const fiche = {
  base_gasket: ['161540702', '051002 #9'],
  head_gasket: ['800064726', '051002 #25'],
  valve_intake_left: ['8000A9320', '051002 #27'],
  valve_intake_right: ['8000A9320', '051002 #27'],
  valve_exhaust_left: ['8000A9321', '051002 #33'],
  valve_exhaust_right: ['8000A9321', '051002 #33'],
  cylinder_head: ['8B0081645', '051002 #29'],
  water_pump: ['80C075766', '051002 #53'],
  cylinder: ['8000A5012', '051002 #59'],
  rocker_intake: ['800081648', '051003 #4'],
  rocker_exhaust: ['800081649', '051003 #13'],
  camshaft: ['8A0085378', '051003 #14'],
  cam_sprocket: ['800093923', '051003 #16'],
  cam_chain: ['800058541', '051003 #22'],
  crankshaft: ['800098007', '051004 #2'],
  conrod: ['800098006', '051004 #3'],
  wrist_pin: ['8000A5324', '051004 #4'],
  piston: ['8000A5013', '051004 #7'],
  balancer: ['800071023', '051004 #15'],
  balancer_drive: ['800071021', '051004 #10'],
  radiator_right: ['800087119', '051005 #13'],
  radiator_left: ['800087120', '051005 #23'],
  cooling_fan: ['8000A7715', '051005 #39'],
  crankcase_left: ['8000A5001', '051006 #6'],
  front_sprocket: ['800063830', '051006 #33'],
  crankcase_right: ['8000A5001', '051007 #7'],
  gear_1_output: ['800074862', '051009 #25'],
  gear_2_input: ['800074863', '051009 #8'],
  gear_2_output: ['800074864', '051009 #1'],
  gear_3_input: ['800079688', '051009 #15'],
  gear_3_output: ['800079690', '051009 #4'],
  gear_4_input: ['800079686', '051009 #30'],
  gear_4_output: ['800079693', '051009 #17'],
  gear_5_input: ['800079687', '051009 #22'],
  gear_5_output: ['800079692', '051009 #6'],
  gear_6_input: ['800079687', '051009 #22'],
  gear_6_output: ['800079691', '051009 #5'],
  primary_gear: ['800097935', '051009 #42'],
  countershaft: ['8A0060463', '051009 #13'],
  spark_plug: ['8000A5508', '051012 #28'],
  throttle_body: ['8000A6761', '051013 #6'],
  fuel_injector: ['8000A9264', '051013 #9'],
  frame: ['8A00B0844', '051015 #12'],
  subframe: ['8000A7804', '051015 #36'],
  swingarm_pivot_bolt: ['800071620', '051017 #13'],
  swingarm: ['8B0099616', '051017 #17'],
  chain_guard: ['8000A5311', '051017 #25'],
  rear_shock: ['8000A5312', '051018 #21'],
  rear_caliper: ['800096939', '051020 #1'],
  seat: ['8000B0899', '051021 #19'],
  fuel_tank: ['80A0A7863', '051022 #34'],
  fuelCap: ['8000A9737', '051022 #29'],
  header_left: ['8000A5251', '051023 #1'],
  header_right: ['8000A5252', '051023 #2'],
  collector: ['8000A7907', '051023 #3'],
  lambda_sensor: ['8000A6741', '051023 #5'],
  muffler: ['8000A7909', '051023 #15'],
  front_caliper: ['8000A1707', '051024 #2'],
  front_rim: ['800091525', '051025 #2'],
  front_hub: ['8B0096838', '051025 #10'],
  front_disc: ['8000A1709', '051025 #11'],
  front_axle: ['8A0096932', '051025 #17'],
  rear_axle: ['800096940', '051026 #1'],
  rear_hub: ['8A0097593', '051026 #8'],
  rear_rim: ['800092612', '051026 #12'],
  rear_sprocket: ['8G0096837', '051026 #20'],
  headlight: ['800087562', '051028 #2'],
  regulator: ['8000A6768', '051028 #39'],
  battery: ['61311053000', '051028 #56'],
  tailLight: ['8000A8494', '051028 #63'],
};

const red = {
  headlightMask: ['80A0A4716', '051021 #4'],
  frontFender: ['80C0A4711', '051021 #11'],
  sidePanel_right: ['80A0A4738', '051021 #16'],
  sidePanel_left: ['80A0A4739', '051021 #23'],
  rearFender: ['80C0A8483', '051021 #40'],
  radiatorShroud_right: ['80D096816', '051022 #3'],
  radiatorShroud_left: ['80D096815', '051022 #33'],
};

const grey = {
  headlightMask: ['8000A6156', '051021 #4'],
  frontFender: ['8000A6154', '051021 #11'],
  sidePanel_right: ['8000A6168', '051021 #16'],
  sidePanel_left: ['8000A6167', '051021 #23'],
  rearFender: ['8000A8484', '051021 #40'],
  radiatorShroud_right: ['8000A6162', '051022 #3'],
  radiatorShroud_left: ['8000A6161', '051022 #33'],
};

const custom = new Set(['fuel_tank','seat','headlight','muffler','front_rim','rear_rim','collector']);
export function applyFiche(b, colorIndex, reference) {
  const panels = reference ? {} : colorIndex === 1 ? grey : red;
  for (const [id, [partNo, ref]] of Object.entries({...fiche,...panels})) {
    if (reference && custom.has(id)) continue;
    Object.assign(b.partById.get(id).info, { partNo, fiche: ref });
  }
}
