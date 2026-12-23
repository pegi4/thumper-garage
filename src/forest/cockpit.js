// The rider's workplace: bars, controls, wide hand guards, fender, dash, gloves and jacket sleeves (modelled in tools/b_cockpit.py),
// with real wear: mud from splashes and in corners, a film with washed runs, rubbed edges, scratches and standing rain.
import * as THREE from 'three';
import { SOIL } from './grime.js';

const v3 = a => new THREE.Vector3(...a);
/** Where the rider sits and how the gloves meet the bars, per machine (metres in the bike's frame).
 *  eye, fov, pitch: for HelmetView · top: km/h · grip: middle and heading of the right grip · turn: hand pitched and yawed on it · elbow: right elbow · cloth: colour of the jacket */
export const RIDES = {
  xr650r: { eye: [.30, 1.55, 0], fov: 58, pitch: -.19, top: 165, front: 1.485, wheel: .345 },
  tomos_apn6: { eye: [.12, 1.405, 0], fov: 60, pitch: -.25, top: 60, front: 1.18, wheel: .285, grip: [[.6779, .9685, .2548], [-.548, -.274, .790]], turn: [-.16, -.20], elbow: [.300, .985, .415], cloth: [.052, .050, .034] },
};
function material(grime, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 }), U = { ...grime, ...o.uniforms };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      in vec4 tone; in vec4 surf; out vec4 vTone,vSurf; out vec3 vRest,vRestN; ${o.cloth ? 'uniform mat4 uWristM,uElbowM; uniform vec4 uArm; mat4 armM(vec3 p){ float s=clamp(dot(p-uArm.xyz,normalize(uArmD))/uArm.w,0.,1.); return uWristM*(1.-smoothstep(.18,.98,s))+uElbowM*smoothstep(.18,.98,s); }'.replace('uniform mat4', 'uniform vec3 uArmD; uniform mat4') : ''}`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal=normal; vTone=vec4(tone.rgb*tone.rgb,tone.a); vSurf=surf; vRest=position; vRestN=normal; ${o.cloth ? 'mat4 am=armM(position); objectNormal=normalize(mat3(am)*normal);' : ''}`)
      .replace('#include <begin_vertex>', o.cloth ? 'vec3 transformed=(am*vec4(position,1.)).xyz;' : 'vec3 transformed=position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      in vec4 vTone,vSurf; in vec3 vRest,vRestN; uniform vec4 uCloth; uniform vec3 uAmb; ${SOIL} float gFab,gLea,gCur;`)
      .replace('#include <map_fragment>', `
      { vec3 rn=normalize(vRestN); soilRead(vRest,rn); float ao=vTone.a, cur=vSurf.a-.5, metal=vSurf.g; gFab=smoothstep(.72,.95,vSurf.b); gLea=smoothstep(.10,.45,vSurf.b)*(1.-gFab); gCur=cur;
        vec3 c=vTone.rgb; if(uCloth.a>.5) c=mix(c,uCloth.rgb*(.85+.3*gGrime.a),smoothstep(.72,.95,vSurf.b)); float edge=smoothstep(.10,.34,cur), pit=smoothstep(.95,.45,ao);
        float red=smoothstep(.12,.30,c.r-c.g)*(1.-gFab)*(1.-metal);
        // rubbed edges: bare metal through the black, pale plastic along the rims
        float rub=edge*smoothstep(.25,.65,gGrime.g+gGrime.b*.6); c=mix(c,mix(c*1.6+.02,vec3(.40),metal),rub*mix(.30,.75,metal)*(1.-gFab)*(1.-gLea*.6));
        c=mix(c,RED*mix(1.,.80,smoothstep(.2,.8,gGrime.g))*(.9+.2*rub),red); // one red for all the plastic and the tank, a little dull
        c=mix(c,mix(c*1.5+.03,vec3(.42),metal*.7),gGrime.b*(1.-gFab)*(1.-gLea)*.55); // scratches
        // cloth and leather: heathered yarn, creases rubbed pale, darker where it is soaked
        c*=mix(1.,.62+.76*gGrime.a,max(gFab*.8,gLea*.6)); c*=mix(1.,.55+.9*smoothstep(-.10,.16,cur),max(gFab,gLea)*.8);
        float low=smoothstep(.55,.0,rn.y); float fleck=smoothstep(.55,.85,texture(tG,(abs(rn.y)>.5?vRest.xz:vRest.zy)/.085).r)*smoothstep(.30,.6,gGrime.g+.1);  // splashes from below and in front; tops are washed by the rain
        float splash=gGrime.r*mix(.72,1.,low), corner=pit*smoothstep(.18,.62,gGrime.g+gGrime.r*.4)*.95, film=gGrime.g*(.24+.30*low);
        gDirt=clamp(max(max(splash*.92,fleck*.7*(1.-gFab)),corner)+film*.55,0.,1.)*uGrime*mix(1.,.72,gFab); vec3 mud=mix(vec3(.085,.062,.042),vec3(.030,.022,.015),smoothstep(.2,.9,gGrime.g*.6+pit*.5));
        c=mix(c*mix(.62,.50,gFab),mud,gDirt*.88); diffuseColor.rgb=c*mix(.35,1.,ao); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=vSurf.r; roughnessFactor=mix(roughnessFactor*(.80+.34*gGrime.g),.86,gDirt*.85); roughnessFactor=mix(roughnessFactor,.70,gFab*.4);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=vSurf.g*(1.-gDirt*.9);`)
      .replace('#include <normal_fragment_maps>', `
      { // grain of leather, yarn and moulded plastic from one height map
        float amp=gLea*.00030+gFab*.00042+(1.-gLea)*(1.-gFab)*(1.-vSurf.g)*.00004+gDirt*.00030; float h=(gGrime.a+gDirt*gGrime.r)*amp; vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition); float hx=dFdx(h),hy=dFdy(h); vec3 r1=cross(py,normal),r2=cross(normal,px); float det=dot(px,r1); normal=normalize(abs(det)*normal-sign(det)*(hx*r1+hy*r2));
        vec3 rn=normalize(vRestN); float hold=(1.-gFab*.80)*smoothstep(-.25,.25,rn.y)*step(gDirt,.75); gBead*=hold; if(gBead>.01){ vec3 bn=gBx*gBn.x+gBy*gBn.y; vec3 bv=normalize((viewMatrix*vec4(mat3(uRootM)*bn,0.)).xyz); normal=normalize(mix(normal,normalize(normal*.75+bv*length(gBn)),gBead)); } }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.roughness=mix(material.roughness,.07,step(.2,gBead)); material.specularColor=mix(material.specularColor,vec3(.03),step(.2,gBead)*.7); material.diffuseColor*=1.-.35*step(.2,gBead);`)
      .replace('#include <aomap_fragment>', `{ float a=vTone.a; reflectedLight.indirectDiffuse*=a*uAmb; reflectedLight.indirectSpecular*=clamp(a*a*1.15,0.,1.)*mix(1.,.45,gFab)*uAmb; }`)
      .replace('void main() {', 'uniform mat4 uRootM;\nvoid main() {');
  };
  m.customProgramCacheKey = () => 'cockpit' + (o.cloth ? 'c' : ''); return m;
}

