// ─────────────────────────────────────────────────────────────────────────────
// Sound section of the engine panel (garage / exploded): exhaust + intake selector (per bike, from
// src/audio/exhausts.js via SoundHub), A/B quick toggle (key A), listener position, engine choice
// (physical model / classic synth), a small live view of the physical model (PV loop, cylinder pressure
// vs crank angle, exhaust-pipe pressure) and a link to the Engine Lab with the same bike + exhaust.
// Works before audio is unlocked (choices are remembered and applied on unlock) and in shot mode.
// ─────────────────────────────────────────────────────────────────────────────
import { h, escapeHtml } from './dom.js';
import { LISTENER_LABELS, reasonText } from './sound-hub.js';
import { t, lang, addPack, dec } from './i18n.js';
import { SPEAKER_LABELS } from '../audio/speaker.js';

const VIEWS = [['pv', 'PV loop'], ['ptheta', 'p(θ)'], ['pipe', 'Exhaust pipe']];
/** readable option label: catalogue names carry part numbers, variants and caveats — keep the gist */
function short(o, max = 46) {
  if (!o) return '—';
  if (o.kind === 'stock') return t('Stock');
  let s = t(String(o.name || `${o.brand || ''} ${o.model || ''}`)).replace(/\s*\((?!VIRTUAL|zvočni poskus).*?\)/g, '').split(/[;,]/)[0].replace(/\s+/g, ' ').trim();
  if (s.length > max) s = `${s.slice(0, max - 1).trim()}…`;
  return s;
}

/** The names and descriptions of the pipes and intakes are in the shop's dictionary, fetched once for Slovenian. */
let names = null;
const loadNames = () => (names ??= addPack(() => import('./lang-sl-shop.js')));

export class SoundPanel {
  /** @param {{ getHub:()=>import('./sound-hub.js').SoundHub|null, shot?:boolean }} o */
  constructor({ getHub, shot = false }) {
    this.getHub = getHub; this.shot = shot;
    this.el = null; this.view = 'pv'; this._drawT = 0; this._lastCycle = -1;
    this.open = true;
    this._onSound = (e) => this._sync(e.detail);
    if (typeof window !== 'undefined') window.addEventListener('tg:sound', this._onSound);
  }

  get hub() { return this.getHub?.() || null; }

