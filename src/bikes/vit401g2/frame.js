import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, at, batch, tailTaper } from './layout.js';

function pin(p,z,d,material=M.blackSteel) {
  const head = at(P.bolt({d,len:2*z+d,head:'flange',material}),p.x,p.y,z);
  const nut = at(P.nut({d,type:'flange',material}),p.x,p.y,-z);
  nut.rotation.y = Math.PI;
  return batch(head,nut);
}
function fastener(x,y,z,d=.008) {
  const bolt = at(P.bolt({d,len:.019,head:'allen',material:M.blackSteel}),x,y,z);
  if (z<0) bolt.rotation.y = Math.PI;
  return bolt;
}

function plate(path,z,depth,material,r=.006,holes=[],bevel=.0016) {
  return at(P.plate(P.filletPolygon(path,r),depth,{material,holes,bevel,bevelSegments:2}),0,0,z);
}

function boss(x,y,z,r,length,material,bore=0) {
  return P.tube([[x,y,z-length/2],[x,y,z+length/2]],r,{material,hollow:bore ? r-bore : 0,radial:bore===.011 ? 32 : 16});
}

// Pick points from the scaled MY25 right side, with the MY24 frame fiche
// for the tube junctions and removable lower engine hangers.
export function buildFrame({L,C,part}) {
  const material=powder(C.frame??'#19191b');
  const head=t=>L.headTop.clone().addScaledVector(V(Math.sin(L.rake),-Math.cos(L.rake)),t).toArray();
  const tube=(path,r)=>P.tube(path,r,{material,bendRadius:.038,radial:14});
  const cage=[tube([head(.016),head(.158)],.036),boss(.61,.657,0,.022,.251,material)];
  const tail=[],hardware=[boss(L.shockTop.x,L.shockTop.y,.083,.006,.064,M.steel)];
  for (const s of [-1,1]) {
    const z=s*.126, a=[.606,.509,z], b=[.784,.689,z], c=[.948,.641,z], d=[.984,.758,s*.085];
    cage.push(tube([head(.048),d,b,[.61,.657,z]],.017),
      tube([head(.13),[1.003,.687,s*.099],c,[.78,.555,z],a],.017),
      tube([a,b,c,d],.013),tube([[.61,.657,z],a],.014),
      tube([[.815,.628,s*.099],b],.011),
      // The right hanger is a wide tapered casting (MY24 exhaust detail).
      s<0?tube([c,[.939,.567,z],[.932,.443,s*.102]],.014):
        plate([[.886,.612],[.896,.638],[.962,.650],[.972,.634],[.950,.480],[.947,.428],[.917,.428],[.913,.480]],
          .1245,.016,material,.007,[P.filletPolygon([[.913,.612],[.950,.622],[.938,.566]],.005,2)]),
      plate([[.574,.356],[.574,.459],[.603,.543],[.648,.539],[.618,.445],[.618,.349]],
        z,.024,material,.011,[{x:.597,y:.388,r:.011}]),
      boss(.597,.388,z,.024,.038,material,.010),
      plate([[.588,.633],[.600,.682],[.631,.68],[.631,.646]],.083+s*.021,.01,material));
    for (const p of [L.frontMount,L.rearMount,L.headMount]) {
      const mount=p===L.rearMount ? .126 : .102;
      cage.push(boss(p.x,p.y,mount*s,.018,.036,material,.005));
      hardware.push(fastener(p.x,p.y,(mount+.018)*s,.010));
    }
    const tz=.114*s;
    tail.push(plate([[-.125,.841],[.159,.794],[.48,.735],[.611,.699],[.609,.681],
      [.51,.693],[.384,.638],[.278,.626],[.135,.725],[-.118,.804]],tz,.022,material,.014),
      P.rectTube([[-.114,.827,tz],[.159,.782,tz],[.417,.726,tz],[.548,.698,s*.107],[.608,.659,z]],
        .027,.028,{material,cornerRadius:.006,bendRadius:.045}),
      // The right strut branches off the left one and runs behind
      // the spring, which stands clear in every photo. Hidden joint estimated.
      tube(s<0?[[.346,.642,tz],[.374,.602,s*.141],[.536,.510,s*.141],a]:
        [[.380,.590,-.141],[.395,.590,.021],[.540,.532,.021],[.606,.516,.112]],s<0?.014:.011));
    for (const [x,y] of [[.348,.668],[.176,.749],[.586,.691]]) hardware.push(fastener(x,y,s*.119));
  }
  cage.push(plate([[.567,.279],[.607,.267],[.614,.372],[.578,.385]],-.121,.016,material,
    .008,[{x:.585,y:.279,r:.0065}]),boss(.585,.279,-.126,.006,.037,M.steel),
    plate([[.477,.353],[.48,.392],[.58,.418],[.595,.364]],.137,.013,material));
  hardware.push(fastener(.585,.279,-.144,.012),fastener(.489,.376,.167));
  for(const [x,y] of [[-.084,.825],[.152,.759],[.382,.673]]) tail.push(boss(x,y,0,.013,.228,material));
  const rails=batch(...tail);
  rails.traverse(mesh=>{
    if(!mesh.isMesh) return;
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++) p.setZ(i,p.getZ(i)*tailTaper(p.getX(i)));
  });
  part('frame','Steel trellis','frame',batch(...cage),[0,.34,0],
    'Steering head, triangulated tubes, offset spring seat and engine hangers.','Steel',8.4);
  part('subframe','Cast rear frame','frame',rails,[-.36,.27,0],
    'Separate seat carrier and cross braces.','Aluminium',2.45);
  part('frame_bolts','Frame hardware','hardware',batch(...hardware),[0,.2,.39],
    'Engine and rear frame fasteners with upper strut spindle.','Steel',.36);
}
export function fittings({b,L,part}) {
  const {x,y,z}=L.rearMaster;
  const master = batch(P.tube([[x,.349,z],[x,y,z]],.014,{material:M.blackCastAlu}),
    P.tube([[x,.331,z],[x,.353,z]],.011,{material:M.rubber}),
    boss(x,y,z,.009,.035,M.blackCastAlu));
  const pushrod = b.rig.extra.pushrod = batch(P.tube([[x,.303,z],[x,.347,z]],.004,{material:M.steel}),
    boss(x,.303,z,.007,.025,M.steel,.0035));
  master.add(pushrod);
  part('rear_master','Rear master cylinder','brakes',master,[.01,.14,.35],
    'Pedal clevis, pushrod, boot and hydraulic cylinder.','Aluminium and steel',.24);
  const pivot = b.rig.extra.stand = b.node('stand',b.root,[.585,.279,-.131]);
  part('sidestand','Side stand','controls',P.mirrorZ(P.sidestand({length:.283})),[-.17,-.18,-.34],
    'Folding left parking stand.','Steel',.65,pivot);
}
export {pin,fastener,plate,boss};
