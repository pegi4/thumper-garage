// PASS/FAIL table for the RIDE acceptance criteria (build/ride-design/PLAN.md §6) from a
// tools/ride-human.mjs report (+ optionally a tools/feel-test.mjs --json file for the Node probes).
//
//   node tools/ride-accept.mjs build/ride-accept/<phase>/report.json [--feel build/ride-accept/<phase>/feel.json] [--md out.md]
//
// Exit code 1 on any FAIL. N/A = the run had no data for that criterion (scenario/profile not run,
// or nothing to measure, e.g. no crash happened so there is no respawn time).
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--')) || 'build/ride-accept/report.json';
const opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const R = JSON.parse(fs.readFileSync(file, 'utf8'));
const feelFile = opt.feel || path.join(path.dirname(file), 'feel.json');
const FEEL = fs.existsSync(feelFile) ? JSON.parse(fs.readFileSync(feelFile, 'utf8')) : null;

const rows = [];
let fails = 0;
const fmt = (x) => (x == null || (typeof x === 'number' && !Number.isFinite(x)) ? '—' : typeof x === 'number' ? +x.toFixed(2) : String(x));
function row(id, what, value, ok, target) {
  const st = ok == null ? 'N/A' : ok ? 'PASS' : 'FAIL';
  if (st === 'FAIL') fails++;
  rows.push([id, what, fmt(value), target, st]);
}
const median = (a) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
const all = []; // {bike, prof, name, a}
for (const [bike, P] of Object.entries(R.bikes || {})) for (const [prof, X] of Object.entries(P)) for (const [name, a] of Object.entries(X.scenarios || {})) if (!a.error) all.push({ bike, prof, name, a });
const sel = (f) => all.filter(f);
const isPad = (x) => x.prof === 'pad';
const KB = (x) => !isPad(x);
const ROUTE = new Set(['corner-L-30', 'corner-R-30', 'corner-L-60', 'corner-R-60', 'corner-L-90', 'corner-R-90', 's-bends', 'hairpin', 'rocks', 'descent', 'whoops', 'jump', 'loop']);
const bikes = Object.keys(R.bikes || {});

