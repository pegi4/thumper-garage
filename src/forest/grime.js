// Two tiling maps drawn once on the graphics card at start: what a wet trail leaves on a motorcycle, and the rain standing on it.
// tG: r mud splashes, g dried film with runs washed through it, b scratches, a leather/plastic grain. tB: rain beads (normal xy, cover).
import * as THREE from 'three';
const HEAD = `precision highp float; in vec2 vUv; layout(location=0) out highp vec4 o;
uvec2 pcg(uvec2 v){ v=v*1664525u+1013904223u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return v; }
vec2 h2(vec2 c,float n,float k){ uvec2 q=uvec2(ivec2(mod(c,n))+ivec2(int(k)*131+7,int(k)*57+3)); return vec2(pcg(q))/4294967295.; }
float vn(vec2 u,float n,float k){ vec2 p=u*n,i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h2(i,n,k).x,h2(i+vec2(1,0),n,k).x,f.x),mix(h2(i+vec2(0,1),n,k).x,h2(i+vec2(1,1),n,k).x,f.x),f.y); }
float fb(vec2 u,float n,float k){ return vn(u,n,k)*.5+vn(u,n*2.,k+1.)*.27+vn(u,n*4.,k+2.)*.15+vn(u,n*8.,k+3.)*.08; }
`;
const GRIME = HEAD + `
float splat(vec2 u,float n,float k,float share,float big){ vec2 p=u*n,i=floor(p); float m=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y),a=h2(c,n,k),b=h2(c,n,k+9.); if(b.x>share) continue; vec2 d=p-c-a; float t=b.y*6.283; vec2 e=vec2(cos(t),sin(t)); float al=dot(d,e),ac=dot(d,vec2(-e.y,e.x)); al*=al>0.?.45:1.; // thrown: a tail on one side
  float ang=atan(ac,al); float R=big*(.18+.82*a.x*a.x*a.x)*(1.+.18*sin(ang*3.+b.x*40.)+.12*sin(ang*7.+a.y*30.)); float r=length(vec2(al,ac)); m=max(m,smoothstep(R,R*.72,r)*(.55+.45*b.y)); } return m; }
void main(){ vec2 u=vUv; vec2 w=u+(vec2(fb(u,6.,1.),fb(u,6.,5.))-.5)*.02;
  float where=smoothstep(.42,.66,fb(u,4.,20.)); // splashes come in bursts, not evenly
  float a=max(max(splat(w,9.,2.,.30*where+.03,.62),splat(w,22.,3.,.42*where+.05,.55)),max(splat(w,48.,4.,.52*where+.05,.5),splat(w,110.,5.,.46*where+.05,.46)*.9));
  float cake=smoothstep(.60,.74,fb(u,5.,30.)+(fb(u,48.,34.)-.5)*.26); a=max(a,cake);
  float run=vn(vec2(u.x+(vn(u,5.,41.)-.5)*.02,u.y*.12+.01*sin(u.y*6.283)),64.,40.); float runs=smoothstep(.62,.80,run)*smoothstep(.30,.62,vn(u,7.,44.)); float film=clamp(fb(u,7.,50.)*1.35-.16+(fb(u,64.,55.)-.5)*.35,0.,1.)*(1.-runs*.75);
  float s=0.; for(int k=0;k<4;k++){ float n=5.+float(k)*4.; vec2 p=u*n,i=floor(p); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y),q=h2(c,n,60.+float(k)),b=h2(c,n,70.+float(k)); float t=(b.x-.5)*1.4+(b.y>.75?1.57:0.); vec2 d=p-c-q,e=vec2(cos(t),sin(t)); float al=dot(d,e),ac=dot(d,vec2(-e.y,e.x))+al*al*(b.y-.5)*.3; float L=.15+.8*q.x*q.y; s=max(s,smoothstep(.0009*n+.004,.0002*n,abs(ac))*smoothstep(L,L*.5,abs(al))*(.35+.65*b.y)); } }
  float f1=9.,f2=9.; { float n=150.; vec2 p=u*n,i=floor(p); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y); float d=length(p-c-h2(c,n,80.)); if(d<f1){f2=f1;f1=d;}else f2=min(f2,d); } } float grain=smoothstep(.0,.35,f2-f1)*.7+.3*vn(u,300.,90.);
  o=vec4(a,film,s,grain); }`;
