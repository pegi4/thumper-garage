import { Mesh } from 'three';
import { M } from '../../core/materials.js';
import * as P from '../../core/primitives.js';
import { V, at, batch } from './layout.js';
import { pi, around, turn, line, wheel, box, chainLoop } from '../fz6/engine-parts.js';

// Set the first wheel's tooth centre opposite a gap on its mate. Spacing here
// follows the estimated shaft positions, so each pair needs its own module.
function meshPair(a,b,teeth) {
  const x=b.x-a.x, y=b.y-a.y, angle=Math.atan2(y,x);
  return {module:2*Math.hypot(x,y)/(teeth[0]+teeth[1]),angle,gap:angle+pi+pi/teeth[1]};
}

export function transmission({b,L,S,part},engine) {
  const t=S.transmission, c=L.clutch, out=L.countershaft;
  const axis=(id,p,z=0)=>b.node('xr_'+id,engine,[p.x,p.y,z]);
  const drum=axis('drum',V(.768,.465)), forks=axis('forks',V(.768,.465));
  const main=axis('input',c), counter=axis('output',out), basket=axis('basket',c);
  const primary=axis('primary',L.crank), pressure=axis('pressure',c);
  const [a,d]=t.primary_teeth, pair=meshPair(L.crank,c,[a,d]);
  b.rig.primaryGear=primary;
  b.rig.clutchBasket=basket;
  function fit(id,name,object,parent,z,desc,mass,mat='Hardened steel') {
    part(id,name,'drivetrain',object,[-.17,.03,z],desc,mat,mass,parent);
  }
  fit('primary_drive_gear','Primary pinion · '+a+'T',at(wheel(a,pair.module,.013,.011),0,0,.121),primary,.29,
    'Straight-cut crank pinion driving the clutch basket.',.36);
  fit('primary_driven_gear','Basket gear · '+d+'T',at(wheel(d,pair.module,.013,.012,M.darkSteel,8),0,0,.121),basket,.31,
    '51 teeth reduce speed before the clutch. The basket turns even in neutral.',.91);
  fit('mainshaft','Transmission mainshaft',turn(.012,-.085,.161),main,.2,
    'Carries the clutch centre and the integral first-speed pinion.',.88);
  fit('countershaft','Transmission countershaft',turn(.013,-.123,.085,M.steel,.006),counter,-.26,
    'Splined left end takes the 17-tooth drive sprocket.',.86);
  // Estimated integers that reproduce all six published ratios to 3 decimals.
  const teethByGear=[[12,34],[15,31],[20,32],[26,34],[29,32],[31,30]];
  const gears=teethByGear.map((teeth,i)=>{
    const n=i+1, [u,v]=teeth;
    // Schematic stack order, from sprocket side toward clutch.
    const z=([2,6,4,3,5,1].indexOf(n)-2.5)*.024;
    const input=axis('m'+n,c,z), output=axis('c'+n,out,z);
    const p=meshPair(c,out,[u,v]);
    fit('main_gear_'+n,'M'+n+' · '+u+'T',wheel(u,p.module,.016,.012,M.steel),input,z*4,
      'Input pinion of the '+u+':'+v+' constant-mesh pair.',.19);
    fit('counter_gear_'+n,'C'+n+' · '+v+'T',wheel(v,p.module,.016,.013,M.darkSteel,5),output,z*4,
      'Output wheel of the '+u+':'+v+' constant-mesh pair.',.31);
    return {input,output,...p,ratio:u/v};
  });
  const fingers=around(12,angle=>{
    const f=box(.005,.024,.040,.072*Math.cos(angle),.072*Math.sin(angle),.151);
    f.rotation.z=angle;
    return f;
  });
  fit('clutch_basket','Outer basket and friction discs',batch(turn(.074,.128,.134,M.castAlu,.012),
    ...fingers,...around(8,(_,i)=>turn(.069,.134+i*.0045,.1365+i*.0045,M.copper,.048))),
    basket,.38,'Eight friction discs drive the steel plates when compressed.',1.28,'Aluminium and friction composite');
  fit('clutch_hub','Clutch centre and steel plates',batch(turn(.048,.134,.170,M.castAlu,.012),
    ...around(8,(_,i)=>turn(.066,.1365+i*.0045,.1385+i*.0045,M.steel,.047))),
    main,.46,'Steel plates keyed to the centre of the wet anti-hopping clutch. Disc count estimated.',.87,'Aluminium and steel');
  const springs=around(3,angle=>{
    const s=new Mesh(P.springGeometry({length:.019,wire:.0025,radius:.008,coils:5,segPerCoil:10,radial:5}),M.darkSteel);
    s.rotation.x=pi/2;
    return at(batch(s,turn(.007,.019,.023,M.zincBolt,0,'z',6)),.033*Math.cos(angle),.033*Math.sin(angle),.158);
  });
  fit('clutch_pressure_plate','Pressure plate and three springs',batch(turn(.065,.170,.175,M.castAlu,.013),
    turn(.014,.161,.183),...springs),pressure,.55,'The pull rod lifts the pressure plate as the lever comes in.',.53,'Aluminium and spring steel');
  fit('shift_drum','Six-speed selector drum',batch(turn(.023,-.082,.079,M.darkSteel),
    ...[-.05,0,.05].map(z=>at(turn(.024,-.002,.002),0,0,z)),at(wheel(6,.007,.008,.006),0,0,.083)),
    drum,-.24,'The shift shaft indexes the drum to locate three sliding forks.',.54);
  fit('shift_forks','Shift forks and guide rails',batch(...[-.048,0,.048].map((z,i)=>{
    const x=i===1?.025:-.048,y=i===1?-.075:-.077;
    return batch(line([-.01,-.021,z],[x,y+.025,z],.005,M.steel),at(turn(.021,-.003,.003,M.steel,.014),x,y,z));
  }),at(turn(.006,-.08,.08),-.01,-.021)),forks,-.34,'The three fork tips move collars on the two shafts. Travel is schematic.',.34);
  fit('selector_shaft','Gearshift shaft',batch(turn(.007,-.178,.092),line([0,0,.09],[.021,.004,.09],.006,M.darkSteel)),
    axis('change',V(.728,.460)),-.41,'The external linkage rotates this shaft to index the drum.',.21);
  // Fiche 11_6758. The two shafts flank the crank on 24 mm bearings.
  // Estimated pitch, offsets and weights. Match the tooth phase at both meshes.
  const module=.092/44;
  const balDrive=axis('balance_drive',L.crank);
  fit('balance_drive','Crank balance gear',at(wheel(44,module,.010,.011),0,0,.102),balDrive,.22,
    'Equal pitch gears reverse both balance shafts at crank speed.',.31);
  const balancers=[-1,1].map(side=>{
    const dir=side<0?'rear':'front', angle=side<0?pi+.68:-.17;
    const pos=V(L.crank.x+.092*Math.cos(angle),L.crank.y+.092*Math.sin(angle));
    const pivot=axis('balance_'+dir,pos);
    const gear=at(wheel(44,module,.010,.012,M.darkSteel,6),0,0,.102);
    gear.rotation.z=2*angle+pi+pi/44;
    const weights=L.cylZ.map((z,i)=>{
      const w=at(turn(.016,-.013,.013,M.darkSteel),0,-.013,z);
      if(i) w.position.set(.013,0,z);
      return w;
    });
    const shaft=batch(turn(.012,-.100,.110),...weights);
    shaft.rotation.z=-L.tilt;
    part('balancer_'+dir,(side<0?'Rear':'Front')+' balance shaft','engine',batch(shaft,gear),
      [side*.18,-.12,.16],'Counter-rotating eccentric masses reduce the twin’s shaking forces. Weight phasing estimated.','Steel',1.18,pivot);
    return pivot;
  });
  const [rear,front]=balancers;
  const pump=axis('pump',V(.805,.272));
  const pumpChain=chainLoop([[rear.position.x,rear.position.y,.015],[.805,.272,.025]],40,-.095);
  part('oil_pump','Dry-sump pressure and return pump','engine',batch(
    at(wheel(25,.002,.006,.007),0,0,-.095),turn(.007,-.103,-.012),
    ...[-.065,-.032].map(z=>at(wheel(8,.004,.018,.006,M.darkSteel),0,0,z))),
    [0,-.2,-.12],'Two pumping stages behind the sump screen, with estimated chain reduction.','Steel',.62,pump);
  fit('pump_drive_gear','Oil pump drive sprocket',at(wheel(15,.002,.006,.012),0,0,-.095),rear,-.16,
    'Drive taken from the rear compensating shaft in this reconstruction.',.08);
  fit('pump_chain','Oil pump timing chain',pumpChain.object,engine,-.13,
    'Short internal chain to the dry-sump pump. Link count estimated.',.14);
  part('water_impeller','Coolant impeller rotor','cooling',batch(turn(.007,.109,.138),turn(.024,.121,.124,M.darkSteel),
    ...around(6,a=>{
      const fin=box(.018,.003,.011,.014*Math.cos(a),.014*Math.sin(a),.129,M.steel);
      fin.rotation.z=a+.35;
      return fin;
    })),[.15,-.1,.19],'Centrifugal impeller on the right, shown driven from the forward balance shaft.','Steel',.12,front);
  return {gears,pumpChain,primary,main,counter,basket,pressure,drum,forks,pump,pair,reduction:a/d,balancers,balDrive};
}

