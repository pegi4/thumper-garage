// EU MY24. Measured from the Gen 2 side grid, MY24 folder and front/rear
// three-quarter press views. Stations in mm. Depth, returns, optical surfaces
// and concealed parts are estimates. No texture or font dependencies.
import { CatmullRomCurve3, DoubleSide, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V, batch, at, tailTaper } from './layout.js';

const mm = ([x,y,z=0])=>V(x/1000,y/1000,z/1000);
const samples = (n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
const low = ()=>P.getDetail()<.8;
const black=plastic(0x141719), grey=plastic(0x303338), vinyl=plastic(0x222225,{roughness:.79});
const finish=(color,metalness=.1,roughness=.38,emissive=0)=>
  new MeshStandardMaterial({color,metalness,roughness,emissive,side:DoubleSide});
const insert=finish(0x101b25,.16,.51);
const silver=finish(0x8e969c,.65), ink=finish(0xfafafa,0,.4,0x393939);
const white=finish(0xb6babd,.05,.45);
const emblem=finish(0x6b7077,.1,.5);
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
// Monotone cubic through (X,Y). Returns the value, the last slope is kept for
// carrying a section on into its rolled edge.
function smooth(X,Y) {
  const d=X.slice(1).map((x,i)=>(Y[i+1]-Y[i])/(x-X[i]));
  const m=X.map((_,i)=>i===0?d[0]:i===d.length?d[i-1]:d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]));
  const f=x=>{
    let i=0;
    while(i<d.length-1&&x>X[i+1]) i++;
    const h=X[i+1]-X[i],t=(x-X[i])/h,q=1-t;
    return Y[i]*(1+2*t)*q*q+m[i]*h*t*q*q+Y[i+1]*t*t*(3-2*t)-m[i+1]*h*t*t*q;
  };
  return Object.assign(f,{slope:m.at(-1)});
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

// Flat ribbons for small artwork. Two triangles per straight stroke.
function strokes(material,lines,width,place,flip=false) {
  const art=new P.GeoBuilder();
  for(const line of lines) for(let i=1;i<line.length;i++) {
    const [a,b]=[line[i-1],line[i]],dx=b[0]-a[0],dy=b[1]-a[1],k=width/2/Math.hypot(dx,dy);
    const edge=(p,q)=>[place(p[0]-dy*k+q*dx*k,p[1]+dx*k+q*dy*k),place(p[0]+dy*k+q*dx*k,p[1]-dx*k+q*dy*k)];
    art.grid([edge(a,-1),edge(b,1)],{flip});
  }
  return new Mesh(art.build(),material);
}
const yellow=finish(0xfce22d), gold=finish(0x8d7a2c);

