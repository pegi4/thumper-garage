// K84 panels, hand-picked stations in mm relative to the rear contact patch.
// P90373128 / 38 side profiles, 30–32 for the folds, optical units and cockpit.
// The 2026 contour pass re-read P90373138 (Light White, right side) on a grid
// of 1.194 mm/px from the wheelbase. The radiator trim passes through near(),
// which removes the perspective gain of panels standing close to the camera.
// Every such contour is a photo estimate. Widths, hidden returns and fasteners estimated. No photographic textures.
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
// Orient the winding so that front faces look towards `out`. Without this the
// mirrored left panels showed their back faces to the light and shadowed themselves.
function grid(material,rows,out) {
  if(out) {
    const n=V(0,0);
    for(let i=1;i<rows.length;i++) for(let j=1;j<rows[0].length;j++) {
      const p=rows[i-1][j-1];
      n.add(rows[i][j-1].clone().sub(p).cross(rows[i-1][j].clone().sub(p)));
      n.add(rows[i][j-1].clone().sub(rows[i][j]).cross(rows[i-1][j].clone().sub(rows[i][j])).negate());
    }
    if(n.dot(out)<0) rows=[...rows].reverse();
  }
  return new Mesh(new P.GeoBuilder().grid(rows).build(),material);
}
// Camera axis near (760,700) mm, about 8 m away.
const near=([x,y,z])=>[760+(x-760)*(1-z/8000),700+(y-700)*(1-z/8000),z];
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
// Every strip faces away from an axis along the bike (or from a point).
function folds(parts,s,materials,profiles,k=3,axis=V(NaN,.66)) {
  const traces=profiles[0].map((_,i)=>{
    const row=profiles.map(section=>{
      const [x,y,z]=section[i];
      return mm([x,y,s*z]);
    });
    return k===1 ? row : smooth(row,k*(profiles.length-1));
  });
  materials.forEach((mat,i)=>{
    const strip=[traces[i],traces[i+1]], out=V(0,0);
    for(const p of strip.flat()) out.add(p);
    out.divideScalar(2*traces[i].length).sub(axis);
    if(Number.isNaN(axis.x)) out.x=0;
    parts.push(grid(mat,strip,out));
  });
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
    folds(panels,s,[grey,grey,grey],sections([
      [622,[862,0],[860,32],[852,51],[832,56]],
      [660,[926,0],[923,40],[911,58],[886,62]],
      [730,[987,0],[985,47],[974,70],[946,79]],
      [817,[1027,0],[1025,58],[1010,86],[974,92]],
      [894,[1037,0],[1036,74],[1020,98],[976,102]],
      [1000,[1033,0],[1029,72],[1012,98],[966,102]],
      [1036,[1016,0],[1012,69],[998,95],[958,100]],
      [1078,[984,0],[982,60],[975,82],[950,90]]
    ]));
    panels.push(line(black,2,[[626,855,s*51],[662,910,s*58],[731,973,s*70],[817,1009,s*86],[894,1019,s*98],[1000,1011,s*98],[1036,997,s*95]]));
  }
  ctx.part('tank_cover','Centre tank cover','bodywork',batch(...panels),[0,.62,0],
    'Granite Grey centre panel around the filler. Contour estimated from the press side view.','Painted polymer',.62);
  const cap=[line(black,68,[[927,1004],[927,1039]]),line(M.castAlu,64,[[927,1038],[927,1042]]),
    line(black,43,[[927,1042],[927,1043]]),line(M.polishedAlu,41,[[927,1043],[927,1045]]),
    block(M.castAlu,927,1046,0,45,5,28),block(black,920,1049,0,3,2,15)];
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3, x=927+54*Math.sin(a),z=54*Math.cos(a);
    cap.push(line(M.darkSteel,4,[[x,1042,z],[x,1044,z]]));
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
  return g;
}

