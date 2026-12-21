// 5VX6. Hand-faired stations in mm, estimated from the 2005 press views
// and S1 photos. Only the overall dimensions / seat datum are specified.
import { CatmullRomCurve3, DoubleSide, Mesh, MeshStandardMaterial, Raycaster, SphereGeometry } from 'three';
import { M, paint, plastic } from '../../core/materials.js';
import * as P from '../../core/primitives.js';
import { V, batch } from './layout.js';

const mm = ([x,y,z=0]) => V(x/1000,y/1000,z/1000);
const samples = (n,fn) => Array.from({length:n+1},(_,i)=>fn(i/n,i));
const curve = (points,n,closed=false) => new CatmullRomCurve3(points,closed).getPoints(n);
const sided = mat => Object.assign(mat.clone(),{side:DoubleSide});
const satin = sided(M.blackPlastic);
const dark = sided(plastic(0x191c24,{gloss:true}));
const silver = sided(new MeshStandardMaterial({color:0xd9e4ed,roughness:.19,metalness:.76}));
const signal = new MeshStandardMaterial({color:0xff8705,roughness:.24,emissive:0x582100});
const red = sided(new MeshStandardMaterial({color:0xcc0012,emissive:0x500004,roughness:.21}));
const glass = (color,opacity) => new MeshStandardMaterial({color,opacity,transparent:true,
  depthWrite:false,roughness:.095,metalness:.21,side:DoubleSide});
const screen = glass(0x4b5972,.43), clear = glass(0xbde0fc,.17);

function grid(material,rows) {
  return new Mesh(new P.GeoBuilder().grid(rows).build(),material);
}
function surface(material,s,rows,n=12,k=3) {
  const traces = rows.map(row=>curve(row.map(([x,y,z])=>mm([x,y,s*z])),n));
  return grid(material,samples(n,(_,i)=>curve(traces.map(row=>row[i]),(rows.length-1)*k)));
}
function rod(material,r,path,end=r) {
  return P.tube(path.map(mm),r/1000,{material,segments:path.length===2?1:path.length*2,
    radial:8,rEnd:end/1000});
}
function oval(material,pos,x,y,z) {
  const m = new Mesh(new SphereGeometry(1,16,10),material);
  m.position.copy(mm(pos));
  m.scale.set(x/1000,y/1000,z/1000);
  return m;
}
function block(material,pos,w,h,d,r=2) {
  const m = P.roundedBox(w/1000,h/1000,d/1000,r/1000,{material,segments:2});
  m.position.copy(mm(pos));
  return m;
}
function sideBolt(x,y,z) {
  const m=P.bolt({d:.005,len:.009,head:'allen'});
  m.position.copy(mm([x,y,z]));
  if(z<0) m.rotation.y=Math.PI;
  return m;
}

