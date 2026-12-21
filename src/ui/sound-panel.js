// ─────────────────────────────────────────────────────────────────────────────
// Sound section of the engine panel (garage / exploded): exhaust + intake selector (per bike, from
// src/audio/exhausts.js via SoundHub), A/B quick toggle (key A), listener position, engine choice
// (physical model / classic synth), a small live view of the physical model (PV loop, cylinder pressure
// vs crank angle, exhaust-pipe pressure) and a link to the Engine Lab with the same bike + exhaust.
// Works before audio is unlocked (choices are remembered and applied on unlock) and in shot mode.
// ─────────────────────────────────────────────────────────────────────────────
import { h, escapeHtml } from './dom.js';
import { LISTENER_LABELS } from './sound-hub.js';

const CSS = `
.snd { margin: 8px 10px 0; border-top: 1px solid var(--line, rgba(255,255,255,.08)); padding-top: 6px; }
.snd-head { display: flex; align-items: center; gap: 6px; padding: 0 2px 0 4px; }
.snd-head .snd-title { font: 700 10px var(--mono, monospace); letter-spacing: .14em; color: var(--muted, #8a93a0); text-transform: uppercase; cursor: pointer; user-select: none; flex: 1; }
.snd-head .snd-title::before { content: '▸ '; } .snd.open .snd-head .snd-title::before { content: '▾ '; }
.snd-chip { font: 700 9px var(--mono, monospace); letter-spacing: .1em; padding: 2px 6px; border-radius: 8px; border: 1px solid var(--line-2, rgba(255,255,255,.15)); color: var(--muted, #8a93a0); white-space: nowrap; }
.snd-chip.phys { color: var(--good, #3ddc97); border-color: rgba(61,220,151,.45); }
.snd-chip.fb { color: var(--accent-2, #ff6a3d); border-color: rgba(255,106,61,.5); }
.snd-row { display: flex; align-items: center; gap: 6px; padding: 4px 2px 0 4px; font-size: 11px; min-width: 0; }
.snd-row .lab { width: 50px; flex: none; color: var(--muted, #8a93a0); font-size: 10px; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; }
.snd-row select { flex: 1; min-width: 0; height: 22px; background: rgba(0,0,0,.35); color: var(--text, #e8ecf1); border: 1px solid var(--line, rgba(255,255,255,.1)); border-radius: 5px; font: 11px var(--font, sans-serif); padding: 0 4px; }
.snd-ab { display: flex; flex: 1; gap: 3px; min-width: 0; }
.snd-ab button { flex: 1; min-width: 0; height: 22px; border-radius: 5px; border: 1px solid var(--line, rgba(255,255,255,.1)); background: rgba(0,0,0,.3); color: var(--muted, #8a93a0); font: 600 10px var(--mono, monospace); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 5px; text-align: left; cursor: pointer; }
.snd-ab button.on { color: var(--accent, #ffb12b); border-color: rgba(255,177,43,.5); background: var(--accent-dim, rgba(255,177,43,.12)); }
.snd-ab button.swap { flex: none; width: 34px; text-align: center; color: var(--text, #e8ecf1); }
.snd-info { margin: 4px 4px 0; font-size: 10.5px; color: var(--text-2, #c3cad3); line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.snd-info .virt { color: var(--cool, #7ec8ff); font-weight: 700; }
.snd-info .db { color: var(--muted, #8a93a0); font-family: var(--mono, monospace); }
.snd-viz { position: relative; margin: 5px 2px 0 4px; }
.snd-viz canvas { width: 100%; height: 78px; display: block; background: rgba(0,0,0,.32); border-radius: 6px; border: 1px solid var(--line, rgba(255,255,255,.08)); cursor: pointer; }
.snd-viz .vlab { position: absolute; left: 6px; top: 3px; font: 600 9px var(--mono, monospace); color: var(--muted, #8a93a0); pointer-events: none; }
.snd-viz .vval { position: absolute; right: 6px; top: 3px; font: 600 9px var(--mono, monospace); color: var(--text-2, #c3cad3); pointer-events: none; }
.snd-foot { display: flex; align-items: center; gap: 6px; padding: 5px 2px 0 4px; font-size: 10.5px; color: var(--muted, #8a93a0); }
.snd-foot a { color: var(--cool, #7ec8ff); text-decoration: none; margin-left: auto; white-space: nowrap; }
.snd-foot a:hover { text-decoration: underline; }
.snd:not(.open) .snd-more { display: none; }
@media (max-height: 760px) { .snd-viz, .snd-info { display: none; } }
`;
let cssDone = false;
function injectCss() {
  if (cssDone || typeof document === 'undefined') return;
  cssDone = true;
  document.head.append(h('style#snd-css', CSS));
}