// Rest the roundel on the panel at three points under its rim.
function seatBadge(s,faces) {
  const hit=(dx,dy)=>surface(faces,1100+dx,853+dy,s);
  const [a,b,c]=[[-24,-16],[24,-16],[0,26]].map(([x,y])=>hit(x,y));
  const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
  if(n.z*s<0) n.negate();
  const o=new Group().add(badge(s)), p=hit(0,0);
  const lift=[a,b,c].reduce((m,q)=>Math.max(m,q.clone().sub(p).dot(n)),0);
  o.position.copy(p).addScaledVector(n,lift+.003);
  o.quaternion.setFromUnitVectors(V(0,0,s),n);
  return o;
}
const probe=new Raycaster();
function surface(faces,x,y,s) {
  probe.set(mm([x,y,350*s]),V(0,0,-s));
  const hit=probe.intersectObjects(faces)[0];
  if(!hit) throw new Error(`No panel at ${x}, ${y}`);
  return hit.point;
}
// F 900 script drawn as thin strokes on the panel it decorates.
function f900Mark(s,faces,cx,cy,h,rise,mat) {
  const glyphs=[[[[0,0],[0,1],[.75,1]],[[0,.5],[.62,.5]]],
    [[[.75,.5],[0,.5],[0,1],[.75,1],[.75,0],[.05,0]]],
    ...Array(2).fill([[[0,0],[0,1],[.75,1],[.75,0],[0,0]]])];
  return batch(...glyphs.flatMap((strokes,i)=>strokes.map(path=>{
    const points=path.flatMap(([u,v],k)=>{
      const q=path[Math.min(k+1,path.length-1)], n=k===path.length-1?0:3;
      return samples(Math.max(1,n),t=>[u+(q[0]-u)*t,v+(q[1]-v)*t]).slice(0,Math.max(1,n));
    }).map(([u,v])=>{
      const x=((i-1.5)*1.25+u-.4)*h*1.15+v*h*.45, y=(v-.5)*h+rise*x*s;
      return surface(faces,cx+x*s,cy+y,s).add(V(0,0,.0008*s));
    });
    return P.tube(points,h*.0001,{material:mat,segments:points.length-1,radial:4});
  })));
}

