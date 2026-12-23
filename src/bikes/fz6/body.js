// 5VX6. Hand-faired stations in mm, estimated from the 2005 press views
// and S1 photos. Only the overall dimensions / seat datum are specified.
import { CatmullRomCurve3, DoubleSide, Mesh, MeshStandardMaterial, Raycaster, SphereGeometry, TorusGeometry } from 'three';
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

// Two-sided sheets still need outward normals: the shadow offset follows them.
function outward(rows) {
  const geo=new P.GeoBuilder().grid(rows).build(), p=geo.attributes.position, ix=geo.index.array;
  const a=V(0,0), b=V(0,0), c=V(0,0), sum=V(0,0), mid=V(0,0); let area=0;
  for(let i=0;i<ix.length;i+=3) {
    a.fromBufferAttribute(p,ix[i]); b.fromBufferAttribute(p,ix[i+1]); c.fromBufferAttribute(p,ix[i+2]);
    const m=a.clone().add(b).add(c).divideScalar(3), n=b.sub(a).cross(c.sub(a)), l=n.length();
    sum.add(n); mid.addScaledVector(m,l); area+=l;
  }
  mid.divideScalar(area||1);
  mid.sub(V(Math.min(1.25,Math.max(.1,mid.x)),.65,0));
  return sum.dot(mid)<0 ? new P.GeoBuilder().grid(rows,{flip:true}).build() : geo;
}
function grid(material,rows) {
  return new Mesh(outward(rows),material);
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

// Swell an ellipsoid towards one end: teardrop mirrors and indicator lenses.
function drop(mesh,end,small,point=1) {
  const p=mesh.geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const t=(1+end*p.getZ(i))/2, k=(small+(1-small)*Math.sin(Math.PI/2*Math.min(1,t*1.5)));
    p.setXYZ(i,p.getX(i)*k,p.getY(i)*k,p.getZ(i)*(end*p.getZ(i)<0?point:1));
  }
  mesh.geometry.computeVertexNormals();
  return mesh;
}
// Straighter outer edge: keep the ellipsoid full until close to its end.
function squared(mesh,end) {
  const p=mesh.geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const u=Math.max(0,end*p.getZ(i)), k=u>.999?1:Math.sqrt((1-u**4)/(1-u*u));
    p.setXYZ(i,p.getX(i)*Math.min(1.12,k),p.getY(i)*k,p.getZ(i));
  }
  return mesh;
}
function mirror(ctx,s,side) {
  const pod = [1362,1155,s*288];
  const shell = drop(squared(oval(satin,pod,40,47,83),s),s,.5), pane = drop(squared(oval(silver,pod,40,47,83),s),s,.5);
  // Flat glass in the open rear of the teardrop housing.
  for(const [mesh,cut,k] of [[shell,-.44,1],[pane,-.46,.86]]) {
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++) p.setXYZ(i,k<1?cut:Math.max(cut,p.getX(i)),p.getY(i)*k,p.getZ(i)*k);
    mesh.geometry.computeVertexNormals();
    mesh.rotation.order='YXZ';
    mesh.rotation.y=-s*.16;
    mesh.rotation.x=s*.12;
  }
  ctx.part('mirror_'+side,'Mirror ('+side+')','bodywork',batch(
    oval(satin,[1333,1036,s*172],38,20,25),
    rod(satin,23,[[1341,1036,s*175],[1347,1068,s*197]],13),
    rod(satin,12,[[1347,1064,s*194],[1352,1096,s*214],[1360,1130,s*240]],10),
    shell,pane),[.17,.27,.39*s],'Folding stalk and teardrop housing mounted on the upper cowling.','Resin and glass',.33);
}
function indicator(ctx,s,side,front) {
  const [a,h,z,w] = front?[1213,748,224,281]:[-284,757,49,193];
  const d=front?1:-1;
  ctx.part((front?'front':'rear')+'_indicator_'+side,(front?'Front':'Rear')+' flasher ('+side+')','electrical',batch(
    rod(M.rubber,13,[[a,h,s*z],[a,h,s*(w-26)]],9),
    drop(oval(satin,[a-9*d,h,s*w],38,23,42),-s,.12),
    drop(oval(signal,[a+4*d,h,s*w],24,25,44),-s,.12)
  ),[.13*d,0,.52*s],'Amber teardrop lens on a short flexible stem.','Resin and rubber',.13);
}
function fairing(ctx,body,trim) {
  const main=[], stay=[], shield=[];
  const ridge=[[1542,842,0],[1536,840,55],[1515,840,117],[1470,849,168],[1393,873,206],[1330,892,226]];
  const chin=[[1457,790,0],[1444,789,59],[1419,784,113],[1372,760,156],[1300,729,190],[1254,703,207]];
  const crown=[[1440,1017,0],[1422,1038,60],[1391,1055,119],[1342,1062,166],[1301,1058,190],[1276,1040,201]];
  const brow=[[1510,922,0],[1486,947,60],[1455,975,116],[1413,997,166],[1375,1012,197],[1336,1024,211]];
  const corner=[1376,956,218];
  for(const s of [-1,1]) {
    const side=s<0?'left':'right';
    optic(ctx,s,side);
    mirror(ctx,s,side);
    indicator(ctx,s,side,true);
    // Black chin, a body-coloured sliver running to the nose, then the black
    // surround below the lamp (2005 press photo).
    const flare=[[1524,824,0],[1513,821,60],[1485,818,116],[1430,820,166],[1372,834,204],[1304,842,221]];
    const belly=[[1494,804,0],[1482,802,60],[1454,799,115],[1405,789,162],[1338,776,200],[1272,758,217]];
    main.push(surface(trim,s,[chin,belly]),surface(body,s,[belly,flare]),
      surface(trim,s,[flare,ridge,[ [1539,851,0],...lower]]),
      surface(trim,s,[[[1537,859,0],...upper],brow,crown]),
      surface(trim,s,[[[1539,851,0],lower[0]],[[1537,859,0],upper[0]]],2),
      surface(trim,s,[[ridge.at(-1),corner,lower.at(-1)],
        [[1315,927,232],[1353,974,216],upper.at(-1)],
        [[1278,954,222],crown.at(-1),brow.at(-1)]]),
      surface(satin,s,[crown,[[1327,958,0],[1314,969,92],[1285,998,144],[1243,1003,182],[1204,975,202],[1185,910,211]]]),
      surface(satin,s,[chin,[[1334,819,0],[1321,819,82],[1297,800,123],[1260,771,152],[1222,730,180],[1191,715,199]]]));
    const sweep=[[1009,906,209],[1062,928,227],[1170,937,247],[1278,922,244],ridge.at(-1)];
    const hem=[[966,798,202],[1050,752,216],[1140,722,226],[1200,712,222],chin.at(-1)];
    const cheek=[[972,801,206],[1056,776,227],[1160,768,241],[1262,806,249],[1316,840,227]];
    const slash=[[1009,900,212],[1062,899,235],[1172,876,249],[1284,842,252],[1324,866,227]];
    // The painted arm thins towards the rear screw; the band above it is black.
    const arm=[[1009,902,212],[1066,905,231],[1172,892,249],[1282,868,250],[1327,880,227]];
    const crest=[[1041,919,203],[1152,953,211],[1240,964,209],crown.at(-1),upper.at(-1)];
    const inset=surface(dark,s,[
      [[972,801,210],[1056,776,231],[1160,768,245],[1254,804,253]],
      [[1004,848,232],[1080,836,248],[1178,822,258],[1294,828,256]],
      [[1009,900,216],[1062,899,240],[1172,876,254],[1284,842,256]]]);
    const panels=[surface(body,s,[hem,cheek,slash,arm],16),surface(trim,s,[arm,sweep],16,4),
      surface(trim,s,[sweep,[[1025,915,208],[1112,938,226],[1204,952,223],[1288,955,219],corner],crest]),
      inset,
      surface(satin,s,[hem,[[1009,825,199],[1088,839,197],[1193,845,185],[1252,821,180],[1261,751,183]],crest]),
      sideBolt(1036,791,s*231),sideBolt(1072,881,s*245),
      rod(trim,3,sweep.map(([x,y,z])=>[x,y,s*z]))];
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
    return mm([1546-324*t+46*Math.sin(Math.PI*t)-v*v*(10+70*t-36*t**3),853+360.5*t+v*v*(43*Math.sin(Math.PI*t)-82*t**3),v*(9+153*Math.sin(1.95*t))]);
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
    [500,[812,0],[811,30],[803,54],[790,62],[774,60],[764,48],[764,0]],
    [532,[872,0],[865,54],[838,92],[796,108],[758,104],[738,92],[742,0]],
    [582,[934,0],[923,74],[884,121],[826,137],[758,131],[722,116],[734,0]],
    [652,[988,0],[975,90],[930,146],[864,164],[786,149],[718,130],[746,0]],
    [725,[1012,0],[998,100],[952,165],[886,183],[808,162],[753,142],[806,0]],
    [800,[1010,0],[997,112],[953,182],[888,198],[838,184],[797,162],[862,0]],
    [868,[995,0],[984,118],[938,193],[880,203],[834,195],[808,175],[858,0]],
    [933,[975,0],[961,118],[914,186],[868,191],[829,181],[806,154],[855,0]],
    [982,[947,0],[931,103],[893,156],[860,163],[834,148],[816,120],[846,0]],
    [1012,[914,0],[906,69],[882,108],[855,110],[843,100],[837,69],[844,0]],
    [1025,[887,0],[885,38],[876,49],[866,51],[859,47],[856,42],[856,0]],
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
    // Black clip over the lower seam, ahead of the seat.
    parts.push(block(satin,[618,722,s*119],42,17,8,2));
    // Tuning-fork medallion laid onto the curved flank.
    const spot=mm([899,908,s*350]), ray=new Raycaster(spot,V(0,0,-s));
    const hit=ray.intersectObject(tank)[0];
    const badge=[new Mesh(new TorusGeometry(.0205,.0016,6,40),silver)];
    for(let i=0;i<3;i++) {
      const a=i*Math.PI*2/3;
      const symbol=([x,y])=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),0];
      badge.push(rod(silver,1.5,[[0,-18],[0,2]].map(symbol)),
        rod(silver,1.3,[[-5,16],[-4,6],[0,2],[4,6],[5,16]].map(symbol)));
    }
    const medal=batch(...badge);
    const normal=hit.face.normal.clone().multiplyScalar(Math.sign(hit.face.normal.z)*s);
    medal.quaternion.setFromUnitVectors(V(0,0,1),normal);
    medal.position.copy(hit.point).addScaledVector(normal,.0012);
    parts.push(medal);
  }
  ctx.part('fuel_tank','19.4 L tank','fuel',batch(...parts),[0,.62,0],
    'Pressed knee scallops and a raised underside over the air cleaner. Includes 3.6 L reserve.','Painted steel',4.2);
  const cap=[rod(M.rubber,58,[[852,984],[852,998]]),rod(M.aluminum,55,[[852,998],[852,1001]]),
    rod(M.anodizedBlack,40,[[852,1001],[852,1003]]),rod(M.steel,37,[[852,1003],[852,1005]]),
    block(M.aluminum,[849,1007],45,5,26),block(dark,[843,1010],4,1.5,15,.4)];
  for(let i=0;i<7;i++){
    const a=i*Math.PI*2/7,x=852+47*Math.cos(a),z=47*Math.sin(a);
    cap.push(rod(M.blackSteel,3.8,[[x,1001,z],[x,1002,z]]));
  }
  // The cap lies flush with the crown, which falls towards the headstock.
  const filler=batch(...cap), pivot=mm([852,992]), lean=-.19;
  filler.rotation.z=lean;
  filler.position.copy(pivot).sub(pivot.clone().applyAxisAngle(V(0,0,1),lean)).add(V(0,.0065));
  ctx.part('fuel_cap','Locking filler cap','fuel',batch(filler),[0,.81,.1],
    'Flush cap and keyed latch in the upper tank recess.','Aluminium',.32);
}
function saddle(ctx,body,trim) {
  // Silhouette from the wheelbase-scaled side photo, lowered to the 795 mm datum.
  const stations=[[-172,968,950,42],[-146,982,948,98],[-87,979,936,138],[0,970,906,154],[62,958,872,160],
    [112,939,838,162],[146,914,820,161],[182,878,806,159],[222,848,790,157],[275,822,770,152],
    [335,804,744,146],[390,796,722,141],[444,795,703,136],[492,803,712,130],[526,798,736,116],[553,757,744,88]];
  const cushion=shell(M.seatVinyl,stations.map(([x,h,b,w])=>[x,[h,0],[h-3,.6*w],[h-(h-b)*.19,w*.91],
    [(h+b)/2,w],[b+6,w*.95],[b,w*.83],[b,0]]));
  const seams=[], rails=[shell(body,[
    [-262,[998,0],[996,46],[987,63],[966,65],[950,60],[948,40],[948,0]],
    [-218,[1003,0],[1000,62],[988,86],[966,91],[949,82],[946,50],[946,0]],
    [-165,[993,0],[989,88],[976,116],[960,120],[946,110],[943,60],[943,0]],
    [-112,[966,0],[964,104],[960,130],[951,134],[942,125],[940,70],[940,0]]])];
  for(const s of [-1,1]) {
    const side=s<0?'left':'right';
    // Pads transfer the rider and pillion load into the subframe rails.
    for(const [x,y,z] of [[37,893,120],[289,776,124],[445,747,118]]) {
      seams.push(block(M.rubber,[x,y,s*z],34,x===445?27:16,30,4));
    }
    rails.push(P.rectTube([[-214,984,78*s],[-186,985,128*s],[-108,979,164*s],[-38,966,177*s],[30,926,185*s],[92,864,182*s],[112,832,162*s]].map(mm),
      .031,.022,{material:body,bendRadius:.044,cornerRadius:.009}),
      rod(body,12,[[-166,980,s*138],[-150,966,s*122],[-140,958,s*104]]));
    // Long wedge from the frame to the silencer, then the black cover that
    // cuts diagonally across the silencer shield.
    const top=[[-70,880,158],[0,867,166],[100,836,170],[200,796,168],[300,750,160],[400,711,150],[458,696,143]];
    const mid=[[-66,873,161],[0,834,171],[100,788,177],[200,754,174],[300,722,165],[400,700,153],[457,692,145]];
    const bottom=[[-60,862,153],[-8,790,157],[72,730,159],[190,704,157],[300,693,152],[400,690,147],[456,688,142]];
    ctx.part('side_panel_'+side,'Tail side cover ('+side+')','bodywork',batch(surface(trim,s,[bottom,mid,top],22),
      surface(satin,s,[bottom,bottom.map(([x,y,z])=>[x,y+6,z-14])],22),
      rod(body,2.6,top.map(([x,y,z])=>[x,y,z*s])),
      surface(satin,s,[
        [[-258,944,58],[-190,940,104],[-128,921,125],[-92,884,131],[-66,842,132],[-46,808,126]],
        [[-256,950,72],[-180,946,122],[-104,926,146],[-60,890,154],[-30,846,155],[-4,795,152]],
        [[-250,955,70],[-170,955,124],[-90,944,150],[-10,914,160],[40,882,164],[74,846,162]]])),
      [-.17,.23,.4*s],'Side trim between seat rails and underseat exhaust.','ABS',.32);
  }
  ctx.part('seat','Dual seat','bodywork',batch(cushion,...seams),[-.17,.56,0],
    'Stepped single-piece seat with a narrow waist at the 795 mm rider datum.','Foam and vinyl',2.4);
  ctx.part('grab_rail','Passenger handgrip','bodywork',batch(...rails),[-.43,.44,0],
    'Colour-matched handgrips and tail bridge around the pillion.','Painted alloy',1.05);
}
function tail(ctx) {
  // V-shaped lens that drops between the two silencer outlets.
  const lens=P.plate(P.filletPolygon([[-55,987],[55,987],[56,957],[37,944],[14,919],[-14,919],[-37,944],[-56,957]]
    .map(([z,y])=>[z/1000,y/1000]),.006),.040,{material:red,bevel:.005,bevelSegments:2});
  lens.rotation.y=-Math.PI/2;
  lens.position.x=-.246;
  const parts=[lens,block(satin,[-214,958],30,24,90,6)];
  for(let i=0;i<5;i++)parts.push(rod(red,1.6,[[-267,938+10*i,-(20+Math.min(30,i*11))],[-267,938+10*i,20+Math.min(30,i*11)]]));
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
    ]),rod(satin,9,[[-150,767,s*84],[-128,786,s*120],[-92,806,s*132],[-62,838,s*138]]));
  }
  // Bare plate carrier as in the 2005 press photos.
  const plate=block(satin,[-329,667],5,130,168);
  plate.rotation.z=-.31;
  mud.push(plate);
  ctx.part('rear_fender','Rear mudguard and plate carrier','bodywork',batch(...mud),[-.54,-.22,0],
    'Short European plate carrier with reflector and registration light.','Polypropylene',.82);
}

function guards({b,L,part,armAngle},trim) {
  function arch(front) {
    const center=front?L.frontAxle:L.rearAxle;
    const path=samples(8,u=>{
      const a=front?-1.00+1.50*u:-.27+1.74*u;
      const r=front?.288+.011*(2*u-1)**6:.299+.012*(2*u-1)**6;
      return V(center.x+r*Math.sin(a),center.y+r*Math.cos(a));
    });
    const guard=P.shell(path,{material:front?trim:satin,center,width:front?[.113,.151,.149,.146,.138,.115]:[.16,.205,.211,.21],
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
