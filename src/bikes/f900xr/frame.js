import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, at, batch } from './layout.js';

function pin(p,z,d,mat=M.darkSteel) {
  const head = at(P.bolt({d,len:2*z+d,head:'flange'}),p.x,p.y,z);
  const nut = at(P.nut({d,type:'flange'}),p.x,p.y,-z);
  nut.rotation.y = Math.PI;
  for (const o of [head,nut]) o.traverse(m=>{ if (m.isMesh) m.material = mat; });
  return batch(head,nut);
}
function fastener(x,y,z,d=.008) {
  const bolt = at(P.bolt({d,len:.019,head:'allen'}),x,y,z);
  if (z<0) bolt.rotation.y = Math.PI;
  return bolt;
}

function plate(path,z,depth,material,r=.006,holes=[],bevel=.0016) {
  return at(P.plate(P.filletPolygon(path,r),depth,{material,holes,bevel,bevelSegments:2}),0,0,z);
}

function boss(x,y,z,r,length,material,bore=0) {
  return P.tube([[x,y,z-length/2],[x,y,z+length/2]],r,{material,hollow:bore ? r-bore : 0,radial:bore===.011 ? 32 : 16});
}

// Pressed bridge halves turn inward to meet the headstock. Local return
// flanges follow the window above the crankcase and reinforce the pivot.
export function buildFrame({L,C,part}) {
  const shell = powder(C.frame ?? '#272728'), dark = M.blackSteel;
  const head = t=>L.headTop.clone().addScaledVector(V(Math.sin(L.rake),-Math.cos(L.rake)),t).toArray();
  const bridge = [P.tube([head(.012),head(.154)],.039,{material:shell,hollow:.021})];
  const bolts = [pin(L.shockTop,.032,.012)];
  const tail = [];
  for (const s of [-1,1]) {
    const z = .161*s;
    const cheek = [[.57,.356],[.58,.463],[.525,.506],[.527,.643],
      [.616,.694],[.825,.749],[1.028,.867],[1.052,.762],[1,.594],
      [.87,.513],[.806,.566],[.694,.551],[.684,.451],[.642,.432],
      [.634,.305],[.593,.294]];
    bridge.push(plate(cheek,z,.026,shell,.017,[{x:L.pivot.x,y:L.pivot.y,r:.021}],.004),
      P.rectTube([[.978,.808,s*.16],[1.056,.842,s*.135],[1.132,.898,s*.047],head(.081)],
        .047,.088,{bendRadius:.044,cornerRadius:.009,material:shell}),
      boss(L.pivot.x,L.pivot.y,z,.032,.036,shell,.02),
      P.rectTube([[.57,.627,s*.15],[.585,.655,s*.075],[.585,.655,s*.023]],
        .04,.038,{material:shell,bendRadius:.025}),
      boss(.585,.655,.023*s,.019,.014,shell,.006));
    bolts.push(boss(L.pivot.x,L.pivot.y,s*.18,.019,.014,dark,.011));
    for (const p of [L.frontMount,L.rearMount,L.headMount]) {
      bridge.push(boss(p.x,p.y,s*.152,.023,.066,shell,.006));
      bolts.push(fastener(p.x,p.y,s*.186,.012));
    }
    const rail = (...points)=>P.tube(points,.0115,{material:dark,bendRadius:.025});
    tail.push(rail([.577,.669,s*.151],[.416,.702,s*.126],[.288,.753,s*.126],
      [.185,.818,s*.141],[-.034,.868,s*.127]),
      rail([.552,.497,s*.152],[.388,.603,s*.148],[.155,.753,s*.142],[-.034,.868,s*.127]),
      rail([.282,.672,s*.147],[.25,.78,s*.138]));
    for (const [x,y] of [[.552,.497],[.577,.669]]) {
      tail.push(boss(x,y,z,.017,.041,dark));
      bolts.push(fastener(x,y,s*.182,.01));
    }
  }
  tail.push(boss(.31,.749,0,.012,.256,dark),boss(-.034,.868,0,.012,.259,dark));
  part('frame','Steel bridge frame','frame',batch(...bridge),[.04,.49,0],
    'Welded sheet steel shells use the parallel twin as a load-bearing member.','Steel',11.4);
  part('subframe','Bolted rear frame','frame',batch(...tail),[-.37,.32,0],
    'Triangulated tubular rails support both seats.','Steel',3.3);
  part('frame_hardware','Frame fasteners','hardware',batch(...bolts),[.08,.24,-.39],
    'Engine mounts, subframe bolts and shock pin.','Steel',.71);
}

export function fittings({b,L,part}) {
  const {x,y,z}=L.rearMaster;
  const master = batch(P.tube([[x,.303,z],[x,y,z]],.014,{material:M.castAlu}),
    P.tube([[x,.289,z],[x,.312,z]],.011,{material:M.rubber}),
    boss(x,y,z,.009,.035,M.castAlu));
  const pushrod = b.rig.extra.pushrod = batch(P.tube([[x,.255,z],[x,.31,z]],.004,{material:M.steel}),
    boss(x,.255,z,.007,.025,M.steel,.0035));
  master.add(pushrod);
  part('rear_master','Rear master cylinder','brakes',master,[.01,.14,.35],
    'Pedal clevis, pushrod, boot and hydraulic cylinder.','Aluminium and steel',.24);
  const pivot = b.rig.extra.stand = b.node('stand',b.root,[.623,.246,-.165]);
  part('sidestand','Side stand','controls',P.mirrorZ(P.sidestand({length:.251})),[-.17,-.18,-.34],
    'Folding left parking stand.','Steel',.65,pivot);
  const steel = M.blackSteel;
  const stand = [boss(.622,.239,0,.014,.3,steel,.006),boss(.448,.202,0,.012,.201,steel),
    P.tube([[.392,.212,-.1],[.358,.162,-.171],[.35,.17,-.207]],.008,{material:steel})];
  // the feet fold up behind the silencer, so nothing shows below it from the right
  for (const s of [-1,1]) {
    const z = s*.1;
    stand.push(P.tube([[.622,.239,z],[.47,.202,z],[.387,.215,z]],.013,{material:steel}),
      plate([[.597,.311],[.598,.226],[.642,.225],[.631,.315]],s*.145,.012,steel),
      at(P.roundedBox(.018,.036,.039,.005,{material:steel,segments:1}),.387,.215,z),
      fastener(.622,.239,s*.152,.012));
  }
  part('centerstand','Centre stand','controls',batch(...stand),[-.21,-.28,0],
    'Optional twin-leg stand shown folded.','Steel',1.9);
}

export { pin, fastener, plate, boss };
