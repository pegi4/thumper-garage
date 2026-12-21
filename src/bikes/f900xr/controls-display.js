import { CanvasTexture, DataTexture, Group, LinearFilter, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { at, batch, V } from './layout.js';

const width = 400, height = 240;
const white = '#edf2f6', muted = '#a1afbb';
const screenW = .1651 * 16 / Math.hypot(16, 9);
const screenH = screenW * 9 / 16;
const faceW = screenW * width / 312, faceH = screenH * height / 175;
const caseW = faceW + .006, caseH = faceH + .006;
const numeric = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const lamps = [
  [27,64,'←','#76ef83'], [27,99,'beam','#77abff'], [27,134,'DRL','#a1eaac'],
  [373,64,'→','#76ef83'], [373,99,'!','#ff7654'], [373,134,'ABS','#ffb54f'],
  [373,164,'TC','#ffb54f'], [373,194,'engine','#ffb54f']
];
const engineIcon = [[-11,-5],[-5,-5],[-3,-8],[4,-8],[6,-4],[10,-4],[10,6],
  [-5,6],[-8,2],[-11,2],[-11,-5]];
const beamIcon = [[0,-6],[5,-6],[10,-2],[10,2],[5,6],[0,6],[0,-6]];

function read(speed,rpm,gear,unit,flags,redline,limiter) {
  const ignition = flags.ignition !== false;
  const phase = flags.blink !== false;
  const revs = clamp(Math.round(numeric(rpm)/50)*50,0,limiter);
  return {
    ignition, speed: clamp(Math.round(Math.abs(numeric(speed))),0,999),
    rpm: revs, gear: clamp(Math.round(numeric(gear)),0,6),
    unit: unit === 'mph' ? 'mph' : 'km/h',
    odometer: Number.isFinite(flags.odometer) ? clamp(Math.round(flags.odometer),0,999999) : null,
    trip: Number.isFinite(flags.trip) ? clamp(flags.trip / (unit === 'mph' ? 1609.344 : 1000),0,9999.9).toFixed(1) : null,
    fuel: Number.isFinite(flags.fuel) ? clamp(Math.ceil(flags.fuel*7),0,7) : null,
    clock: typeof flags.clock === 'string' && /^\d{1,2}:\d{2}$/.test(flags.clock) ? flags.clock : '',
    ambient: Number.isFinite(flags.ambientC) ? Math.round(flags.ambientC) : null,
    mode: flags.rideMode === 'Rain' || flags.rideMode === 'RAIN' ? 'RAIN' : 'ROAD',
    shift: ignition && (flags.shift ?? revs >= redline),
    lamps: [phase && flags.turnLeft, flags.highBeam, flags.daytimeLight, phase && flags.turnRight,
      flags.oil || flags.coolantWarning || flags.warning, flags.abs, flags.traction || flags.dtc,
      flags.checkEngine].map(v=>ignition && !!v),
  };
}

// A rising tachometer and separate side telltales follow the standard K84
// instrument's Pure Ride hierarchy, with original type and graphics.
function draw(p,r,redline,limiter) {
  p.fill(0,0,width,height,'#171b20');
  p.fill(7,8,386,224,'#101317');
  p.fill(44,34,312,175,r.ignition ? '#0c1118' : '#0a0d11');
  p.fill(46,36,308,1,'#44505a');
  p.fill(46,207,308,1,'#20282e');
  p.fill(192,15,16,5,r.shift ? '#f5fbff' : '#3a4248');
  p.fill(191,220,4,4,'#333b42');
  if (!r.ignition) return;

  if (r.odometer !== null || r.trip !== null) {
    p.text(r.odometer !== null ? 'TOTAL' : 'TRIP',59,54,10,muted,'left');
    p.text(String(r.odometer ?? r.trip),106,54,13,white,'left');
    p.text(r.unit === 'mph' ? 'mi' : 'km',158,54,10,muted,'left');
  }
  p.text(r.mode,337,54,13,'#b1d6f1','right');
  p.stroke([[58,61],[342,61]],'#35424e',1);
  p.text(String(r.speed),145,113,55,white,'right');
  p.text(r.unit,153,110,15,muted,'left');

  // Tach points follow an S-curve so the upper range is legible at a glance.
  const tach = t => [62+269*t,173-81*(t*t*(3-2*t))];
  const scaleMax = Math.max(10000,Math.ceil(limiter/1000)*1000);
  const maxSteps = scaleMax/250;
  for (let i=0;i<maxSteps;i++) {
    const t = i/maxSteps, [x,y] = tach(t), [x2,y2] = tach(t+1/maxSteps);
    const zone = i*250 >= redline;
    const active = r.rpm > i*250;
    p.polygon([[x,y],[x2+.3,y2],[x2+.3,y2+10],[x,y+10]],
      active ? zone ? '#ff5e43' : '#bfdef6' : zone ? '#8e392f' : '#354753');
  }
  for (let tick=0;tick<=scaleMax;tick+=1000) {
    const [x,y] = tach(tick/scaleMax);
    const color = tick > redline ? '#ffa191' : muted;
    p.stroke([[x,y-2],[x,y-6]],color,1);
    p.text(String(tick/1000),x,y-9,11,color);
  }
  const [nx,ny] = tach(r.rpm/scaleMax);
  p.stroke([[nx-3,ny+14],[nx+3,ny-6]],'#f6fbff',2);

  p.text('×1000 r/min',223,182,10,muted);
  p.fill(304,142,36,37,'#182937');
  p.text(r.gear ? String(r.gear) : 'N',322,170,28,r.gear ? white : '#85eca0');
  if (r.shift && r.gear > 0 && r.gear < 6) {
    p.polygon([[317,138],[322,132],[327,138]],'#f5fbff');
  }
  p.stroke([[58,188],[342,188]],'#35424e',1);
  if (r.fuel !== null) for (let i=0;i<7;i++)
    p.fill(60+i*7,196,5,5,i<r.fuel ? r.fuel===1 ? '#ffa660' : muted : '#2c3742');
  if (r.ambient !== null) p.text(String(r.ambient)+'°C',125,202,11,muted,'left');
  if (r.clock) p.text(r.clock,339,202,12,white,'right');

  for (const [i,[x,y,symbol,color]] of lamps.entries()) {
    if (!r.lamps[i]) continue;
    if (symbol === 'beam') {
      p.stroke(beamIcon.map(([u,v])=>[x+u,y+v]),color,1.8);
      for (const dy of [-4,0,4]) p.stroke([[x-4,y+dy],[x-11,y+dy]],color,1.7);
    } else if (symbol === 'engine') {
      p.stroke(engineIcon.map(([u,v])=>[x+u,y+v]),color,1.8);
    } else if (symbol === '!') {
      p.stroke([[x-9,y+7],[x,y-9],[x+9,y+7],[x-9,y+7]],color,1.6);
      p.text('!',x,y+6,10,color);
    } else if (symbol === '←' || symbol === '→') {
      const s = symbol === '→' ? 1 : -1;
      p.polygon([[-8,-2],[0,-2],[0,-6],[9,0],[0,6],[0,2],[-8,2]]
        .map(([u,v])=>[x+s*u,y+v]),color);
    } else p.text(symbol,x,y+4,11,color);
  }
}

function canvasPainter(g) {
  const path = points => {
    g.beginPath();
    g.moveTo(...points[0]);
    for (let i=1;i<points.length;i++) g.lineTo(...points[i]);
  };
  return {
    fill(x,y,w,h,color) { g.fillStyle = color; g.fillRect(x,y,w,h); },
    polygon(points,color) { path(points); g.closePath(); g.fillStyle = color; g.fill(); },
    stroke(points,color,w) { path(points); g.strokeStyle = color; g.lineWidth = w; g.stroke(); },
    text(value,x,y,px,color,align='center') {
      g.fillStyle = color;
      g.textAlign = align;
      g.font = `700 ${px}px sans-serif`;
      g.fillText(value,x,y);
    }
  };
}

// Offline/GLB preview uses the same face primitives and a compact 3×5 font.
const glyphs = {
  '0':0x7b6f,'1':0x2492,'2':0x73e7,'3':0x73cf,'4':0x5bc9,'5':0x79cf,'6':0x79ef,
  '7':0x7249,'8':0x7bef,'9':0x7bcf,'A':0x2bed,'B':0x6bae,'C':0x7927,'D':0x6b6e,
  'H':0x5bed,'I':0x7497,'K':0x5bad,'L':0x4927,'M':0x7fed,'N':0x5fed,'O':0x7b6f,
  'R':0x6bad,'S':0x79cf,'T':0x7492,'X':0x5aad,'/':0x12a4,':':0x0410,'!':0x2482,'°':0x2a00,
};
function offlineFace() {
  const w = 200, h = 120, factor = w/width;
  const pixels = new Uint8Array(w*h*4);
  const texture = new DataTexture(pixels,w,h);
  texture.magFilter = texture.minFilter = LinearFilter;
  const raster = (x,y,x2,y2,color,inside) => {
    const rgb = parseInt(color.slice(1),16);
    for (let j=Math.max(0,Math.floor(y*factor));j<Math.min(h,Math.ceil(y2*factor));j++) {
      for (let i=Math.max(0,Math.floor(x*factor));i<Math.min(w,Math.ceil(x2*factor));i++) {
        const u=(i+.5)/factor, v=(j+.5)/factor;
        if (!inside(u,v)) continue;
        const k=((h-j-1)*w+i)*4;
        pixels[k]=rgb>>16; pixels[k+1]=rgb>>8&255; pixels[k+2]=rgb&255; pixels[k+3]=255;
      }
    }
  };
  const fill = (x,y,w,h,color)=>raster(x,y,x+w,y+h,color,(u,v)=>u>=x&&u<x+w&&v>=y&&v<y+h);
  const p = {
    fill,
    polygon(pts,color) {
      const xs=pts.map(([x])=>x), ys=pts.map(([,y])=>y);
      raster(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),color,(x,y)=>{
        let inside=false;
        for (let i=0,j=pts.length-1;i<pts.length;j=i++) {
          const [a,b]=pts[i], [c,d]=pts[j];
          if ((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside;
        }
        return inside;
      });
    },
    stroke(pts,color,w) {
      for (let i=1;i<pts.length;i++) {
        const [x,y]=pts[i-1],[u,v]=pts[i], r=w/2;
        const dx=u-x,dy=v-y,len=Math.hypot(dx,dy);
        const a=-dy*r/len,b=dx*r/len;
        p.polygon([[x+a,y+b],[u+a,v+b],[u-a,v-b],[x-a,y-b]],color);
      }
    },
    text(value,x,y,px,color,align='center') {
      const dot=px/6, str=value.toUpperCase().replace('×','X');
      const span=(4*str.length-1)*dot;
      const start=x-(align==='right'?span:align==='left'?0:span/2);
      [...str].forEach((ch,i)=>{
        const bits=glyphs[ch] ?? 0;
        for (let j=0;j<15;j++) if (bits & (1<<(14-j))) {
          fill(start+(4*i+j%3)*dot,y-(5-Math.floor(j/3))*dot,dot,dot,color);
        }
      });
    }
  };
  return {texture,p};
}

export const instrumentAspect = width / height;

// Shared with Ride. Speed arrives in the displayed unit.
export function f900xrDisplay(canvas,redline=8500,limiter=9000) {
  const g=canvas.getContext('2d');
  if (!g) return () => false;
  const p=canvasPainter(g);
  let last, w, h;
  return (speed,rpm,gear,unit,flags={}) => {
    const r=read(speed,rpm,gear,unit,flags,redline,limiter), key=JSON.stringify(r);
    if (last===key && w===canvas.width && h===canvas.height) return false;
    last=key; w=canvas.width; h=canvas.height;
    const scale=Math.min(w/width,h/height);
    g.setTransform(1,0,0,1,0,0);
    g.clearRect(0,0,w,h);
    g.setTransform(scale,0,0,scale,(w-width*scale)/2,(h-height*scale)/2);
    draw(p,r,redline,limiter);
    return true;
  };
}

export function buildDisplay({b,L,part,S}) {
  // With the full 6.5-inch housing the lower corners must clear the swept fork caps.
  const display=L.display.clone().add(V(.005,.098));
  const normal=V(-.82,.572).normalize();
  const face=new Mesh(new PlaneGeometry(faceW,faceH),new MeshStandardMaterial({
    roughness:.37,metalness:.02,emissive:0xffffff,emissiveIntensity:.42,
  }));
  face.name='tft_face';
  face.position.z=.0072;
  const meter=at(new Group().add(batch(
    at(P.roundedBox(caseW*.96,caseH*.93,.039,.012,{material:M.blackPlastic}),0,0,-.015),
    P.roundedBox(caseW,caseH,.014,.004,{material:M.blackCastAlu}),
    ...[-1,1].map(s=>at(P.roundedBox(.024,.023,.020,.004,{material:M.rubber}),s*.054,-.032,-.039)),
    at(P.roundedBox(.028,.016,.018,.004,{material:M.blackPlastic}),0,-.024,-.040)
  ),face),...display.toArray());
  meter.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(V(0,0,1),V(normal.y,-normal.x),normal));
  meter.userData.activeArea=[screenW,screenH];
  face.castShadow=face.receiveShadow=false;
  part('speedometer','6.5-inch TFT instrument','electrical',meter,[.27,.31,0],
    'Fixed front-stay instrument with a colour tachometer, gear readout, speedometer and separate telltales.',
    'Polymer, display glass and electronics',.46);
  const mounts=[-1,1].map(s=>{
    const foot=V(s*.054,-.032,-.048).applyQuaternion(meter.quaternion).add(display);
    return P.rectTube([V(1.326,1.133,s*.101),V(1.321,1.087,s*.074),foot],.014,.008,
      {material:M.blackSteel,bendRadius:.010,cornerRadius:.001});
  });
  part('meter_mounting_hardware','Instrument mounting tabs','hardware',batch(...mounts),[.28,.27,0],
    'Rubber-isolated feet fasten the cluster to the front carrier.','Steel',.075);

  const engine=S?.engine;
  const redline=engine?.redline_rpm ?? 8500, limiter=engine?.limiter_rpm ?? 9000;
  const canvas=typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (canvas) { canvas.width=width; canvas.height=height; }
  const painter=canvas ? null : offlineFace();
  const texture=canvas ? new CanvasTexture(canvas) : painter.texture;
  texture.colorSpace=SRGBColorSpace;
  face.material.map=face.material.emissiveMap=texture;
  const g=canvas?.getContext('2d');
  const paint=g ? canvasPainter(g) : painter?.p;
  let factor=3.6, unit='km/h', key;
  b.setInstrumentUnits=(speedFactor,speedUnit)=>{ factor=speedFactor; unit=speedUnit; };
  return (speed,rpm,gear,flags)=>{
    const value=speed*factor, reading=read(value,rpm,gear,unit,flags,redline,limiter);
    const next=JSON.stringify(reading);
    if (key===next) return;
    key=next;
    face.userData.instrument=reading;
    if (paint) draw(paint,reading,redline,limiter);
    texture.needsUpdate=true;
    face.material.emissiveIntensity=reading.ignition ? .42 : .03;
  };
}