  mount(parent) {
    const hub = this.hub;
    this.el = h('div.snd');
    this.chip = h('span.snd-chip', '—');
    const title = h('h4.eng-sec.snd-title', t('Exhaust and sound'));
    this.exSel = h('select.snd-ex', { 'aria-label': t('Exhaust'), onchange: (e) => { this.hub?.setExhaust(e.target.value); this._sync(); e.target.blur(); } });
    this.inSel = h('select.snd-in', { 'aria-label': t('Intake'), onchange: (e) => { this.hub?.setIntake(e.target.value); this._sync(); e.target.blur(); } });
    this.lsSel = h('select.snd-ls', { 'aria-label': t('Listen from'), onchange: (e) => { this.hub?.setListener(e.target.value, { remember: true }); this._sync(); e.target.blur(); } },
      Object.entries(LISTENER_LABELS).map(([k, l]) => h('option', { value: k }, t(l))));
    this.engSel = h('select.snd-eng', { 'aria-label': t('Sound engine'), onchange: async (e) => { e.target.blur(); await this.hub?.setEngine(e.target.value); this._sync(); } },
      h('option', { value: 'physical' }, t('Physical model')), h('option', { value: 'legacy' }, t('Classic synth')));
    this.spSel = h('select.snd-sp', { 'aria-label': t('Sound output'), onchange: (e) => { this.hub?.setSpeaker(e.target.value); this._sync(); e.target.blur(); } },
      Object.entries(SPEAKER_LABELS).map(([k, l]) => h('option', { value: k }, t(l))));
    this.abA = h('button.snd-a', { onclick: () => this._abSelect('A'), title: t('Listen to A') }, 'A');
    this.abB = h('button.snd-b', { onclick: () => this._abSelect('B'), title: t('Listen to B') }, 'B');
    this.abSwap = h('button.swap', { onclick: () => { this.hub?.toggleAB(); this._sync(); }, title: `${t('Swap A and B')} (A)`, 'aria-label': t('Swap A and B') }, 'A⇄B');
    this.info = h('div.snd-info');
    this.cv = h('canvas', { width: 600, height: 156, onclick: () => { const i = VIEWS.findIndex((v) => v[0] === this.view); this.view = VIEWS[(i + 1) % VIEWS.length][0]; this._drawT = 0; }, title: t('Tap for the next graph') });
    this.vlab = h('span.vlab', 'PV loop'); this.vval = h('span.vval', '');
    this.lab = h('a', { href: '#', target: '_blank', rel: 'noopener', title: t('Scope, spectrum and pipe waves for this bike') }, t('Open the Engine Lab'));
    this.note = h('span.snd-note', '');
    this.el.append(
      h('div.snd-head', title, this.chip),
      h('div.snd-row', h('span.lab', t('Exhaust')), this.exSel),
      h('div.snd-row', h('span.lab', t('Compare')), h('div.snd-ab', this.abA, this.abB, this.abSwap)),
      h('div.snd-more',
        this.info,
        h('div.snd-row', h('span.lab', t('Intake')), this.inSel),
        h('div.snd-row', h('span.lab', t('Listen from')), this.lsSel),
        h('div.snd-row', h('span.lab', t('Sound output')), this.spSel),
        h('div.snd-row', h('span.lab', t('Sound engine')), this.engSel),
        h('div.snd-viz', this.vlab, this.vval, this.cv),
        h('div.snd-foot', this.note, this.lab)),
    );
    parent.append(this.el);
    this.refresh();
    loadNames().then(() => { if (lang === 'sl') this.refresh(); });
  }

  _abSelect(slot) {
    const hub = this.hub; if (!hub) return;
    const s = hub.abState();
    if (s.active !== slot) hub.toggleAB();
    this._sync();
  }

  /** rebuild the option lists (bike changed) */
  refresh() {
    const hub = this.hub;
    if (!this.el || !hub) return;
    const opts = hub.exhaustOptions();
    const stock = (o) => o.kind === 'stock' || o.kind === 'stock-variant';
    const groups = [[t('Stock'), opts.filter(stock)], [t('Aftermarket'), opts.filter((o) => !stock(o) && !o.virtual)], [t('Sound experiments, not real parts'), opts.filter((o) => o.virtual)]];
    this.exSel.replaceChildren(...groups.filter(([, l]) => l.length).map(([g, l]) => h('optgroup', { label: g }, l.map((o) => h('option', { value: o.id, title: t(o.sound || '') }, `${short(o)}${o.virtual && !/virtual|zvočni poskus/i.test(short(o)) ? ` (${t('virtual')})` : ''}${o.status && /discontinued|historic/i.test(o.status) ? ' †' : ''}`)))));
    this.inSel.replaceChildren(...hub.intakeOptions().map((o) => h('option', { value: o.id, title: t(o.sound || '') }, t(o.name || o.id))));
    this._sync();
  }

