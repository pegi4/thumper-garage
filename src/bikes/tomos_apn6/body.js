import { M,P,T,v,rad,sides,group,rod,disc,box,bolt,plate,turn,tube,rings,sheet,halfSection,put } from './kit.js';

// Raised geometric lettering on a 12-unit em. No canvas and no font files.
function glyph(g,char,mat,depth,bevel) {
  const shape=(xy,holes=[])=>plate(g,mat,xy,0,depth,bevel,0,holes);
  const at=(r,n,x,y)=>P.circlePoints(r,n,x,y);
  switch(char) {
    case 'T': shape([[-5.6,6],[5.6,6],[5.6,3],[1.8,3],[1.8,-6],[-1.8,-6],[-1.8,3],[-5.6,3]]);break;
    case 'O': shape(at(6.1,28,0,0),[{x:0,y:0,r:2.9,n:20}]);break;
    case 'M': shape([[-6.4,-6],[-4.7,6],[-2,6],[0,.6],[2,6],[4.7,6],[6.4,-6],[3.2,-6],[2.3,.6],[.8,-4.4],[-.8,-4.4],[-2.3,.6],[-3.2,-6]]);break;
    case 'S': shape([[-4.4,-6],[1.6,-6],[4,-5],[5,-2.6],[4.2,-.4],[2,.9],[-1.4,1.7],[-1.9,2.4],[-1.3,3.1],[4.2,3.1],[4.2,6],[-1.5,6],[-4,5],[-5,2.6],[-4.3,.5],[-2,-.9],[1.4,-1.7],[1.9,-2.4],[1.3,-3.1],[-4.4,-3.1]]);break;
    case 'A': shape([[-5.7,-6],[-1.8,6],[1.8,6],[5.7,-6],[2.5,-6],[1.9,-4],[-1.9,-4],[-2.5,-6]],[[[-1,-1.5],[1,-1.5],[0,2]]]);break;
    case 'P': shape([[-4.6,-6],[-4.6,6],[2,6],[4.6,4],[4.6,0],[2,-2],[-1.6,-2],[-1.6,-6]],[[[-1.6,.6],[1.5,.6],[1.5,3.3],[-1.6,3.3]]]);break;
    case 'N': shape([[-5,-6],[-5,6],[-2.2,6],[2.1,-.9],[2.1,6],[5,6],[5,-6],[2.2,-6],[-2.1,.9],[-2.1,-6]]);break;
    case '6': shape(at(4.7,22,0,-1.4),[{x:0,y:-1.4,r:1.9,n:16}]);plate(g,mat,[[-4.6,-.2],[-1,6],[2.5,6],[-.6,1]],0,depth,bevel,0);break;
  }
}

// Shell offset for a tapered prism: the crown, shoulder and belt of the tank.
const lean=28*rad, along=[Math.cos(lean),Math.sin(lean)], across=[-along[1],along[0]];
const toBike=(s,n,z)=>[s*along[0]+n*across[0],s*along[1]+n*across[1],z];
const mix=(a,b,t)=>a+(b-a)*Math.max(0,Math.min(1,t));
function interp(table,x) {
  for(let i=1;i<table.length;i++) if(x<=table[i][0]) {
    const [a,b]=[table[i-1],table[i]];
    return mix(a[1],b[1],(x-a[0])/(b[0]-a[0]));
  }
  return table.at(-1)[1];
}
// Side outline traced from the two solved 1986 leaflet cameras.
const tankSide=[[546,561],[516,580],[513,608],[552,687],[630,729],[674,762],[708,804],[752,825],[806,811],[848,770],[857,738],[845,691],[814,657],[705,602],[611,562],[578,553]]
  .map(([x,y])=>[x*along[0]+y*along[1],x*across[0]+y*across[1]]);
