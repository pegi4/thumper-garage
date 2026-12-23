import { Mesh, MeshStandardMaterial } from 'three';
import { M, withFinish } from '../../core/materials.js';
import * as P from '../../core/primitives.js';
import { at, batch } from './layout.js';
import { pi, around, turn, line, box, plate } from '../fz6/engine-parts.js';

// Estimate the relief from fiche 11_6696, 11_6697, 11_6778 and 11_6780.
const alloy=withFinish(new MeshStandardMaterial({color:0x242527,metalness:.64,roughness:.48}),'cast');
const enamel=withFinish(new MeshStandardMaterial({color:0x1c1d1f,metalness:.45,roughness:.5}),'cast');
const relief=withFinish(new MeshStandardMaterial({color:0x515457,metalness:.5,roughness:.45}),'cast');
const bolt=P.boltHeadGeometry(.006,'flange');
function screw(x,y,z,side=1) {
  const head=at(new Mesh(bolt,M.zincBolt),x,y,z);
  if(side<0) head.rotation.x=pi;
  return head;
}
function slab(points,d,z,r=.008,m=alloy) {
  return at(plate(P.filletPolygon(points,r,4),d,m,[],.003),0,0,z);
}
// Black covers with a raised diagonal crest (P90373138, P90373153 and fiche 11_6697).
function lid(r,depth,count,side=1,crest=false) {
  const outline=P.circlePoints(r,48);
  const lip=plate(outline,.004,alloy,[],.001);
  const body=P.lathe([[0,0],[r-.009,0],[r-.01,depth-.014],[r-.012,depth-.009],
    [r-.018,depth-.004],[r-.026,depth-.001],[r-.032,depth],[0,depth]],
    {axis:'z',material:enamel,segments:48});
  const bosses=around(count,a=>{
    const x=(r-.007)*Math.cos(a+.18),y=(r-.007)*Math.sin(a+.18);
    return at(batch(turn(.007,0,.011,enamel,0,'z',12),screw(0,0,.011)),x,y);
  });
  const result=batch(lip,body,...bosses,crest
    ? at(plate(P.filletPolygon([[-.38,.80],[-.28,.55],[-.10,.04],[.42,-.44],[.74,-.42],[.80,.02],[.62,.44],[.10,.70]].map(([x,y])=>[x*r*.92,y*r*.92]),.006,4),.008,enamel,[],.003),0,0,depth-.0008)
    : turn(r*.48,depth-.003,depth+.0007,enamel,0,'z',40));
  if(side<0) result.rotation.y=pi;
  return result;
}

// Raised lettering on the two large round covers, made from short casting ribs.
function lettering(x,y,z,side) {
  const strokes={
    B:[[0,0,0,1],[0,1,.75,1],[.75,1,1,.75],[1,.75,.75,.5],[.75,.5,0,.5],[.75,.5,1,.25],[1,.25,.75,0],[.75,0,0,0]],
    M:[[0,0,0,1],[0,1,.5,.42],[.5,.42,1,1],[1,1,1,0]],
    W:[[0,1,.22,0],[.22,0,.5,.58],[.5,.58,.78,0],[.78,0,1,1]],
  };
  return batch(...[...'BMW'].flatMap((key,i)=>strokes[key].map(([a,b,c,d])=>{
    const dx=(c-a)*.010,dy=(d-b)*.013;
    const bar=box(Math.hypot(dx,dy)+.0009,.0019,.0014,
      x+side*((i-1)*.014+(a+c-1)*.005),y+(b+d-1)*.0065,z,relief);
    bar.rotation.z=Math.atan2(dy,side*dx);
    return bar;
  })));
}

