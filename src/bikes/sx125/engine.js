import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, withFinish } from '../../core/materials.js';
import { sx125, sx125ValveTimingDeg } from '../../data/sx125.js';
import { V, at, batch } from './layout.js';

const E = sx125.engine, TAU = Math.PI * 2, RAD = Math.PI / 180;
const tilt = E.cylinder_tilt_deg * RAD, stroke = E.stroke_mm / 1000;
const rod = E.conrod_mm / 1000, bore = E.bore_mm / 1000;
const tdc = rod + stroke / 2, crown = .022, deck = tdc + crown + .001;
const black = M.blackCastAlu;
const charcoal = withFinish(new THREE.MeshStandardMaterial({ color:0x38383c, roughness:.39, metalness:.64 }), 'castDark');
// Bare round covers and the ribbed cam cover are lighter than the black cases in every factory photo.
const bareCover = withFinish(new THREE.MeshStandardMaterial({ color:0x77787b, roughness:.42, metalness:.7 }), 'cast');
const caseGrey = withFinish(new THREE.MeshStandardMaterial({ color:0x3b3c3f, roughness:.5, metalness:.55 }), 'castDark');
const sides = [-1,1];
const main = [-.111,.022], timingZ = -.044;
const pairs = [[11,33],[15,30],[18,27],[20,24],[25,27],[23,22]];
const primaryModule = 2 * Math.hypot(...main) / (29 + 69);
const group = (...objects) => new THREE.Group().add(...objects);
const box = (w,h,d,x,y,z,m=black,r=.002) => at(P.roundedBox(w,h,d,r,{material:m,segments:2}),x,y,z);
function turned(r,a,b,m=M.steel,hole=0,axis='z',segments=32) {
  const lip = Math.min(.0008,(b-a)/4,(r-hole)/3);
  return P.lathe([[hole,a],[r-lip,a],[r,a+lip],[r,b-lip],[r-lip,b],[hole,b]],
    {axis,closed:true,material:m,segments});
}
const stud = (x,y,z,side=1) => at(turned(.0046,Math.min(0,.005*side),Math.max(0,.005*side),M.zincBolt,.0018,'z',6),x,y,z);
function gear(teeth,module,z,width=.009,bore=.018,material=M.steel) {
  return at(P.gear({teeth,module,width,bore,material,holes:teeth>21?5:0}),0,0,z);
}

export function buildEngine({ b,L,part }) {
  const r = b.rig;
  const engine = r.engine = b.node('engine',b.root,L.crank.toArray());
  const top = b.node('sxBarrel',engine);
  top.rotation.z = -tilt;
  Object.assign(b.engineParams, sx125ValveTimingDeg, {
    stroke,rodLength:rod,cylinderAxis:V(Math.sin(tilt),Math.cos(tilt)),
    valveLiftIn:E.valve_lift_in_mm/1000,valveLiftEx:E.valve_lift_ex_mm/1000,
  });
  const put = (id,name,object,explode,desc,parent=engine,category='engine',material='Steel') =>
    part(id,name,category,object,explode,desc,material,undefined,parent);
  const local = p => p.clone().sub(L.crank);
  const headPoint = p => local(p).applyAxisAngle(V(0,0,1),tilt);
  const crank = r.crank = b.node('crank',engine);
  const shaft = P.crankshaft({stroke,flywheelDia:.098,flywheelWidth:.016,gap:.019,
    leftLength:.081,rightLength:.056,pinDia:.022,mainDia:.020});
  shaft.remove(shaft.getObjectByName('primaryGear'),shaft.getObjectByName('camSprocket'));
  shaft.rotation.z = -tilt;
  put('crankshaft','Crankshaft and webs',shaft,[.03,-.31,0],'47 mm stroke',crank);
  r.conrod = b.node('conrod',engine);
  put('conrod','Connecting rod',P.conrod({length:rod,smallEnd:.014,bigEnd:.022,bigWidth:.018,smallWidth:.014}),
    [.18,-.12,.08],'Estimated 95 mm between centres',r.conrod);
  r.piston = b.node('piston',engine,b.engineParams.cylinderAxis.clone().multiplyScalar(tdc).toArray());
  r.piston.rotation.z = -tilt;
  const piston = P.piston({bore,compressionHeight:crown,crown:'flat',skirt:.017,pinDia:.014});
  // Cut away the generic full-width boss web to leave the rod eye clear.
  piston.remove(piston.getObjectByName('pinBosses'));
  const pin = piston.children.at(-1);
  piston.remove(pin);
  for (const sign of sides) piston.add(turned(.013,sign<0?-.024:.008,sign<0?-.008:.024,M.polishedAlu,.007));
  put('piston','Piston and rings',piston,[.20,.29,.03],'58 mm bore with two compression rings and oil scraper',r.piston,'engine','Aluminium alloy');
  put('wrist_pin','Gudgeon pin',pin,[.2,.29,.19],'Hollow piston pin',r.piston);

  const valves = buildHead(b,top,put,headPoint,L);
  const transmission = buildTransmission(b,engine,put,local(L.countershaft));
  const accessories = buildCases(b,engine,put,local,L);
  r.extra.sx125Engine = {...transmission,...accessories,...valves};
}