export function drive(s,g,L) {
  const basket=s.crankAngle*g.reduction;
  const selected=g.gears[s.gear-1];
  const wheel=s.rearWheelAngle*L.sprocketR/L.sprocketF;
  const input=basket*(1-s.clutch)+(selected?-wheel/selected.ratio:0)*s.clutch;
  const output=selected?-input*selected.ratio:wheel;
  g.primary.rotation.z=g.pair.angle-s.crankAngle;
  g.basket.rotation.z=g.pair.gap+basket;
  g.balDrive.rotation.z=-s.crankAngle;
  for(const shaft of g.balancers) shaft.rotation.z=s.crankAngle;
  g.pump.rotation.z=s.crankAngle*15/25;
  g.pumpChain.update(s.crankAngle*15/(2*pi));
  g.main.rotation.z=g.pressure.rotation.z=input;
  g.pressure.position.z=.002*s.clutch;
  g.counter.rotation.z=output;
  g.drum.rotation.z=(s.gear===0?.5:s.gear-1)*pi/3;
  g.forks.position.z=s.gear===0?0:(s.gear%2?.003:-.003);
  for(let i=0;i<6;i++) {
    // M5 and M6 freewheel on the input. C1–C4 freewheel on the output.
    const p=g.gears[i], theta=i<4?input:-output/p.ratio;
    p.input.rotation.z=p.angle+theta;
    p.output.rotation.z=p.gap-theta*p.ratio;
  }
}
