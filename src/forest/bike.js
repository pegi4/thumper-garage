// The Honda XR650R from the garage, seen from the saddle: its frame, tank, fork and wheels, rained on and muddy.
// Bars, controls, guards, fender, dash, gloves and sleeves come from cockpit.js, modelled for this close view.
import * as THREE from 'three';
import xr from '../bikes/xr650r.js';
import apn from '../bikes/tomos_apn6.js';
import { SPECS } from '../data/specs.js';
import { makeGrime, SOIL } from './grime.js';
import { Cockpit } from './cockpit.js';

const inv = { value: new THREE.Matrix4() }, uT = { value: 0 }, uGrime = { value: 1 }, uBeads = { value: 1 }, uChrome = { value: new THREE.Color(1, 1, 1) }, uAmb = { value: new THREE.Color(1, 1, 1) }, maps = {}, MODELS = { xr650r: xr, tomos_apn6: apn };
/** The same dirt and rain over any of the garage's own materials. */
function weather(m, o = {}) {
  if (!m.isMeshStandardMaterial || m.userData.rained) return m; m.userData.rained = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (sh, r) => {
    was?.call(m, sh, r); Object.assign(sh.uniforms, { uBikeInv: inv, uGrime, uBeads, uChrome, uAmb, ...maps });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRainP,vRainN; uniform mat4 uBikeInv;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 rp=vec4(transformed,1.); vec3 rn=objectNormal;\n#ifdef USE_INSTANCING\n rp=instanceMatrix*rp; rn=mat3(instanceMatrix)*rn;\n#endif\n mat4 bm=uBikeInv*modelMatrix; vRainP=(bm*rp).xyz; vRainN=mat3(bm)*rn; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRainP,vRainN; uniform mat4 uBikeInv; uniform vec3 uChrome,uAmb; ${SOIL} float redPaint(vec3 c){ return step(c.g*4.,c.r); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 rn=normalize(vRainN+1e-5); soilRead(vRainP,rn); float low=smoothstep(.6,-.1,rn.y), deep=smoothstep(1.10,.80,vRainP.y); gDirt=clamp(max(gGrime.r*mix(.5,1.,low),smoothstep(.45,.75,gGrime.g)*(.25+.6*deep))+gGrime.g*.30,0.,1.)*uGrime*${(o.dirt ?? 1).toFixed(2)};
        float lum=dot(diffuseColor.rgb,vec3(.3,.5,.2)); diffuseColor.rgb=mix(vec3(lum),diffuseColor.rgb,.86); float redP=smoothstep(.35,.65,(diffuseColor.r-max(diffuseColor.g,diffuseColor.b))/max(diffuseColor.r,.02))*step(.08,diffuseColor.r); diffuseColor.rgb=mix(diffuseColor.rgb,${o.own ? 'diffuseColor.rgb*1.35' : 'RED'},redP); diffuseColor.rgb=mix(diffuseColor.rgb*${(o.dark ?? .7).toFixed(2)},mix(vec3(.080,.058,.040),vec3(.030,.022,.015),gGrime.g),gDirt*.9); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { gBead*=${(o.beads ?? 1).toFixed(2)}*step(gDirt,.7)*smoothstep(-.1,.35,normalize(vRainN+1e-5).y); if(gBead>.01){ vec3 bn=gBx*gBn.x+gBy*gBn.y; vec3 bv=normalize((viewMatrix*vec4(transpose(mat3(uBikeInv))*bn,0.)).xyz); normal=normalize(mix(normal,normalize(normal*.75+bv*length(gBn)),gBead)); } }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor=mix(max(roughnessFactor,.34*redPaint(diffuseColor.rgb))*${(o.gloss ?? 1).toFixed(2)},.85,gDirt*.85);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor*=1.-gDirt*.9;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      ${o.chrome ? `{ vec3 r=mat3(uBikeInv)*inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix); float side=abs(r.z)/max(length(r.xz),.05), a=atan(r.z,r.x), edge=mix(.08,.52,smoothstep(.10,.62,side))+.07*sin(a*7.)+.05*sin(a*17.+1.), sky=smoothstep(edge-.12,edge+.16,r.y); radiance*=mix(mix(.16,.62,smoothstep(.0,-.45,r.y)),1.3,sky)*uChrome; }` : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.indirectDiffuse*=uAmb; reflectedLight.indirectSpecular*=uAmb;`)
      .replace('#include <opaque_fragment>', `{ float hi=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)); outgoingLight*=min(1.,(.9+1.3*(1.-exp(-max(0.,hi-.9)/1.3)))/max(hi,.9)); } // a highlight, not a hole in the picture: its edges stay smooth
      #include <opaque_fragment>`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.roughness=mix(material.roughness,.07,step(.2,gBead));`);
  };
  m.customProgramCacheKey = () => (key ? key() : '') + 'rain' + JSON.stringify(o); m.needsUpdate = true; return m;
}
// what the new workplace replaces, and what the eyes never reach
const GONE = /^(handlebar|bar_|grip_|throttle_|front_brake_lever|clutch_lever|kill_light|decompressor_lever|decompressor_cable|knuckle_|speedometer|speedo_cable|front_fender|front_number|headlight|cowl_|front_brake_hose|clutch_cable|valve_|piston|cam_|cam|conrod|crank|wrist|circlip|rocker_|spark_|cylinder_studs|air_filter|airbox)/;
// of these, what is there again when the machine is seen from beside, after a fall
const FRONT = /^(headlight|cowl_|front_number)/;