// The brow, glass and chin share the same two swept edges. Each reflector
// curves back from the lip, with alternating horizontal optical facets.
const lower = [[1539,851,10],[1538,850,42],[1526,853,101],[1499,862,149],[1467,886,181],[1413,947,199],[1389,986,202]];
const upper = [[1537,859,10],[1520,894,42],[1485,941,101],[1449,971,149],[1417,987,181],[1398,994,199],[1386,993,202]];
function optic(ctx,s,side) {
  const lo = curve(lower.map(mm),24), hi = curve(upper.map(mm),24);
  function face(i,t,depth) {
    const p = lo[i].clone().lerp(hi[i],t);
    p.x += depth/1000;
    p.z *= s;
    return p;
  }
  const bowl=[], lens=[];
  for(let j=0;j<=12;j++) {
    const t=j/12;
    bowl.push(samples(24,(u,i)=>face(i,t,-4-4*t*(1-t)*(57*Math.sin(Math.PI*u)**.65+(j%2)*3))));
    lens.push(samples(24,(u,i)=>face(i,t,1+27*t*(1-t)*Math.sin(Math.PI*u))));
  }
  const parts=[grid(silver,bowl),grid(clear,lens),oval(satin,[1370,898,s*104],43,49,66),
    rod(M.blackPlastic,22,[[1327,895,s*95],[1415,895,s*95]]),
    rod(M.chrome,19,[[1428,896,s*95],[1458,896,s*95]],14),
    oval(M.zincBolt,[1462,896,s*95],14,14,14),
    oval(M.polishedAlu,[1438,941,s*164],13,16,10)];
  const lip=[...lens[0],...lens.at(-1).slice().reverse()];
  parts.push(P.tube(lip,.004,{closed:true,material:M.rubber,segments:56,radial:6}));
  for(const j of [2,3,4,8,9,10]) {
    const row=bowl[j].slice(4,22).map(v=>V(v.x+.001,v.y,v.z));
    parts.push(P.tube(row,.0011,{material:M.polishedAlu,segments:18,radial:5}));
  }
  for(const start of [3,16,19,21]) {
    const facet=bowl.slice(3,10).map(row=>row.slice(start,start+2)
      .map((v,i)=>V(v.x+(i?.005:.001),v.y,v.z)));
    parts.push(grid(silver,facet));
  }
  ctx.part('headlight_'+side,'Headlamp ('+side+')','electrical',batch(...parts),[.57,.14,.26*s],
    'Swept halogen reflector, bulb socket, perimeter seal and clear cover.','Polycarbonate and metallised resin',.85);
}

