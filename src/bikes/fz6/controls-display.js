import { CanvasTexture, CircleGeometry, DataTexture, Group, LinearFilter, Matrix4, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { fz6 } from '../../data/fz6.js';
import { at, batch, V } from './layout.js';

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const numeric = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const size = 256, tau = 2 * Math.PI, scaleMax = 16000, barStep = 500;
const ink = '#25201a', ghost = '#aa9677', grey = '#242629';
const masks = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
const segments = [[.20,0,.60,.09],[.83,.08,.14,.38],[.83,.55,.14,.38],
  [.20,.91,.60,.09],[.03,.55,.14,.38],[.03,.08,.14,.38],[.20,.46,.60,.09]];

// Yamaha OM 5VX-28199-S2, 3-3 to 3-7. The left warning crescent,
// two indicators at the top and the rectangular LCD extension distinguish the S1 meter.
const icons = {
  oil: [[[-5,-2],[1,-2],[3,0],[6,-4],[7,-3],[3,3],[-3,3],[-5,0],[-7,0],[-7,-1],[-5,-2]],
    [[-2,-2],[-2,-4],[1,-4]]],
  eng: [[[-5,-3],[-2,-3],[-1,-5],[2,-5],[3,-3],[5,-3],[5,4],[-3,4],[-5,2],[-5,-3]],
    [[-7,-3],[-7,3]],[[-7,0],[-5,0]],[[5,-1],[7,-1],[7,2],[5,2]]],
  beam: [[[0,-4],[2,-4],[5,-2],[5,2],[2,4],[0,4],[0,-4]], [[-3,-3],[-6,-3]],
    [[-3,0],[-6,0]],[[-3,3],[-6,3]]],
  key: [[[-2,-4],[2,-4],[3,-2],[2,0],[-2,0],[-3,-2],[-2,-4]], [[0,0],[0,5],[2,5]]],
};
const lamps = [
  ['oil', 37, 62, '#ff7151', '#55362f', 'oil'],
  ['checkEngine', 23, 94, '#ffae4f', '#59452f', 'eng'],
  ['neutral', 19, 127, '#9de88a', '#34513c', 'N'],
  ['highBeam', 23, 159, '#75aeff', '#344867', 'beam'],
  ['immobilizer', 37, 191, '#ff6467', '#55333a', 'key'],
  ['turnLeft', 102, 24, '#8ee676', '#3e5138', '←'],
  ['turnRight', 157, 24, '#8ee676', '#3e5138', '→'],
];

function updateReading(r, speed, rpm, gear, unit, flags, redline) {
  const capacityReserve = 3.6 / 19.4;
  r.ignition = flags.ignition !== false;
  r.speed = clamp(Math.round(Math.abs(numeric(speed))), 0, 999);
  r.unit = unit === 'mph' ? 'mph' : 'km/h';
  r.rpm = clamp(numeric(rpm), 0, scaleMax);
  r.tach = clamp(Math.floor(r.rpm / barStep), 0, scaleMax / barStep);
  r.redline = redline;
  r.gear = numeric(gear);
  const fuel = numeric(flags.fuel, .78);
  const phase = flags.blink !== false;
  r.fuel = fuel <= capacityReserve ? Number(phase) : clamp(Math.ceil(fuel * 6), 1, 6);
  r.coolant = flags.coolantWarning ? (phase ? 6 : 5) : clamp(Math.ceil(numeric(flags.coolant, r.rpm ? .5 : .12) * 6), 0, 6);
  r.cold = flags.coolantC < 60 && !phase;
  r.mode = ['ODO', 'TRIP 1', 'TRIP 2', 'TRIP F', 'E'].includes(flags.meterMode)
    ? flags.meterMode : fuel <= capacityReserve ? 'TRIP F' : 'ODO';
  r.distance = r.mode === 'E' ? String(Math.round(r.rpm)) : r.mode === 'ODO'
    ? String(Math.round(clamp(numeric(flags.odometer), 0, 999999)))
    : clamp(numeric(flags.trip), 0, 9999).toFixed(1);
  r.clock = typeof flags.clock === 'string' && /^\d{1,2}:\d{2}$/.test(flags.clock) ? flags.clock : '0:00';
  r.lamps = 0;
  lamps.forEach(([flag], index) => {
    const active = flag === 'neutral' ? r.gear === 0 : flags[flag];
    if (active && (r.ignition || flag === 'immobilizer')) r.lamps |= 1 << index;
  });
  return [r.ignition,r.speed,r.unit,r.tach,r.fuel,r.coolant,r.cold,r.mode,r.distance,r.clock,r.lamps].join('/');
}

function digits(p, value, x, y, width, height, unlit) {
  [...value].forEach((character, i) => {
    if (character === ':' || character === '.') {
      p.fill(x + i * width + width * .44, y + height * .84, width * .13, height * .12, ink);
      if (character === ':') p.fill(x + i * width + width * .44, y + height * .35, width * .13, height * .12, ink);
      return;
    }
    const mask = character === ' ' ? 0 : masks[Number(character)];
    segments.forEach(([u,v,w,h], j) => {
      const color = mask & (1 << j) ? ink : unlit;
      if (color) p.fill(x + (i + u) * width, y + v * height, w * width, h * height, color);
    });
  });
}

function drawMeter(p, r) {
  p.circle(128, 128, 128, '#141618');
  p.circle(128, 128, 123, '#4b4d50');
  p.circle(128, 128, 119, grey);
  p.circle(113, 128, 86, '#585b5c');
  p.circle(113, 128, 82, '#111315');
  p.circle(113, 128, 75, '#625a4d');
  p.circle(113, 128, 71, r.ignition ? '#d9bc91' : '#9a9886');

  p.panel(77, 84, 169, 91, 13, '#494c4e');
  p.panel(82, 88, 132, 82, 10, '#121416');
  p.panel(86, 92, 123, 74, 8, r.ignition ? '#dbbf94' : '#9a9886');
  for (const [y, label] of [[103, 'SELECT'], [153, 'RESET']]) {
    p.panel(221, y - 10, 14, 20, 2, '#151719');
    p.panel(223, y - 8, 10, 15, 2, '#37393b');
    p.text(label, 240, y + 3, 5, '#d6d6d1', -Math.PI / 2);
  }

  for (const [i, [, x, y, lit, unlit, symbol]] of lamps.entries()) {
    const active = r.lamps & (1 << i);
    p.circle(x, y, 10, '#151719');
    p.circle(x, y, 8, active ? lit : unlit);
    const color = active ? '#222923' : '#babcb4';
    if (icons[symbol]) p.icon(icons[symbol],x,y,color);
    else p.text(symbol,x,y+3,10,color);
  }

  const divisions = scaleMax / barStep;
  for (let i = 0; i <= divisions; i++) {
    // At low rpm the arc starts at six o'clock and advances up the left edge.
    const a = Math.PI * (.53 + i * 1.24 / divisions);
    const x = 113 + 61 * Math.cos(a), y = 128 + 61 * Math.sin(a);
    const zone = i * barStep >= r.redline;
    const active = r.ignition && i > 0 && i <= r.tach && !(i === 1 && r.cold);
    const color = active ? zone ? '#8a2821' : ink : zone ? '#a9594c' : '#a58f70';
    p.bar(x, y, i % 2 ? 2 : 3.5, i % 2 ? 5 : 8, a - Math.PI / 2, color);
    if (i % 4 === 0) {
      p.text(String(i / 2), 113 + 49 * Math.cos(a), 131 + 49 * Math.sin(a), 7, ink);
    }
  }
  p.text('×1000 r/min', 117, 82, 6, ink);
  if (!r.ignition) {
    digits(p, r.clock, 176, 142, 6, 12);
    return;
  }
  digits(p, String(r.speed).padStart(3, ' '), 91, 103, 20, 34, ghost);
  p.text(r.unit, 161, 133, 7, ink);
  p.text(r.mode, 106, 153, 7, ink);
  digits(p, r.distance.padStart(6, ' '), 124, 142, 6, 13);
  digits(p, r.clock, 176, 142, 6, 13);
  p.text('FUEL', 190, 113, 6, ink);
  p.text('TEMP', 190, 135, 6, ink);
  for (let i = 0; i < 6; i++) {
    p.fill(173 + i * 5, 95, 4, 9, i < r.fuel ? ink : ghost);
    p.fill(173 + i * 5, 117, 4, 9, i < r.coolant ? ink : ghost);
  }
}

// Shared instrument model for the physical face and Ride HUD. Speed arrives in
// the displayed unit. Optional meterMode, trip, clock and odometer are supplied by the caller.
export function fz6Display(canvas, redline = fz6.engine.redline_rpm) {
  const g = canvas.getContext('2d');
  if (!g) return () => false;
  const r = {};
  let last, width, height;
  const p = {
    fill(x,y,w,h,color) { g.fillStyle = color; g.fillRect(x,y,w,h); },
    circle(x,y,radius,color) { g.beginPath(); g.arc(x,y,radius,0,tau); g.fillStyle = color; g.fill(); },
    panel(x,y,w,h,radius,color) { g.beginPath(); g.roundRect(x,y,w,h,radius); g.fillStyle = color; g.fill(); },
    bar(x,y,w,h,angle,color) {
      g.save(); g.translate(x,y); g.rotate(angle); p.fill(-w/2,-h/2,w,h,color); g.restore();
    },
    icon(paths,x,y,color) {
      g.beginPath();
      for (const [[u,v],...line] of paths) {
        g.moveTo(x+u,y+v);
        for (const [a,b] of line) g.lineTo(x+a,y+b);
      }
      g.strokeStyle = color; g.lineWidth = 1.15; g.lineJoin = 'round'; g.stroke();
    },
    text(value,x,y,px,color,angle=0) {
      g.save(); g.translate(x,y); g.rotate(angle);
      g.fillStyle = color; g.textAlign = 'center'; g.font = `700 ${px}px sans-serif`; g.fillText(value,0,0); g.restore();
    }
  };
  return (speed,rpm,gear,unit,flags={}) => {
    const key = updateReading(r,speed,rpm,gear,unit,flags,redline);
    if (key === last && width === canvas.width && height === canvas.height) return false;
    last = key;
    width = canvas.width;
    height = canvas.height;
    const scale = Math.min(width,height) / size;
    g.setTransform(1,0,0,1,0,0);
    g.clearRect(0,0,width,height);
    g.setTransform(scale,0,0,scale,(width-size*scale)/2,(height-size*scale)/2);
    drawMeter(p,r);
    return true;
  };
}

// The CPU fallback keeps numerical readings and lamp states during Node/GLB use.
function offlineMeter() {
  const width = 128, factor = width / size;
  const data = new Uint8Array(width * width * 4);
  const texture = new DataTexture(data,width,width);
  texture.magFilter = texture.minFilter = LinearFilter;
  const raster = (x,y,w,h,color,test) => {
    const rgb = parseInt(color.slice(1),16);
    for (let j = Math.max(0,Math.round(y * factor)); j < Math.min(width,Math.round((y+h)*factor)); j++) {
      for (let i = Math.max(0,Math.round(x * factor)); i < Math.min(width,Math.round((x+w)*factor)); i++) {
        if (test && !test((i+.5)/factor,(j+.5)/factor)) continue;
        const k = ((width-1-j)*width+i)*4;
        data[k] = rgb >> 16; data[k+1] = rgb >> 8 & 255; data[k+2] = rgb & 255; data[k+3] = 255;
      }
    }
  };
  const p = {
    fill: raster,
    panel: (x,y,w,h,r,color) => raster(x,y,w,h,color),
    circle: (x,y,r,color) => raster(x-r,y-r,2*r,2*r,color,(u,v) => (u-x)**2+(v-y)**2 < r*r),
    bar(x,y,w,h,angle,color) {
      const c = Math.cos(angle), s = Math.sin(angle), b = Math.hypot(w,h)/2;
      raster(x-b,y-b,2*b,2*b,color,(u,v) => Math.abs((u-x)*c+(v-y)*s) < w/2 &&
        Math.abs((v-y)*c-(u-x)*s) < h/2);
    },
    icon() {},
    text() {},
  };
  return {texture, paint(r) { drawMeter(p,r); texture.needsUpdate = true; }};
}

export function buildDisplay({b,part,S}) {
  const pad = V(1.254,.981);
  const normal = V(-.81,.59).normalize();
  const radius = .072;
  const face = new Mesh(new CircleGeometry(radius,64),new MeshStandardMaterial({
    roughness:.34, metalness:.02, emissive:0xffffff, emissiveIntensity:.23,
  }));
  face.name = 'lcd_face';
  face.position.z = .001;
  const casework = P.lathe([[0,-.045],[.051,-.045],[.075,-.028],[.080,-.011],
    [.081,-.005],[.080,.0015],[.0785,.002],[.0785,-.001],[0,-.001]],
    {axis:'z',material:M.blackPlastic,segments:64});
  const surround = P.lathe([[.0788,-.005],[.081,-.005],[.081,.002],[.079,.004],[.0788,.002]],
    {axis:'z',material:M.blackCastAlu,segments:64});
  const buttons = [-1,1].map(s => at(P.roundedBox(.009,.013,.003,.0015,{material:M.rubber}),.062,s*.0155,.002));
  const feet = [-1,1].map(s => P.tube([[s*.029,-.014,-.033],[s*.029,-.014,-.052]],.008,{material:M.rubber}));
  const casing = batch(casework,surround,...buttons);
  casing.scale.set(.912,.912,1);
  casing.position.y = .008;
  face.position.y = .008;
  const meter = at(new Group().add(casing,batch(...feet),face),...pad.toArray());
  // Local +X is motorcycle +Z. This basis also keeps the LCD upright.
  meter.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(V(0,0,1),V(normal.y,-normal.x),normal));
  const bracing = [-1,1].flatMap(s => {
    const foot = V(s*.029,-.014,-.052).applyQuaternion(meter.quaternion).add(pad);
    const head = at(P.bolt({d:.006,len:.012,head:'flange'}),...foot.toArray());
    head.quaternion.setFromUnitVectors(V(0,0,1),normal.clone().negate());
    return [P.rectTube([V(1.266,.974,s*.034),V(1.274,.953,s*.032),foot],.013,.005,
      {material:M.blackSteel,bendRadius:.010,cornerRadius:.001}),head];
  });
  part('meter_mounting_hardware','Meter stay tabs and flange screws','hardware',batch(...bracing),[.25,.25,0],
    'Two short tabs connect the rubber-isolated meter feet to the fixed cowling stay.','Steel',.08);
  part('speedometer','S1 LCD combination meter','electrical',meter,[.28,.34,0],
    'Fairing-mounted 2005 5VX6 display with an LCD tachometer arc, speed, fuel, coolant and seven telltales.',
    'Resin, liquid crystal and glass',.32);
  face.castShadow = face.receiveShadow = false;

  const redline = S?.engine?.redline_rpm ?? fz6.engine.redline_rpm;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (canvas) canvas.width = canvas.height = size;
  const fallback = canvas ? null : offlineMeter();
  const texture = canvas ? new CanvasTexture(canvas) : fallback.texture;
  texture.colorSpace = SRGBColorSpace;
  face.material.map = face.material.emissiveMap = texture;
  const draw = canvas ? fz6Display(canvas,redline) : null;
  const r = face.userData.instrument = {};
  let factor = 3.6, unit = 'km/h', last;
  b.setInstrumentUnits = (speedFactor,speedUnit) => { factor = speedFactor; unit = speedUnit; };
  return (speed,rpm,gear,flags) => {
    const value = speed * factor;
    const key = updateReading(r,value,rpm,gear,unit,flags,redline);
    if (key === last) return;
    last = key;
    if (draw) {
      draw(value,rpm,gear,unit,flags);
      texture.needsUpdate = true;
    } else {
      fallback.paint(r);
    }
    face.material.emissiveIntensity = r.ignition ? .23 : .035;
  };
}
