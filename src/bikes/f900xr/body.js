// K84 panels, hand-picked stations in mm relative to the rear contact patch.
// P90373128 / 38 side profiles, 30–32 for the folds, optical units and cockpit.
// Widths, hidden returns and fasteners estimated. No photographic textures.
import { CatmullRomCurve3, DoubleSide, Mesh, MeshStandardMaterial, CircleGeometry, Group, Raycaster, ShapeUtils, Vector2 } from 'three';
import { M, paint, plastic } from '../../core/materials.js';
import * as P from '../../core/primitives.js';
import { V, batch, at } from './layout.js';
import { fastener, plate } from './frame.js';

const mm = ([x,y,z=0])=>V(x*.001,y*.001,z*.001);
const sided = mat=>Object.assign(mat.clone(),{side:DoubleSide});
const black = sided(M.blackPlastic), graphite = sided(plastic(0x282b30));
const metal = sided(M.polishedAlu);
const light = (color,emissive)=>new MeshStandardMaterial({color,emissive,roughness:.22,side:DoubleSide});
const red = light(0xcd0512,0x640004), led = light(0xe4f6ff,0xa0c0da), amber = light(0xff8200,0x762400);
const glass = (color,opacity)=>new MeshStandardMaterial({color,roughness:.1,metalness:.18,
  transparent:true,depthWrite:false,opacity,side:DoubleSide});
const samples = (n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i));
const grid = (material,rows)=>new Mesh(new P.GeoBuilder().grid(rows).build(),material);
const smooth = (points,n)=>new CatmullRomCurve3(points).getPoints(n);
function line(mat,r,path) {
  return P.tube(path.map(mm),r*.001,{material:mat,segments:path.length===2?1:path.length*2,radial:path.length===2?20:7});
}
function block(mat,x,y,z,w,h,d,angle=0) {
  const box=at(P.roundedBox(w*.001,h*.001,d*.001,Math.min(w,h,d)*.00023,{segments:1,material:mat}),x*.001,y*.001,z*.001);
  box.rotation.z=angle;
  return box;
}
// Sweep transverse profiles along the bike. Each column pair can carry a
// separate material and a hard crease. The common boundaries sample identically.
function folds(parts,s,materials,profiles,k=3) {
  const traces=profiles[0].map((_,i)=>{
    const row=profiles.map(section=>{
      const [x,y,z]=section[i];
      return mm([x,y,s*z]);
    });
    return k===1 ? row : smooth(row,k*(profiles.length-1));
  });
  materials.forEach((mat,i)=>parts.push(grid(mat,[traces[i],traces[i+1]])));
}
const sections = rows=>rows.map(([x,...pairs])=>pairs.map(([y,z])=>[x,y,z]));
function solid(mat,sections,k=3) {
  const rings=sections.map(([x,low,high,w])=>samples(20,t=>{
    const f=a=>Math.sign(a)*Math.abs(a)**.53;
    return mm([x,(high+low+(high-low)*f(Math.sin(t*2*Math.PI)))/2,w*f(Math.cos(t*2*Math.PI))]);
  }).slice(0,-1));
  const n=k*(rings.length-1);
  const traces=rings[0].map((_,j)=>smooth(rings.map(row=>row[j]),n));
  return P.loft(samples(n,(_,i)=>traces.map(row=>row[i])),{material:mat});
}

