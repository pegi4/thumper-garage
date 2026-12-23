import { CanvasTexture, DataTexture, LinearFilter, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { at, batch, V } from './layout.js';

const width = 400, height = 254, edge = 12, top = 14;
const screenW = .127 * 5 / Math.hypot(5, 3), screenH = screenW * 3 / 5;
const faceW = screenW * width / (width - 2*edge);
const faceH = screenH * height / (height - 2*top);
const white = '#eaf2ef', muted = '#a0b0af', mint = '#a9dbca';
const amber = '#ffaa41', red = '#ff5d52', blue = '#7aa9ff', green = '#80e093';
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const number = (x, fallback = 0) => Number.isFinite(x) ? x : fallback;

export const instrumentAspect = width / height;

function displayState(redline, limiter) {
  let checkedABS = false;
  return (speed, rpm, gear, unit, flags) => {
    const ignition = flags.ignition !== false;
    const running = flags.running ?? rpm > 0;
    const kph = Math.abs(number(speed)) * (unit === 'mph' ? 1.609344 : 1);
    if (!ignition) checkedABS = false;
    else if (kph >= 6) checkedABS = true;
    const speedValue = clamp(Math.round(Math.abs(number(speed))),0,999);
    const revs = clamp(number(rpm),0,limiter);
    return {
      ignition, speed: speedValue, gear: clamp(Math.round(number(gear)),0,6),
      unit: unit === 'mph' ? 'MPH' : 'KM/H',
      rpm: Math.round(revs/100)*100,
      shift: flags.shift ?? (revs >= limiter || (revs >= redline && flags.blink !== false)),
      left: flags.blink !== false && !!(flags.turnLeft || flags.hazard),
      right: flags.blink !== false && !!(flags.turnRight || flags.hazard),
      beam: !!flags.highBeam, oil: flags.oil ?? !running, abs: flags.abs ?? !checkedABS,
      engine: flags.checkEngine ?? !running, traction: flags.traction ?? flags.dtc ?? !checkedABS,
      warning: !!(flags.warning || flags.coolantWarning), alarm: !!flags.immobilizer,
      rearABS: !!flags.rearABSOff,
      fuel: Number.isFinite(flags.fuel) ? clamp(Math.round(flags.fuel*8),0,8) : null,
      coolant: Number.isFinite(flags.coolantC) ? Math.round(flags.coolantC) : null,
      clock: typeof flags.clock === 'string' && /^\d{1,2}:\d{2}$/.test(flags.clock) ? flags.clock : '',
      mode: flags.rideMode?.toUpperCase?.() === 'RAIN' ? 'RAIN' : 'STREET',
    };
  };
}

function draw({ fill, text }, reading, redline, limiter) {
  const scale = Math.max(11000, Math.ceil(limiter/1000)*1000);
  fill(0,0,width,height,'#161b1f');
  fill(edge,top,width-2*edge,height-2*top,reading.ignition ? '#0c1419' : '#090d11');
  if (!reading.ignition) return;

  const lamps = [
    ['<',reading.left,green], ['BEAM',reading.beam,blue], ['ENG',reading.engine,amber],
    ['ABS',reading.abs,amber], ['REAR',reading.rearABS,amber], ['TC',reading.traction,amber],
    ['OIL',reading.oil,red], ['!',reading.warning || reading.alarm,reading.alarm ? red : amber],
    ['>',reading.right,green],
  ];
  fill(22,22,356,24,'#131e25');
  lamps.forEach(([label,active,color],i)=>text(label,39+i*40,38,12,active ? color : '#495655'));
  fill(32,59,3,121,'#26363a');
  fill(365,59,3,121,'#26363a');
  if (reading.fuel != null) {
    for (let i=0;i<8;i++) fill(28,173-i*16,9,10,i<reading.fuel ? mint : '#344249');
  }
  if (reading.coolant != null) {
    const temperatureSteps = clamp(Math.round((reading.coolant-40)/10),0,8);
    for (let i=0;i<8;i++) fill(362,173-i*16,9,10,i<temperatureSteps ? reading.warning ? red : mint : '#344249');
  }

  if (reading.clock) text(reading.clock,52,68,15,muted,'left');
  text(String(reading.speed),175,123,66,white);
  text(reading.unit,175,144,14,muted);
  fill(278,65,58,77,'#15232a');
  text(reading.gear || 'N',307,118,48,reading.gear ? white : green);
  text('GEAR',307,136,12,muted);

  const segments = scale/250, step = 298/segments;
  fill(51,155,298,25,'#1c2a30');
  for (let i=0;i<segments;i++) {
    const over = i*250 >= redline, active = reading.rpm > i*250;
    fill(51+i*step,155,step-1,25,active ? (over || reading.shift ? red : mint) : over ? '#632e2e' : '#2c3b42');
  }
  for (let i=1;i<=scale/1000;i++) text(String(i),51+(i-.5)*298/(scale/1000),196,11,muted);
  text('RPM',201,211,12,muted);
  text(reading.mode,54,229,13,white,'left');
  text(reading.rearABS ? 'ABS OFF-ROAD' : 'ABS ROAD',347,229,13,white,'right');
}

function canvasPainter(g) {
  return {
    fill(x,y,w,h,color) { g.fillStyle=color; g.fillRect(x,y,w,h); },
    text(value,x,y,px,color,align='center') {
      g.fillStyle=color;
      g.font=`600 ${px}px sans-serif`;
      g.textAlign=align;
      g.fillText(String(value),x,y);
    }
  };
}

// A small bitmap font lets model inspection and rendering in Node show the
// same instrument state without a DOM, fonts or a native canvas dependency.
const glyphs = {
  0:0x7b6f,1:0x3497,2:0x73e7,3:0x73cf,4:0x5bc9,5:0x79cf,6:0x79ef,7:0x7249,8:0x7bef,9:0x7bcf,
  A:0x2bed,B:0x6bae,C:0x7927,D:0x6b6e,E:0x79e7,F:0x79e4,G:0x796f,H:0x5bed,I:0x7497,
  K:0x5bad,L:0x4927,M:0x7fed,N:0x5fed,O:0x7b6f,P:0x7be4,R:0x6bad,S:0x79cf,T:0x7492,U:0x5b6f,
  '-':0x01c0,'<':0x1511,'>':0x4454,'/':0x12a4,':':0x0410,'!':0x2482,
};

function dataPainter() {
  const w=width/2, h=height/2;
  const pixels=new Uint8Array(w*h*4);
  const texture=new DataTexture(pixels,w,h);
  const fill=(x,y,dx,dy,color)=>{
    const rgb=parseInt(color.slice(1),16);
    for (let j=Math.round(y/2);j<Math.min(h,Math.round((y+dy)/2));j++) {
      for (let i=Math.round(x/2);i<Math.min(w,Math.round((x+dx)/2));i++) {
        const k=((h-1-j)*w+i)*4;
        pixels[k]=rgb>>16; pixels[k+1]=rgb>>8&255; pixels[k+2]=rgb&255; pixels[k+3]=255;
      }
    }
  };
  return { texture, painter:{
    fill,
    text(value,x,y,px,color,align='center') {
      const t=String(value), size=Math.max(2,px/6), span=(t.length*4-1)*size;
      const start=x-(align==='right' ? span : align==='left' ? 0 : span/2);
      for (let i=0;i<t.length;i++) {
        const bits=glyphs[t[i]] ?? 0;
        for (let dot=0;dot<15;dot++) {
          if (bits & (1<<(14-dot))) fill(start+(4*i+dot%3)*size,y-(5-Math.floor(dot/3))*size,size,size,color);
        }
      }
    }
  }};
}

function instrumentRenderer(redline,limiter,render) {
  const read=displayState(redline,limiter);
  let previous, previousSize;
  return (speed,rpm,gear,unit,flags={},size='')=>{
    const reading=read(speed,rpm,gear,unit,flags);
    const key=reading.ignition ? JSON.stringify(reading) : 'off';
    if (previous===key && size===previousSize) return false;
    previous=key;
    previousSize=size;
    render(reading);
    return true;
  };
}

export function vit2Display(canvas,redline=9500,limiter=10400) {
  const g=canvas.getContext('2d');
  if (!g) return ()=>false;
  const painter=canvasPainter(g);
  const update=instrumentRenderer(redline,limiter,reading=>{
    const scale=Math.min(canvas.width/width,canvas.height/height);
    g.setTransform(1,0,0,1,0,0);
    g.clearRect(0,0,canvas.width,canvas.height);
    g.setTransform(scale,0,0,scale,(canvas.width-width*scale)/2,(canvas.height-height*scale)/2);
    draw(painter,reading,redline,limiter);
  });
  return (speed,rpm,gear,unit,flags)=>update(speed,rpm,gear,unit,flags,`${canvas.width}x${canvas.height}`);
}

export function buildDisplay({b,L,S,part,steered}) {
  const redline=S?.engine?.redline_rpm ?? 9500, limiter=S?.engine?.limiter_rpm ?? 10400;
  const canvas=typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (canvas) { canvas.width=width; canvas.height=height; }
  const g=canvas?.getContext('2d');
  const {texture,painter}=g ? {texture:new CanvasTexture(canvas),painter:canvasPainter(g)} : dataPainter();
  texture.colorSpace=SRGBColorSpace;
  texture.magFilter=texture.minFilter=LinearFilter;
  texture.generateMipmaps=false;
  const face=new Mesh(new PlaneGeometry(faceW,faceH),new MeshStandardMaterial({
    map:texture,emissive:0xffffff,emissiveMap:texture,emissiveIntensity:.65,metalness:.06,roughness:.48,
  }));
  face.name='tft_face';
  face.castShadow=face.receiveShadow=false;
  const meter=at(P.roundedBox(faceW+.007,faceH+.007,.024,.004,{segments:2,material:M.blackPlastic}),...L.display.toArray());
  face.position.z=.0127;
  // Deep housing with a chamfered back, as seen beside the headlamp.
  const back=(w,h,y,z)=>P.roundedHull([[-w,y-h,.006],[w,y-h,.006],[w,y+h,.006],[-w,y+h,.006]],null,2).map(p=>V(p.x??p[0],p.y??p[1],z));
  meter.add(P.loft([back(.036,.014,.004,-.034),back(.050,.024,.003,-.026),back(.056,.030,0,-.011)],{material:M.blackPlastic}));
  meter.add(face,at(P.roundedBox(.043,.021,.013,.003,{material:M.rubber,segments:1}),0,-.013,-.016));
  const normal=V(-.61,.792).normalize();
  meter.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(V(0,0,1),V(normal.y,-normal.x),normal));
  meter.userData.activeArea=[screenW,screenH];
  part('speedometer','5-inch TFT instrument','electrical',meter,[.29,.29,0],
    'Rider-facing rectangular TFT with live speed, gear, tachometer and warning lamps.',
    'Polymer, display glass and electronics',.34,steered);
  const tabs=[-.046,.046].map(z=>{
    const foot=V(z,-.016,-.012).applyQuaternion(meter.quaternion).add(L.display);
    return P.rectTube([V(L.headTop.x+.032,L.headTop.y+.008,z),V(foot.x,foot.y-.019,z),foot],
      .010,.005,{material:M.blackSteel,cornerRadius:.001,bendRadius:.006});
  });
  part('instrument_mount','Instrument carrier','hardware',batch(...tabs),[.25,.25,0],
    'Two steel tabs support the instrument behind the headlamp.','Steel',.05,steered);

  let factor=3.6, unit='km/h';
  b.setInstrumentUnits=(speedFactor,speedUnit)=>{ factor=speedFactor; unit=speedUnit; };
  const display=instrumentRenderer(redline,limiter,reading=>{
    face.userData.instrument=reading;
    draw(painter,reading,redline,limiter);
    texture.needsUpdate=true;
  });
  return (speed,rpm,gear,flags)=>display(speed*factor,rpm,gear,unit,flags);
}
