import { M,P,T,put,creased,group,rad,sides,polar,rod,disc,box,bolt,plate,turn,tube,rings } from '../tomos_apn6/kit.js';
import { plastic } from '../../core/materials.js';

// Raised block letters with open counters. Build geometry so the graphics
// also work in the offline inspector without fonts, canvases or images.
const glyphs={
  T:[[0,16],[0,21],[16,21],[16,16],[10.5,16],[10.5,0],[5.5,0],[5.5,16]],
  O:[[0,2],[0,19],[2,21],[15,21],[17,19],[17,2],[15,0],[2,0]],
  M:[[0,0],[0,21],[6,21],[10,12],[14,21],[20,21],[20,0],[15,0],[15,12],[11,4],[9,4],[5,12],[5,0]],
  S:[[0,0],[0,5],[12,5],[12,8],[2,8],[0,10],[0,19],[2,21],[17,21],[17,16],[5,16],[5,13],[15,13],[17,11],[17,2],[15,0]],
  A:[[0,0],[6,21],[13,21],[19,0],[13.5,0],[12.3,4.5],[6.7,4.5],[5.5,0]],
  3:[[0,0],[0,5],[12,5],[12,8],[4,8],[4,13],[12,13],[12,16],[0,16],[0,21],[15,21],[17,19],[17,12],[15.5,10.5],[17,9],[17,2],[15,0]],
};
glyphs[5]=glyphs.S;
export function badge(g,m,x,y,z,s,scale,text='TOMOS') {
  const logo=group(g,[x,y,z]);
  if(s<0) logo.rotation.y=Math.PI;
  logo.scale.setScalar(scale);
  let u=-51;
  for(const key of text) {
    if(key===' ') {u+=9; continue}
    const outline=glyphs[key].map(([x,y])=>[x+u+.25*y,y-10.5]);
    const holes=key==='O'?[P.roundedRectPoints(7,11,1,2).map(p=>[p.x+u+8.5+.25*(p.y+10.5),p.y])]:key==='A'?[[[9.9,8.5],[13.5,8.5],[13,15]].map(([x,y])=>[x+u,y-10.5])]:[];
    plate(logo,m,outline,0,.7,0,0,holes);
    u+=Math.max(...glyphs[key].map(([x])=>x))+2.5;
  }
}

