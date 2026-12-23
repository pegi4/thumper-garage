// What a build changes, in numbers the panel can stand behind.
//   weight .. wet weight of the stock bike (specs) + the change of every fitted part. Ride uses the same sum: the
//             controller puts it on model.geometry.buildKg, which src/sim/params.js adds to the bike's mass.
//   power ... the stock figure. No fitted part changes it here: the ride simulation keeps the factory torque curve,
//             and only a published claim is quoted.
//   sound ... the exhaust and intake drive the sound engine; the level is the catalogue's estimate against stock.
//   stance .. smaller wheels lower the bike and shorten the gearing. Ride uses the wheel radius of the model.
import { resolveConfig } from './options.js';
import { t } from '../ui/i18n.js';
import { ACCESSORY_KG, EXHAUST_KG, EXHAUST_POWER } from './data/weights.js';

/** What a choice does: 'ride' (felt in Ride), 'sound', or 'look' (only seen; its small weight is still counted). */
export function effectOf(group, choice) {
  if (!choice || choice.stock) return null;
  if (group === 'wheels') return 'ride';
  return 'look';
}
const kgOf = (bike, group, c) => c.kg ?? ACCESSORY_KG[`${bike}/${group}:${c.id}`] ?? ACCESSORY_KG[`${group}:${c.id}`] ?? null;

/** @param {object} cfg normalised config  @param {object} [specs]  @param {object} [geo] BikeModel.geometry with the build fitted */
export function buildStats(cfg, specs = null, geo = null) {
  const R = resolveConfig(cfg, specs), items = [], unknown = [];
  if (!R) return null;
  for (const g of R.options.accessories) {
    const c = R.accessories[g.id]; if (!c || c.stock) continue;
    const kg = kgOf(cfg.bike, g.id, c);
    if (kg == null) { if (c.visual && c.visual !== 'none') unknown.push(c.label); } else if (kg) items.push({ label: c.label, kg, est: true });
  }
  const ex = R.exhaust, stockEx = R.options.exhaust[0], w = EXHAUST_KG[ex.id];
  if (ex.id !== stockEx.id) { if (w) items.push({ label: ex.name, kg: w.kg, est: !w.pub }); else unknown.push(ex.name); }
  const ch = specs?.chassis || {}, wet = +ch.wet_weight_kg || null, dry = +ch.dry_weight_kg || null, base = wet || dry;
  const delta = Math.round(items.reduce((a, i) => a + i.kg, 0) * 10) / 10, e = specs?.engine || {}, hp = +e.power_hp || (+e.power_kw ? e.power_kw / 0.7457 : null);
  const kg = { base, wet: !!wet, delta, total: base ? base + delta : null, items, unknown, est: items.some((i) => i.est) };
  const dB = ex.id === stockEx.id ? 0 : ex.catalogueSim?.dB ?? ex.sim?.dB ?? null;
  const out = {
    kg, power: { hp, rpm: e.power_rpm || null, claim: EXHAUST_POWER[ex.id] || null },
    kgPerHp: hp && kg.total ? kg.total / hp : null, stockKgPerHp: hp && base ? base / hp : null,
    sound: { exhaust: ex.name, stock: ex.id === stockEx.id, dB, intake: R.intake?.name || null, intakeStock: !R.intake || R.intake.id === R.options.intake[0]?.id },
    ride: [],
  };
  if (geo?.stock) {
    const rear = geo.rearWheelRadius / geo.stock.rearWheelRadius, drop = (geo.stock.seatY - geo.seat.y) * 1000;
    if (Math.abs(rear - 1) > 0.004) out.ride.push(t(rear < 1 ? 'gearing {n}% shorter' : 'gearing {n}% taller', { n: Math.abs((1 - rear) * 100).toFixed(0) }));
    if (Math.abs(drop) > 4) out.ride.push(t(drop > 0 ? 'seat {n} mm lower' : 'seat {n} mm higher', { n: Math.abs(Math.round(drop / 5) * 5) }));
  }
  return out;
}