function tank(ctx,grey) {
  const vessel=solid(black,[[510,724,756,83],[540,710,771,111],[615,701,792,128],
    [690,697,895,131],[755,726,948,135],[810,752,965,135],[885,799,944,120],[900,806,916,108]]);
  ctx.part('fuel_tank','15.5 L fuel tank','fuel',batch(vessel,line(black,48,[[931,989],[846,908]])),
    [-.16,.43,0],'Welded plastic vessel extending under the rider seat. Hidden contour estimated.','Plastic',2.8);
  const panels=[];
  for(const s of [-1,1]) {
    folds(panels,s,[grey,grey,black],sections([
      [617,[862,0],[860,32],[854,51],[846,63]],
      [654,[919,0],[916,42],[906,59],[899,72]],
      [745,[985,0],[983,49],[971,72],[962,90]],
      [837,[1014,0],[1012,60],[1000,90],[989,105]],
      [924,[1016,0],[1015,79],[1002,105],[985,116]],
      [1000,[1009,0],[1005,77],[988,105],[973,115]],
      [1068,[966,0],[964,68],[956,89],[941,104]],
      [1090,[935,0],[933,60],[924,79],[905,96]]
    ]));
    panels.push(line(black,2,[[618,857,s*51],[654,907,s*59],[745,972,s*72],[837,1001,s*90],[924,1003,s*105],[1000,989,s*105]]));
  }
  ctx.part('tank_cover','Centre tank cover','bodywork',batch(...panels),[0,.62,0],
    'Granite Grey centre panel around the filler.','Painted polymer',.62);
  const cap=[line(black,68,[[927,994],[927,1019]]),line(M.castAlu,64,[[927,1018],[927,1022]]),
    line(black,43,[[927,1022],[927,1023]]),line(M.polishedAlu,41,[[927,1023],[927,1025]]),
    block(M.castAlu,927,1026,0,45,5,28),block(black,920,1029,0,3,2,15)];
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3, x=927+54*Math.sin(a),z=54*Math.cos(a);
    cap.push(line(M.darkSteel,4,[[x,1022,z],[x,1024,z]]));
  }
  ctx.part('fuel_cap','Locking filler cap','fuel',batch(...cap),[.05,.78,.08],
    'Recessed filler with hinged lock cover.','Aluminium',.27);
}

function badge(s) {
  const g=new Group();
  for(const [r,z,mat] of [[34,0,metal],[32,1,black],[23,2,led]]) {
    g.add(P.tube([[0,0,(z-3)/1000],[0,0,z/1000]],r/1000,{material:mat,radial:36}));
  }
  const blue=plastic(0x006fba,{gloss:true});
  for(const a of [0,Math.PI]) g.add(at(new Mesh(new CircleGeometry(.022,14,a,Math.PI/2),blue),0,0,.0024));
  // Three small inlaid strokes following the annulus.
  for(const [x,y,a,path] of [[-16,22,.61,[[-2,-3],[-2,3],[1,3],[2,2],[1,0],[-2,0],[1,0],[2,-2],[1,-3],[-2,-3]]],
    [0,27,0,[[-3,-3],[-3,3],[0,-1],[3,3],[3,-3]]],[16,22,-.61,[[-4,3],[-2,-3],[0,1],[2,-3],[4,3]]]]) {
    const letter=line(metal,.72,path.map(([u,v])=>[u,v,1.7]));
    letter.rotation.z=a;
    g.add(at(letter,x/1000,y/1000));
  }
  g.rotation.y=s>0 ? 0 : Math.PI;
  return at(g,1.097,.872,.246*s);
}

