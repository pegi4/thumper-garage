// Shared shading: overcast light in a forest cutting, mist, and the small helpers every shader uses.
import * as THREE from 'three';

/** One set of uniforms shared by every world material. */
export const U = {
  uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uGap: { value: new THREE.Vector3(1, 0, 0) }, uRoadY: { value: 0 },
  uSky: { value: new THREE.Color(1.02, 1.14, 1.2) }, uGround: { value: new THREE.Color(0.085, 0.085, 0.06) },
  uFogDark: { value: new THREE.Color(0.098, 0.119, 0.117) }, uFogLight: { value: new THREE.Color(0.62, 0.735, 0.75) },
  uOpen: { value: new THREE.Vector4(0, 0, 0, 1) }, // open to the left, to the right, dark wood, strength of the bright gap
  uFog: { value: new THREE.Vector4(0.0105, 0.06, 185, 1.0) }, // density, height fall-off, end of the trees, mist noise
  uClear: { value: new THREE.Vector4() }, uClearR: { value: 0 }, // after a fall: from the eye to the motorcycle (xz, xz), and how wide the plants make room
  uMirror: { value: 0 }, uWet: { value: 1 },
  uSunL: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(0, 0, 0) }, uShM: { value: new THREE.Matrix4() }, uShTex: { value: null }, // low sun: direction to it, its light, its shadow map
};

export const COMMON = /* glsl */`
precision highp float; precision highp sampler2DArray;
uniform float uTime, uRoadY, uWet, uMirror; uniform vec3 uEye, uGap, uSky, uGround, uFogDark, uFogLight; uniform vec4 uFog,uOpen; uniform vec3 uSunL,uSunC; uniform mat4 uShM; uniform highp sampler2D uShTex; uniform vec4 uClear; uniform float uClearR;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.55+vn(p*2.13+7.1)*.3+vn(p*4.7+3.3)*.15; }
/** 0 in the shade of the trees .. 1 in the sun. */
float sunAt(vec3 p,float soft){ vec3 q=(uShM*vec4(p,1.)).xyz*.5+.5; vec2 e=abs(q.xy-.5); if(max(e.x,e.y)>.495||q.z>1.) return .55; float s=0.; float a=h21(p.xz*37.+p.y*11.)*6.283; for(int i=0;i<4;i++){ float t=a+float(i)*2.4; s+=step(q.z-.0009,textureLod(uShTex,q.xy+vec2(cos(t),sin(t))*soft*(.35+.22*float(i))/2048.,0.).r); } return s*.25; }
/** Light of the mist seen in direction v: bright over the road ahead and overhead, dark between the trunks. */
vec3 mistLight(vec3 v){
  float az=max(0.,dot(normalize(v.xz+1e-5),uGap.xz)), up=v.y;
  float gap=(pow(az,12.)*.42+pow(az,80.)*.32)*uOpen.w, sd=dot(normalize(v.xz+1e-5),vec2(-uGap.z,uGap.x)), field=mix(uOpen.x,uOpen.y,smoothstep(-.12,.22,sd));
  float open=clamp(gap*smoothstep(-.35,.12,up)+smoothstep(.05,.75,up)*.42*(1.-.45*uOpen.z)+field*smoothstep(-.03,.24,up)*.66,0.,1.);
  float sg=max(0.,dot(v,uSunL)); return mix(uFogDark,uFogLight,open)+uSunC*(pow(sg,6.)*.055+pow(sg,40.)*.10);
}
/** The mist and cloud behind everything. */
vec3 skyColour(vec3 v){ vec3 c=mistLight(v); float cl=fbm(v.xz/(abs(v.y)+.25)*1.3+uTime*.006); float az=max(0.,dot(normalize(v.xz),uGap.xz)), gp=smoothstep(.80,.995,az); float sd=dot(normalize(v.xz),vec2(-uGap.z,uGap.x)), field=mix(uOpen.x,uOpen.y,smoothstep(-.12,.22,sd));
  c+=uFogLight*(smoothstep(.22,.75,v.y)*(.25+.45*cl)*(1.-.4*uOpen.z)+gp*smoothstep(-.01,.18,v.y)*.30*uOpen.w+field*smoothstep(.04,.30,v.y)*(.25+.80*cl));
  // between the last trunks: more wood, only guessed at
  float at=atan(v.z,v.x), wood=fbm(vec2(at*13.,v.y*11.)), pole=smoothstep(.45,.75,vn(vec2(at*46.,v.y*1.4)))*.5+smoothstep(.5,.8,vn(vec2(at*95.+7.,v.y*2.)))*.35; c*=mix((.50+.42*wood)*(1.-.42*pole),1.,max(max(smoothstep(.965,.999,az),field*.9),smoothstep(.16,.46,v.y))); float sg=max(0.,dot(v,uSunL)); if(uSunC.r>0.) c=mix(c,uSky*vec3(.80,.92,1.0)*(.75+.5*cl),.80*smoothstep(.10,.50,v.y)*(1.-.75*pow(sg,4.))); c+=uSunC*(pow(sg,60.)*.8+pow(sg,900.)*6.)*smoothstep(-.02,.10,v.y); return c; }
/** How much of the view ray's light the mist lets through. */
float clearAir(vec3 p){
  vec3 r=p-uEye; float d=length(r), k=uFog.y, a=max(-.5,(uEye.y-uRoadY)*k), b=max(-.5,(p.y-uRoadY)*k);
  float dh=b-a, hz=abs(dh)>1e-3?(exp(-a)-exp(-b))/dh:exp(-a);
  float n=.62+.76*vn(p.xz*.035+uTime*vec2(.10,.04))*vn(p.xz*.011+3.)*2.;
  return exp(-max(0.,d-3.)*uFog.x*(.45+.75*hz)*mix(1.,n,uFog.w));
}
/** Mist over a surface; the last stretch before the trees end melts into the sky with them, so no edge of land stands against it. */
vec3 addMist(vec3 c,vec3 p){ float t=clearAir(p); vec3 r=p-uEye,v=normalize(r); c=mix(mistLight(v),c,t); float f=smoothstep(uFog.z-45.,uFog.z-10.,length(r)); return f>0.?mix(c,skyColour(v),f):c; }
/** Share of the open sky at lateral distance d from the road and height h over the ground. */
float skyShare(float d,float h){ float e=max(0.,abs(d)-3.2); return mix(.10+.90*exp(-e*.17),1.,smoothstep(5.,17.,h)); }
/** What a wet surface throws back when it is too rough for a picture: the strip of sky over the road drawn out into a long streak, fields beside it, dark trees else. */
vec3 skyStreak(vec3 r,float rough){ vec2 h=normalize(r.xz+1e-5); float c=dot(h,uGap.xz), x=dot(h,vec2(-uGap.z,uGap.x)), w=.045+.30*rough+.16*max(0.,r.y); float strip=c>0.?exp(-x*x/(w*w)):0.; float field=mix(uOpen.x,uOpen.y,smoothstep(-.12,.22,x)); float up=smoothstep(.55,.95,r.y);
  vec3 o=mix(uFogDark*.9,uFogLight*1.55,clamp(strip*(.55+.45*uOpen.w)+field*smoothstep(.02,.3,r.y)*.7+up*.55*(1.-.4*uOpen.z),0.,1.)); if(uSunC.r>0.){ float sg=max(0.,dot(normalize(r+vec3(0.,.12,0.)),uSunL)); o+=uSunC*(pow(sg,10.)*.10+pow(sg,60.)*.35); } return o; }
/** Overcast irradiance: sky from above, the bright cutting from the side, dark ground from below. */
vec3 daylight(vec3 n,vec2 toRoad,float d,float vis){
  float side=max(0.,dot(n,normalize(vec3(toRoad.x,.55,toRoad.y)))), fwd=max(0.,dot(n,uGap));
  float u=n.y*.5+.5;
  return mix(uGround,uSky,u*u)*vis*.62 + uSky*(side*.42*exp(-max(0.,abs(d)-3.)*.11)+fwd*.10)*mix(vis,1.,.25);
}
`;

