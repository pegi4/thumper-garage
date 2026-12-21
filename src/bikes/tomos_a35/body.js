import { M,P,group,rad,sides,rod,disc,box,bolt,plate,turn,tube,rings } from '../tomos_apn6/kit.js';
import { plastic } from '../../core/materials.js';

// Raised block letters with open counters. Build geometry so the graphics
// also work in the offline inspector without fonts, canvases or images.
const glyphs={
  T:[[0,16],[0,21],[16,21],[16,16],[10.5,16],[10.5,0],[5.5,0],[5.5,16]],
  O:[[0,2],[0,19],[2,21],[15,21],[17,19],[17,2],[15,0],[2,0]],
  M:[[0,0],[0,21],[6,21],[10,12],[14,21],[20,21],[20,0],[15,0],[15,12],[11,4],[9,4],[5,12],[5,0]],
  S:[[0,0],[0,5],[12,5],[12,8],[2,8],[0,10],[0,19],[2,21],[17,21],[17,16],[5,16],[5,13],[15,13],[17,11],[17,2],[15,0]],
};
export function badge(g,m,x,y,z,s,scale) {
  const logo=group(g,[x,y,z]);
  if(s<0) logo.rotation.y=Math.PI;
  logo.scale.setScalar(scale);
  let u=-51;
  for(const key of 'TOMOS') {
    const outline=glyphs[key].map(([x,y])=>[x+u+.25*y,y-10.5]);
    const holes=key==='O'?[P.roundedRectPoints(7,11,1,2).map(p=>[p.x+u+8.5+.25*(p.y+10.5),p.y])]:[];
    plate(logo,m,outline,0,.7,0,0,holes);
    u+=Math.max(...glyphs[key].map(([x])=>x))+2.5;
  }
}

function frame({part,enamel,black}) {
  const spine=part('frame','Step-through frame','frame',[0,65,0],'Pressed steel spine carries the fuel in its inclined front section.',undefined,'Welded steel');
  const tank=group(spine,[548,439,0],43);
  rings(tank,enamel,[[ -48,68,72],[-30,84,108],[0,96,129],[28,110,136],[53,112,136],
    [304,112,136],[328,108,132],[353,92,115],[375,62,85],[389,45,59]]
    .map(([x,w,h])=>P.roundedRectPoints(w,h,Math.min(w*.38,34),7).map(p=>[x,p.y,p.x])));
  // Centre seam between the two deep-drawn halves.
  plate(tank,enamel,[[-38,-47],[18,-72],[311,-72],[380,-43],[389,29],[324,71],[29,71],[-38,49]],0,5,1,19);
  const flash=plastic('#b52737'),silver=plastic('#dddedd'),ink=plastic('#11141b');
  for(const s of sides) {
    plate(tank,ink,[[55,-30],[279,-30],[303,-17],[303,29],[119,29],[53,12]],s*56,1,0,9);
    plate(tank,flash,[[72,-22],[261,-27],[295,-16],[300,22],[286,21],[280,-11],[251,-18]],s*57,1,0,4);
    plate(tank,silver,[[94,18],[195,24],[289,24],[289,20]],s*57,.8,0,0);
    badge(tank,silver,206,1,58*s,s,1.51);
    for(let i=0;i<8;i++) for(let j=0;j<4;j++) if((i+j)%2===0) {
      box(tank,silver,[71+i*7,-12+j*6,57*s],[6,5,.9],0);
    }
  }
  const cap=part('fuel_cap','Fuel filler','fuel',[55,302,0],'Knurled cap at the upper end of the frame tank.');
  const filler=group(cap,[721,694,0],21);
  turn(filler,M.stainless,[[1,-34],[30,-34],[32,6],[37,8],[37,18],[30,22],[1,24]],undefined,'y');
  for(let i=0;i<30;i++) {
    const a=12*i*rad;
    rod(filler,M.stainless,[37*Math.cos(a),8,37*Math.sin(a)],[37*Math.cos(a),18,37*Math.sin(a)],1,5);
  }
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
    for(let i=0;i<16;i++) box(shield,black,[315+i*16,422-i*.24,s*70],[7,6,46],2);
    bolt(shield,344,286,91*s,6,silver);
    bolt(shield,517,379,91*s,5,silver);
    plate(shield,flash,[[242,391],[461,391],[456,386],[304,381]],90*s,1,0,0);
    badge(shield,silver,355,377,s*91,s,.68);
    for(let i=0;i<4;i++) box(shield,black,[465+11*i,381,90*s],[6,29,3],1,8);
  }
}