  _sync() {
    const hub = this.hub;
    if (!this.el || !hub) return;
    const ex = hub.exhaustId, o = hub.describeExhaust(ex) || {};
    if (this.exSel.value !== ex) this.exSel.value = ex;
    const ins = hub.intakeId; if (ins && this.inSel.value !== ins) this.inSel.value = ins;
    this.lsSel.value = hub.prefListener;
    this.engSel.value = hub.prefer;
    this.spSel.value = hub.speaker; this.spSel.disabled = hub.engine === 'legacy'; // the classic synth has one mix
    const ab = hub.abState();
    const optA = hub.describeExhaust(ab.A), optB = hub.describeExhaust(ab.B);
    this.abA.textContent = `A ${short(optA, 22)}`; this.abB.textContent = `B ${short(optB, 22)}`;
    this.abA.title = `A: ${t(optA?.name || '')}`; this.abB.title = `B: ${t(optB?.name || '')}`;
    this.abA.classList.toggle('on', ab.active === 'A'); this.abB.classList.toggle('on', ab.active === 'B');
    const dB = o.dB?.value != null ? ` <span class="db">${o.dB.value} dB</span>` : '';
    this.info.innerHTML = `${o.virtual ? `<span class="virt">${t('Experiment')}</span> ` : ''}${escapeHtml(t(o.sound || o.description || ''))}${dB}`;
    this.info.title = [o.brand && t(`${o.brand} ${o.model || ''}`), o.status && t('status: {status}', { status: t(o.status) }), t(o.materials || ''), t(o.sound || '')].filter(Boolean).join('\n');
    const kind = hub.engine, fb = hub.prefer === 'physical' && kind === 'legacy';
    this.chip.textContent = fb ? t('Classic synth (fallback)') : '';
    this.chip.hidden = !fb;
    this.chip.className = `snd-chip ${kind === 'physical' || (kind === 'none' && hub.prefer === 'physical') ? 'phys' : fb ? 'fb' : ''}`;
    this.chip.title = fb ? t('Physical model unavailable: {reason}', { reason: reasonText(hub.fallbackReason) }) : '';
    this.note.textContent = kind === 'legacy' ? t('The classic synth ignores exhaust and intake.') : '';
    this.lab.href = `tools/engine-lab.html?bike=${encodeURIComponent(hub.bikeId || '')}&exhaust=${encodeURIComponent(ex)}${ab.B && ab.B !== ex ? `&b=${encodeURIComponent(ab.A === ex ? ab.B : ab.A)}` : ''}`;
    if (hub.bikeId === 'sx125') this.lab.href += '&variant=e5';
  }

  /** call every frame (cheap: redraws the live view at ≤ 20 Hz while visible) */
  update() {
    if (!this.el || !this.open || this.el.offsetParent === null) return;
    const now = performance.now();
    if (now - this._drawT < 50) return;
    this._drawT = now;
    this._draw();
  }

