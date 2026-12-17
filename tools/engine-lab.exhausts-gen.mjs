// Regenerates the CATALOGUE data block inside src/audio/exhausts.js from research/sounds/EXHAUSTS.json.
//   node tools/engine-lab.exhausts-gen.mjs
// Only the region between the "<generated-catalogue>" markers is rewritten; the hand-written
// geometry → network compiler around it is untouched. The research JSON is read as DATA only.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = JSON.parse(fs.readFileSync(path.join(root, 'research/sounds/EXHAUSTS.json'), 'utf8'));
const target = path.join(root, 'src/audio/exhausts.js');
const BIKES = ['xr650r', 'xr650l', 'nx650', 'xt600', 'dr650se'];

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const notes = (gn) => {
  const o = {};
  for (const [k, v] of Object.entries(gn || {})) o[k] = [v.pm ?? null, v.basis || 'est'];
  return o;
};
const geom = (g) => {
  const o = {};
  for (const [k, v] of Object.entries(g || {})) o[k] = typeof v === 'number' ? v : v ?? null;
  return o;
};
const simOf = (s) => (s ? { dB: num(s.dB_vs_stock), open: num(s.openness), bark: num(s.bark), crackle: num(s.crackle) } : null);

const out = {};
for (const b of BIKES) {
  const x = src[b];
  const st = x.stock;
  out[b] = {
    stock: {
      id: `${b}-stock`, brand: 'OEM', model: 'Stock system', type: 'stock', status: 'oem',
      layout: st.layout, ports: st.ports, geometry: geom(st.geometry), notes: notes(st.geometry_notes),
      materials: st.materials || '', weightKg: num(st.weightKg), sparkArrestor: !!st.spark_arrestor,
      sound: st.sound || '', description: st.description || '', confidence: 'medium',
      dB: st.dB ? { value: num(st.dB.value), method: st.dB.method || '' } : null,
      variants: (st.variants || []).map((v) => ({ id: v.id, name: v.name, sim: simOf(v.sim) })),
      sources: (st.sources || []).slice(0, 4),
    },
    options: x.options.map((o) => ({
      id: o.id, brand: o.brand, model: o.model, type: o.type, fits: o.fits, status: o.status,
      confidence: o.confidence, geometry: geom(o.geometry), notes: notes(o.geometry_notes),
      materials: o.materials || '', weightKg: num(o.weightKg),
      dB: o.dB ? { value: num(o.dB.value), method: o.dB.method || '' } : null,
      sound: o.sound || '', urls: (o.urls || []).slice(0, 3), sim: simOf(o.sim),
    })),
    intake: x.intake.map((i) => ({ id: i.id, name: i.name, sound: i.sound || '', sim: i.sim || {}, jetting: i.jetting || '' })),
    notFound: Object.keys(x.not_found || {}),
  };
}

let body = '// <generated-catalogue> — do not edit by hand; run `node tools/engine-lab.exhausts-gen.mjs`\n';
body += `// generated ${new Date().toISOString().slice(0, 10)} from research/sounds/EXHAUSTS.json (generated ${src._meta.generated})\n`;
body += 'export const CATALOGUE = {\n';
for (const b of BIKES) {
  const c = out[b];
  body += `  ${b}: {\n    stock: ${JSON.stringify(c.stock)},\n    options: [\n`;
  for (const o of c.options) body += `      ${JSON.stringify(o)},\n`;
  body += '    ],\n    intake: [\n';
  for (const i of c.intake) body += `      ${JSON.stringify(i)},\n`;
  body += `    ],\n    notFound: ${JSON.stringify(c.notFound)},\n  },\n`;
}
body += '};\n// </generated-catalogue>';

let text = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
const re = /\/\/ <generated-catalogue>[\s\S]*?\/\/ <\/generated-catalogue>/;
if (!re.test(text)) throw new Error('markers not found in src/audio/exhausts.js');
text = text.replace(re, body);
fs.writeFileSync(target, text);
console.log('wrote', target, `${text.length} bytes`);
