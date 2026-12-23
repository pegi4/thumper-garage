// Camera solver for reference photos: 7 unknowns (yaw, pitch, roll, distance, fov, target) and an optional steering
// angle, from the outlines of the two tyres. Axles, tyre sizes and rake are sourced numbers, so the fit does not
// absorb errors of the bodywork. No browser, no dependencies.
const D = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };

/** Returns project(p) -> [u, v] in photo pixels. Same convention as page.js place(). */
export function projector(cam, w, h) {
  const y = cam.yaw * D, p = cam.pitch * D, r = (cam.roll || 0) * D;
  const back = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)];
  const eye = back.map((v, i) => v * cam.dist + cam.target[i]);
  const right0 = norm(cross([0, 1, 0], back)), up0 = cross(back, right0);
  const right = right0.map((v, i) => v * Math.cos(r) + up0[i] * Math.sin(r));
  const up = up0.map((v, i) => v * Math.cos(r) - right0[i] * Math.sin(r));
  const f = h / 2 / Math.tan(cam.fov * D / 2);
  return (q) => { const d = sub(q, eye), z = -dot(d, back); return [w / 2 + f * dot(d, right) / z, h / 2 - f * dot(d, up) / z]; };
}

function rotAbout(p, o, a, ang) { // Rodrigues
  const v = sub(p, o), c = Math.cos(ang), s = Math.sin(ang), k = dot(a, v), x = cross(a, v);
  return v.map((vi, i) => vi * c + x[i] * s + a[i] * k * (1 - c) + o[i]);
}

/** Convex outer cross-section of a tyre: only these points can touch its outline. At most 9. */
function section(t) {
  if (t.section) return t.section;
  const p = t.prof.filter(([r]) => r > t.R * 0.86).sort((a, b) => a[1] - b[1]), h = [];
  for (const q of p) { while (h.length > 1 && (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) - (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) >= 0) h.pop(); h.push(q); }
  const step = Math.max(1, (h.length - 1) / 8);
  return t.section = h.length <= 9 ? h : Array.from({ length: 9 }, (_, i) => h[Math.round(i * step)]);
}

/** 3D points of a tyre's outer surface. */
export function tyrePoints(geo, which, steerDeg = 0, n = 64) {
  const { c } = geo[which], out = [];
  for (const [r, z] of section(geo[which])) for (let i = 0; i < n; i++) {
    const a = 2 * Math.PI * i / n;
    let p = [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2] + z];
    if (which === 'front' && steerDeg) p = rotAbout(p, geo.steer.o, geo.steer.a, steerDeg * D);
    out.push(p);
  }
  return out;
}

