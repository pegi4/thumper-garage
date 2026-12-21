// EU MY24. Measured from the Gen 2 side grid, MY24 folder and front/rear
// three-quarter press views. Stations in mm. Depth, returns, optical surfaces
// and concealed parts are estimates. No texture or font dependencies.
import { CatmullRomCurve3, DoubleSide, Mesh, MeshStandardMaterial } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V, batch, at } from './layout.js';

const mm = ([x,y,z=0])=>V(x/1000,y/1000,z/1000);
const samples = (n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
const low = ()=>P.getDetail()<.8;
const black=plastic(0x141719), grey=plastic(0x303338), vinyl=plastic(0x222225,{roughness:.79});
const finish=(color,metalness=.1,roughness=.38,emissive=0)=>
  new MeshStandardMaterial({color,metalness,roughness,emissive,side:DoubleSide});
const insert=finish(0x101b25,.16,.51);
const silver=finish(0x8e969c,.65), ink=finish(0xfafafa,0,.4,0x393939);
const led=finish(0xe4f6ff,.15,.23,0x92acbc), red=finish(0xbc101e,.15,.21,0x560007);
const amber=finish(0xff8734,0,.2,0x622900);
function tube(mat,r,path,n=8) {
  return P.tube(path.map(mm),r/1000,{material:mat,radial:n,segments:path.length===2?1:path.length*2});
}
function box(material,x,y,z,w,h,d,a=0) {
  const b=P.roundedBox(w/1000,h/1000,d/1000,Math.min(w,h,d)*.00022,{segments:1,material});
  b.rotation.z=a;
  return at(b,x/1000,y/1000,z/1000);
}
function panel(material,z,t,outline,b=1) {
  return at(P.plate(outline.map(([x,y])=>[x/1000,y/1000]),t/1000,
    {bevel:b/1000,bevelSegments:1,material}),0,0,z/1000);
}
function skin(material,rings,k=low()?1:3) {
  const n=k*(rings.length-1);
  const traces=rings[0].map((_,j)=>new CatmullRomCurve3(rings.map(row=>mm(row[j]))).getPoints(n));
  return P.loft(Array.from({length:n+1},(_,i)=>traces.map(row=>row[i])),{material});
}
function pod(mat,sections,exponent=.48) {
  const f=a=>Math.sign(a)*Math.abs(a)**exponent;
  return skin(mat,sections.map(([x,y0,y1,w])=>samples(low()?12:24,t=>{
    const a=2*Math.PI*t;
    return [x,(y1+y0+(y1-y0)*f(Math.sin(a)))/2,w*f(Math.cos(a))];
  }).slice(0,-1)));
}
function fuel(ctx) {
  ctx.part('fuel_tank','13 L fuel tank','fuel',batch(
    pod(black,[[535,736,755,54],[579,719,803,79],[680,715,892,108],
      [742,715,930,116],[851,718,938,116],[936,764,922,99],[989,838,888,52]]),
    tube(black,47,[[824,930],[824,966]],24)),[-.1,.38,0],
    'Central vessel beneath the removable spoilers. Internal profile estimated.','Fuel tank assembly',3.3);
  ctx.part('tank_cover','Centre tank spoiler','bodywork',pod(plastic(0x101419,{gloss:true}),
    [[681,905,930,60],[722,898,955,87],[799,914,964,108],[866,909,960,106],
      [930,885,947,85],[960,864,921,63],[978,877,896,48]]),[0,.62,0],
    'Dark raised centre panel around the filler.','Polymer',.37);
  const cap=[tube(black,60,[[824,951],[824,966]],36),tube(silver,56,[[824,966],[824,969]],36),
    tube(black,39,[[824,969],[824,970]],32),tube(M.castAlu,36,[[824,970],[824,972]],32),
    box(silver,819,973,0,49,6,26),box(black,807,976,0,3,2,13)];
  for(let i=0;i<6;i++) {
    const x=824+48*Math.cos(i*Math.PI/3),z=48*Math.sin(i*Math.PI/3);
    cap.push(tube(black,3.8,[[x,969,z],[x,970,z]],6));
  }
  ctx.part('fuel_cap','Locking filler cap','fuel',batch(...cap),[.04,.76,0],
    'Six fixing points around the central lock cover.','Aluminium',.23);
}

// Independent side artwork. Reverse the layout and the slant of the strokes
// on the left face, keeping the baseline parallel to the nose of the panel.
function number(s) {
  const stroke=outline=>panel(ink,s*221,1.2,outline.map(([u,v])=>{
    const x=s*(u+v*.12-91);
    return [1031+x,829+1.23*v-.111*x];
  }),0);
  return [
    stroke([[0,15],[12,15],[12,0],[51,0],[51,15],[65,15],[65,-15],[51,-15],[51,-6],[0,-6]]),
    stroke([[75,15],[150,15],[150,9],[75,9]]),stroke([[75,-9],[150,-9],[150,-15],[75,-15]]),
    stroke([[75,9],[89,9],[89,-9],[75,-9]]),stroke([[136,9],[150,9],[150,-9],[136,-9]]),
    stroke([[161,15],[176,15],[176,-15],[161,-15]])];
}
function spoiler(ctx,s,paint) {
  // Vertical sections, from the diagonal seat seam to the horn at the fork.
  // x, top and bottom heights, widths at shoulder, knee and lower crease,
  // then the inside edge. Short returns avoid a chord through the recess.
  const stations=[
    [358,618,609,139,140,141,111],
    [432,677,588,135,138,143,108],
    [500,732,620,128,134,147,98],
    [574,792,659,118,129,150,86],
    [645,850,687,112,126,153,75],
    [678,879,695,111,126,154,70],
    [690,916,698,112,127,154,66],
    [697,939,700,114,128,154,62],
    [728,937,706,128,131,155,66],
    [780,932,715,151,140,158,73],
    [838,924,724,178,155,163,78],
    [887,913,730,199,177,170,84],
    [927,904,736,211,198,181,92],
    [970,888,742,216,212,193,111],
    [1015,878,749,217,217,203,144],
    [1116,861,765,216,217,209,155],
    [1147,853,772,213,216,208,161],
    [1156,845,780,205,212,203,166],
    [1161,833,792,192,201,192,169]
  ];
  const rows=stations.map(([x,top,bottom,a,b,c,inside])=>{
    const point=(y,z)=>mm([x,y,s*z]);
    const h=top-bottom,lip=Math.min(9,h*.16);
    return [point(top-1,inside),point(top,a-8),point(top-lip,a),
      point(top-h*.29,a*.68+b*.32),point(top-h*.63,b),
      point(bottom+lip,c),point(bottom,c-6),point(bottom+1,c-14),
      point(top-h*.63,b-8),point(top-h*.29,a*.68+b*.32-8)];
  });
  const shell=new P.GeoBuilder();
  // Keep the turned edges independent of the broad face normals.
  for(const [a,b] of [[0,1],[1,2],[2,5],[5,6],[6,7],[7,9]])
    shell.grid(rows.map(row=>row.slice(a,b+1)),{flip:s>0});
  shell.grid(rows.map(row=>[row[9],row[0]]),{flip:s>0});
  for(const row of [rows[0],rows.at(-1)]) {
    const outline=row.map(p=>[p.y,p.z]);
    shell.cap(row,outline,V(row===rows[0]?-1:1,0));
  }
  const parts=[new Mesh(shell.build(),paint)];
  // Inset and fine metallic reveal around its perimeter.
  const edge=[[880,851],[886,865],[900,872],[959,870],[1119,850],[1142,845],
    [1150,837],[1152,815],[1148,798],[1138,792],[1033,783],[1004,784],[935,805],[891,826],[881,837]];
  parts.push(panel(paint,s*193,30,edge,9),panel(silver,s*211,13,edge,2),
    panel(insert,s*216,8,edge.map(([x,y])=>[1018+(x-1018)*.985,828+(y-828)*.955]),2),
    ...number(s));
  if(ctx.colorIndex===1) parts.push(tube(finish(0xfce22d),3.4,
    stations.slice(0,7).map(([x,y,,z])=>[x,y-8,s*z])));
  ctx.part('tank_cover_'+(s>0?'r':'l'),(s>0?'Right':'Left')+' tank spoiler','bodywork',batch(...parts),
    [.04,.18,.49*s],'Swept knee recess and 401 side insert.','Painted polymer',.72);
  const trim=[[987,474],[1072,675],[1084,689],[1161,676],[1176,662],[1090,466],[1080,455]];
  ctx.part('radiator_trim_'+(s>0?'r':'l'),(s>0?'Right':'Left')+' radiator cover','bodywork',
    batch(panel(grey,s*180,31,trim,10),panel(black,s*163,7,trim,2)),[.16,0,.36*s],
    'Sloping end cover over the side tank.','Polymer',.22);
}

function seat(ctx) {
  const pad=pod(vinyl,[[-125,842,856,68],[-100,838,877,111],[-33,826,885,127],
    [118,802,883,140],[195,788,872,145],[247,778,845,145],[387,751,820,130],
    [482,739,829,109],[548,782,853,98],[644,860,911,84],[687,897,940,74],[705,927,938,58]]);
  const strap=pod(plastic(0x171719,{roughness:.65}),[[85,804,886,141],[89,803,889,143],
    [119,800,887,145],[123,801,883,143]]);
  const tray=[pod(black,[[-136,805,841,79],[-66,792,833,110],[75,775,811,115],
    [170,745,793,118],[278,687,772,122],[347,628,759,120],[450,652,742,103],[502,708,745,88]])];
  const seams=[];
  for(const s of [-1,1]) {
    tray.push(panel(grey,s*121,12,[[108,798],[480,726],[352,625],[299,642],[170,746],[99,758]],3),
      panel(black,s*126,6,[[117,792],[471,726],[352,634],[308,650],[166,759],[112,771]],2));
    seams.push(tube(black,2,[[-113,844,s*92],[-35,836,s*124],[103,812,s*139],[241,791,s*142],
      [381,761,s*129],[475,751,s*110],[564,812,s*98],[654,890,s*83]]));
    for(const [x,y,z] of [[12,803,119],[59,796,119],[192,753,133]]) {
      tray.push(tube(M.darkSteel,11,[[x,y,s*(z-10)],[x,y,s*z]]),
        tube(silver,7,[[x,y,s*z],[x,y,s*(z+2)]]),tube(black,4,[[x,y,s*(z+2)],[x,y,s*(z+3)]],6));
    }
  }
  ctx.part('seat','Dual seat and passenger strap','bodywork',batch(pad,strap,...seams),[-.19,.47,0],
    'One stepped cushion with an 820 mm rider datum.','Foam and vinyl',1.8);
  ctx.part('tail','Rear covers and undertray','bodywork',batch(...tray),[-.27,.14,0],
    'Tapered rear panels above the offset spring.','Polymer',.78);
  ctx.seat=V(.387,.820);
}

function tail(ctx) {
  const lamps=[pod(black,[[-178,796,804,72],[-151,780,833,94],[-111,792,836,91]]),
    pod(finish(0x9ca3a6,.35,.21),[[-183,802,811,72],[-172,791,824,85],[-147,797,832,94]])];
  for(const y of [803,810,817])
    lamps.push(tube(red,2.4,[[-164,y+3,-82],[-180,y,-55],[-184,y,0],[-180,y,55],[-164,y+3,82]]));
  ctx.part('taillight','LED tail and stop lamp','electrical',batch(...lamps),[-.5,.24,0],
    'Clear wraparound lens tucked under the pillion.','Polycarbonate',.25);
  ctx.tailLight=V(-.184,.81);
  ctx.part('plate_holder','Rear mudguard and plate carrier','bodywork',batch(
    pod(black,[[-339,681,728,39],[-290,710,743,40],[-180,752,783,61],[-90,772,805,85],[30,766,798,90]]),
    box(black,-359,625,0,24,202,120,-.49),box(grey,-380,619,0,6,156,210,-.49),
    box(black,-332,697,0,37,29,69),box(led,-340,683,0,13,4,39),box(red,-344,710,0,16,24,83)),
    [-.56,-.11,0],'Blank plate mount, reflector and plate light.','Polymer',.64);
}

function head(ctx) {
  const {x,y}=ctx.L.headlight;
  const X=x*1000,Y=y*1000;
  const disc=(mat,r,a,b)=>tube(mat,r,[[X+a,Y],[X+b,Y]],48);
  const revolve=(material,profile,segments=56)=>at(P.lathe(
    profile.map(([r,d])=>[r/1000,d/1000]),{axis:'x',segments,material}),x,y);
  const lens=finish(0x95b6c6,.2,.12);
  Object.assign(lens,{transparent:true,opacity:.11,depthWrite:false});
  const mirror=finish(0x8394a1,.84,.21);
  mirror.flatShading=true;
  const light=[disc(black,87,-100,-50),disc(grey,106,-59,-42),
    revolve(black,[[108,-43],[110,-36],[110,-11],[105,-5],[102,0],[82,0],[79,-4],[79,-42]]),
    revolve(silver,[[110,-12],[110,-9],[106,-5]]),
    revolve(lens,[[81,3],[56,6],[1,7]]),
    box(black,X-14,Y,0,50,33,163),box(black,X+5,Y,0,12,32,217),
    box(grey,X+11,Y,0,7,24,90),box(black,X+15,Y,0,3,12,63)];
  for(const s of [-1,1]) {
    const arc=r=>samples(low()?12:28,t=>{
      const a=.219+t*(Math.PI-.438);
      return [X+1,Y+s*r*Math.sin(a),r*Math.cos(a)];
    });
    light.push(tube(led,5,arc(95)),tube(silver,1.8,arc(83)),
      panel(black,s*96,16,[[1150,877],[1245,882],[1256,778],[1188,779]],5),
      tube(M.darkSteel,10,[[1191,845,98*s],[1191,845,106*s]]));
    // Stepped optical facets run from the emitter out to the round aperture.
    const bowl=new P.GeoBuilder();
    const sectors=low()?12:20;
    for(let i=0;i<sectors;i++) {
      const strip=[[12,-37],[37,-32],[37,-35],[60,-21],[60,-25],[80,-3]];
      bowl.grid(strip.map(([r,d])=>[i,i+1].map(k=>{
        const angle=Math.PI*k/sectors;
        return mm([X+d+(k%2)*2,Y+s*r*Math.sin(angle),r*Math.cos(angle)]);
      })),{flip:s>0});
    }
    light.push(new Mesh(bowl.build(),mirror),box(silver,X-29,Y+s*19,0,18,6,56));
  }
  ctx.part('headlight','Split-ring LED headlamp','electrical',batch(...light),[.47,.15,0],
    'Upper and lower light guides, faceted reflector and horizontal bridge.','Polycarbonate',1.06,ctx.steered);
  ctx.headlight=V(x,y);
}

function signals(ctx,front) {
  const parts=[];
  for(const s of [-1,1]) {
    const [x,y,z,d]=front?[1240,765,180,1]:[-306,710,145,-1];
    parts.push(tube(black,8,[[x,y,s*(front?51:31)],[x,y,s*(z-26)]]),
      box(black,x,y,s*z,23,20,71),box(silver,x+11*d,y,s*z,6,15,66));
    for(const p of [-19,0,19]) parts.push(box(amber,x+14*d,y,s*z+p,3,7,9));
  }
  ctx.part(front?'signals_front':'signals_rear',(front?'Front':'Rear')+' LED indicators','electrical',
    batch(...parts),[front ? .48 : -.47,.04,.22],'Slim clear indicators with amber emitters.','Polymer',.18,
    front?ctx.steered:undefined);
}

function guards(ctx) {
  function arch(center,r,start,end,width,crown,material) {
    return P.shell(samples(9,t=>{
      const a=(start+(end-start)*t)*Math.PI/180;
      return center.clone().add(V(r*Math.cos(a),r*Math.sin(a)));
    }),{center,width,crown,material,lip:.002,samples:low()?14:25,across:low()?6:10});
  }
  const front=[arch(ctx.L.frontAxle,.285,67,157,[.143,.136,.116,.12,.128],.021,black)];
  const rear=[arch(ctx.L.rearAxle,.302,27,69,[.168,.171,.172,.165],.026,black)];
  for(const s of [-1,1]) {
    front.push(panel(black,s*70,9,[[1290,570],[1374,581],[1478,555],[1450,362],
      [1440,349],[1404,335],[1385,344],[1362,416]],4));
    for(const [x,y] of [[1402,382],[1375,436]]) {
      const fx=1368-(y-293)*Math.tan(ctx.L.rake);
      front.push(tube(black,9,[[fx,y,s*93],[x,y,s*79]]),tube(M.darkSteel,7,[[x,y,s*75],[x,y,s*82]],6));
    }
    rear.push(panel(black,s*85,7,[[132,579],[132,538],[185,470],[179,390],
      [197,387],[268,469],[227,518],[167,571]],4),
      tube(black,11,[[185,397,s*85],[185,397,s*119]]));
  }
  ctx.part('front_fender','Front mudguard','bodywork',batch(...front),[.48,.24,0],
    'Short nose and deep slider guards.','Polymer',.44,ctx.frontUnsprung);
  ctx.part('rear_hugger','Rear splash shield','bodywork',batch(...rear),[-.2,.26,.23],
    'Short arch carried above the tyre on the swingarm.','Polymer',.31,ctx.rearUnsprung);
  ctx.part('chain_guard','Chain guard and guide','bodywork',batch(
    panel(black,-122,7,[[-95,448],[-52,464],[231,469],[287,449],[246,434],[-72,430]],2),
    box(black,87,461,-108,340,6,30,.016),
    panel(black,-126,8,[[157,454],[182,390],[198,390],[208,452]],2),
    panel(black,-119,8,[[307,435],[352,469],[549,468],[555,451],[401,450],[354,417]],2),
    box(black,449,464,-99,212,7,42),box(black,531,426,-118,23,57,9)),[-.02,.16,-.4],
    'Upper run shield and swingarm chain guide.','Polymer',.21,ctx.rearUnsprung);
}

export function buildBody(ctx) {
  const paint=finish(ctx.C.primary,ctx.colorIndex===1 ? .1 : .34,.34);
  fuel(ctx);
  for(const s of [-1,1]) spoiler(ctx,s,paint);
  seat(ctx);
  head(ctx);
  tail(ctx);
  signals(ctx,true);
  signals(ctx,false);
  guards(ctx);
}