function seats({part,seat,enamel}) {
  const post=part('seat_post','Saddle post','frame',[0,214,105],'Inclined adjustable post with pinch bolt.');
  rod(post,M.blackSteel,[177,618,0],[238,733,0],16);
  disc(post,M.blackSteel,192,649,0,18,55);
  bolt(post,192,649,-29,7,M.blackSteel);
  box(post,M.blackSteel,[228,719,0],[151,16,76],6,-3);
  const saddle=part('seat','Rider saddle','bodywork',[0,345,0],'Flared and rolled saddle with a stitched vinyl top.');
  const rows=[[91,783,76,45],[104,780,157,83],[131,770,217,101],[174,758,220,95],
    [218,750,186,85],[256,749,131,78],[304,754,108,76],[345,760,93,67],[359,763,69,55],[365,765,34,32]];
  const sections=rows.map(([x,y,w,h])=>P.sectionRing({w,h,n:2.85},40).map(p=>[x,y+p.y,p.x]));
  rings(saddle,seat,sections);
  for(const i of [2,3,4,5,6,7]) tube(saddle,M.seatVinyl,sections[i].slice(9,32),2);
  for(const i of [12,28]) tube(saddle,M.seatVinyl,sections.map(row=>row[i]),2.2);
  const rack=part('rear_rack','Tubular carrier','frame',[-265,250,0],'Rear luggage platform and supporting stays.');
  tube(rack,enamel,[[156,625,-85],[-117,625,-85],[-212,625,-80],[-233,625,-48],[-233,625,48],[-212,625,80],[-117,625,85],[156,625,85]],8,12);
  for(const x of [-159,-60,32,132]) rod(rack,enamel,[x,625,-86],[x,625,86],7);
  for(const s of sides) {
    tube(rack,enamel,[[178,525,s*83],[85,615,s*83],[-12,625,s*83]],9);
    tube(rack,enamel,[[178,525,s*82],[103,538,s*82],[-132,541,s*70],[-204,625,s*72]],6);
    rod(rack,enamel,[156,625,s*85],[172,618,s*24],8);
  }
  const pillion=part('pillion','Passenger pad','bodywork',[-188,372,0],'Separate strap and pad on top of the carrier.');
  box(pillion,seat,[-49,682,0],[275,101,198],38);
  box(pillion,M.seatVinyl,[-49,638,0],[225,18,181],8);
  const strap=P.roundedRectPoints(200,106,32,6).map(p=>[0,682+p.y,p.x]);
  rings(pillion,M.seatVinyl,[-37,-11].map(x=>strap.map(([,y,z])=>[x,y,z])));
}

function footgear({part,mount,ticks,model}) {
  const pegs=part('footrests','Footrest bar','controls',[0,-210,0],'Fixed rider rests on a transverse steel bar.');
  tube(pegs,M.blackSteel,[[415,205,-188],[415,205,-104],[415,187,-80],[415,187,80],[415,205,104],[415,205,188]],9,12);
  for(const s of sides) {
    plate(pegs,M.blackSteel,[[387,187],[442,182],[469,211],[439,231],[396,217]],s*25,6,1,7);
  }
  for(const s of sides) {
    box(pegs,M.rubber,[415,205,s*147],[37,33,96],9);
    for(let i=0;i<13;i++) box(pegs,M.rubber,[415,205,s*(105+7*i)],[40,36,3],1);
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