function sidePanel(ctx,s,body,grey) {
  const suffix=s<0?'L':'R', parts=[badge(s)];
  // Tank shoulders lead into the long blade above the roundel.
  folds(parts,s,[body,body,body,body,black],[
    [[617,855,51],[624,852,88],[642,841,115],[664,819,129],[707,799,149],[711,790,137]],
    [[654,906,59],[666,901,115],[698,884,152],[724,854,169],[765,787,179],[770,776,161]],
    [[745,971,72],[756,958,149],[804,936,208],[838,899,201],[900,803,201],[901,790,177]],
    [[837,1000,90],[841,982,163],[848,957,247],[909,925,239],[961,799,216],[963,787,189]],
    [[924,1002,105],[928,970,178],[975,938,259],[999,917,243],[1063,782,232],[1053,770,198]],
    [[1000,988,105],[1010,965,151],[1068,925,229],[1102,914,242],[1128,787,232],[1114,773,202]],
    [[1068,956,89],[1086,945,164],[1165,909,225],[1170,899,240],[1213,799,230],[1202,785,193]],
    [[1090,924,79],[1138,929,155],[1240,899,207],[1253,886,220],[1261,827,219],[1244,817,183]]
  ]);
  folds(parts,s,[black,body,body,black],[
    [[958,989,110],[980,982,139],[1030,957,171],[1077,923,235],[1077,914,223]],
    [[1077,945,105],[1114,973,157],[1153,949,194],[1198,909,235],[1198,896,218]],
    [[1197,909,168],[1248,966,184],[1278,947,206],[1333,895,235],[1328,871,211]],
    [[1318,924,155],[1350,961,194],[1383,944,207],[1440,898,210],[1422,860,172]],
    [[1392,916,145],[1417,928,169],[1451,909,183],[1481,889,160],[1476,867,152]]
  ]);
  folds(parts,s,[graphite,black,graphite],sections([
    [507,[750,134],[713,148],[697,148],[688,140]],
    [609,[841,116],[737,166],[707,171],[667,170]],
    [744,[809,165],[735,187],[712,189],[675,185]],
    [899,[807,194],[738,211],[722,201],[707,190]],
    [993,[806,206],[732,212],[698,197],[614,190]],
    [1134,[803,224],[752,221],[710,206],[618,188]],
    [1248,[839,215],[782,204],[757,191],[742,170]]
  ]));
  parts.push(fastener(.812,.713,s*.19,.006));
  ctx.part('fairing_'+suffix,'Tank side and upper blade ('+suffix+')','bodywork',batch(...parts),[.04,.24,s*.54],
    'Sculpted knee recess, roundel and upper wind deflector.','Painted polymer',1.22);

  const trim=[];
  folds(trim,s,[black,grey,grey,grey,graphite],[
    [[837,623,185],[837,634,202],[851,614,214],[904,578,207],[908,576,196],[910,578,187]],
    [[1003,619,190],[1028,626,222],[1039,601,247],[1090,540,236],[1105,530,215],[1107,534,190]],
    [[1089,693,193],[1114,707,243],[1155,688,273],[1210,638,257],[1224,620,237],[1229,623,195]],
    [[1179,803,205],[1206,822,247],[1233,810,279],[1283,745,274],[1317,678,239],[1319,687,190]],
    [[1265,851,211],[1300,864,256],[1331,848,279],[1394,787,247],[1422,751,208],[1432,768,165]],
    [[1359,889,188],[1394,915,237],[1428,886,245],[1498,837,178],[1515,811,141],[1498,805,116]],
    [[1472,884,145],[1491,879,170],[1525,863,151],[1569,846,110],[1584,827,86],[1560,823,65]]
  ],1);
  trim.push(plate([[1.087,.537],[1.22,.661],[1.317,.669],[1.212,.517],[1.157,.497]],
    .238*s,.014,graphite,.014),fastener(1.134,.55,.246*s,.006),fastener(1.269,.637,.246*s,.006));
  trim.push(xrMark(s,ctx.colorIndex===1,trim.slice(1,4)));
  ctx.part('radiator_trim_'+suffix,'Radiator trim ('+suffix+')','bodywork',batch(...trim),[.25,-.04,.49*s],
    'Swept intake, folded lower return and XR graphic.','Painted polymer',.85);
}

// Subdivide the angular lettering and sample the cheek at each vertex so
// the print follows the two changes in slope. Local +u reads to the right.
function xrMark(s,sport,faces) {
  const scale=sport ? .89 : .61, ray=new Raycaster(), g=new Group();
  const x=[[-88,41],[-29,42],[-41,67],[-12,67],[7,44],[83,44],[40,24],[20,24],[36,1],[4,1],[-13,21],[-50,21]];
  const r=[[-70,-7],[25,-7],[57,-28],[43,-40],[0,-40],[26,-64],[-10,-64],
    [-54,-26],[17,-26],[8,-20],[-55,-20]];
  for(const path of [x,r]) {
    const corners=path.map(p=>new Vector2(...p));
    const triangles=ShapeUtils.triangulateShape(corners,[]);
    const point=p=>{
      ray.set(mm([1312+s*p.x*scale,772+(sport?0:12)+(p.y-.15*s*p.x)*scale,350*s]),V(0,0,-s));
      const hit=ray.intersectObjects(faces)[0];
      if(!hit) throw new Error('XR graphic outside trim');
      return hit.point.add(V(0,0,.002*s));
    };
    const mesh=new P.GeoBuilder();
    for(const [a,b,c] of triangles) {
      const row=t=>corners[a].clone().lerp(corners[b],t);
      mesh.grid(samples(5,t=>samples(4,u=>point(row(t).lerp(corners[c],u)))));
    }
    g.add(new Mesh(mesh.build(),red));
    for(let i=0;i<corners.length;i++) {
      const edge=samples(5,t=>point(corners[i].clone().lerp(corners[(i+1)%corners.length],t)));
      g.add(P.tube(edge,.002*scale,{material:black,segments:5,radial:5}));
    }
  }
  return g;
}

