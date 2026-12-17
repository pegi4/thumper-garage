// Spec sheet panel: every field of SPECS[id], grouped and formatted, plus a torque/power chart.
import { h, clear, escapeHtml, fmtNum } from './dom.js';

const UNITS = [
  [/_cc$/, 'cc'], [/_mm$/, 'mm'], [/_hp$/, 'hp'], [/_rpm$/, 'rpm'], [/_nm$/, 'N·m'], [/_kg$/, 'kg'],
  [/_kmh$/, 'km/h'], [/_deg$/, '°'], [/_w$/, 'W'], [/_l$/, 'L'], [/_in_mm$/, 'mm'], [/_ex_mm$/, 'mm'],
];
const LABELS = {
  displacement_cc: 'Displacement', bore_mm: 'Bore', stroke_mm: 'Stroke', compression: 'Compression ratio',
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
};
const SECTIONS = [
  ['engine', 'Engine'], ['transmission', 'Transmission'], ['chassis', 'Chassis & dimensions'], ['suspension', 'Suspension'],
  ['wheels', 'Wheels & tyres'], ['brakes', 'Brakes'], ['electrical', 'Electrical'], ['sound', 'Sound character'],
];

function unitFor(key) { for (const [re, u] of UNITS) if (re.test(key)) return u; return ''; }
function label(key) { return LABELS[key] || key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()); }

function fmtValue(key, v) {
  if (v == null) return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number') {
    const u = unitFor(key);
    const d = Math.abs(v) < 10 && !Number.isInteger(v) ? 3 : 1;
    if (key === 'compression') return `${fmtNum(v, 1)} : 1`;
    return `${fmtNum(v, d)}${u ? (u === '°' ? '°' : ` ${u}`) : ''}`;
  }
  if (Array.isArray(v)) {
    if (key === 'ratios') return v.map((r, i) => `${i + 1}: ${fmtNum(r, 3)}`).join(' · ');
    if (v.every((x) => typeof x !== 'object')) return v.join(', ');
    return null;
  }
  if (typeof v === 'object') {
    if ('front' in v && 'rear' in v && typeof v.front === 'number') return `${v.front} / ${v.rear} T  (${fmtNum(v.rear / v.front, 3)})`;
    return null;
  }
  return String(v);
}

export class SpecSheet {
  constructor(root) { this.root = root; }