// A flat follower contacts the supporting tangent of the cam. The support
// distance is base radius + lift. Its derivative gives the lateral contact
// point. The E4 lobe heights are family references, the ramps are estimates.
function profile(intake) {
  const {ivo,ivc,evo,evc} = sx125ValveTimingDeg;
  const [open,close] = intake ? [ivo,ivc] : [evo,evc];
  const max = (intake?E.valve_lift_in_mm:E.valve_lift_ex_mm)/1000;
  const base = ((intake ? .031488 : .030864)-max)/2;
  const center = (open+close)*RAD/4;
  const rate = 4*Math.acos(.002/max-1)/((close-open)*RAD);
  function lift(a) { return Math.abs(a)*rate >= Math.PI ? 0 : max*(1+Math.cos(rate*a))/2; }
  const points = [];
  for (let i=0;i<120;i++) {
    const a = i*TAU/120-Math.PI, h = base+lift(a);
    const d = Math.abs(a)*rate >= Math.PI ? 0 : -max*rate*Math.sin(rate*a)/2;
    points.push([h*Math.sin(a)+d*Math.cos(a),-h*Math.cos(a)+d*Math.sin(a)]);
  }
  return {points,base,center,lift};
}

function buildHead(b,top,put,headPoint,ports) {
  const springs = [], seat = deck+.005, spread = .0117, inclination = 16*RAD;
  const camX = spread + .073*Math.sin(inclination), camY = seat+.073*Math.cos(inclination);
  for (const sign of sides) {
    const intake = sign<0, kind = intake?'intake':'exhaust';
    const curve = profile(intake), angle = -sign*inclination;
    const cam = b.node('cam_'+kind,top,[sign*camX,camY,0]);
    b.rig.cams.push(cam);
    const pieces = [turned(.007,-.048,.036,M.darkSteel)];
    for (const s of sides) {
      const z = s*.0114, id = kind+(s<0?'_left':'_right');
      const lobe = at(P.plate(curve.points,.010,{bevel:.0003,material:M.steel}),0,0,z);
      lobe.rotation.z = curve.center+angle;
      pieces.push(lobe,at(turned(.010,-.005,.005,M.chrome),0,0,s*.026));
      const guide = b.node('guide_'+id,top,[sign*spread,seat,z]);
      guide.rotation.z = angle;
      const v = b.node('tappet_'+id,guide);
      (intake?b.rig.intakeValves:b.rig.exhaustValves).push(v);
      const dir = [sign*.15,.38,s*.085];
      put('valve_'+id,kind+' valve '+(s<0?'L':'R'),P.valve({
        headDia:(intake?E.valve_head_in_mm:E.valve_head_ex_mm)/1000,stemDia:.004,length:.056}),
        dir,'4 mm stem, direct bucket actuation',v);
      const end = .073-curve.base;
      put('bucket_'+id,kind+' tappet and shim',batch(
        turned(.010,.045,end-.002,M.darkSteel,.0089,'y'),turned(.010,end-.002,end,M.steel,0,'y'),
        turned(.004,.056,end-.002,M.steel,0,'y'),turned(.0078,.051,.054,M.steel,.002,'y')),
        [sign*.185,.45,s*.15],'Shim-adjusted bucket and upper spring seat',v);
      const spring = P.spring({radius:.0065,wire:.0016,coils:7,length:.028,radial:6,segPerCoil:14});
      put('valve_spring_'+id,kind+' valve spring',at(spring,0,.023),[sign*.17,.42,s*.12],'Single return spring',guide);
      springs.push({spring,v,curve});
    }
    put('camshaft_'+kind,kind+' camshaft',batch(...pieces),[sign*.20,.52,.025],'Twin lobes, one per tappet',cam);
    put('cam_sprocket_'+kind,kind+' timing sprocket',timingWheel(28),[sign*.20,.52,-.23],'Half crankshaft speed',cam);
  }
  put('crank_timing_gear','Timing drive sprocket',timingWheel(14),[0,-.18,-.24],'Estimated 14-tooth driver',b.rig.crank);
  const chain = makeChain(camX,camY);
  put('cam_chain','DOHC timing chain',chain.object,[0,.09,-.34],'Estimated pitch and tooth counts',top);
  const rails = sides.map(s=>{
    const rail = box(.004,.157,.009,s*.0405,.122,timingZ,M.blackPlastic);
    rail.rotation.z = -s*Math.atan((camX+.012)/camY);
    return rail;
  });
  put('cam_chain_guides','Timing chain guides',batch(...rails),[.1,.09,-.20],'Slipper and guide blade',top,'engine','Polymer');
  castings(top,put,headPoint,ports);
  return {springs,chain};
}

