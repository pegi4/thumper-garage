// Everything that grows: instanced meshes and cards near the road, eight-sided pictures of the same trees further off.
// Instances of a species are sorted along the road; each frame only the stretch around the rider is sent to the GPU.
import * as THREE from 'three';
import { mat, U } from './shade.js';
import { rng, noise, smooth } from './path.js';

const TAU = Math.PI * 2, STRIDE = 9;
// measured with tools/lod.mjs: brings a tree's far picture to the brightness of its real mesh
const GAIN = { spruceA: .94, spruceB: 1.31, spruceC: .34, sapA: .46, sapB: 1.09, sapC: 1.22, beechA: .92, beechB: 1.04, beechY: 1.52, youngY: 1.95, youngG: 1.32 };
const vertexCommon = /* glsl */`
in vec4 iA; in vec4 iB; in vec4 iC; // xyz, scale | yaw, lateral d, random, stretch | tint, light, way to the road, crookedness
uniform vec4 uLod; // near in, near out, far in, far out (metres)
uniform float uThin;
out vec3 vP; out vec3 vN; out vec4 vI; out vec2 vR; out float vFade;
/** No trunk is a ruler: a lean, a sweep and a slow kink, the same for a tree and its far picture. */
vec3 crook(float y){ float a=iB.z*47.; vec2 d=vec2(cos(a),sin(a)); float k=iC.w*.0060; vec2 o=d*(y*3.5+y*y)*k+vec2(sin(y*.55+a),cos(y*.47+a*1.7))*iC.w*.10*smoothstep(1.,5.,y); return vec3(o.x,0.,o.y); }
/** 0 for a plant that stands between the fallen rider's eye and his motorcycle. size: half its width. */
float room(float size){ if(uClearR<=0.) return 1.; vec2 a=uClear.xy,b=uClear.zw-a,p=iA.xz-a; float t=clamp(dot(p,b)/max(dot(b,b),1e-4),0.,1.), r=uClearR*(1.-.6*t*t); return smoothstep(r*.55,r,length(p-b*t)-size); }
float place(out float dist){ dist=length(iA.xyz-uEye); float f=smoothstep(uLod.x,uLod.y+1e-3,dist)*(1.-smoothstep(uLod.z,uLod.w,dist)); return f; }
`;
const leafVertex = vertexCommon + /* glsl */`
in vec4 nl; in vec2 ao; out vec3 vT; out vec2 vA; uniform float uWide;
void main(){
  float dist; float f=place(dist); if(uWide>0.) f*=room(uWide*iA.w); float keep=1.-uThin*smoothstep(14.,70.,dist);
  if(f<=0.||iB.z>keep){ gl_Position=vec4(0.,0.,-2.,1.); return; }
  float c=cos(iB.x),s=sin(iB.x), sc=iA.w*mix(1.,1.35,uThin*smoothstep(14.,70.,dist)); vec3 p=position*vec3(1.,iB.w,1.);
  float w=ao.y*.018*length(position)+.0; p+=vec3(sin(uTime*1.9+iB.z*20.+position.y*1.3),0.,cos(uTime*1.5+iB.z*31.+position.x))*w;
  vP=iA.xyz+vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)*sc; if(iC.w>0.) vP+=crook(max(0.,p.y*sc)); vec3 n=nl.xyz; vN=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c);
  vT=vec3(uv,nl.w); vA=vec2(ao.x,vP.y-iA.y); vI=vec4(iC.xy,iB.y,iB.z); float a=iC.z*6.2831853; vR=vec2(cos(a),sin(a)); vFade=f;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
const treeVertex = vertexCommon + /* glsl */`
uniform vec4 uCard; // width, height, columns, rows
uniform float uLayer; flat out vec4 vCell; out vec2 vUv; out float vH; flat out vec3 vX;
void main(){
  float dist; float f=place(dist); if(uMirror>.5) f=1.-smoothstep(uLod.z,uLod.w,dist);
#ifdef CAST
  // a lighter wood than it looks, with glades every few dozen metres, so the sun gets through and lies in pools on the road
  if(iB.z>mix(.10,.72,smoothstep(.38,.62,vn(iA.xz*.045+11.)))){ gl_Position=vec4(0.,0.,-2.,1.); return; }
  f=1.; vec2 to=normalize(uSunL.xz);
#else
  if(f<=0.){ gl_Position=vec4(0.,0.,-2.,1.); return; }
  vec2 to=normalize(uEye.xz-iA.xz);
#endif
  float az=atan(-to.y,to.x)-iB.x; // where the eye is, in the tree's own frame
  float k=mod(floor(az/6.2831853*8.+.5),8.); vec3 x=vec3(to.y,0.,-to.x); vX=x;
  vec2 q=position.xy; vP=iA.xyz+(x*q.x*uCard.x+vec3(0.,q.y*uCard.y*iB.w-.05,0.))*iA.w; vP+=crook(q.y*uCard.y*iB.w*iA.w);
  vCell=vec4(mod(k,uCard.z)/uCard.z,floor(k/uCard.z)/uCard.w,1./uCard.z,1./uCard.w); vUv=vec2(q.x+.5,1.-q.y);
  vN=vec3(to.x,0.,to.y); vH=q.y*uCard.y*iA.w; vI=vec4(iC.xy,iB.y,iB.z); float a=iC.z*6.2831853; vR=vec2(cos(a),sin(a)); vFade=f;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
const shadeLeaf = /* glsl */`
in vec3 vP; in vec3 vN; in vec4 vI; in vec2 vR; in float vFade;
float cover(float a,vec2 uv){ return clamp((a-.42)/max(fwidth(a),.0001)+.5,0.,1.); }
float dissolve(float a){ if(vFade>.999) return a; float n=fract(dot(gl_FragCoord.xy+floor(fract(uTime*60./8.)*8.)*5.588,vec2(.06711056,.00583715))*52.9829189)-.5; return clamp(a*vFade+n*.25*step(.02,a),0.,a); }
vec3 tint(vec3 c){ float l=dot(c,vec3(.3,.59,.11)); vec3 br=l*vec3(2.25,1.04,.36); c=mix(c,l*vec3(1.04,1.03,.52),.38+.38*fract(vI.w*7.3)); return mix(c,br,vI.x)*mix(.50,1.45,vI.y); }
/** Lower boughs of the tall firs: dead and dropped where the road takes the light, a little lower inside the wood. */
uniform float uPrune;
float pruned(float h){ return uPrune>0.?smoothstep(-.5,.9,h-mix(4.6,2.4,smoothstep(7.,16.,abs(vI.z)))-(vn(vP.xz*1.7)-.5)*1.4):1.; }
/** behind: the light of the mist on the far side of the leaf. */
vec3 leafLight(vec3 c,vec3 n,float ao,float h,float leaf,vec3 behind){
  vec3 v=normalize(uEye-vP); float vis=skyShare(vI.z,h), ndv=dot(n,v);
  vec3 E=daylight(n,vR,vI.z,vis)*ao, T=daylight(-n,vR,vI.z,vis)*ao*leaf; vec3 o=c*E+c*c*vec3(2.4,2.7,1.0)*T*.45;
  o+=(c*vec3(1.30,1.45,.50)+c*c*vec3(3.,4.,.8))*behind*leaf*(.22+.50*ao)*mix(.35,1.,vis); // thin leaves and needles glow against the light
  if(uSunC.r>0.){ float s=sunAt(vP,5.)*mix(.12,1.,smoothstep(.2,.95,ao)); if(s>0.) o+=uSunC*s*(mix(c,vec3(dot(c,vec3(.36,.5,.14)))*vec3(1.1,1.,.72),.35)*mix(max(0.,dot(n,uSunL)),max(0.,dot(n,uSunL)*.62+.06),leaf)+c*vec3(1.50,1.09,.42)*(.25+max(0.,-dot(n,uSunL)))*leaf*(.20+1.5*pow(max(0.,dot(-v,uSunL)),5.))+vec3(.055)*pow(1.-abs(ndv),4.)*max(0.,dot(-v,uSunL)+.3)*ao); o/=1.+.30*dot(o,vec3(.4,.5,.1)); }
  float f=pow(1.-min(1.,abs(ndv)),4.), up=smoothstep(-.15,.85,reflect(-v,ndv<0.?-n:n).y); return o+uSky*vis*ao*ao*up*(.016+.17*f)*uWet*(uSunC.r>0.?.35:1.); // rain film: the sky on the upper sides
}`;
const leafFragment = shadeLeaf + /* glsl */`
uniform sampler2DArray tC,tN; in vec3 vT; in vec2 vA;
void main(){
  float layer=floor(vT.z*127.+.5); bool bark=abs(layer-11.)<2.5; float iq=vI.w*40.; vec4 c=texture(tC,vec3(vT.xy,layer)); if(layer>13.5){ vec2 e=vT.xy*1024.,ex=dFdx(e),ey=dFdy(e); c.a*=1.+(layer>14.5&&vT.y<.5?.10:.30)*max(0.,.5*log2(max(dot(ex,ex),dot(ey,ey)))); } vec3 Ng=cross(dFdx(vP),dFdy(vP)); float face=abs(dot(normalize(Ng+1e-9),normalize(uEye-vP))); if(!bark){ c.a=dissolve(cover(c.a,vT.xy)*smoothstep(.08,.30,face)*pruned(vA.y)); c.a*=smoothstep(.30,.95,distance(vP,uEye)+(fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))*52.9829189)-.5)*.3); /* what brushes the visor is gone before it fills it */ if(c.a<.05) discard; } else c.a=dissolve(1.);
  vec4 t=texture(tN,vec3(vT.xy,layer)); vec3 n=normalize(vN); vec2 b=t.xy*2.-1.;
  vec3 dx=dFdx(vP),dy=dFdy(vP); vec2 ux=dFdx(vT.xy),uy=dFdy(vT.xy); float dt=ux.x*uy.y-uy.x*ux.y; vec3 T=(dx*uy.y-dy*ux.y)*sign(dt),B=(dy*ux.x-dx*uy.x)*sign(dt);
  T=normalize(T-n*dot(T,n)+1e-6); B=normalize(B-n*dot(B,n)+1e-6); float nk=bark?2.3:.80; n=normalize(n+T*b.x*nk-B*b.y*nk);
  float grass=step(4.5,layer)*step(layer,5.5); c.rgb*=mix(vec3(1.),mix(vec3(1.55,1.62,1.45),vec3(.86,.90,.72),step(.5,vT.x)),grass); if(abs(layer-3.)<.5) c.rgb*=vec3(.62,.60,.72); if(abs(layer-4.)<.5) c.rgb*=vec3(.72,.66,.75);
  vec3 col=c.rgb; float crest=1.; if(bark){ // plates and furrows, wet on the weather side, moss at the foot
    float g=dot(c.rgb,vec3(.33)); float an=atan(normalize(vN).z,normalize(vN).x)*(1.+.0*iq); vec2 q=vec2(an*3.2,vP.y*.55+iq); float f1=1.-abs(vn(vec2(q.x*1.6,q.y*.8))*2.-1.), f2=1.-abs(vn(vec2(q.x*3.7,q.y*1.9)+9.)*2.-1.); float fur=smoothstep(.62,.95,max(f1,f2*.92)); crest=mix(1.,.34,fur*step(abs(layer-12.),.5)*.5+fur*step(layer,11.5));
    col=c.rgb*.62*mix(.75,1.35,smoothstep(.02,.16,g))*mix(vec3(1.12,1.,.88),vec3(.92,1.,1.02),fract(vI.w*5.7)); float wetS=smoothstep(.45,.7,vn(vec2(an*1.1+iq,vP.y*.16))); col*=mix(1.,.55,wetS); float ms=smoothstep(.35,.75,vn(vP.xz*3.+vP.y*2.)*(1.2-.35*vA.y)+max(0.,n.x*.2)); col=mix(col,vec3(.055,.085,.018)*(.6+g*4.),ms*.75); }
  else col=tint(c.rgb);
  float ao=mix(.35,1.,t.z)*mix(vA.x,sqrt(vA.x),grass)*mix(mix(.55,1.,grass),1.,smoothstep(.0,.7,vA.y))*crest; vec3 behind=mistLight(normalize(vP-uEye)); col=leafLight(col,n,ao,vA.y,bark?0.:1.,behind);
  outColor=vec4(mix(behind,col,clearAir(vP)),c.a);
}`;
const treeFragment = shadeLeaf + /* glsl */`
uniform sampler2DArray tC,tN; uniform vec4 uLod; uniform float uLayer,uGain; flat in vec4 vCell; in vec2 vUv; in float vH; flat in vec3 vX;
void main(){
  vec2 q=clamp(vUv,.004,.996); vec3 uv=vec3(vCell.xy+q*vCell.zw,uLayer); vec4 c=textureGrad(tC,uv,dFdx(vUv)*vCell.zw,dFdy(vUv)*vCell.zw); float leaf=smoothstep(.0,.06,c.g-max(c.r*.93,c.b)); c.a=dissolve(cover(c.a,vUv)*mix(1.,pruned(vH),max(leaf,smoothstep(.06,.12,abs(vUv.x-.5))))); if(c.a<.05) discard;
  vec4 t=textureGrad(tN,uv,dFdx(vUv)*vCell.zw,dFdy(vUv)*vCell.zw); vec2 b=t.xy*2.-1.; vec3 nz=normalize(vN);
  vec3 n=normalize(vX*b.x+vec3(0.,1.,0.)*b.y+nz*sqrt(max(.02,1.-dot(b,b))));
  // rounder light over the whole crown
  n=normalize(n+vX*(vUv.x-.5)*1.1+vec3(0.,.35,0.));
  if(uLayer>5.5) c.rgb*=mix(vec3(1.),uLayer>7.5&&uLayer<9.5?vec3(.72,.66,.75):vec3(.62,.60,.72),leaf); vec3 col=mix(c.rgb*.55,tint(c.rgb),leaf); float ao=mix(.30,1.,t.z)*mix(.5,1.,smoothstep(0.,1.,vH));
  vec3 ray=vP-uEye, behind=mistLight(normalize(ray)); col=leafLight(col,n,ao,vH,leaf,behind*.45)*uGain; float far=smoothstep(uLod.z-25.,uLod.w-3.,length(ray)); // the last trees melt into the mist, not into dots
  outColor=vec4(mix(mix(behind,col,clearAir(vP)),far>0.?skyColour(normalize(ray)):behind,far),c.a);
}`;

class Species {
  constructor(name, geo, material, lod, cap) { Object.assign(this, { name, geo, material, lod, list: [], cap }); }
  add(s, x, y, z, scale, yaw, d, rnd, stretch, tint, light, way, bend = 0) { this.list.push([s, x, y, z, scale, yaw, d, rnd, stretch, tint, light, way, bend]); }
  finish(length, window) {
    this.list.sort((a, b) => a[0] - b[0]);
    const L = this.list, wrap = L.filter(e => e[0] < window + 90); for (const e of wrap) L.push([e[0] + length, ...e.slice(1)]);
    const n = this.n = L.length; this.S = Float32Array.from(L, e => e[0]); const D = this.D = new Float32Array(n * STRIDE), B = new Uint8Array(D.buffer);
    L.forEach((e, i) => { const o = i * STRIDE; D.set([e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8]], o); B[o * 4 + 32] = e[9] * 255; B[o * 4 + 33] = e[10] * 255; B[o * 4 + 34] = ((e[11] / TAU) % 1 + 1) % 1 * 255; B[o * 4 + 35] = e[12] * 255; });
    this.list = null;
    let most = 1; for (let i = 0, j = 0; i < n; i++) { while (this.S[i] - this.S[j] > this.lod[3] + (this.name.endsWith('~') ? 46 : 16)) j++; most = Math.max(most, i - j + 1); }
    this.cap = most + 8;
    const f = this.buf = new THREE.InterleavedBuffer(new Float32Array(this.cap * STRIDE), STRIDE), u8 = new THREE.InterleavedBuffer(new Uint8Array(f.array.buffer), STRIDE * 4);
    // both views of one array: floats for the place, bytes for the colour
    const g = this.g = new THREE.InstancedBufferGeometry(); for (const k in this.geo.attributes) g.setAttribute(k, this.geo.attributes[k]); g.setIndex(this.geo.index);
    this.fb = new THREE.InstancedInterleavedBuffer(f.array, STRIDE); this.bb = new THREE.InstancedInterleavedBuffer(new Uint8Array(f.array.buffer), STRIDE * 4);
    this.fb.setUsage(THREE.DynamicDrawUsage); this.bb.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.fb, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.fb, 4, 4)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(this.bb, 4, 32, true));
    g.instanceCount = 0; const m = this.mesh = new THREE.Mesh(g, this.material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = this.name; return m;
  }
  update(s, length) {
    const lo = s - (this.name.endsWith('~') ? 40 : 9), a = ((lo % length) + length) % length, b = a + (s - lo) + this.lod[3], S = this.S;
    const find = v => { let i = 0, j = this.n; while (i < j) { const m = (i + j) >> 1; S[m] < v ? i = m + 1 : j = m; } return i; };
    const i = find(a), j = Math.min(find(b), i + this.cap), n = j - i; this.fb.array.set(this.D.subarray(i * STRIDE, j * STRIDE)); this.g.instanceCount = n; this.mesh.visible = n > 0;
    for (const q of [this.fb, this.bb]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * q.stride); q.needsUpdate = true; }
  }
}