function mirror(ctx,s,side) {
  const pod = [1362,1144,s*311];
  const shell = oval(satin,pod,38,43,65), pane = oval(silver,[1337,1143,s*306],7,34,54);
  for(const mesh of [shell,pane]) {
    mesh.rotation.order='YXZ';
    mesh.rotation.y=-s*.21;
    mesh.rotation.x=-s*.18;
  }
  ctx.part('mirror_'+side,'Mirror ('+side+')','bodywork',batch(
    oval(satin,[1333,1024,s*176],38,20,27),
    rod(satin,23,[[1341,1024,s*179],[1347,1062,s*207]],13),
    rod(satin,11,[[1347,1059,s*204],[1350,1100,s*238],[1355,1134,s*274]],9),
    shell,pane),[.17,.27,.39*s],'Folding stalk mounted on the upper cowling.','Resin and glass',.33);
}
function indicator(ctx,s,side,front) {
  const [a,h,z,w] = front?[1213,748,224,293]:[-284,757,49,188];
  const d=front?1:-1;
  ctx.part((front?'front':'rear')+'_indicator_'+side,(front?'Front':'Rear')+' flasher ('+side+')','electrical',batch(
    rod(M.rubber,13,[[a,h,s*z],[a,h,s*(w-22)]],10),
    oval(satin,[a-7*d,h,s*w],21,23,39),
    oval(signal,[a+6*d,h,s*w],18,21,38),
    rod(signal,1.3,[[a+15*d,h,s*(w-29)],[a+24*d,h,s*w],[a+15*d,h,s*(w+29)]])
  ),[.13*d,0,.52*s],'Amber lens on a short flexible stem.','Resin and rubber',.13);
}
// Hand-drawn slanted wordmark projected onto the double curvature of the visor.
function lettering(panel,s) {
  const paths=[
    [[0,0],[0,13],[12,13]],[[0,7],[9,7]],
    [[12,0],[15,13],[25,13],[25,0]],[[14,5],[25,5]],
    [[29,13],[43,13],[29,0],[43,0]],
    [[60,13],[47,13],[47,0],[60,0]],[[47,7],[57,7]],
    [[64,0],[64,13],[76,13],[76,7],[66,7],[76,0]],
  ];
  const ray=new Raycaster();
  function point(x,y) {
    ray.set(mm([1148+s*(x+.48*y-40),811+y-.12*s*(x-40),350*s]),V(0,0,-s));
    const hit=ray.intersectObject(panel)[0];
    if(hit) return hit.point.add(V(0,0,s*.001));
  }
  const glyphs=[];
  for(const path of paths)for(let i=1;i<path.length;i++){
    const [x,y]=path[i-1],[u,v]=path[i];
    const corners=Math.abs(u-x)>Math.abs(v-y)?
      [[x,y-1],[u,v-1],[x,y+1],[u,v+1]]:[[x-1.25,y],[u-1.25,v],[x+1.25,y],[u+1.25,v]];
    const pts=corners.map(([a,b])=>point(a,b));
    if(pts.every(Boolean))glyphs.push(grid(silver,[pts.slice(0,2),pts.slice(2)]));
  }
  return glyphs;
}
function fairing(ctx,body,trim) {
  const main=[], stay=[], shield=[];
  const ridge=[[1542,842,0],[1536,840,55],[1515,840,117],[1470,849,168],[1393,873,206],[1330,892,226]];
  const chin=[[1457,790,0],[1444,789,59],[1419,784,113],[1372,760,156],[1302,714,190],[1263,687,207]];
  const crown=[[1440,1017,0],[1422,1034,60],[1391,1047,119],[1342,1047,168],[1301,1035,194],[1280,1025,204]];
  const brow=[[1510,922,0],[1486,947,60],[1455,975,116],[1413,997,166],[1375,1012,197],[1336,1024,211]];
  const corner=[1376,956,218];
  for(const s of [-1,1]) {
    const side=s<0?'left':'right';
    optic(ctx,s,side);
    mirror(ctx,s,side);
    indicator(ctx,s,side,true);
    main.push(surface(trim,s,[chin,[[1517,820,0],[1507,817,60],[1480,815,116],[1429,821,166],[1372,847,204],[1309,868,224]],ridge,[ [1539,851,0],...lower]]),
      surface(trim,s,[[[1537,859,0],...upper],brow,crown]),
      surface(trim,s,[[[1539,851,0],lower[0]],[[1537,859,0],upper[0]]],2),
      surface(trim,s,[[ridge.at(-1),corner,lower.at(-1)],
        [[1315,927,232],[1353,974,216],upper.at(-1)],
        [[1278,954,222],crown.at(-1),brow.at(-1)]]),
      surface(satin,s,[crown,[[1327,958,0],[1314,969,92],[1285,998,144],[1243,1003,182],[1204,975,202],[1185,910,211]]]),
      surface(satin,s,[chin,[[1334,819,0],[1321,819,82],[1297,800,123],[1260,771,152],[1222,730,180],[1191,715,199]]]));
    const sweep=[[1009,906,209],[1062,928,227],[1170,937,247],[1278,922,244],ridge.at(-1)];
    const hem=[[969,794,202],[1058,740,216],[1155,701,225],[1226,685,218],chin.at(-1)];
    const cheek=[[982,796,206],[1060,766,226],[1156,763,239],[1247,810,248],[1309,868,224]];
    const slash=[[1013,904,212],[1062,899,235],[1162,871,249],[1263,838,254],[1324,881,226]];
    const crest=[[1041,919,203],[1152,953,211],[1240,964,209],crown.at(-1),upper.at(-1)];
    const inset=surface(dark,s,[
      [[982,796,210],[1060,766,231],[1156,763,244],[1247,810,252]],
      [[1055,841,237],[1107,819,250],[1173,804,259],[1254,831,259]],
      [[1013,904,216],[1062,899,240],[1162,871,254],[1263,838,259]]]);
    const panels=[surface(body,s,[hem,cheek,slash,sweep],16),
      surface(trim,s,[sweep,[[1025,915,208],[1112,938,226],[1204,952,223],[1288,955,219],corner],crest]),
      inset,...lettering(inset,s),
      surface(satin,s,[hem,[[1009,825,199],[1088,839,197],[1193,845,185],[1252,821,180],[1261,751,183]],crest]),
      sideBolt(1036,791,s*231),sideBolt(1072,881,s*245),
      rod(body,3,sweep.map(([x,y,z])=>[x,y,s*z]))];
    ctx.part('fairing_'+side,'Side visor ('+side+')','bodywork',batch(...panels),[.11,.1,s*.53],
      'Painted side blade, inset deflector and inner return around the steering head.','ABS',.64);
    stay.push(rod(M.blackSteel,9,[[1178,842,s*13],[1245,863,s*14],[1286,902,s*57],[1316,1011,s*176]]),
      rod(M.blackSteel,7,[[1300,941,s*92],[1212,890,s*196],[1069,879,s*226]]));
  }
  // Split uprights keep the meter connector clear between the mounting feet.
  for(const s of [-1,1]) {
    const tab=block(M.blackSteel,[1292,936,s*40],10,25,14,3);
    tab.rotation.z=-.63;
    stay.push(tab,rod(M.blackSteel,8,[[1296,936,s*43],[1286,902,s*57]]));
  }
  ctx.part('fairing_stay','Front cowling stay','frame',batch(...stay),[.29,.2,0],
    'Triangulated support for the meter, mirrors and headlamps.','Steel',.78);
  ctx.part('fairing_upper','Upper cowling','bodywork',batch(...main),[.49,.28,0],
    'Twin headlamp apertures, chin spoiler and inner dash surround.','ABS',1.14);
  const rows=samples(12,t=>samples(20,u=>{
    const v=2*u-1;
    return mm([1546-324*t+46*Math.sin(Math.PI*t)-v*v*(10+70*t-36*t**3),853+360.5*t+v*v*(43*Math.sin(Math.PI*t)-46*t**3),v*(9+153*Math.sin(1.95*t))]);
  }));
  shield.push(grid(screen,rows),P.tube(rows.at(-1),.0017,{material:dark,radial:6,segments:20}));
  for(const i of [0,20]) {
    shield.push(P.tube(rows.map(row=>row[i]),.002,{material:dark,radial:6,segments:14}));
    for(const j of [2,3,5]) {
      const pin=oval(M.anodizedBlack,[0,0],6,6,6);
      pin.position.copy(rows[j][i]);
      const {x,y,z}=pin.position;
      shield.push(pin,rod(M.rubber,4,[[x*1000,y*1000,z*1000],[x*1000-35,y*1000-18,z*1000]]));
    }
  }
  ctx.part('windscreen','Windscreen','bodywork',batch(...shield),[.22,.54,0],
    'Swept smoke-tinted screen with rolled edge. Nominal height 1215 mm.','Acrylic',.59);
  ctx.headlight=V(1.51,.895,0);
}

