// Workshop-manual style callouts: labels arranged in left/right columns with
// elbow leader lines to anchor dots on the model. Plus a hover tooltip.
import * as THREE from 'three';
import { h } from './dom.js';

const _p = new THREE.Vector3();
const SVGNS = 'http://www.w3.org/2000/svg';

export class Labels {
  constructor(root) {
    this.root = root;
    this.svg = document.createElementNS(SVGNS, 'svg');
    this.svg.classList.add('leader-svg');
    this.box = h('div.callouts');
    this.tip = h('div.hover-tip');
    root.append(this.svg, this.box, this.tip);
    this._els = new Map();
    this.visible = true;
  }

  clear() {
    for (const e of this._els.values()) { e.div.remove(); e.path.remove(); e.dot.remove(); }
    this._els.clear();
  }

  /**
   * @param {THREE.Camera} camera
   * @param {{w:number,h:number}} size
   * @param {Array<{key:string,title:string,sub?:string,color?:string,anchor:THREE.Vector3}>} items
   * @param {{left:number,right:number,top:number,bottom:number}} safe insets
   * @param {(key:string)=>void} [onClick]
   */
  update(camera, size, items, safe, onClick, avoid = null) {
    const seen = new Set();
    const pts = [];
    for (const it of items) {
      _p.copy(it.anchor).project(camera);
      if (_p.z > 1 || _p.z < -1) continue;
      const x = (_p.x * 0.5 + 0.5) * size.w, y = (-_p.y * 0.5 + 0.5) * size.h;
      pts.push({ ...it, x, y });
    }
    if (!pts.length) { this.clear(); return; }
    const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x));
    const midX = avoid ? (avoid.minX + avoid.maxX) / 2 : (minX + maxX) / 2;
    const narrow = size.w < 700, LW = narrow ? 114 : 168, edge = narrow ? 6 : 14;
    this.box.classList.toggle('narrow', narrow);
    // columns sit just outside the model's screen footprint when there is room
    const aMin = avoid ? Math.min(minX, avoid.minX) : minX, aMax = avoid ? Math.max(maxX, avoid.maxX) : maxX;
    const leftCol = Math.max(safe.left + edge + LW, narrow ? 0 : Math.min(aMin - 26, midX - 60));
    const rightCol = Math.min(size.w - safe.right - edge - LW, narrow ? size.w : Math.max(aMax + 26, midX + 60));
    const left = [], right = [];
    for (const p of pts) (p.x < midX ? left : right).push(p);
    // balance columns
    while (left.length > right.length + 2) right.push(left.splice(left.indexOf(left.reduce((a, b) => (a.x > b.x ? a : b))), 1)[0]);
    while (right.length > left.length + 2) left.push(right.splice(right.indexOf(right.reduce((a, b) => (a.x < b.x ? a : b))), 1)[0]);
    const top = safe.top + 18, bottom = size.h - safe.bottom - 18;
    const spread = (col) => {
      col.sort((a, b) => a.y - b.y);
      const gap = Math.max(28, Math.min(34, (bottom - top) / Math.max(1, col.length - 1)));
      col.length = Math.min(col.length, Math.max(1, Math.floor((bottom - top) / gap) + 1)); // a short stage shows fewer
      for (let i = 0; i < col.length; i++) col[i].ly = Math.max(col[i].y, i ? col[i - 1].ly + gap : top);
      const over = col.length ? col[col.length - 1].ly - bottom : 0;
      if (over > 0) for (let i = col.length - 1; i >= 0; i--) {
        col[i].ly = Math.min(col[i].ly - over, i < col.length - 1 ? col[i + 1].ly - gap : bottom);
        col[i].ly = Math.max(col[i].ly, top);
      }
    };
    spread(left); spread(right);
    const place = (p, side) => {
      seen.add(p.key);
      let e = this._els.get(p.key);
      if (!e) {
        const div = h('button.callout', { type: 'button', onclick: () => onClick?.(p.key) }, h('i.cdot'), h('span.ct'), h('span.cs'));
        const path = document.createElementNS(SVGNS, 'path');
        const dot = document.createElementNS(SVGNS, 'circle');
        dot.setAttribute('r', '3.2');
        this.svg.append(path, dot);
        this.box.append(div);
        e = { div, path, dot };
        this._els.set(p.key, e);
      }
      if (e.title !== p.title) { e.title = p.title; e.div.querySelector('.ct').textContent = p.title; }
      if (e.sub !== p.sub) { e.sub = p.sub; e.div.querySelector('.cs').textContent = p.sub || ''; }
      const color = p.color || '#ffb12b';
      e.div.style.setProperty('--c', color);
      e.div.classList.toggle('left', side === 'L');
      e.div.classList.toggle('hl', !!p.highlight);
      const colX = side === 'L' ? leftCol : rightCol;
      e.div.style.transform = side === 'L'
        ? `translate(${(colX - LW).toFixed(1)}px, ${(p.ly - 13).toFixed(1)}px)`
        : `translate(${colX.toFixed(1)}px, ${(p.ly - 13).toFixed(1)}px)`;
      const ex = side === 'L' ? colX + 4 : colX - 4;
      const kx = side === 'L' ? colX + 18 : colX - 18;
      e.path.setAttribute('d', `M${p.x.toFixed(1)},${p.y.toFixed(1)} L${kx.toFixed(1)},${p.ly.toFixed(1)} L${ex.toFixed(1)},${p.ly.toFixed(1)}`);
      e.path.setAttribute('stroke', color);
      e.dot.setAttribute('cx', p.x.toFixed(1));
      e.dot.setAttribute('cy', p.y.toFixed(1));
      e.dot.setAttribute('fill', color);
    };
    for (const p of left) place(p, 'L');
    for (const p of right) place(p, 'R');
    for (const [k, e] of this._els) if (!seen.has(k)) { e.div.remove(); e.path.remove(); e.dot.remove(); this._els.delete(k); }
  }

  showTip(x, y, title, sub, color) {
    const t = this.tip;
    if (t._title !== title || t._sub !== sub) {
      t._title = title; t._sub = sub;
      t.innerHTML = '';
      t.append(h('i', { style: { background: color } }), h('b', title), sub ? h('span', sub) : null);
    }
    t.style.transform = `translate(${Math.round(x + 16)}px, ${Math.round(y + 18)}px)`;
    t.classList.add('on');
  }

  hideTip() { this.tip.classList.remove('on'); }
}