// The nose of each cover is a flat plane that opens towards the fork.
const nose=x=>203+(x-893)*.055;
// Rounded rear lobe and tapering lower edge, traced from the MY25 profile.
const field=[[865,860],[884,876],[1126,850],[1141,838],[1137,792],[1008,786],[940,801],[873,836]];
// Independent side artwork. Reverse the layout and the slant of the strokes
// on the left face, keeping the baseline parallel to the nose of the panel.
function badge(s) {
  const face=(material,lift,t,outline,bevel)=>{
    const mesh=panel(material,s*lift,t,outline,bevel),p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++) p.setZ(i,p.getZ(i)+s*nose(p.getX(i)*1000)/1000);
    return mesh;
  };
  const stroke=outline=>face(ink,3.4,1.2,outline.map(([u,v])=>{
    const x=s*(u+v*.12-91);
    return [1031+x,829+1.23*v-.111*x];
  }),0);
  const outline=P.filletPolygon(field,[13,11,9,9,9,60,60,17],low()?3:7).map(p=>[p.x,p.y]);
  return [face(insert,-1.8,9,outline,.8),
    stroke([[1,15],[9,15],[9,-1],[53,-1],[53,15],[62,15],[62,-15],[53,-15],[53,-6],[1,-6]]),
    stroke([[77,15],[148,15],[148,10],[77,10]]),stroke([[77,-10],[148,-10],[148,-15],[77,-15]]),
    stroke([[77,10],[86,10],[86,-10],[77,-10]]),stroke([[139,10],[148,10],[148,-10],[139,-10]]),
    stroke([[163,15],[172,15],[172,-15],[163,-15]])];
}
function spoiler(ctx,s,paint) {
  // Vertical sections, from the diagonal seat seam to the horn at the fork.
  // x, top and bottom heights, widths at shoulder, knee and lower crease,
  // inside edge and height of the knee crease. The seam is one straight line
  // and the lower edge steps up ahead of the shock, both from the MY25 profile.
  const seam=x=>622+(x-353)*.9215;
  const stations=[
    [353,622,613,137,138,139,112],
    [380,seam(380),604,136,137,140,110],
    [412,seam(412),597,134,137,140,106],
    [470,seam(470),622,129,134,141,98],
    [535,seam(535),655,122,131,144,88],
    [600,seam(600),688,116,128,149,78],
    [622,seam(622),697,115,127,151,75],
    [650,seam(650),701,113,127,153,70],
    [690,seam(690),707,113,127,153,64],
    [697,939,708,114,127,153,62],
    [728,941,711,126,130,154,66],
    [780,937,718,149,141,157,73],
    [820,931,725,166,157,161,76,.65],
    [842,926,729,182,176,164,79,.68],
    [860,921,732,196,195,167,81,.74],
    [874,917,735,nose(874)-.6,nose(874)-.6,169,83,.78],
    [893,911,738,nose(893),nose(893),173,86,.8],
    [932,902,744,nose(932),nose(932),181,92,.8],
    [1000,884,755,nose(1000),nose(1000),193,120,.8],
    [1060,871,764,nose(1060),nose(1060),203,150,.8],
    [1116,861,772,nose(1116),nose(1116),209,158,.8],
    [1147,854,779,216,217,209,163,.8],
    [1157,846,786,208,212,204,166,.8],
    [1162,835,797,194,201,193,169,.8]
  ];
  // Refine between the measured stations without overshoot.
  const X=stations.map(r=>r[0]), curves=stations[0].slice(1).map((_,j)=>smooth(X,stations.map(r=>r[j+1])));
  curves[6]=smooth(X,stations.map(r=>r[7]??.63));
  const fine=X.flatMap((x,i)=>i&&!low()&&x-X[i-1]>16?[(x+X[i-1])/2,x]:[x]);
  // One soft section from the shoulder through the knee recess into a rolled
  // lower turn. No creases on the outer face.
  const steps=low()?6:11, turns=low()?2:5;
  const section=x=>{
    const [top,bottom,a,b,c,inside,knee]=curves.map(f=>f(x)), h=top-bottom;
    const lip=Math.min(9,h*.16), turn=Math.min(20,h*.16), k=Math.min(knee,.78);
    const face=smooth([lip,h*.29,h*k,h-turn],[a,a*.68+b*.32,b,c]);
    return {top,bottom,a,b,inside,h,k,lip,turn,face,corner:face(h-turn)+face.slope*turn};
  };
  const rows=fine.map(x=>{
    const {top,bottom,a,b,inside,h,k,lip,turn,face,corner}=section(x), point=(y,z)=>mm([x,y,s*z]);
    return [point(top-1,inside),point(top,a-6),point(top-lip*.3,a-1.7),
      ...samples(steps,t=>{const d=lip+t*(h-turn-lip);return point(top-d,face(d));}),
      ...samples(turns,t=>point(bottom+turn*(1-t)**2,face(h-turn)*(1-t)**2+2*t*(1-t)*corner+t*t*(corner-turn*.8))).slice(1),
      point(bottom+1,corner-turn*.8-8),
      point(top-h*k,b-8),point(top-h*.29,a*.68+b*.32-8)];
  });
  // Unpainted inner wall and seam return, so no white edge shows from behind.
  const shell=new P.GeoBuilder(), lining=new P.GeoBuilder(), last=rows[0].length-1;
  const seamEnd=fine.findIndex(x=>x>=697);
  lining.grid(rows.slice(0,seamEnd+1).map(row=>row.slice(0,2)),{flip:s>0});
  shell.grid(rows.slice(seamEnd).map(row=>row.slice(0,2)),{flip:s>0});
  shell.grid(rows.map(row=>row.slice(1,last-2)),{flip:s>0});
  for(const [a,b] of [[last-3,last-2],[last-2,last]])
    lining.grid(rows.map(row=>row.slice(a,b+1)),{flip:s>0});
  lining.grid(rows.map(row=>[row[last],row[0]]),{flip:s>0});
  for(const row of [rows[0],rows.at(-1)]) {
    const outline=row.map(p=>[p.y,p.z]);
    (row===rows[0]?lining:shell).cap(row,outline,V(row===rows[0]?-1:1,0));
  }
  const parts=[new Mesh(shell.build(),paint),new Mesh(lining.build(),black),...badge(s)];
  if(ctx.colorIndex===1) {
    // Flat decal just inside the straight seam.
    const stripe=new P.GeoBuilder();
    stripe.grid(fine.filter(x=>x>=380&&x<=684).map(x=>{
      const {top,a,lip,face}=section(x);
      return [4.5,lip,17].map(d=>mm([x,top-d,s*(.9+(d<lip?a-1.7*(lip-d)/(lip*.7):face(d)))]));
    }),{flip:s>0});
    parts.push(new Mesh(stripe.build(),yellow));
  }
  ctx.part('tank_cover_'+(s>0?'r':'l'),(s>0?'Right':'Left')+' tank spoiler','bodywork',batch(...parts),
    [.04,.18,.49*s],'Swept knee recess and 401 side insert.','Painted polymer',.72);
  radiatorCover(ctx,s);
}