const tankLoop=P.filletPolygon(tankSide,24,6).map(p=>[p.x,p.y]);
function chord(s) {
  let lo=Infinity,hi=-Infinity;
  tankLoop.forEach(([s0,n0],i)=>{
    const [s1,n1]=tankLoop[(i+1)%tankLoop.length];
    if((s-s0)*(s-s1)>0 || s0===s1) return;
    const n=n0+(n1-n0)*(s-s0)/(s1-s0);
    lo=Math.min(lo,n);hi=Math.max(hi,n);
  });
  return [lo,hi];
}
const tankEnds=[Math.min(...tankLoop.map(p=>p[0])),Math.max(...tankLoop.map(p=>p[0]))];
const tankWidth=s=>interp([[tankEnds[0],46],[tankEnds[0]+6,60],[tankEnds[0]+18,72],[tankEnds[0]+42,82],[840,88],[920,92],[1010,93],[1060,90],[tankEnds[1]-20,82],[tankEnds[1]-7,66],[tankEnds[1],40]],s);
// The rear half has a hollowed upper flank for the knees. The front stays full.
function tankSection(s) {
  const [lo,hi]=chord(s),h=hi-lo,w=tankWidth(s),front=T.MathUtils.smoothstep(s,900,1040);
  const right=[[.80*w,0],[.96*w,.08*h],[w,.30*h],[mix(.80,.92,front)*w,.72*h],[mix(.60,.72,front)*w,.94*h],[mix(.34,.42,front)*w,h]];
  return {lo,h,w,right};
}
function flank(s,n) {
  const {lo,right}=tankSection(s);
  for(let i=1;i<right.length;i++) {
    const [a,b]=[right[i-1],right[i]];
    if(n-lo<=b[1]) return mix(a[0],b[0],(n-lo-a[1])/(b[1]-a[1]));
  }
  return 0;
}

function fuel({part,tank}) {
  const shell=part('fuel_tank','Four-litre fuel tank','fuel',[55,292,0],
    'Moulded tank straddles the spine on rubber rings. Outline measured from the two leaflet photographs.',undefined,'Moulded plastic','217.575 · 4 L');
  const count=34, sections=[];
  for(let i=0;i<=count;i++) {
    const t=i/count, s=mix(...tankEnds,.5-.5*Math.cos(Math.PI*t)*(1-.35*Math.sin(Math.PI*t)**2));
    const {lo,h,right}=tankSection(Math.min(tankEnds[1]-.05,Math.max(tankEnds[0]+.05,s)));
    const soft=Math.min(20,h*.16);
    // The floor straddles the spine wherever the frame rises into the tank.
    const roof=T.MathUtils.clamp(251+Math.max(0,s-729)*.035+2-lo,.4,.62*h);
    const section=halfSection([[0,roof],[43,roof,0],[43,0,0],...right.map((p,k)=>[...p,[soft,soft,0,soft,9,soft][k]]),[0,h+.8]]);
    sections.push(section.map(([z,n])=>toBike(s,lo+n,z)));
  }
  rings(shell,tank,sections);
  // Moulding flash where the halves meet along the belt line.
  for(const z of sides) {
    tube(shell,tank,[770,820,880,940,1000,1060].map(s=>{const {lo,h,w}=tankSection(s);return toBike(s,lo+.30*h,z*(w-.9))}),1.3,6);
    disc(shell,M.rubber,856,741,z*30,9,16,16);
  }
  // Fine moulded line arching over the script on each flank.
  for(const z of sides) tube(shell,tank,[868,905,955,1005,1036].map((s,i)=>{const n=[296,309,315,313,304][i];return toBike(s,n,z*(flank(s,n)-.3))}),1.1,5);
  const mark=part('tank_badges','TOMOS tank script','bodywork',[32,254,175],'Lettering moulded into both flanks, in the same black as the tank.');
  for(const side of sides) [...'TOMOS'].forEach((char,i)=>{
    const k=(i-2)*side, s=953+k*26.6, n=286;
    const origin=v(...toBike(s,n,side*flank(s,n)));
    const x=v(...toBike(s+5,n,side*flank(s+5,n))).sub(origin).normalize();
    const y=v(...toBike(s,n+5,side*flank(s,n+5))).sub(origin).normalize();
    if(side<0) x.negate();
    const letter=group(mark,origin.toArray());
    letter.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)));
    letter.scale.set(2.12,2.05,1);
    glyph(letter,char,tank,4.4,.5);
  });
  const cap=part('fuel_cap','Tank cap','fuel',[80,423,0],'Knurled screw cap on a rearward-leaning neck.',undefined,'Black plastic','217.576');
  const neck=group(cap,[706,806,0],24);
  rod(neck,tank,[0,-20,0],[0,7,0],31,28,27);
  rod(neck,M.blackPlastic,[0,5,0],[0,19,0],31.5,40);
  rod(neck,M.blackPlastic,[0,18.8,0],[0,20.6,0],29.5,40,26);
  for(let i=0;i<40;i++) {
    const grip=group(neck);
    grip.rotation.y=i*Math.PI/20;
    box(grip,M.blackPlastic,[31.4,12,0],[1.8,11.5,2.4],0);
  }
}

