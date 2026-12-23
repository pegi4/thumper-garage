#!/usr/bin/env node
// Ask a vision model for located differences between a render and the reference photo from the same camera.
// Known-answer controls measure first whether a model can be trusted (research/VISUAL-QA.md has the scores).
//
//   node tools/visual/critic.mjs --controls --models google/gemini-3.8-flash,deepseek/deepseek-v4.1-flash [--bikes sx125,xr650r]
//   node tools/visual/critic.mjs xr650r fz6/right-front          # needs match.mjs output for these views
//   options: --model <id> or --models <a,b,c> (votes across models)  --repeats 2  --budget 1 (USD this run)  --cap 12 (USD, whole ledger)  --dry-run  --effort low
//
// Output: build/visual/critic/<bike>/<view>.json (findings, with part ids looked up in the id map) and controls.json.
// Money: every call is reserved at its worst case in build/visual/ledger.jsonl before it is sent, then settled with the
// billed cost; a call that could pass --budget or --cap is refused. Identical requests come from the cache, free.
// Privacy: only photos from the published-source folders below may leave the machine. The owner's photos never do.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { ROOT, loadRefs, pool } from './lib.mjs';

const OUT = path.join(ROOT, 'build/visual'), LEDGER = path.join(OUT, 'ledger.jsonl'), CACHE = path.join(OUT, 'cache');
const KEY = path.join(os.homedir(), '.config/thumper-garage/openrouter.key');
const API = 'https://openrouter.ai/api/v1/';
const PUBLIC = [/^research\/_3d-references\/ortho\//, /^research\/[^/]+(\/[^/]+)?\/(references|raw)\//, /^build\/refs-web\//];
// Best control score and no false alarms ($0.007 a call). qwen/qwen3.8-flash scores 0.7 of it for an eighth of the money.
const DEFAULT_MODEL = 'google/gemini-4-hydrogen';

const args = process.argv.slice(2), sel = [], o = { model: DEFAULT_MODEL, repeats: 1, budget: 1, cap: 12, effort: 'low', concurrency: 6, maxtokens: 6000 };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith('--')) sel.push(a);
  else if (['controls', 'dry-run'].includes(a.slice(2))) o[a.slice(2)] = true;
  else o[a.slice(2)] = args[++i];
}
const KINDS = ['missing', 'extra', 'shape', 'size', 'position', 'orientation', 'colour', 'graphics', 'material'];
const PROMPT = `Image A is a computer model of a motorcycle. Image B is the target. Both are seen from the same camera, so a part of A and the same part of B should cover the same pixels.
List the real differences in the motorcycle itself: parts that are missing, extra, the wrong shape, size, position, orientation, colour or finish in A compared with B.
Ignore the background, shadows, reflections, brightness, image sharpness, watermarks and text overlays outside the bike.
Compare region by region: front wheel and brake, fork and fender, headlight and screen, handlebar and mirrors, tank and shrouds, seat, tail and lights, side panels, exhaust, engine, frame, swingarm and shock, rear wheel and brake.
Report only what you can see in both images. If the two motorcycles are the same, return an empty list; an empty list is a good answer. Do not guess to fill the list. At most 12 items, most visible first.
box is [x0, y0, x1, y1] in image A, 0 to 1000 across the width and 0 to 1000 down the height. confidence is your probability that the difference is real.`;
const SCHEMA = { name: 'differences', strict: true, schema: { type: 'object', additionalProperties: false, required: ['differences'], properties: { differences: { type: 'array', items: {
  type: 'object', additionalProperties: false, required: ['part', 'kind', 'what', 'fix', 'box', 'severity', 'confidence'],
  properties: { part: { type: 'string' }, kind: { type: 'string', enum: KINDS }, what: { type: 'string', description: 'A versus B, with proportions' }, fix: { type: 'string', description: 'concrete change to A' }, box: { type: 'array', items: { type: 'number' } }, severity: { type: 'integer', description: '1 barely visible to 5 changes the identity' }, confidence: { type: 'number' } } } } } } };

