// Spec sheet panel: every field of SPECS[id], grouped and formatted, plus a torque/power chart.
import { h, clear, escapeHtml, fmtNum, iconEl } from './dom.js';
import { t, tc, power } from './i18n.js';

const UNITS = [
  [/_n_per_mm$/, 'N/mm'], [/_kgm2$/, 'kg·m²'], [/_pct$/, '%'], [/_kw$/, 'kW'], [/_ml$/, 'ml'], [/_m$/, 'm'],
  [/_cc$/, 'cc'], [/_mm$/, 'mm'], [/_hp$/, 'hp'], [/_rpm$/, 'rpm'], [/_nm$/, 'N·m'], [/_kg$/, 'kg'],
  [/_kmh$/, 'km/h'], [/_deg$/, '°'], [/_w$/, 'W'], [/_l$/, 'L'], [/_in_mm$/, 'mm'], [/_ex_mm$/, 'mm'],
];
const LABELS = {
  displacement_cc: 'Displacement', bore_mm: 'Bore', stroke_mm: 'Piston stroke', compression: 'Compression ratio',
  valves: 'Valves', valvetrain: 'Valvetrain', cooling: 'Cooling', fuel_system: 'Fuel system', carb: 'Carburettor',
  ignition: 'Ignition', starter: 'Starter', power_hp: 'Max power', power_rpm: '  @', torque_nm: 'Max torque', torque_rpm: '  @',
  idle_rpm: 'Idle', redline_rpm: 'Redline', limiter_rpm: 'Rev limiter', conrod_mm: 'Con-rod (c-c)', cylinder_tilt_deg: 'Cylinder tilt',
  balancer: 'Balancer shaft', valve_lift_in_mm: 'Valve lift — intake', valve_lift_ex_mm: 'Valve lift — exhaust', oil_system: 'Lubrication',
  gears: 'Gears', primary_ratio: 'Primary ratio', ratios: 'Gear ratios', final_drive: 'Final drive', clutch: 'Clutch', chain: 'Chain',
  frame: 'Frame', rake_deg: 'Rake', trail_mm: 'Trail', wheelbase_mm: 'Wheelbase', seat_height_mm: 'Seat height',
  ground_clearance_mm: 'Ground clearance', dry_weight_kg: 'Dry weight', wet_weight_kg: 'Wet weight', fuel_l: 'Fuel capacity',
  length_mm: 'Length', width_mm: 'Width', height_mm: 'Height', top_speed_kmh: 'Top speed',
  front_tire: 'Front tyre', rear_tire: 'Rear tyre', front_rim: 'Front rim', rear_rim: 'Rear rim', spokes_front: 'Spokes (front)', spokes_rear: 'Spokes (rear)',
  headlight: 'Headlight', battery: 'Battery', generator_w: 'Generator', type: 'Type', dia_mm: 'Diameter', travel_mm: 'Travel',
  adjust: 'Adjustment', linkage: 'Linkage', disc_mm: 'Disc', drum_mm: 'Drum', pistons: 'Pistons',
  notes: 'Character', exhaust: 'Exhaust', muffler: 'Muffler', intake_notes: 'Intake',
  crank_center_m: 'Crank centre', inertia_kgm2: 'Crank inertia',
  primary_teeth: 'Primary gears', firing: 'Firing angles', firing_interval_deg: 'Firing intervals',
  final_drive_ratio: 'Final drive ratio', kerb_weight_kg: 'Kerb weight',
  spring_rate_n_per_mm: 'Spring rate', disc_thickness_mm: 'Disc thickness', eye_to_eye_mm: 'Eye to eye',
  weight_distribution_front_pct: 'Front load', front_radius_m: 'Front radius', rear_radius_m: 'Rear radius',
  rolling_radius_m: 'Rolling radius', footpeg_height_mm: 'Footpeg height', oil_ml: 'Oil volume',
  cycle: 'Cycle', cylinders: 'Cylinders', firing_order: 'Firing order', stock_pairing: 'Pipe pairing', starter_kw: 'Starter motor',
  valve_head_in_mm: 'Intake valve head', valve_head_ex_mm: 'Exhaust valve head', oil_level_mm: 'Fork oil level', gear_teeth: 'Gear teeth',
  shift_pattern: 'Shift pattern', front: 'Front', rear: 'Rear', side: 'Side', radius_m: 'Tyre radius', abs: 'ABS', variant: 'Variant', discs: 'Discs',
  turning_radius_mm: 'Turning radius', swingarm_length_mm: 'Swingarm length', fork_pitch_mm: 'Fork leg spacing',
  spring_free_length_mm: 'Spring free length', spring_installed_length_mm: 'Spring installed length', spring_length_with_spacer_mm: 'Spring with spacer',
  preload_positions: 'Preload steps', standard_preload: 'Standard preload', static_sag_mm: 'Static sag', riding_sag_mm: 'Riding sag', shock_stroke_mm: 'Shock stroke',
  outlets: 'Outlets', outlets_m: 'Outlet positions',
  outlet_m: 'Outlet position', outlet_b_m: 'Second outlet', stock_exhaust_weight_kg: 'Exhaust weight',
};
/** Data for the engine model and the configurator, not for a reader. */
const HIDDEN = new Set(['torque_curve', 'spark_cut', 'stockExhaustId']);
const SECTIONS = [
  ['engine', 'Engine'], ['transmission', 'Transmission'], ['chassis', 'Chassis & dimensions'], ['suspension', 'Suspension'],
  ['wheels', 'Wheels & tyres'], ['brakes', 'Brakes'], ['electrical', 'Electrical'], ['sound', 'Sound character'],
];