// what never shows on the moped
const INSIDE = /^(crankshaft|conrod|piston|wrist_pin|stator|magneto_rotor|cooling_fan|clutch_(?!lever|cable)|mainshaft|countershaft|silencer_baffle|crankcase_bolts)/;

export class Bike {
  /** id: 'xr650r' or 'tomos_apn6'. bike.view then holds eye, fov and pitch for HelmetView, bike.view.top its top speed. */
  static async load(env, q, renderer, id = 'xr650r') { Object.assign(maps, makeGrime(renderer)); return new Bike(env, await Cockpit.load(id)); }
  constructor(env, data) {
    const own = data.id !== 'xr650r'; this.id = data.id; this.view = data.ride; this.scene = new THREE.Scene(); this.scene.environment = env; const m = this.model = MODELS[this.id].build({ specs: SPECS[this.id] }); this.scene.add(m.root); this.left = []; this.front = []; this.mats = [];
    for (const [id, p] of [...m.partById]) if ((own ? INSIDE : GONE).test(id)) { p.object.traverse(o => { if (o.isMesh) { o.visible = false; if (!own && FRONT.test(id)) this.front.push(o); } }); }
    this.sun = new THREE.DirectionalLight(0xdfeef5, .55); this.sun.position.set(-2, 9, 1); m.root.add(this.sun, this.sun.target);
    m.pose({ steer: 0, frontTravel: .08, rearTravel: .08, gear: 1, rpm: 0 }); m.root.updateMatrixWorld(true);
    const seen = new Set(); m.root.traverse(o => { if (!o.isMesh || !(o.visible || this.front.includes(o))) return; for (const x of [].concat(o.material)) if (!seen.has(x)) { seen.add(x); this.mats.push(x); weather(x, own ? (x.metalness > .5 ? { dirt: .34, dark: .80, gloss: .85, chrome: 1 } : { dirt: .8, dark: .62, own: 1 }) : x.metalness > .5 ? { dirt: .45, dark: .30, gloss: 1.5 } : { dirt: 1, dark: .6 }); } });
    this.cockpit = new Cockpit(data, m.root, m.rig.steer, { ...maps, uGrime, uBeads, uAmb }); own ? this._clock() : this._screen(); this._rain(); this._spray(); this.body = { x: 0, y: 0, z: 0, roll: 0, vy: 0 };
  }
  /** The enduro computer: gear, speed, engine speed, and a row of shift lights. It is the only read-out there is. */
  _screen() {
    const [o, F, U, T] = this.cockpit.H.dash.map(a => new THREE.Vector3(...a)), g = new THREE.Group(), c = this.lcd = document.createElement('canvas'); c.width = 512; c.height = 216; const t = this.lcdT = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this._show = '';
    const glass = new THREE.MeshStandardMaterial({ color: 0x040505, roughness: .3, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.0, envMap: this.scene.environment, envMapIntensity: .05 }); weather(glass, { dirt: .12, dark: 1, beads: 0 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.0975, .0405), glass); g.add(face); g.matrixAutoUpdate = false; g.matrix.makeBasis(F, U, T).setPosition(o.clone().addScaledVector(T, .0076).addScaledVector(U, .0015)); this.cockpit.hub.add(g);
    const l = this.leds = new THREE.InstancedMesh(new THREE.CircleGeometry(.0017, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 10), M = new THREE.Matrix4(); for (let i = 0; i < 10; i++) { M.makeTranslation((i - 4.5) * .0084, -.0277, .0033); l.setMatrixAt(i, M); l.setColorAt(i, new THREE.Color(.02, .02, .02)); } l.frustumCulled = false; g.add(l); g.traverse(q => { q.frustumCulled = false; });
  }
  /** The moped's small round speedometer, let into the top of the lamp shell: 0-80 km/h, a trembling needle. */
  _clock() {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), at = v => (-225 + v / 80 * 270) * Math.PI / 180; x.fillStyle = '#0c0d0d'; x.fillRect(0, 0, S, S); x.translate(S / 2, S / 2); x.strokeStyle = x.fillStyle = '#e8e4d6'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let v = 0; v <= 80; v += 5) { const a = at(v), big = v % 10 === 0; x.lineWidth = big ? 9 : 5; x.beginPath(); x.moveTo(Math.cos(a) * 226, Math.sin(a) * 226); x.lineTo(Math.cos(a) * (big ? 186 : 204), Math.sin(a) * (big ? 186 : 204)); x.stroke(); if (v % 20 === 0) { x.font = '600 58px system-ui, sans-serif'; x.fillText(v, Math.cos(a) * 138, Math.sin(a) * 138); } } x.font = '500 34px system-ui, sans-serif'; x.fillText('km/h', 0, 96); x.fillStyle = '#1b1c1c'; x.fillRect(-62, 134, 124, 42); x.fillStyle = '#cfcabb'; x.font = '600 34px ui-monospace, monospace'; x.fillText('18 406', 0, 157);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const g = new THREE.Group(), n = new THREE.Vector3(-.50, .866, 0).normalize(), R = new THREE.Vector3(0, 0, 1), U = n.clone().cross(R); if (U.x < 0) U.negate(); g.matrixAutoUpdate = false; g.matrix.makeBasis(R, U, R.clone().cross(U)).setPosition(.951, .872, 0);
    const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; g.add(o); return o; }, steel = weather(new THREE.MeshStandardMaterial({ color: 0xd8d8d4, metalness: 1, roughness: .16 }), { dirt: .25, dark: .75, chrome: 1 }), black = weather(new THREE.MeshStandardMaterial({ color: 0x141414, roughness: .5 }), { dirt: .8, dark: .8 });
    const lathe = (P, m) => { const o = add(new THREE.LatheGeometry(P.map(([r, z]) => new THREE.Vector2(r, z)), 48), m); o.rotation.x = Math.PI / 2; return o; };
    lathe([[.022, -.034], [.0325, -.030], [.0335, -.004]], black); lathe([[.0335, -.006], [.0362, -.004], [.0370, 0], [.0356, .0034], [.0318, .0044], [.0304, .0020]], steel); add(new THREE.CircleGeometry(.0308, 48), new THREE.MeshStandardMaterial({ map: t, roughness: .55, envMapIntensity: .5 })).position.z = .0002;
    const h = this.needle = add(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.006, -.0009, 0, .024, -.00035, 0, .024, .00035, 0, -.006, .0009, 0]), 3)).setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)).setIndex([0, 1, 2, 0, 2, 3]), new THREE.MeshStandardMaterial({ color: 0xd8401a, roughness: .5, side: THREE.DoubleSide })); h.position.z = .0016; add(new THREE.CircleGeometry(.0034, 20), black).position.z = .0019;
    add(new THREE.CircleGeometry(.0306, 48), new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .06, metalness: 0, transparent: true, opacity: .10, envMapIntensity: 1.6 })).position.z = .0034; this.cockpit.hub.add(g);
  }
  _write(st) {
    if (this.needle) { const v = Math.max(0, Math.min(82, st.kmh)) + Math.sin(st.s * 2.1) * .5 + st.jolt * 2; this.needle.rotation.z = -(-225 + v / 80 * 270) * Math.PI / 180; return; }
    const k = Math.round(st.kmh), r = Math.round(st.rpm / 7500 * 22), key = k + '|' + st.gear + '|' + r; if (key === this._show) return; this._show = key; const c = this.lcd, x = c.getContext('2d'); x.fillStyle = '#050706'; x.fillRect(0, 0, 512, 224); for (let i = 0; i < 22; i++) { x.fillStyle = i < r ? (i > 18 ? '#d8452a' : i > 15 ? '#d7a23a' : '#7fc79a') : '#16201c'; x.fillRect(22 + i * 21.5, 18, 15, 26); }
    const seg = (n, X, Y, w, h, col, on = 1) => { const S = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f][n], t = w * .17, H = h / 2; const bar = (i, a, b, W, V) => { x.fillStyle = S >> i & 1 ? col : '#101614'; x.fillRect(X + a, Y + b, W, V); }; bar(0, t, 0, w - 2 * t, t); bar(1, w - t, t, t, H - t); bar(2, w - t, H, t, H - t); bar(3, t, h - t, w - 2 * t, t); bar(4, 0, H, t, H - t); bar(5, 0, t, t, H - t); bar(6, t, H - t / 2, w - 2 * t, t); void on; };
    seg(st.gear, 44, 70, 74, 128, '#e0a23c'); x.fillStyle = '#25302c'; x.fillRect(158, 66, 3, 136); const D = String(k).padStart(3, ' '); for (let i = 0; i < 3; i++) if (D[i] !== ' ') seg(+D[i], 196 + i * 96, 70, 74, 128, '#dfe9e4'); this.lcdT.needsUpdate = true;
    const C = this.c0 || (this.c0 = new THREE.Color()); for (let i = 0; i < 10; i++) { const on = st.rpm / 6400 * 10 > i + 1; if (!on) C.setRGB(.012, .013, .013); else if (i < 6) C.setRGB(.05, .75, .28); else if (i < 8) C.setRGB(.9, .50, .06); else C.setRGB(.95, .08, .04); this.leds.setColorAt(i, C); } this.leds.instanceColor.needsUpdate = true;
  }
  /** Rain that falls past the rider: a box of streaks that moves with him. */
  _rain() {
    const n = 900, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.abs(Math.sin(i * 127.1 + 3) * 43758.5453) % 1; g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.rainU = { uC: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() }, uT: { value: 0 } }; const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.rainU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `in vec4 seed; uniform vec3 uC,uV; uniform float uT; out float vA; void main(){ vec3 B=vec3(16.,9.,16.); vec3 w=seed.xyz*B+vec3(.6,-1.,.3)*(7.5+seed.w*2.)*uT; vec3 p=mod(w-uC,B)-B*.5+uC; vec3 rel=vec3(.6,-8.,.3)-uV; vec3 e=rel*.0085*(.7+seed.w*.6); vec4 a=viewMatrix*vec4(p,1.),b=viewMatrix*vec4(p-e,1.); vec4 q=mix(a,b,position.y); vec2 d=normalize((b.xy/-b.z-a.xy/-a.z)+1e-5); q.xy+=vec2(-d.y,d.x)*position.x*.0011*(1.+max(0.,-q.z-3.)*.22); vA=smoothstep(.5,1.6,-q.z)*smoothstep(9.,5.,-q.z)*.20*(1.-abs(position.y-.5)*1.1); gl_Position=projectionMatrix*q; }`,
      fragmentShader: `precision highp float; in float vA; layout(location=0) out highp vec4 o; void main(){ o=vec4(vec3(.62,.70,.73)*vA,vA*.55); }` }); const o = this.rain = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 50; this.scene.add(o);
  }
  /** Water the front wheel throws back past the engine. */
  _spray() {
    const n = 260, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.abs(Math.sin(i * 91.7 + 5) * 43758.5453) % 1; g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.sprayU = { uT: { value: 0 }, uV: { value: 20 }, uAmt: { value: 1 }, uAx: { value: new THREE.Vector2(this.view.front - .065, this.view.wheel / .345) }, uTint: { value: new THREE.Color(.55, .62, .64) } }; const o = this.spray = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.sprayU, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `in vec4 seed; uniform float uT,uV,uAmt; uniform vec2 uAx; out vec2 q; out float vA; void main(){ float life=.30+.30*seed.y, t=fract(uT/life+seed.x)*life, k=t/life; float sd=seed.z>.5?1.:-1., r=fract(seed.z*7.3); vec3 v=vec3(-uV*(.30+.30*seed.w),1.4+3.0*seed.y*r,sd*(.5+2.8*r)); vec3 p=vec3(uAx.x+.20*uAx.y*seed.w,.06+.25*r,sd*(.05+.03*seed.w))+v*t+vec3(0.,-4.9*t*t,0.); p.y=max(p.y,.02); bool drop=seed.y>.45; float s=drop?.004+.004*r:.05+.30*k; vec4 a=modelViewMatrix*vec4(p,1.),b=modelViewMatrix*vec4(p+v*(drop?.010:.004),1.); vec2 d=normalize(b.xy-a.xy+1e-5); float st=drop?1.+length(b.xy-a.xy)/s*.5:1.6; a.xy+=(d*position.x*st+vec2(-d.y,d.x)*position.y)*s; q=position.xy; vA=uAmt*(drop?.30:.050)*smoothstep(0.,.12,k)*(1.-k)*(1.-k*.4); gl_Position=projectionMatrix*a; }`,
      fragmentShader: `precision highp float; in vec2 q; in float vA; uniform vec3 uTint; layout(location=0) out highp vec4 o; void main(){ float r=dot(q,q); if(r>1.) discard; float a=vA*(1.-r)*(1.-r); o=vec4(uTint*a,a); }` })); o.frustumCulled = false; o.renderOrder = 40; this.model.root.add(o);
  }
  /** m: 1 rain, 2 low sun. env: matching reflections, L: direction to the sun. */
  setMood(m, env, L, q) {
    this.mood = m; m === 2 ? uAmb.value.setRGB(1.25, 1.02, .74) : uAmb.value.setRGB(1, 1, 1); (this.shine = this.shine || new THREE.Color()).setRGB(...(m === 2 ? [1.75, 2.05, 2.55] : [1, 1, 1])); uChrome.value.copy(this.shine); this.scene.environment = env; this.rain.visible = m !== 2; const s = this.sun; if (m === 2) { s.color.setRGB(1, .74, .44); s.intensity = 3.2; this.L = L; this.sprayU.uTint.value.setRGB(.62, .55, .42); } else { s.color.setRGB(.87, .94, .96); s.intensity = .75; s.position.set(-2, 9, 1); this.L = null; this.sprayU.uTint.value.setRGB(.50, .57, .59); }
    s.castShadow = m === 2 && q.bikeShadow !== 0; const c = s.shadow; c.mapSize.set(1536, 1536); Object.assign(c.camera, { left: -.62, right: .62, top: .55, bottom: -.55, near: .5, far: 5 }); c.camera.updateProjectionMatrix(); c.bias = -.0006; c.normalBias = .0015; c.radius = 2.2;
    if (m === 2 && !this.casts) { this.casts = true; this.model.root.traverse(o => { if (o.isMesh && !o.material.isShaderMaterial) o.castShadow = o.receiveShadow = true; }); }
  }
  /** Leave out everything the rider can never see: rear half, engine inside, whatever is under the tank. */
  trim(cam) {
    const box = new THREE.Box3(), f = new THREE.Frustum(), pm = new THREE.Matrix4(); let n = 0, hid = 0; const wide = cam.clone(); wide.fov = cam.fov + 26; wide.aspect = Math.max(cam.aspect, 2.4); /* a phone may be turned, a window widened */ wide.updateProjectionMatrix(); f.setFromProjectionMatrix(pm.multiplyMatrices(wide.projectionMatrix, cam.matrixWorldInverse));
    this.model.root.traverse(o => { if (!o.isMesh) return; box.setFromObject(o); n++; if (o.visible && o.frustumCulled && !f.intersectsBox(box)) { o.visible = false; this.left.push(o); hid++; } }); return [n, hid];
  }
  /** Seen from beside, after a fall, the machine needs the parts that trim() left out. */
  whole(on) { for (const o of this.left) o.visible = on; for (const o of this.front) o.visible = on; }
  place(st, dt) {
    this._write(st); this.rainU.uT.value += dt; this.rainU.uC.value.set(st.x, st.y + 1.5, st.z); this.rainU.uV.value.set(Math.cos(st.yaw) * st.speed, 0, -Math.sin(st.yaw) * st.speed);
    const r = this.model.root; r.position.set(st.x, st.y, st.z); r.rotation.set(st.lean, st.yaw, st.pitch, 'YZX');
    this.model.pose({ steer: st.steer, frontTravel: st.frontTravel, rearTravel: st.rearTravel, frontWheelAngle: st.wheelF, rearWheelAngle: st.wheelR, throttle: st.throttle, clutch: st.clutch, frontBrake: st.frontBrake, gear: st.gear, rpm: st.rpm });
    // the rider's shoulders lag behind the bike: they float over bumps and stay more upright in bends
    const b = this.body, h = Math.min(dt || 0, .05), n = Math.max(1, Math.ceil(h * 240)); for (let i = 0; i < n; i++) { b.vy += (-260 * b.y - 22 * b.vy - st.jolt * 26) * h / n; b.y = Math.max(-.045, Math.min(.045, b.y + b.vy * h / n)); } const e = 1 - Math.exp(-h * 6); b.roll += (-st.lean * .55 - b.roll) * e; b.z += (st.lean * -.08 - b.z) * e; b.x += (-st.accel * .006 - b.x) * e;
    r.updateMatrixWorld(true); this.cockpit.update(st, b); inv.value.copy(r.matrixWorld).invert(); uT.value += dt;
    this.sprayU.uT.value += dt; this.sprayU.uV.value = st.speed; this.sprayU.uAmt.value = Math.min(1.4, Math.max(0, st.speed - 8) / 16) * (.35 + 1.1 * st.wet);
    if (this.L) { const a = this.sun, t = a.target; t.position.set(.95, 1.1, 0); a.position.copy(this.L).applyQuaternion(this.rq || (this.rq = new THREE.Quaternion()).identity()); const q = this.rq2 || (this.rq2 = new THREE.Quaternion()); r.getWorldQuaternion(q).invert(); a.position.copy(this.L).applyQuaternion(q).multiplyScalar(2.6).add(t.position); a.intensity = 3.4 * st.sun; uChrome.value.copy(this.shine).multiplyScalar(.34 + .66 * st.sun); /* no blue sky in the chrome under the trees */ }
  }
}