export class Cockpit {
  /** id: 'xr650r' (its own bars, dash, guards and fender) or 'tomos_apn6' (gloves and sleeves only, the rest is the moped's own). -> data for the constructor */
  static async load(id = 'xr650r') { if (!Object.hasOwn(RIDES, id)) id = 'xr650r'; const r = await fetch(new URL('./assets/cockpit.bin', import.meta.url).href); return { id, ride: RIDES[id], buf: await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() }; }
  /** root: the bike's frame, steer: what turns with the bars. Everything is modelled in the bike's rest pose. */
  constructor({ buf, ride }, root, steer, grime) {
    const fit = this.fit = ride.grip ? ride : null, n = new DataView(buf).getUint32(0, true), H = this.H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, geo = {}; this.root = root; this.steer = steer;
    this.rootM = { value: new THREE.Matrix4() }; const u = { ...grime, uRootM: this.rootM, uCloth: { value: new THREE.Vector4(0, 0, 0, 0) } }, hard = this.hard = material(u), I = new THREE.Matrix4();
    for (const [k, m] of Object.entries(H.nodes)) {
      const g = geo[k] = new THREE.BufferGeometry(), P = new Uint16Array(buf, base + m.p, m.n * 3), F = new Float32Array(m.n * 3); for (let i = 0; i < F.length; i++) F[i] = P[i] * m.s + m.lo[i % 3];
      g.setAttribute('position', new THREE.BufferAttribute(F, 3)); const N3 = new Int8Array(buf, base + m.nr, m.n * 3), N4 = new Int8Array(m.n * 4); for (let i = 0; i < m.n; i++) for (let j = 0; j < 3; j++) N4[i * 4 + j] = N3[i * 3 + j]; const nb = new THREE.InterleavedBuffer(N4, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('tone', new THREE.BufferAttribute(new Uint8Array(buf, base + m.a, m.n * 4), 4, true)); g.setAttribute('surf', new THREE.BufferAttribute(new Uint8Array(buf, base + m.b, m.n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(m.u32 ? new Uint32Array(buf, base + m.i, m.c) : new Uint16Array(buf, base + m.i, m.c), 1));
      if (/R$|brake/.test(k)) geo[k + '-'] = this._mirror(g, F, N4);
    }
    const add = (g, parent, mat = hard) => { const o = new THREE.Mesh(g, mat); o.frustumCulled = false; parent.add(o); return o; }, hub = new THREE.Group(); root.add(hub); root.updateMatrixWorld(true); steer.attach(hub); this.hub = hub; this.rest = hub.matrix.clone(); void I;
    // the gloves were modelled on the Honda's grips; on another bar the whole hand is carried over to its grip
    this.F = [1, -1].map(s => this._fit(s)); const [hR, hL] = this.F.map(m => { const g = new THREE.Group(); hub.add(g); m.decompose(g.position, g.quaternion, g.scale); return g; });
    if (!fit) add(geo.fix, hub); this.handR = this._pivot(hR, H.grip[0], 1); this.handL = this._pivot(hL, H.grip[0], -1); add(geo.handR, this.handR.in); add(geo['handR-'], this.handL.in);
    this.fingR = this._pivot(this.handR.in, H.mcp, 1); this.fingL = this._pivot(this.handL.in, H.mcp, -1); add(geo.leverR, this.fingR.in); add(geo['leverR-'], this.fingL.in);
    this.levR = this._pivot(hub, H.brake, 1); this.levL = this._pivot(hub, H.brake, -1); if (!fit) { add(geo.brake, this.levR.in); add(geo['brake-'], this.levL.in); }
    this.arms = [1, -1].map(s => { const w = v3(H.wrist), e = v3(H.elbow); w.z *= s; e.z *= s; const d = e.clone().sub(w), U = { uWristM: { value: new THREE.Matrix4() }, uElbowM: { value: new THREE.Matrix4() }, uArm: { value: new THREE.Vector4(w.x, w.y, w.z, .232) }, uArmD: { value: d } }; const o = add(geo[s > 0 ? 'sleeveR' : 'sleeveR-'], root, material({ ...u, uCloth: { value: fit ? new THREE.Vector4(...fit.cloth, 1) : new THREE.Vector4() } }, { cloth: true, uniforms: U })); return { s, U, e, w, o, F: this.F[s > 0 ? 0 : 1], bend: this._bend(s, w, e) }; });
    this.axis = v3(H.mcpaxis); this.leverUp = v3(H.leverup); this.m = new THREE.Matrix4(); this.q = new THREE.Matrix4();
  }
  _frame(o, T, turn = [0, 0]) { const F = new THREE.Vector3(1, 0, 0).addScaledVector(T, -T.x).normalize(), U = T.clone().cross(F); if (U.y < 0) U.negate(); const R = new THREE.Matrix4().makeBasis(F, U, T), e = new THREE.Matrix4().makeRotationZ(turn[0]).premultiply(new THREE.Matrix4().makeRotationY(turn[1])); return R.multiply(e).setPosition(o); }
  /** Honda grip -> this bike's grip, side s. */
  _fit(s) { const M = new THREE.Matrix4(); if (!this.fit) return M; const H = this.H, g = this.fit.grip; M.copy(this._frame(v3(g[0]), v3(g[1]).normalize(), this.fit.turn)).multiply(this._frame(v3(H.grip[0]), v3(H.grip[1])).invert()); if (s < 0) { const S = new THREE.Matrix4().makeScale(1, 1, -1); M.premultiply(S).multiply(S); } return M; }
  /** Turns the forearm about the wrist until it points at this rider's elbow. */
  _bend(s, w, e) { const M = new THREE.Matrix4(); if (!this.fit) return M; const F = this.F[s > 0 ? 0 : 1], a = w.clone().applyMatrix4(F), d = e.clone().applyMatrix4(F).sub(a).normalize(), t = v3(this.fit.elbow); t.z *= s; t.sub(a).normalize(); return M.makeTranslation(a.x, a.y, a.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(d, t))).multiply(new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z)).multiply(F); }
  _pivot(parent, p, s) { const a = new THREE.Group(), b = new THREE.Group(); a.position.set(p[0], p[1], p[2] * s); b.position.set(-p[0], -p[1], -p[2] * s); parent.add(a); a.add(b); a.in = b; return a; }
  _mirror(g, F, N) { const h = new THREE.BufferGeometry(), P = F.slice(), M = N.slice(), I = g.index.array.slice(); for (let i = 2; i < P.length; i += 3) P[i] = -P[i]; for (let i = 2; i < M.length; i += 4) M[i] = -M[i]; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } h.setAttribute('position', new THREE.BufferAttribute(P, 3)); h.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(M, 4), 3, 0, true)); h.setAttribute('tone', g.attributes.tone); h.setAttribute('surf', g.attributes.surf); h.setIndex(new THREE.BufferAttribute(I, 1)); return h; }
  /** body: {x, y, z, roll} how far the rider's shoulders have moved against the bike (metres, radians). */
  update(st, body) {
    const twist = .10 + (st.throttle - .3) * .42; this.handR.quaternion.setFromAxisAngle(this.gripAxis || (this.gripAxis = v3(this.H.grip[1])), twist * .35);
    const b = st.frontBrake, c = st.clutch; this.levR.quaternion.setFromAxisAngle(this.leverUp, -b * .22); this.levL.quaternion.setFromAxisAngle(this.leverUp, c * .34); this.fingR.quaternion.setFromAxisAngle(this.axis, -b * .30); this.fingL.quaternion.setFromAxisAngle(this.axis.clone().multiply(new THREE.Vector3(-1, -1, 1)), -c * .42);
    this.steer.updateMatrix(); this.hub.updateMatrix(); const S = this.m.multiplyMatrices(this.steer.matrix, this.hub.matrix); // the bars against the bike
    for (const a of this.arms) { a.U.uWristM.value.copy(S).multiply(a.F); if (a.s > 0) { this.handR.updateMatrix(); this.handR.in.updateMatrix(); a.U.uWristM.value.multiply(this.q.multiplyMatrices(this.handR.matrix, this.handR.in.matrix)); } a.U.uElbowM.value.makeTranslation(body.x, body.y + body.roll * a.s * .10, body.z + body.roll * .10).multiply(a.bend); }
    this.root.updateMatrixWorld(true); this.rootM.value.copy(this.root.matrixWorld);
  }
}