function saddle({part,seat,red}) {
  const cushion=part('seat','Hinged saddle','bodywork',[-85,330,0],'Moulded saddle with a raised tail. It tips forward on two hinges above a tool tray.',undefined,'Skinned polyurethane foam','217.492');
  // Station, lower edge, crown and width, from both leaflet cameras. The nose
  // is rounded in plan, so its silhouette sits further back than its centre.
  const stations=[[-50,733,750,60],[-49,728,766,118],[-44,722,784,152],[-33,715,802,176],[-12,707,817,192],[18,697,825,200],[52,686,819,204],
    [90,677,807,206],[130,671,796,206],[175,668,787,204],[215,667,783,201],[255,670,782,198],[290,677,786,195],[318,685,789,190],
    [340,692,789,182],[356,698,787,168],[367,702,784,140],[373,705,781,100],[376,707,777,56]];
  rings(cushion,seat,stations.map(([x,b,t,w])=>{
    // Both end faces lean towards the rider.
    const h=t-b,half=w/2,lean=24*T.MathUtils.smoothstep(x,300,370)-26*(1-T.MathUtils.smoothstep(x,-50,30));
    // Upper edge is a soft crease. The flanks lean out and tuck in at the pan.
    const soft=Math.min(12,h*.12);
    return halfSection([[0,0],[.93*half,0,soft],[half,.16*h,soft],[.985*half,.46*h,soft],[.8*half,.925*h,0],[.4*half,h,20],[0,h+1]])
      .map(([z,y])=>[x-lean*y/95,b+y,z]);
  }));
  const tray=part('seat_pan','Seat hinges & tool tray','frame',[-45,206,0],'Open pressed tray under the saddle with the hinge at its front edge.');
  for(const s of sides) {
    plate(tray,red,[[40,664],[258,658],[258,673],[215,671],[150,674],[96,681],[52,691],[40,689]],s*49.5,2.4,.5,3);
    disc(tray,M.zincBolt,254,670,s*42,4.5,18,12);
  }
  for(const [x,y,h] of [[41,677,26],[257,664,16]]) box(tray,red,[x,y,0],[2.4,h,99],0);
  box(tray,red,[150,663,0],[216,2.4,99],0,-1.6);
}

