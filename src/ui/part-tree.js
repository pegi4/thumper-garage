// Searchable part tree grouped by GROUPS, with isolate / explode toggles per group.
import { h, clear, icon, GROUP_KEYS, GROUP_META, groupColor } from './dom.js';
import { t, tn, lang } from './i18n.js';

const shortName = (g) => GROUP_META[g]?.short || g;

export class PartTree {
  /**
   * @param {HTMLElement} root
   * @param {{onSelect:Function,onHover:Function,onIsolateGroup:Function,onExplodeGroup:Function,onFly:Function,onClearIsolation:Function}} cb
   */
  constructor(root, cb) {
    this.root = root;
    this.cb = cb;
    this.model = null;
    this.query = '';
    this.expanded = new Set();
    this.selected = null;
    this.isoGroups = null;
    this.isoParts = null;
    this.explodeMode = false;
    this.explodeGroups = new Set(GROUP_KEYS);
    this._rows = new Map();

    this.search = h('input.tree-search', {
      type: 'search', 'aria-label': t('Find a part'), placeholder: t('Find a part'), spellcheck: 'false', autocomplete: 'off',
      oninput: () => { this.query = this.search.value.trim().toLowerCase(); this.render(); },
      onkeydown: (e) => {
        if (e.key === 'Escape') { this.search.value = ''; this.query = ''; this.render(); this.search.blur(); }
        if (e.key === 'Enter') { const best = this.bestMatch(); if (best) this.cb.onSelect(best, { fly: true }); }
        e.stopPropagation();
      },
    });
    // everyday names ("muffler", "bat") come with the part notes, fetched when someone starts searching
    this.names = null;
    this.search.addEventListener('focus', () => this.loadNames());
    this.summary = h('div.tree-summary');
    this.isoBar = h('div.iso-bar');
    this.list = h('div.tree-list');
    root.append(h('div.tree-head', h('span.search-ico', { html: icon('search') }), this.search), this.summary, this.isoBar, this.list);
  }

  loadNames() {
    if (this.names) return;
    import('./part-glossary.js').then((m) => { this.names = m.partAlias; this.render(); }, () => {});
  }

  relabel() { if (lang === 'sl' && this.expanded.size) this.loadNames();
    this.search.placeholder = t('Find a part'); this.search.setAttribute('aria-label', t('Find a part')); this.render(); }

  setModel(model) {
    this.model = model;
    this.selected = null;
    this.expanded.clear();
    this.render();
  }

  setSelected(id) {
    const prev = this.selected;
    this.selected = id;
    if (prev) this._rows.get(prev)?.classList.remove('sel');
    if (!id) return;
    const p = this.model?.partById.get(id);
    if (p && !this.expanded.has(p.group)) { this.expanded.add(p.group); this.render(); }
    const row = this._rows.get(id);
    if (row) { row.classList.add('sel'); row.scrollIntoView({ block: 'nearest' }); }
  }

  setHovered(id) {
    if (this._hov) this._rows.get(this._hov)?.classList.remove('hov');
    this._hov = id;
    if (id) this._rows.get(id)?.classList.add('hov');
  }

  /** Best search hit for Enter: a name match beats an id match beats a description/material match
   *  ("piston" → Piston, not the cylinder whose description mentions the piston). */
  bestMatch() {
    const q = this.query;
    let best = null, bestScore = Infinity;
    for (const row of this.list.querySelectorAll('.part-row')) {
      const p = this.model?.partById.get(row.dataset.id);
      if (!p) continue;
      const n = p.name.toLowerCase(), id = p.id.toLowerCase();
      const sc = !q ? 9 : n === q || id === q ? 0 : n.startsWith(q) ? 1 : new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(n) ? 2 : n.includes(q) ? 3 : id.includes(q) ? 4 : 5;
      if (sc < bestScore) { bestScore = sc; best = p.id; }
    }
    return best;
  }

  setIsolation(groups, parts) { this.isoGroups = groups; this.isoParts = parts; this.render(); }
  setExplodeMode(on) { this.explodeMode = on; this.root.classList.toggle('explode-mode', on); this.render(); }
  setExplodeGroups(set) { this.explodeGroups = new Set(set); this.render(); }
  focusSearch() { this.search.focus(); this.search.select(); }