const BEADS = HEAD + `
void main(){ vec2 u=vUv; vec4 best=vec4(.5,.5,0.,0.); float top=0.; float wet=.30+.70*smoothstep(.35,.62,fb(u,5.,8.));
  float N[5]=float[5](9.,20.,42.,84.,150.); for(int k=0;k<5;k++){ float n=N[k]; vec2 p=u*n+(vec2(vn(u,40.,2.),vn(u,40.,3.))-.5)*.10*n/20.,i=floor(p); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y),q=h2(c,n,10.+float(k)),b=h2(c,n,30.+float(k)); if(b.x>wet*(k<1?.18:k<2?.34:k<3?.48:.52)) continue; vec2 d=p-c-.2-q*.6; float R=(.14+.30*b.y*b.y); d.x*=1.+.35*(q.x-.5); d.y*=d.y>0.?.72:1.05; // hangs a little
    float a=atan(d.y,d.x),r=length(d)/(R*(1.+.10*sin(a*2.+q.x*20.)+.06*sin(a*3.+q.y*30.))); if(r<1.){ float h=sqrt(1.-r*r)*R/n; if(h>top){ top=h; best=vec4(d/R*.5*min(1.,.5+r)+.5,smoothstep(1.,.86,r),1.); } } } }
  o=vec4(best.xyz,best.z>0.?clamp(top*90.,0.,1.):0.); }`;
export function makeGrime(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const q = new THREE.Mesh(g); q.frustumCulled = false; scene.add(q);
  const make = (fs, S) => { const t = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }); const m = q.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: fs, depthTest: false, depthWrite: false, blending: THREE.NoBlending }); renderer.setRenderTarget(t); renderer.render(scene, cam); renderer.setRenderTarget(null); m.dispose(); return t.texture; };
  const out = { tG: { value: make(GRIME, 1024) }, tB: { value: make(BEADS, 1024) } }; g.dispose(); return out;
}

/** GLSL used by every surface of the bike. p: place in metres, n: normal, both in the bike's own rest frame. */
export const SOIL = `
const vec3 RED=vec3(.50,.030,.016); // the same paint on fender, guards and tank
uniform sampler2D tG,tB; uniform float uGrime,uBeads; vec4 gGrime; float gDirt,gBead; vec2 gBn; vec3 gBx,gBy;
void soilRead(vec3 p,vec3 n){ vec3 w=pow(abs(n),vec3(5.)); w/=w.x+w.y+w.z; vec3 dx=dFdx(p),dy=dFdy(p);
  vec4 a=textureGrad(tG,p.zy/.31,dx.zy/.31,dy.zy/.31),b=textureGrad(tG,p.xz/.31+.37,dx.xz/.31,dy.xz/.31),c=textureGrad(tG,p.xy/.31+.71,dx.xy/.31,dy.xy/.31); gGrime=a*w.x+b*w.y+c*w.z;
  vec2 q,qx,qy; if(w.y>=w.x&&w.y>=w.z){ q=p.xz; qx=dx.xz; qy=dy.xz; gBx=vec3(1.,0.,0.); gBy=vec3(0.,0.,1.); } else if(w.x>w.z){ q=p.zy; qx=dx.zy; qy=dy.zy; gBx=vec3(0.,0.,1.); gBy=vec3(0.,1.,0.); } else { q=p.xy; qx=dx.xy; qy=dy.xy; gBx=vec3(1.,0.,0.); gBy=vec3(0.,1.,0.); }
  vec4 t=textureGrad(tB,q/.150,qx/.150,qy/.150); float fade=smoothstep(.0016,.0006,length(fwidth(p))); gBead=t.z*uBeads*fade; gBn=t.xy*2.-1.; }
`;