function frame({part,enamel,black}) {
  const spine=part('frame','Step-through frame','frame',[0,65,0],'Pressed steel spine carries the fuel in its inclined front section.',undefined,'Welded steel');
  const tank=group(spine,[548,439,0],43);
  rings(tank,enamel,[[ -48,68,72],[-30,84,108],[0,96,129],[28,110,136],[53,112,136],
    [304,112,136],[331,110,134],[353,92,120],[376,62,101],[389,45,80]]
    .map(([x,w,h])=>P.roundedRectPoints(w,h,Math.min(w*.38,34),7).map(p=>[x,p.y,p.x])));
  // Centre seam between the two deep-drawn halves.
  plate(tank,enamel,[[-38,-47],[18,-72],[322,-70],[384,-45],[389,38],[334,71],[29,71],[-38,49]],0,5,1,19);
  const red=plastic('#a3202e'),silver=plastic('#d0d1d3'),line=plastic('#626368');
  // Tapered oval, read from the left photo: 300 mm long and 68 mm high.
  const oval=(inset=0)=>{
    const points=[];
    for(let i=0;i<=40;i++) {
      const a=(i-20)*9*rad,c=Math.cos(a),t=Math.sin(a);
      const u=c>=0?250+(74-inset)*c:250+(214-inset)*c;
      const taper=c>=0?1:1-.62*Math.pow(-c,1.6);
      points.push([u,-3+(34-inset)*Math.sign(t)*Math.pow(Math.abs(t),.8)*taper]);
    }
    return points;
  };
  const crescent=[];
  for(let i=0;i<=16;i++) {
    const a=(48-i*12.4)*rad,c=Math.cos(a);
    crescent.push([250+(c>=0?69:209)*c,-3+29*Math.sin(a)*(c>=0?1:1-.62*Math.pow(-c,1.6))]);
  }
  crescent.push([176,-19],[215,-20],[250,-16],[276,-7],[291,5]);
  for(const s of sides) {
    plate(tank,line,oval(),s*56,1,0,0);
    plate(tank,enamel,oval(2.5),s*56.6,1,0,0);
    plate(tank,red,crescent,s*57.2,1,0,0);
    badge(tank,silver,204,1,58.2*s,s,1.42);
    for(let i=0;i<10;i++) for(let j=0;j<4;j++) if((i+j)%2===0) {
      const size=5.6-i*.32;
      box(tank,line,[118-i*6.4,-13+j*5.8,57*s],[size,size,.9],0);
    }
  }
  const cap=part('fuel_cap','Fuel filler','fuel',[55,302,0],'Knurled cap at the upper end of the frame tank.');
  const filler=group(cap,[778,722,0],43);
  turn(filler,M.stainless,[[1,-34],[24,-34],[26,2],[29,4],[29,13],[24,17],[1,19]],undefined,'y');
  for(let i=0;i<30;i++) {
    const a=12*i*rad;
    rod(filler,M.stainless,[29*Math.cos(a),4,29*Math.sin(a)],[29*Math.cos(a),13,29*Math.sin(a)],1,5);
  }
  // Pressed tail of the frame, resting on the rear mudguard.
  plate(spine,enamel,[[205,642],[150,613],[-150,613],[-203,585],[-212,528],[-190,513],[-120,552],
    [-60,570],[0,576],[60,570],[120,552],[190,515]],0,72,8,9);
  plate(spine,enamel,[[115,580],[143,639],[213,645],[291,478],[311,461],[513,461],[593,415],
    [562,340],[414,333],[356,246],[315,246],[277,397],[229,458]],0,82,9,27);
  for(const s of sides) {
    tube(spine,enamel,[[176,608,s*39],[241,459,s*39],[302,419,s*39],[521,419,s*39]],8);
    rod(spine,enamel,[161,584,37*s],[178,525,78*s],15);
  }
  const mat=part('step_mat','Step-through mat','bodywork',[20,241,0],'Ribbed rubber wraps the inside of the step.');
  for(let i=0;i<9;i++) {
    tube(mat,M.rubber,[[212,623,(i-4)*9],[244,542,(i-4)*9],[294,472,(i-4)*9],
      [372,468,(i-4)*9],[482,469,(i-4)*9],[511,491,(i-4)*9]],5.6);
  }
  for(const s of sides) {
    const shield=part(s>0?'right_shield':'left_shield',s>0?'Right shield':'Left shield','bodywork',[0,24,s*310],
      'Removable side panel below the footboard.',undefined,'Plastic');
    const outline=[[120,399],[192,419],[563,419],[592,394],[545,354],[422,351],[353,251],[322,251],[277,345],[139,360]];
    plate(shield,black,outline,82*s,14,4,14);
    plate(shield,black,[[146,405],[564,405],[566,417],[201,424]],63*s,60,2,6);
    for(let i=0;i<16;i++) {
      // The treads fold over the shoulder and run a little way down the side.
      box(shield,black,[315+i*16,422-i*.24,s*70],[7,6,46],2);
      box(shield,black,[315+i*16,411-i*.24,s*89.5],[7,16,4],0);
    }
    bolt(shield,350,275,91*s,7);
    badge(shield,silver,s<0?250:262,383,s*90.3,s,.8,'A35 S');
    for(let i=0;i<3;i++) box(shield,black,[446+17*i,380,89.5*s],[12,34,6],1.5);
  }
}

const linear=(table,x)=>{
  let i=0;
  while(i<table.length-2 && x>table[i+1][0]) i++;
  const [a,b]=[table[i],table[i+1]],t=Math.min(1,Math.max(0,(x-a[0])/(b[0]-a[0])));
  return a[1]+(b[1]-a[1])*t;
};
// Soften the corners between the readings.
const lookup=(table,x)=>(linear(table,x-10)+2*linear(table,x)+linear(table,x+10))/4;
// Padding built up in layers from the pan to the crown. The half plan runs from
// the rear centre line to the front one. A layer is [x scale, z scale, x shift, y],
// where y gets the plan point and its own x. The first two layers must rise.
function cushion(half,centre,layers) {
  const plan=[...half,...half.slice(1,-1).reverse().map(([x,z])=>[x,-z])].map(([x,z])=>new T.Vector3(x,0,z));
  const points=new T.CatmullRomCurve3(plan,true).getSpacedPoints(64).slice(0,64);
  return layers.map(([kx,kz,shift,y])=>points.map(p=>{
    const x=centre+(p.x-centre)*kx+shift;
    return [x,y(p.x,x),p.z*kz];
  }));
}
// Path over the cushion where it meets the plane x = x0 + (y-y0)*lean.
function across(layers,x0,lean=0,y0=695) {
  const path={left:[],right:[]},f=p=>p[0]-x0-(p[1]-y0)*lean;
  for(const ring of layers) {
    const hit={};
    ring.forEach((a,i)=>{
      const b=ring[(i+1)%ring.length],u=f(a),w=f(b);
      if((u<0)===(w<0)) return;
      const p=a.map((n,k)=>n+(b[k]-n)*u/(u-w)),side=p[2]<0?'left':'right';
      if(!hit[side] || Math.abs(p[2])>Math.abs(hit[side][2])) hit[side]=p;
    });
    if(hit.left && hit.right) { path.left.push(hit.left); path.right.push(hit.right); }
  }
  return [...path.left,...path.right.reverse()];
}