  render() {
    clear(this.list);
    this._rows.clear();
    const m = this.model;
    if (!m) { this.summary.textContent = ''; return; }
    const by = m.partsByGroup();
    const q = this.query;
    const match = (p) => !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q) || (p.info?.desc || '').toLowerCase().includes(q) || (p.info?.material || '').toLowerCase().includes(q) || !!this.names?.(p, lang).toLowerCase().includes(q);
    let total = 0, shown = 0;
    // isolation bar
    clear(this.isoBar);
    const isoActive = (this.isoGroups && this.isoGroups.size) || (this.isoParts && this.isoParts.size);
    if (isoActive) {
      const what = this.isoParts?.size ? tn(this.isoParts.size, 'part') : [...this.isoGroups].map((g) => t(shortName(g))).join(', ');
      this.isoBar.append(h('span', { html: `${icon('isolate')} ${t('Only')} <b>${what}</b>` }), h('button.btn.tiny', { onclick: () => this.cb.onClearIsolation() }, t('Show all')));
    }
    this.isoBar.classList.toggle('on', !!isoActive);

    for (const g of GROUP_KEYS) {
      const parts = by.get(g);
      if (!parts || !parts.length) continue;
      total += parts.length;
      const vis = parts.filter(match);
      if (q && !vis.length) continue;
      shown += vis.length;
      const open = q ? true : this.expanded.has(g);
      const isoOn = this.isoGroups?.has(g);
      const dim = (this.isoGroups?.size && !isoOn) || false;
      const exOn = this.explodeGroups.has(g);
      const toggle = () => { if (this.expanded.has(g)) this.expanded.delete(g); else this.expanded.add(g); this.render(); };
      const head = h('div.group-row', {
        class: `group-row${open ? ' open' : ''}${dim ? ' dim' : ''}${isoOn ? ' iso' : ''}`,
        onclick: (e) => {
          if (e.target.closest('.icon-btn')) return;
          toggle();
          this.list.querySelector(`[data-g="${g}"]`)?.focus({ preventScroll: true });
        },
      },
      h('span.chev', { html: icon('chevron') }),
      h('span.gdot', { style: { background: groupColor(g) } }),
      h('button.gname', { type: 'button', dataset: { g }, 'aria-expanded': String(!!open), title: t(shortName(g)) }, t(shortName(g))),
      h('span.gcount', q ? `${vis.length}/${parts.length}` : String(parts.length)),
      this.explodeMode ? h('button.icon-btn.ex-btn', { class: `icon-btn ex-btn${exOn ? ' on' : ''}`, title: exOn ? t('Keep this group in place') : t('Spread this group'), 'aria-label': exOn ? t('Keep this group in place') : t('Spread this group'), 'aria-pressed': String(exOn), html: icon('explode'), onclick: () => this.cb.onExplodeGroup(g, !exOn) }) : null,
      h('button.icon-btn', { class: `icon-btn${isoOn ? ' on' : ''}`, title: t('Show only this group (Shift adds)'), 'aria-label': t('Show only this group (Shift adds)'), 'aria-pressed': String(!!isoOn), html: icon('isolate'), onclick: (e) => this.cb.onIsolateGroup(g, e.shiftKey) }),
      );
      this.list.append(head);
      if (!open) continue;
      const box = h('div.group-parts');
      for (const p of vis) {
        const row = h('button.part-row', {
          type: 'button',
          class: `part-row${p.id === this.selected ? ' sel' : ''}${this.isoParts?.has(p.id) ? ' iso' : ''}`,
          dataset: { id: p.id },
          title: p.info?.desc || p.name,
          onclick: () => this.cb.onSelect(p.id, { fly: true }),
          onmouseenter: () => this.cb.onHover(p.id),
          onmouseleave: () => this.cb.onHover(null),
        }, h('span.pname', highlight(p.name, q)), lang === 'sl' && this.names ? h('span.pid', this.names(p, 'sl')) : null);
        this._rows.set(p.id, row);
        box.append(row);
      }
      this.list.append(box);
    }
    this.summary.innerHTML = q
      ? t('{n} of {total} parts', { n: shown, total })
      : tn(total, 'part');
    if (!shown && q) this.list.append(h('div.empty', t('No part matches. Try another word.')));
  }
}

function highlight(text, q) {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return text;
  const s = document.createElement('span');
  s.append(text.slice(0, i), h('mark', text.slice(i, i + q.length)), text.slice(i + q.length));
  return s;
}