// ── steering & input ──
{
  const s1 = median(sel(KB).map((x) => x.a.latencyMs?.steerFirst));
  row('A-S1', 'key → first yaw response (median, ms)', s1, Number.isFinite(s1) ? s1 <= 100 : null, '≤ 100 ms');
  const s2 = median(sel((x) => KB(x) && x.a.vKmh && x.a.vKmh.mean >= 25 && x.a.vKmh.mean <= 65 && x.name !== 'pad-drift').map((x) => x.a.latencyMs?.steer2deg));
  row('A-S2', 'key → 2° heading (median, 30–60 km/h, ms)', s2, Number.isFinite(s2) ? s2 <= 250 : null, '≤ 250 ms');
  const feel = (id) => (FEEL ? FEEL.results.filter((r) => r.id === id && (r.assist === 'arcade' || r.assist === 'easy')) : []);
  for (const [id, label] of [['A-S3', 'hold D: t50 / t90 (feel-test)'], ['A-S4', 'release → yaw < 10 % (feel-test)'], ['A-S5', 'taps 0.1 s / 0.3 s (feel-test)'], ['A-S6', 'steady radius + lean (feel-test)']]) {
    const f = feel(id);
    row(id, label, f.length ? `${f.filter((r) => r.pass).length}/${f.length} checks` : null, f.length ? f.every((r) => r.pass) : null, 'all bikes pass');
  }
  const thr = median(sel(KB).map((x) => x.a.latencyMs?.throttle)), brk = median(sel(KB).map((x) => x.a.latencyMs?.brake));
  row('A-S7', 'throttle / brake latency (median, ms)', `${fmt(thr)} / ${fmt(brk)}`, Number.isFinite(thr) || Number.isFinite(brk) ? (!Number.isFinite(thr) || thr <= 120) && (!Number.isFinite(brk) || brk <= 120) : null, '≤ 120 ms');
  const pd = sel((x) => x.name === 'pad-drift');
  const pdv = median(pd.map((x) => x.a.latencyMs?.steer2deg));
  row('A-S8', 'pad-drift: keyboard 2° heading with a drifting pad (ms)', pd.length ? pdv : null, pd.length ? Number.isFinite(pdv) && pdv <= 250 : null, '≤ 250 ms');
}
// ── staying on the trail ──
{
  const loops = sel((x) => x.name === 'loop' && x.prof === 'novice');
  row('A-T1', 'novice keyboard completes the loop (≤ 300 s)', loops.length ? `${loops.filter((x) => x.a.loopDone && x.a.loopS <= 300).length}/${loops.length} (${loops.map((x) => `${x.bike} ${x.a.loopS ?? Math.round(x.a.loopProgressM) + ' m'}`).join(', ')})` : null, loops.length ? loops.every((x) => x.a.loopDone && x.a.loopS <= 300) && loops.length >= bikes.length : null, `${bikes.length}/${bikes.length}`);
  const falls = sel((x) => x.name !== 'crash').flatMap((x) => (x.a.crashReasons || []).filter((r) => !/^Hit /.test(r)).map((r) => `${x.bike}/${x.prof}/${x.name}: ${r}`));
  row('A-T2', 'self-inflicted falls (lowside / loop / over the bars)', falls.length ? falls.slice(0, 4).join('; ') + (falls.length > 4 ? ' …' : '') : 0, falls.length === 0, '0');
  const cr = sel((x) => x.name !== 'crash');
  const nCr = cr.reduce((m, x) => m + (x.a.crashes || 0), 0);
  row('A-T3', 'crashes of any kind (all scenarios but crash)', `${nCr}${nCr ? ' (' + cr.filter((x) => x.a.crashes).map((x) => `${x.bike}/${x.prof}/${x.name}`).slice(0, 5).join(', ') + ')' : ''}`, nCr === 0, '0');
  const offDev = (prof) => {
    const xs = sel((x) => x.prof === prof && ROUTE.has(x.name));
    if (!xs.length) return null;
    const w = xs.reduce((m, x) => m + (x.a.frames || 0), 0) || 1;
    const off = xs.reduce((m, x) => m + (x.a.offTrackPct || 0) * (x.a.frames || 0), 0) / w;
    const dev = Math.sqrt(xs.reduce((m, x) => m + (x.a.devRms || 0) ** 2 * (x.a.frames || 0), 0) / w);
    return { off, dev };
  };
  for (const [id, prof, tOff, tDev] of [['A-T4', 'novice', 25, 2.5], ['A-T5', 'intermediate', 12, 1.6], ['A-T6', 'pad', 8, 1.3]]) {
    const r = offDev(prof);
    row(id, `off-track % / dev RMS — ${prof}`, r ? `${r.off.toFixed(1)} % / ${r.dev.toFixed(2)} m` : null, r ? r.off <= tOff && r.dev <= tDev : null, `≤ ${tOff} % / ≤ ${tDev} m`);
  }
  const cs = sel((x) => (x.prof === 'intermediate' || x.prof === 'pad') && /^corner-/.test(x.name) && x.a.corner);
  const bad = cs.filter((x) => !(x.a.corner.vMinKmh >= 0.6 * x.a.corner.vEntryKmh && x.a.corner.devMax <= (x.a.corner.halfWidth ?? 3) + 0.5));
  row('A-T7', 'corners: vMin ≥ 0.6 vEntry, devMax ≤ hw + 0.5', cs.length ? `${cs.length - bad.length}/${cs.length}${bad.length ? ' (' + bad.slice(0, 4).map((x) => `${x.bike}/${x.prof}/${x.name} ${x.a.corner.vEntryKmh}→${x.a.corner.vMinKmh} dev ${x.a.corner.devMax}/${x.a.corner.halfWidth}`).join('; ') + ')' : ''}` : null, cs.length ? bad.length === 0 : null, 'all corners');
  const bo = sel((x) => x.name === 'offtrack').map((x) => x.a.backOnAfterS);
  const boM = Math.max(...bo.filter(Number.isFinite));
  row('A-T8', 'back on the trail after offtrack (max, s)', bo.length ? boM : null, bo.length ? bo.every((v) => Number.isFinite(v) && v <= 2.0) : null, '≤ 2.0 s');
}
// ── contact, momentum, props ──
{
  const pads = sel((x) => isPad(x) && x.name !== 'rocks' && x.name !== 'whoops');
  const per = {};
  for (const x of pads) { const b = (per[x.bike] ||= { n: 0, loss: 0 }); b.n += x.a.grabs || 0; b.loss += x.a.grabLossKmh || 0; }
  const tot = Object.values(per).reduce((m, b) => m + b.n, 0);
  row('A-P1', 'grabs (pad, all but rocks/whoops): count; loss per bike', pads.length ? `${tot}; ${Object.entries(per).map(([k, b]) => `${k} ${b.loss.toFixed(1)} km/h`).join(', ')}` : null, pads.length ? Object.values(per).every((b) => b.loss <= 10) && tot === 0 : null, '0; ≤ 10 km/h');
  const f2 = FEEL ? FEEL.results.filter((r) => r.id === 'A-P2' && r.assist === 'arcade') : [];
  row('A-P2', 'speed lost per log on the line (feel-test)', f2.length ? `${f2.filter((r) => r.pass).length}/${f2.length}` : null, f2.length ? f2.every((r) => r.pass) : null, '≤ 6 km/h');
  const bk = sel((x) => x.name === 'bank');
  const bkM = Math.max(...bk.map((x) => x.a.bankMaxFrameLossKmh).filter(Number.isFinite));
  row('A-P3', 'bank 35° at 45°, 50 km/h: max loss in one frame', bk.length ? `${fmt(bkM)} km/h (slopes ${[...new Set(bk.map((x) => x.a.setup?.slopeDeg))].join('/')}°)` : null, bk.length ? bkM <= 3 && bk.every((x) => !x.a.crashes) : null, '≤ 3 km/h, no crash');
  const g12 = sel((x) => x.name === 'glance-12'), g30 = sel((x) => x.name === 'glance-30');
  const ok12 = g12.length ? g12.every((x) => !x.a.crashes && (x.a.glance?.contacts === 0 || x.a.glance?.kept >= 0.9)) : null;
  const ok30 = g30.length ? g30.every((x) => !x.a.crashes && (x.a.glance?.contacts === 0 || (x.a.glance?.kept >= 0.7 && x.a.glance?.minKmh > 3))) : null;
  const gStr = (xs) => xs.map((x) => (x.a.glance?.contacts ? `${Math.round((x.a.glance.kept || 0) * 100)}%` : 'miss')).join(' ');
  row('A-P4', 'glance 12°/35 kept ≥ 90 %; 30°/22 no stop, ≥ 70 %', g12.length || g30.length ? `12°: ${gStr(g12)} · 30°: ${gStr(g30)}` : null, ok12 == null && ok30 == null ? null : ok12 !== false && ok30 !== false, 'as stated, no crash');
  const st = sel((x) => x.name === 'stuck');
  const freed = st.filter((x) => x.a.freedWithoutR).length, pins = sel(() => true).reduce((m, x) => m + (x.a.pins || 0), 0);
  row('A-P5', 'stuck: freed without R; pins (all runs)', st.length ? `${freed}/${st.length}; pins ${pins}` : null, st.length ? freed >= Math.ceil(st.length * 14 / 15) && pins === 0 : null, '≥ 14/15; 0 pins');
  const ch = sel((x) => x.name === 'crash');
  row('A-P6', 'crash (head-on tree 30–40 km/h): Easy bobble, no crash', ch.length ? `${ch.filter((x) => !x.a.crashes).length}/${ch.length} no crash` : null, ch.length ? ch.every((x) => !x.a.crashes) : null, 'no crash');
  for (const [id, label, tgt] of [['A-P7', 'bump / roller retention (feel-test)', '≤ +7 % / ≤ 15 % / ≤ 30 %'], ['A-P8', 'in-gear coast 60 km/h 3rd (feel-test)', '0.9–1.15 m/s²'], ['A-P9', 'turnaround / pivot (feel-test)', '≤ 6 s']]) {
    const f = FEEL ? FEEL.results.filter((r) => r.id === id && r.assist === 'arcade') : [];
    row(id, label, f.length ? `${f.filter((r) => r.pass).length}/${f.length}` : null, f.length ? f.every((r) => r.pass) : null, tgt);
  }
  const ut = sel((x) => x.name === 'turnaround');
  row('A-P9h', 'turnaround in the app (keys, uturnS max)', ut.length ? Math.max(...ut.map((x) => x.a.uturnS ?? 99)) : null, ut.length ? ut.every((x) => x.a.uturnS != null && x.a.uturnS <= 6) : null, '≤ 6 s');
}
// ── respawn, camera, performance, sound ──
{
  const rs = sel((x) => x.a.respawnAfterS != null);
  row('A-R1', 'crash → control back (s); moving after', rs.length ? `${Math.max(...rs.map((x) => x.a.respawnAfterS))} s; ${rs.map((x) => x.a.movingAfterRespawnS ?? '—').join('/')}` : 'no crash to respawn from', rs.length ? rs.every((x) => x.a.respawnAfterS <= 2.0 && (x.a.movingAfterRespawnS == null || x.a.movingAfterRespawnS <= 0.5)) : null, '≤ 2.0 s; rolling');
  const ch = sel((x) => x.a.camera?.screenJitterPx != null && x.name !== 'cameras');
  const jit = median(ch.map((x) => x.a.cameraByMode?.chase?.screenJitterPx ?? x.a.camera.screenJitterPx));
  row('A-C1', 'chase screen jitter (median of runs, px)', jit, Number.isFinite(jit) ? jit <= 0.5 : null, '≤ 0.5 px');
  const hp = sel((x) => x.name === 'hairpin' && x.a.camLagDeg);
  const lag = Math.max(...hp.map((x) => x.a.camLagDeg.p95));
  row('A-C2', 'chase heading lag in the hairpin (p95, °)', hp.length ? lag : null, hp.length ? lag <= 10 : null, '≤ 10°');
  const cip = all.reduce((m, x) => m + (x.a.camInProp || 0), 0);
  row('A-C3', 'camInProp frames (chase, all runs)', cip, all.length ? cip === 0 : null, '0');
  const cams = sel((x) => x.name === 'cameras' && x.a.cameraByMode?.helmet && x.a.cameraByMode?.chase);
  const ratio = cams.map((x) => x.a.cameraByMode.helmet.angAccRms / Math.max(0.01, x.a.cameraByMode.chase.angAccRms));
  row('A-C4', 'helmet / chase angular accel RMS', cams.length ? Math.max(...ratio) : null, cams.length ? ratio.every((r) => r <= 3) : null, '≤ 3×');
  const perf = sel((x) => x.a.fps && x.name !== 'menu-start' && x.name !== 'cameras');
  const fps = median(perf.map((x) => x.a.fps)), p99 = median(perf.map((x) => x.a.frameMs?.p99));
  row('A-F1', `fps (median) / frame p99 (median) @ ${R.opt?.w}×${R.opt?.h}`, `${fmt(fps)} / ${fmt(p99)} ms`, perf.length ? fps >= 59 && p99 <= 20 : null, '≥ 59; ≤ 20 ms');
  const up = median(perf.map((x) => x.a.updateMsP95)), ap = median(perf.map((x) => x.a.msPerFrame?.['apply(pose+rider)']));
  const mp = median(perf.map((x) => x.a.msPerFrame?.['model.pose(bike rig)']));
  row('A-F2', 'ride.update p95 / _apply mean (ms)', `${fmt(up)} / ${fmt(ap)}${Number.isFinite(mp) ? ` (of which BikeModel.pose + bike onPose ${fmt(mp)})` : ''}`, perf.length ? up <= 4 && ap <= 1.0 : null, '≤ 4; ≤ 1.0');
  const ms = sel((x) => x.name === 'menu-start' && (x.a.firstThrottleScenarioS ?? x.a.firstThrottleS) != null);
  const ftv = (x) => x.a.firstThrottleScenarioS ?? x.a.firstThrottleS;
  row('A-F3', 'menu-start → first throttle response (s, from the first frame shown)', ms.length ? `${Math.max(...ms.map(ftv))} (since enter(): ${ms.map((x) => x.a.firstThrottleS ?? '—').join('/')})` : null, ms.length ? ms.every((x) => ftv(x) <= 2) : null, '≤ 2 s');
  const sh = sel((x) => x.a.shiftKeyMs?.n);
  const shMed = median(sh.map((x) => x.a.shiftKeyMs.median));
  const snd = all.filter((x) => x.a.sound);
  const mism = snd.reduce((m, x) => m + x.a.sound.gearMismatch, 0), frames = snd.reduce((m, x) => m + x.a.sound.frames, 0);
  const sfxOk = snd.every((x) => x.a.sound.sfxShift >= x.a.sound.physShifts);
  row('A-G1', 'E → gear (median ms); SoundFrame gear match; sfx per shift', `${fmt(shMed)} ms; ${frames ? (100 * (1 - mism / frames)).toFixed(2) : '—'} %; ${sfxOk ? '100 %' : 'missing'}`, sh.length || snd.length ? (!Number.isFinite(shMed) || shMed <= 50) && mism === 0 && sfxOk : null, '≤ 50 ms; 100 %; 100 %');
  const cuts = all.flatMap((x) => x.a.shiftCutMs || []);
  const fG2 = FEEL ? FEEL.results.filter((r) => r.id === 'A-G2' && r.assist === 'arcade') : [];
  row('A-G2', 'shift cut (ms, app) + ratio within 100 ms (feel-test)', `${cuts.length ? `${Math.min(...cuts)}–${Math.max(...cuts)} ms` : '—'}; ${fG2.length ? `${fG2.filter((r) => r.pass).length}/${fG2.length}` : '—'}`, cuts.length || fG2.length ? cuts.every((c) => c >= 60 && c <= 120) && fG2.every((r) => r.pass) : null, '60–120 ms; yes');
  const gs = sel((x) => x.name === 'gears' && x.prof === 'novice');
  const g3 = gs.map((x) => { const up = (x.a.upshifts || []).map((u) => u.g); return { b: x.bike, ok: up.includes('1>2') && up.includes('2>3') && !(x.a.stalls > 0), up: up.join(' '), st: x.a.stalls }; });
  row('A-G3', 'gears (novice): 1→2→3 by the player, 0 stalls', gs.length ? `${g3.filter((g) => g.ok).length}/${gs.length}` + (g3.some((g) => !g.ok) ? ` (${g3.filter((g) => !g.ok).map((g) => `${g.b}: ${g.up || 'none'}${g.st ? ' stalls ' + g.st : ''}`).join('; ')})` : '') : null, gs.length ? g3.every((g) => g.ok) && gs.length >= bikes.length : null, '5/5');
  const nf = snd.reduce((m, x) => m + x.a.sound.nonFinite, 0), eo = snd.reduce((m, x) => m + x.a.sound.effOver, 0);
  const ab = Object.values(R.bikes || {}).flatMap((P) => Object.values(P).map((X) => X.abTest).filter(Boolean));
  const abStr = ab.length ? ab.map((t) => (t.available ? (t.changed ? 'toggles' : 'no change') : 'n/a')).join('/') : '—';
  row('A-G4', 'SoundFrame finite; throttleEff ≤ throttle + blip; A/B reaches SoundHub', `${nf} non-finite; ${eo} over; A/B ${abStr}`, snd.length ? nf === 0 && eo === 0 && ab.every((t) => !t.available || t.changed) : null, '100 %');
}

const head = `RIDE acceptance — ${file}${FEEL ? ` + ${feelFile}` : ''}\n${R.date || ''} · assist ${R.opt?.assist} · ${bikes.join(', ')} · ${[...new Set(all.map((x) => x.prof))].join(', ')} · GPU ${R.gpu || '?'}`;
const w = [6, 58, 60, 26, 5];
const line = (r) => r.map((c, i) => String(c).slice(0, i === 2 ? 200 : 999).padEnd(w[i])).join('  ');
console.log(head);
console.log(line(['ID', 'criterion', 'value', 'target', 'state']));
for (const r of rows) console.log(line(r));
const nPass = rows.filter((r) => r[4] === 'PASS').length, nNA = rows.filter((r) => r[4] === 'N/A').length;
console.log(`\n${nPass} PASS · ${fails} FAIL · ${nNA} N/A`);
if (opt.md) fs.writeFileSync(opt.md, `# ${head}\n\n| ID | criterion | value | target | state |\n|---|---|---|---|---|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n\n${nPass} PASS · ${fails} FAIL · ${nNA} N/A\n`);
process.exit(fails ? 1 : 0);