// Longitudinal loft with a mirrored cross-section, starting and ending
// on the centre plane. Interpolate each longitudinal feature independently.
function shell(material,sections) {
  const traces=sections.map(([x,...points])=>points.map(([y,z])=>mm([x,y,z])));
  const lines=traces[0].map((_,i)=>curve(traces.map(row=>row[i]),(sections.length-1)*3));
  const rings=lines[0].map((_,i)=>{
    const a=lines.map(row=>row[i]);
    return curve([...a,...a.slice(1,-1).reverse().map(v=>V(v.x,v.y,-v.z))],(a.length-1)*4,true).slice(0,-1);
  });
  return new Mesh(P.loftRingsGeometry(rings),material);
}
function tank(ctx,body) {
  // x, crown, shoulder, widest point, knee pocket, pinch weld, tunnel
  const tank=shell(body,[
    [557,[785,0],[784,16],[778,28],[767,27],[762,24],[761,20],[761,0]],
    [589,[847,0],[842,48],[808,92],[769,101],[738,86],[729,79],[729,0]],
    [658,[937,0],[924,80],[885,129],[830,132],[745,113],[714,109],[746,0]],
    [737,[982,0],[974,99],[937,158],[890,166],[790,134],[745,130],[839,0]],
    [817,[995,0],[988,112],[945,182],[894,192],[837,171],[786,156],[864,0]],
    [883,[996,0],[986,119],[935,194],[878,201],[828,192],[798,172],[856,0]],
    [933,[989,0],[973,120],[921,186],[871,190],[826,180],[805,153],[855,0]],
    [982,[958,0],[940,104],[897,156],[862,163],[835,148],[817,120],[846,0]],
    [1012,[920,0],[911,69],[885,108],[856,110],[843,100],[837,69],[844,0]],
    [1025,[889,0],[887,38],[877,49],[866,51],[859,47],[856,42],[856,0]],
  ]);
  // Level the bolted pump land around the 74 mm flange under the tank.
  const pan=tank.geometry.attributes.position;
  for(let i=0;i<pan.count;i++){
    const r=Math.hypot(pan.getX(i)-.655,pan.getZ(i));
    if(r>.068||pan.getY(i)>.806)continue;
    const blend=Math.max(0,Math.min(1,(.068-r)/.031));
    pan.setY(i,pan.getY(i)+(.748-pan.getY(i))*blend);
  }
  tank.geometry.computeVertexNormals();
  const parts=[tank,rod(M.blackSteel,9,[[614,727,-112],[614,727,112]])];
  for(const s of [-1,1]) {
    // Black tank skirt follows the frame spar and wraps the rear hinge.
    parts.push(surface(satin,s,[
      [[501,728,143],[526,748,130],[560,784,105],[597,831,68],[650,774,96],[747,789,118],[835,832,155]],
      [[501,698,157],[525,710,157],[561,720,153],[599,737,103],[658,723,112],[745,755,132],[835,805,160]],
      [[504,688,165],[524,700,166],[560,697,157],[600,679,136],[658,696,135],[746,730,139],[835,774,145]]
    ],20));
    const z=s*201;
    parts.push(rod(M.rubber,24,[[884,886,s*190],[884,886,z]]),
      rod(silver,22,[[884,886,z],[884,886,z+s*2]]),
      rod(dark,19,[[884,886,z+s*2],[884,886,z+s*3]]));
    // Three interlocking tuning forks on the tank medallion.
    for(let i=0;i<3;i++) {
      const a=i*Math.PI*2/3;
      const symbol=([x,y])=>[884+x*Math.cos(a)-y*Math.sin(a),886+x*Math.sin(a)+y*Math.cos(a),z+s*4];
      parts.push(rod(silver,1.35,[[0,-16],[0,2]].map(symbol)),
        rod(silver,1.15,[[-4,15],[-4,5],[0,2],[4,5],[4,15]].map(symbol)));
    }
  }
  ctx.part('fuel_tank','19.4 L tank','fuel',batch(...parts),[0,.62,0],
    'Pressed knee scallops and a raised underside over the air cleaner. Includes 3.6 L reserve.','Painted steel',4.2);
  const cap=[rod(M.rubber,58,[[852,986],[852,998]]),rod(M.aluminum,55,[[852,998],[852,1001]]),
    rod(M.anodizedBlack,40,[[852,1001],[852,1003]]),rod(M.steel,37,[[852,1003],[852,1005]]),
    block(M.aluminum,[849,1007],45,5,26),block(dark,[843,1010],4,1.5,15,.4)];
  for(let i=0;i<7;i++){
    const a=i*Math.PI*2/7,x=852+47*Math.cos(a),z=47*Math.sin(a);
    cap.push(rod(M.blackSteel,3.8,[[x,1001,z],[x,1002,z]]));
  }
  ctx.part('fuel_cap','Locking filler cap','fuel',batch(...cap),[0,.81,.1],
    'Flush cap and keyed latch in the upper tank recess.','Aluminium',.32);
}
function saddle(ctx,body,trim) {
  const stations=[[-176,966,952,42],[-151,979,952,98],[-87,975,944,138],
    [31,951,897,155],[125,929,856,159],[196,917,819,160],[238,894,799,159],
    [289,828,789,153],[336,810,778,146],[444,795,759,130],[501,800,746,120],[523,806,726,114],
    [540,826,713,107],[551,844,772,89],[566,843,829,62]];
  const cushion=shell(M.seatVinyl,stations.map(([x,h,b,w])=>[x,[h,0],[h-3,.6*w],[h-(h-b)*.19,w*.91],
    [(h+b)/2,w],[b+6,w*.95],[b,w*.83],[b,0]]));
  const seams=[], rails=[block(body,[-199,962],40,21,187,10)];
  for(const s of [-1,1]) {
    const side=s<0?'left':'right';
    // Pads transfer the rider and pillion load into the subframe rails.
    for(const [x,y,z] of [[37,893,120],[289,776,124],[445,747,118]]) {
      seams.push(block(M.rubber,[x,y,s*z],34,x===445?27:16,30,4));
    }
    seams.push(rod(satin,1.7,stations.map(([x,h,b,w])=>[x,h-(h-b)*.19,s*w*.91])));
    rails.push(P.rectTube([[-193,963,65*s],[-163,969,146*s],[-51,963,172*s],[52,931,188*s],[132,862,181*s],[141,825,151*s]].map(mm),
      .027,.025,{material:body,bendRadius:.044,cornerRadius:.009}),
      rod(body,13,[[-163,964,s*142],[-121,944,s*135],[-102,938,s*132]]));
    const top=[[-176,954,119],[-75,951,152],[71,892,166],[200,827,163],[367,783,148],[509,750,133]];
    const bottom=[[-172,924,123],[-46,856,150],[78,841,157],[215,798,159],[385,719,155],[506,706,152]];
    const panel=surface(trim,s,[bottom,[[-181,942,124],[-60,893,162],[72,864,173],[202,815,169],[372,743,159],[510,713,151]],top],22);
    ctx.part('side_panel_'+side,'Tail side cover ('+side+')','bodywork',batch(panel,
      surface(satin,s,[bottom,bottom.map(([x,y,z])=>[x,y+8,z-5])],22),
      rod(body,2.4,[[-164,943,126*s],[-64,898,162*s],[77,862,174*s],[203,815,169*s]])),
      [-.17,.23,.4*s],'Side trim between seat rails and underseat exhaust.','ABS',.32);
  }
  ctx.part('seat','Dual seat','bodywork',batch(cushion,...seams),[-.17,.56,0],
    'Stepped single-piece seat with a narrow waist at the 795 mm rider datum.','Foam and vinyl',2.4);
  ctx.part('grab_rail','Passenger handgrip','bodywork',batch(...rails),[-.43,.44,0],
    'Colour-matched arched handgrip around the pillion.','Painted alloy',1.05);
}
function tail(ctx) {
  const lamp=shell(red,[[-251,996,955,54],[-244,1001,949,62],[-207,994,945,70],[-172,981,949,60]].map(
    ([x,t,b,w])=>[x,[t,0],[t-4,w*.9],[t-20,w],[b+16,w*.55],[b,15],[b,0]]));
  const parts=[lamp,block(satin,[-208,964],73,32,140,12)];
  for(let i=0;i<4;i++)parts.push(rod(red,1.7,[[-252,969+6*i,-25-i*7],[-252,969+6*i,25+i*7]]));
  ctx.part('tail_light','Rear combination lamp','electrical',batch(...parts),[-.58,.22,0],
    'Ribbed stop and tail lens above the twin silencers.','Acrylic',.27);
  ctx.tailLight=V(-.252,.976);
  const mud=[block(satin,[-189,761],120,20,174,10),rod(satin,16,[[-282,757,-62],[-282,757,62]]),
    block(red,[-306,751],10,26,68),block(satin,[-299,783],34,18,79),
    block(silver,[-300,775],27,4,64)];
  for(const s of [-1,1]) {
    indicator(ctx,s,s<0?'left':'right',false);
    mud.push(surface(satin,s,[
      [[-111,772,0],[-132,768,56],[-142,766,118]],
      [[-229,779,0],[-238,777,52],[-221,769,94]],
      [[-296,751,0],[-294,748,51],[-234,739,82]],
      [[-326,666,0],[-321,666,57],[-266,662,69]],
      [[-350,588,0],[-338,589,38],[-306,607,51]]
    ]),rod(satin,10,[[-146,765,s*104],[-145,785,s*133],[-133,834,s*141],[-109,908,s*132]]));
  }
  const plate=block(plastic(0xffc72a),[-329,667],5,130,205);
  plate.rotation.z=-.31;
  mud.push(plate);
  for(const z of [-78,78])mud.push(rod(M.blackSteel,4,[[-320,710,z],[-313,710,z]]));
  ctx.part('rear_fender','Rear mudguard and plate carrier','bodywork',batch(...mud),[-.54,-.22,0],
    'Short European carrier with UK plate blank, reflector and registration light.','Polypropylene',.82);
}