// Crown and arch are one outline around the H, as printed on the MY25 cover.
const half=[[40,-18],[40,24],[37,35],[32,41],[33,49],[40,57],[40,69],[24,69],[22,61],[17,57],[12,61],[10,69]];
const inner=[[-28,-18],[-28,16],[-20,26],[20,26],[28,16],[28,-18]];
const mark=[[...half,...half.slice().reverse().map(([a,b])=>[-a,b]),...inner],
  [[-19,-20],[-19,17],[-8,17],[-8,4],[8,4],[8,17],[19,17],[19,-20],[8,-20],[8,-6],[-8,-6],[-8,-20]]];

// Shell over the side tank. Rolled front and rear edges, a rounded top that
// turns inboard and a flat facet below the crease. Emblem is tone on tone.
function radiatorCover(ctx,s) {
  const up=[.359,.934],across=[.975,-.222];
  const place=(a,b,z)=>mm([1075+a*across[0]+b*up[0],583+a*across[1]+b*up[1],s*z]);
  const smooth=t=>{const x=Math.max(0,Math.min(1,t));return x*x*(3-2*x);};
  const face=b=>195-20*smooth((b-72)/40)-12*Math.max(0,(b-94)/18)**2-15*Math.max(0,(-58-b)/54);
  const ends=low()?[-112,-104,-58,72,98,112]:[-112,-109,-100,-59,-57,40,72,82,92,101,108,112];
  const rows=ends.map(b=>{
    const round=Math.max(0,(Math.abs(b)-98)/14),half=52-9*(1-Math.sqrt(1-Math.min(1,round)**2));
    // The front edge rolls round towards the core and shows as a deep band.
    const row=[[-1,-23],[-1,-9],[-.95,-3],[-.84,0],[.72,0],[.86,-2.5],[.96,-9],[1,-17],[1,-23]];
    return [...row.map(([a,z])=>place(a*half,b,face(b)+z)),
      ...row.slice().reverse().map(([a,z])=>place(a*(half-4),b,face(b)+z-(z<-15?0:4)))];
  });
  const art=(outline)=>{
    const mesh=panel(emblem,0,.8,outline.map(([a,b])=>[a,b]),0),p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++) {
      const q=place(p.getX(i)*1000,p.getY(i)*1000,195.2+s*p.getZ(i)*1000);
      p.setXYZ(i,q.x,q.y,q.z);
    }
    mesh.geometry.computeVertexNormals();
    return mesh;
  };
  const glyphs={H:[[[0,0],[0,6]],[[4,0],[4,6]],[[0,3],[4,3]]],u:[[[0,4],[0,0],[3.2,0],[3.2,4]]],
    s:[[[3.2,4],[0,4],[0,2],[3.2,2],[3.2,0],[0,0]]],q:[[[3.2,-1.8],[3.2,4],[0,4],[0,0],[3.2,0]]],
    v:[[[0,4],[1.6,0],[3.2,4]]],a:[[[0,4],[3.2,4],[3.2,0],[0,0],[0,2.2],[3.2,2.2]]],
    r:[[[0,0],[0,4],[2.2,4]]],n:[[[0,0],[0,4],[3.2,4],[3.2,0]]]};
  let pen=-22;
  const word=[...'Husqvarna'].flatMap(c=>{
    const lines=glyphs[c].map(line=>line.map(([u,v])=>[u+pen,v]));
    pen+=c==='H'?5.6:c==='r'?3.7:4.8;
    return lines;
  });
  ctx.part('radiator_trim_'+(s>0?'r':'l'),(s>0?'Right':'Left')+' radiator cover','bodywork',
    batch(P.loft(rows,{material:grey}),...mark.map(art),
      strokes(emblem,word,1.5,(u,v)=>place(s*u*1.7,v*1.7-41,196),true)),[.16,0,.36*s],
    'Sculpted shell over the side tank with a tone-on-tone crowned emblem.','Polymer',.22);
}

