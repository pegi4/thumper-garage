// What people left by the road: marker posts, snow poles, a wire fence, stacked logs, barrier tape round a washed-out edge.
import * as THREE from 'three';
import { mat } from './shade.js';
import { rng } from './path.js';

class Mesh {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  quadStrip(rows, kind) { // rows: [[pos, normal, u, v, colour]...]
    const b = this.p.length / 3, m = rows[0].length; for (const r of rows) for (const [p, n, u, v, c] of r) { this.p.push(...p); this.n.push(...n); this.c.push(...c, kind); this.u.push(u, v); }
    for (let i = 1; i < rows.length; i++) for (let j = 1; j < m; j++) { const e = b + i * m + j; this.i.push(e - m - 1, e - m, e, e - m - 1, e, e - 1); }
  }
  /** Round bar from a to b. */
  bar(a, b, r0, r1, col, kind = 0, seg = 8, u = 1, v = 1) {
    const d = b.map((x, i) => x - a[i]), L = Math.hypot(...d), t = d.map(x => x / L), h = Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0], x = [t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]], xl = Math.hypot(...x); x.forEach((q, i) => x[i] = q / xl); const y = [t[1] * x[2] - t[2] * x[1], t[2] * x[0] - t[0] * x[2], t[0] * x[1] - t[1] * x[0]];
    const ring = (o, r, k) => Array.from({ length: seg + 1 }, (_, i) => { const q = i / seg * Math.PI * 2, n = x.map((e, j) => e * Math.cos(q) + y[j] * Math.sin(q)); return [n.map((e, j) => o[j] + e * r), n, i / seg * u, k * L * v, typeof col === 'function' ? col(k) : col]; }); this.quadStrip([ring(a, r0, 0), ring(b, r1, 1)], kind); return { x, y, t };
  }
  disc(o, x, y, n, r, col, kind) { const seg = 12, b = this.p.length / 3; this.p.push(...o); this.n.push(...n); this.c.push(...col, kind); this.u.push(0, 0); for (let i = 0; i <= seg; i++) { const q = i / seg * 6.2832, c = Math.cos(q), s = Math.sin(q); this.p.push(...o.map((e, j) => e + (x[j] * c + y[j] * s) * r)); this.n.push(...n); this.c.push(...col, kind); this.u.push(c, s); if (i) this.i.push(b, b + i, b + i + 1); } }
  end(material) { const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('tone', f(this.c, 4)); g.setAttribute('uv', f(this.u, 2)); g.setIndex(this.i); const m = new THREE.Mesh(g, material); m.matrixAutoUpdate = false; return m; }
}