export const uniforms = extra => ({ ...U, ...extra });
export const mat = (o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...o, uniforms: uniforms(o.uniforms || {}), vertexShader: COMMON + o.vertexShader, fragmentShader: COMMON + 'layout(location=0) out highp vec4 outColor;\n' + o.fragmentShader });

/** A sheet of layers (in columns, read downwards) -> one block of pixels per layer, one after the other. */
async function pixels(blob, w, h) {
  const b = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const cols = Math.max(1, Math.round(b.width / w)), half = b.width / cols / w; w = Math.round(w * half); h = Math.round(h * half); const rows = Math.round(b.height / h), out = new Uint8Array(w * h * 4 * cols * rows);
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.globalCompositeOperation = 'copy';
  for (let i = 0; i < cols * rows; i++) { x.drawImage(b, Math.floor(i / rows) * w, (i % rows) * h, w, h, 0, 0, w, h); out.set(x.getImageData(0, 0, w, h).data, i * w * h * 4); } b.close(); return { data: out, width: w, height: h, layers: cols * rows };
}
let turn = Promise.resolve(); // sheets are fetched together but unpacked one set after the other: unpacked they are twenty times as large
/** Sheets of layers -> texture arrays. base: addresses of c: colour, n: normal xy + occlusion (may come at half size), a: coverage. size: [w, h] of a layer. up(texture) hands it to the GPU. */
export async function loadArrays(base, size, aniso, up) {
  const get = async (q) => (base[q] ? (await fetch(base[q])).blob() : null), blobs = Object.fromEntries(await Promise.all(['c', 'n', 'a'].map(async (q) => [q, await get(q)]))), open = (q) => pixels(blobs[q], ...size);
  const make = (img, srgb) => {
    const t = new THREE.DataArrayTexture(img.data, img.width, img.height, img.layers);
    t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
    t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; // the GPU has it now
    up?.(t); return t;
  };
  const mine = turn.catch(() => {}).then(async () => { const c = await open('c'); if (blobs.a) { const a = (await open('a')).data, d = c.data; for (let i = 0, m = a.length; i < m; i += 4) d[i + 3] = a[i]; } const C = make(c, true); return { c: C, n: make(await open('n'), false) }; });
  turn = mine; return mine;
}
