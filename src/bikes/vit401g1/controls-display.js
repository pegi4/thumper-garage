import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { vit401g1 } from '../../data/vit401g1.js';
import { at, batch, V } from './layout.js';

const tau = 2*Math.PI;
const clamp = THREE.MathUtils.clamp;
const digitMasks = [0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f];
const segments = [[.2,0,.60,.09],[.83,.08,.14,.38],[.83,.55,.14,.38],
  [.20,.91,.60,.09],[.03,.55,.14,.38],[.03,.08,.14,.38],[.20,.46,.60,.09]];
const digits = (fill,text,x,y,w,h,on,off) => {
  for (const [i,c] of [...text].entries()) {
    const mask = c==='N' ? 0x54 : c===' ' ? 0 : digitMasks[Number(c)];
    for (const [j,[u,v,a,b]] of segments.entries()) {
      fill(x+i*w*.99+u*w,y+v*h,a*w,b*h,mask&(1<<j) ? on : off);
    }
  }
};
const lamps = [
  ['↔',73,48,'#83de75'], ['MIL',99,39,'#f1bc53'], ['▲',128,34,'#f05a43'],
  ['N',156,39,'#83de75'], ['≡D',181,48,'#6eb6ff'], ['ABS',203,82,'#f1bc53'],
];
const ink = '#232922', ghost = '#a4a99b', dial = '#161a1c';

function reading(speed,rpm,gear,unit,flags,redline,limiter,target) {
  target.speed = clamp(Math.round(Math.abs(speed ?? 0)),0,999);
  target.rpm = Math.max(0,Math.round(rpm ?? 0));
  target.gear = clamp(Math.round(gear ?? 0),0,6);
  target.unit = unit || 'km/h';
  target.tach = clamp(Math.ceil(target.rpm*12/limiter),0,12);
  target.fuel = clamp(Math.round((flags.fuel ?? .75)*8),0,8);
  target.coolant = clamp(Math.round((flags.coolant ?? (rpm>0 ? .50 : .12))*8),0,8);
  const shift = target.rpm>=limiter || (target.rpm>=redline && Math.floor(performance.now()/240)%2===0);
  target.ignition = flags.ignition !== false;
  target.telltales = target.ignition ?
    (flags.turnLeft || flags.turnRight ? 1 : 0) | (flags.checkEngine || flags.running === false ? 2 : 0) |
    (shift ? 4 : 0) | (target.gear===0 ? 8 : 0) | (flags.highBeam ? 16 : 0) | (flags.abs ? 32 : 0) : 0;
  target.odometer = Number.isFinite(flags.odometer) ? String(Math.round(flags.odometer)) : '—';
  return `${target.speed}/${target.gear}/${target.unit}/${target.tach}/${target.fuel}/${target.coolant}/${target.telltales}/${target.ignition}/${target.odometer}`;
}

// Draw the MY22 black annulus, telltales and positive LCD at either the physical
// texture or HUD size. The caller supplies speed in the displayed unit.
export function vitDisplay(canvas,redline=vit401g1.engine.redline_rpm,limiter=vit401g1.engine.limiter_rpm) {
  const g = canvas.getContext('2d');
  if (!g) return () => false;
  const r = {};
  let last;
  const scale = Math.min(canvas.width,canvas.height)/256;
  g.setTransform(scale,0,0,scale,(canvas.width-256*scale)/2,(canvas.height-256*scale)/2);
  const circle = (x,y,radius,fill) => {
    g.beginPath(); g.arc(x,y,radius,0,tau); g.fillStyle = fill; g.fill();
  };
  const text = (value,x,y,size,fill,weight='500') => {
    g.fillStyle = fill;
    g.font = `${weight} ${size}px ui-monospace, monospace`;
    g.textAlign = 'center';
    g.fillText(value,x,y);
  };
  const fill = (x,y,w,h,color) => { g.fillStyle = color; g.fillRect(x,y,w,h); };
  const outside = g.createLinearGradient(0,0,0,256);
  outside.addColorStop(0,'#2b3135'); outside.addColorStop(.52,dial); outside.addColorStop(1,'#0e1114');
  const lcd = g.createLinearGradient(0,60,0,196);
  lcd.addColorStop(0,'#e1e4d7'); lcd.addColorStop(1,'#b8c2ac');
  return (speed,rpm,gear,unit,flags={}) => {
    const key = reading(speed,rpm,gear,unit,flags,redline,limiter,r);
    if (key===last) return false;
    last = key;
    g.clearRect(0,0,256,256);
    circle(128,128,128,'#24292d');
    circle(128,128,122,'#53585a');
    circle(128,128,119,outside);
    circle(128,130,82,'#444a4a');
    circle(128,130,79,'#101715');
    circle(128,130,67,r.ignition ? lcd : '#829184');
    for (const [i,[glyph,x,y,on]] of lamps.entries()) {
      circle(x,y,9,'#292e31');
      text(glyph,x,y+3,10,r.telltales&(1<<i) ? on : '#686d6e','700');
    }
    for (let i=0;i<12;i++) {
      const a = Math.PI*(.94+i*.104);
      const px = 128+Math.cos(a)*70, py = 130+Math.sin(a)*70;
      g.save(); g.translate(px,py); g.rotate(a+Math.PI/2);
      fill(-4.2,-4.5,8.4,8,r.ignition && i<r.tach ? (i>=10 ? '#d7a671' : '#d2ded2') : '#656f69');
      g.restore();
      if (i%2===0) text(i+1,128+Math.cos(a)*77,133+Math.sin(a)*77,6,'#a8b7b0');
    }
    text('MODE',31,114,9,'#b0b6b6','700');
    text('SET',28,150,9,'#b0b6b6','700');
    text('H',128,218,14,'#b8bdbd','700');
    circle(128,236,4,'#353a3c');
    if (!r.ignition) return true;
    text('×1000 rpm',128,93,8,ink);
    digits(fill,String(r.speed).padStart(3,' '),104,106,23,36,ink,ghost);
    digits(fill,r.gear===0 ? 'N' : String(r.gear),75,119,15,23,ink,ghost);
    text('GEAR',83,150,6,ink,'700');
    text(r.unit,164,151,9,ink,'700');
    text('ODO',128,166,8,ink,'700');
    text(r.odometer,128,177,10,ink);
    text('--:--',128,190,8,ink);
    for (let i=0;i<8;i++) {
      const y = 174+i*.55, x = 81+i*3.25;
      fill(x,y,2,6,i<r.coolant ? ink : ghost);
      fill(256-x-2,y,2,6,i<r.fuel ? ink : ghost);
    }
    return true;
  };
}

