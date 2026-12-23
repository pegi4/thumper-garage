// Picture chain: forest (multisampled) -> contact shading -> motion blur from depth -> glow and light shafts,
// then the bike on top, sharp, and finally rain on the visor, grade and grain.
import * as THREE from 'three';
import { rng } from './path.js';
import { U } from './shade.js';
const VS = 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const HEAD = `precision highp float; in vec2 vUv; layout(location=0) out highp vec4 o;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
`;
const pass = (uniforms, fs, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VS, fragmentShader: HEAD + fs, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...o });
const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.world = rt({ depthBuffer: true, samples: q.msaa, depthTexture: depth }); this.bike = rt({ depthBuffer: true, samples: q.msaaBike, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.aoB = rt({ type: THREE.UnsignedByteType, format: THREE.RedFormat }); this.aoB2 = rt({ type: THREE.UnsignedByteType, format: THREE.RedFormat }); this.ao = rt({ type: THREE.UnsignedByteType, format: THREE.RedFormat }); this.ao2 = rt({ type: THREE.UnsignedByteType, format: THREE.RedFormat }); this.blur = rt();
    this.glow = rt({ generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.shaft = rt(); this.vol = rt(); this.vol2 = rt(); this.drops = rt({ type: THREE.UnsignedByteType });
    this.prev = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.size = new THREE.Vector2();
    const V = v => ({ value: v }), T = this.world.texture;
    this.mAO = pass({ tD: V(depth), uInv: V(new THREE.Matrix4()), uPx: V(new THREE.Vector2()), uP: V(new THREE.Vector2()), uR: V(new THREE.Vector4(.75, 75, 1.75, .12)) }, `uniform sampler2D tD; uniform mat4 uInv; uniform vec2 uPx,uP; uniform vec4 uR;
      vec3 at(vec2 u){ vec4 p=uInv*vec4(vec3(u,textureLod(tD,u,0.).r)*2.-1.,1.); return p.xyz/p.w; }
      void main(){ vec3 p=at(vUv); if(-p.z>uR.y){o=vec4(1.);return;} vec2 e=uPx; vec3 a=at(vUv+vec2(e.x,0.))-p,b=p-at(vUv-vec2(e.x,0.)),c=at(vUv+vec2(0.,e.y))-p,d=p-at(vUv-vec2(0.,e.y)); vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
        float R=uR.x, r0=ign(gl_FragCoord.xy)*6.283, s=0.; vec2 rad=R*uP/max(.2,-p.z)*.5; rad=min(rad,vec2(uR.w)); for(int i=0;i<${Math.max(1, q.ao)};i++){ float f=(float(i)+.5)/${Math.max(1, q.ao)}.; float t=r0+float(i)*2.4; vec3 v=at(vUv+vec2(cos(t),sin(t))*rad*sqrt(f)*f)-p; float l=dot(v,v)+1e-4; s+=max(0.,dot(v,n)-.0024*-p.z-.016*R)*inversesqrt(l)*smoothstep(R*R*2.2,0.,l); }
        o=vec4(clamp(1.-s*uR.z/${Math.max(1, q.ao)}.,0.,1.)); }`);
    this.mAOb = pass({ tA: V(this.ao.texture), uPx: V(new THREE.Vector2()) }, `uniform sampler2D tA; uniform vec2 uPx; void main(){ float s=0.; for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++) s+=textureLod(tA,vUv+(vec2(x,y)-.5)*uPx,0.).r; o=vec4(s/16.); }`);
    this.mBlur = pass({ tC: V(T), tD: V(depth), tA: V(this.ao2.texture), uInv: V(this.inv), uPrev: V(this.prev), uAsp: V(1), uMax: V(.085), uEye: V(new THREE.Vector3()), uJ: V(0), uAmt: V(1) }, `uniform sampler2D tC,tD,tA; uniform mat4 uInv,uPrev; uniform float uAsp,uMax,uJ,uAmt; uniform vec3 uEye;
      vec4 cs(vec2 u){ return textureLod(tC,u,0.); }
      vec2 vel(vec2 u,out vec3 w){ vec4 p=uInv*vec4(vec3(u,textureLod(tD,u,0.).r)*2.-1.,1.); w=p.xyz/p.w; vec4 q=uPrev*vec4(w,1.); vec2 v=u-(q.xy/q.w*.5+.5); if(q.w<.05) v=normalize(u-.5)*uMax; return v*uAmt; }
      void main(){ vec3 w,w2; vec2 v=vel(vUv,w);
        float j=ign(gl_FragCoord.xy+uJ*5.588)-.5;
        #if ${q.blur} > 0
        // let a faster neighbour smear over the edge of a slower surface
        vec2 v2=vel(clamp(vUv+v*(j),.001,.999),w2); if(dot(v2,v2)>dot(v,v)) v=mix(v,v2,.6);
        float l=length(v*vec2(1.,1./uAsp)); v*=min(1.,uMax/max(l,1e-5));
        vec3 s=vec3(0.); float n=0.; for(int i=0;i<${q.blur};i++){ float t=(float(i)+.5+j)/${q.blur}.-.5; vec2 u=vUv+v*t; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) continue; s+=min(cs(u).rgb,vec3(4.)); n+=1.; } vec3 c=n>0.?s/n:cs(vUv).rgb;
        #else
        vec3 c=cs(vUv).rgb;
        #endif
        float d=length(w-uEye), a=${q.ao > 1 ? 'mix(1.,textureLod(tA,vUv,0.).r,exp(-d*.022))' : '1.-.10*exp(-d*.05)'}; o=vec4(c*a,1.); }`);
    this.mGlow = pass({ tC: V(this.blur.texture), uPx: V(new THREE.Vector2()) }, `uniform sampler2D tC; uniform vec2 uPx; void main(){ vec3 c=(texture(tC,vUv+uPx*vec2(-1,-1)).rgb+texture(tC,vUv+uPx*vec2(1,-1)).rgb+texture(tC,vUv+uPx*vec2(-1,1)).rgb+texture(tC,vUv+uPx).rgb)*.25; float l=dot(c,vec3(.3,.6,.1)); o=vec4(c*smoothstep(.30,1.0,l),1.); }`);
    this.mShaft = pass({ tC: V(this.glow.texture), uSun: V(new THREE.Vector2()), uAsp: V(1) }, `uniform sampler2D tC; uniform vec2 uSun; uniform float uAsp; void main(){ vec2 d=(uSun-vUv)*.85; float j=ign(gl_FragCoord.xy); vec3 s=vec3(0.); float w=1.,n=0.; for(int i=0;i<18;i++){ vec2 u=vUv+d*(float(i)+j)/18.; if(u.y<1.&&u.x>0.&&u.x<1.) s+=textureLod(tC,u,1.5).rgb*w; n+=w; w*=.93; } o=vec4(s/n,1.); }`);
    // sunbeams: walk along the view through the shadow map of the trees and gather lit mist
    this.mVol = pass({ tD: V(depth), uInv: V(this.inv), uEye: V(new THREE.Vector3()), uJ: V(0), uSunL: U.uSunL, uSunC: U.uSunC, uShM: U.uShM, uShTex: U.uShTex, uRoadY: U.uRoadY }, `uniform sampler2D tD; uniform highp sampler2D uShTex; uniform mat4 uInv,uShM; uniform vec3 uEye,uSunL,uSunC; uniform float uJ,uRoadY;
      void main(){ vec4 p=uInv*vec4(vec3(vUv,textureLod(tD,vUv,0.).r)*2.-1.,1.); vec3 w=p.xyz/p.w-uEye; float L=length(w); vec3 v=w/L; L=min(L,78.); const int N=${q.vol ?? 26}; float j=ign(gl_FragCoord.xy+uJ*5.588),s=0.,pt=0.; for(int i=0;i<N;i++){ float f=(float(i)+j)/float(N); f=f*(.35+.65*f); float t=f*L; vec3 x=uEye+v*t,q=(uShM*vec4(x,1.)).xyz*.5+.5; float lit=max(abs(q.x-.5),abs(q.y-.5))>.495?.5:step(q.z-.0009,textureLod(uShTex,q.xy,0.).r); s+=lit*(t-pt)*exp(-t*.016-max(0.,x.y-uRoadY)*.045); pt=t; }
        float c=max(0.,dot(v,uSunL)); float ph=.20+1.1*pow(c,6.)+1.8*pow(c,30.); o=vec4(uSunC*s*ph*.0030,1.); }`);
    this.mVolB = pass({ tA: V(this.vol.texture), uPx: V(new THREE.Vector2()) }, `uniform sampler2D tA; uniform vec2 uPx; void main(){ vec3 s=vec3(0.); for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++) s+=textureLod(tA,vUv+(vec2(x,y)-.5)*uPx,0.).rgb; o=vec4(s/16.,1.); }`);
    // the eye's own exposure: one pixel, the mean brightness of the forest in the middle of the picture, followed slowly
    this.meter = [rt(), rt()].map((t) => (t.setSize(1, 1), t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter, t)); this.mMeter = pass({ tC: V(this.blur.texture), tO: V(null), uK: V(1) }, `uniform sampler2D tC,tO; uniform float uK; void main(){ float s=0.; for(int y=0;y<6;y++)for(int x=0;x<8;x++) s+=log(.004+dot(min(textureLod(tC,vec2((float(x)+.5)/8.,.12+.76*(float(y)+.5)/6.),0.).rgb,vec3(2.)),vec3(.3,.6,.1))); s=exp(s/48.); o=vec4(uK>=1.?s:mix(texelFetch(tO,ivec2(0),0).r,s,uK)); }`); this.lift = new THREE.Vector2(0, 1); this.meterK = 1;
    this.mOut = pass({ tM: V(null), uLift: V(this.lift), tV: V(this.vol2.texture), uMood: V(0), tB: V(this.blur.texture), tK: V(this.bike.texture), tG: V(this.glow.texture), tS: V(this.shaft.texture), tR: V(this.drops.texture), tAK: V(this.aoB2.texture), uTime: V(0), uExp: V(1.16), uAsp: V(1), uMode: V(0), uBikeOn: V(1), uFar: V(new THREE.Vector4()), tDW: V(depth), tDK: V(this.bike.depthTexture), uRes: V(new THREE.Vector2()) }, `uniform sampler2D tB,tK,tG,tS,tR,tAK,tV,tM; uniform vec2 uLift; uniform float uMood,uTime,uExp,uAsp,uMode,uBikeOn; uniform vec2 uRes; uniform vec4 uFar; uniform highp sampler2D tDW,tDK;
      float away(sampler2D t,vec2 u,vec2 nf){ float z=textureLod(t,u,0.).r*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); }
      float lift(){ return clamp(uLift.x/max(texelFetch(tM,ivec2(0),0).r,1e-4),1.,uLift.y); }
      vec3 scene(vec2 u){ vec3 c=textureLod(tB,u,0.).rgb; vec4 k=textureLod(tK,u,0.)*uBikeOn; k.rgb*=inversesqrt(lift()); if(uFar.x>0.&&k.a>.01) k*=smoothstep(-.03,.03,away(tDW,u,uFar.xy)-away(tDK,u,uFar.zw)); /* lying in the wood the machine is behind the fern in front of it; from the saddle nothing is */ ${q.ao > 1 ? 'k.rgb*=mix(1.,textureLod(tAK,u,0.).r,.92);' : 'k.rgb*=.90;'} if(uMood>.5) c+=textureLod(tV,u,0.).rgb; return c*(1.-k.a)+k.rgb; }
      vec3 film(vec3 x){ // soft shoulder, slightly lifted toe
        x*=uExp*lift(); if(uMood>.5){ float h=max(x.r,max(x.g,x.b)); x*=(min(h,.75)+1.05*(1.-exp(-max(0.,h-.75)/1.05)))/max(h,1e-4); } vec3 a=x*(2.35*x+.055); vec3 b=x*(2.18*x+.74)+.135; return clamp(a/b,0.,1.); }
      void main(){
        vec4 d=textureLod(tR,vUv,0.); vec2 n=d.w>.01?d.xy/d.w*2.-1.:vec2(0.); vec2 u=vUv+n*vec2(1.,uAsp)*.10*d.z;
        vec2 q=vUv-.5; float r2=dot(q*vec2(1.,.8),q*vec2(1.,.8));
        vec3 c=scene(u); vec2 ab=q*r2*.0045; c.r=mix(c.r,scene(u+ab).r,.8); c.b=mix(c.b,scene(u-ab).b,.8);
        // a drop is a small lens: bright sky at its foot, dark rim above
        c=mix(c,c*(.46+.80*smoothstep(.45,-.6,n.y))+mix(vec3(.46,.53,.55),vec3(.62,.52,.34),uMood)*smoothstep(.25,.95,-n.y)*1.15,d.z);
        vec3 g=textureLod(tG,vUv,1.).rgb*.30+textureLod(tG,vUv,2.6).rgb*.32+textureLod(tG,vUv,4.2).rgb*.38; float ka=textureLod(tK,vUv,0.).a*uBikeOn; c+=g*.075*(1.-ka*.6)+textureLod(tS,vUv,0.).rgb*mix(.14,.06,uMood)*(1.-ka*.75);
        c*=1.-r2*.95;
        c=film(c); float l=dot(c,vec3(.27,.62,.11)); c=mix(vec3(l),c,mix(.90,1.02,uMood)); c=mix(c*mix(vec3(.93,1.0,1.035),vec3(.92,.985,1.07),uMood),c*mix(vec3(1.02,1.0,.965),vec3(1.035,1.0,.93),uMood),smoothstep(.15,.7,l));
        c=mix(c,smoothstep(0.,1.,c),.18);
        c=mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c));
        float gr=(h21(gl_FragCoord.xy+fract(uTime*7.3)*311.)-.5); c+=gr*.020*(1.-l*.6); o=vec4(c,1.); }`);
    this._visor();
  }
  /** Rain on the visor: a few hundred drops, some of them creeping outwards with the wind. */
  _visor() {
    const n = this.nDrops = 520, R = this.R = rng(99), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
    this.dA = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.dB = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('iA', this.dA); g.setAttribute('iB', this.dB); g.instanceCount = n;
    this.D = Array.from({ length: n }, (_, i) => this._drop({}, i, R() * 20));
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { uAsp: { value: 1 } },
      vertexShader: `in vec4 iA,iB; uniform float uAsp; out vec2 q; out vec4 k; void main(){ q=position.xy; float c=iB.x,s=iB.y; vec2 p=vec2(position.x*iA.z,position.y*iA.w); p=vec2(p.x*c-p.y*s,p.x*s+p.y*c); k=vec4(c,s,iB.z,iB.w); gl_Position=vec4(iA.xy+p*vec2(1./uAsp,1.),0.,1.); }`,
      fragmentShader: `precision highp float; in vec2 q; in vec4 k; out vec4 o; void main(){ vec2 p=q; p.x*=1.+.55*k.w*p.y; p.y+=.18*sin(p.x*3.+k.w*40.)*k.w; float a=atan(p.y,p.x); float r=length(p)*(1.+.16*sin(a*2.+k.w*9.)+.11*sin(a*3.+k.w*23.)+.06*sin(a*5.+k.w*51.)); if(r>1.) discard; float e=smoothstep(1.,.80,r); vec2 n=p*(.35+.65*r); n=vec2(n.x*k.x-n.y*k.y,n.x*k.y+n.y*k.x); float al=e*k.z; o=vec4((n*.5+.5)*al,al,al); }` });
    this.dropScene = new THREE.Scene(); const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.dropScene.add(o); this.dropMat = m; this.dropGeo = g;
  }
  _drop(d, i, age = 0) {
    const R = this.R, C = this.clumps || (this.clumps = Array.from({ length: 34 }, () => [R() * 2 - 1, R() * 2 - 1, .05 + R() * .22])); const g = () => (R() + R() + R() - 1.5) * 1.3, c = C[R() * 34 | 0];
    if (R() < .55) { d.x = c[0] + g() * c[2]; d.y = c[1] + g() * c[2] * 1.4; } else { d.x = R() * 2 - 1; d.y = R() * 2 - 1; }
    const k = R(), streak = R() < .13, big = k > .955; d.r = big ? .0085 + R() * .0060 : .0024 + .0068 * k ** 3.2 + R() * .0014; d.st = streak ? 4 + R() * 7 : 1 + R() * .7; if (streak) d.r = .0024 + R() * .0018;
    d.go = big ? .012 + R() * .035 : streak ? .010 + R() * .03 : 0; d.life = 2.5 + R() * (streak ? 3 : big ? 6 : 15); d.t = Math.min(age, d.life * .95); d.k = R(); d.a = streak ? (R() - .5) * .5 : (R() - .5) * 2.4; return d;
  }
  updateVisor(dt, speed, lean) {
    // the eye follows slow things: below about 50 km/h the verge stays readable, the smear grows with speed
    const t = Math.min(1, Math.max(0, (speed - 7) / 19)), g = t * t * (3 - 2 * t); this.mBlur.uniforms.uAmt.value = .22 + .74 * g; this.mBlur.uniforms.uMax.value = .022 + .060 * g; void lean;
    for (let i = 0; i < this.nDrops; i++) {
      const d = this.D[i]; d.t += dt; if (d.t > d.life || Math.abs(d.x) > 1.08 || d.y < -1.1 || d.y > 1.1) this._drop(d, i);
      const l = Math.hypot(d.x, d.y + .25) + .05, ux = d.x / l, uy = (d.y + .25) / l; const jerk = Math.max(0, Math.sin(d.t * 2.3 + d.k * 30)) ** 3; d.x += ux * d.go * jerk * dt * speed * .10; d.y += (uy * d.go * jerk * speed * .10 - d.go * .5) * dt;
      const ang = Math.atan2(uy, ux) + d.a, stretch = d.st * (1 + d.go * jerk * 30), f = Math.min(1, d.t * 6) * Math.min(1, (d.life - d.t) * 2); this.dA.array.set([d.x, d.y, d.r * stretch, d.r], i * 4); this.dB.array.set([Math.cos(ang), Math.sin(ang), f * (.75 + .25 * d.k), d.k], i * 4);
    }
    this.dA.needsUpdate = this.dB.needsUpdate = true;
  }
  setSize(w, h) {
    this.size.set(w, h); const f = (t, k) => t.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); f(this.world, 1); f(this.bike, 1); f(this.blur, 1); f(this.ao, .5); f(this.ao2, .5); f(this.aoB, .5); f(this.aoB2, .5); f(this.glow, .25); f(this.shaft, .25); f(this.vol, .3); f(this.vol2, .3); this.mVolB.uniforms.uPx.value.set(1 / (w * .3), 1 / (h * .3)); f(this.drops, 1);
    this.mAO.uniforms.uPx.value.set(1 / w, 1 / h); this.mAOb.uniforms.uPx.value.set(2 / w, 2 / h); this.mGlow.uniforms.uPx.value.set(1 / w, 1 / h); for (const m of [this.mBlur, this.mShaft, this.mOut]) m.uniforms.uAsp.value = w / h; this.dropMat.uniforms.uAsp.value = w / h; this.mOut.uniforms.uRes.value.set(w, h);
  }
  run(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  /** After world and bike have been drawn into their targets. shutterVP: view-projection when the shutter opened. */
  finish(cam, bcam, shutterVP, gap, time, out = null) {
    const r = this.r; r.autoClear = false; this.inv.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert(); this.prev.copy(shutterVP); this.mBlur.uniforms.uEye.value.copy(cam.position); this.mBlur.uniforms.uJ.value = (time * 60) % 16;
    if (this.q.ao > 1) { this.mAO.uniforms.uInv.value.copy(cam.projectionMatrixInverse); this.mAO.uniforms.uP.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]); const A = this.mAO.uniforms, B = this.mAOb.uniforms; A.tD.value = this.world.depthTexture; A.uR.value.set(.75, 75, 1.75, .12); this.run(this.mAO, this.ao); B.tA.value = this.ao.texture; this.run(this.mAOb, this.ao2);
      A.tD.value = this.bike.depthTexture; A.uInv.value.copy(bcam.projectionMatrixInverse); A.uP.value.set(bcam.projectionMatrix.elements[0], bcam.projectionMatrix.elements[5]); A.uR.value.set(.085, 5, 2.3, .09); this.run(this.mAO, this.aoB); B.tA.value = this.aoB.texture; this.run(this.mAOb, this.aoB2); }
    this.run(this.mBlur, this.blur); this.run(this.mGlow, this.glow);
    this.mMeter.uniforms.tO.value = this.meter[0].texture; this.mMeter.uniforms.uK.value = this.meterK; this.run(this.mMeter, this.meter[1]); this.meter.reverse(); this.mOut.uniforms.tM.value = this.meter[0].texture; this.down ? this.mOut.uniforms.uFar.value.set(cam.near, cam.far, bcam.near, bcam.far) : this.mOut.uniforms.uFar.value.set(0, 1, 0, 1);
    const p = gap.clone().multiplyScalar(200).add(cam.position).project(cam); this.mShaft.uniforms.uSun.value.set(p.x * .5 + .5, p.y * .5 + .5); this.run(this.mShaft, this.shaft);
    this.mOut.uniforms.uMood.value = this.mood === 2 ? 1 : 0; this.mOut.uniforms.uExp.value = (this.mood === 2 ? 1.05 : 1.16); if (this.mood === 2) { this.mVol.uniforms.uEye.value.copy(cam.position); this.mVol.uniforms.uJ.value = (time * 60) % 16; this.run(this.mVol, this.vol); this.run(this.mVolB, this.vol2); }
    r.setRenderTarget(this.drops); r.setClearColor(0, 0); r.clear(); r.render(this.dropScene, this.cam);
    this.mOut.uniforms.uTime.value = time; this.run(this.mOut, out); r.autoClear = true;
  }
}
