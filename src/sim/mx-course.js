// Markers of the motocross course (jump park): a start gate that drops on GO, a checkered gantry over the line,
// stakes along both edges and chevron boards on the outside of the corners. Built the first time Motocross is
// started, hidden in every other mode: two draw calls, 5,000 to 7,000 triangles, no textures. Nothing here collides.
//
//   const c = new MxCourse(track.mx, heightAt, { low }); scene.add(c.group); c.show(true); c.update(dt, game);
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ORANGE = 0xff6a1a, WHITE = 0xf2f1ec, BLUE = 0x1e5fd0, BLACK = 0x17181a, STEEL = 0x9aa0a6;

const paint = (g, hex) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const box = (w, h, d, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const post = (r, h, y, open, hex) => paint(new THREE.CylinderGeometry(r, r, h, 3, 1, open).translate(0, y + h / 2, 0), hex);

export class MxCourse {
  constructor(mx, heightAt, { low = false } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'mx-course';
    this.drop = 0;
    const P = mx.path, W = mx.halfWidth, smp = {};
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05, side: THREE.DoubleSide });
    const parts = [];
    // place a part built in course axes (x along the course, z to the right) at arc length s, lateral d
    const put = (g, s, d, dy = 0, turn = 0) => {
      const q = P.sample(s, smp);
      const x = q.x + Math.sin(q.heading) * d, z = q.z + Math.cos(q.heading) * d;
      parts.push(g.rotateY(q.heading + turn).translate(x, heightAt(x, z) + dy, z));
    };
    // stakes with a coloured top: orange right, blue left, white between; on top of the berm in a corner
    const step = low ? 12 : 8;
    for (let s = 14; s < P.length - 6; s += step) {
      const k = P.at(P.kappa, s);
      for (const side of [-1, 1]) {
        const outside = Math.abs(k) > 1 / 45 && Math.sign(k) === side;
        const d = side * (outside ? W + 2.2 : W + 1.1);
        put(post(0.03, 0.84, 0, true, WHITE), s, d);
        put(post(0.042, 0.24, 0.82, false, side > 0 ? ORANGE : BLUE), s, d);
      }
    }
    // chevron boards on the outside of every corner
    let run = 0;
    for (let s = 0; s < P.length; s += 1) {
      const k = P.at(P.kappa, s);
      run = Math.abs(k) > 1 / 32 ? run + 1 : 0;
      if (run !== 10 && !(run > 10 && (run - 10) % 14 === 0)) continue;
      const sd = Math.sign(k); // a left bend (k > 0) has its outside on the right
      const g = [box(0.05, 1.5, 0.05, 0, 0.6, -0.7, STEEL), box(0.05, 1.5, 0.05, 0, 0.6, 0.7, STEEL), box(0.04, 0.7, 2.2, 0, 1.45, 0, BLACK)];
      for (const o of [-0.6, 0.1, 0.8]) {
        for (const up of [-1, 1]) g.push(paint(new THREE.BoxGeometry(0.03, 0.4, 0.16).rotateX(up * sd * 0.7).translate(-0.02, 1.45 + up * 0.13, (o - 0.1) * 1), ORANGE));
      }
      put(mergeGeometries(g), s, sd * (W + 3.4), 0, -sd * 0.5);
    }
    // gantry with a checkered banner across the line
    {
      const half = W + 1.6, y = 4.3, g = [];
      for (const sd of [-1, 1]) g.push(box(0.22, y + 0.9, 0.22, 0, (y + 0.9) / 2, sd * half, ORANGE), box(1.1, 0.12, 0.5, 0, 0.06, sd * half, BLACK));
      const n = 18, cw = (2 * half) / n;
      for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) g.push(paint(new THREE.PlaneGeometry(cw, 0.42).rotateY(-Math.PI / 2).translate(0, y + 0.21 + r * 0.42, -half + cw * (i + 0.5)), (i + r) % 2 ? WHITE : BLACK));
      const q = P.sample(5, smp), ground = heightAt(q.x, q.z);
      parts.push(mergeGeometries(g).rotateY(q.heading).translate(q.x, ground, q.z));
    }
    this.fixed = new THREE.Mesh(mergeGeometries(parts), mat);
    this.fixed.name = 'mx-course-markers';
    this.fixed.castShadow = !low; this.fixed.receiveShadow = true;
    // start gate: hoops hinged on the ground in front of the wheel
    {
      const g = [], n = 9, w = (2 * W) / n;
      for (let i = 0; i < n; i++) {
        const z = -W + w * (i + 0.5);
        for (const sd of [-1, 1]) g.push(box(0.035, 0.52, 0.035, 0, 0.26, z + sd * (w / 2 - 0.06), i % 2 ? WHITE : ORANGE));
        g.push(box(0.035, 0.035, w - 0.09, 0, 0.52, z, i % 2 ? WHITE : ORANGE), box(0.03, 0.03, w - 0.09, 0, 0.2, z, STEEL));
      }
      g.push(box(0.08, 0.04, 2 * W, 0, 0.02, 0, STEEL));
      this.gate = new THREE.Mesh(mergeGeometries(g), mat);
      this.gate.name = 'mx-start-gate';
      this.gate.castShadow = !low;
      const q = P.sample(0.1, smp);
      this.hinge = new THREE.Group();
      this.hinge.position.set(q.x, heightAt(q.x, q.z) + 0.03, q.z);
      this.hinge.rotation.y = q.heading;
      this.hinge.add(this.gate);
    }
    this.group.add(this.fixed, this.hinge);
  }

  show(on) { this.group.visible = on; if (on) this._set(0); }

  /** Up while the riders are held on the line, slammed down on GO (0.12 s), flat for the rest of the run. */
  update(dt, game) {
    if (!this.group.visible) return;
    this._set(game.phase === 'countdown' ? 0 : Math.min(1, this.drop + dt / 0.12));
  }

  _set(f) { if (f !== this.drop || f === 0) { this.drop = f; this.gate.rotation.z = -f * f * (Math.PI / 2 - 0.03); } }

  dispose() { this.fixed.geometry.dispose(); this.gate.geometry.dispose(); this.fixed.material.dispose(); this.group.removeFromParent(); }
}