function seat(ctx) {
  const pad=[[-141,851,862,82],[-132,843,881,99],[-108,836,892,114],
    [-30,826,896,129],[60,814,896,137],[126,806,894,141]], pillion=pod(vinyl,pad,.36);
  // Rider cushion drops off the raised pad and climbs along the tank seam.
  const cushion=[[126,804,890,139],[166,798,889,142],[192,793,882,143],[222,788,862,144],
    [262,779,842,145],[318,762,827,145],[387,748,820,142],[448,737,826,133],[500,758,843,122],
    [560,816,872,111],[615,866,908,99],[662,908,936,85],[695,935,947,72]], rider=pod(vinyl,cushion,.42);
  const strap=pod(plastic(0x171719,{roughness:.65}),[[84,809,896,140],[88,804,900,145],
    [122,800,898,147],[127,804,893,142]],.36);
  // One closed cover under the rider and a slim flank beside the pad.
  const outline=[[118,795],[462,735],[350,630],[332,620],[282,640],[234,670],[187,716],[152,752],[122,771]];
  const tray=[pod(black,[[-138,806,846,74],[-60,792,834,94],[75,775,814,103]]),
    // Inner mudguard sheet between the frame rails, clear of the tyre at full travel.
    pod(black,[[56,766,781,101],[150,747,762,102],[234,699,716,102],[300,648,668,102],[345,622,640,102]])];
  const seams=[];
  const word=[[[0,1],[.32,0],[.64,1]],[[1,0],[1,1]],[[1.3,1],[2,1]],[[1.65,1],[1.65,0]],
    [[2.35,0],[2.35,1],[2.95,1],[2.95,.45],[2.35,.45]],[[3.3,0],[3.3,1]],[[3.65,1],[3.65,0],[4.2,0]],
    [[5.05,1],[4.5,1],[4.5,0],[5.05,0]],[[4.5,.5],[4.95,.5]],[[5.4,0],[5.4,1],[6,0],[6,1]]];
  for(const s of [-1,1]) {
    const flank=panel(black,s*131,6,[[-112,840],[118,798],[122,770],[86,765],[-20,781],[-104,800]],2);
    const p=flank.geometry.attributes.position;
    for(let i=0;i<p.count;i++) p.setZ(i,p.getZ(i)+s*.131*(tailTaper(p.getX(i))-1));
    tray.push(panel(black,s*136,6,P.filletPolygon(outline,4,2).map(q=>[q.x,q.y]),1.5),flank,
      strokes(ink,word,.14,(u,v)=>mm([394+s*(u-3)*8.5,735.5+v*6-s*(u-3)*1.35,s*139.6]),true));
    if(ctx.colorIndex===1) tray.push(strokes(gold,[[[448,733],[343,637]]],2,(x,y)=>mm([x,y,s*139.5])));
    // Welt along the shoulder of each cushion, on the moulded surface.
    seams.push(...[[pad,.36],[cushion,.42]].map(([rows,e])=>tube(black,1.5,
      new CatmullRomCurve3(rows.slice(1).map(([x,y0,y1,w])=>V(x,(y0+y1)/2+(y1-y0)/2*Math.sin(.68)**e,s*w*Math.cos(.68)**e)))
        .getPoints((low()?1:2)*(rows.length-2)).map(p=>p.toArray()),6)));
    for(const [x,y] of [[0,811],[47,802]]) {
      const z=131*tailTaper(x/1000)+2;
      tray.push(tube(black,10,[[x,y,s*z],[x,y,s*(z+3)]],14),
        tube(silver,5.5,[[x,y,s*(z+3)],[x,y,s*(z+4)]],10),tube(black,3,[[x,y,s*(z+4)],[x,y,s*(z+4.6)]],6));
    }
  }
  ctx.part('seat','Dual seat and passenger strap','bodywork',batch(pillion,rider,strap,...seams),[-.19,.47,0],
    'Dished rider cushion with an 820 mm datum and a separate raised passenger pad behind the strap.','Foam and vinyl',1.8);
  ctx.part('tail','Rear covers and undertray','bodywork',batch(...tray),[-.27,.14,0],
    'Flat triangular side covers, slim tail flanks and inner mudguard.','Polymer',.78);
  ctx.seat=V(.387,.820);
}