export function castings({b,L,part},bank,engine) {
  function shell(id,name,obj,vector,desc,kg,parent=engine,group='engine') {
    part(id,name,group,obj,vector,desc,'Cast aluminium',kg,parent);
  }
  // Narrow left wall behind the drive sprocket. The front cheek spreads
  // out to support the larger crank-end covers and water pump.
  const mounts=[L.rearMount,L.frontMount,L.headMount].flatMap((p,i)=>{
    const [x,y]=[[.704,.438],[.901,.443],[1.021,.581]][i];
    return [at(turn(.018,-.119,.119,alloy,.006),p.x,p.y),
      ...[-1,1].map(s=>line([p.x,p.y,s*.105],[x,y,s*.081],.015,alloy))];
  });
  shell('case_mounts','Crankcase lugs',batch(...mounts),[-.12,.13,-.19],
    'Three through-bolt locations tie the engine into the steel frame.',.78);
  shell('case_upper','Upper crankcase',batch(
    slab([[.660,.364],[.671,.433],[.715,.464],[.825,.463],[.890,.449],[.951,.474],[1.037,.420],[1.059,.365]],.183,.005,.016),
    slab([[.812,.306],[.810,.412],[.842,.506],[.908,.481],[.995,.441],[1.056,.360],[1.044,.300]],.221,.002,.023),
    at(turn(.030,-.089,.096,alloy),.768,.465),
    at(turn(.013,-.092,.096,alloy),.728,.460),
    at(turn(.067,-.088,.093,alloy),L.countershaft.x,L.countershaft.y),
    at(turn(.049,-.090,.097,alloy),L.clutch.x,L.clutch.y),
    at(turn(.094,.097,.130,alloy),L.clutch.x,L.clutch.y),
    at(turn(.058,.096,.137,alloy),L.crank.x,L.crank.y),
    at(turn(.032,-.093,-.074,alloy,.014),L.countershaft.x,L.countershaft.y),
    ...around(6,(_,i)=>line([.691+.053*i,.361,.094],[.708+.053*i,.434,.094],.006,alloy))),
    [0,.08,-.24],'Upper gearbox wall and main bearing saddles, with a projecting right primary chest.',5.3);
  shell('case_lower','Lower crankcase',batch(
    slab([[.660,.366],[1.058,.366],[1.038,.311],[.996,.256],[.721,.256],[.665,.305]],.184,.005,.013),
    box(.381,.004,.191,.856,.365,.005,M.darkSteel),
    at(turn(.053,-.107,.114,alloy),.8524,.3092),
    at(turn(.053,-.107,.114,alloy),1.0147,.3514),
    at(plate(P.roundedHull([[.805,.272,.032],[.8524,.3092,.027]]),.049,alloy,[],.003),0,0,-.088),
    at(turn(.042,.083,.115,alloy),1.015,.35),
    at(turn(.037,.080,.136,alloy,0,'z',32),.722,.283),
    ...[-1,1].flatMap(s=>around(6,(_,i)=>at(turn(.009,.259,.365,alloy,0,'y',12),.730+i*.047,0,s*.088+.005)))),
    [0,-.22,.14],'Lower split carries the selector drum, oil galleries and pump mounting faces.',3.1);
  shell('sump','Integral dry-sump reservoir',batch(
    slab([[.713,.256],[.993,.256],[.974,.235],[.764,.230],[.724,.236]],.169,0,.006),
    box(.281,.005,.184,.853,.256,0),
    ...around(7,(_,i)=>box(.193,.009,.004,.870,.234,(i-3)*.024)),
    at(turn(.010,.224,.233,M.zincBolt,0,'y',6),.770,0,.018)),
    [0,-.38,0],'Oil storage below the scavenged crank chamber. No external tank.',1.11);
  shell('oil_pump_pickup','Sump screen and pickup',batch(
    box(.052,.006,.053,.805,.248,-.045,M.darkSteel),
    at(turn(.011,.248,.273,alloy,.007,'y'),.805,0,-.045),
    ...around(8,(_,i)=>box(.003,.002,.050,.784+i*.006,.244,-.045,M.steel))),
    [0,-.29,-.15],'Suction screen beneath the two oil pump stages.',.16);
  const bores=L.cylZ.map(z=>({x:0,y:-z,r:.043,n:48}));
  const block=(w,h,d,y,material)=>{
    const o=at(plate(P.roundedRectPoints(w,d,.018,5),h,material,bores),0,y);
    o.rotation.x=-pi/2;
    return o;
  };
  shell('cylinder_block','Twin 86 mm cylinders',batch(
    block(.112,.121,.203,.1375,alloy),block(.122,.005,.208,.196,M.castAlu),
    block(.122,.006,.208,.080,alloy),
    ...[-1,1].flatMap(s=>[-.093,0,.093].map(z=>at(turn(.009,.080,.196,alloy,0,'y',12),s*.053,0,z)))),
    [.14,.18,-.21],'The two bores belong to the upper engine housing. Remove this section to inspect piston motion.',3.1,bank);
  const ports=[];
  for(const z of L.cylZ) {
    for(const side of [-1,1]) {
      const o=at(turn(side<0?.029:.024,.049,side<0?.083:.073,M.castAlu,side<0?.024:.019,'y'),0,side<0?.235:.225,z);
      o.rotation.z=-side*pi/2;
      ports.push(o);
    }
  }
  shell('cylinder_head','Liquid-cooled eight-valve head',batch(
    slab([[-.055,.198],[.055,.198],[.075,.25],[.078,.296],[-.078,.296],[-.075,.25]],.205,0,.008),
    box(.116,.002,.204,0,.199,0,M.darkSteel),...ports,
    ...[.214,.238,.264].map(y=>box(.128,.004,.212,0,y,0)),
    ...[-1,1].map(s=>at(turn(.0035,-.091,.091,M.steel),s*.0598,.27945))),
    [.08,.32,-.24],'Cross-flow ports and two overhead cams with outboard finger pivots.',5.56,bank);
  shell('valve_cover','Twin-cam head cover',batch(
    box(.150,.005,.231,0,.294,-.012,M.darkSteel),
    slab([[-.075,.295],[.075,.295],[.074,.322],[.042,.335],[.012,.318],[-.012,.318],[-.042,.335],[-.074,.322]],.231,-.012,.006,enamel),
    ...L.cylZ.map(z=>at(turn(.014,.313,.318,M.blackPlastic,.008,'y',16),0,0,z)),
    ...[-1,1].flatMap(s=>[-.090,0,.090].map(z=>at(turn(.006,.328,.337,M.zincBolt,0,'y',6),s*.042,0,z)))),
    [.18,.47,.12],'Gasketed cam cover with twin plug wells.',1.24,bank);
  shell('timing_cover','Timing chain tunnel',batch(
    at(plate(P.roundedHull([[0,0,.036],[.061,.213,.012],[.037,.303,.039],[-.037,.303,.039],[-.093,.151,.019]]),.025,alloy,[],.002),0,0,-.112),
    at(turn(.016,-.126,-.096,alloy),-.025,.041),
    ...[-1,1].flatMap(s=>[.075,.152,.227].map(y=>screw(s*(.022+y*.15),y,-.125,-1)))),
    [.21,.04,-.37],'Encloses the toothed chain, its guides and tensioner.',.91,bank);
  shell('alternator_cover','Generator cover',batch(at(lid(.085,.056,9,-1,true),.924,.367,-.125),
    lettering(.912,.363,-.1855,-1),at(turn(.019,.426,.451,enamel,.011,'y'),.924,0,-.146)),
    [.15,0,-.42],'Left crank-end cover supports the stator and filler.',1.03);
  part('oil_filler','Oil filler and dipstick','engine',batch(
    at(turn(.017,.451,.463,M.blackPlastic,0,'y',14),.924,0,-.146),
    box(.029,.008,.006,.924,.465,-.146,M.blackPlastic),
    box(.005,.120,.001,.924,.391,-.146,M.steel)),
    [-.04,.23,-.26],'The level gauge withdraws with the cap on the left generator housing.','Polymer and steel',.05,engine);
  shell('clutch_cover','Clutch cover and release arm',batch(at(lid(.097,.065,10,1,true),.793,.390,.130),
    lettering(.812,.392,.1995,1),
    line([.793,.412,.181],[.793,.482,.181],.008,alloy),
    line([.793,.482,.181],[.775,.481,.156],.006,M.darkSteel)),
    [-.14,.02,.58],'Right-hand clutch housing and cable release.',1.41,engine,'drivetrain');
  const rotor=at(P.flywheelRotor({od:.12,depth:.043}),0,0,-.128);
  rotor.rotation.y=pi;
  part('alternator_rotor','Alternator rotor','electrical',batch(rotor),[.11,-.04,-.31],
    'Crank-driven magnet bell spins around fixed copper windings.','Steel and magnets',1.47,b.rig.crank);
  part('stator','Generator stator','electrical',at(batch(P.stator({od:.091,id:.043,poles:18})),.924,.367,-.154),[.11,-.04,-.38],
    'Three-phase stator bolted to the generator cover.','Copper and laminated steel',.82,engine);
  const starter=at(batch(P.starterMotor({dia:.056,length:.100})),.844,.467,-.065);
  starter.rotation.y=pi;
  part('starter_motor','Electric starter','electrical',starter,[-.14,.14,-.27],
    'Starter motor above the gearbox. Its pinion disengages when the engine starts.','Steel and copper',1.36,engine);
  shell('water_pump','Water pump cover and ports',batch(at(lid(.041,.032,5),1.015,.351,.114),
    line([1.018,.378,.131],[1.018,.397,.131],.013,enamel),
    line([1.015,.350,.135],[1.035,.350,.135],.013,enamel),
    line([1.052,.512,.092],[1.076,.501,.104],.013,alloy)),
    [.03,-.21,.31],'The right-side volute encloses the centrifugal impeller.',.49,engine,'cooling');
  const cooler=batch(...around(9,(_,i)=>at(plate(P.roundedRectPoints(.087,.062,.010,4),.0025,enamel),0,0,i*.0036)),
    ...[-1,1].flatMap(s=>[-1,1].map(t=>screw(s*.034,t*.022,.030))));
  cooler.rotation.y=pi/2;
  shell('oil_cooler','Oil heat exchanger',at(cooler,.993,.300,0),[.21,-.08,0],
    'Stacked plates on the front crankcase exchange heat with the coolant.',.37,engine,'cooling');
  const filter=batch(turn(.031,0,.067,M.blackSteel),turn(.032,.009,.014,M.darkSteel),
    turn(.029,.063,.071,M.blackSteel,0,'z',14));
  filter.rotation.y=pi/2;
  part('oil_filter','Oil filter','engine',at(filter,.976,.293,-.078),[.22,-.14,-.12],
    'Replaceable spin-on cartridge.','Steel and filter media',.32,engine);
}
