import { MeshStandardMaterial } from 'three';
import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { batch, V } from './layout.js';
import { Z,band,bolt,box,cable,low,panel,sweep,turned } from './systems-mesh.js';
import { primary,tail,vit2Slots } from './workshop.js';

const baked=new MeshStandardMaterial({color:0x977762,roughness:.43,metalness:.76});
const weld=new MeshStandardMaterial({color:0x706158,roughness:.38,metalness:.81});
const shield=powder('#303135'), shell=powder('#222327');
const oval=(a,b)=>P.circlePoints(1,low()?18:32).map(v=>[a*v.x,b*v.y]);
function probe(part,upstream) {
  // 24A6150510 refs 9 and 10 ordered as inferred by networks-vitpilen.js.
  const [base,n]=upstream?[V(.981,.363,.029),V(-.12,.28,1).normalize()]:
    [V(.807,.221,.112),V(.074,1,.43).normalize()];
  const point=d=>base.clone().addScaledVector(n,d);
  const route=upstream?[point(.077),V(.982,.411,.069),V(.973,.498,.066),V(.935,.584,.105)]:
    [point(.077),V(.815,.324,.158),V(.827,.395,.149),V(.832,.467,.123),V(.846,.558,.107),V(.855,.596,.093)];
  part('oxygen_sensor_'+(upstream?'upstream':'downstream'),
    (upstream?'Upstream':'Downstream')+' oxygen sensor','exhaust',batch(
      band(point(.023),n,.013,.012,weld,.008),
      turned(base,n,[[0,.011],[.006,.011],[.006,.025],[.010,.029],[.010,.036],[.008,.038],
        [.007,.053],[.006,.056],[.006,.066],[0,.066]],M.zincBolt),
      turned(point(.035),n,[[0,-.005],[.011,-.005],[.011,.005],[0,.005]],weld,6),
      band(point(.070),n,.005,.016,M.rubber),cable(route,.003),
      box(route.at(-1),.015,.026,.014)),upstream?[.31,.05,.33]:[.06,-.12,.44],
    'Heated lambda probe. Position of this catalogue reference inferred from the Gen 2 exhaust research.',
    'Ceramic and stainless steel',.09);
}
export function buildExhaust({part,L}) {
  const {ports,headerExit}=vit2Slots.exhaust, n=ports[0].dir;
  const flange=L.exhaustPort.clone().addScaledVector(n,.005);
  part('exhaust_gasket','Exhaust flange gasket','exhaust',
    band(L.exhaustPort,n,.024,.004,M.copper,.018),[.29,.19,-.22],
    'Crush seal between the cylinder head and exhaust flange.','Metal',.018);
  const r=p=>p.x>.97 && p.y>.322?.020:
    .020+.009*Math.min(1,Math.max(0,(.322-p.y)/.047))+.003*Math.min(1,Math.max(0,(.65-p.x)/.05));
  const pieces=[
    sweep(primary,P.circlePoints(.020,low()?16:26),baked,{hollow:.0016,scale:(_,i)=>r(primary[i])/.020,up:Z}),
    band(flange,n,.027,.006,weld,.0202),
  ];
  for (const s of [-1,1]) {
    const ear=flange.clone().addScaledVector(Z,s*.032);
    pieces.push(band(ear,n,.010,.006,weld,.004),bolt(ear.clone().addScaledVector(n,.003),n,.008));
  }
  for(const x of [.949,.900,.841,.724,.677]) {
    const i=primary.findIndex(v=>v.x<x), p=primary[i];
    pieces.push(turned(p,p.clone().sub(primary[i-1]),[[r(p)-.001,-.002],[r(p)+.001,-.001],
      [r(p)+.001,.001],[r(p)-.001,.002]],weld,24));
  }
  part('header','LC4c exhaust pipe assembly','exhaust',batch(...pieces),[.32,-.25,.18],
    'Bent front pipe widening into the under-engine double catalyst section. Internal layout estimated.',
    'Stainless steel',2.4);
  probe(part,true);
  probe(part,false);
  const axis=headerExit.dir, joint=L.mufflerIn.clone().addScaledVector(axis,-.029);
  part('exhaust_clamp','Premuffler clamp and gasket','exhaust',batch(
    band(joint,axis,.037,.036,weld,.032),band(joint,axis,.040,.026,M.steel,.036),
    box(joint.clone().add(V(0,.039)),.029,.014,.026,M.steel),bolt(joint.clone().add(V(0,.039,.013)),Z,.008)),
  [-.1,-.38,.29],'Band around the gasketed slip joint.','Steel and graphite',.15);
  const guard=panel([[.638,.204],[.721,.19],[.872,.192],[.921,.218],[.905,.266],
    [.866,.254],[.843,.24],[.699,.24],[.64,.232]],.151,.005,shield,
  [.700,.717,.734].map(x=>P.roundedHull([[x,.213,.005],[x,.223,.005]],null,4)),.011);
  part('header_shield','Vented header guard','exhaust',batch(guard,
    ...[[.664,.217,.078],[.882,.232,.104]].flatMap(([x,y,z])=>[
      band(V(x,y,(z+.151)/2),Z,.009,.151-z,shell),bolt(V(x,y,.154))])),
  [.15,-.17,.41],'Slotted shield on two stand-offs.','Coated steel',.22);

  const tube=sweep(tail,oval(.026,.015),M.darkSteel,{hollow:.002});
  const tip=L.outlet, dir=tip.clone().sub(tail.at(-2)).normalize();
  const lip=sweep([-.012,-.003,0,.001].map(d=>tip.clone().addScaledVector(dir,d)),
    oval(.028,.017),weld,{hollow:.0036,scale:[.95,1,1,.97]});
  const body=panel([[.332,.218],[.379,.193],[.575,.188],[.612,.204],[.607,.253],
    [.570,.295],[.449,.305],[.364,.277]],.002,.115,shell,[],.022);
  part('muffler','Under-engine premuffler','exhaust',batch(body,tube,lip,
    band(joint.clone().addScaledVector(axis,.039),axis,.036,.048,shell,.031),
    ...[.458,.536].map(x=>box(V(x,.245,.061),.018,.097,.011,M.blackSteel,.005))),
  [-.28,-.26,-.12],'One-piece chamber with a short oval outlet facing out to the right.',
  'Coated stainless steel',3.3);
  const opening=P.roundedHull([[.345,.234,.021],[.383,.234,.021]]);
  const outer=panel([[.306,.215],[.338,.198],[.542,.189],[.531,.248],[.432,.294],[.324,.268]],
    .106,.007,shield,[opening],.017);
  const bezel=sweep([.058,.09,.102,.107,.111].map(z=>V(.364,.234,z)),
    oval(.050,.029),shell,{hollow:.009,scale:[1.19,1.05,1,1,.95]});
  part('silencer_protection','Outlet surround and heat covers','exhaust',batch(outer,bezel,
    box(V(.474,.255,.082),.102,.058,.045,shell,.017),
    ...[[.43,.262],[.509,.217],[.452,.207]].map(([x,y])=>bolt(V(x,y,.110)))),
  [-.25,-.11,.36],'Rolled oval surround and shield beneath the right footrest.','Coated steel',.37);
  const stays=[];
  for(const s of [-1,1]) {
    stays.push(panel([[.508,.27],[.56,.268],[.60,.327],[.576,.346],[.544,.314]],s*.062,.009,shell),
      band(V(.578,.322,s*.07),Z,.015,.022,M.rubber),bolt(V(.578,.322,s*.081),V(0,0,s),.008));
  }
  part('silencer_hanger','Premuffler supports','exhaust',batch(...stays),[-.17,-.14,-.38],
    'Paired mounting tabs with resilient bushes.','Steel and rubber',.29);
  const skid=[box(V(.772,.182),.265,.004,.279,shell)];
  for(const s of [-1,1]) skid.push(panel([[.641,.181],[.905,.181],[.989,.246],
    [.989,.262],[.886,.195],[.642,.195]],s*.138,.007,shell),
  box(V(.726,.194,s*.145),.016,.025,.013,M.blackSteel),bolt(V(.726,.195,s*.153),V(0,0,s)));
  part('belly_pan','Lower engine guard','bodywork',batch(...skid),[.05,-.43,0],
    'Shallow tray with rising edges under the exhaust. Profile estimated.','Metal',.59);
}