function tail(ctx) {
  // Wedge lens under the pad. The lower edge kicks up towards the rear.
  const lens=pod(finish(0xc9d0d4,.2,.14),[[-194,806,819,66],[-184,799,836,82],[-150,793,845,93],
    [-96,797,840,97],[-46,809,832,99]],.34);
  const lamps=[lens,pod(black,[[-172,838,846,80],[-140,843,851,93],[-60,834,843,99]],.3)];
  for(const y of [811,825])
    lamps.push(tube(red,1.9,[[-187,y+1,-68],[-193,y,-40],[-194,y,40],[-187,y+1,68]]));
  ctx.part('taillight','LED tail and stop lamp','electrical',batch(...lamps),[-.5,.24,0],
    'Clear wraparound lens tucked under the pillion.','Polycarbonate',.25);
  ctx.tailLight=V(-.184,.81);
  // Forked carrier for the plate. A leaning arm hangs from the broad visor.
  const lean=.47,fork=[[-37,0],[37,0],[42,-34],[66,-60],[68,-154],[60,-160],[50,-154],[47,-78],[27,-56]];
  const holes=[-1,1].flatMap(s=>[-92,-140].map(y=>({x:s*.057,y:y/1000,r:.0042,n:10})));
  const carrier=P.plate([...fork,...fork.slice(2).reverse().map(([x,y])=>[-x,y])].map(([x,y])=>[x/1000,y/1000]),.004,
    {holes,material:black,bevel:.0008,bevelSegments:1});
  carrier.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(V(0,0,1),V(Math.sin(lean),Math.cos(lean)),
    V(-Math.cos(lean),Math.sin(lean))));
  at(carrier,-.344,.700);
  const ribs=[-24,-12,0,12,24].map(z=>box(black,-352,675,z,12,46,2,-lean));
  // Hollow-backed drop arm from the visor to the plate fork.
  const drop=skin(black,[[-318,752,17,36],[-323,734,15,35],[-332,714,11,34],[-342,694,7,32]].map(([x,y,a,w])=>
    samples(low()?12:20,t=>{
      const q=2*Math.PI*t,f=v=>Math.sign(v)*Math.abs(v)**.4;
      return [x+a*f(Math.cos(q)),y,w*f(Math.sin(q))];
    }).slice(0,-1)));
  ctx.part('plate_holder','Rear mudguard and plate carrier','bodywork',batch(
    pod(black,[[-352,729,740,32],[-342,726,747,38],[-300,739,759,40],[-250,753,771,42],[-205,763,779,47],[-172,769,785,64],
      [-140,773,789,83],[-104,777,791,93],[-20,776,789,98],[60,766,780,101]],.32),carrier,drop,...ribs,
    box(black,-318,712,0,42,24,100),box(led,-345,680,0,10,4,39),box(red,-360,696,0,9,32,82,-lean)),
    [-.56,-.11,0],'Slim visor and arm with forked plate mount, reflector and plate light.','Polymer',.64);
}