function sidePanel(ctx,s,body,grey) {
  const suffix=s<0?'L':'R', parts=[];
  // One moulded panel from the knee recess to its point above the trim.
  folds(parts,s,[body,body,body,body,black],[
    [[620,852,51],[626,851,88],[640,838,115],[660,818,129],[704,795,149],[708,786,137]],
    [[656,908,59],[668,902,115],[698,884,152],[722,852,169],[772,780,179],[776,770,161]],
    [[727,969,71],[742,957,143],[800,932,205],[838,892,204],[896,788,201],[898,777,177]],
    [[817,1000,86],[828,988,155],[848,950,238],[909,916,236],[958,792,216],[960,781,189]],
    [[900,1003,98],[912,985,165],[975,928,249],[1000,896,244],[1052,777,230],[1048,766,198]],
    [[1000,991,99],[1010,980,142],[1068,908,229],[1102,866,241],[1128,768,232],[1118,758,202]],
    [[1076,952,112],[1094,970,160],[1155,903,226],[1180,856,240],[1206,789,231],[1198,778,195]],
    [[1180,950,168],[1200,970,184],[1240,900,216],[1258,862,228],[1266,828,222],[1254,822,192]],
    [[1270,950,184],[1285,965,195],[1306,904,211],[1318,880,219],[1330,852,213],[1318,846,184]],
    [[1345,946,184],[1356,957,195],[1384,910,202],[1394,896,204],[1404,880,202],[1392,879,178]],
    [[1470,890,158],[1486,891,166],[1488,889,167],[1489,887,167],[1489,885,166],[1474,884,152]]
  ]);
  const faces=parts.slice(0,4);
  parts.push(seatBadge(s,faces),at(new Group().add(line(black,8,[[0,0,-3*s],[0,0,1.5*s]])),
    ...surface(faces,1398,892,s).toArray()));
  if(ctx.colorIndex===1) parts.push(f900Mark(s,faces,1165,928,25,-.2,black));
  folds(parts,s,[graphite,black,graphite],sections([
    [507,[750,134],[713,148],[697,148],[688,140]],
    [609,[841,116],[737,166],[707,171],[667,170]],
    [744,[800,165],[735,187],[712,189],[675,185]],
    [899,[797,194],[738,211],[722,201],[707,190]],
    [993,[794,206],[732,212],[698,197],[614,190]],
    [1134,[788,224],[752,221],[710,206],[618,188]],
    [1248,[832,212],[782,204],[757,191],[742,170]]
  ]));
  parts.push(fastener(.812,.713,s*.19,.006));
  // Moulded covers over the frame beam, read from P90373138 and P90373153.
  // The slot and its depth are estimates.
  parts.push(plate([[.540,.652],[.622,.662],[.735,.660],[.748,.640],[.746,.578],[.710,.520],[.622,.490],[.566,.606]],
    s*.187,.026,graphite,.010,[],.009),
    plate([[.592,.640],[.716,.640],[.727,.584],[.700,.544],[.633,.520],[.596,.606]],s*.2005,.004,graphite,.008,[],.0018),
    plate([[.756,.664],[.930,.676],[.904,.650],[.842,.614],[.832,.570],[.806,.556],[.756,.580]],s*.179,.018,graphite,.008,[],.006),
    plate([[.772,.655],[.898,.669],[.884,.647],[.848,.626]],s*.1882,.002,black,.004,[],.0006),
    fastener(.722,.556,s*.197,.006));
  ctx.part('fairing_'+suffix,'Tank side and upper blade ('+suffix+')','bodywork',batch(...parts),[.04,.24,s*.54],
    'Sculpted knee recess, roundel and tapering front blade. Contour estimated from the press side view.','Painted polymer',1.22);

  const trim=[];
  folds(trim,s,[black,grey,grey,grey,graphite],[
    [[848,613,178],[848,617,190],[851,612,198],[857,596,198],[862,590,195],[866,590,182]],
    [[1016,610,184],[1020,613,206],[1032,606,216],[1003,578,222],[934,551,210],[936,556,186]],
    [[1070,634,186],[1064,641,214],[1082,628,226],[1068,572,232],[1088,517,214],[1096,524,188]],
    [[1156,724,190],[1150,733,226],[1170,721,238],[1186,655,246],[1122,562,230],[1130,570,188]],
    [[1254,824,200],[1250,836,236],[1270,820,247],[1300,735,254],[1236,648,233],[1244,656,186]],
    [[1322,850,200],[1320,862,236],[1336,851,250],[1372,778,250],[1316,650,218],[1322,660,208]],
    [[1390,884,190],[1390,898,226],[1404,868,242],[1442,800,234],[1390,708,196],[1395,718,190]],
    [[1500,843,150],[1509,853,172],[1512,843,184],[1522,814,176],[1476,772,152],[1478,780,148]],
    [[1560,803,96],[1573,806,108],[1576,803,112],[1577,801,112],[1573,798,106],[1560,798,92]]
  ].map(row=>row.map(near)),1);
  trim.push(plate([[1.090,.560],[1.094,.508],[1.142,.483],[1.178,.485],[1.217,.518],[1.303,.640],[1.292,.680],[1.215,.672],[1.120,.590]],
    .209*s,.012,graphite,.010),plate([[1.115,.545],[1.119,.518],[1.150,.499],[1.174,.501],[1.206,.528],[1.274,.627],[1.223,.630]],
    .2165*s,.004,black,.008),fastener(1.128,.527,.221*s,.007),fastener(1.262,.616,.221*s,.007));
  trim.push((ctx.colorIndex===1?xrMark:xrSide)(s,trim.slice(1,4)));
  if(ctx.colorIndex!==1) trim.push(f900Mark(s,trim.slice(1,4),s>0?1331:1364,s>0?818:803,11,-.42,black));
  ctx.part('radiator_trim_'+suffix,'Radiator trim ('+suffix+')','bodywork',batch(...trim),[.25,-.04,.49*s],
    'Granite Grey blade with a bevelled upper edge, textured side cover and XR graphic. Contour estimated from the press side view.','Painted polymer',.85);
}