const VIEWS = [['pv', 'PV loop'], ['ptheta', 'p(θ)'], ['pipe', 'Exhaust pipe']];
/** readable option label: catalogue names carry part numbers, variants and caveats — keep the gist */
function short(o, max = 46) {
  if (!o) return '—';
  if (o.kind === 'stock') return 'Stock (OEM)';
  let s = String(o.name || `${o.brand || ''} ${o.model || ''}`).replace(/\s*\((?!VIRTUAL).*?\)/g, '').split(/[;,]/)[0].replace(/\s+/g, ' ').trim();
  if (s.length > max) s = `${s.slice(0, max - 1).trim()}…`;
  return s;
}

export class SoundPanel {
  /** @param {{ getHub:()=>import('./sound-hub.js').SoundHub|null, shot?:boolean }} o */
  constructor({ getHub, shot = false }) {
    this.getHub = getHub; this.shot = shot;
    this.el = null; this.view = 'pv'; this._drawT = 0; this._lastCycle = -1;
    let open = null; try { open = localStorage.getItem('tg.soundPanel'); } catch { /* */ }
    this.open = open == null ? true : open === '1';
    this._onSound = (e) => this._sync(e.detail);
    if (typeof window !== 'undefined') window.addEventListener('tg:sound', this._onSound);
  }

  get hub() { return this.getHub?.() || null; }

  mount(parent) {
    injectCss();
    const hub = this.hub;
    this.el = h('div.snd');
    this.el.classList.toggle('open', this.open);
    this.chip = h('span.snd-chip', '—');
    const title = h('span.snd-title', { onclick: () => this.setOpen(!this.open), title: 'Exhaust, intake and listener — the physical engine-sound model' }, 'Sound');
    this.exSel = h('select.snd-ex', { title: 'Exhaust (A/B slot shown highlighted)', onchange: (e) => { this.hub?.setExhaust(e.target.value); this._sync(); e.target.blur(); } });
    this.inSel = h('select.snd-in', { title: 'Intake / airbox', onchange: (e) => { this.hub?.setIntake(e.target.value); this._sync(); e.target.blur(); } });
    this.lsSel = h('select.snd-ls', { title: 'Where you listen from', onchange: (e) => { this.hub?.setListener(e.target.value, { remember: true }); this._sync(); e.target.blur(); } },
      Object.entries(LISTENER_LABELS).map(([k, l]) => h('option', { value: k }, l)));
    this.engSel = h('select.snd-eng', { title: 'Sound engine', onchange: async (e) => { e.target.blur(); await this.hub?.setEngine(e.target.value); this._sync(); } },
      h('option', { value: 'physical' }, 'Physical model'), h('option', { value: 'legacy' }, 'Classic synth'));
    this.abA = h('button.snd-a', { onclick: () => this._abSelect('A'), title: 'Slot A — click to listen' }, 'A');
    this.abB = h('button.snd-b', { onclick: () => this._abSelect('B'), title: 'Slot B — click to listen' }, 'B');
    this.abSwap = h('button.swap', { onclick: () => { this.hub?.toggleAB(); this._sync(); }, title: 'A/B toggle (key A): instant swap between the two exhausts' }, 'A⇄B');
    this.info = h('div.snd-info');
    this.cv = h('canvas', { width: 600, height: 156, onclick: () => { const i = VIEWS.findIndex((v) => v[0] === this.view); this.view = VIEWS[(i + 1) % VIEWS.length][0]; this._drawT = 0; }, title: 'Click: PV loop / pressure vs crank angle / exhaust pipe' });
    this.vlab = h('span.vlab', 'PV loop'); this.vval = h('span.vval', '');
    this.lab = h('a', { href: '#', target: '_blank', rel: 'noopener', title: 'Open this bike + exhaust in the Engine Lab (scope, spectrum, pipe waves, slow motion)' }, 'Engine Lab ↗');
    this.note = h('span.snd-note', '');
    this.el.append(
      h('div.snd-head', title, this.chip),
      h('div.snd-row', h('span.lab', 'Exhaust'), this.exSel),
      h('div.snd-row', h('span.lab', 'A / B'), h('div.snd-ab', this.abA, this.abB, this.abSwap)),
      h('div.snd-more',
        this.info,
        h('div.snd-row', h('span.lab', 'Intake'), this.inSel),
        h('div.snd-row', h('span.lab', 'Listen'), this.lsSel),
        h('div.snd-row', h('span.lab', 'Engine'), this.engSel),
        h('div.snd-viz', this.cv, this.vlab, this.vval),
        h('div.snd-foot', this.note, this.lab)),
    );
    parent.append(this.el);
    this.refresh();
  }