function nose(ctx,body) {
  const lens=glass(0xc3e2f5,.24), lights=[], cowl=[], screen=[];
  const smoke=ctx.colorIndex===1;
  const shield=glass(smoke?0x384556:0xa9c8d6,smoke?.44:.2);
  for(const s of [-1,1]) {
    const lo=[[1569,891,22],[1566,892,53],[1551,899,103],[1520,912,143],[1479,948,170],[1439,1000,177]];
    const hi=[[1552,912,22],[1537,942,53],[1506,982,103],[1473,1004,143],[1446,1011,170],[1439,1004,177]];
    const trace=pts=>smooth(pts.map(([x,y,z])=>mm([x,y,s*z])),20);
    const top=trace(hi),bottom=trace(lo);
    const row=(t,d=0)=>bottom.map((v,i)=>v.clone().lerp(top[i],t).add(V(d,0)));
    const pipe=(mat,r,pts)=>P.tube(pts,r,{material:mat,segments:pts.length-1,radial:7});
    lights.push(grid(lens,samples(6,t=>row(t,.003+Math.sin(Math.PI*t)*.006))),
      grid(black,[bottom,row(0,-.076),row(1,-.076),top]),pipe(black,.005,top),pipe(black,.005,bottom),
      grid(metal,samples(10,(t,j)=>row(t,-.004-(.05+j%2*.004)*Math.sin(t*Math.PI)))),
      pipe(led,.006,row(.145,.002).slice(1,18)),pipe(black,.003,row(.23,.001).slice(2,17)),
      pipe(led,.003,row(.9,.001).slice(8,20)));
    for(const i of [6,11,15]) {
      const p=row(.54,-.007)[i], radius=i===11?.019:.013;
      lights.push(P.tube([p.clone().add(V(-.06,0)),p],radius,{material:graphite,radial:16}),
        P.tube([p,p.clone().add(V(.003,0))],radius*.79,{material:led,radial:16}));
    }
    const edge=trace([[1593,833,0],[1582,839,67],[1551,853,121],[1496,879,163],[1424,923,197],[1350,968,195]]);
    const brow=trace([[1541,944,0],[1526,966,49],[1494,1006,106],[1458,1032,142],[1417,1055,167],[1371,1079,174]]);
    const ridge=trace([[1541,944,0],[1522,986,0],[1507,1010,0],[1471,1049,0],[1436,1085,0],[1371,1095,0]]);
    cowl.push(grid(black,[bottom,edge]),grid(graphite,[edge,edge.map(p=>V(p.x-.077,.819,p.z*.85))]),
      grid(body,[top,brow]),grid(body,[brow,ridge]),
      grid(body,[[bottom[0],top[0],brow[0]],[V(1.574,.888),V(1.563,.913),V(1.542,.944)]]),
      grid(black,[[bottom[0],edge[0]],[V(1.574,.888),V(1.592,.833)]]),
      grid(graphite,[[top.at(-1),brow.at(-1),ridge.at(-1)],
        [V(1.379,.931,.191*s),V(1.308,.937,.173*s),V(1.321,.964)]]));
    cowl.push(line(black,15,[[1226,923,s*12],[1377,935,s*26],[1403,968,s*101],[1326,1133,s*101]]),
      line(graphite,9,[[1460,982,s*93],[1360,1106,s*97],[1310,1164,s*102]]));
    const rows=[
      [1514,1004,35,15,4],[1478,1047,119,49,26],[1424,1114,152,61,24],
      [1368,1185,131,55,14],[1317,1258,153,51,2],[1276,1308,158,49,-2],[1268,1320,140,45,-3]
    ].map(([x,y,width,sweep,rise])=>samples(10,u=>mm([x-sweep*u*u,y+rise*u*u,width*u*s])));
    screen.push(grid(shield,rows),pipe(graphite,.0018,rows.map(r=>r.at(-1))),pipe(graphite,.0015,rows.at(-1)));
    for(const p of [rows[1][8],rows[2][6]]) {
      screen.push(P.tube([p.clone().add(V(-.045,-.012)),p],.009,{material:black}),
        P.tube([p,p.clone().add(V(.004,.003))],.006,{material:M.castAlu}));
    }
  }
  ctx.part('fairing_upper','Front mask and stay','bodywork',batch(...cowl),[.48,.21,0],
    'Central painted bridge above the dark chin spoiler.','Polymer and steel',1.45);
  ctx.part('headlight','Twin LED headlamp','electrical',batch(...lights),[.65,.08,0],
    'Swept paired reflectors with light guides and clear covers.','Polycarbonate',1.3);
  ctx.headlight=V(1.575,.93);
  ctx.part('windscreen','Adjustable windscreen','bodywork',batch(...screen),[.31,.53,0],
    (smoke?'Tinted Sport':'Clear')+' screen shown at the 1320 mm datum.','Polycarbonate',.69);
}