// ---------------------------------------------------------------- money
// A retried request settles again under the same id, so every settled line counts; an open reservation counts until it settles.
const ledgerTotal = () => {
  let lines = []; try { lines = fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { /* no calls yet */ }
  const open = new Map(); let settled = 0;
  for (const e of lines) if (e.state === 'reserved') open.set(e.id, e.cost); else { settled += e.cost; open.delete(e.id); }
  return settled + [...open.values()].reduce((a, b) => a + b, 0);
};
const log = (e) => { fs.mkdirSync(OUT, { recursive: true }); fs.appendFileSync(LEDGER, JSON.stringify({ ts: new Date().toISOString(), ...e }) + '\n'); };
let spent = 0, reserved = 0, prices = null, calls = 0;
async function price(model) {
  prices ??= Object.fromEntries((await (await fetch(API + 'models')).json()).data.map((m) => [m.id, m.pricing]));
  if (!prices[model]) throw new Error(`unknown model ${model}`);
  return { in: +prices[model].prompt, out: +prices[model].completion };
}

// OpenRouter allows this account 20 requests a minute per model: space the calls, and wait once when told to.
const nextAt = new Map();
async function turn(model) { const t = Math.max(Date.now(), nextAt.get(model) || 0); nextAt.set(model, t + 3400); await new Promise((r) => setTimeout(r, t - Date.now())); }

const jpeg = (file) => execFileSync('convert', [file, '-background', 'white', '-alpha', 'remove', '-resize', '1024x1024>', '-strip', '-quality', '88', 'jpg:-'], { maxBuffer: 1 << 26 });

async function ask(model, fileA, fileB, repeat = 0, again = true) {
  const a = jpeg(fileA), b = jpeg(fileB);
  const body = { model, max_tokens: +o.maxtokens, usage: { include: true }, reasoning: { effort: o.effort }, response_format: { type: 'json_schema', json_schema: SCHEMA }, provider: { require_parameters: true },
    messages: [{ role: 'user', content: [{ type: 'text', text: PROMPT }, { type: 'text', text: 'Image A:' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + a.toString('base64') } }, { type: 'text', text: 'Image B:' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b.toString('base64') } }] }] };
  const id = createHash('sha256').update(JSON.stringify(body)).update(String(repeat)).digest('hex').slice(0, 24), cf = path.join(CACHE, id + '.json');
  if (fs.existsSync(cf)) return { ...JSON.parse(fs.readFileSync(cf, 'utf8')), cached: true };
  const p = await price(model), worst = 6000 * p.in + +o.maxtokens * p.out;
  if (o['dry-run']) { reserved += worst; calls++; return { differences: [], cost: 0 }; }
  if (spent + reserved + worst > +o.budget) throw new Error(`run budget $${o.budget} reached (spent $${spent.toFixed(3)})`);
  if (ledgerTotal() + worst > +o.cap) throw new Error(`cap $${o.cap} reached (ledger $${ledgerTotal().toFixed(3)})`);
  reserved += worst; log({ id, model, cost: worst, state: 'reserved' });
  let cost = worst, out = { error: 'no answer' }, limited = false;
  await turn(model);
  try {
    const res = await fetch(API + 'chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + fs.readFileSync(KEY, 'utf8').trim(), 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) });
    const j = await res.json();
    limited = res.status === 429;
    if (j.usage?.cost != null) cost = +j.usage.cost; else if (res.status >= 400 && res.status < 500) cost = 0;
    const text = j.choices?.[0]?.message?.content || '';
    try {
      const a = text.search(/[[{]/), v = JSON.parse(text.slice(a, Math.max(text.lastIndexOf('}'), text.lastIndexOf(']')) + 1));
      out = Array.isArray(v) ? { differences: v } : v;
      if (!Array.isArray(out.differences) || out.differences.some((d) => !Array.isArray(d.box) || d.box.length !== 4)) throw new Error('shape');
    } catch { out = { error: j.error?.message || `unparseable (${j.choices?.[0]?.finish_reason}): ${text.slice(0, 120)}` }; }
    out.tokens = [j.usage?.prompt_tokens, j.usage?.completion_tokens];
  } catch (e) { out = { error: e.message }; }
  reserved -= worst; spent += cost; calls++;
  log({ id, model, cost, state: out.error ? 'error' : 'done', error: out.error });
  if (limited && again) { nextAt.set(model, Date.now() + 65000); return ask(model, fileA, fileB, repeat, false); }
  out.cost = cost;
  if (!out.error) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(cf, JSON.stringify(out)); }
  return out;
}

const overlap = (a, b) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (w <= 0 || h <= 0) return 0; const i = w * h, A = (a[2] - a[0]) * (a[3] - a[1]), B = (b[2] - b[0]) * (b[3] - b[1]); return i / (A + B - i); };