function guards({b,L,part,armAngle},trim) {
  function arch(front) {
    const center=front?L.frontAxle:L.rearAxle;
    const path=samples(8,u=>{
      const a=front?-.93+1.55*u:-.18+1.65*u;
      const r=front?.288+.011*(2*u-1)**6:.299+.012*(2*u-1)**6;
      return V(center.x+r*Math.sin(a),center.y+r*Math.cos(a));
    });
    const guard=P.shell(path,{material:front?trim:satin,center,width:front?[.113,.151,.149,.143,.115]:[.16,.205,.211,.21],
      lip:.008,crown:front?.032:.041,thickness:.003,samples:24,across:12});
    if(!front) {
      // The forward left lip turns inward above the top chain run.
      const p=guard.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const f=Math.min(1,Math.max(0,(p.getX(i)-.170)/.058));
        const edge=Math.max(0,-p.getZ(i)-.055);
        p.setZ(i,p.getZ(i)+edge*f*.32);
        p.setX(i,p.getX(i)+edge*f*.26);
      }
      guard.geometry.computeVertexNormals();
    }
    return guard;
  }
  const front=[arch(true)], rear=[arch(false),
    block(satin,[191,471,-116],538,8,42,3),
    block(satin,[191,457,-133],538,32,5,2)];
  for(const s of [-1,1]) {
    front.push(surface(trim,s,[
      [[1261,531,71],[1305,573,72],[1380,586,73],[1461,582,71]],
      [[1287,506,75],[1329,525,77],[1373,526,77],[1406,544,76]],
      [[1324,475,78],[1353,453,79],[1382,476,79],[1392,508,78]]
    ]),sideBolt(1374,490,s*81),sideBolt(1324,509,s*81));
    const sideClearance=s<0?34:0;
    rear.push(surface(satin,s,[
      [[87,599,97],[186,556,101],[252,485,102+sideClearance],[290,382,102+sideClearance]],
      [[198,493,103+sideClearance],[233,474,112+sideClearance],[268,451,114+sideClearance],[291,396,113+sideClearance]],
      [[233,421,119+sideClearance],[256,412,124+sideClearance],[279,405,126+sideClearance],[294,394,129+sideClearance]]
    ]),sideBolt(275,404,s*(131+sideClearance)));
  }
  for(const m of rear.slice(1,3)) m.rotation.z=.103;
  for(const x of [70,382]) {
    const y=447+x*.103;
    rear.push(rod(satin,8,[[x,y,-133],[x,349+.214*x,-136]]),sideBolt(x,345+.214*x,-148));
  }
  const guard=batch(...front), hugger=batch(...rear);
  guard.rotation.z=-L.rake;
  guard.position.copy(L.headTop).negate().applyAxisAngle(V(0,0,1),-L.rake);
  hugger.rotation.z=-armAngle;
  hugger.position.copy(L.pivot).negate().applyAxisAngle(V(0,0,1),-armAngle);
  part('front_fender','Front mudguard','bodywork',guard,[.44,.15,0],
    'Close-fitting arch mounted on the fork sliders.','ABS',.49,b.rig.forkSlider);
  part('rear_hugger','Rear hugger and chain guard','bodywork',hugger,[-.29,.21,-.37],
    'Swingarm-mounted mud shield extends over the upper chain run.','Polypropylene',.54,b.rig.swingarm);
}

export function buildBody(ctx) {
  const body=sided(paint(ctx.C.primary,{metallic:true,roughness:.26}));
  const trim=sided(paint(ctx.colorIndex===0?'#10152c':ctx.C.secondary,{metallic:true,roughness:.24}));
  fairing(ctx,body,trim);
  tank(ctx,body);
  saddle(ctx,body,trim);
  tail(ctx);
  guards(ctx,trim);
}