  setOpen(b) { this.open = !!b; this.el?.classList.toggle('open', this.open); try { localStorage.setItem('tg.soundPanel', this.open ? '1' : '0'); } catch { /* */ } }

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
    const groups = [['Stock', opts.filter(stock)], ['Aftermarket', opts.filter((o) => !stock(o) && !o.virtual)], ['Virtual (sound-sim archetypes, not real parts)', opts.filter((o) => o.virtual)]];
    this.exSel.replaceChildren(...groups.filter(([, l]) => l.length).map(([g, l]) => h('optgroup', { label: g }, l.map((o) => h('option', { value: o.id, title: o.sound || '' }, `${short(o)}${o.virtual && !/virtual/i.test(short(o)) ? ' (virtual)' : ''}${o.status && /discontinued|historic/i.test(o.status) ? ' †' : ''}`)))));
    this.inSel.replaceChildren(...hub.intakeOptions().map((o) => h('option', { value: o.id, title: o.sound || '' }, o.name || o.id)));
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
    const ab = hub.abState();
    const optA = hub.describeExhaust(ab.A), optB = hub.describeExhaust(ab.B);
    this.abA.textContent = `A ${short(optA, 22)}`; this.abB.textContent = `B ${short(optB, 22)}`;
    this.abA.title = `Slot A: ${optA?.name || ''} — click to listen`; this.abB.title = `Slot B: ${optB?.name || ''} — click to listen`;
    this.abA.classList.toggle('on', ab.active === 'A'); this.abB.classList.toggle('on', ab.active === 'B');
    const dB = o.dB?.value != null ? ` <span class="db">${o.dB.value} dB claimed</span>` : '';
    this.info.innerHTML = `${o.virtual ? '<span class="virt">VIRTUAL</span> ' : ''}${escapeHtml(o.sound || o.description || '')}${dB}`;
    this.info.title = [o.brand && `${o.brand} ${o.model || ''}`, o.status && `status: ${o.status}`, o.materials, o.sound].filter(Boolean).join('\n');
    const kind = hub.engine, fb = hub.prefer === 'physical' && kind === 'legacy';
    this.chip.textContent = kind === 'physical' ? 'PHYSICAL' : kind === 'legacy' ? (fb ? 'CLASSIC (fallback)' : 'CLASSIC') : this.shot ? 'SILENT' : hub.prefer === 'legacy' ? 'CLASSIC' : 'PHYSICAL';
    this.chip.className = `snd-chip ${kind === 'physical' || (kind === 'none' && hub.prefer === 'physical') ? 'phys' : fb ? 'fb' : ''}`;
    this.chip.title = fb ? `Physical model unavailable: ${hub.fallbackReason}` : kind === 'none' ? 'Audio starts with your first click / key' : '';
    this.note.textContent = kind === 'legacy' ? 'Classic synth ignores exhaust / intake' : kind === 'none' && !this.shot ? 'audio starts on first click' : '';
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
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const vs = hub?.getVisualState?.();
    const geo = hub?.geometry;
    this.vlab.textContent = VIEWS.find((v) => v[0] === this.view)[1];
    if (!vs || !geo || !vs.cycleN) {
      this.vval.textContent = '';
      ctx.fillStyle = 'rgba(200,210,220,0.35)'; ctx.font = '600 20px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(hub?.engine === 'legacy' ? 'live view needs the physical model' : 'start the engine for the live view', W / 2, H / 2 + 8);
      return;
    }
    const cyc = vs.cycle, f = vs.frame, o = 16;
    const imep = cyc[2] / 1e5, ve = cyc[5], dbA = f[24];
    this.vval.textContent = `IMEP ${imep.toFixed(1)} bar · VE ${(ve * 100).toFixed(0)}% · ${dbA > 0 ? dbA.toFixed(0) : '—'} dB(A)`;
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