// ---------------------------------------------------------------- controls
// One changed part per image. want = kinds that count as naming the defect.
const CONTROLS = {
  sx125: { view: 'right', list: [['same'], ['same-relit'], ['wheel', 'frontWheel', 1.15, ['size', 'shape']], ['flip', 'muffler', 0, ['orientation', 'shape', 'position']], ['color', 'radiatorShroud_right', '#1040c0', ['colour', 'graphics', 'material']], ['remove', 'mirror_right', 0, ['missing']], ['shift', 'seat', [0, 0.05, 0], ['position', 'shape', 'size']]] },
  xr650r: { view: 'right', list: [['same'], ['same-relit'], ['wheel', 'rearWheel', 0.87, ['size', 'shape']], ['flip', 'side_panel_right', 0, ['orientation', 'shape', 'position']], ['color', 'side_panel_right', '#20a040', ['colour', 'graphics', 'material']], ['remove', 'skid_plate', 0, ['missing', 'shape']], ['shift', 'headlight', [0.05, -0.06, 0], ['position', 'shape', 'size']]] },
  f900xr: { view: 'right', list: [['same'], ['same-relit'], ['wheel', 'frontWheel', 0.88, ['size', 'shape']], ['flip', 'muffler', 0, ['orientation', 'shape', 'position']], ['color', 'seat', '#b02020', ['colour', 'graphics', 'material']], ['remove', 'rear_hugger', 0, ['missing', 'shape']], ['shift', 'muffler', [0, 0.06, 0], ['position', 'shape', 'size']]] },
};

async function makeControls(bikes) {
  const { session, writeDataUrl } = await import('./lib.mjs');
  const dir = path.join(OUT, 'controls'), done = path.join(dir, 'truth.json');
  let truth = {}; try { truth = JSON.parse(fs.readFileSync(done, 'utf8')); } catch { /* first run */ }
  const need = bikes.filter((b) => !truth[b]);
  if (!need.length) return truth;
  const s = await session();
  try {
    for (const bike of need) {
      const [ref] = loadRefs([`${bike}/${CONTROLS[bike].view}`]), w = 1000, h = 640, page = await s.open(bike, { w, h });
      const shot = (extra = {}) => page.evaluate((q) => window.__vq.view(q), { cam: { ...ref.camera, fov: ref.camera.fov }, w, h, ...extra });
      const ids = await page.evaluate(() => window.__app.model.parts.map((p) => p.id));
      const base = await shot(), out = [];
      writeDataUrl(path.join(dir, `${bike}-base.png`), base.render);
      for (const [op, want, value, kinds] of CONTROLS[bike].list) {
        let part = want;
        if (part && op !== 'wheel' && !ids.includes(part)) { console.log(`${bike}: no part ${part}; have ${ids.filter((x) => x.includes(part.split('_')[0])).join(' ')}`); continue; }
        const r = await shot(op === 'same' ? {} : op === 'same-relit' ? { bg: 'studio' } : { tweak: { part, op, value } });
        const file = path.join(dir, `${bike}-${op}-${part || 'none'}.png`);
        writeDataUrl(file, r.render);
        // truth box: the changed pixels
        const box = op.startsWith('same') ? null : execFileSync('convert', [path.join(dir, `${bike}-base.png`), file, '-compose', 'difference', '-composite', '-colorspace', 'gray', '-threshold', '6%', '-morphology', 'open', 'square:2', '-trim', '-format', '%w %h %X %Y', 'info:'], { encoding: 'utf8' }).trim().split(/\s+/).map(Number);
        out.push({ op, part, kinds, file, box: box && [box[2] / w * 1000, box[3] / h * 1000, (box[2] + box[0]) / w * 1000, (box[3] + box[1]) / h * 1000] });
      }
      truth[bike] = out; await page.close();
    }
  } finally { await s.close(); }
  fs.writeFileSync(done, JSON.stringify(truth, null, 1));
  return truth;
}