function frame({part,red,black}) {
  const g=part('frame_backbone','Pressed-steel frame','frame',[0,0,0],'Welded halves form a deep spine, a channel-section seat post and the rear box that carries the lamp.',undefined,'Painted sheet steel','223.078');
  // Closed spine from the head tube down to the step-through.
  plate(g,red,[[392,494],[526,564],[838,744],[880,752],[911,671],[796,602],[688,535],[587,484],[500,452],[392,440]],0,80,5,[8,20,20,8,8,30,30,24,24,8]);
  for(const s of sides) {
    // Pressed lower flange and its row of spot welds.
    tube(g,red,[[900,668,s*39.5],[796,607,s*39.5],[688,540,s*39.5],[588,489,s*39.5]],2.4,6);
    for(let i=0;i<12;i++) disc(g,red,892-26*i,674-26*i*.592-(i>7?(i-7)*.8:0),s*40.4,2.8,1.6,8);
    // Seat post side. The rear stays open so the tyre can rise between them.
    plate(g,red,[[204,646],[257,664],[312,480],[374,372],[384,268],[318,262],[303,300],[298,336]],s*39,5,1.6,[6,6,24,20,14,16,12,10]);
    tube(g,red,[[208,640,s*41.5],[256,470,s*41.5],[299,338,s*41.5]],2.2,6);
    disc(g,red,343,300,s*44,29,8,28);
    // Rear box: tapered pressed side with a return flange.
    plate(g,red,[[-236,693],[-20,669],[262,660],[256,622],[242,600],[205,592],[36,609],[-126,623],[-236,650]],s*47,5,1.6,[4,20,3,8,10,26,26,14,6]);
    tube(g,red,[[-222,689,s*48.6],[-20,665,s*48.6],[252,656,s*48.6]],2,6);
    rod(g,red,[200,626,s*44],[200,626,s*85],13,20);
    // Engine hangers under the spine.
    plate(g,red,[[332,458],[562,470],[560,432],[520,402],[430,392],[384,372],[372,300],[332,300]],s*35,4,1,[6,8,10,16,20,14,8,6]);
    for(const [x,y] of [[493,404],[386,364]]) bolt(g,x,y,s*38,6);
  }
  // Front face of the seat post, folded round to meet the two sides.
  plate(g,red,[[249,662],[257,664],[311,480],[372,372],[365,371],[303,480]],0,80,.8,[1,3,24,2,2,24]);
  for(const s of sides) {
    tube(g,red,[[249,654,s*41.6],[297,492,s*41.6],[344,398,s*41.6]],1.7,6);
    tube(g,red,[[257.4,655,s*15],[310.6,480,s*15],[338,430,s*15]],1.8,6);
  }
  // Top sheet of the rear box and the cross web in front of the wheel.
  plate(g,red,[[-236,694],[-20,670],[262,661],[262,657],[-20,666],[-236,690]],0,97,.6,0);
  // Folded lip closes the front of the rear box over the seat post.
  plate(g,red,[[259,660],[262,660],[256,623],[250,602],[247,602],[253,623]],0,94,0,0);
  plate(g,red,[[-120,680],[-116,680],[-116,640],[-120,640]],0,90,0,0);
  // Type plate and warning sticker beside the right damper.
  plate(g,black,[[146,626],[172,623],[173,634],[147,637]],48.6,.6,0,0);
  disc(g,black,186,634,48.6,8.5,.6,20);
  // Self-adhesive APN 6 plates sit on the end of the spine.
  for(const s of sides) {
    plate(g,black,[[551,556],[556,538],[472,494],[459,513]],s*40.3,1.2,.3,1.5);
    [...'APN 6'].forEach((char,i)=>{
      const k=[-29,-14.6,.4,0,24][i]*s,letter=group(g,[508+k*.886,526+k*.464,s*41.2]);
      letter.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(v(s*.886,s*.464),v(-.464,.886),v(0,0,s)));
      letter.scale.set(1.24,1.22,1);
      glyph(letter,char,M.sparkPlugCeramic,1,.1);
    });
  }
}

