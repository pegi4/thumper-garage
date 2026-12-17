// Part inspector card.
import { h, clear, icon, groupName, groupColor, fmtNum } from './dom.js';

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
    clear(this.root);
    this.root.append(
      h('div.insp-empty',
        h('div.insp-empty-ico', { html: icon('target') }),
        h('div.insp-empty-title', 'No part selected'),
        h('div.insp-empty-text', 'Click any part of the bike, or pick one from the parts list. Double-click to fly to it.'),
        h('div.insp-keys',
          kv('Click', 'select'), kv('Dbl-click', 'fly to part'), kv('I', 'isolate'), kv('X', 'x-ray'), kv('Esc', 'clear')),
      ),
    );
  }

  show(part, { animated = false, explodes = false, siblings = 0, parentName = null } = {}) {
    if (!part) return this.clear();
    this.partId = part.id;
    clear(this.root);
    const info = part.info || {};
    const color = groupColor(part.group);
    const rows = [];
    if (info.material) rows.push(['Material', info.material]);
    if (info.massKg != null) rows.push(['Mass', info.massKg < 1 ? `${fmtNum(info.massKg * 1000, 0)} g` : `${fmtNum(info.massKg, 2)} kg`]);
    if (info.spec) rows.push(['Spec', info.spec]);
    for (const [k, v] of Object.entries(info)) {
      if (['desc', 'material', 'massKg', 'spec'].includes(k) || v == null || typeof v === 'object') continue;
      rows.push([k.replace(/_/g, ' '), String(v)]);
    }
    if (parentName) rows.push(['Mounted on', parentName]);
    const tags = [];
    if (animated) tags.push(h('span.tag.anim', 'animated'));
    if (explodes) tags.push(h('span.tag', 'explodes'));
    this.root.append(...[
      h('div.insp-head', { style: { '--gc': color } },
        h('div.insp-group', h('span.gdot', { style: { background: color } }), groupName(part.group)),
        h('div.insp-name', part.name),
        h('div.insp-id', h('code', part.id), ...tags),
        h('button.icon-btn.insp-close', { title: 'Deselect (Esc)', html: icon('close'), onclick: () => this.cb.onClose() }),
      ),
      info.desc ? h('p.insp-desc', info.desc) : h('p.insp-desc.muted', 'No description provided for this part.'),
      rows.length ? h('table.kv', ...rows.map(([k, v]) => h('tr', h('th', k), h('td', v)))) : null,
      h('div.insp-actions',
        h('button.btn', { onclick: () => this.cb.onFly(part.id), html: `${icon('camera')}<span>Fly to</span><kbd>F</kbd>` }),
        h('button.btn', { onclick: () => this.cb.onIsolate(part.id), html: `${icon('isolate')}<span>Isolate</span><kbd>I</kbd>` }),
        h('button.btn', { onclick: () => this.cb.onIsolateGroup(part.group), html: `${icon('layers')}<span>Group</span>` }),
      ),
      siblings > 1 ? h('div.insp-foot', `${siblings} parts in ${groupName(part.group).toLowerCase()}`) : null,
    ].filter(Boolean));
  }
}

function kv(k, v) { return h('div.kk', h('kbd', k), h('span', v)); }