// Canvas-free geometry checks and GLB export still get an actual readable
// texture. Reuse the LCD digit placement and lamp states from the browser dial.
function fallbackTexture(r) {
  const size = 128;
  const data = new Uint8Array(size*size*4);
  const texture = new THREE.DataTexture(data,size,size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  const colors = new Map();
  const pixel = (x,y,color) => {
    let rgb = colors.get(color);
    if (!rgb) {
      const value = Number.parseInt(color.slice(1),16);
      rgb = [value>>16,(value>>8)&255,value&255,255];
      colors.set(color,rgb);
    }
    const i = ((size-1-y)*size+x)*4;
    data[i] = rgb[0]; data[i+1] = rgb[1]; data[i+2] = rgb[2]; data[i+3] = 255;
  };
  const fill = (x,y,w,h,color) => {
    for (let j=Math.round(y/2);j<Math.round((y+h)/2);j++) {
      for (let i=Math.round(x/2);i<Math.round((x+w)/2);i++) pixel(i,j,color);
    }
  };
  return {texture,paint() {
    for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
      const d = (x-64)**2+(y-65)**2;
      pixel(x,y,d<33.5**2 ? (r.ignition ? '#ced6c2' : '#829184') : d<40**2 ? '#373e3b' : dial);
    }
    for (const [i,[,x,y,lit]] of lamps.entries()) fill(x-4,y-4,8,8,r.telltales&(1<<i) ? lit : '#42484a');
    if (r.ignition) {
      digits(fill,String(r.speed).padStart(3,' '),104,106,23,36,ink,ghost);
      digits(fill,r.gear===0 ? 'N' : String(r.gear),75,119,15,23,ink,ghost);
      for (let i=0;i<12;i++) {
        const a = Math.PI*(.94+i*.104);
        fill(125+70*Math.cos(a),127+70*Math.sin(a),6,6,i<r.tach ? '#c8d6ca' : '#677770');
      }
    }
    texture.needsUpdate = true;
  }};
}

export function buildDisplay({b,part,S,steered},pos) {
  const face = new THREE.Mesh(new THREE.CircleGeometry(.0548,56),
    new THREE.MeshStandardMaterial({roughness:.48,metalness:.05,emissive:0xffffff,emissiveIntensity:.13}));
  face.name = 'lcd_face';
  face.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0,0,1),V(1,0),V(0,1)));
  face.position.y = .0167;
  const moulding = P.lathe([[0,-.033],[.029,-.033],[.047,-.021],[.055,-.015],[.059,-.007],
    [.060,.002],[.058,.009],[.0565,.015],[0,.015]],{material:M.blackPlastic,segments:44});
  const bezel = P.lathe([[.055,.005],[.058,.004],[.060,.006],[.060,.012],[.0575,.0175],
    [.0552,.018],[.0549,.016]],{material:M.blackCastAlu,segments:52});
  const screws = [-1,1].map(s => at(P.roundedBox(.012,.009,.008,.003,{material:M.rubber}),-.013,.012,s*.053));
  const housing = at(new THREE.Group().add(batch(moulding,bezel,...screws),face),...pos.toArray());
  housing.rotation.z = .43;
  part('speedometer','Round LCD combination instrument','electrical',housing,[.20,.36,0],
    'Positive LCD with digital speed, gear and tachometer inside a round telltale ring.','Plastic and glass',.21,steered);
  face.castShadow = false;
  face.receiveShadow = false;
  const {redline_rpm:redline,limiter_rpm:limiter} = {...vit401g1.engine,...S?.engine};
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  if (canvas) canvas.width = canvas.height = 256;
  const draw = canvas ? vitDisplay(canvas,redline,limiter) : null;
  const r = {};
  const fallback = canvas ? null : fallbackTexture(r);
  const texture = canvas ? new THREE.CanvasTexture(canvas) : fallback.texture;
  texture.colorSpace = THREE.SRGBColorSpace;
  face.material.map = face.material.emissiveMap = texture;
  face.userData.instrument = r;
  let factor = 3.6, unit = 'km/h', last, absReady = false;
  const flags = {};
  b.setInstrumentUnits = (speedFactor,speedUnit) => { factor = speedFactor; unit = speedUnit; };
  return (speed,rpm,gear,state) => {
    if (state.ignition === false) absReady = false;
    else if (speed*3.6>=6) absReady = true;
    Object.assign(flags,state,{abs:state.abs ?? !absReady,running:state.running ?? rpm>0});
    const value = speed*factor;
    const key = reading(value,rpm,gear,unit,flags,redline,limiter,r);
    if (draw) {
      if (draw(value,rpm,gear,unit,flags)) texture.needsUpdate = true;
    } else if (key!==last) {
      fallback.paint();
    }
    last = key;
  };
}