function seats({part,seat,enamel}) {
  const post=part('seat_post','Saddle post','frame',[0,214,105],'Inclined adjustable post with pinch bolt.');
  // Flat stem that flares into the saddle pan, as in the photos.
  plate(post,M.blackSteel,[[172,596],[212,612],[258,684],[316,712],[316,722],[196,722],[218,690]],0,40,3,8);
  disc(post,M.blackSteel,192,649,0,18,55);
  for(const [x,y] of [[213,662],[229,689]]) bolt(post,x,y,-25,6);
  box(post,M.blackSteel,[271,722,0],[150,14,72],5,-3);
  const saddle=part('seat','Rider saddle','bodywork',[0,345,0],'Flared and rolled saddle with a stitched vinyl top.');
  // Contour read from the left photos: +-25 mm. Heights by x.
  const floor=[[136,752],[165,742],[210,729],[260,722],[330,718],[411,720]];
  const edge=[[136,836],[145,828],[165,812],[195,800],[240,790],[290,784],[340,782],[390,782],[411,780]];
  const crown=[[136,846],[150,856],[172,862],[200,856],[235,838],[270,819],[305,806],[345,799],[385,796],[411,786]];
  const pan=dy=>x=>lookup(floor,x)+dy, dome=t=>(x,at)=>lookup(edge,x)*(1-t)+lookup(crown,at)*t;
  const layers=cushion([[136,0],[137,42],[146,80],[168,105],[196,112],[230,107],[265,91],[300,72],[340,59],[380,53],[400,46],[409,28],[411,0]],275,[
    [.90,.86,0,pan(-2)],[.965,.95,0,pan(0)],[.99,.985,0,pan(9)],[1.01,1.015,0,x=>(lookup(floor,x)+lookup(edge,x))/2],
    [.995,.99,0,dome(0)],[.97,.945,0,dome(.34)],[.935,.87,0,dome(.58)],[.89,.76,0,dome(.79)],[.84,.62,0,dome(.91)],[.79,.44,0,dome(.97)],[.74,.23,0,dome(1)],[.74,0,0,dome(1)]]);
  rings(saddle,seat,layers);
  // Piping round the top panel. Seven flat cross seams end at it.
  put(saddle,P.tube(layers[4],1.9,{closed:true,segments:64,radial:6,material:M.seatVinyl}));
  for(const x of [188,216,246,277,308,338,364]) tube(saddle,M.seatVinyl,across(layers.slice(4),x),1.2,6);
  const rack=part('rear_rack','Tubular carrier','frame',[-265,250,0],'Rear luggage platform and supporting stays.');
  // The rails rise into one smooth hoop that leans over the pad.
  const hoop=[[156,625,-85],[40,625,-85],[-90,625,-85]];
  for(let i=0;i<=24;i++) {
    const a=i*7.5*rad,lift=Math.sin(a)*118*rad;
    hoop.push([-172-72*Math.sin(lift)-14*Math.sin(a),625+52*(1-Math.cos(lift)),-85*Math.sign(Math.cos(a))*Math.pow(Math.abs(Math.cos(a)),.8)]);
  }
  hoop.push([-90,625,85],[40,625,85],[156,625,85]);
  put(rack,P.tube(hoop,8,{segments:84,radial:12,material:enamel}));
  for(const x of [-159,-60,32,132]) rod(rack,enamel,[x,625,-86],[x,625,86],7);
  for(const s of sides) {
    const stay=(points,r)=>put(rack,P.bentTube(points,r,{bendRadius:34,radial:10,material:enamel}));
    stay([[178,525,s*83],[72,622,s*83],[-12,625,s*83]],8);
    stay([[178,525,s*82],[142,540,s*82],[-132,541,s*72],[-204,625,s*76]],6);
    rod(rack,enamel,[156,625,s*85],[172,618,s*24],8);
  }
  const pillion=part('pillion','Passenger pad','bodywork',[-188,372,0],'Separate strap and pad on top of the carrier.');
  // Crowned cushion with a raised tail and a sloping nose. Read from the left photos.
  const shoulder=[[-146,716],[-110,730],[-50,725],[20,715],[90,707],[130,696],[151,682]];
  const top=[[-146,740],[-110,757],[-50,748],[20,738],[90,729],[130,717],[151,702]];
  const cover=t=>(x,at)=>lookup(shoulder,x)*(1-t)+lookup(top,at)*t, level=y=>()=>y;
  const pad=cushion([[-146,0],[-144,50],[-136,79],[-116,96],[-70,101],[0,101],[70,100],[112,94],[136,78],[149,45],[151,0]],2,[
    [.83,.86,-12,level(635)],[.87,.91,-11,level(636)],[.90,.95,-9,level(645)],[.96,.985,-4,level(672)],[1,1,0,cover(0)],
    [.985,.97,0,cover(.32)],[.95,.90,0,cover(.6)],[.88,.76,0,cover(.82)],[.82,.55,0,cover(.94)],[.77,.28,0,cover(1)],[.77,0,0,cover(1)]]);
  rings(pillion,seat,pad);
  box(pillion,M.seatVinyl,[0,636,0],[225,12,176],4);
  const lift=(p,d)=>{
    const l=Math.hypot(p[1]-690,p[2]*.6)||1;
    return [p[0],p[1]+d*(p[1]-690)/l,p[2]+d*p[2]*.6/l];
  };
  // Raised strap with a stitched line along each edge.
  const [front,back]=[79,56].map(x=>across(pad,x,.45));
  rings(pillion,M.seatVinyl,front.map((p,i)=>creased([lift(p,2.6),lift(back[i],2.6),lift(back[i],-3),lift(p,-3)])));
  for(const path of [front,back]) {
    const other=path===front?back:front;
    tube(pillion,M.seatVinyl,path.map((p,i)=>lift(p.map((n,k)=>n+(other[i][k]-n)*.16),2.8)),1,6);
  }
  // Corner seams run from the top edge down to the pan.
  for(const [x,k] of [[106,.8],[-112,-.45]]) tube(pillion,M.seatVinyl,across(pad.slice(1),x,k),1.3,6);
}

