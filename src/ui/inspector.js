// Part card: what the part is, what it does in plain words, then the workshop detail.
import { h, clear, icon, groupName, groupColor, GROUP_META, fmtNum } from './dom.js';
import { t, tn, lang } from './i18n.js';

// The plain-language notes are a separate chunk, fetched the first time a part is opened.
let glossary = null;
const loadGlossary = () => (glossary ??= import('./part-glossary.js').then((m) => m.explainPart, (e) => { console.warn('[parts] plain-language notes did not load', e); glossary = null; return () => null; }));

/** Catalogue details the bikes carry under data keys. */
export const DETAILS = {
  partNo: 'Part number', Honda_part_no: 'Part number', fiche: 'Catalogue page', oemName: 'Catalogue name',
  oemNote: 'Catalogue note', OEM_note: 'Catalogue note', OEM_components: 'Includes', OEM_parent: 'Part of',
};

/** Data for the configurator and the paint shop, not for a reader. */
const HIDDEN = new Set(['runtime', 'aftermarket', 'paintZone', 'rimBody']);

export class Inspector {
  /** @param {HTMLElement} root  @param {{onFly:Function,onIsolate:Function,onIsolateGroup:Function,onClose:Function}} cb */
  constructor(root, cb) {
    this.root = root;
    this.cb = cb;
    this.partId = null;
    this.clear();
  }

  clear() {
    this.partId = null;
    clear(this.root).append(h('div.insp-empty',
      h('div.insp-empty-ico', { html: icon('target') }),
      h('div.insp-empty-title', t('Tap a part')),
      h('div.insp-empty-text', t('Every bolt and gear on the bike can be picked. Tap one to see what it is and what it does.'))));
  }

  show(part, { siblings = 0, parentName = null } = {}) {
    if (!part) return this.clear();
    this.partId = part.id;
    const info = part.info || {};
    const rows = [];
    if (info.material) rows.push([t('Material'), info.material]);
    if (info.massKg != null) rows.push([t('Mass'), info.massKg < 1 ? `${fmtNum(info.massKg * 1000, 0)} g` : `${fmtNum(info.massKg, 2)} kg`]);
    if (info.spec) rows.push([/^\d[\d .-]{4,}$/.test(info.spec) ? t('Part number') : t('Spec'), info.spec]);
    for (const [k, v] of Object.entries(info)) {
      if (['desc', 'material', 'massKg', 'spec'].includes(k) || HIDDEN.has(k) || v == null || typeof v === 'object') continue;
      rows.push([t(DETAILS[k] || k.replace(/_/g, ' ')), String(v)]);
    }
    if (parentName && !/\(rig\)$/.test(parentName)) rows.push([t('Mounted on'), parentName]);
    const plain = h('div.insp-plain');
    clear(this.root).append(...[
      h('div.insp-head', { style: { '--gc': groupColor(part.group) } },
        h('div.insp-group', h('span.gdot', { style: { background: groupColor(part.group) } }), t(GROUP_META[part.group]?.short || part.group)),
        h('h3.insp-name', part.name),
        h('button.icon-btn.insp-close', { type: 'button', title: `${t('Close')} (Esc)`, 'aria-label': t('Close'), html: icon('close'), onclick: () => this.cb.onClose() }),
      ),
      plain,
      h('div.insp-actions',
        h('button.btn', { type: 'button', onclick: () => this.cb.onFly(part.id), html: `${icon('target')}<span>${t('Zoom in')}</span>`, title: `${t('Zoom in')} (F)` }),
        h('button.btn', { type: 'button', onclick: () => this.cb.onIsolate(part.id), html: `${icon('isolate')}<span>${t('Only this part')}</span>`, title: `${t('Only this part')} (I)` }),
        siblings > 1 ? h('button.btn', { type: 'button', onclick: () => this.cb.onIsolateGroup(part.group), html: `${icon('layers')}<span>${t('All {parts} here', { parts: tn(siblings, 'part') })}</span>`, title: t(groupName(part.group)) }) : null,
      ),
      info.desc ? h('p.insp-desc', info.desc) : null,
      rows.length ? h('table.kv', ...rows.map(([k, v]) => h('tr', h('th', k), h('td', v)))) : null,
    ].filter(Boolean));
    this.root.scrollTop = 0;
    loadGlossary().then((explain) => {
      if (this.partId !== part.id || !plain.isConnected) return;
      const note = explain(part, lang);
      if (note) plain.append(note.name ? h('b', note.name) : '', h('p', note.text));
      else plain.remove();
    });
  }
}