function rear(ctx,body) {
  const seat=sided(plastic(ctx.C.seat,{roughness:.8}));
  const pad=solid(seat,[[-28,885,910,82],[-12,870,925,124],[98,840,919,153],[201,804,905,155],
    [240,776,883,145],[310,740,841,137],[390,728,829,141],[514,741,825,135],
    [574,761,839,120],[626,793,872,102],[647,817,865,85]]);
  const seams=[], tail=[solid(black,[[-51,870,884,89],[61,842,880,124],[185,816,849,127],[308,745,782,122],[498,700,765,111]])];
  const rails=[],lamps=[];
  for(const s of [-1,1]) {
    seams.push(line(graphite,1.8,[[-5,906,119*s],[98,896,150*s],[192,881,151*s],[241,848,145*s],
      [310,802,137*s],[401,794,141*s],[512,796,133*s],[579,813,117*s],[625,851,100*s]]));
    folds(tail,s,[graphite,black],sections([
      [-56,[890,95],[860,110],[853,89]],[36,[888,136],[809,147],[843,97]],
      [209,[823,156],[729,165],[762,112]],[320,[742,156],[653,166],[647,130]],
      [457,[742,143],[657,156],[651,127]],[554,[776,139],[708,157],[691,136]]
    ]));
    folds(tail,s,[body,body,black],[
      [[140,830,159],[164,803,164],[202,766,166],[211,760,162]],
      [[215,811,164],[251,762,173],[305,686,180],[313,679,167]],
      [[313,753,159],[335,721,173],[421,634,178],[429,632,162]],
      [[489,733,149],[501,709,161],[550,668,169],[548,663,154]]
    ]);
    if(s<0) tail.push(fastener(.412,.665,-.18,.009));
    rails.push(P.rectTube([[-.011,.86,s*.12],[.123,.811,s*.165],[.188,.788,s*.173]],
      .023,.029,{material:graphite,cornerRadius:.006,bendRadius:.024}),
    P.rectTube([[-.074,.909,s*.12],[.039,.86,s*.191],[.166,.81,s*.188],[.187,.788,s*.173]],
      .021,.019,{material:graphite,cornerRadius:.006,bendRadius:.038}));
    folds(lamps,s,[black,red,red,black],[
      [[-52,887,0],[-66,878,0],[-70,862,0],[-66,847,0],[-46,839,0]],
      [[-36,889,61],[-56,880,66],[-64,865,69],[-58,849,63],[-37,837,59]],
      [[2,880,117],[-14,876,120],[-16,865,121],[-9,858,117],[2,851,113]]
    ]);
  }
  ctx.part('seat','Stepped dual seat','bodywork',batch(pad,...seams),[-.17,.54,0],
    'Rider datum at 825 mm and raised pillion pad.','Vinyl and foam',2.2);
  ctx.part('tail','Rear side panels and undertray','bodywork',batch(...tail),[-.26,.19,0],
    'Inset painted panels between the tubular rails and seat.','Polymer',.87);
  ctx.part('grab_rail','Passenger handgrips','bodywork',batch(...rails),[-.4,.4,0],
    'Open grab handles around the pillion seat.','Coated alloy',.88);
  ctx.part('taillight','LED tail and stop lamp','electrical',batch(...lamps),[-.64,.24,0],
    'Wraparound red lens.','Polycarbonate',.29);
  ctx.tailLight=V(-.073,.865);
  ctx.part('plate_holder','Rear mudguard and plate carrier','bodywork',batch(
    solid(black,[[-270,818,842,32],[-222,804,853,48],[-145,811,839,35],[-50,820,846,61],[7,817,858,97]]),
    block(black,-287,750,0,20,206,140,-.43),block(graphite,-294,752,0,8,168,216,-.43),
    block(black,-269,842,0,36,23,70),block(red,-333,671,0,8,16,75,-.43)),
    [-.64,-.14,0],'Plate bracket with number plate lamp and rear reflector.','Polymer',.73);
}