function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (q) => { const h = []; for (const x of q) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (x[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (x[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(x); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}

/** Tyre outline in the photo, resampled to n points with outward normals. */
export function outline(cam, w, h, geo, which, steer, n = 72) {
  const proj = projector(cam, w, h), H = hull(tyrePoints(geo, which, steer).map(proj));
  const len = [0]; for (let i = 1; i <= H.length; i++) len.push(len.at(-1) + Math.hypot(H[i % H.length][0] - H[i - 1][0], H[i % H.length][1] - H[i - 1][1]));
  const out = []; let k = 0;
  for (let i = 0; i < n; i++) {
    const s = len.at(-1) * i / n; while (len[k + 1] < s) k++;
    const a = H[k], b = H[(k + 1) % H.length], t = (s - len[k]) / Math.max(1e-9, len[k + 1] - len[k]);
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    out.push({ x: a[0] + dx * t, y: a[1] + dy * t, nx: dy / l, ny: -dx / l });
  }
  return out;
}

const box = (cam, w, h, geo, which, steer) => {
  const proj = projector(cam, w, h); let b = [1e9, 1e9, -1e9, -1e9];
  for (const p of tyrePoints(geo, which, steer, 40)) { const [u, v] = proj(p); b = [Math.min(b[0], u), Math.min(b[1], v), Math.max(b[2], u), Math.max(b[3], v)]; }
  return b;
};

function lm(x0, resid, iters = 60) {
  let x = [...x0], r = resid(x), c = r.reduce((s, v) => s + v * v, 0), lam = 1e-2;
  const n = x.length;
  for (let it = 0; it < iters; it++) {
    const J = x.map((v, i) => { const h = 1e-4 * Math.max(1, Math.abs(v)), y = [...x]; y[i] += h; const q = resid(y); return q.map((qv, k) => (qv - r[k]) / h); });
    const A = J.map((a) => J.map((b) => a.reduce((s, v, k) => s + v * b[k], 0))), g = J.map((a) => a.reduce((s, v, k) => s + v * r[k], 0));
    let done = true;
    for (let tr = 0; tr < 8; tr++) {
      const M = A.map((row, i) => [...row.map((v, j) => v + (i === j ? lam * (v + 1e-9) : 0)), -g[i]]);
      for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-14) continue; for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; } }
      const y = x.map((v, i) => v + (Math.abs(M[i][i]) < 1e-14 ? 0 : M[i][n] / M[i][i])), q = resid(y), cc = q.reduce((s, v) => s + v * v, 0);
      if (cc < c) { done = (c - cc) < 1e-9 * c; x = y; r = q; c = cc; lam = Math.max(1e-7, lam / 4); break; }
      lam *= 5;
    }
    if (done) break;
  }
  return { x, cost: c };
}

/**
 * ref.fit: { yaw (start guess), wheels: {front:[l,t,r,b], rear:[...]} in photo px, points?: [{px, xyz, w}], steer?: true|deg, fov?: fixed }
 * photo: { w, h, g } grey pixels; when given, the boxes are refined to the tyre edges in the photo.
 */
export function solve(fit, geo, w, h, photo = null) {
  const steerGuess = fit.steerGuess || 0; // a turned front wheel looks the same mirrored: say roughly where it points
  const mid = [(geo.front.c[0] + geo.rear.c[0]) / 2, 0.55, 0];
  const freeSteer = fit.steer === true, steer0 = freeSteer ? 0 : fit.steer || 0;
  const S = Math.max(w, h) / 1000; // residuals in 1/1000 of the image size
  const unpack = (x) => ({ cam: { yaw: x[0], pitch: x[1], roll: x[2], dist: Math.exp(x[3]), fov: fit.fov || Math.exp(x[4]), target: [x[5], x[6], x[7]] }, steer: freeSteer ? x[8] : steer0 });
  const side0 = Math.abs(Math.cos((fit.yaw || 0) * D)) > 0.97;
  // Studio side shots are taken from about hub-to-tank height; a wheel's flattened contact patch would otherwise read as pitch.
  const side = side0, pitch0 = fit.pitch ?? 4;
  const prior = (x) => [(x[1] - pitch0) / (side ? 2.5 : 10), (x[2]) / (side ? 3 : 4), (x[4] - Math.log(12)) / 0.6, (x[5] - mid[0]) / 0.5, (x[6] - mid[1]) / 0.5, x[7] / 0.15, ...(freeSteer ? [(x[8] - steerGuess) / 6] : [])];
  const pts = (cam) => { const pr = projector(cam, w, h); return (fit.points || []).flatMap((p) => { const q = pr(p.xyz); return [(q[0] - p.px[0]) / S * (p.w ?? 1), (q[1] - p.px[1]) / S * (p.w ?? 1)]; }); };
  const boxes = (x) => {
    const { cam, steer } = unpack(x), r = [];
    for (const k of ['front', 'rear']) { const t = fit.wheels[k]; if (!t) continue; const b = box(cam, w, h, geo, k, steer); for (let i = 0; i < 4; i++) if (t[i] != null) r.push((b[i] - t[i]) / S / 3); }
    return [...r, ...pts(cam), ...prior(x)];
  };
  let best = null;
  for (const pitch of side0 ? [3] : [3, 12, 22]) for (const fov of side0 ? [6, 18] : [10, 25]) {
    const spanPx = Math.max(200, Math.abs((fit.wheels.front?.[2] ?? w) - (fit.wheels.rear?.[0] ?? 0)));
    const dist = 2.0 * (h / spanPx) / 2 / Math.tan(fov * D / 2);
    const x0 = [fit.yaw || 0, pitch, 0, Math.log(dist), Math.log(fov), ...mid, ...(freeSteer ? [steerGuess] : [])];
    const s = lm(x0, boxes, 80);
    if (!best || s.cost < best.cost) best = s;
  }
  let x = best.x, edge = null;
  if (photo) for (const reach of [14, 9, 6, 4, 3, 3]) {
    const { cam, steer } = unpack(x), obs = [];
    for (const k of ['front', 'rear']) {
      if (!fit.wheels[k]) continue;
      outline(cam, w, h, geo, k, steer).forEach((o, i) => {
        // fenders and swingarms cover the upper part; the contact shadow hides the lowest few degrees
        if (o.ny < -0.45 || o.ny > 0.985) return;
        const at = (t) => { const X = Math.round(o.x + o.nx * t * S), Y = Math.round(o.y + o.ny * t * S); return X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1 ? null : photo.g[Y * w + X]; };
        let bt = 0, bg = 10;
        for (let t = -reach; t <= reach; t += 0.5) { const a = at(t - 1.2), b = at(t + 1.2); if (a == null || b == null) return; const g = (b - a) * (1 - 0.3 * Math.abs(t) / reach); if ((fit.darkBackground ? Math.abs(g) : g) > bg) { bg = fit.darkBackground ? Math.abs(g) : g; bt = t; } }
        if (bg > 10) obs.push({ k, i, t: bt });
      });
    }
    if (obs.length < 16) break;
    const cauchy = (v, s) => Math.sign(v) * s * Math.sqrt(Math.log(1 + (v / s) ** 2));
    const x1 = [...x];
    const target = obs.map((o) => { const q = outline(cam, w, h, geo, o.k, steer)[o.i]; return { ...o, X: q.x + q.nx * o.t * S, Y: q.y + q.ny * o.t * S }; });
    const res = (y) => {
      const u = unpack(y), H = { front: fit.wheels.front && outline(u.cam, w, h, geo, 'front', u.steer), rear: fit.wheels.rear && outline(u.cam, w, h, geo, 'rear', u.steer) };
      return [...target.map((o) => { let d = 1e9, sd = 0; for (const q of H[o.k]) { const e = (q.x - o.X) ** 2 + (q.y - o.Y) ** 2; if (e < d) { d = e; sd = (o.X - q.x) * q.nx + (o.Y - q.y) * q.ny; } } return cauchy(sd / S, 2) / 2; }), ...boxes(y).map((v) => v * 0.15), ...prior(y)];
    };
    x = lm(x1, res, 12).x;
    const u = unpack(x); let e = [];
    for (const o of target) { const q = outline(u.cam, w, h, geo, o.k, u.steer); let d = 1e9, sd = 0; for (const p of q) { const v = (p.x - o.X) ** 2 + (p.y - o.Y) ** 2; if (v < d) { d = v; sd = Math.abs((o.X - p.x) * p.nx + (o.Y - p.y) * p.ny); } } e.push(sd); }
    e.sort((a, b) => a - b); edge = { n: e.length, medianPx: +e[e.length >> 1].toFixed(2) };
  }
  const { cam, steer } = unpack(x), r3 = (v) => +v.toFixed(3);
  const b = Object.fromEntries(['front', 'rear'].filter((k) => fit.wheels[k]).map((k) => [k, box(cam, w, h, geo, k, steer).map((v) => Math.round(v))]));
  return { camera: { yaw: r3(cam.yaw), pitch: r3(cam.pitch), roll: r3(cam.roll), dist: r3(cam.dist), fov: r3(cam.fov), target: cam.target.map(r3) }, steer: r3(steer), boxes: b, edge };
}