async function controls() {
  const bikes = (o.bikes || Object.keys(CONTROLS).join(',')).split(','), models = (o.models || o.model).split(',');
  const truth = await makeControls(bikes), rows = [];
  const jobs = models.flatMap((model) => bikes.flatMap((bike) => truth[bike].flatMap((c) => Array.from({ length: +o.repeats }, (_, r) => ({ model, bike, c, r })))));
  await pool(jobs, +o.concurrency, async ({ model, bike, c, r }) => {
    // A = the model with the defect, B = the clean target; the box is therefore asked for in the changed image
    const a = await ask(model, c.file, path.join(OUT, 'controls', `${bike}-base.png`), r).catch((e) => ({ error: e.message }));
    const d = a.differences || [], conf = d.filter((x) => x.confidence >= 0.5);
    const at = c.box ? conf.filter((x) => overlap(x.box, c.box) > 0.12) : [];
    rows.push({ model, bike, op: c.op, part: c.part, error: a.error, cost: a.cost || 0, located: at.length > 0, named: at.some((x) => c.kinds.includes(x.kind)), extra: conf.length - at.length, answer: d.map((x) => `${x.part}/${x.kind}/${x.confidence}: ${x.what}`.slice(0, 160)) });
  });
  const sum = models.map((model) => {
    const m = rows.filter((r) => r.model === model && !r.error), def = m.filter((r) => !r.op.startsWith('same')), same = m.filter((r) => r.op.startsWith('same'));
    const mean = (l, f) => l.length ? l.reduce((s, x) => s + f(x), 0) / l.length : 0;
    const hit = mean(def, (r) => +r.located), named = mean(def, (r) => +r.named), fpSame = mean(same, (r) => +(r.extra > 0)), extra = mean(def, (r) => r.extra), cost = mean(m, (r) => r.cost);
    return { model, n: m.length, errors: rows.filter((r) => r.model === model && r.error).length, located: hit, named, falseAlarmOnSame: fpSame, extraPerDefect: extra, J: named - fpSame, costPerCall: cost, JperUSD: cost ? (named - fpSame) / cost : null };
  });
  fs.writeFileSync(path.join(OUT, 'controls.json'), JSON.stringify({ when: new Date().toISOString(), effort: o.effort, sum, rows }, null, 1));
  console.table(sum.map((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(4) : v]))));
  for (const r of rows.sort((a, b) => a.model.localeCompare(b.model) || a.bike.localeCompare(b.bike))) console.log(r.model.split('/')[1], r.bike, r.op, r.part || '', r.error ? `ERROR ${r.error}` : `located ${r.located} named ${r.named} extra ${r.extra}`);
}

// ---------------------------------------------------------------- real views
async function review() {
  const models = (o.models || o.model).split(','), refs = loadRefs(sel), dir = path.join(OUT, 'match'), matches = JSON.parse(fs.readFileSync(path.join(dir, 'matches.json'), 'utf8'));
  await pool(refs, +o.concurrency, async (ref) => {
    const id = `${ref.bike}/${ref.name}`, base = path.join(dir, ref.bike, ref.name);
    if (ref.private || !PUBLIC.some((r) => r.test(ref.photo)) || ref.photo.includes('..')) { console.log(`${id}: refused, ${ref.photo} is not a published reference`); return; }
    if (!fs.existsSync(`${base}.render.png`)) { console.log(`${id}: run match.mjs ${id} first`); return; }
    const size = execFileSync('identify', ['-format', '%w %h', `${base}.render.png`], { encoding: 'utf8' }).split(' ').map(Number), all = [];
    for (const model of models) for (let r = 0; r < +o.repeats; r++) {
      const a = await ask(model, `${base}.render.png`, `${base}.photo.png`, r).catch((e) => ({ error: e.message }));
      if (a.error) { console.log(`${id}: ${model} ${a.error}`); continue; }
      for (const d of a.differences) {
        const same = all.find((x) => x.kind === d.kind && overlap(x.box, d.box) > 0.3);
        if (same) { same.votes++; if (!same.models.includes(model)) same.models.push(model); same.confidence = Math.max(same.confidence, d.confidence); continue; }
        const px = [d.box[0] / 1000 * size[0], d.box[1] / 1000 * size[1], d.box[2] / 1000 * size[0], d.box[3] / 1000 * size[1]];
        const parts = (matches[id]?.parts || []).map((p) => [p.id, overlap(p.box, px)]).filter((p) => p[1] > 0.15).sort((x, y) => y[1] - x[1]).slice(0, 4).map((p) => p[0]);
        all.push({ ...d, votes: 1, models: [model], parts });
      }
    }
    all.sort((a, b) => b.models.length - a.models.length || b.votes - a.votes || b.severity * b.confidence - a.severity * a.confidence);
    const f = path.join(OUT, 'critic', ref.bike, ref.name + '.json');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify({ models, repeats: +o.repeats, differences: all }, null, 1));
    console.log(`\n${id}  (${models.join(', ')})`);
    for (const d of all) console.log(`  [${d.votes}/${o.repeats * models.length} ${d.models.length}m s${d.severity} c${d.confidence}] ${d.part} (${d.parts.join(', ')}) ${d.kind}: ${d.what} -> ${d.fix}`);
  });
}

if (o.controls) await controls(); else if (sel.length) await review(); else { console.error('usage: critic.mjs --controls | <bike|bike/view|all>'); process.exit(2); }
console.log(o['dry-run'] ? `dry run: ${calls} calls, worst case $${reserved.toFixed(3)}` : `\n${calls} calls, $${spent.toFixed(4)} this run; ledger $${ledgerTotal().toFixed(4)} of $${o.cap}`);