const pitch = .0055;
function timingWheel(teeth) {
  return at(P.sprocket({teeth,pitch,roller:.003,thickness:.0035,spline:false,
    bore:teeth===14?.017:.014,bolts:0,lightening:false,material:M.steel}),0,0,timingZ);
}

// Three external tangents joined by circular pitch arcs. Cache the path and
// reuse one matrix per frame for the link instances.
function makeChain(x,y) {
  const small = pitch/(2*Math.sin(Math.PI/14)), big = pitch/(2*Math.sin(Math.PI/28));
  const a = Math.atan2(x,y)+Math.asin((big-small)/Math.hypot(x,y));
  const path = [];
  function arc(cx,cy,r,start,end) {
    for(let i=0;i<=40;i++) {
      const t = start+(end-start)*i/40;
      path.push(V(cx+r*Math.cos(t),cy+r*Math.sin(t)));
    }
  }
  arc(0,0,small,-a,a-Math.PI);
  arc(-x,y,big,a+Math.PI,Math.PI/2);
  arc(x,y,big,Math.PI/2,-a);
  path.push(path[0]);
  const dist = [0];
  for(let i=1;i<path.length;i++) dist.push(dist[i-1]+path[i].distanceTo(path[i-1]));
  const length = dist.at(-1), count = Math.round(length/pitch);
  const sidePlate = new THREE.BoxGeometry(pitch,.0034,.0008);
  const pin = new THREE.CylinderGeometry(.0014,.0014,.0068,8).rotateX(Math.PI/2);
  const link = batch(...sides.map(s=>at(new THREE.Mesh(sidePlate,M.chain),0,0,s*.0026)),
    at(new THREE.Mesh(pin,M.chain),-pitch/2,0));
  const object = new THREE.InstancedMesh(link.children[0].geometry,M.chain,count);
  object.position.z = timingZ;
  object.frustumCulled = false;
  const mat = new THREE.Matrix4();
  let last;
  function update(th) {
    if(last===th || !object.visible) return;
    last = th;
    const shift = (th*14/TAU%1+1)%1;
    let j=1;
    for(let i=0;i<count;i++) {
      const d = (i+shift)*length/count;
      while(dist[j]<d) j++;
      const p=path[j-1],q=path[j],u=(d-dist[j-1])/(dist[j]-dist[j-1]);
      mat.makeRotationZ(Math.atan2(q.y-p.y,q.x-p.x));
      mat.setPosition(p.x+(q.x-p.x)*u,p.y+(q.y-p.y)*u,0);
      object.setMatrixAt(i,mat);
    }
    object.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return {object,update};
}

function castings(top,put,headPoint,ports) {
  function shell(id,name,obj,explode,desc) {
    put(id,name,obj,explode,desc,top,'engine','Cast aluminium');
  }
  const cylinder = [turned(.043,.061,deck-.001,black,.032,'y',48),
    turned(.032,.054,deck,M.castIron,.029,'y',48),
    box(.099,.080,.022,0,.101,-.044,black,.004)];
  for(const s of sides) for(const t of sides) {
    cylinder.push(at(turned(.010,.063,deck-.001,black,.004,'y'),s*.029,0,t*.028));
  }
  for(const y of [.067,.128,.136]) cylinder.push(turned(.046,y,y+.003,black,.032,'y'));
  cylinder.push(turned(.045,deck-.001,deck,M.gasket,.032,'y'));
  shell('cylinder','Liquid-cooled cylinder',batch(...cylinder),[.08,.32,0],'Water jacket, liner and left timing tunnel');
  const head = [box(.122,.081,.016,0,.178,-.051,black,.003),box(.110,.075,.096,0,deck+.0375,-.006,black,.011),
    box(.115,.008,.102,0,deck+.004,-.006,black,.003),
    box(.122,.012,.105,0,.211,-.006,charcoal,.004),
    box(.119,.002,.103,0,.218,-.006,M.gasket,.0006)];
  for(const s of sides) {
    for(const z of [-.038,.033]) head.push(at(turned(.009,.149,.210,black,.004,'y'),s*.046,0,z));
    const end = headPoint(s<0?ports.intakePort:ports.exhaustPort);
    const start = V(s*.035,.163,0);
    const len = start.distanceTo(end);
    const r = s<0?.016:.014;
    const tube = batch(turned(r+.005,0,len-.004,black,r,'y'),turned(r+.009,len-.006,len,charcoal,r,'y'));
    tube.position.copy(start);
    tube.quaternion.setFromUnitVectors(V(0,1),end.sub(start).normalize());
    head.push(tube);
    for(const z of [-.028,.027]) {
      const rib = box(.008,.047,.009,s*.049,.183,z);
      rib.rotation.z = -s*.16;
      head.push(rib);
    }
    head.push(at(turned(.019,.043,.051,charcoal),s*.032,.216),
      at(turned(.015,.051,.052,black),s*.032,.216),stud(s*.032,.216,.052));
  }
  shell('cylinder_head','Four-valve cylinder head',batch(...head),[.11,.46,0],'Single exhaust exit and shared inlet');
  const cover = [box(.126,.031,.108,0,.2345,-.006,caseGrey,.006),
    box(.124,.005,.108,0,.2215,-.006,caseGrey)];
  // Rounded ends of the two cam tunnels. Proportions are a photo estimate.
  for (const x of [-.034,.034]) cover.push(at(turned(.0165,-.064,.052,caseGrey),x,.2335));
  for (const x of [-.042,.042]) for (const z of [-.035,.030]) {
    cover.push(at(turned(.008,.247,.251,charcoal,0,'y'),x,0,z),
      at(turned(.005,.251,.255,M.zincBolt,.002,'y',6),x,0,z));
  }
  cover.push(turned(.016,.248,.253,black,.011,'y'));
  shell('valve_cover','Twin cam cover',batch(...cover),[.12,.62,0],'Four fasteners and central plug well');
  put('spark_plug','Spark plug and boot',batch(at(P.sparkPlug({cap:true,thread:.010,hex:.014}),0,.175),turned(.009,.247,.259,M.rubber,.003,'y')),[0,.62,.18],
    'Central ignition between the four valves',top,'engine','Steel and ceramic');
  shell('thermostat_cover','Thermostat housing',batch(at(turned(.016,.036,.055,black),.043,.193),
    at(turned(.010,.055,.063,charcoal,.007),.043,.193)),[.24,.17,.21],'Coolant outlet');
}

function buildTransmission(b,engine,put,counter) {
  const part = (id,name,object,explode,desc,parent=engine,material='Steel') =>
    put(id,name,object,explode,desc,parent,'drivetrain',material);
  const input = b.node('mainshaft',engine,[...main,0]);
  const output = b.node('countershaft',engine,[counter.x,counter.y,0]);
  const basket = b.node('basket',engine,[...main,0]);
  const line = Math.atan2(main[1],main[0]);
  const primary = gear(29,primaryModule,.064,.012,.017);
  primary.rotation.z = line;
  part('primary_gear','Primary pinion',primary,[.04,-.23,.29],'29 teeth',b.rig.crank);
  const outer = P.clutchBasket({od:.125,depth:.027,gearTeeth:69,module:primaryModule,slots:8});
  outer.getObjectByName('primaryGear').rotation.z = line+Math.PI+Math.PI/69;
  part('clutch_basket','Clutch basket and primary wheel',at(outer,0,0,.071),[-.05,.05,.36],'69-tooth driven gear',basket,'Steel and aluminium');
  const clutch = P.clutchPack({plates:5,od:.110,id:.069,springs:4,frictionThickness:.0024,steelThickness:.00135});
  const friction = group(clutch.getObjectByName('frictionCores'),clutch.getObjectByName('friction'));
  friction.rotation.z = Math.PI/8;
  part('clutch_disc','Wet friction discs',at(friction,0,0,.0775),[0,.02,.43],'Outer tabs turn with the basket',basket,'Friction composite');
  const pressure = b.node('pressure',input,[0,0,.0775]);
  const plate = clutch.getObjectByName('pressurePlate');
  const springs = group(clutch.getObjectByName('springs'),clutch.getObjectByName('springBolts'));
  springs.scale.z = .50;
  springs.position.z = clutch.userData.stackHeight*.50+.003;
  part('clutch_pressure','Clutch pressure plate',plate,[.04,.04,.55],'Lifts with the release lever',pressure,'Aluminium');
  part('clutch_spring','Clutch springs',springs,[.04,.04,.61],'Four compression springs',pressure);
  part('clutch_pack','Clutch hub and steel plates',batch(at(clutch,0,0,.0775),turned(.031,.077,.096,M.castAlu,.009),
    turned(.019,.070,.077,M.darkSteel,.009)),[0,.02,.49],'Splined to input shaft',input);
  part('mainshaft','Transmission input shaft',turned(.009,-.05,.102),[-.05,-.13,.21],'Carries the clutch hub',input);
  part('countershaft','Transmission output shaft',turned(.009,counter.z-.004,.052),[-.08,-.13,-.21],'Drives the front sprocket',output);
  const dx = counter.x-main[0], dy = counter.y-main[1], phase = Math.atan2(dy,dx);
  const gears = pairs.map(([a,c],i)=>{
    const module = 2*Math.hypot(dx,dy)/(a+c),z = [.040,-.040,.008,-.008,-.024,.024][i];
    const driving = gear(a,module,z,.011,.018,M.darkSteel);
    const driven = gear(c,module,z,.011);
    const phi = phase+Math.PI+Math.PI/c;
    part('gear_'+(i+1)+'_input','Gear '+(i+1)+' input pinion',driving,[0,-.22,.25+i*.065],a+' teeth',input);
    part('gear_'+(i+1)+'_output','Gear '+(i+1)+' output wheel',driven,[-.11,-.22,-.25-i*.065],c+' teeth',output);
    return {driving,driven,phase,phi,ratio:c/a};
  });
  const drum = b.node('shiftDrum',engine,[-.145,-.049,0]);
  const selector = [turned(.014,-.049,.049,M.darkSteel,.005)];
  for(const z of [-.032,0,.032]) selector.push(turned(.015,z-.002,z+.002,M.steel,.014));
  part('shift_drum','Selector drum',batch(...selector),[-.14,-.28,-.12],'Six speeds with neutral between first and second',drum);
  const forks = [];
  for(const z of [-.032,0,.032]) {
    const [x,y] = z===0?main:[counter.x,counter.y];
    const fork = P.lathe([[.012,-.002],[.017,-.002],[.017,.002],[.012,.002]],
      {axis:'z',closed:true,phiLength:Math.PI,capEnds:true,material:M.steel});
    forks.push(at(fork,x,y,z),P.tube([[x,y-.014,z],[-.145,-.039,z]],.002,{material:M.steel}));
  }
  part('shift_forks','Shift forks',batch(...forks),[-.17,-.33,.15],'Three selector forks shown centred');
  return {input,output,basket,pressure,gears,drum};
}

function buildCases(b,engine,put,local,L) {
  const cast = (id,name,obj,explode,desc) => put(id,name,obj,explode,desc,engine,'engine','Cast aluminium');
  const mounts = [local(L.frontMount),local(L.rearMount)];
  const outline = P.roundedHull([[-.180,.010,.059],[-.125,-.041,.051],[-.009,-.045,.047],
    [.080,.026,.049],[-.111,.022,.087],...mounts.map(p=>[p.x,p.y,.018])]);
  const holes = mounts.map(({x,y})=>({x,y,r:.0055,n:24}));
  for(const s of sides) {
    const pieces = [at(P.plate(outline,.054,{holes,material:black,bevel:.005,bevelSegments:3}),0,0,s*.0274)];
    for(const {x,y} of mounts) {
      pieces.push(at(turned(.015,s<0?-.083:.052,s<0?-.052:.083,charcoal,.0055),x,y));
    }
    for(const [x,y] of [[-.192,-.027],[-.21,.025],[-.174,.065],[-.132,-.069],[-.044,-.075],[.061,-.036]]) {
      pieces.push(stud(x,y,s*.0544,s));
    }
    cast('crankcase_'+(s<0?'left':'right'),(s<0?'Left':'Right')+' crankcase half',batch(...pieces),
      [0,-.08,s*.22],'Split wet sump with 11 mm through bores');
  }
  cast('crankcase_gasket','Crankcase joint',P.plate(outline,.0008,{holes,material:M.gasket,bevel:.0002}),
    [0,-.19,0],'Centre joint');
  const cover = [at(P.caseCover({outline:P.roundedHull([[-.111,.022,.092],[0,0,.048],
    [.073,.026,.036],[-.023,-.049,.033]]),depth:.030,dome:.006,boltCount:15,material:caseGrey,boltMaterial:M.darkSteel}),0,0,.0544),
    at(turned(.072,.083,.100,black),...main),
    at(P.lathe([[0,.100],[.072,.100],[.072,.107],[.069,.112],[.064,.116],[.046,.120],[.014,.123],[0,.123]],
      {axis:'z',material:bareCover,segments:64}),...main)];
  for (let i=0;i<8;i++) {
    const a=TAU*i/8;
    const rib=box(.053,.0025,.004,0,0,0,bareCover,.001);
    rib.rotation.set(0,.115,a,'ZYX');
    cover.push(at(rib,main[0]+.038*Math.cos(a),main[1]+.038*Math.sin(a),.120));
  }
  const red = new THREE.MeshStandardMaterial({color:0xb82025,metalness:.4,roughness:.36});
  cover.push(at(turned(.016,.122,.125,M.steel),...main),at(turned(.0135,.125,.126,red),...main),
    box(.019,.003,.001,...main,.126,M.stainless,.0003),
    at(turned(.008,.083,.1,black,0,'y'),-.112,0,.096),
    box(.029,.006,.010,-.123,.099,.096,M.steel),stud(-.134,.099,.100));
  cast('clutch_cover','Clutch cover and release arm',batch(...cover),[0,.01,.68],
    'Ribbed right cover with cable-operated release');
  cast('oil_filter_cover','Oil filter cap',batch(at(turned(.024,.084,.093,black),-.023,-.049),
    at(turned(.017,.093,.099,charcoal,0,'z',12),-.023,-.049),
    at(turned(.009,.099,.101,black,.003,'z',6),-.023,-.049)),[.16,-.10,.47],'Cartridge service cap');
  put('oil_filter','Oil filter cartridge',at(turned(.017,.048,.083,M.brass,.005),-.023,-.049),
    [.15,-.1,.36],'Replaceable element',engine,'engine','Paper and steel');
  put('oil_pump','Oil pump',at(P.oilPump({dia:.026,depth:.014,gearTeeth:20}),-.05,-.045,.035),
    [.08,-.28,.25],'Wet sump lubrication');
  const pump = b.node('waterPump',engine,[.080,.026,0]);
  const blades = [turned(.013,.072,.076,M.castAlu)];
  for(let i=0;i<6;i++) {
    const a=TAU*i/6;
    const vane=box(.009,.0018,.006,.008*Math.cos(a),.008*Math.sin(a),.079,M.castAlu,.0006);
    vane.rotation.z=a+.2;
    blades.push(vane);
  }
  put('water_pump_impeller','Pump rotor',batch(...blades),[.28,0,.32],'Centrifugal impeller',pump,'cooling','Aluminium');
  put('water_pump_shaft','Water pump shaft',turned(.004,.053,.077),[.26,0,.24],'Impeller spindle',pump,'cooling');
  cast('water_pump_cover','Water pump cover',batch(at(turned(.022,.082,.091,bareCover),.080,.026),
    at(turned(.011,.091,.097,black,.007),.080,.026),stud(.063,.024,.091),stud(.097,.024,.091)),
    [.28,0,.40],'Coolant inlet');
  const distance = Math.hypot(.080,.026), module = distance/36;
  const balancer = b.node('balancer',engine,[.080,.026,0]);
  const weight = P.balancerShaft({length:.112,dia:.016,weightRadius:.023,weightWidth:.024,gearTeeth:36,module});
  weight.children.at(-1).rotation.z = Math.atan2(.026,.08)+Math.PI/36;
  const drive = gear(36,module,.044,.012,.020);
  drive.rotation.z=Math.atan2(.026,.08);
  put('balancer','Counterbalancer',weight,[.24,-.14,.11],'Single eccentric shaft, opposite crank rotation',balancer);
  put('balancer_drive','Balancer drive gear',drive,[.14,-.16,.19],'Matched 1:1 pair',b.rig.crank);
  const generator = [at(turned(.016,-.060,-.053,black),.08,.026),stud(.08,.026,-.060,-1),
    at(P.caseCover({outline:P.roundedHull([[0,0,.071],[-.081,.074,.032]]),
    side:'left',depth:.036,dome:.012,material:caseGrey,boltMaterial:M.darkSteel}),0,0,-.0544),
    turned(.057,-.109,-.09,bareCover),turned(.05,-.112,-.109,bareCover),
    turned(.02,-.115,-.112,charcoal),turned(.015,-.118,-.115,M.darkSteel,.006,'z',6)];
  // Lobes around the flywheel cover, read from the 2025 left photo.
  for(const a of [-2.5,-1.3,-.1,.75,2.75]) {
    const [x,y]=[.054*Math.cos(a),.054*Math.sin(a)];
    generator.push(at(turned(.0135,-.107,-.09,bareCover),x,y),stud(x*1.06,y*1.06,-.107,-1));
  }
  cast('stator_cover','Generator cover',batch(...generator),[0,0,-.58],'Left flywheel housing and inspection plug');
  const rotor=P.flywheelRotor({od:.096,depth:.036,wall:.004});
  rotor.rotation.y=Math.PI;
  put('magneto_rotor','Alternator flywheel',at(rotor,0,0,-.061),[0,0,-.36],'Permanent magnet rotor',b.rig.crank,'electrical');
  put('stator','Alternator stator',at(P.stator({od:.068,id:.024,width:.013,poles:9}),0,0,-.085),
    [0,0,-.45],'Fixed windings',engine,'electrical','Copper and steel');
  put('starter_motor','Electric starter',batch(at(P.starterMotor({dia:.041,length:.114}),-.095,.111),
    at(turned(.006,.048,.059,M.brass),-.095,.116),at(turned(.010,.09,.116,black,0,'y'),-.095,0,.028)),
    [-.18,.13,-.09],'Transverse electric starting motor',engine,'electrical','Steel and aluminium');
  return {balancer,pump};
}

export function poseEngine(s,b,L) {
  const {springs,chain,gears,input,output,pressure,basket,drum,balancer,pump}=b.rig.extra.sx125Engine;
  const th = s.crankAngle;
  for(const {spring,v,curve} of springs) {
    const phase = ((th/2-curve.center+Math.PI)%TAU+TAU)%TAU-Math.PI;
    const lift = curve.lift(phase);
    v.position.y=-lift;
    spring.setLength(.028-lift);
  }
  chain.update(th);
  balancer.rotation.z = pump.rotation.z = th;
  const selected = THREE.MathUtils.clamp(Math.round(s.gear),0,6);
  basket.rotation.z = th/sx125.transmission.primary_ratio;
  pressure.position.z = .0775+.002*s.clutch;
  const outAngle = s.rearWheelAngle*L.sprocketR/L.sprocketF;
  const inAngle = selected ? -outAngle*gears[selected-1].ratio : basket.rotation.z*(1-s.clutch);
  input.rotation.z = inAngle;
  output.rotation.z = outAngle;
  for(let i=0;i<gears.length;i++) {
    const {driving,driven,phase,phi,ratio} = gears[i];
    // One wheel per pair runs loose until locked by its dog.
    driving.rotation.z = phase + (i%2 ? -outAngle*ratio-inAngle : 0);
    driven.rotation.z = phi + (i%2 ? 0 : -inAngle/ratio-outAngle);
  }
  drum.rotation.z = (selected?selected-1:.5)*Math.PI/3;
}