function signals(ctx,front) {
  const parts=[];
  for(const s of [-1,1]) {
    const [x,y,z,dir]=front?[1418,735,268,1]:[-225,832,151,-1];
    parts.push(line(black,9,front?[[1398,785,202*s],[1400,741,211*s],[x,y,z*s]]:[[x,y,30*s],[x,y,z*s]]),
      block(black,x,y,z*s,34,32,64),block(amber,x+dir*16,y,z*s,12,24,52));
  }
  ctx.part('signals_'+(front?'front':'rear'),(front?'Front':'Rear')+' indicators','electrical',
    batch(...parts),[front?.48:-.47,.05,.22],'Flexible stalks and amber indicators.','Polymer',.23);
}

function guards(ctx,body) {
  const front=[],rear=[];
  function arch(axle,r,a,b,width,crown,material) {
    return P.shell(samples(9,t=>{
      const v=(a+(b-a)*t)*Math.PI/180;
      return axle.clone().add(V(r*Math.cos(v),r*Math.sin(v)));
    }),{center:axle,width,crown,material,samples:20,across:10,lip:.004});
  }
  front.push(arch(ctx.L.frontAxle,.315,60,143,[.098,.134,.136,.134],.022,black),
    arch(ctx.L.frontAxle,.32,80,138,[.12,.136,.136,.13],.026,body));
  rear.push(arch(ctx.L.rearAxle,.33,15,66,[.192,.192,.126],.026,black));
  for(const s of [-1,1]) {
    front.push(line(black,9,[[1460,585,s*65],[1460,585,s*68]]),
      line(black,10,[[1492,375,s*68],[1492,375,s*105]]),plate([[1.397,.578],[1.513,.606],[1.546,.409],[1.528,.329],[1.501,.332],[1.455,.462]],
      s*.068,.007,body,.014),fastener(1.502,.38,s*.072,.005),fastener(1.47,.462,s*.072,.005));
    rear.push(line(black,10,[[269,496,s*78],[269,496,s*108]]),
      line(black,12,[[323,399,s*96],[323,399,s*135]]),plate([[.173,.574],[.24,.461],[.299,.392],[.367,.395],[.276,.51]],
      s*.096,.008,black,.012));
  }
  ctx.part('front_fender','Two-piece front mudguard','bodywork',batch(...front),[.48,.24,0],
    'Painted bridge and dark extensions on the sliders.','Polymer',.49,ctx.frontUnsprung);
  ctx.part('rear_hugger','Rear hugger','bodywork',batch(...rear),[-.24,.25,.27],
    'Short splash shield over the rear tyre.','Polymer',.27,ctx.rearUnsprung);
  ctx.part('chain_guard','Upper chain cover','bodywork',batch(
    plate([[.017,.451],[.069,.477],[.424,.492],[.484,.461],[.412,.448],[.103,.434]],-.136,.007,black,.009),
    block(black,250,482,-114,378,6,46,.04),
    ...[.117,.362].map(x=>block(black,x*1000,408+90*x,-145,19,83,9))),
    [-.03,.15,-.41],'Left swingarm-mounted guide.','Polymer',.23,ctx.rearUnsprung);
}

export function buildBody(ctx) {
  const body=sided(paint(ctx.C.primary,{roughness:.24}));
  const grey=sided(paint(ctx.C.secondary,{metallic:true,roughness:.39}));
  tank(ctx,grey);
  for(const s of [-1,1]) sidePanel(ctx,s,body,grey);
  nose(ctx,body);
  rear(ctx,body);
  signals(ctx,true);
  signals(ctx,false);
  guards(ctx,body);
}