// Light White graphic, traced from P90373138 (right) and P90373139 (left) in
// pixels of a 0.261 mm grid. The two sides are drawn differently on the bike;
// the letter towards the front sits lower on both. A black drop shadow lies below.
const xrTrace={
  1:{o:[390,270],drop:[-7,14],paths:[
    [[122,197],[290,186],[263,97],[336,130],[352,182],[443,178],[530,225],[368,240],[388,318],[325,292],[313,243],[243,250]],
    [[455,246],[525,252],[645,308],[655,325],[630,352],[580,360],[474,330],[550,437],[440,390],[395,330],[385,280],[425,280],[470,304],[520,300],[522,288],[470,262]]]},
  [-1]:{o:[400,270],drop:[17,9],paths:[
    [[163,268],[230,240],[285,256],[330,205],[435,150],[403,205],[350,283],[430,310],[380,345],[318,325],[285,385],[188,420],[255,310],[220,292]],
    [[440,180],[605,107],[614,125],[602,200],[575,230],[498,262],[640,262],[530,325],[430,322],[395,297],[405,270],[470,243],[490,210],[482,198],[425,222]]]},
};
function xrSide(s,faces) {
  const {o,drop,paths}=xrTrace[s], g=new Group();
  const print=(corners,mat,lift,[dx,dy])=>{
    const point=p=>surface(faces,1330+s*(p.x+dx-o[0])*.261,777-(p.y+dy-o[1])*.261,s).add(V(0,0,lift*s));
    const mesh=new P.GeoBuilder();
    for(const [a,b,c] of ShapeUtils.triangulateShape(corners,[])) {
      const row=t=>corners[a].clone().lerp(corners[b],t);
      mesh.grid(samples(4,t=>samples(3,u=>point(row(t).lerp(corners[c],u)))));
    }
    g.add(new Mesh(mesh.build(),mat));
    return point;
  };
  for(const path of paths) {
    const corners=path.map(p=>new Vector2(...p));
    print(corners,black,.0010,drop);
    const point=print(corners,red,.0019,[0,0]);
    for(let i=0;i<corners.length;i++) {
      g.add(P.tube(samples(3,t=>point(corners[i].clone().lerp(corners[(i+1)%corners.length],t))),.0007,
        {material:black,segments:3,radial:4}));
    }
  }
  return g;
}

