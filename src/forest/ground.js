// Ground and tarmac: strip meshes along the road, blended from photo-scanned CC0 textures. The tarmac is wet:
// puddles in the wheel tracks and along the edge, repaired patches, leaves, and a planar reflection of the forest.
import * as THREE from 'three';
import { mat } from './shade.js';

const CHUNK = 60;
export class Ground {
  constructor(road, tex, reflection) {
    this.group = new THREE.Group(); this.road = road;
    const land = this.land = mat({ uniforms: { tC: { value: tex.c }, tN: { value: tex.n }, uHalf: { value: road.half }, uBike: this.bike = { value: new THREE.Vector4(0, 0, 1, 0) }, uLie: this.lie = { value: 0 } }, vertexShader: /* glsl */`
      in vec3 sd; out vec3 vP; out vec3 vN; out vec2 vS; out float vO;
      void main(){ vP=position; vN=normal; vS=sd.xy; vO=sd.z; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: /* glsl */`
      uniform sampler2DArray tC,tN; uniform float uHalf,uLie; uniform vec4 uBike; in vec3 vP; in vec3 vN; in vec2 vS; in float vO;
      void main(){
        float e=abs(vS.y)-uHalf, d=length(vP-uEye); vec2 p=vP.xz;
        float a=fbm(p*.21), b=vn(p*.9+9.), m=fbm(p*.07+30.);
        // litter under the trees, moss and thin grass near the road, mud along the tarmac
        float wLit=smoothstep(1.2,4.5,e+a*3.-m*2.), wMud=smoothstep(1.1,.15,e+b*.7-.25), wDry=smoothstep(.52,.72,m)*.8;
        vec4 L=texture(tN,vec3(p*.46,2.)), G=texture(tN,vec3(p*.52+.3,3.)), D=texture(tN,vec3(p*.40+.6,4.)), S=texture(tN,vec3(p*.62,5.));
        vec3 c=mix(texture(tC,vec3(p*.52+.3,3.)).rgb*vec3(.55,.66,.40),texture(tC,vec3(p*.46,2.)).rgb*vec3(.50,.43,.35),smoothstep(-.12,.12,wLit-.5+(L.b-G.b)*.5));
        c=mix(c,texture(tC,vec3(p*.40+.6,4.)).rgb*vec3(.42,.39,.33),wDry);
        vec3 n3=mix(mix(G.rgb,L.rgb,wLit),D.rgb,wDry); vec3 mud=vec3(.050,.040,.029)*(.6+b); c=mix(c,mud,wMud*.85);
        float lv=S.b*step(.35,b+.25*a); c=mix(c,texture(tC,vec3(p*.62,5.)).rgb*vec3(.34,.30,.25),lv*wMud);
        vec2 t=(n3.xy*2.-1.)*1.3; vec3 n=normalize(normalize(vN)+vec3(t.x,0.,-t.y));
        float wet=wMud*(.35+.65*smoothstep(.45,.7,a)); c*=mix(.66,.42,wet); c*=mix(vec3(1.),vec3(.62,.56,.50)*(.55+.9*fbm(p*2.3)),(1.-wMud)*(1.-vO*.6)); // what shows between the plants is wet earth, moss and stalks, not lawn // rain darkens it
        float occ=mix(1.,.45+n3.b*.9,.8);
        float de=vS.y*(1.-.8*vO), vis=skyShare(de,0.);
        vec3 E=daylight(n,vec2(0.),de,vis)*occ; if(uSunC.r>0.) E+=uSunC*max(0.,dot(n,uSunL))*sunAt(vP,3.)*mix(.4,1.,occ); if(uLie>0.){ vec2 b=vP.xz-uBike.xy, f=uBike.zw, l=(vec2(dot(b,f),dot(b,vec2(-f.y,f.x)))-vec2(.7,0.))/vec2(1.05,.70); E*=1.-.80*uLie*exp(-dot(l,l)*1.5); } vec3 col=c*E;
        vec3 v=normalize(uEye-vP); float f=pow(1.-max(0.,dot(n,v)),5.);
        col+=mistLight(reflect(-v,n))*(.02+.3*f)*mix(.12,.8,wet)*vis;
        outColor=vec4(addMist(col,vP),1.);
      }` });
    const tar = this.tar = mat({ uniforms: { tC: { value: tex.c }, tN: { value: tex.n }, uHalf: { value: road.half }, tR: reflection.texture, uR: reflection.matrix, uROn: reflection.on, uBike: this.bike, uLie: this.lie, uSharp: this.sharp = { value: 1 }, uMarks: this.marks = { value: new THREE.Vector4(0, 0, 0, 0) } }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, vertexShader: /* glsl */`
      in vec3 sd; out vec3 vP; out vec3 vN; out vec2 vS;
      void main(){ vP=position; vN=normal; vS=sd.xy; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: /* glsl */`
      uniform sampler2DArray tC,tN; uniform sampler2D tR; uniform mat4 uR; uniform float uHalf,uROn,uSharp,uLie; uniform vec4 uBike,uMarks; in vec3 vP; in vec3 vN; in vec2 vS;
      vec3 mirror(vec2 uv,float lod){ return textureLod(tR,uv,lod).rgb; }
      void main(){
        float s=vS.x,d=vS.y,e=uHalf-abs(d); vec2 p=vec2(s,d);
        float wob=(vn(vec2(s*1.3,sign(d)*5.))-.5)*.34+(vn(vec2(s*6.,sign(d)*9.))-.5)*.12; e+=wob; if(e<0.) discard;
        vec3 q=uEye-vP; float dist=length(q); vec3 v=q/dist;
        // tarmac: two scans over each other so no repeat shows, wheel tracks polished and darker
        float m=fbm(p*vec2(.12,.45)+3.), m2=vn(p*vec2(.045,.3)+50.), tr=exp(-pow((abs(d)-.95)/.42,2.));
        vec3 A=texture(tC,vec3(p*.42,0.)).rgb, B=texture(tC,vec3(p.yx*.31+.4,1.)).rgb; vec4 nA=texture(tN,vec3(p*.42,0.)), nB=texture(tN,vec3(p.yx*.31+.4,1.));
        float k=smoothstep(.35,.65,m); vec3 c=mix(A*.80,B*.46,k); vec3 nn=mix(nA.rgb,nB.rgb,k); c*=mix(.82,1.18,m2);
        // repairs: hand-laid patches with crumbled outlines, a little darker and finer; what is left of the tar shows as thin broken lines
        vec2 pw=p+vec2(vn(p*1.3+5.)-.5,vn(p*1.7+15.)-.5)*vec2(.9,.34)+vec2(vn(p*5.+25.)-.5,vn(p*6.+35.)-.5)*.12;
        vec2 cell=vec2(floor(s/13.),0.); float r1=h21(cell+3.), r2=h21(cell+17.), r3=h21(cell+31.);
        vec2 pc=vec2(pw.x-(cell.x+.5)*13.-(r2-.5)*4.,pw.y-sign(r3-.5)*(.5+r3*.8)), ph=vec2(.7+r2*2.2,.35+fract(r3*7.)*.5); vec2 pd=abs(pc)-ph; float box=length(max(pd,0.))+min(max(pd.x,pd.y),0.)-.10;
        float patchy=step(r1,.45)*smoothstep(.05,-.07,box), seam=step(r1,.45)*smoothstep(.020,.006,abs(box))*smoothstep(.42,.60,vn(p*vec2(2.1,3.3)+44.)); c=mix(c,vec3(.115,.118,.12)*(.7+.6*nB.b),patchy*.55); c*=1.-.5*seam;
        // cracks and the joint in the middle
        float cr=abs(vn(vec2(s*.55,d*2.2)+80.)-.5)+abs(vn(p*vec2(3.,5.))-.5)*.10; float crack=smoothstep(.016,.004,cr)*step(.45,m2)*smoothstep(.35,.6,vn(p*vec2(.7,1.1)+66.)); c*=1.-.5*crack;
        // water: how deep it stands. Shallow shores let the grain through, only the middle lies flat
        vec2 lw=pw*vec2(.15,.95); float low=vn(lw+vec2(11.,2.))*.50+vn(mat2(.8,.6,-.6,.8)*lw*2.3+30.)*.32+vn(mat2(.6,-.8,.8,.6)*lw*5.1+61.)*.18, edge=smoothstep(.9,.1,e);
        float depth=(low+tr*.075+edge*.085-.612-patchy*.02+(vn(p*vec2(7.,10.)+17.)-.5)*.03)*uWet, deep=smoothstep(.03,.12,depth), pud=smoothstep(-.03,.055,depth+(nn.b-.5)*.10*(1.-deep));
        // the film on the stones, broken into long flecks where tyres and slope have drained it
        float fl=vn(pw*vec2(.10,1.7)+vec2(71.,3.))*.46+vn(pw*vec2(.42,4.1)+9.)*.30+vn(p*vec2(1.9,9.)+29.)*.24; float film=clamp(smoothstep(.26,.78,fl+tr*.14+(low-.5)*.22-(nn.b-.5)*.22),.08,1.)*uWet; film=max(film,smoothstep(-.10,0.,depth)*.75);
        // leaves and washed-in soil, thick at the edges, sparse in the middle
        vec4 S=texture(tN,vec3(p*.78,5.)), S2=texture(tN,vec3(p.yx*.61+.37,5.)); float thick=smoothstep(.80,.05,e+(vn(p*vec2(.5,1.4)+8.)-.5)*1.1);
        float drift=vn(p*vec2(.9,1.7)+4.)*.6+vn(p*vec2(2.7,3.9)+14.)*.4+(vn(p*21.)-.5)*.34, lone=vn(p*16.+60.); // leaves gather in drifts, a few lie alone
        float lf=smoothstep(.45,.6,S.b*(.30+.75*thick+.55*smoothstep(.60,.80,drift)*(1.-tr*.8)-.45*(1.-thick)*step(drift,.60))), lf2=smoothstep(.4,.6,S2.b*smoothstep(.02,.10,lone-.80+.28*thick));
        vec3 leaf=texture(tC,vec3(p*.78,5.)).rgb; float soil=smoothstep(.50,.02,e+(vn(p*vec2(.9,2.6)+21.)-.5)*.75);
        c=mix(c,vec3(.070,.056,.042)*(.5+nn.b),soil*.86); float moss=smoothstep(.55,.72,vn(p*vec2(.21,1.2)+70.))*smoothstep(.75,.1,abs(d))*.08; c=mix(c,vec3(.10,.14,.05),moss*(1.-pud));
        float lv=max(lf,lf2*.9)*(1.-pud*.35); c=mix(c,mix(leaf,texture(tC,vec3(p.yx*.61+.37,5.)).rgb,step(lf,lf2*.9))*mix(vec3(.150,.165,.150),vec3(.36,.38,.24),step(.62,vn(p*13.+5.))*(1.-thick*.6))*(.5+1.0*vn(p*31.)),lv);
        // tyres have carried mud out of the wood here and there, and left darker lines
        float drag=smoothstep(.62,.80,vn(vec2(s*.018+7.,3.)))*smoothstep(.30,.75,vn(p*vec2(.35,1.1)+90.)+tr*.22); c=mix(c,vec3(.115,.082,.056)*(.6+.8*nn.b),drag*.62*(1.-pud));
        float ln=d+.55*(vn(vec2(s*.021,8.))-.5)*2.+.14*sin(s*.05), mk=max(smoothstep(.115,.075,abs(ln-.35)),smoothstep(.115,.075,abs(ln+1.05)))*smoothstep(.40,.62,vn(vec2(s*.045,21.)))*(.80+.20*smoothstep(.25,.6,abs(fract(s*16.)-.5)*2.))*(.45+.55*vn(p*vec2(1.7,6.)+33.)); c*=1.-.34*mk; film=max(film,mk*.6);
        // the timed run's lines, chalked on the wet road: chequered at the start, plain on the way
        if(uMarks.w>.5){ vec3 g=vec3(s)-uMarks.xyz; float worn=.55+.45*smoothstep(.25,.6,vn(p*vec2(9.,7.))+nn.b*.4-.2); float ck=step(abs(g.x),.56)*step(abs(d),2.24)*step(.5,fract(floor((g.x+.56)/.28)*.5+floor((d+2.24)/.28)*.5)), ln2=step(min(abs(g.y),abs(g.z)),.11)*step(abs(d),2.2); c=mix(c,vec3(.62,.61,.57),max(ck,ln2)*worn*(1.-pud*.5)*(1.-lv)); }
        c*=mix(.80,.30,film*(1.-lv*.5)); // wet stone is dark
        vec2 bump=(nn.xy*2.-1.)*(1.-pud*mix(.55,.97,deep))*mix(1.,.5,lv)*smoothstep(60.,8.,dist);
        // wind ripples on what stands deep enough
        vec2 wv=vec2(vn(vP.xz*vec2(5.,9.)+uTime*vec2(1.4,.6))-.5,vn(vP.xz*vec2(8.,6.)-uTime*vec2(.7,1.3)+7.)-.5); bump+=wv*pud*.10*smoothstep(30.,5.,dist);
        // rain rings: two generations, on water and faintly on the film
        if(dist<18.&&uSunC.r<=0.) for(int g=0;g<2;g++){ vec2 rc=p*(g==0?2.6:4.7)+float(g)*3.7, ri=floor(rc), rf=fract(rc)-.5; float ph2=uTime*1.5+h21(ri+float(g))*7., rt=fract(ph2), sd=floor(ph2); vec2 rv=rf-(vec2(h21(ri+sd),h21(ri+sd+9.))-.5)*.55; float rr=length(rv), q0=(rr-rt*.40)*(g==0?26.:20.); bump+=rv/(rr+1e-3)*sin(q0*2.6)*exp(-q0*q0)*(1.-rt)*max(pud,film*.18)*smoothstep(18.,5.,dist)*.34; }
        vec3 n=normalize(normalize(vN)+vec3(bump.x,0.,bump.y)*.55);
        float shade=1.; { vec2 b=vP.xz-uBike.xy; vec2 f=uBike.zw; vec2 l=vec2(dot(b,f),dot(b,vec2(-f.y,f.x))); l=(l-vec2(.75,0.))/vec2(1.25,mix(.34,.75,uLie)); shade=1.-.72*exp(-dot(l,l)*1.1); }
        float vis=.52+.48*smoothstep(-.4,2.2,e); float sun=uSunC.r>0.?sunAt(vP,3.):0.; vec3 col=c*(daylight(n,vec2(0.),0.,vis)*shade+uSunC*vec3(.62,.66,.72)*max(0.,dot(n,uSunL))*sun);
        // reflection of the forest and the bright gap
        vec3 nm=normalize(vN); float ndm=max(.02,dot(nm,v)), ndv=max(.02,dot(normalize(mix(nm,n,.6)),v)), fres=.022+.978*pow(1.-ndv,5.); float rough=mix(mix(.72,.34,film),mix(.12,.03,deep),pud); rough=mix(rough,.65,max(lv*.8,soil*.6));
        vec4 h=uR*vec4(vP,1.); vec2 uv=h.xy/h.w*.5+.5, wb=vec2(bump.x*.06,bump.y*.10)*mix(1.3,.9,pud)*smoothstep(40.,6.,dist)*uSharp; float far=smoothstep(6.,40.,dist), sp=rough*(.10+.10*far);
        // rough water sees higher sky: the picture is pulled down towards the rider
        vec3 S0=skyStreak(normalize(reflect(-v,normalize(nm+vec3(bump.x,0.,bump.y)*.35))+vec3(0.,rough*.10,0.)),rough), R=S0;
        if(uROn>.5){ uv=clamp(uv+wb,.004,.996); float lod=rough*4.6; if(rough<.09) R=mix(mirror(uv,lod*.6),S0,.20+.45*smoothstep(8.,45.,dist)); else R=mirror(uv,lod*.8)*.30+mirror(clamp(uv-vec2(0.,sp*.45),.004,.996),lod)*.26+mirror(clamp(uv-vec2(0.,sp),.004,.996),lod+.5)*.20+mirror(uv+vec2(0.,sp*.4),lod)*.14+mirror(clamp(uv-vec2(0.,sp*1.8),.004,.996),lod+.8)*.10; R=mix(R,S0,smoothstep(.06,.5,rough)*.62); }
        R/=1.+mix(1.1,.30,uROn)*max(R.r,max(R.g,R.b)); // without a picture of the trees nothing breaks the glare: hold it back
        float broken=mix(.30,1.,film)*mix(1.,.55+.9*vn(pw*vec2(.9,3.1)+120.),.6*(1.-pud));
        float amount=mix(min(.92,(fres*1.25+.035)*broken),min(1.,fres*1.15+.10*deep),pud)*mix(1.,.35,lv)*(1.-soil*.5);
        if(sun>0.){ vec3 hv=normalize(v+uSunL); float nh=max(0.,dot(normalize(mix(vec3(0.,1.,0.),n,.8)),hv)); col+=uSunC*sun*(pow(nh,mix(70.,900.,pud))*mix(.35,4.,pud)+pow(nh,20.)*.045)*(1.-lv*.8)*(.3+fres*4.); }
        col=col*(1.-amount)+R*amount*mix(shade,1.,.35);
        outColor=vec4(addMist(col,vP),1.);
      }` });
    const side = [0, .15, .4, .7, 1.05, 1.5, 2, 2.6, 3.3, 4.1, 5, 6, 7.2, 8.6, 10.3, 12.4, 15, 18.5, 23, 29, 36, 44, 56, 74];
    this.chunks = [];
    for (let s0 = 0; s0 < road.length; s0 += CHUNK) {
      const s1 = Math.min(road.length, s0 + CHUNK);
      for (const sg of [-1, 1]) this._strip(s0, s1, 1.5, side.map(v => sg * (road.half - .42 + v)), land, sg > 0);
      this._strip(s0, s1, 1, [-2.62, -1.9, -1.2, -.5, 0, .5, 1.2, 1.9, 2.62], tar, true);
    }
  }
  _strip(s0, s1, ds, D, material, flip) {
    const R = this.road, n = Math.ceil((s1 - s0) / ds) + 1, m = D.length, P = new Float32Array(n * m * 3), N = new Float32Array(n * m * 3), S = new Float32Array(n * m * 3), I = [], c = {};
    const last = (s, d) => { R.at(s, c); return c.k * d > .86 ? .86 / c.k : d; }; // inside a tight bend the land ends before the middle of its circle
    const at = (s, d) => { d = last(s, d); const y = R.ground(s, d, c); return [c.x - c.tz * d, y, c.z + c.tx * d]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const s = s0 + (s1 - s0) * i / (n - 1), d = last(s, D[j]), k = i * m + j, p = at(s, d), e = .25, a = at(s + e, d), b = at(s - e, d), u = at(s, d + e), v = at(s, d - e);
      const X = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], Y = [u[0] - v[0], u[1] - v[1], u[2] - v[2]], q = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]], g = q[1] < 0 ? -1 : 1, l = Math.hypot(...q) * g;
      P.set(p, k * 3); N.set([q[0] / l, q[1] / l, q[2] / l], k * 3); S.set([s, D[j], R.open(s, d > 0 ? 1 : -1)], k * 3);
      if (i && j) { const A = k - m - 1, B = k - m, C = k - 1; flip ? I.push(A, C, B, B, C, k) : I.push(A, B, C, B, k, C); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('sd', new THREE.BufferAttribute(S, 3)); g.setIndex(I);
    const o = new THREE.Mesh(g, material); material.side = THREE.DoubleSide; o.matrixAutoUpdate = false; this.group.add(o); this.chunks.push({ o, s: (s0 + s1) / 2 });
  }
  /** Draw only what the mist leaves visible. */
  update(s) { const L = this.road.length; for (const c of this.chunks) { const d = Math.abs(((c.s - s + L * 1.5) % L) - L / 2); c.o.visible = d < 230; } }
}