  render(specs, bikeName) {
    clear(this.root);
    if (!specs) {
      this.root.append(h('div.insp-empty', h('div.insp-empty-title', 'Spec data not available'), h('div.insp-empty-text', `No technical data loaded for ${bikeName || 'this bike'} yet.`)));
      return;
    }
    const est = new Set(specs.estimated || []);
    const head = h('div.spec-head',
      h('div.spec-maker', specs.maker || ''),
      h('div.spec-name', specs.name || bikeName || specs.id),
      specs.years ? h('div.spec-sub', specs.years) : null,
      specs.variant ? h('div.spec-variant', { title: 'Click to expand', onclick: (e) => e.currentTarget.classList.toggle('open') }, specs.variant) : null,
    );
    this.root.append(head);
    const e = specs.engine || {};
    // headline figures
    const big = (v, u, l) => h('div.big', h('b', v ?? '—'), h('span.u', u), h('span.l', l));
    this.root.append(h('div.spec-bigs',
      big(e.displacement_cc != null ? fmtNum(e.displacement_cc) : null, 'cc', e.valves ? `${e.valves}-valve single` : 'single'),
      big(e.power_hp != null ? fmtNum(e.power_hp, 1) : null, 'hp', e.power_rpm ? `@ ${fmtNum(e.power_rpm)} rpm` : 'power'),
      big(e.torque_nm != null ? fmtNum(e.torque_nm, 1) : null, 'N·m', e.torque_rpm ? `@ ${fmtNum(e.torque_rpm)} rpm` : 'torque'),
      big(specs.chassis?.wet_weight_kg ?? specs.chassis?.dry_weight_kg, 'kg', specs.chassis?.wet_weight_kg ? 'wet' : 'dry'),
    ));
    if (Array.isArray(e.torque_curve) && e.torque_curve.length > 2) this.root.append(torqueChart(e.torque_curve, e));
    for (const [key, title] of SECTIONS) {
      const sec = specs[key];
      if (!sec || typeof sec !== 'object') continue;
      const rows = [];
      const walk = (obj, prefix, path) => {
        for (const [k, v] of Object.entries(obj)) {
          if (k === 'torque_curve') continue;
          const p = `${path}.${k}`;
          const f = fmtValue(k, v);
          if (f == null && v && typeof v === 'object' && !Array.isArray(v)) {
            rows.push(h('tr.sub', h('th', { colspan: 2 }, prefix + label(k))));
            walk(v, '', p);
            continue;
          }
          if (f == null) continue;
          const lab = (LABELS[k] || '').startsWith('  ') ? h('th.cont', '') : h('th', prefix + label(k));
          rows.push(h('tr', { class: `${est.has(p.slice(1)) ? 'est' : ''}${String(f).length > 26 ? ' long' : ''}` }, lab, h('td', f, est.has(p.slice(1)) ? h('span.est-mark', { title: 'Estimated value' }, '≈') : null)));
        }
      };
      walk(sec, '', `.${key}`);
      this.root.append(h('section.spec-sec', h('h4', title), h('table.kv', rows)));
    }
    if (Array.isArray(specs.colors) && specs.colors.length) {
      this.root.append(h('section.spec-sec', h('h4', 'Colour schemes'),
        h('div.spec-colors', specs.colors.map((c) => h('div.spec-color',
          h('div.sw', ['primary', 'secondary', 'accent', 'frame', 'rims', 'seat'].filter((k) => c[k]).map((k) => h('i', { style: { background: c[k] }, title: `${k}: ${c[k]}` }))),
          h('span', c.name || ''),
        )))));
    }
    if (specs.modelNotes) this.root.append(h('section.spec-sec', h('h4', 'Identification notes'), h('p.spec-notes', specs.modelNotes)));
    if (est.size) this.root.append(h('p.spec-foot', h('span.est-mark', '≈'), ' marks estimated values.'));
    if (Array.isArray(specs.sources) && specs.sources.length) {
      this.root.append(h('section.spec-sec', h('h4', 'Sources'),
        h('ul.spec-src', specs.sources.map((s) => h('li', /^https?:/.test(s) ? h('a', { href: s, target: '_blank', rel: 'noopener' }, s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)) : s)))));
    }
  }
}

function torqueChart(curve, e) {
  const W = 300, H = 140, pl = 30, pr = 30, pt = 12, pb = 22;
  const rpmMax = Math.max(...curve.map((c) => c[0]), e.limiter_rpm || 0);
  const rpmMin = Math.min(...curve.map((c) => c[0]));
  const pw = curve.map(([r, t]) => [r, (t * r) / 7121]); // hp (metric-ish: N·m·rpm / 7121 ≈ hp)
  const tMax = Math.max(...curve.map((c) => c[1])) * 1.15;
  const pMax = Math.max(...pw.map((c) => c[1])) * 1.15;
  const x = (r) => pl + ((r - rpmMin) / (rpmMax - rpmMin)) * (W - pl - pr);
  const yt = (t) => pt + (1 - t / tMax) * (H - pt - pb);
  const yp = (p) => pt + (1 - p / pMax) * (H - pt - pb);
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
    <text x="${W - 4}" y="${pt + 8}" class="ax pwc" text-anchor="end">${Math.round(pMax)}</text><text x="${W - 4}" y="${H - pb}" class="ax pwc" text-anchor="end">hp</text>
  </svg>`;
  return h('section.spec-sec', h('h4', 'Full-throttle curve ', h('span.legend', { html: '<i class="tq"></i>torque <i class="pw"></i>power' })), h('div', { html: svg }));
}

export { escapeHtml };