function footgear({part,mount,ticks,model}) {
  const pegs=part('footrests','Footrest bar','controls',[0,-210,0],'Fixed rider rests on a transverse steel bar.');
  tube(pegs,M.blackSteel,[[415,205,-188],[415,205,-104],[415,187,-80],[415,187,80],[415,205,104],[415,205,188]],9,12);
  for(const s of sides) {
    plate(pegs,M.blackSteel,[[387,187],[442,182],[469,211],[439,231],[396,217]],s*25,6,1,7);
  }
  for(const s of sides) {
    disc(pegs,M.rubber,415,205,s*147,16,96,20);
    disc(pegs,M.rubber,415,205,s*194,18.5,5,20);
    disc(pegs,M.rubber,415,205,s*101,18.5,4,20);
    for(let i=0;i<14;i++) {
      const [x,y]=polar(16,i*360/14);
      rod(pegs,M.rubber,[415+x,205+y,s*102],[415+x,205+y,s*192],1.7,5);
    }
  }
  const kick=mount('kickLever',[419,259,0]);
  model.rig.kickLever=kick.pivotNode;
  const lever=part('kickstarter','Kick starter','controls',[80,-60,-410],'Folding starter crank on the chain side.',kick.rest);
  tube(lever,M.stainless,[[419,259,-93],[419,259,-130],[486,337,-125],[558,321,-124]],9);
  disc(lever,M.stainless,419,259,-103,15,51);
  disc(lever,M.rubber,556,321,-98,11,57);
  const pivot=mount('stand',[348,199,0]);
  const stand=part('center_stand','Centre stand','frame',[-45,-238,0],'Twin-legged stand folds under the swingarm.',pivot.rest);
  disc(stand,M.blackSteel,348,199,0,13,103);
  for(const s of sides) {
    // Tuck inside the low right exhaust and outside the rear tyre.
    const z=s>0?45:-92;
    rod(stand,M.blackSteel,[348,199,s*43],[313,9,z],9);
    box(stand,M.blackSteel,[313,6,z],[51,8,19],3);
    rod(pegs,M.blackSteel,[348,199,s*41],[350,268,s*41],11);
  }
  disc(stand,M.blackSteel,329,100,-12,7,114);
  ticks.push(s=>{
    kick.pivotNode.rotation.z=-s.kick*1.98;
    pivot.pivotNode.rotation.z=(s.sidestand-1)*1.24;
  });
}

export function body(K) {
  frame(K);
  seats(K);
  footgear(K);
}
