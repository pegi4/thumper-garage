import { Mesh } from 'three';
import { M } from '../../core/materials.js';
import * as P from '../../core/primitives.js';
import { V, at, batch } from './layout.js';
import { pi, around, turn, line, wheel, box, chainLoop } from './engine-parts.js';

// Set the first wheel's tooth centre opposite a gap on its mate. Spacing here
// follows the estimated shaft positions, so each pair needs its own module.
function meshPair(a,b,teeth) {
  const x=b.x-a.x, y=b.y-a.y, angle=Math.atan2(y,x);
  return {module:2*Math.hypot(x,y)/(teeth[0]+teeth[1]),angle,gap:angle+pi+pi/teeth[1]};
}

export function transmission({b,L,S,part},engine) {
  const t=S.transmission, c=L.clutch, out=L.countershaft;
  const axis=(id,p,z=0)=>b.node('fz6_'+id,engine,[p.x,p.y,z]);
  const drum=axis('drum',V(.676,.335)), forks=axis('forks',V(.676,.335));
  const main=axis('input',c), counter=axis('output',out), basket=axis('basket',c);
  const primary=axis('primary',L.crank), pressure=axis('pressure',c);
  const [a,d]=t.primary_teeth, pair=meshPair(L.crank,c,[a,d]);
  b.rig.primaryGear=primary;
  b.rig.clutchBasket=basket;
  function fit(id,name,object,parent,z,desc,mass,mat='Hardened steel') {
    part(id,name,'drivetrain',object,[-.17,.03,z],desc,mat,mass,parent);
  }
  fit('primary_drive_gear','Primary pinion · '+a+'T',at(wheel(a,pair.module,.013,.011),0,0,.168),primary,.29,
    'Straight-cut crank pinion driving the clutch basket.',.36);
  fit('primary_driven_gear','Basket gear · '+d+'T',at(wheel(d,pair.module,.013,.012,M.darkSteel,8),0,0,.168),basket,.31,
    '86 teeth reduce speed before the clutch. The basket turns even in neutral.',.91);
  fit('mainshaft','Transmission mainshaft',turn(.012,-.094,.216),main,.2,
    'Carries the clutch centre and the integral first-speed pinion.',.88);
  fit('countershaft','Transmission countershaft',turn(.013,-.123,.096,M.steel,.006),counter,-.26,
    'Splined left end takes the 16-tooth drive sprocket.',.86);
  const gears=t.gear_teeth.map((teeth,i)=>{
    const n=i+1, [u,v]=teeth.split(':').map(Number);
    // Fiche 0019, from sprocket side toward clutch.
    const z=([2,6,4,3,5,1].indexOf(n)-2.5)*.026;
    const input=axis('m'+n,c,z), output=axis('c'+n,out,z);
    const p=meshPair(c,out,[u,v]);
    fit('main_gear_'+n,'M'+n+' · '+u+'T',wheel(u,p.module,.016,.012,M.steel),input,z*4,
      'Input pinion of the '+u+':'+v+' constant-mesh pair.',.19);
    fit('counter_gear_'+n,'C'+n+' · '+v+'T',wheel(v,p.module,.016,.013,M.darkSteel,5),output,z*4,
      'Output wheel of the '+u+':'+v+' constant-mesh pair.',.31);
    return {input,output,...p,ratio:u/v};
  });
  const fingers=around(12,angle=>{
    const f=box(.005,.024,.044,.072*Math.cos(angle),.072*Math.sin(angle),.202);
    f.rotation.z=angle;
    return f;
  });
  fit('clutch_basket','Outer basket and friction discs',batch(turn(.074,.175,.181,M.castAlu,.012),
    ...fingers,...around(8,(_,i)=>turn(.069,.181+i*.005,.184+i*.005,M.copper,.048))),
    basket,.38,'Eight friction discs drive the steel plates when compressed.',1.28,'Aluminium and friction composite');
  fit('clutch_hub','Clutch centre and steel plates',batch(turn(.048,.181,.221,M.castAlu,.012),
    ...around(8,(_,i)=>turn(.066,.184+i*.005,.186+i*.005,M.steel,.047))),
    main,.46,'Seven 2 mm steels and one nominal 2.3 mm end plate keyed to the centre.',.87,'Aluminium and steel');
  const springs=around(6,angle=>{
    const s=new Mesh(P.springGeometry({length:.028,wire:.0025,radius:.008,coils:5,segPerCoil:10,radial:5}),M.darkSteel);
    s.rotation.x=pi/2;
    return at(batch(s,turn(.007,.028,.032,M.zincBolt,0,'z',6)),.033*Math.cos(angle),.033*Math.sin(angle),.204);
  });
  fit('clutch_pressure_plate','Pressure plate and six springs',batch(turn(.065,.221,.226,M.castAlu,.013),
    turn(.014,.216,.239),...springs),pressure,.55,'The pull rod lifts the pressure plate as the lever comes in.',.53,'Aluminium and spring steel');
  fit('shift_drum','Six-speed selector drum',batch(turn(.023,-.082,.079,M.darkSteel),
    ...[-.05,0,.05].map(z=>at(turn(.024,-.002,.002),0,0,z)),at(wheel(6,.007,.008,.006),0,0,.083)),
    drum,-.24,'The shift shaft indexes the drum to locate three sliding forks.',.54);
  fit('shift_forks','Shift forks and guide rails',batch(...[-.052,0,.052].map((z,i)=>{
    const x=i===1?.077:-.002,y=i===1?.055:.105;
    return batch(line([.01,.021,z],[x,y-.025,z],.005,M.steel),at(turn(.021,-.003,.003,M.steel,.014),x,y,z));
  }),at(turn(.006,-.08,.08),.01,.021)),forks,-.34,'The three fork tips move collars on the two shafts. Travel is schematic.',.34);
  fit('selector_shaft','Gearshift shaft',batch(turn(.007,-.142,.092),line([0,0,.09],[.026,-.012,.09],.006,M.darkSteel)),
    axis('change',V(.649,.347)),-.41,'The external linkage rotates this shaft to index the drum.',.21);
  const pump=axis('pump',V(.832,.257));
  const pumpChain=chainLoop([[c.x,c.y,.0312],[.832,.257,.0312]],80,.118);
  part('oil_pump','Oil and coolant pump drive','cooling',batch(
    at(wheel(31,.00201,.006,.007),0,0,.118),turn(.007,-.149,.122),
    at(wheel(8,.004,.021,.006,M.darkSteel),0,0,-.013),
    ...around(6,a=>{
      const fin=box(.02,.003,.011,.014*Math.cos(a),.014*Math.sin(a),-.14,M.steel);
      fin.rotation.z=a+.35;
      return fin;
    })),[0,-.2,-.12],'The 31:31 chain drive turns the pump shaft at clutch basket speed.','Steel',.62,pump);
  fit('pump_drive_gear','Pump drive sprocket',at(wheel(31,.00201,.006,.012),0,0,.118),basket,.16,
    'The oil and water pumps run whenever the engine turns.',.08);
  fit('pump_chain','Oil pump drive chain',pumpChain.object,engine,.13,
    'Equal sprockets link the basket to the common pump shaft. Estimated 80 links from 94580-25080.',.14);
  return {gears,pumpChain,primary,main,counter,basket,pressure,drum,forks,pump,pair,reduction:a/d};
}

export function drive(s,g,L) {
  const basket=s.crankAngle*g.reduction;
  const selected=g.gears[s.gear-1];
  const wheel=s.rearWheelAngle*L.sprocketR/L.sprocketF;
  const input=basket*(1-s.clutch)+(selected?-wheel/selected.ratio:0)*s.clutch;
  const output=selected?-input*selected.ratio:wheel;
  g.primary.rotation.z=g.pair.angle-s.crankAngle;
  g.basket.rotation.z=g.pair.gap+basket;
  g.pump.rotation.z=basket;
  g.pumpChain.update(basket*31/(2*pi));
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