  _draw() {
    const hub = this.hub, cv = this.cv, ctx = cv.getContext('2d');
    const H = cv.height, W = Math.round(H * cv.clientWidth / (cv.clientHeight || 1)) || cv.width;
    if (W !== cv.width) cv.width = W; // a wide sheet gets a wide graph, not a stretched one
    ctx.clearRect(0, 0, W, H);
    const vs = hub?.getVisualState?.();
    const geo = hub?.geometry;
    this.vlab.textContent = t(VIEWS.find((v) => v[0] === this.view)[1]);
    if (!vs || !geo || !vs.cycleN) {
      this.vval.textContent = '';
      ctx.fillStyle = 'rgba(200,210,220,0.35)'; ctx.font = '500 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(hub?.engine === 'legacy' ? t('The graph needs the physical model') : t('Start the engine to see it breathe'), W / 2, H / 2 + 8);
      return;
    }
    const cyc = vs.cycle, f = vs.frame, o = 16;
    const imep = cyc[2] / 1e5, ve = cyc[5], dbA = f[24];
    this.vval.textContent = `IMEP ${dec(imep)} bar · VE ${(ve * 100).toFixed(0)}% · ${dbA > 0 ? dbA.toFixed(0) : '—'} dB(A)`;
    ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
    const crankDeg = vs.crank ? vs.crank.deg : 0;
    if (this.view === 'pv') {
      // log-log PV loop of the last full cycle (polytropes are straight lines), current state as a dot
      const V = geo.V; let pmax = 1e5, pmin = 1e9;
      for (let d = 0; d < 720; d++) { const p = cyc[o + d]; if (p > pmax) pmax = p; if (p < pmin) pmin = p; }
      const vmin = Math.log(geo.Vc), vmax = Math.log(geo.Vc + geo.Vd), lp0 = Math.log(Math.max(2e4, pmin * 0.8)), lp1 = Math.log(pmax * 1.15);
      const X = (v) => 14 + (Math.log(v) - vmin) / (vmax - vmin) * (W - 28), Y = (p) => H - 10 - (Math.log(Math.max(p, 1)) - lp0) / (lp1 - lp0) * (H - 30);
      ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(14, Y(1.013e5)); ctx.lineTo(W - 14, Y(1.013e5)); ctx.stroke();
      ctx.lineWidth = 2.2;
      const grd = ctx.createLinearGradient(0, 0, W, 0); grd.addColorStop(0, '#ff6a3d'); grd.addColorStop(1, '#ffb12b');
      ctx.strokeStyle = grd; ctx.beginPath();
      for (let d = 0; d <= 720; d++) { const k = d % 720, x = X(V[k]), y = Y(cyc[o + k]); if (d) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(Math.max(geo.Vc, f[7])), Y(f[5]), 4.5, 0, Math.PI * 2); ctx.fill();
    } else if (this.view === 'ptheta') {
      let pmax = 1e5; for (let d = 0; d < 720; d++) pmax = Math.max(pmax, cyc[o + d]);
      const X = (d) => 8 + d / 720 * (W - 16), Y = (p) => H - 10 - p / (pmax * 1.1) * (H - 30);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      for (let k = 0; k < 4; k += 2) ctx.fillRect(X(k * 180), 18, X(180) - X(0), H - 28);
      ctx.strokeStyle = '#ffb12b'; ctx.beginPath();
      for (let d = 0; d < 720; d++) { const y = Y(cyc[o + d]); if (d) ctx.lineTo(X(d), y); else ctx.moveTo(X(d), y); }
      ctx.stroke();
      // exhaust-port gauge pressure (×10 so the pulses read next to the cylinder pressure)
      ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = 1.6; ctx.beginPath();
      const mid = H - 10 - (H - 30) * 0.12;
      for (let d = 0; d < 720; d++) { const y = mid - cyc[o + 2160 + d] * 10 / (pmax * 1.1) * (H - 30); if (d) ctx.lineTo(X(d), y); else ctx.moveTo(X(d), y); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(crankDeg), 16); ctx.lineTo(X(crankDeg), H - 6); ctx.stroke();
      ctx.fillStyle = 'rgba(200,210,220,0.55)'; ctx.font = '600 15px ui-monospace, monospace'; ctx.textAlign = 'center';
      ['PWR', 'EXH', 'INT', 'CMP'].forEach((s, i) => ctx.fillText(s, X(i * 180 + 90), H - 2));
    } else {
      // exhaust pipe A: gauge pressure along the pipe (port → outlet), the travelling blow-down wave
      const n = geo.nPts || 0, base = 64;
      let m = 200; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(f[base + i]));
      const X = (i) => 10 + i / Math.max(1, n - 1) * (W - 20), Y = (p) => H / 2 + 6 - p / (m * 1.1) * (H / 2 - 16);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(10, Y(0)); ctx.lineTo(W - 10, Y(0)); ctx.stroke();
      ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = 2.2; ctx.beginPath();
      for (let i = 0; i < n; i++) { const y = Y(f[base + i]); if (i) ctx.lineTo(X(i), y); else ctx.moveTo(X(i), y); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(200,210,220,0.55)'; ctx.font = '600 15px ui-monospace, monospace';
      ctx.textAlign = 'left'; ctx.fillText('port', 12, H - 4); ctx.textAlign = 'right'; ctx.fillText('outlet', W - 12, H - 4);
      ctx.textAlign = 'center'; ctx.fillText(`±${(m / 1000).toFixed(1)} kPa`, W / 2, H - 4);
    }
  }

  dispose() { if (typeof window !== 'undefined') window.removeEventListener('tg:sound', this._onSound); this.el?.remove(); }
}