// Subdivide the angular lettering and sample the cheek at each vertex so
// the print follows the two changes in slope. Local +u reads to the right.
function xrMark(s,faces) {
  const scale=.86, g=new Group();
  const x=[[-88,41],[-29,42],[-41,67],[-12,67],[7,44],[83,44],[40,24],[20,24],[36,1],[4,1],[-13,21],[-50,21]];
  const r=[[-70,-7],[25,-7],[57,-28],[43,-40],[0,-40],[26,-64],[-10,-64],
    [-54,-26],[17,-26],[8,-20],[-55,-20]];
  // Style Sport stacks the letters.
  for(const path of [x,r]) {
    const corners=path.map(p=>new Vector2(...p));
    const triangles=ShapeUtils.triangulateShape(corners,[]);
    const point=p=>{
      return surface(faces,1312+s*p.x*scale,766+(p.y-.15*s*p.x)*scale,s).add(V(0,0,.002*s));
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
  const lens=glass(0xc3d2dc,.16), lamp=light(0xe9eef0,0x5d666c), guide=light(0xeef3f5,0x707a80), lights=[], cowl=[], screen=[];
  const smoke=ctx.colorIndex===1;
  const shield=glass(smoke?0x2b3036:0xe2eaee,smoke?.42:.20);
  shield.metalness=0;
  for(const s of [-1,1]) {
    const lo=[[1571,880,36],[1564,888,58],[1551,899,103],[1520,912,143],[1479,948,170],[1439,1000,177]];
    const hi=[[1558,902,36],[1540,938,56],[1506,982,103],[1473,1004,143],[1446,1011,170],[1439,1004,177]];
    const trace=pts=>smooth(pts.map(([x,y,z])=>mm([x,y,s*z])),20);
    const top=trace(hi),bottom=trace(lo);
    const row=(t,d=0)=>bottom.map((v,i)=>v.clone().lerp(top[i],t).add(V(d,0)));
    const pipe=(mat,r,pts)=>P.tube(pts,r,{material:mat,segments:pts.length-1,radial:7});
    lights.push(grid(lens,samples(6,t=>row(t,.003+Math.sin(Math.PI*t)*.006))),
      grid(black,[bottom,row(0,-.076),row(1,-.076),top],V(1,0)),pipe(black,.004,top),pipe(black,.004,bottom),
      grid(black,samples(10,(t,j)=>row(t,-.004-(.05+j%2*.004)*Math.sin(t*Math.PI)))),
      pipe(guide,.0024,row(.09,.002).slice(1,19)),pipe(metal,.0018,row(.17,.001).slice(2,18)),
      pipe(graphite,.003,row(.9,.001).slice(8,20)));
    // High beam inboard and below, low beam outboard and above (P90373170).
    for(const [i,t] of [[6,.42],[12,.60]]) {
      const p=row(t,-.010)[i], o=new Group(), w=.040;
      for(const [mat,width,height,x] of [[metal,w+.012,.030,-.013],[black,w+.006,.025,-.010],[lamp,w-.004,.017,-.0055]]) {
        o.add(at(P.roundedBox(.024,height,width,.0075,{material:mat,segments:1}),x,0,0));
      }
      o.rotation.y=-s*.35;
      lights.push(at(o,...p.toArray()));
    }
    const face=V(1,.3,s*.6);
    const edge=trace([[1593,823,0],[1580,832,60],[1548,850,116],[1500,874,158],[1462,898,180],[1424,925,190]]);
    const brow=trace([[1546,936,0],[1530,962,49],[1494,1004,100],[1452,1042,134],[1405,1080,148],[1352,1111,150]]);
    const ridge=trace([[1546,936,0],[1533,962,0],[1514,992,0],[1488,1018,0],[1456,1040,0],[1420,1058,0]]);
    // The black side wing runs back from the lamp to the dash.
    const wingTop=[[1439,1004,177],[1390,1041,174],[1338,1075,166],[1302,1068,158]].map(([x,y,z])=>mm([x,y,s*z]));
    const wingLow=[[1424,925,190],[1385,946,192],[1350,958,190],[1304,966,182]].map(([x,y,z])=>mm([x,y,s*z]));
    const back=brow.at(-1);
    cowl.push(grid(black,[bottom,edge],face),grid(graphite,[edge,edge.map(p=>V(p.x-.077,p.y>.86?p.y-.02:.819,p.z*.85))]),
      grid(body,[top,brow],face),grid(body,[brow,ridge],V(.4,1)),
      grid(body,[[top.at(-1),wingTop[1],wingTop[2]],[back.clone().lerp(top.at(-1),.02),back.clone().lerp(wingTop[1],.02),back]],V(0,.5,s)),
      grid(body,[[bottom[0],top[0],brow[0]],[V(1.580,.868),V(1.566,.902),V(1.5461,.936)]],V(1,0)),
      grid(black,[[bottom[0],edge[0]],[V(1.580,.868),V(1.5931,.823)]],V(1,0)),
      grid(graphite,[wingTop,wingLow],V(0,0,s)),
      grid(graphite,[[wingTop[2],wingTop[3]],[mm([1338,1070,s*118]),mm([1302,1062,s*118])]],V(0,1)),
      plate([[1.318,1.168],[1.340,1.190],[1.372,1.152],[1.402,1.095],[1.446,1.028],[1.418,1.026],[1.372,1.088],[1.334,1.140]],
        s*.096,.009,black,.008),line(black,9,[[1326,1165,s*88],[1326,1165,s*104]]));
    cowl.push(line(black,15,[[1226,923,s*12],[1377,935,s*26],[1403,968,s*101],[1326,1133,s*101]]),
      line(graphite,9,[[1460,982,s*93],[1360,1106,s*97],[1310,1164,s*102]]));
    const rows=[
      [1514,1004,35,15,4],[1478,1047,119,49,26],[1424,1114,152,61,24],
      [1368,1185,131,55,14],[1317,1258,153,51,2],[1276,1308,158,49,-2],[1268,1320,140,45,-3]
    ].map(([x,y,width,sweep,rise])=>samples(10,u=>mm([x-sweep*u*u,y+rise*u*u,width*u*s])));
    screen.push(grid(shield,rows),...rows.slice(1).map((r,i)=>pipe(graphite,.0018,[rows[i].at(-1),r.at(-1)])),pipe(graphite,.0015,rows.at(-1)),pipe(graphite,.0018,rows[0]));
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
  // Pillion pad about 110 mm above the rider dip, with a steep step at x=290.
  const pad=solid(seat,[[-32,893,910,88],[-20,882,934,120],[60,862,930,152],[160,840,922,160],[236,816,914,156],
    [284,782,900,150],[326,754,872,146],[366,742,846,143],[408,735,831,142],[460,728,826,140],
    [514,724,825,135],[560,725,829,126],[600,734,846,108],[634,760,868,90],[652,790,872,76]]);
  const seams=[], tail=[solid(black,[[-46,866,890,89],[61,842,880,124],[185,816,849,127],[308,745,782,122],[498,700,765,111]])];
  const rails=[],lamps=[];
  for(const s of [-1,1]) {
    seams.push(line(graphite,1.8,[[-12,918,122*s],[60,908,150*s],[160,900,158*s],[236,890,155*s],[284,866,150*s],
      [326,834,146*s],[366,812,143*s],[408,802,142*s],[514,800,134*s],[560,804,125*s],[600,818,107*s]]));
    folds(tail,s,[graphite,graphite,black],sections([
      [-44,[902,96],[876,116],[858,112],[850,90]],[22,[886,146],[852,158],[806,150],[800,118]],
      [90,[866,156],[816,168],[770,158],[766,124]],[160,[846,158],[782,170],[738,158],[736,126]],
      [250,[762,158],[722,170],[684,158],[684,126]],[340,[690,160],[672,166],[640,158],[642,128]],
      [430,[650,158],[628,162],[606,156],[608,130]]
    ]),1);
    // Kite-shaped painted panel: pointed at the rear, cut off at the knee.
    folds(tail,s,[body,body,black],[
      [[155,846,160],[157,844,162],[159,841,162],[160,840,150]],
      [[206,832,162],[208,812,174],[202,792,170],[206,790,152]],
      [[262,796,161],[262,764,177],[254,734,172],[258,734,152]],
      [[312,758,158],[320,722,176],[312,672,170],[316,674,150]],
      [[400,731,156],[405,694,176],[380,634,168],[384,637,148]],
      [[470,718,154],[486,672,174],[436,600,164],[440,604,146]],
      [[508,712,152],[545,650,168],[518,626,162],[518,630,144]],
      [[509,711,152],[551,645,164],[550,643,163],[546,645,146]]
    ],1);
    if(s<0) tail.push(fastener(.432,.672,-.176,.012));
    rails.push(P.rectTube([[-.011,.86,s*.12],[.123,.811,s*.165],[.188,.788,s*.173]],
      .023,.029,{material:graphite,cornerRadius:.006,bendRadius:.024}),
    P.rectTube([[-.074,.909,s*.12],[.039,.86,s*.191],[.166,.81,s*.188],[.187,.788,s*.173]],
      .021,.019,{material:graphite,cornerRadius:.006,bendRadius:.038}));
    folds(lamps,s,[black,red,red,black],[
      [[-232,858,0],[-262,856,0],[-296,843,0],[-286,824,0],[-238,816,0]],
      [[-230,856,34],[-258,853,36],[-288,842,38],[-280,825,37],[-238,817,34]],
      [[-222,850,52],[-240,847,58],[-256,840,61],[-252,828,60],[-232,820,54]]
    ],3,V(-.21,.836));
  }
  ctx.part('seat','Stepped dual seat','bodywork',batch(pad,...seams),[-.17,.54,0],
    'Rider datum at 825 mm and raised pillion pad.','Vinyl and foam',2.2);
  ctx.part('tail','Rear side panels and undertray','bodywork',batch(...tail),[-.26,.19,0],
    'Inset painted panels between the tubular rails and seat.','Polymer',.87);
  ctx.part('grab_rail','Passenger handgrips','bodywork',batch(...rails),[-.4,.4,0],
    'Open grab handles around the pillion seat.','Coated alloy',.88);
  ctx.part('taillight','LED tail and stop lamp','electrical',batch(...lamps),[-.64,.24,0],
    'Red lens closing the end of the plate carrier, as in P90373139 and P90373159.','Polycarbonate',.29);
  ctx.tailLight=V(-.292,.842);
  ctx.part('plate_holder','Rear mudguard and plate carrier','bodywork',batch(
    solid(black,[[-236,816,858,58],[-205,814,862,66],[-150,817,858,58],[-120,816,850,40],[-50,816,856,44],[7,812,862,96]]),
    // Curved arm from the side profile; the plate itself sets the length datum.
    plate([[-.252,.826],[-.206,.822],[-.206,.796],[-.213,.762],[-.236,.722],[-.272,.684],[-.312,.676],[-.318,.688],[-.262,.790]],
      0,.092,black,.007,[],.005),block(graphite,-301.2,752,0,8,168,150,-.43),
    block(black,-262,804,0,12,34,74),block(red,-271,804,0,8,22,68)),
    [-.64,-.14,0],'Plate bracket with number plate lamp and rear reflector.','Polymer',.73);
}

function signals(ctx,front) {
  const parts=[], clear=plastic(0xcfd3d4,{gloss:true});
  for(const s of [-1,1]) {
    const [x,y,z,dir]=front?[1424,722,262,1]:[-214,834,142,-1];
    // Tapered dark stalk with a clear lens; the LEDs only light up amber.
    parts.push(line(black,9,front?[[1385,760,178*s],[1400,732,206*s],[x-6,y,(z-20)*s]]:[[x+16,y,48*s],[x,y,(z-20)*s]]),
      block(black,x-dir*3,y,z*s,34,30,62,-dir*.08),block(clear,x+dir*13,y-1,(z+1)*s,11,22,54,-dir*.08),
      block(amber,x+dir*13,y-1,(z-14)*s,12,9,12,-dir*.08));
  }
  ctx.part('signals_'+(front?'front':'rear'),(front?'Front':'Rear')+' indicators','electrical',
    batch(...parts),[front?.48:-.47,.05,.22],'Flexible stalks, dark housings and clear LED lenses.','Polymer',.23);
}

function guards(ctx,body) {
  const front=[],rear=[];
  function arch(axle,r,a,b,width,crown,material) {
    return P.shell(samples(9,t=>{
      const v=(a+(b-a)*t)*Math.PI/180;
      return axle.clone().add(V(r*Math.cos(v),r*Math.sin(v)));
    }),{center:axle,width,crown,material,samples:20,across:10,lip:.004});
  }
  front.push(arch(ctx.L.frontAxle,.311,59,144,[.070,.124,.134,.134,.128],.020,black),
    arch(ctx.L.frontAxle,.315,81,137,[.138,.140,.140,.136],.022,body));
  rear.push(arch(ctx.L.rearAxle,.33,15,66,[.192,.192,.126],.026,black));
  for(const s of [-1,1]) {
    // Long painted leg in front of each slider, from the arch to the axle clamp.
    const leg=[[[1572,614,57],[1502,618,58],[1424,602,56]],[[1567,606,68],[1500,602,70],[1424,572,69]],[[1558,552,75],[1507,545,79],[1452,528,75]],
      [[1572,500,80],[1520,496,85],[1472,490,80]],[[1583,448,84],[1535,450,88],[1492,452,83]],
      [[1571,398,85],[1543,399,88],[1516,400,85]],[[1566,334,85],[1557,331,87],[1548,329,85]]
    ].map(row=>row.map(([x,y,z])=>mm([x,y,s*z])));
    front.push(grid(body,leg,V(0,.2,s)),line(black,8,[[1536,378,s*86],[1503,366,s*98]]),
      fastener(1.548,.378,s*.088,.005),fastener(1.538,.450,s*.089,.005));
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
  // Granite Grey metallic matt samples as a warm mid grey in both the studio
  // (#a3a49f) and the outdoor press photos, much lighter than the #515254 swatch.
  const grey=sided(plastic(0x92938d,{roughness:.5}));
  tank(ctx,grey);
  for(const s of [-1,1]) sidePanel(ctx,s,body,grey);
  nose(ctx,body);
  rear(ctx,body);
  signals(ctx,true);
  signals(ctx,false);
  guards(ctx,body);
}