function unitFor(key) { for (const [re, u] of UNITS) if (re.test(key)) return u; return ''; }
function label(key) { return LABELS[key] ? t(LABELS[key]) : key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()); }

function fmtValue(key, v) {
  if (v == null) return '—';
  if (typeof v === 'boolean') return v ? t('Yes') : t('No');
  if (typeof v === 'number') {
    const u = t(unitFor(key));
    if (key.endsWith('_hp')) v = power(v);
    const d = key.endsWith('_kgm2') ? 5 : Math.abs(v) < 10 && !Number.isInteger(v) ? 3 : 1;
    if (key === 'cycle') return t(v === 2 ? '2-stroke' : '4-stroke');
    if (key === 'compression') return `${fmtNum(v, 1)} : 1`;
    return `${fmtNum(v, d)}${u ? (u === '°' ? '°' : ` ${u}`) : ''}`;
  }
  if (Array.isArray(v)) {
    if (key === 'ratios') return v.map((r, i) => `${i + 1}: ${fmtNum(r, 3)}`).join(' · ');
    if (key === 'primary_teeth') return v.join(' / ') + ' T';
    if (key === 'firing' || key === 'firing_interval_deg') return v.map(n => n + '°').join(' · ');
    if (key.endsWith('_m') && v.every(Number.isFinite)) return v.map(n => fmtNum(n, 3)).join(', ') + ' m';
    if (v.every((x) => typeof x !== 'object')) return v.map((x) => (typeof x === 'string' ? tc(x, 'spec') : x)).join(', ');
    return null;
  }
  if (typeof v === 'object') {
    if ('front' in v && 'rear' in v && typeof v.front === 'number') return `${v.front} / ${v.rear} T  (${fmtNum(v.rear / v.front, 3)})`;
    return null;
  }
  return tc(String(v), 'spec');
}

export class SpecSheet {
  constructor(root, onDrawing) {
    this.root = root;
    this.onDrawing = onDrawing;
    this.showSources = false;
  }

  async toggleSources(button, specs) {
    if (button.hasAttribute('aria-busy')) return;
    const show = button.getAttribute('aria-pressed') !== 'true';
    const root = this.root;
    if (show && !root.querySelector('.spec-source')) {
      button.setAttribute('aria-busy', 'true');
      try {
        const { measurementSource } = await import('../data/measurement-sources.js');
        if (!root.contains(button)) return;
        for (const cell of root.querySelectorAll('td[data-measure]')) {
          const { kind, label, detail } = measurementSource(specs, cell.dataset.measure);
          cell.append(h('details.spec-source', { dataset: { kind } },
            h('summary', tc(label, 'source')), h('div', t(detail))));
        }
      } catch {
        button.textContent = t('Try again');
        return;
      } finally {
        button.removeAttribute('aria-busy');
      }
    }
    this.showSources = show;
    button.textContent = t('Sources');
    button.setAttribute('aria-pressed', String(show));
    root.classList.toggle('show-sources', show);
  }