function head(ctx) {
  const {x,y}=ctx.L.headlight;
  const X=x*1000,Y=y*1000;
  const disc=(mat,r,a,b)=>tube(mat,r,[[X+a,Y],[X+b,Y]],48);
  const revolve=(material,profile,segments=56)=>at(P.lathe(
    profile.map(([r,d])=>[r/1000,d/1000]),{axis:'x',segments,material}),x,y);
  const lens=finish(0x95b6c6,.2,.12);
  Object.assign(lens,{transparent:true,opacity:.11,depthWrite:false});
  const barGlass=finish(0x7e878d,.35,.2);
  const mirror=finish(0xc3ccd3,.84,.21);
  mirror.flatShading=true;
  const light=[disc(black,87,-100,-50),disc(grey,106,-59,-42),
    revolve(black,[[108,-43],[110,-36],[110,-11],[105,-5],[102,0],[82,0],[79,-4],[79,-42]]),
    revolve(silver,[[110,-12],[110,-9],[106,-5]]),
    revolve(lens,[[81,3],[56,6],[1,7]]),
    // Clear bar inside the lens. Black breaks split the ring at each side.
    box(black,X-16,Y,0,46,30,158),box(barGlass,X+7.5,Y,0,8,30,156),box(silver,X+12,Y,0,3,20,84)];
  for(const s of [-1,1]) {
    const arc=r=>samples(low()?12:28,t=>{
      const a=.219+t*(Math.PI-.438);
      return [X+1,Y+s*r*Math.sin(a),r*Math.cos(a)];
    });
    light.push(box(black,X+1,Y+0,s*95,12,34,28),tube(led,5,arc(95)),tube(silver,1.8,arc(83)),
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

// One continuous U-section shell. Each station gives the crown on a circle
// about the axle and the lower edge of its side skirt.
function mudguard(center,stations,width) {
  const cx=center.x*1000,cy=center.y*1000;
  const arc=low()?4:8,side=low()?[.55,1]:[.35,.7,1];
  return skin(black,stations.map(([angle,r,x,y])=>{
    const a=angle*Math.PI/180;
    if(y===undefined) [x,y]=[cx+x*Math.cos(a),cy+x*Math.sin(a)];
    const layer=t=>{
      const tx=cx+(r-t)*Math.cos(a),ty=cy+(r-t)*Math.sin(a),dx=x-tx,dy=y-ty;
      const depth=Math.min(.86,42/Math.hypot(dx,dy));
      const profile=[...samples(arc,u=>[depth*(1-Math.cos(u*Math.PI/2)**.75),Math.sin(u*Math.PI/2)**.78]),
        ...side.map(u=>[depth+(1-depth)*u,1])];
      const point=([f,w],s)=>{
        const px=tx+dx*f,py=ty+dy*f;
        return [px,py,s*w*(width(px,py)-t)];
      };
      return [...profile.slice(1).reverse().map(p=>point(p,-1)),...profile.map(p=>point(p,1))];
    };
    return [...layer(0),...layer(3).reverse()];
  }),low()?1:2);
}
function guards(ctx) {
  const {frontAxle,rearAxle,rake}=ctx.L;
  // The skirts flare past the tyre only ahead of the fork legs.
  const flare=(x,y)=>{
    const p=(x-frontAxle.x*1000)*Math.cos(rake)+(y-frontAxle.y*1000)*Math.sin(rake);
    const t=Math.max(0,Math.min(1,(p-30)/18));
    return 62+11*t*t*(3-2*t);
  };
  // Small crowned H on the crest, upright from the front. Size estimated.
  const crest=mark.map(outline=>{
    const mesh=panel(white,0,.7,outline.map(([a,b])=>[a,b]),0),p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++) {
      const a=1.325+p.getY(i)*1000*.42/312,k=312.3+p.getZ(i)*1000;
      p.setXYZ(i,(frontAxle.x*1000+k*Math.cos(a))/1000,(frontAxle.y*1000+k*Math.sin(a))/1000,-p.getX(i)*.42);
    }
    mesh.geometry.computeVertexNormals();
    return mesh;
  });
  const front=[...crest,mudguard(frontAxle,[[70.5,308.5,1438,384],[72,311.5,1433,368],[76,312,1421,356],[81,311,1405,351],[86,310,1390,358],
    [92,309,1370,420],[97,308,1348,492],[103,307,1322,535],[112,306,264],[125,305,264],[138,304,266],[152,303,272]],flare)];
  const rear=[mudguard(rearAxle,[[67,325,106,528],[60,325,112,442],[52,326,150,444],[43,325,198,452],
    [33,323,284],[24,321,286]],()=>86)];
  for(const s of [-1,1]) {
    front.push(panel(black,s*76.5,4,[[1338,366],[1336,384],[1362,392],[1350,436],[1360,447],[1371,441],[1403,385],[1395,372]],.8));
    for(const [x,y] of [[1391,383],[1361,437]])
      front.push(tube(M.blackSteel,6,[[x,y,s*77],[x,y,s*81.5]],10),tube(M.darkSteel,3,[[x,y,s*81.5],[x,y,s*82]],6));
    rear.push(tube(black,8,[[275,456,s*84],[275,456,s*113]],12));
  }
  ctx.part('front_fender','Front mudguard','bodywork',batch(...front),[.48,.24,0],
    'Curved shell over the tyre with side skirts down to the fork feet.','Polymer',.44,ctx.frontUnsprung);
  ctx.part('rear_hugger','Rear splash shield','bodywork',batch(...rear),[-.2,.26,.23],
    'Sculpted shell over the front of the tyre, carried on the swingarm.','Polymer',.31,ctx.rearUnsprung);
  ctx.part('chain_guard','Chain guard and guide','bodywork',batch(
    panel(black,-122,7,[[-92,472],[-20,476],[231,470],[287,449],[246,434],[40,434]],2),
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
