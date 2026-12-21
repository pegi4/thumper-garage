// Configurator panel — tabs Paint · Wheels · Exhaust · Intake · Accessories · Parts list, plus
// reset-to-stock, saved builds (localStorage), share link (?cfg=…) and an exhaust A/B sound compare.
// Pure DOM; all state lives in the controller from src/config/index.js (createConfigurator).
import './configurator.css';
import { listBuilds, saveBuild, deleteBuild, decodeConfig, isStock } from '../config/state.js';
import { buildPartsList, schemeParts, partsListText } from '../config/parts-list.js';
import { CATALOG_BIKES, loadCatalog } from '../data/catalog/index.js';

const TABS = [
  { id: 'paint', label: 'Paint' },
  { id: 'wheels', label: 'Wheels' },
  { id: 'exhaust', label: 'Exhaust' },
  { id: 'intake', label: 'Intake' },
  { id: 'acc', label: 'Accessories' },
  { id: 'parts', label: 'Parts list' },
];
const KIND_LABEL = { stock: 'Stock', 'stock-variant': 'Stock variants', 'slip-on': 'Slip-ons', 'full-system': 'Full systems', header: 'Headers', decat: 'Pipe variants', virtual: 'Virtual references' };
const KIND_ORDER = Object.keys(KIND_LABEL);
const TREAD_LABEL = { street: 'road / supermoto tread', mx: 'MX knobs (intermediate)', 'mx-soft': 'MX knobs, tall + open (soft terrain)', dualsport: '50/50 dual-sport blocks', trail: '80/20 trail blocks' };
const MAT_LABEL = {
  titanium: 'titanium (heat-blued)', carbon: 'carbon fibre', 'alu-black': 'black anodised alu', 'alu-gold': 'gold anodised alu', 'alu-brushed': 'brushed alu',
  'alu-silver': 'silver alu', chrome: 'chrome', 'stainless-polished': 'polished stainless', 'stainless-brushed': 'brushed stainless', 'steel-black': 'black steel',
};
const SHAPE_LABEL = { round: 'round', oval: 'oval', hex: 'hex' };
const CAP_LABEL = { cone: 'cone cap', carbon: 'carbon cap', cnc: 'CNC cap', cast: 'cast cap', 'disc-stack': 'disc stack' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hexCss = (h) => (h == null ? null : typeof h === 'number' ? `#${h.toString(16).padStart(6, '0')}` : String(h).startsWith('#') ? h : `#${h}`);
const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s)·,;]+)/g, '<a href="$1" target="_blank" rel="noopener">link</a>');
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export class ConfiguratorPanel {
  constructor(ctl, { mount = document.body, button, app, dock = 'right' } = {}) {
    this.ctl = ctl; this.app = app; this.tab = 'paint'; this.exFilter = 'all';
    this.el = h(`<aside class="cfg panel${dock === 'left' ? ' dock-left' : ''}" aria-label="Configurator">
      <div class="cfg-head"><div class="ttl"><b>Configurator</b><span class="bike">—</span></div><span class="state"></span><button class="cfg-x" title="Close (C)">×</button></div>
      <nav class="cfg-tabs">${TABS.map((t) => `<button class="cfg-tab" data-tab="${t.id}">${t.label}<i class="m" hidden></i></button>`).join('')}</nav>
      <div class="cfg-body"></div>
      <div class="cfg-builds"></div>
      <div class="cfg-share"><input class="cfg-in" readonly /><button class="btn tiny" data-act="copy-url">Copy</button></div>
      <div class="cfg-foot">
        <button class="btn tiny" data-act="reset" title="Back to the factory configuration">Reset to stock</button>
        <span class="sp"></span>
        <button class="btn tiny" data-act="builds">Builds</button>
        <button class="btn tiny primary" data-act="share">Share link</button>
      </div>
      <div class="cfg-toast"></div>
    </aside>`);
    mount.appendChild(this.el);
    this.body = this.el.querySelector('.cfg-body');
    this.el.querySelector('.cfg-x').onclick = () => this.close();
    this.el.querySelector('.cfg-tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) this.show(b.dataset.tab); };
    this.el.querySelector('.cfg-foot').onclick = (e) => this.onFoot(e.target.closest('[data-act]')?.dataset.act);
    this.el.querySelector('[data-act="copy-url"]').onclick = () => this.copy(this.el.querySelector('.cfg-share input').value, 'Link copied');
    this.body.addEventListener('click', (e) => this.onBody(e));
    this.body.addEventListener('input', (e) => this.onInput(e));

    // launcher
    if (button !== false) {
      const host = typeof button === 'string' ? document.querySelector(button) : button instanceof HTMLElement ? button : null;
      this.launch = h(`<button class="cfg-launch${host ? ' inline' : ''}" title="Configurator (C)"><i class="dot"></i>Configure</button>`);
      this.launch.onclick = () => this.toggle();
      (host || mount).appendChild(this.launch);
    }
    this.onKey = (e) => {
      if (e.target.closest?.('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.app?.state?.mode === 'ride') return; // ride owns the keyboard (C = camera there)
      if (e.key === 'c' || e.key === 'C') { this.toggle(); e.preventDefault(); }
      else if (this.isOpen && e.key === 'Escape') this.close();
    };
    window.addEventListener('keydown', this.onKey);
    this.offs = [ctl.on('change', () => this.render()), ctl.on('sound', () => { if (this.tab === 'exhaust' || this.tab === 'intake') this.render(); }),
      ctl.on('applied', () => { if (this.tab === 'acc' || this.tab === 'exhaust') this.renderNotes(); })];
    this.render();
    // engine Start/Stop label follows the engine while the panel is open
    this._engT = setInterval(() => {
      if (!this.isOpen) return;
      const b = this.body.querySelector('[data-act="eng-toggle"]'), e = this.app?.engine;
      if (b && e) { const on = !!e.running; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.textContent = on ? 'Stop engine' : 'Start engine'; } }
    }, 300);
  }

  get isOpen() { return this.el.classList.contains('open'); }
  open(tab) { if (tab && TABS.some((t) => t.id === tab)) this.tab = tab; this.el.classList.add('open'); document.body.classList.add('cfg-open'); this.body.scrollTop = 0; this.render(); this.revealSelected(); this.onToggle?.(true); }
  close() { this.el.classList.remove('open'); document.body.classList.remove('cfg-open'); this.onToggle?.(false); }
  toggle() { this.isOpen ? this.close() : this.open(); }
  show(tab) { this.tab = tab; this.body.scrollTop = 0; this.render(); this.revealSelected(); }
  revealSelected() {
    const on = this.body.querySelector('.cfg-card.on');
    if (!on) return;
    const y = on.getBoundingClientRect().top - this.body.getBoundingClientRect().top + this.body.scrollTop;
    if (y > this.body.clientHeight * 0.6) this.body.scrollTop = y - 140;
  }
  dispose() { clearInterval(this._engT); window.removeEventListener('keydown', this.onKey); this.offs.forEach((f) => f()); this.el.remove(); this.launch?.remove(); }

  toast(msg) {
    const t = this.el.querySelector('.cfg-toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), 1800);
  }
  async copy(text, msg) {
    try { await navigator.clipboard.writeText(text); this.toast(msg); }
    catch { this.toast('Copy failed — select the text and copy manually'); }
  }

  // ── render ────────────────────────────────────────────────────────────────
  render() {
    const c = this.ctl.config, o = this.ctl.options;
    if (this.renderedBike !== c?.bike) {
      this.renderedBike = c?.bike;
      this.exFilter = 'all';
      this.lastList = null;
      clearTimeout(this._kt);
      this.toggleBuilds(false);
      this.el.querySelector('.cfg-share').classList.remove('on');
      this.body.scrollTop = 0;
    }
    const specs = this.app?.specs;
    this.el.querySelector('.bike').textContent = specs ? `${specs.name || c?.bike || ''}` : c?.bike || 'No configurable bike';
    for (const b of this.el.querySelectorAll('.cfg-tab')) b.classList.toggle('on', b.dataset.tab === this.tab);
    for (const b of this.el.querySelectorAll('.cfg-foot button, .cfg-tab')) b.disabled = !c || !o;
    if (!c || !o) {
      this.el.querySelector('.state').textContent = '';
      this.launch?.classList.remove('mod');
      for (const mark of this.el.querySelectorAll('.cfg-tab .m')) mark.hidden = true;
      this.body.innerHTML = '<p class="cfg-note">This bike has no configurator data.</p>'; return; }
    const stock = isStock(c);
    const photo = o.paint[c.paint]?.photo;
    this.el.querySelector('.state').innerHTML = stock
      ? photo ? '<span class="cfg-badge estimate">Photo build</span>' : '<span class="cfg-badge stock">Stock</span>'
      : '<span class="cfg-badge mod">Modified</span>';
    this.launch?.classList.toggle('mod', !stock);
    const st = { rims: c.rims !== 'oem' || c.tyres !== 'oem', exhaust: c.exhaust !== o.exhaust[0]?.id, intake: c.intake !== o.intake[0]?.id,
      acc: o.accessories.some((g) => c.acc[g.id] !== (g.choices.find((x) => x.stock)?.id || g.choices[0].id)) };
    for (const b of this.el.querySelectorAll('.cfg-tab')) b.querySelector('.m').hidden = !({ wheels: st.rims, exhaust: st.exhaust, intake: st.intake, acc: st.acc }[b.dataset.tab]);
    if (!this.isOpen) return;
    const keep = this.body.scrollTop;
    this.body.innerHTML = '';
    this[`tab_${this.tab}`](c, o);
    this.body.scrollTop = keep;
  }

  renderNotes() {
    const n = this.body.querySelector('.cfg-notes');
    if (n) n.innerHTML = this.notesHtml();
  }
  notesHtml() {
    const notes = (this.ctl.notes || []).filter(Boolean);
    return notes.map((t) => `<p class="cfg-note warn">${esc(t)}</p>`).join('');
  }

  async ensureCatalog(bike) {
    if (!CATALOG_BIKES.includes(bike)) return null;
    // The loader already caches promises per bike, including in-flight reads.
    try { return await loadCatalog(bike); } catch { return null; }
  }

  tab_paint(c, o) {
    const sec = h(`<div class="cfg-sec"><h4>${o.paint[0].match === 'estimate' ? 'Model colour' : 'Factory colour schemes'}</h4><div class="cfg-grid">${o.paint.map((p) => `
      <button class="cfg-card${p.index === c.paint ? ' on' : ''}" data-set="paint" data-v="${p.index}">
        <div class="cfg-sw">${p.swatch.map((s) => `<i style="background:${esc(hexCss(s))}"></i>`).join('')}</div>
        <div class="t">${esc(p.label)}</div>
        <div class="row"><span class="cfg-badge ${p.match}">${p.badge ? esc(p.badge) : p.match === 'exact' ? 'OEM scheme' : p.match === 'closest' ? 'closest OEM' : 'no catalogue'}</span></div>
      </button>`).join('')}</div></div>`);
    this.body.appendChild(sec);
    if (o.data.paintTitle) {
      this.body.appendChild(h(`<div class="cfg-sec"><h4>${esc(o.data.paintTitle)}</h4><p class="cfg-note">${esc(o.paint[c.paint].note)}</p></div>`));
      return;
    }
    const det = h('<div class="cfg-sec"><h4>OEM colour codes</h4><div class="cfg-codes"><p class="cfg-note">Loading parts catalogue…</p></div></div>');
    this.body.appendChild(det);
    const P = o.paint[c.paint];
    this.ensureCatalog(c.bike).then((cat) => {
      if (this.tab !== 'paint' || this.ctl.config !== c) return;
      const box = det.querySelector('.cfg-codes');
      if (!P?.oemScheme) { box.innerHTML = `<p class="cfg-note">${esc(P?.note || 'This scheme is not in the transcribed parts catalogue.')}</p>`; return; }
      const sp = cat ? schemeParts(cat, P.oemScheme) : null;
      if (!sp) { box.innerHTML = '<p class="cfg-note">Parts catalogue not available.</p>'; return; }
      box.innerHTML = `<div class="cfg-note">Catalogue scheme <b>${esc(sp.label)}</b>${P.match !== 'exact' ? ` <span class="cfg-badge closest">closest</span>` : ''}${P.note ? ` — ${esc(P.note)}` : ''}</div>
        ${sp.codes.map((k) => `<div class="cfg-code"><i class="chip" style="background:${esc(hexCss(k.hex) || 'transparent')}"></i><span class="slot">${esc(k.slot)}</span>
          <span><span class="cfg-mono">${esc(k.code)}</span> ${esc(k.name || '')}</span><span class="cfg-note" style="margin:0">${esc(k.finish || '')}${k.hexEstimated ? ' · hex est.' : ''}</span></div>`).join('')}
        <p class="cfg-note">${sp.items.length} colour-coded OEM parts for this scheme — see <a href="#" data-goto="parts">Parts list</a>.</p>`;
    });
  }

  tab_wheels(c, o) {
    const D = o.data;
    const R = o.rims.find((r) => r.id === c.rims);
    const paint = o.paint[c.paint];
    const oemHex = paint.rimsHex;
    const wheel = (rim, index) => {
      const number = R?.id === 'oem' && paint.wheelNumbers[index];
      return esc(rim.size) + (rim.holes ? ` · ${rim.holes} holes` : '') +
        (number ? ` <span class="cfg-mono">${esc(number)}</span>` : '');
    };
    this.body.appendChild(h(`<div class="cfg-sec"><h4>Rim finish</h4><div class="cfg-chips">${o.rims.map((r) => `
      <button class="cfg-chip${r.id === c.rims ? ' on' : ''}" data-set="rims" data-v="${r.id}"><i class="dot" style="background:${esc(hexCss(r.hex) || hexCss(oemHex) || '#8a8d91')}"></i>${esc(r.id === 'oem' && paint.rimLabel || r.label)}</button>`).join('')}</div>
      <div class="cfg-note">Front ${wheel(D.rims.front, 0)} · Rear ${wheel(D.rims.rear, 1)}</div>
      ${R && R.id !== 'oem' ? `<div class="cfg-note">${esc(D.rims.note || 'Generic anodised rim in the OEM size and spoke count (no brand implied).')}</div>` : ''}</div>`));
    this.body.appendChild(h(`<div class="cfg-sec"><h4>Tyres</h4><div class="cfg-list">${o.tyres.map((t) => `
      <button class="cfg-card${t.id === c.tyres ? ' on' : ''}" data-set="tyres" data-v="${t.id}">
        <div class="t">${esc(t.id === 'oem' ? `${t.brand || 'OEM'} (factory fitment)` : `${t.brand} ${t.model}`)}${t.id === 'oem' ? '<span class="cfg-badge oem">OEM</span>' : ''}</div>
        <div class="s"><span class="cfg-mono">${esc(t.front)}</span> front · <span class="cfg-mono">${esc(t.rear)}</span> rear</div>
        <div class="d">${esc(t.category || '')}${t.street === false ? ' · not road legal' : ''} · tread: ${esc(TREAD_LABEL[t.knobPattern || 'mx'] || t.knobPattern)}</div>
      </button>`).join('')}</div></div>`));
  }

  tab_exhaust(c, o) {
    const ab = this.ctl.ab;
    const name = (id) => o.exhaust.find((x) => x.id === id)?.name || '— pick one —';
    const ss = this.ctl.soundStatus || {};
    this.body.appendChild(h(`<div class="cfg-sec"><h4>A/B sound compare</h4>
      <div class="cfg-ab">
        <div class="slot${ab.active === 'A' ? ' on' : ''}"><b>A</b><div>${esc(name(ab.A))}</div></div>
        <button class="btn tiny swap" data-act="ab" ${ab.B ? '' : 'disabled'} title="Swap A ⇄ B instantly">A ⇄ B</button>
        <div class="slot${ab.active === 'B' ? ' on' : ''}"><b>B</b><div>${esc(name(ab.B))}</div></div>
      </div>
      ${this.engineRow()}
      <p class="cfg-note ${ss.ok ? 'ok' : 'warn'}">${ss.ok ? 'Sound follows the selected exhaust and intake.' : esc(ss.reason || 'Sound not available.')}</p></div>`));
    this.wireRev();
    const counts = Object.create(null);
    for (const x of o.exhaust) counts[x.kind] = (counts[x.kind] || 0) + 1;
    // Keep every sound selectable, even if a new pipe category has no display label yet.
    const kinds = [...new Set([...KIND_ORDER, ...Object.keys(counts)])].filter(k => counts[k]);
    this.body.appendChild(h(`<div class="cfg-seg cfg-filter">${['all', ...kinds].map((k) => `<button data-filter="${esc(k)}" class="${this.exFilter === k ? 'on' : ''}">${k === 'all' ? `All ${o.exhaust.length}` : `${esc(KIND_LABEL[k] || k)} ${counts[k]}`}</button>`).join('')}</div>`));
    for (const k of kinds) {
      if (this.exFilter !== 'all' && this.exFilter !== k) continue;
      const list = o.exhaust.filter((x) => x.kind === k);
      this.body.appendChild(h(`<div class="cfg-sec"><h4>${esc(KIND_LABEL[k] || k)}</h4><div class="cfg-list">${list.map((x) => this.exCard(x, c, ab)).join('')}</div></div>`));
    }
    this.body.appendChild(h(`<div class="cfg-notes">${this.notesHtml()}</div>`));
  }

  exCard(x, c, ab) {
    const on = x.id === c.exhaust, V = x.visual || {}, G = x.geometry || {}, can = V.canister || {};
    const dims = [
      G.canister_len_mm ? ['len', `${Math.round(G.canister_len_mm)} mm`] : null,
      G.canister_od_mm ? ['Ø', `${Math.round(G.canister_od_mm)}${G.canister_minor_mm ? `×${Math.round(G.canister_minor_mm)}` : ''} mm`] : null,
      G.outlet_mm ? ['out', `${Math.round(G.outlet_mm)} mm`] : null,
      G.header_od_mm ? ['hdr', `${(+G.header_od_mm).toFixed(1)} mm`] : null,
    ].filter(Boolean);
    const look = V.label || (V.kind === 'stock' ? 'stock silencer' : V.kind === 'header' ? 'header pipe only' : V.kind === 'straight' ? 'open pipe'
      : [SHAPE_LABEL[can.shape], MAT_LABEL[can.material] || can.material, CAP_LABEL[V.endCap?.type], V.endCap?.sparkArrestor ? 'spark arrestor' : null, V.silencers === 2 ? 'twin' : null].filter(Boolean).join(' · '));
    const badges = [x.status ? `<span class="cfg-badge ${esc(x.status)}">${esc(x.status)}</span>` : '', x.virtual ? '<span class="cfg-badge virtual">virtual</span>' : '',
      ab.A === x.id ? '<span class="cfg-badge ab">A</span>' : '', ab.B === x.id ? '<span class="cfg-badge ab">B</span>' : ''].join('');
    const disc = on && V.endCap?.type === 'disc-stack' ? `<div class="cfg-range" data-stop><span class="cfg-note" style="margin:0">Discs</span>
      <input type="range" data-knob="discs" min="${V.endCap.discsMin || 1}" max="${V.endCap.discsMax || 30}" step="1" value="${c.discs ?? V.endCap.discs}"><output>${c.discs ?? V.endCap.discs}</output></div>
      <div class="cfg-note">More discs = more outlet area: louder, freer-flowing, needs richer jetting.</div>` : '';
    return `<div class="cfg-card has-act${on ? ' on' : ''}" data-set="exhaust" data-v="${esc(x.id)}" role="button" tabindex="0">
      <div class="act" data-stop>${ab.B !== x.id && !on ? `<button class="btn tiny" data-setb="${esc(x.id)}" title="Put in slot B for A/B compare">B</button>` : ''}</div>
      <div class="t">${esc(x.name)}</div>
      <div class="row">${badges}<span class="cfg-note" style="margin:0">${esc(look)}</span></div>
      ${dims.length ? `<div class="cfg-dims">${dims.map(([k, v]) => `<span>${k}</span>${esc(v)}`).join('')}</div>` : ''}
      ${on && x.virtual && !V.label ? '<div class="d"><span class="cfg-badge virtual">virtual</span> Sound-simulation reference, not a real product: the 3D can carries a blank plate, no maker name.</div>' : ''}
      ${on && x.sound ? `<div class="d">${esc(x.sound)}</div>` : ''}
      ${on && x.materials ? `<div class="d">Materials: ${esc(x.materials)}</div>` : ''}
      ${on && V.kind !== 'stock' && V.derived?.length ? `<div class="d">Visual derived from: ${esc(V.derived.join('; '))}</div>` : ''}
      ${on && (x.urls?.length || x.provenance) ? `<div class="d">${x.urls?.length ? x.urls.slice(0, 2).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">source</a>`).join(' · ') + ' · ' : ''}<span class="cfg-mono">${esc(String(x.provenance || '').slice(0, 160))}</span></div>` : ''}
      ${disc}
    </div>`;
  }

  engineRow() {
    const e = this.app?.engine;
    if (!e) return '';
    const on = !!e.running;
    return `<div class="cfg-eng"><button class="btn tiny${on ? ' on' : ''}" data-act="eng-toggle" title="Start / stop the engine (S)">${on ? 'Stop engine' : 'Start engine'}</button>
      <button class="btn tiny" data-act="eng-rev" title="Hold to rev (or hold Space)">Hold to rev</button>
      <span class="cfg-note" style="margin:0">Space revs · <b>A</b> swaps A ⇄ B</span></div>`;
  }
  wireRev() {
    const b = this.body.querySelector('[data-act="eng-rev"]'), e = this.app?.engine;
    if (!b || !e) return;
    const up = () => { e.setSpace?.(false); window.removeEventListener('pointerup', up); };
    b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); e.setSpace?.(true); window.addEventListener('pointerup', up); });
  }

  tab_intake(c, o) {
    const ss = this.ctl.soundStatus || {};
    this.body.appendChild(h(`<div class="cfg-sec"><h4>Intake (sound only)</h4>${this.engineRow()}<div class="cfg-list">${o.intake.map((x) => `
      <button class="cfg-card${x.id === c.intake ? ' on' : ''}" data-set="intake" data-v="${esc(x.id)}">
        <div class="t">${esc(x.name)}${/stock/.test(x.id) ? '<span class="cfg-badge oem">OEM</span>' : ''}</div>
        ${x.sound ? `<div class="s">${esc(x.sound)}</div>` : ''}
        ${x.jetting ? `<div class="d">Jetting: ${esc(x.jetting)}</div>` : ''}
      </button>`).join('')}</div>
      <p class="cfg-note ${ss.ok ? 'ok' : 'warn'}">${ss.ok ? 'Intake changes are audible only — the airbox looks the same.' : esc(ss.reason || '')}</p></div>`));
    this.wireRev();
  }

  tab_acc(c, o) {
    for (const g of o.accessories) {
      const cur = g.choices.find((x) => x.id === c.acc[g.id]) || g.choices[0];
      this.body.appendChild(h(`<div class="cfg-sec"><h4>${esc(g.label)}</h4><div class="cfg-list">${g.choices.map((x) => {
        const on = x.id === cur.id;
        const parts = x.oem ? (x.parts || []).map((p) => `<span class="cfg-mono">${esc(p.partNo)}</span> ${esc(p.name)}`).join('<br>') : `${esc(x.brand || '')}${x.model ? ` — ${esc(x.model)}` : ''}`;
        const vis = !x.visual || x.visual === 'none' ? (x.stock ? '' : 'parts list only (no 3D change)') : x.visual === 'hide' ? 'removes the part in 3D' : 'shown in 3D';
        return `<button class="cfg-card${on ? ' on' : ''}" data-acc="${esc(g.id)}" data-v="${esc(x.id)}">
          <div class="t">${esc(x.label)}${x.visual === 'hide' ? '' : x.stock ? '<span class="cfg-badge stock">stock</span>' : x.oem ? '<span class="cfg-badge oem">OEM</span>' : '<span class="cfg-badge">aftermarket</span>'}</div>
          ${on && parts ? `<div class="d">${parts}</div>` : !on && !x.oem && x.brand ? `<div class="d">${esc(x.brand)}</div>` : ''}
          ${on && (x.capacityL || vis || x.note) ? `<div class="d">${[x.capacityL ? `${x.capacityL} L` : '', vis, x.note ? esc(x.note) : ''].filter(Boolean).join(' · ')}</div>` : ''}
          ${on && x.source ? `<div class="d">${linkify(String(x.source).slice(0, 180))}</div>` : ''}
        </button>`;
      }).join('')}</div></div>`));
    }
    this.body.appendChild(h(`<div class="cfg-notes">${this.notesHtml()}</div>`));
  }

  tab_parts(c) {
    const box = h('<div class="cfg-sec"><h4>Bill of materials</h4><p class="cfg-note">Building parts list…</p></div>');
    this.body.appendChild(box);
    (async () => {
      const cat = await this.ensureCatalog(c.bike);
      if (this.tab !== 'parts' || this.ctl.config !== c) return;
      const list = await buildPartsList(c, { specs: this.app?.specs, catalog: cat });
      if (this.tab !== 'parts' || this.ctl.config !== c) return;
      this.lastList = list;
      const rows = [];
      for (const s of list.sections) {
        rows.push(`<tr class="sec"><td colspan="3">${esc(s.label)}</td></tr>`);
        if (s.note) rows.push(`<tr><td colspan="3" class="sub">${esc(s.note)}</td></tr>`);
        if (!s.lines.length && !s.note) rows.push('<tr><td colspan="3" class="sub">—</td></tr>');
        for (const l of s.lines) {
          const pn = l.kind === 'oem' ? esc(l.partNo) : l.kind === 'aftermarket' ? `<span class="cfg-badge">${esc(l.brand || 'aftermarket')}</span>` : `<span class="cfg-badge ${l.kind === 'virtual' ? 'virtual' : ''}">${esc(l.kind)}</span>`;
          const sub = [l.colour, l.note, l.replaces ? `replaces ${l.replaces}` : null].filter(Boolean).map(esc).join(' · ');
          rows.push(`<tr><td class="pn">${pn}</td><td>${esc(l.name)}${sub ? `<div class="sub">${sub}</div>` : ''}${l.source ? `<div class="sub">${linkify(String(l.source).slice(0, 200))}</div>` : ''}</td><td class="q">${esc(l.qty ?? '')}</td></tr>`);
        }
      }
      const n = list.sections.reduce((a, s) => a + s.lines.filter((l) => l.kind === 'oem').length, 0);
      const na = list.sections.reduce((a, s) => a + s.lines.filter((l) => l.kind === 'aftermarket').length, 0);
      const sourceNote = c.bike === 'sm610'
        ? 'Part numbers come from the 2008–09 Husqvarna SM 610 i.e. catalogue. The rim numbers apply to the factory silver finish. Colours are approximate.'
        : c.bike === 'sx125'
          ? 'Part numbers use the Aprilia SX 125 Euro 5 catalogue. The 2021 paint colours are estimates. Other exhaust sounds keep the 3D Euro 5 pipe.'
        : c.bike === 'vit401g1'
          ? 'The 2020–23 Vitpilen 401 catalogue covers the stock parts. Paint colours and rim widths are estimates. Alternative exhausts change the sound while the 3D bike keeps its factory silencer.'
        : c.bike === 'fz6'
          ? 'Yamaha’s 2005 5VX6 catalogue pairs Galaxy Blue with silver wheels and the other two paints with black wheels. Paint colours are estimates. Exhaust options keep the factory twin outlets on the model.'
        : c.bike === 'vit401g2'
          ? 'The 2024 EU F1303X1 catalogue covers the stock parts. Only the white model has confirmed panel numbers. Both keep the under-engine silencer when comparing exhaust sounds.'
        : c.bike === 'f900xr'
          ? 'The early BMW K84 catalogue covers the 2020 EU model. Wheel references follow the chosen paint. Alternative sounds keep the right-side silencer on the model.'
        : CATALOG_BIKES.includes(c.bike)
          ? 'OEM numbers from the transcribed parts catalogues. Colour values are approximate.'
          : 'Fitment rows give dimensions where part numbers are unverified. See the Tomos modelling sheet for source keys.';
      box.innerHTML = `<h4>Bill of materials</h4>
        <div class="cfg-chips" style="margin-bottom:6px"><button class="btn tiny" data-act="copy-parts">Copy as text</button><button class="btn tiny" data-act="dl-parts">Download .txt</button>
        <span class="cfg-note" style="margin:0;align-self:center">${n} OEM part numbers · ${na} aftermarket items</span></div>
        <table class="cfg-pl"><colgroup><col class="c-pn"><col><col class="c-q"></colgroup><thead><tr><th>Part no.</th><th>Description</th><th style="text-align:right">Qty</th></tr></thead><tbody>${rows.join('')}</tbody></table>
        <p class="cfg-note">${esc(sourceNote)}</p>`;
    })().catch((e) => { box.innerHTML = `<p class="cfg-note warn">Parts list failed: ${esc(e.message)}</p>`; });
  }

  // ── events ────────────────────────────────────────────────────────────────
  onBody(e) {
    const goto = e.target.closest('[data-goto]');
    if (goto) { e.preventDefault(); this.show(goto.dataset.goto); return; }
    if (e.target.closest('a')) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'ab') { this.ctl.toggleAB(); return; }
    if (act === 'eng-toggle') { this.app?.engine?.toggle?.(); return; }
    if (act === 'eng-rev') return;
    if (act === 'copy-parts' && this.lastList) { this.copy(partsListText(this.lastList, this.title()), 'Parts list copied'); return; }
    if (act === 'dl-parts' && this.lastList) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([partsListText(this.lastList, this.title())], { type: 'text/plain' }));
      a.download = `${this.ctl.config.bike}-build-${this.ctl.encode()}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return;
    }
    const f = e.target.closest('[data-filter]');
    if (f) { this.exFilter = f.dataset.filter; this.render(); return; }
    const sb = e.target.closest('[data-setb]');
    if (sb) { this.ctl.setAB('B', sb.dataset.setb); this.toast('Slot B set — press A ⇄ B to compare'); return; }
    if (e.target.closest('[data-stop]')) return;
    const acc = e.target.closest('[data-acc]');
    if (acc) { this.ctl.setConfig({ acc: { [acc.dataset.acc]: acc.dataset.v } }); return; }
    const s = e.target.closest('[data-set]');
    if (!s) return;
    const k = s.dataset.set, v = k === 'paint' ? +s.dataset.v : s.dataset.v;
    if (this.ctl.config[k] === v) return;
    this.ctl.setConfig(k === 'exhaust' ? { exhaust: v, discs: null } : { [k]: v });
  }
  onInput(e) {
    const k = e.target.dataset?.knob;
    if (k !== 'discs') return;
    const v = +e.target.value;
    e.target.nextElementSibling.textContent = v;
    clearTimeout(this._kt);
    this._kt = setTimeout(() => this.ctl.setConfig({ discs: v }), 120);
  }
  title() { const s = this.app?.specs; return `Thumper Garage build — ${s ? `${s.name?.startsWith(s.maker) ? '' : s.maker || ''} ${s.name || ''}`.trim() : this.ctl.config.bike} — cfg ${this.ctl.encode()}`; }

  onFoot(act) {
    if (act === 'reset') { this.ctl.reset(); this.toast('Back to stock'); }
    else if (act === 'share') {
      const url = this.ctl.shareUrl();
      const box = this.el.querySelector('.cfg-share');
      box.querySelector('input').value = url; box.classList.add('on');
      this.copy(url, 'Share link copied');
    } else if (act === 'builds') this.toggleBuilds();
  }

  toggleBuilds(force) {
    const b = this.el.querySelector('.cfg-builds');
    const on = force ?? !b.classList.contains('on');
    b.classList.toggle('on', on);
    if (!on) return;
    const list = listBuilds();
    const cur = this.ctl.config;
    b.innerHTML = `<form><input class="cfg-in" name="n" placeholder="Build name" maxlength="60" value="${esc(defaultName(cur, this.ctl.options))}"><button class="btn tiny primary">Save current</button></form>
      ${list.length ? list.map((x) => `<div class="cfg-build"><div class="n"><b>${esc(x.name)}</b><span>${esc(x.bike)} · ${esc(x.cfg)}</span></div>
        <button class="btn tiny" data-load="${esc(x.name)}">Load</button><button class="btn tiny" data-del="${esc(x.name)}" title="Delete">×</button></div>`).join('') : '<p class="cfg-note">No saved builds yet.</p>'}`;
    b.querySelector('form').onsubmit = (e) => { e.preventDefault(); const n = e.target.n.value.trim() || 'My build'; saveBuild(n, this.ctl.config); this.toast(`Saved “${n}”`); this.toggleBuilds(true); };
    b.onclick = (e) => {
      const l = e.target.closest('[data-load]'), d = e.target.closest('[data-del]');
      if (l) { const rec = listBuilds().find((x) => x.name === l.dataset.load); if (rec && this.ctl.loadCode(rec.cfg)) { this.toast(`Loaded “${rec.name}”`); this.toggleBuilds(false); } }
      if (d) { deleteBuild(d.dataset.del); this.toggleBuilds(true); }
    };
  }
}

function defaultName(cfg, o) {
  const ex = o?.exhaust.find((x) => x.id === cfg.exhaust);
  return `${cfg.bike.toUpperCase()} ${ex && ex.kind !== 'stock' ? ex.brand || ex.name : 'stock'}`.slice(0, 60);
}

export { decodeConfig };