  render(specs, bikeName) {
    clear(this.root);
    this.root.classList.remove('show-sources');
    if (!specs) {
      this.root.append(h('div.insp-empty', h('div.insp-empty-title', t('No specs yet')), h('div.insp-empty-text', t('There is no data for this bike yet.'))));
      return;
    }
    const est = new Set(specs.estimated || []);
    const head = h('div.spec-head',
      h('div.spec-name', specs.name || bikeName || specs.id),
      specs.years ? h('div.spec-sub', specs.years) : null,
      specs.variant ? h('div.spec-variant', { title: t('Show all'), onclick: (e) => e.currentTarget.classList.toggle('open') }, specs.variant) : null,
    );
    this.root.append(head);
    const sources = h('button.btn', { id: 'spec-sources', type: 'button', 'aria-pressed': 'false',
      onclick: () => this.toggleSources(sources, specs) }, t('Sources'));
    this.root.append(h('div.spec-tools',
      this.onDrawing && h('button.btn', { id: 'spec-drawing', type: 'button', 'aria-haspopup': 'dialog',
        onclick: event => this.onDrawing(event.currentTarget) }, iconEl('layers'), t('Drawing sheet')),
      sources));
    const e = specs.engine || {};
    const is2T = e.cycle === 2;
    const limiterLabel = e.spark_cut === false ? t('Estimated shift guide') : t('Rev limiter');
    // headline figures
    const big = (v, u, l) => h('div.big', h('b', v ?? '—'), h('span.u', u), h('span.l', l));
    this.root.append(h('div.spec-bigs',
      big(e.displacement_cc != null ? fmtNum(e.displacement_cc, 1) : null, 'cc',
        t(e.cylinders === 4 ? 'Inline four' : e.cylinders === 2 ? 'Parallel twin' : is2T ? '2-stroke' : 'Single')),
      big(e.power_hp != null ? fmtNum(power(e.power_hp), 1) : null, t('hp'), e.power_rpm ? t('at {rpm} rpm', { rpm: fmtNum(e.power_rpm) }) : t('power')),
      big(e.torque_nm != null ? fmtNum(e.torque_nm, 1) : null, 'N·m', e.torque_rpm ? t('at {rpm} rpm', { rpm: fmtNum(e.torque_rpm) }) : t('torque')),
      big(specs.chassis?.wet_weight_kg ?? specs.chassis?.dry_weight_kg ? fmtNum(specs.chassis.wet_weight_kg ?? specs.chassis.dry_weight_kg, 1) : null, 'kg', specs.chassis?.wet_weight_kg ? t('ready to ride') : t('dry')),
    ));
    if (Array.isArray(e.torque_curve) && e.torque_curve.length > 2) this.root.append(torqueChart(e.torque_curve, e));
    for (const [key, title] of SECTIONS) {
      const sec = specs[key];
      if (!sec || typeof sec !== 'object') continue;
      const rows = [];
      const walk = (obj, prefix, path) => {
        for (const [k, v] of Object.entries(obj)) {
          if (HIDDEN.has(k)) continue;
          if (is2T && ['valves', 'valve_lift_in_mm', 'valve_lift_ex_mm'].includes(k)) continue;
          const p = `${path}.${k}`;
          const f = fmtValue(k, v);
          const keyLabel = (kk) => kk === 'limiter_rpm' ? limiterLabel : (is2T && kk === 'valvetrain') ? t('Port control') : label(kk);
          if (f == null && v && typeof v === 'object' && !Array.isArray(v)) {
            rows.push(h('tr.sub', h('th', { colspan: 2 }, prefix + keyLabel(k))));
            walk(v, '', p);
            continue;
          }
          if (f == null) continue;
          const lab = (LABELS[k] || '').startsWith('  ') ? h('th.cont', '') : h('th', prefix + keyLabel(k));
          const measurement = typeof v === 'number' || (Array.isArray(v) && v.every(Number.isFinite)) ||
            (v && typeof v === 'object' && Number.isFinite(v.front) && Number.isFinite(v.rear));
          const attr = measurement ? { dataset: { measure: p.slice(1) } } : {};
          rows.push(h('tr', { class: `${est.has(p.slice(1)) ? 'est' : ''}${String(f).length > 26 ? ' long' : ''}` }, lab,
            h('td', attr, f, est.has(p.slice(1)) ? h('span.est-mark', { title: t('Estimated value') }, '≈') : null)));
        }
      };
      walk(sec, '', `.${key}`);
      this.root.append(h('section.spec-sec', h('h4', t(title)), h('table.kv', rows)));
    }
    if (Array.isArray(specs.colors) && specs.colors.length) {
      this.root.append(h('section.spec-sec', h('h4', t('Colours')),
        h('div.spec-colors', specs.colors.map((c) => h('div.spec-color',
          h('div.sw', ['primary', 'secondary', 'accent', 'frame', 'rims', 'seat'].filter((k) => c[k]).map((k) => h('i', { style: { background: c[k] }, title: `${k}: ${c[k]}` }))),
          h('span', c.name || ''),
        )))));
    }
    if (specs.modelNotes) this.root.append(h('section.spec-sec', h('h4', t('How to recognise it')), h('p.spec-notes', specs.modelNotes)));
    if (est.size) this.root.append(h('p.spec-foot', h('span.est-mark', '≈'), ` ${t('marks an estimated value.')}`));
    if (this.showSources) this.toggleSources(sources, specs);
    if (Array.isArray(specs.sources) && specs.sources.length) {
      this.root.append(h('section.spec-sec', h('h4', t('Sources')),
        h('ul.spec-src', specs.sources.map((s) => h('li', /^https?:/.test(s) ? h('a', { href: s, target: '_blank', rel: 'noopener' }, s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)) : s)))));
    }
  }
}

