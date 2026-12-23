import { CatmullRomCurve3, MeshStandardMaterial } from 'three';
import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { batch, V } from './layout.js';
import { Z,band,bolt,box,cable,low,panel,sweep,turned } from './systems-mesh.js';
import { primary,tail,vit2Slots } from './workshop.js';

const baked=new MeshStandardMaterial({color:0x6b605b,roughness:.47,metalness:.78});
const dark=new MeshStandardMaterial({color:0x2b2828,roughness:.5,metalness:.6});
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
  // Bright pipe below the head, heat-darkened chamber under the engine.
  const split=primary.findIndex(p=>p.y<.335);
  const pipe=(from,to,material)=>{
    const run=primary.slice(from,to);
    return sweep(run,P.circlePoints(.020,low()?16:26),material,{hollow:.0016,scale:(_,i)=>r(run[i])/.020,up:Z});
  };
  const pieces=[
    pipe(0,split+1,baked),pipe(split,primary.length,dark),
    band(flange,n,.027,.006,weld,.0202),
  ];
  for (const s of [-1,1]) {
    const ear=flange.clone().addScaledVector(Z,s*.032);
    pieces.push(band(ear,n,.010,.006,weld,.004),bolt(ear.clone().addScaledVector(n,.003),n,.008));
  }
  for(const x of [.949,.900,.841,.724,.677]) {
    const i=primary.findIndex(v=>v.x<x), p=primary[i];
    pieces.push(turned(p,p.clone().sub(primary[i-1]),[[r(p)-.001,-.002],[r(p)+.001,-.001],
      [r(p)+.001,.001],[r(p)-.001,.002]],dark,24));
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
  // Rolled shell around the outside of the chamber.
  const run=primary.filter(p=>p.x>.655&&p.x<.945&&p.y<.25), arcs=low()?5:9;
  const wrap=(i,angle,lift)=>{
    const t=run[Math.min(run.length-1,i+1)].clone().sub(run[Math.max(0,i-1)]).normalize();
    const out=Z.clone().addScaledVector(t,-t.z).normalize(), up=t.clone().cross(out);
    if(up.y<0) up.negate();
    return run[i].clone().addScaledVector(out,Math.cos(angle)*(r(run[i])+lift))
      .addScaledVector(up,Math.sin(angle)*(r(run[i])+lift));
  };
  const angles=Array.from({length:arcs},(_,k)=>-1.45+k/(arcs-1)*1.92);
  const guard=P.loft(run.filter((_,i)=>!(i%2)||i===run.length-1).map(p=>{
    const i=run.indexOf(p);
    return [...angles.map(a=>wrap(i,a,.0085)),...angles.slice().reverse().map(a=>wrap(i,a,.005))];
  }),{material:shield});
  const surface=x=>{
    const i=run.findIndex(p=>p.x<=x),a=wrap(i-1,0,.0085),b=wrap(i,0,.0085);
    return a.lerp(b,(a.x-x)/(a.x-b.x));
  };
  part('header_shield','Vented header guard','exhaust',batch(guard,
    ...[.712,.732,.752].map(x=>{const p=surface(x);
      return panel(P.roundedHull([[p.x,p.y-.006,.004],[p.x,p.y+.006,.004]],null,4),p.z,.0012,weld,[],0);}),
    ...[.682,.868].map(x=>{const p=surface(x);return bolt(p);})),
  [.15,-.17,.41],'Rolled guard with three vents over the catalyst section.','Coated steel',.22);

  const tube=sweep(tail,oval(.026,.015),M.darkSteel,{hollow:.002});
  const tip=L.outlet, dir=tip.clone().sub(tail.at(-2)).normalize();
  const lip=sweep([-.012,-.003,0,.001].map(d=>tip.clone().addScaledVector(dir,d)),
    oval(.028,.017),weld,{hollow:.0036,scale:[.95,1,1,.97]});
  const block=P.superellipsePoints(2,2,5,low()?16:28);
  const body=P.loft([[.328,.224,.262,.038],[.334,.212,.274,.049],[.352,.201,.284,.055],[.385,.193,.294,.0575],
    [.450,.189,.303,.0575],[.555,.188,.296,.0575],[.594,.196,.276,.051],[.612,.207,.256,.040]].map(([x,y0,y1,w])=>
    block.map(p=>V(x,(y0+y1)/2+p.y*(y1-y0)/2,.002+p.x*w))),{material:shell});
  part('muffler','Under-engine premuffler','exhaust',batch(body,tube,lip,
    band(joint.clone().addScaledVector(axis,.039),axis,.036,.048,shell,.031),
    ...[.458,.536].map(x=>box(V(x,.245,.061),.018,.097,.011,M.blackSteel,.005))),
  [-.28,-.26,-.12],'One-piece chamber with a short oval outlet facing out to the right.',
  'Coated stainless steel',3.3);
  // Heat cover drawn as nested outlines around the outlet, so the flank rolls
  // into an oval mouth. Depth tapers towards the clamp.
  const mouth=[.354,.238], steps=low()?28:56;
  const around=points=>Array.from({length:steps},(_,k)=>{
    const a=k/steps*Math.PI*2,c=Math.cos(a),q=Math.sin(a);
    let hit=0;
    points.forEach((p,i)=>{
      const n=points[(i+1)%points.length],x=p.x-mouth[0],y=p.y-mouth[1],dx=n.x-p.x,dy=n.y-p.y;
      const det=dx*q-dy*c;
      if(Math.abs(det)<1e-12) return;
      const u=(y*c-x*q)/det,t=(dx*y-dy*x)/(dx*q-dy*c);
      if(u>=-1e-6&&u<=1+1e-6&&t>hit) hit=t;
    });
    return [c*hit,q*hit];
  });
  const skinLine=around(P.filletPolygon([[.258,.246],[.268,.216],[.310,.199],[.420,.193],[.540,.187],[.572,.200],
    [.568,.262],[.530,.288],[.430,.308],[.330,.314],[.286,.296]],.016,4));
  const oral=around(P.roundedHull([[.324,.236,.021],[.386,.240,.021]]));
  const ring=(t,scale,z)=>skinLine.map(([x,y],i)=>{
    const [ox,oy]=oral[i],px=mouth[0]+(x+(ox-x)*t)*scale,py=mouth[1]+(y+(oy-y)*t)*scale;
    const k=Math.max(0,Math.min(1,(px-.41)/.16));
    return V(px,py,z*(1-.26*k*k*(3-2*k)));
  });
  const cover=P.loft([ring(0,.97,.080),ring(0,1,.090),ring(0,.985,.108),ring(0,.94,.122),ring(.22,1,.131),
    ring(.5,1,.135),ring(.86,1,.135),ring(.97,1,.132),ring(1,.97,.126),ring(1,.93,.104)],{material:shell});
  part('silencer_protection','Outlet surround and heat covers','exhaust',batch(cover,
    ...[[.448,.282],[.512,.222]].map(([x,y])=>bolt(V(x,y,.1245-.13*Math.max(0,x-.455)),Z,.005))),
  [-.25,-.11,.36],'Sculpted cover rolled into an oval mouth beneath the right footrest.','Coated steel',.37);
  const stays=[];
  for(const s of [-1,1]) {
    stays.push(panel([[.508,.27],[.56,.268],[.60,.327],[.576,.346],[.544,.314]],s*.062,.009,shell),
      band(V(.578,.322,s*.07),Z,.015,.022,M.rubber),bolt(V(.578,.322,s*.081),V(0,0,s),.008));
  }
  part('silencer_hanger','Premuffler supports','exhaust',batch(...stays),[-.17,-.14,-.38],
    'Paired mounting tabs with resilient bushes.','Steel and rubber',.29);
  // Slim tray. The left wall rises beside the sump, the right lip stays low
  // under the catalyst section. The nose draws in and rolls up into a rounded
  // prow. Stations: x, floor, left rim, right rim, half widths left and right.
  const stations=[[.642,.182,.200,.193,.142,.138],[.70,.180,.212,.191,.142,.138],[.80,.180,.224,.191,.142,.138],
    [.88,.184,.234,.196,.141,.136],[.94,.198,.243,.214,.134,.128],[.982,.217,.251,.236,.116,.110],[1.008,.236,.258,.252,.090,.086]];
  const arc=low()?2:4;
  const line=([x,y,left,right,zl,zr],t)=>{
    const turn=(z,top,s)=>Array.from({length:arc+1},(_,i)=>{
      const a=i/arc*Math.PI/2, h=Math.min(.024,(top-y)*.8);
      return V(x,y+t+(h-t)*(1-Math.sin(a)),s*(z-t-(.026-t)*(1-Math.cos(a))));
    });
    return [V(x,left,-zl+t),...turn(zl,left,-1),...turn(zr,right,1).reverse(),V(x,right,zr-t)];
  };
  const rings=stations.map(r=>[...line(r,0),...line(r,.004).reverse()]);
  const traces=rings[0].map((_,j)=>new CatmullRomCurve3(rings.map(r=>r[j])).getPoints((low()?1:2)*(rings.length-1)));
  const tray=traces[0].map((_,i)=>traces.map(t=>t[i]));
  const skid=[P.loft(tray,{material:shell}),band(V(.80,.207,-.1425),Z,.011,.004,M.blackSteel),
    bolt(V(.80,.207,-.1445),V(0,0,-1),.006)];
  part('belly_pan','Lower engine guard','bodywork',batch(...skid),[.05,-.43,0],
    'Slim tray with a taller left wall and rounded, turned-up nose. Profile estimated.','Metal',.59);
}
