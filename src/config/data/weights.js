// Weight change of each exhaust against the stock silencer, in kilograms. `pub`: the maker or shop publishes the
// change or both weights; otherwise one side is an estimate. Sources: research/sounds/EXHAUSTS.json (weight_note) and
// the option records in src/audio/physical/networks-*.js. Options without an entry have no known weight.
const pub = (kg) => ({ kg, pub: true }), est = (kg) => ({ kg });
export const EXHAUST_KG = {
  // XR650R: the stock silencer (4 kg) is an estimate
  'xr650r-fmf-q4': est(-1.2), 'xr650r-fmf-powercore4': est(-1.8), 'xr650r-dg-v2': est(-1.5), 'xr650r-gpr-furore': est(-2.2),
  // XR650L: ProCycle, "8 pounds lighter than the stock muffler"; the others against the weight derived from it
  'xr650l-fmf-q4': pub(-3.6), 'xr650l-fmf-powercore4': est(-4.2), 'xr650l-dg-v2': est(-3.9), 'xr650l-delkevic-350-oval-ss': est(-3.8), 'xr650l-delkevic-343-xoval-ti': est(-4), 'xr650l-delkevic-reverse-cone': est(-4.7),
  // DR650SE: Delkevic weighs the OEM silencer at 4.6 kg and the system at 6.0 kg
  'dr650-fmf-q4': pub(-1.8), 'dr650-fmf-powercore4': est(-2.4), 'dr650-leovince-x3-enduro': pub(-0.7), 'dr650-dg-v2': pub(-2.1), 'dr650-dg-rst': pub(-1.1), 'dr650-yoshimura-rs2': pub(-3.1), 'dr650-twobrothers-s1r': pub(-4.5), 'dr650-delkevic-gl10-full': pub(-2), 'dr650-delkevic-gl10-slipon': pub(-2),
  'fz6-leovince-lvone': pub(-0.8),
  'f900xr-akrapovic-ti': pub(-1), 'f900xr-sc-conic': pub(-2.5), 'f900xr-mivv-xm1': pub(-4.6), 'f900xr-leovince-factory-s': pub(-3.5),
  'vit401g1-leovince-gp-one': pub(-0.4), 'vit401g1-leovince-lv10': pub(-0.8), 'vit401g1-leovince-lv10-ti': pub(-1.15), 'vit401g1-leovince-lv10-carbon': pub(-0.95),
  'sx125-leovince-lv-one-evo': pub(-3),
};
/** Published power claims, quoted and not simulated. */
export const EXHAUST_POWER = { 'dr650-twobrothers-s1r': 'maker claims +2.2 hp' };
/** Accessories from bikes.js without a weight of their own (estimates). */
export const ACCESSORY_KG = { 'handguards:wrap': 0.7, 'handguards:deflector': 0.3, 'handguards:none': -0.3, 'skid:bash': 1.6, 'rack:rack': 1.8, 'rack:removed': -1.4, 'rack:sub': 1.5,
  // XR650L: the OEM shells weigh 0.2 kg each (src/bikes/xr650l/body.js), and every other choice takes them off
  'xr650l/handguards:oem': 0, 'xr650l/handguards:wrap': 0.3, 'xr650l/handguards:none': -0.4,
  // oversize tanks: the extra fuel and shell when full
  'xr650l/tank:large': 4, 'dr650se/tank:large': 4.6, 'nx650/tank:large': 2.6,
};