function torqueChart(curve, e) {
  const W = 300, H = 140, pl = 30, pr = 30, pt = 12, pb = 22;
  const rpmMax = Math.max(...curve.map((c) => c[0]), e.limiter_rpm || 0);
  const rpmMin = Math.min(...curve.map((c) => c[0]));
  const pw = curve.map(([r, nm]) => [r, power((nm * r) / 7121)]);
  const tMax = Math.max(...curve.map((c) => c[1])) * 1.15;
  const pMax = Math.max(...pw.map((c) => c[1])) * 1.15;
  const x = (r) => pl + ((r - rpmMin) / (rpmMax - rpmMin)) * (W - pl - pr);
  const yt = (t) => pt + (1 - Math.max(0, t) / tMax) * (H - pt - pb);
  const yp = (p) => pt + (1 - Math.max(0, p) / pMax) * (H - pt - pb);
  const path = (pts, fy) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${fy(p[1]).toFixed(1)}`).join('');
  let grid = '';
  const step = rpmMax > 8000 ? 2000 : 1000;
  for (let r = Math.ceil(rpmMin / step) * step; r <= rpmMax; r += step) {
    grid += `<line x1="${x(r)}" x2="${x(r)}" y1="${pt}" y2="${H - pb}" class="g"/><text x="${x(r)}" y="${H - 7}" class="ax" text-anchor="middle">${r / 1000}k</text>`;
  }
  const red = e.redline_rpm ? `<rect x="${x(e.redline_rpm)}" y="${pt}" width="${Math.max(0, x(rpmMax) - x(e.redline_rpm))}" height="${H - pt - pb}" class="red"/>` : '';
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="tq-chart">${red}${grid}
    <path d="${path(curve, yt)}" class="tq"/><path d="${path(pw, yp)}" class="pw"/>
    <text x="4" y="${pt + 8}" class="ax tqc">${Math.round(tMax)}</text><text x="4" y="${H - pb}" class="ax tqc">N·m</text>
    <text x="${W - 4}" y="${pt + 8}" class="ax pwc" text-anchor="end">${Math.round(pMax)}</text><text x="${W - 4}" y="${H - pb}" class="ax pwc" text-anchor="end">${t('hp')}</text>
  </svg>`;
  return h('section.spec-sec', h('h4', t('Full throttle'), h('span.legend', { html: `<i class="tq"></i>${t('torque')} <i class="pw"></i>${t('power')}` })), h('div', { html: svg }));
}

export { escapeHtml };