export class Props {
  constructor(road, foliage, plants) {
    this.road = road; this.group = new THREE.Group(); this.items = []; const R = rng(77), L = road.length, H = road.half, c = {};
    const m = mat({ uniforms: { tC: { value: foliage.c } }, side: THREE.DoubleSide, vertexShader: /* glsl */`in vec4 tone; out vec3 vP,vN; out vec4 vC; out vec2 vU; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vN=mat3(modelMatrix)*normal; vC=tone; vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, fragmentShader: /* glsl */`
      uniform sampler2DArray tC; in vec3 vP,vN; in vec4 vC; in vec2 vU;
      void main(){ vec3 n=normalize(vN),v=normalize(uEye-vP); if(dot(n,v)<0.) n=-n; vec3 c=vC.rgb; float k=vC.a, ao=1.;
        if(k>.5&&k<1.5){ c=texture(tC,vec3(vU,13.)).rgb*vC.rgb; }
        else if(k>1.5&&k<2.5){ float r=length(vU), g=sin((r+vn(vU*4.)*.10)*62.)*.5+.5; c*=mix(.72,1.05,g*(1.-r*.4)); c=mix(c,vec3(.10,.07,.045),smoothstep(.90,.98,r)); float ck=abs(atan(vU.y,vU.x)-1.+vP.y); c*=1.-.55*smoothstep(.06,.0,ck)*r; c*=.65+.5*vn(vU*5.+vP.xz*3.); }
        else if(k>4.5) c=mix(vec3(.02),vec3(.80,.79,.75),step(.5,fract(floor(vU.x)*.5+floor(vU.y)*.5)))*(.8+.3*vn(vP.xz*3.+vP.y*4.)); // chequered cloth
        else if(k>3.5){ vec2 q=vU; float br=step(.06,min(min(q.x,1.-q.x)*1.6,min(q.y,1.-q.y))); float ar=step(abs(abs(q.x-.5-(.5-abs(q.y-.5))*.35)-.0),.0)+step(.26,q.y)*step(q.y,.74)*step(abs(fract(q.x*2.2-abs(q.y-.5)*1.3)-.5),.16)*step(.16,q.x)*step(q.x,.84); c=mix(vec3(.03),c,br)*(1.-.9*min(1.,ar))*(.8+.3*vn(q*9.)); }
        else if(k>2.5) c=mix(vec3(.66,.64,.60),vec3(.60,.028,.022),step(.5,fract(vU.y*2.2+vU.x*.35)))*1.15;
        else c*=.62+.5*vn(vP.xy*9.+vP.z*7.)*vn(vP.xz*2.+vP.y*23.)*1.6;
        vec3 E=daylight(n,vec2(0.),0.,.8)*.95; if(uSunC.r>0.) E+=uSunC*max(0.,dot(n,uSunL))*sunAt(vP,2.); vec3 col=c*E; float f=pow(1.-max(0.,dot(n,v)),4.); col+=mistLight(reflect(-v,n))*(.015+.25*f)*.6; outColor=vec4(addMist(col,vP),1.); }` });
    const at = (s, d, h) => { road.at(s, c); return [c.x - c.tz * d, road.ground(s, d, c) + h, c.z + c.tx * d]; }, item = (s, fn, far = 150, run = false) => { const b = new Mesh(); fn(b); const o = b.end(m); this.group.add(o); const e = { o, s, far, run }; this.items.push(e); return e; }; this.posts = []; this.falling = []; this.racing = false;
    const white = [.74, .74, .70], black = [.02, .02, .02], red = [.62, .06, .02], wood = [.21, .17, .12], grey = [.46, .43, .37];
    for (const [s, sd, e, kind] of road.posts) { // marker posts, some leaning; red snow poles between
      const d = sd * (H + e), lean = (R() - .5) * (R() < .3 ? .30 : .08), l2 = (R() - .5) * .1, base = new THREE.Vector3(...at(s, d, .02)), post = item(s, b => { const q = h => { const a = at(s, d, 0), e = h; return [a[0] + lean * e, a[1] + e, a[2] + l2 * e]; };
        if (kind < .72) { b.bar(q(-.1), q(.66), .058, .055, white, 0, 6); b.bar(q(.66), q(.84), .056, .055, black, 0, 6); b.bar(q(.695), q(.80), .061, .061, [.75, .07, .02], 0, 6); b.bar(q(.84), q(.98), .055, .050, white, 0, 6); b.bar(q(.98), q(1.0), .050, .010, white, 0, 6); }
        else { b.bar(q(-.1), q(1.0), .022, .021, red, 0, 6); b.bar(q(1.0), q(1.14), .023, .022, white, 0, 6); b.bar(q(1.14), q(1.5), .021, .019, red, 0, 6); } }, 130); this.posts.push({ o: post.o, base, a: 0, v: 0, axis: new THREE.Vector3(1, 0, 0) });
    }
    const free = (s, w) => { for (const t of plants.trunks) if (Math.abs(t.s - s) < w && t.e < 5.5 && t.e > 1) return false; return true; }; void free;
    const orange = [.72, .19, .025];
    road.stacks.forEach(([s, sd]) => { // log stacks along the road: the sawn ends look back at whoever comes
      const e0 = 1.55 + R() * .5, len = 3.4 + R() * 1.6; item(s, b => { const n0 = 5 + (R() * 3 | 0), rows = 4 + (R() * 2 | 0); road.at(s, c); const f = [c.tx, 0, c.tz], q = [-c.tz * sd, 0, c.tx * sd], o = at(s, sd * (H + e0), 0); let y = 0; for (let row = 0; row < rows; row++) { for (let j = 0; j < n0 - row; j++) {
        const r = .185 * (.76 + R() * .42), w = .24 + (j + row * .5) * .385 + (R() - .5) * .04, off = (R() - .5) * .42 + (R() < .12 ? -.3 : 0), sk = (R() - .5) * .05, p = k => { const u = (k - .5) * len + off; return [o[0] + f[0] * u + q[0] * (w + sk * k), o[1] + y + .20 + (R() - .5) * .02, o[2] + f[2] * u + q[2] * (w + sk * k)]; }, sh = (.55 + R() * .55) * (row > rows - 2 ? 1.1 : .9), a = p(0), z = p(1), t = b.bar(a, z, r, r * .95, [sh * 1.15, sh, sh * .82], 1, 12, 1, .5), k = .62 + R() * .55; b.disc(a, t.x, t.y, t.t.map(v => -v), r * .995, [.86 * k, .54 * k, .27 * k], 2); b.disc(z, t.x, t.y, t.t, r * .94, [.62 * k, .40 * k, .21 * k], 2); } y += .315; }
        for (const u of [-.32, .32]) for (const w of [.02, n0 * .385 + .1]) { const x = [o[0] + f[0] * u * len + q[0] * w, o[1], o[2] + f[2] * u * len + q[2] * w]; b.bar(x, [x[0], x[1] + 1.5 + R() * .3, x[2]], .04, .035, wood, 0, 6); } }, 150); });
    for (const [sd, s, end] of road.fields.map(([a, p, q]) => [a, p - 6, q + 6]).concat([[-1, 20, 88], [1, 1330, 1392], [-1, 2330, 2400]])) { // wire fence along every field, and a few old ones
      const n = Math.round((end - s) / 3), d = q => sd * (H + 1.75 + .22 * Math.sin(q * .13)); item((s + end) / 2, b => { let last = null; for (let i = 0; i <= n; i++) { const q = s + i * 3, a = at(q, d(q), -.1), t = [a[0] + (R() - .5) * .10, a[1] + 1.32 + R() * .12, a[2] + (R() - .5) * .10]; const g = .8 + R() * .5; b.bar(a, t, .05 + R() * .015, .045, grey.map(e => e * g), 0, 6); const p = [.45, .78, 1.05].map(h => a.map((e, j) => e + (t[j] - e) * h / 1.12)); if (last) p.forEach((e, j) => { const mid = e.map((v, k) => (v + last[j][k]) / 2 - (k === 1 ? .03 : 0)); b.bar(last[j], mid, .0048, .0048, [.055, .05, .045], 0, 3); b.bar(mid, e, .0048, .0048, [.055, .05, .045], 0, 3); }); last = p; } }, 190);
    }
    for (const s of [66, 338, 590, 905, 1312, 1452, 1705, 1992, 2212, 2382, 2640]) { // washed-out edge: tape between sticks
      road.at(s, c); const sd = c.k > 0 ? -1 : 1, at0 = sd < 0 ? 1 : 0; item(s, b => { let last = null; for (let i = 0; i < 7; i++) { const q = s - 9 + i * 3, d = sd * (H + .55 + .35 * Math.sin(i * 1.3)), a = at(q, d, -.1), t = [a[0] + (R() - .5) * .16, a[1] + 1.1, a[2] + (R() - .5) * .16]; b.bar(a, t, .024, .022, wood, 0, 6); const p = [.62, .94].map(h => a.map((e, j) => e + (t[j] - e) * h / 1.1)); if (last) p.forEach((e, j) => { const rows = []; for (let k = 0; k <= 8; k++) { const f = k / 8, sag = -.10 * Math.sin(Math.PI * f), tw = .010 * Math.sin(k * 1.9 + i), o = last[j].map((v, m) => v + (e[m] - v) * f), l = 3 * f; rows.push([[[o[0] + tw, o[1] + sag - .037, o[2] + tw], [0, .3, 1], 0, l, white], [[o[0] - tw, o[1] + sag + .037, o[2] - tw], [0, .3, 1], 1, l, white]]); } b.quadStrip(rows, 3); }); last = p; }
        // an orange board on two stakes, facing the traffic
        const u = s - 9.6, d0 = sd * (H + .75), a = at(u, d0 - .30, -.1), z = at(u, d0 + .30, -.1); road.at(u, c); for (const p of [a, z]) b.bar(p, [p[0], p[1] + 1.28, p[2]], .022, .022, grey, 0, 6); const e = [z[0] - a[0], z[1] - a[1], z[2] - a[2]], P = (x, y) => [a[0] + e[0] * x - c.tx * .03, a[1] + e[1] * x + .78 + y, a[2] + e[2] * x - c.tz * .03], N = [-c.tx, 0, -c.tz]; b.quadStrip([[[P(-.22, 0), N, at0, 0, orange], [P(1.22, .06), N, 1 - at0, 0, orange]], [[P(-.26, .50), N, at0, 1, orange], [P(1.18, .56), N, 1 - at0, 1, orange]]], 4); // arrows into the bend: drawn to the left, turned over for a bend to the right
      }, 130);
    }
    this._gates = (lines) => lines.forEach((s, n) => item(s, b => { // only during a timed run: the chequered cloth over the line, two flags at each time on the way
      if (n) { for (const sd of [-1, 1]) { const a = at(s, sd * (H + .75), -.1), t = [a[0], a[1] + 2.7, a[2]]; b.bar(a, t, .022, .018, wood, 0, 6); road.at(s, c); const e = [-c.tz * sd, 0, c.tx * sd], N = [-c.tx, 0, -c.tz], rows = []; for (let k = 0; k <= 8; k++) { const y = 1.25 + 1.4 * k / 8, w = .42 + .16 * Math.sin(k * .7), f = .05 * Math.sin(k * 1.1 + sd); rows.push([[[a[0], a[1] + y, a[2]], N, 0, y, white], [[a[0] + e[0] * w - c.tx * f, a[1] + y - .06, a[2] + e[2] * w - c.tz * f], N, 1, y, white]]); } b.quadStrip(rows, 3); } return; }
      const L0 = at(s, -(H + 1.0), -.1), R0 = at(s, H + 1.0, -.1), top = Math.max(L0[1], R0[1]) + 4.7; for (const a of [L0, R0]) b.bar(a, [a[0], top, a[2]], .05, .038, wood, 0, 8); road.at(s, c); const N = [-c.tx, 0, -c.tz], rows = []; for (let k = 0; k <= 16; k++) { const f = k / 16, sag = -.16 * Math.sin(Math.PI * f), w = .05 * Math.sin(k * 1.3), p = (h) => [L0[0] + (R0[0] - L0[0]) * f - c.tx * w, top + sag - h, L0[2] + (R0[2] - L0[2]) * f - c.tz * w]; rows.push([[p(.72), N, f * 28, 0, white], [p(.06), N, f * 28, 3, white]]); } b.quadStrip(rows, 5);
    }, 190, true)); this.mat4 = new THREE.Matrix4(); this.quat = new THREE.Quaternion();
  }
  /** The timed run's line and times on the way: metres along the road, the first is start and finish. null: put away. */
  race(lines) { if (lines && this._gates) { this._gates(lines); this._gates = null; } this.racing = !!lines; }
  /** A marker post is ridden over. (vx, vz): where to, m/s. */
  knock(i, vx, vz) { const p = this.posts[i]; if (!p || p.a) return; const l = Math.hypot(vx, vz) || 1; p.axis.set(vz / l, 0, -vx / l); p.v = Math.min(14, 2.5 + l * .9); p.a = .01; this.falling.push(p); }
  mend() { for (const p of this.posts) if (p.a) { p.a = p.v = 0; p.o.matrixWorld.identity(); } this.falling.length = 0; }
  update(s, dt = 0) {
    for (let i = this.falling.length; i--;) { const p = this.falling[i]; p.v += 9 * Math.sin(p.a) * dt; p.a += p.v * dt; if (p.a > 1.5) { p.a = 1.5; p.v *= -.22; if (Math.abs(p.v) < .3) this.falling.splice(i, 1); } p.o.matrixWorld.makeTranslation(p.base.x, p.base.y, p.base.z).multiply(this.mat4.makeRotationFromQuaternion(this.quat.setFromAxisAngle(p.axis, p.a))).multiply(this.mat4.makeTranslation(-p.base.x, -p.base.y, -p.base.z)); }
    const L = this.road.length; for (const e of this.items) { const d = ((e.s - s + L * 1.5) % L) - L / 2; e.o.visible = d > -40 && d < e.far && (!e.run || this.racing); } }
}