/** Cards and scans -> geometry with position, uv, nl (normal, layer), ao (occlusion, sway). */
class Build {
  constructor(cards) { this.c = cards; this.p = []; this.u = []; this.n = []; this.a = []; this.i = []; }
  /** A bent card. o: foot, x: across, y: up (both scaled), z: bulge; nrm(p) gives the light normal. */
  card(name, o, x, y, nrm, ao = (r, h) => .25 + .75 * h, bend = [0, 0, 0], rows = 2) {
    const c = this.c[name], base = this.p.length / 3;
    for (let r = 0; r <= rows; r++) for (let k = 0; k < 2; k++) {
      const h = r / rows, q = [0, 1, 2].map(j => o[j] + x[j] * (k - .5) + y[j] * h + bend[j] * h * h), m = nrm(q); this.p.push(...q); this.u.push(c.u0 + (c.u1 - c.u0) * k, c.v1 + (c.v0 - c.v1) * h);
      const l = Math.hypot(...m); this.n.push(m[0] / l * 127, m[1] / l * 127, m[2] / l * 127, c.l); this.a.push(Math.min(1, ao(k, h)) * 255, h * 255);
      if (r && k) { const e = base + r * 2 + k; this.i.push(e - 3, e - 2, e, e - 3, e, e - 1); }
    }
    return this;
  }
  /** A spray that grows from o along x (its texture runs left to right). */
  spray(name, o, x, y, nrm, ao) {
    const c = this.c[name], base = this.p.length / 3, W = c.x1 - c.x0, H = c.b - c.a, z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], zl = Math.hypot(...z) || 1, L = Math.hypot(...x);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
      const X = c.x0 + W * r, Y = c.a + H * k / 2, dz = -(Math.abs(Y) * .35 + X * X * .15) * L / zl, q = [0, 1, 2].map(j => o[j] + x[j] * X + y[j] * Y + z[j] * dz), m = nrm(q), l = Math.hypot(...m); this.p.push(...q);
      this.u.push(c.u0 + (c.u1 - c.u0) * r, c.v1 + (c.v0 - c.v1) * k / 2); this.n.push(m[0] / l * 127, m[1] / l * 127, m[2] / l * 127, c.l); this.a.push(Math.min(1, ao(q)) * 255, 160 * r + 60);
      if (r && k) { const e = base + 3 + k; this.i.push(e - 4, e - 1, e, e - 4, e, e - 3); }
    }
    return this;
  }
  /** A single sprig from o along x (length and heading), its face towards up, bent down by droop. */
  sprig(name, o, x, up, nrm, ao, droop = .3, rows = 2) {
    const c = this.c[name], base = this.p.length / 3, L = Math.hypot(...x), X = x.map(v => v / L), k = up[0] * X[0] + up[1] * X[1] + up[2] * X[2], u = up.map((v, i) => v - X[i] * k), ul = Math.hypot(...u) || 1, Z = u.map(v => v / ul), Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
    for (let r = 0; r <= rows; r++) for (let j = 0; j < 2; j++) { const h = r / rows, y = j ? c.b : c.a, q = [0, 1, 2].map(i => o[i] + (X[i] * h + Y[i] * y - Z[i] * (droop * h * h + .1 * Math.abs(y))) * L), m = nrm(q, Z), l = Math.hypot(...m); this.p.push(...q); this.u.push(c.u0 + (c.u1 - c.u0) * h, c.v1 + (c.v0 - c.v1) * j); this.n.push(m[0] / l * 127, m[1] / l * 127, m[2] / l * 127, c.l); this.a.push(Math.min(1, ao(q, h)) * 255, 120 * h + 60); if (r && j) { const e = base + r * 2 + j; this.i.push(e - 3, e - 2, e, e - 3, e, e - 1); } }
    return this;
  }
  end() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('nl', new THREE.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('ao', new THREE.BufferAttribute(new Uint8Array(this.a), 2, true)); g.setIndex(this.i); return g; }
}
function readMesh(buf, m) {
  const f = new Float32Array(buf, m.v, m.n * 7), b = new Int8Array(buf, m.v, m.n * 28), P = new Float32Array(m.n * 3), T = new Float32Array(m.n * 2), N = new Int8Array(m.n * 4), A = new Uint8Array(m.n * 2);
  for (let i = 0; i < m.n; i++) { P.set(f.subarray(i * 7, i * 7 + 3), i * 3); T.set(f.subarray(i * 7 + 3, i * 7 + 5), i * 2); N.set(b.subarray(i * 28 + 20, i * 28 + 24), i * 4); A[i * 2] = b[i * 28 + 24]; A[i * 2 + 1] = b[i * 28 + 25]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('nl', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('ao', new THREE.BufferAttribute(A, 2, true));
  g.setIndex(new THREE.BufferAttribute(m.u32 ? new Uint32Array(buf, m.i, m.c) : new Uint16Array(buf, m.i, m.c), 1)); return g;
}

export class Plants {
  /** @param q {near, thin, far, reach}: metres of real tree geometry, share of undergrowth dropped far off, view depth, how far undergrowth goes (1: about 100 m) */
  constructor(road, foliage, trees, data, bin, q) {
    this.road = road; this.group = new THREE.Group(); this.reflect = []; this.species = {}; this.casters = {}; this.shade = new THREE.Scene(); this.shade.matrixWorldAutoUpdate = false; this._at = -1e9; this.q = q;
    const C = data.cards, R = rng(7), up = (a, b) => a + (b - a) * R();
    const thin = this.thin = { value: q.thin };
    const leafMat = (lod, prune = 0, wide = 0) => mat({ uniforms: { uPrune: { value: prune }, uWide: { value: wide }, tC: { value: foliage.c }, tN: { value: foliage.n }, uLod: { value: new THREE.Vector4(...lod) }, uThin: thin }, vertexShader: leafVertex, fragmentShader: leafFragment, side: THREE.DoubleSide, alphaToCoverage: true });
    const WIDE = [[/^(spruce|beech)/, 0], [/^limb/, 0], [/^(sap|young)/, .9], [/^(bush|bank|maple)/, .6], [/^/, .35]], add = (name, geo, lod, prune) => this.species[name] = new Species(name, geo, leafMat(lod, prune, WIDE.find(([r]) => r.test(name))[1]), lod);
    const N = q.near, F = q.far, near = [-1, 0, N - 10, N + 2] // the picture is all there before the mesh goes
    ;
    // whole trees
    const quad = new THREE.BufferGeometry(); const QP = [], QI = []; for (let i = 0; i <= 6; i++) { QP.push(-.5, i / 6, 0, .5, i / 6, 0); if (i) { const a = i * 2; QI.push(a - 2, a - 1, a, a, a - 1, a + 1); } } quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array(QP), 3)); quad.setIndex(QI);
    data.trees.forEach((t, i) => {
      const prune = t.name.startsWith('spruce') ? 1 : 0; add(t.name, readMesh(bin, data.meshes[t.name]), near, prune);
      const m = mat({ uniforms: { uPrune: { value: prune }, tC: { value: trees.c }, tN: { value: trees.n }, uLod: { value: new THREE.Vector4(N - 20, N - 9, F - 15, F) }, uThin: thin, uCard: { value: new THREE.Vector4(t.w, t.h, t.cols, t.rows) }, uLayer: { value: i }, uGain: { value: GAIN[t.name] ?? 1 } }, vertexShader: treeVertex, fragmentShader: treeFragment, side: THREE.DoubleSide, alphaToCoverage: true });
      this.species[t.name + '~'] = new Species(t.name + '~', quad, m, [N - 20, N - 9, F - 15, F]); this.reflect.push(t.name + '~');
      // the same pictures, turned to the sun, throw the shadows
      this.casters[t.name + '~'] = mat({ uniforms: { tC: { value: trees.c }, uLod: { value: new THREE.Vector4(0, 0, 1, 1) }, uThin: thin, uCard: { value: new THREE.Vector4(t.w, t.h, t.cols, t.rows) }, uLayer: { value: i }, uCast: { value: 1 } }, vertexShader: '#define CAST\n' + treeVertex, fragmentShader: 'uniform sampler2DArray tC; uniform float uLayer; flat in vec4 vCell; in vec2 vUv; void main(){ if(textureLod(tC,vec3(vCell.xy+clamp(vUv,.004,.996)*vCell.zw,uLayer),1.5).a<.42) discard; outColor=vec4(1.); }', side: THREE.DoubleSide });
    });
    // undergrowth
    const reach = q.reach ?? (q.thin > .5 ? .8 : 1), low = [-1, 0, 62 * reach, 78 * reach], mid = [-1, 0, 92 * reach, 112 * reach];
    for (let v = 0; v < 4; v++) for (const g of 'GD') {
      const b = new Build(C); for (let i = 0; i < 6; i++) { const a = i * 2.4 + v, w = up(.7, 1.1), r = up(.05, .34), l = up(-.12, .22); b.card(`grass${g}_${(i + v) % 4}`, [Math.cos(a * 1.7) * r, -.03, Math.sin(a * 1.7) * r], [Math.cos(a) * w, 0, Math.sin(a) * w], [Math.cos(a * 1.7) * l, w * up(.42, .6), Math.sin(a * 1.7) * l], q => [q[0] * .8, 1, q[2] * .8], (k, h) => .10 + h * 1.12); }
      add(`grass${g}${v}`, b.end(), low);
    }
    for (let v = 0; v < 4; v++) { // herbs: crossed clumps
      const b = new Build(C); for (let i = 0; i < 7; i++) { const a = i * 1.9 + v, r = i ? up(.15, .55) : 0, w = up(.9, 1.35), l = r * .35; b.card(`herb${(i + v) % 4}`, [Math.cos(a * 1.3) * r, -.05 - r * .12, Math.sin(a * 1.3) * r], [Math.cos(a) * w, 0, Math.sin(a) * w], [Math.cos(a * 1.3) * l, w * up(.85, 1.05), Math.sin(a * 1.3) * l], q => [q[0] * 1.2, .6 + q[1] * .5, q[2] * 1.2], (k, h) => .16 + h * 1.25); }
      add('herb' + v, b.end(), mid);
    }
    for (let v = 0; v < 3; v++) { // flowering stalks that stand clear of the grass
      const b = new Build(C); for (let i = 0; i < 6; i++) { const a = i * 2.4 + v, r = up(.04, .42), h = up(.75, 1.15), l = up(-.05, .30), x = Math.cos(a * 1.7), z = Math.sin(a * 1.7); b.card('stalk' + (i + v) % 4, [x * r, -.03, z * r], [Math.cos(a) * .40 * h, 0, Math.sin(a) * .40 * h], [x * l, h, z * l], q => [q[0] * .5, 1, q[2] * .5], (k, h) => .30 + h, [x * l * .8, -.10, z * l * .8], 3); }
      add('stalk' + v, b.end(), low);
    }
    for (const [name, card, n, w0, w1] of [['maple', 'maple', 3, .8, 1.1], ['bramble', 'bramble', 5, .6, .95]]) for (let v = 0; v < 2; v++) { const b = new Build(C); for (let i = 0; i < n; i++) { const a = i * 1.25 + v, r = i ? up(.05, .30) : 0, w = up(w0, w1), x = Math.cos(a * 2.1), z = Math.sin(a * 2.1); b.card(card, [x * r, -.05, z * r], [Math.cos(a) * w, 0, Math.sin(a) * w], [x * .35 * w, w * up(.85, 1.15), z * .35 * w], q => [q[0] * 1.1, .7, q[2] * 1.1], (k, h) => .25 + h * 1.05, [x * .2, -.12, z * .2], 3); } add(name + v, b.end(), mid); }
    for (let v = 0; v < 2; v++) { // tall fern banks
      const b = new Build(C); for (let i = 0; i < 6; i++) { const a = i * 2.1 + v, r = i ? up(.2, .6) : 0, w = up(1.2, 1.6); b.card(`fernc_${(i + v) % 2}`, [Math.cos(a) * r, -.1, Math.sin(a) * r], [Math.cos(a * 1.4) * w, 0, Math.sin(a * 1.4) * w], [Math.cos(a) * .3, w * .95, Math.sin(a) * .3], q => [q[0], .9, q[2]], (k, h) => .16 + h * 1.4, [Math.cos(a) * .25, -.1, Math.sin(a) * .25]); }
      add('bank' + v, b.end(), mid);
    }
    for (const c of 'ABCD') add('fern' + c, readMesh(bin, data.meshes['fern' + c]), [-1, 0, 34, 42]);
    const bush = (g, n, v) => { const b = new Build(C), Q = rng(40 + v); for (let i = 0; i < n; i++) { // sprays from a few stems, thick outside, dark inside
      const a = i * 2.4, e = -.12 + 1.45 * ((i + .5) / n) ** 1.1, f = .10 + Q() * .30, o = [Math.cos(a) * f, .10 + .80 * (i / n) * (.7 + .5 * Q()), Math.sin(a) * f], d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], s = .40 + Q() * .42, t = [-Math.sin(a) + (Q() - .5) * 1.6, (Q() - .5) * 2.0, Math.cos(a) + (Q() - .5) * 1.6], tl = Math.hypot(...t);
      b.spray(`beech${g}${i % 4}`, o, d.map(q => q * s), t.map(q => q / tl * s), q => [q[0], q[1] * .8 + .2, q[2]], q => .10 + 1.0 * Math.min(1, Math.hypot(q[0], q[2]) * .9 + Math.max(0, q[1] - .35) * .55)); } return b.end(); };
    for (let v = 0; v < 2; v++) { add('bushG' + v, bush('G', 32, v), mid); } add('bushY0', bush('Y', 28, 5), mid);
    for (let v = 0; v < 2; v++) { const b = new Build(C); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4 + .2; b.card('seed_' + (v ? 1 - i % 2 : i % 2), [0, -.02, 0], [Math.cos(a) * .95, 0, Math.sin(a) * .95], [0, 1.05, 0], q => [q[0] * 1.5, .5, q[2] * 1.5], (k, h) => .5 + .5 * h); } add('seed' + v, b.end(), mid); }
    // limbs that hang from the tall trunks towards the light over the road (+x)
    const limb = (g, v) => { const b = new Build(C), Q = rng(70 + v), L = 3.1; for (let i = 0; i < 17; i++) { const f = .18 + .82 * (i / 16), a = (Q() - .5) * 2.0 * (1.15 - f * .5), o = [f * L, .25 * f - .95 * f * f, Math.sin(v * 3 + f * 4) * .35 * f], e = -.55 + Q() * .75, d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], s = .75 + Q() * .5, t = [-Math.sin(a), (Q() - .5) * 1.3, Math.cos(a)], tl = Math.hypot(...t); b.spray(`beech${g}${(i + v) % 4}`, o, d.map(q => q * s), t.map(q => q / tl * s), q => [q[0] - L * .55, q[1] + .9, q[2]], q => .35 + .55 * Math.min(1, Math.max(0, q[1] + 1.4) * .6 + Math.abs(q[2]) * .35)); } return b.end(); };
    // a fir bough: a sagging arm whose tip lifts, twigs left and right of it, and three to five sprigs on each twig at their own angles
    const fir = v => { const b = new Build(C), Q = rng(90 + v), L = 2.5, arm = f => [f * L, .10 * Math.sin(f * 2.6) - .46 * f ** 1.7 + .20 * f ** 5, .12 * Math.sin(f * 3 + v * 2)], nr = (q, Z) => [Z[0] * .9 + q[0] * .12, Z[1] * .9 + .35, Z[2] * .9 + q[2] * .3], ao = q => .34 + .62 * Math.min(1, Math.abs(q[2]) * .75 + Math.max(0, q[0] - .5) * .32);
      b.spray(`spr${v * 3}t`, [0, -.02, 0], [.80, -.10, 0], [0, .08, .80], q => [q[0] * .2, 1, q[2] * .4], q => ao(q) * .8);
      for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) { const f = .16 + .80 * (i + Q() * .6) / 9, o = arm(f), a = sd * (1.18 - .55 * f + (Q() - .5) * .3), len = (1.05 - .72 * f) * (.75 + Q() * .5), dy = -.30 + Q() * .22; for (let k = 0; k < 3; k++) { const g = (k + .35) / 3, t = a + (Q() - .5) * .9 * (k ? 1 : .4), p = [o[0] + Math.cos(a) * len * g, o[1] + dy * len * g - .10 * g * g, o[2] + Math.sin(a) * len * g], z = (.40 + Q() * .26) * (1 - .22 * g); b.sprig(`sprig${Q() * 4 | 0}`, p, [Math.cos(t) * z, (dy + (Q() - .55) * .45) * z, Math.sin(t) * z], [(Q() - .5) * .7, 1, (Q() - .5) * .7 + sd * .25], nr, ao, .18 + Q() * .3); } }
      for (let k = 0; k < 3; k++) b.sprig(`sprig${k}`, arm(.86), [.42, .02 + .08 * k, (k - 1) * .2], [0, 1, (k - 1) * .3], nr, () => 1, .1); return b.end(); };
    const over = [-1, 0, 118 * reach, 138 * reach]; for (let v = 0; v < 2; v++) { add('limbG' + v, limb('G', v), over); add('limbS' + v, fir(v), over); } add('limbY0', limb('Y', 4), over);
    this._scatter();
    for (const k in this.species) { const m = this.species[k].finish(road.length, F); m.renderOrder = k.endsWith('~') ? 3 : /spruce|beech|sap|young/.test(k) ? 1 : 2; if (k.endsWith('~')) { m.layers.enable(1); const o = new THREE.Mesh(m.geometry, this.casters[k]); o.frustumCulled = false; o.matrixAutoUpdate = false; this.shade.add(o); } this.group.add(m); }
  }

  _scatter() {
    const road = this.road, R = rng(2024), c = {}, H = road.half, L = road.length, P = this.species;
    const put = (name, s, d, o) => { const op = road.open(s, d > 0 ? 1 : -1); road.at(s, c); const x = c.x - c.tz * d, z = c.z + c.tx * d, sg = d > 0 ? -1 : 1, way = Math.atan2(c.tx * sg, -c.tz * sg); P[name].add(s, x, road.ground(s, d, c) - (o.sink || 0), z, o.scale, o.yaw ?? R() * TAU, d * (1 - .82 * op), R(), o.stretch ?? .9 + R() * .25, o.tint ?? 0, (o.light ?? .3 + R() * .4) * (/bushG|youngG/.test(name) ? .74 : /Y/.test(name) ? .66 : 1), way, o.bend ?? 0); return [x, z]; };
    const closed = (s, f, k) => { const w = s / L * f; return noise(w % f, k) * (1 - smooth(f - 1.5, f, w)) + noise(0, k) * smooth(f - 1.5, f, w); }; // noise along the ring
    // trees: a jittered grid, never touching, denser and taller towards the road wall
    const kinds = ['spruceA', 'spruceB', 'spruceC', 'beechA', 'beechB', 'beechY'], grid = new Map(), cell = 3, taken = (x, z, r) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const t of grid.get((Math.floor(x / cell) + i) + ',' + (Math.floor(z / cell) + j)) || []) if (Math.hypot(t[0] - x, t[1] - z) < Math.max(r, t[2])) return true; return false; };
    const mark = (x, z, r) => { const k = Math.floor(x / cell) + ',' + Math.floor(z / cell); grid.has(k) ? grid.get(k).push([x, z, r]) : grid.set(k, [[x, z, r]]); };
    this.trunks = [];
    for (let n = 0, N = Math.round(L * 6.4); n < N; n++) {
      const s = R() * L, sg = R() < .5 ? -1 : 1, u = R(), e = 1.15 + 43 * u ** 1.45, d = sg * (H + e); road.at(s, c); if (Math.abs(c.k) * Math.abs(d) > .82 && c.k * d > 0) continue;
      const x = c.x - c.tz * d, z = c.z + c.tx * d, gap = closed(s, 60, sg * 3 + 9), field = road.open(s, sg), dk = road.dark(s); // glades let light in
      if (field > .25 && e < 27 + 6 * noise(s * .1, 3) && !(e > 9 && R() < .012)) continue;
      if (e < 14 && gap > .80 && dk < .3 && R() < .75) continue;
      const mix = closed(s, 34, sg * 5 + 31), conifer = R() < .18 + .72 * smooth(.38, .64, mix + (e > 12 ? .06 : 0) + dk * .22); let k, r, sc, tint = 0, light = .32 + R() * .36;
      const young = e < 32 && R() < (e < 5 ? .44 : .40);
      if (young) { if (conifer) { k = 'sap' + 'ABC'[R() * 3 | 0]; sc = .40 + R() * (e > 5 ? .95 : .62); r = 1.0 + sc * 1.1; light = .28 + R() * .3; } else { const y = R() < .34; k = y ? 'youngY' : 'youngG'; sc = .45 + R() * (e > 5 ? .85 : .5); r = 1.2 + sc; } if (e < 1.2 + sc * 1.5) continue; }
      else { if (e < 1.7 + (conifer ? 0 : .5)) continue; if (conifer) { k = kinds[R() * 3 | 0]; sc = k === 'spruceA' ? 1.0 + R() * .35 : 1.2 + R() * .45; } else { k = R() < .15 ? 'beechY' : kinds[3 + (R() * 2 | 0)]; sc = 1.15 + R() * .55; } r = 2.0 + R() * 1.1; }
      if (taken(x, z, r) || (e < 5.5 && road.stacks.some(q => q[1] === sg && Math.abs(s - q[0]) < 4))) continue; mark(x, z, r); const o = { scale: sc, tint, light: light * (1 - .22 * dk), stretch: !young && !conifer ? .62 + R() * .24 : .90 + R() * .16, yaw: R() * TAU, sink: .06, bend: young ? .25 + R() * .5 : conifer ? .06 + .40 * R() * R() : .25 + .75 * R() }, st = R; put(k, s, d, o); const E = P[k].list[P[k].list.length - 1]; P[k + '~'].list.push(E); if (young) continue; this.trunks.push({ s, d, e });
      if (e < 13) { // limbs reach for the light over the road
        const lk = k[0] === 's' ? 'limbS' : k === 'beechY' ? 'limbY' : 'limbG', n = 1 + (R() * (e < 7 ? 3.4 : 2.2) | 0); for (let i = 0; i < n; i++) { const h = (lk === 'limbS' ? 5.6 : 4.0) + R() * 1.4 + i * (1.3 + R() * 1.2); road.at(s, c); const w = Math.atan2(c.tx * (sg > 0 ? -1 : 1), -c.tz * (sg > 0 ? -1 : 1)); put(lk + (lk === 'limbY' ? 0 : R() * 2 | 0), s, d, { scale: lk === 'limbS' ? .80 + R() * .55 : .8 + R() * .55, sink: -h, yaw: -w + (R() - .5) * (i ? 3.4 : 1.7), light: light * .82, stretch: .9 + R() * .5 }); }
      }
    }
    // the far side of each field: a hedge of young trees, so the wood behind it is closed
    for (const [sg, a, b] of road.fields) for (let n = 0, N = Math.round((b - a + 60) * 1.3); n < N; n++) {
      const s = a - 30 + R() * (b - a + 60), e = 25 + 20 * R(), k = R() < .5 ? 'sap' + 'ABC'[R() * 3 | 0] : R() < .3 ? 'youngY' : 'youngG', sc = .40 + R() * .75, d = sg * (H + e); road.at(s, c); if (Math.abs(c.k) * Math.abs(d) > .82 && c.k * d > 0) continue; const x = c.x - c.tz * d, z = c.z + c.tx * d; if (taken(x, z, 1.3)) continue; mark(x, z, 1.3); put(k, s, d, { scale: sc, light: .25 + R() * .3, bend: .4, sink: .15, stretch: .8 + R() * .3 }); P[k + '~'].list.push(P[k].list[P[k].list.length - 1]);
    }
    // undergrowth: patches of one kind that change along the road and up the bank
    for (let n = 0, N = Math.round(L * 52); n < N; n++) { // grass verge
      const s = R() * L, sg = R() < .5 ? -1 : 1, e = -.10 + 7.7 * R() ** 1.9, d = sg * (H + e), v = closed(s, 90, sg + 5) + (noise(s * .5, d) - .5) * .5, dry = v > .60 && R() < .8;
      const small = .50 + .62 * smooth(.1, 1.5, e), clump = noise(s * .7, sg * 3 + e * .6), bare = noise(s * .23, sg * 11); if (e < 1.6 && (clump < .34 || bare > .74) && R() < .85) continue; put('grass' + (dry ? 'D' : 'G') + (R() * 4 | 0), s, d, { scale: (.42 + R() * .55 + .75 * clump * R()) * small * (dry ? 1.25 : 1), tint: dry ? .08 + R() * .22 : R() * .10, light: .3 + R() * .45, stretch: .75 + R() * .55 });
    }
    for (let n = 0, N = Math.round(L * 15); n < N; n++) { // stalks in loose drifts, a few alone
      const s = R() * L, sg = R() < .5 ? -1 : 1, e = .18 + 5.2 * R() ** 1.6, d = sg * (H + e), q = noise(s * .28, sg * 9 + e * .4) * .6 + noise(s * .9, d) * .4; if (q < .56 && R() < .95) continue; put('stalk' + (R() * 3 | 0), s, d, { scale: .55 + R() * R() * .85, tint: .10 + R() * .35, light: .18 + R() * .42, stretch: .8 + R() * .5 });
    }
    for (let n = 0, N = Math.round(L * 2.6); n < N; n++) { // bramble and bilberry over the edge of the bank, a yellow maple shoot now and then
      const s = R() * L, sg = R() < .5 ? -1 : 1, e = .9 + 8 * R() ** 1.5, d = sg * (H + e), q = closed(s, 52, sg * 4 + 20); if (road.open(s, sg) > .3 && e > 2.4) continue; if (R() < .16) put('maple' + (R() * 2 | 0), s, d, { scale: .7 + R() * 1.1, light: .55 + R() * .45, tint: R() * .12, stretch: .9 + R() * .4 }); else if (q > .45) put('bramble' + (R() * 2 | 0), s, d, { scale: .5 + R() * .7, light: .25 + R() * .45, tint: R() * .35, stretch: .6 + R() * .4 });
    }
    for (const [sg, a, b] of road.fields) for (let n = 0, N = Math.round((b - a + 16) * 46); n < N; n++) { // meadow behind the fence
      const s = a - 8 + R() * (b - a + 16), e = 1.2 + 30 * R() ** 1.25, d = sg * (H + e), dry = closed(s, 300, sg + 25) * .5 + noise(s * .3, d * .3) * .5 > .47; if (road.open(s, sg) < .3) continue; put('grass' + (dry ? 'D' : 'G') + (R() * 4 | 0), s, d, { scale: (1.0 + R() * .9) * (dry ? 1.15 : 1), tint: dry ? .2 + R() * .3 : R() * .12, light: .30 + R() * .35, stretch: .8 + R() * .5 });
    }
    for (let n = 0, N = Math.round(L * 34); n < N; n++) {
      const s = R() * L, sg = R() < .5 ? -1 : 1, e = .70 + 25 * R() ** 1.55, field = road.open(s, sg), d = sg * (H + e), pile = road.stacks.some(q => q[1] === sg && Math.abs(s - q[0]) < 3.2), a = closed(s, 70, sg * 2 + 50), b = noise(s * .22 + 9, e * .3 + sg * 40), q = a * .6 + b * .4 + field * .10, w = R(); if (e < 2.7 && road.posts.some(q => q[1] === sg && s > q[0] - 5.5 && s < q[0] + 1.2)) continue; if (field > .3 && e > 1.1 && e < 2.5 && R() < .7) continue; if (pile && e > 1 && e < 4.2) continue; if (field > .3 && e > 2.6 && R() < .90) continue; if (closed(s, 44, sg + 80) > .86 && e > 2.5 && R() < .8) continue;
      const grow = (.66 + .34 * smooth(.6, 3.0, e)) * (1 + .55 * smooth(4, 13, e));
      if (q > .60) { // bracken gone brown
        const k = R() < .5 ? 'bank' + (R() * 2 | 0) : 'fern' + 'BC'[R() * 2 | 0]; put(k, s, d, { scale: (k[0] === 'b' ? .75 + R() * .55 : 1.25 + R() * .7) * grow, tint: .70 + R() * .30, light: .50 + R() * .5, stretch: .9 + R() * .4 });
      } else if (q > .47) put(w < .45 ? 'fern' + 'ABCD'[R() * 4 | 0] : w < .7 ? 'bank' + (R() * 2 | 0) : 'herb' + (R() * 4 | 0), s, d, { scale: (.8 + R() * .7) * grow, tint: R() < .2 ? R() * .6 : R() * .12, light: .25 + R() * .4, stretch: .85 + R() * .4 });
      else if (q > .30) put(w < .56 ? 'herb' + (R() * 4 | 0) : w < .74 ? 'bushG' + (R() * 2 | 0) : w < .82 ? 'bushY0' : 'fern' + 'ABCD'[R() * 4 | 0], s, d, { scale: (.65 + R() * .6) * grow, light: .22 + R() * .4, tint: R() * .12 });
      else put(w < .26 ? 'bushG' + (R() * 2 | 0) : w < .30 ? 'bushY0' : w < .50 ? 'seed' + (R() * 2 | 0) : 'herb' + (R() * 4 | 0), s, d, { scale: (.55 + R() * R() * 1.15) * grow, light: .12 + R() * .5, tint: R() * .1 });
    }
    // the slopes behind the first rows, for whoever leaves the road: fern, bush and young trees where there was bare earth. A dice of its own, so nothing nearer moves
    const Q = rng(4711); for (let n = 0, N = Math.round(L * 11); n < N; n++) {
      const s = Q() * L, sg = Q() < .5 ? -1 : 1, e = 12 + 33 * Q() ** .85, d = sg * (H + e), w = Q(), big = Q(), light = .25 + Q() * .4, tint = Q(); if (road.open(s, sg) > .2 && e < 27) continue; road.at(s, c); if (Math.abs(c.k) * Math.abs(d) > .82 && c.k * d > 0) continue;
      const brown = closed(s, 70, sg * 2 + 50) * .6 + noise(s * .22 + 9, e * .3 + sg * 40) * .4 > .52;
      if (w < .07) { const k = big < .6 ? 'sap' + 'ABC'[big * 5 | 0] : big < .75 ? 'youngY' : 'youngG', sc = .5 + tint * .9, x = c.x - c.tz * d, z = c.z + c.tx * d; if (taken(x, z, 1 + sc)) continue; mark(x, z, 1 + sc); put(k, s, d, { scale: sc, light, bend: .4, sink: .1 }); P[k + '~'].list.push(P[k].list[P[k].list.length - 1]); }
      else if (w < .60) put(brown || big < .3 ? 'bank' + (big * 9.9 & 1) : 'bushG' + (big * 9.9 & 1), s, d, { scale: 1.0 + big * .9, light, tint: brown ? .65 + tint * .35 : tint * .2 });
      else put(brown ? 'bank' + (big * 9.9 & 1) : 'herb' + (big * 4 | 0), s, d, { scale: .9 + big * .9, light, tint: brown ? .7 + tint * .3 : tint * .15 });
    }
  }
  /** s: where the rider is. Refills the instance buffers every few metres. */
  update(s) { if (Math.abs(s - this._at) < 3) return; this._at = s; for (const k in this.species) this.species[k].update(s, this.road.length); }
}