function shroud({part,black}) {
  const cover=part('side_cover','Step-through shroud','bodywork',[-30,62,-254],'Moulded tray over the intake. Its lower edge flares into a foot ledge on each side.',undefined,'Black plastic','217.581');
  // Body follows the diagonal end of the red spine.
  plate(cover,black,[[295,499],[362,513],[466,523],[480,502],[522,483],[560,481],[600,489],[590,470],[545,442],[478,420],[318,410],[303,440]],0,118,7,[6,14,6,16,20,14,3,8,20,20,8,20]);
  for(const s of sides) {
    // The ledge projects past the knees and sweeps up under the fuel tap.
    const lip=[[316,419,20],[322,419,31],[340,419,34],[440,425,34],[486,431,33],[530,449,28],[572,473,18],[602,490,9]];
    rings(cover,black,lip.map(([x,y,w],i)=>{
      const [a,b]=[lip[Math.max(0,i-1)],lip[Math.min(lip.length-1,i+1)]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const n=[-(b[1]-a[1])/l,(b[0]-a[0])/l], h=i===0?8:i>6?9:13;
      return P.roundedRectPoints(w,h*2,2.4,2).map(p=>[x+n[0]*p.y,y+n[1]*p.y,s*(51+w/2+p.x)]);
    }));
    tube(cover,black,[[310,492,s*57],[362,503,s*58],[440,508,s*58],[470,494,s*58],[520,472,s*58],[570,468,s*57]],3,6);
  }
}

function guards({part,black,steering}) {
  const rack=part('rear_rack','Luggage carrier','bodywork',[-300,220,0],'One bent tube, flattened at the damper bolts and tied to the rear box by a single cross bar.',undefined,'Plated steel tube','217.655');
  put(rack,P.bentTube([[190,633,-103],[142,645,-93],[50,660,-80],[-60,682,-77],[-336,741,-75],[-336,741,75],[-60,682,77],[50,660,80],[142,645,93],[190,633,103]],7,
    {material:M.aluminum,bendRadius:26,radial:14}));
  rod(rack,M.aluminum,[-184,708,-76],[-184,708,76],5.5,12);
  box(rack,M.aluminum,[-184,695,0],[24,3,56],1,-7);
  for(const s of sides) {
    plate(rack,M.aluminum,[[214,640],[214,614],[190,612],[160,634],[176,645]],s*106,3.4,.8,7);
    box(rack,M.aluminum,[-184,699,s*27],[20,20,3],1);
    bolt(rack,-184,701,s*20,4,M.aluminum);
  }
  const rear=part('rear_fender','Rear mudguard','bodywork',[-325,64,0],'Folded splash guard bolted to the end of the rear box behind the wheel.',undefined,'Plastic','217.452');
  for(const s of sides) {
    plate(rear,black,[[-250,697],[-196,690],[-150,664],[-114,656],[-104,632],[-122,611],[-162,578],[-200,528],[-232,470],[-251,424],[-296,410],[-338,398],[-322,470],[-299,540],[-270,606],[-256,640]],s*52.5,3,.8,[4,10,14,12,12,14,20,20,20,8,8,5,20,20,20,8]);
    bolt(rear,-132,639,s*54,6.5);
  }
  // Rear face joins the two cheeks. Its fold follows their trailing edge.
  sheet(rear,black,[[-250,692,1,0],[-257,640,.98,-.17],[-271,606,.92,-.38],[-299,540,.93,-.36],[-322,470,.96,-.28],[-337,400,.98,-.2]].map(([x,y,a,b])=>({half:[[x-3,y,0],[x-1.5,y,40],[x,y,53]],inward:[a,b]})),3);
  const tail=part('tail_light','Rear lamp','electrical',[-442,100,0],'Large 6 V, 3 W lamp. The red lens wraps the whole housing.',undefined,'Red lens','217.120');
  const lens=new T.MeshStandardMaterial({color:0xb60010,roughness:.22,emissive:0x480000});
  plate(tail,M.blackPlastic,[[-250,612],[-258,612],[-260,696],[-250,694]],0,112,2,2);
  plate(tail,lens,[[-258,614],[-316,616],[-323,640],[-320,674],[-310,684],[-258,693]],0,108,8,[2,7,18,9,9,2]);
  for(let i=-6;i<=6;i++) box(tail,lens,[-322,646,i*7.2],[2.4,38,2.2],0,-1);
  const front=part('front_fender','Front mudguard','bodywork',[315,74,0],'Angular two-section mudguard under the lower crown, with a long flap behind the wheel.',steering,'Plastic','217.442');
  // Fold line, skirt edge, half widths at each. The crown rises along the outward normal.
  const folds=[[1311,652,1294,634,33,36],[1290,656,1281,631,41,45],[1238,661,1222,628,43,48],[1172,666,1152,624,43,49],[1074,658,1052,600,43,50],[1012,648,1000,578,43,46],
    [958,632,982,545,43,45.5],[914,607,966,505,43,47],[884,524,938,455,43,50],[856,437,911,398,43,50],[840,340,893,330,42,49],[826,250,879,274,41,47]];
  sheet(front,black,folds.map(([x,y,ex,ey,w,ew],i)=>{
    const l=Math.hypot(ex-x,ey-y),inward=[(ex-x)/l,(ey-y)/l],up=i===0?2:5;
    // A gentle crown runs across to the folded side skirt.
    const crown=[0,.35,.65,.87].map(t=>{const h=up*(1-t**4);return [x-inward[0]*h,y-inward[1]*h,w*t]});
    return {inward,half:[...crown,[x,y,w,true],[ex,ey,ew]]};
  }));
  // Pressed bridge between the mudguard and the crown.
  box(front,M.blackSteel,[968,637,0],[74,5,58],1,24);
}
export function bodywork(K) {
  frame(K);
  fuel(K);
  shroud(K);
  saddle(K);
  guards(K);
}
