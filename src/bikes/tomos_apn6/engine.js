import { T,M,P,sides,group,rod,disc,box,bolt,plate,turn,tube,rings,creased,put,rad,polar,v } from './kit.js';
import { outputShaft } from './chassis.js';

// All internal lengths in mm. Rod c-c is an estimate. The cylinder angle was
// measured from the cowl edges in both 1986 leaflet cameras (30°, ±2°).
// Engine group centred on crank. Cylinder assemblies use +X along the bore.
const mix=(a,b,t)=>a+(b-a)*t;
const crankAt=[543,318], angle=30, L=90, R=21.5, axis=[Math.cos(angle*rad),Math.sin(angle*rad)];
function internals({part,node,model,ticks}) {
  const r=model.rig;
  Object.assign(model.engineParams,{stroke:.043,rodLength:L/1000,valveLiftIn:0,valveLiftEx:0});
  model.engineParams.cylinderAxis.set(...axis,0);
  r.crank=node('crank',r.engine);
  r.conrod=node('conrod',r.engine);
  r.piston=node('piston',r.engine,[axis[0]*(L+R),axis[1]*(L+R),0]);
  const crank=part('crankshaft','Crankshaft','engine',[0,-157,0],'Full-circle webs and pressed crankpin. 43 mm stroke.',r.crank,'Steel','205.611');
  for(const s of sides) {
    disc(crank,M.steel,0,0,s*15,34,16,36);
    disc(crank,M.steel,0,0,s*46,8.5,48);
  }
  disc(crank,M.steel,...polar(R,angle),8,42);
  const conrod=part('conrod','Connecting rod','engine',[0,-98,0],'Estimated 90 mm between centres. Small end takes a 10 mm pin.',r.conrod,'Steel');
  plate(conrod,M.steel,[[-8,4],[8,4],[5,L],[-5,L]],0,8,2,2);
  for(const [y,outer,inner] of [[0,14,8],[L,10,5]]) turn(conrod,M.steel,[[inner,-6],[outer,-6],[outer,6],[inner,6]],[0,y,0]);
  const piston=part('piston','Piston','engine',[58,-70,0],'38 mm skirt, 55 mm overall. Two compression rings.',r.piston,'Aluminium','38 × 43 mm');
  turn(group(piston,[0,0,0],angle),M.castAlu,[[15,-33],[19,-33],[19,19],[18.8,21],[0,22],[0,16],[15,16]],undefined,'x');
  const rings=part('piston_rings','Piston rings','engine',[120,-49,0],'Two compression rings seal the piston against the bore.',r.piston);
  for(const x of [11,16]) turn(group(rings,[0,0,0],angle),M.darkSteel,[[18,x],[19.1,x],[19.1,x+1.6],[18,x+1.6]],undefined,'x');
  const pin=part('wrist_pin','Gudgeon pin','engine',[57,-70,85],'10 mm floating pin.',r.piston);
  disc(pin,M.steel,0,0,0,5,36);
  const rotor=part('magneto_rotor','Magneto flywheel','electrical',[0,-145,-218],'Crank-driven flywheel and magneto drum.',r.crank);
  turn(rotor,M.steel,[[8,-68],[47,-68],[47,-42],[43,-42],[43,-63],[8,-63]]);
  const stator=part('stator','Lighting & ignition coils','electrical',[0,-148,-139],'Stationary coils inside the magneto.',r.engine,'Copper','6 V · 17 W');
  for(const s of sides) box(stator,M.copperWinding,[0,s*26,-52],[49,18,17],6);
  const fan=part('cooling_fan','Centrifugal fan','cooling',[0,-152,-319],'Fan on the flywheel forces air through the cylinder jacket. Blade count estimated.',r.crank,'Aluminium','206.321');
  turn(fan,M.aluminum,[[8,-72],[51,-72],[51,-68],[8,-68]]);
  for(let i=0;i<30;i++) box(group(fan,[0,0,0],i*12),M.aluminum,[37,0,-80],[28,2.4,16],0,-24);
  bolt(fan,0,0,-73,10,M.aluminum);
  const clutch=part('clutch_basket','Four-spring wet clutch','drivetrain',[0,-143,227],'Alternating steel and friction plates on the right crank end.',r.crank);
  disc(clutch,M.steel,0,0,47,44,6);
  for(let i=0;i<6;i++) disc(clutch,i%3===1?M.frictionPlate:M.steel,0,0,51+i*2.7,40,2.4);
  const pressure=node('pressurePlate',r.crank);
  const plateSet=part('clutch_pressure_plate','Pressure plate & springs','drivetrain',[0,-151,315],'Spring preload clamps the clutch pack.',pressure);
  disc(plateSet,M.steel,0,0,68,35,5);
  for(let i=0;i<4;i++) {
    const [x,y]=polar(23,i*90);
    for(let j=0;j<4;j++) disc(plateSet,M.steel,x,y,71+j*2.6,6,1.8,12);
  }
  ticks.push(s=>{ pressure.position.z=s.clutch*.004; });
  gearbox({model,node,part,ticks});
}

// Estimated spur pairs. The simulator folds the primary reduction into the
// four ratios. This decomposition fits each to within 0.1% (see geometry test).
const teeth=[[15,51],[26,46],[31,39],[36,35]];
const primary=5.19;
// Output sprocket keeps the 94-link chain line. The input shaft is coaxial
// with the kick shaft, whose plug shows on the clutch cover.
const outputAt=[outputShaft[0]-crankAt[0],outputShaft[1]-crankAt[1]];
const shaftGap=55, inputAt=[outputAt[0]-26.2,outputAt[1]+48.4];
const meshAngle=Math.atan2(outputAt[1]-inputAt[1],outputAt[0]-inputAt[0])/rad;
function gearbox({model,node,part,ticks}) {
  const input=node('mainshaft',model.rig.engine,[...inputAt,0]);
  const output=node('countershaft',model.rig.engine,[...outputAt,0]);
  const main=part('mainshaft','Gearbox mainshaft','drivetrain',[-130,-100,185],
    'Carries the four drive pinions. Primary reduction estimated at 5.19 to one.',input,'Steel');
  const counter=part('countershaft','Gearbox countershaft','drivetrain',[-186,-100,-185],
    'The selected gear drives this shaft and the 12-tooth sprocket.',output,'Steel');
  disc(main,M.steel,0,0,0,9,108);
  disc(counter,M.steel,0,0,0,9,108);

  // The input pinions are fixed. Each mating gear can idle on the output
  // shaft until selected. Its angular speed is set by its own tooth count.
  const mates=teeth.map(([drive,driven],i)=>{
    const g=i+1;
    const module=2*shaftGap/(drive+driven);
    const pivot=node('counterGear'+g,output);
    const z=(i-1.5)*15;
    for(const [id,title,count,parent,phase] of [
      ['main','Mainshaft',drive,input,meshAngle],
      ['counter','Countershaft',driven,pivot,meshAngle+180+180/driven],
    ]) {
      const item=part(id+'_gear_'+g,title+' gear '+g,'drivetrain',
        [id==='main'?-124:-162,-102,z*5],
        'Constant-mesh pair for gear '+g+'. Tooth count and module are estimates.',
        parent,'Case-hardened steel',count+' teeth (estimated)');
      // At rest an input tooth faces the matching gap on the output gear.
      const {outline}=P.gearOutline(count,module,{flankPts:2});
      const mesh=plate(item,M.steel,outline,z,11,0,0,[{x:0,y:0,r:9.1,n:20}]);
      mesh.rotation.z=phase*rad;
    }
    return {pivot,ratio:driven/drive};
  });

  // Integrate increments so changing ratios cannot rephase a spinning shaft.
  // Neutral follows the engine through the estimated primary when coupled.
  let previousCrank=0;
  ticks.push(s=>{
    const angle=s.rearWheelAngle*34/12;
    const selected=mates[s.gear-1];
    input.rotation.z+=selected ? -(angle-output.rotation.z)*selected.ratio
      : (s.crankAngle-previousCrank)*(1-s.clutch)/primary;
    previousCrank=s.crankAngle;
    output.rotation.z=angle;
    for(const mate of mates) {
      mate.pivot.rotation.z=-input.rotation.z/mate.ratio-angle;
    }
  });
}

// Case and cover outlines traced from the leaflet, relative to the crank.
const caseLine=[[-166,-20],[-153,53],[-114,69],[-43,75],[20,71],[58,55],[82,14],[54,-46],[-28,-74],[-122,-82]];
const coverLine=[[-158,-20],[-151,19],[-134,53],[-104,60],[-39,64],[40,57],[68,32],[74,2],[44,-42],[-28,-65],[-118,-75],[-136,-66]];
function cases(K) {
  const {model,part}=K;
  const r=model.rig;
  for(const s of sides) {
    const half=part('crankcase_'+(s<0?'left':'right'),(s<0?'Left':'Right')+' crankcase','engine',[0,-140,s*82],
      'Vertically split casting enclosing the crank and four-speed transmission.',r.engine,'Cast aluminium','208.073');
    const flange=P.filletPolygon(caseLine,20,5);
    plate(half,M.castAlu,flange,s*17,33,1,0,[P.offsetPolygon(flange,-5)]);
    const shafts=[[0,0],inputAt,outputAt].map(([x,y])=>({x,y,r:10,n:20}));
    plate(half,M.castAlu,flange,s*36,6,2,0,shafts);
    for(const {x,y} of shafts) turn(half,M.castAlu,[[10,-5],[18,-5],[18,5],[10,5]],[x,y,s*35],'z',18);
    // Cylinder mouth and the lugs that hang the unit from the frame.
    const mouth=group(half,[0,0,0],angle);
    plate(mouth,M.castAlu,[[30,-44],[47,-44],[47,44],[30,44]],s*22,36,3,4);
    for(const [x,y] of [[-50,86],[-157,46]]) disc(half,M.castAlu,x,y,s*20,11,24,18);
  }
  // The bright pressed cap keeps its own finish on the sand-cast cover.
  const cover=part('clutch_cover','Clutch cover','engine',[-40,-118,411],'Smooth cast cover with a pressed cap over the clutch adjuster. A shallow crease runs back from it.',r.engine,'Cast aluminium');
  cover.userData.ownFinishes=true;
  const perimeter=P.filletPolygon(coverLine,16,5);
  plate(cover,M.castAlu,perimeter,57,36,1,0,[P.offsetPolygon(perimeter,-5)]);
  // Stepped plates round the broad outer edge without a dense mesh.
  put(cover,P.plate(perimeter,22,{material:M.castAlu,bevel:7,bevelSegments:4,holes:[]}),[0,0,82]);
  // Pressed crease that rises out of the flat face and runs into the cap.
  // Its lower flank fades into the face and the top edge stays crisp.
  rings(cover,M.castAlu,[[-126,-40,1,.2],[-100,-27,5,.7],[-60,-7,10,1.2],[-28,9,14,1.6]].map(([x,y,w,h])=>[
    ...creased([[x+w*.9,y-w*1.8,92.8]]),[x+w*.45,y-w*.9,93+h*.5],...creased([[x,y,93+h],[x-w*.3,y+w*.6,92.7]])]));
  const plug=inputAt;
  turn(cover,M.castAlu,[[0,90],[18.5,90],[17.5,95],[14,95.5],[14,94],[0,94]],[...plug,0],'z',28);
  turn(cover,M.aluminum,[[0,92],[12.6,92],[12.6,95],[11.4,96],[0,96]],[...plug,0],'z',26);
  // Pressed adjuster cap with its large hexagon.
  const cap=group(cover,[6,5,0],27);
  put(cap,P.plate(P.filletPolygon([[-43,-25],[-40,26],[36,28],[42,21],[42,-20],[36,-28]],10,5),20,{material:M.aluminum,bevel:6,bevelSegments:4}),[0,0,99]);
  turn(cap,M.aluminum,[[0,107],[20,107],[19,110],[0,110]],[-14,-1,0],'z',30);
  plate(cap,M.aluminum,P.circlePoints(17.5,6,-14,-1),115,13,2.6,0);
  // Cable tower for the clutch.
  box(cap,M.castAlu,[14,31,96],[17,15,12],3,-30);
  // The adjuster screw carries the cable cup, so the sheath ends right on it.
  rod(cap,M.aluminum,[19,37,96],[21.1,45,96],4.2,10);
  rod(cap,M.aluminum,[21,44.5,96],[21.8,47.5,96],5.4,6);
  rod(cap,M.aluminum,[21.8,47.5,96],[24.5,57.5,96],2.4,10);
  rod(cap,M.aluminum,[24.4,57,96],[26.4,64.5,96],4,12);
  cap.updateMatrix();
  const seat=(x,y)=>v(x,y,96).applyMatrix4(cap.matrix).add(v(...crankAt));
  K.cableEnds.clutchCase={at:seat(26.2,63.8),dir:seat(26.4,64.5).sub(seat(24.4,57)).normalize()};
  const screws=part('crankcase_bolts','Cover screws','hardware',[-52,-132,509],'Slotted cheese-head screws in the counterbored edge of the cover.',r.engine);
  for(const [x,y,a] of [[-106,45,20],[-30,46,80],[-147,-26,60],[-88,-61,-30],[0,-50,40]]) {
    disc(screws,M.zincBolt,x,y,93.4,6,3,16);
    turn(screws,M.darkSteel,[[6,92],[8.4,92],[8.4,93.4],[6,93.4]],[x,y,0],'z',18);
    box(screws,M.darkSteel,[x,y,95],[10,1.6,.8],0,a);
  }
  const shroud=part('magneto_cover','Louvred fan housing','cooling',[-93,-107,-453],
    'Silver cover with nine raised louvres over the fan. The lower rear step hides the sprocket.',r.engine,'Aluminium','206.322');
  const face=[[61,96],[38,94],[-20,84],[-48,70],[-61,40],[-66,-26],[-62,-34],[24,-58],[60,-30],[88,-6]];
  const front=P.filletPolygon(face,[4,20,30,24,20,8,14,16,20,3],5);
  put(shroud,P.plate(front,16,{material:M.castAlu,bevel:7,bevelSegments:4,holes:[P.circlePoints(41,40,4,3)]}),[0,0,-84]);
  plate(shroud,M.castAlu,front,-58,38,1,0,[P.offsetPolygon(front,-2.4)]);
  // Each louvre is wider than the round opening, as on PC6 group 1 item 33.
  for(let i=-4;i<=4;i++) {
    const y=i*8.7, w=Math.sqrt(47*47-(i*8.4)**2)+4;
    const lip=[[-3.5,.4],[-1.6,2.2],[1.5,2],[3.2,.2],[2.5,-.6],[-2.8,-.6]];
    rings(shroud,M.aluminum,[-w,-w+6,w-6,w].map((x,k)=>lip.map(([dy,dz])=>[4+x,3+y+dy*(k%3?1:.35)-x*.03,-92.2-dz*(k%3?1:.2)])));
  }
  plate(shroud,M.castAlu,[[-40,55],[-60,56],[-184,54],[-172,-20],[-178,-94],[-128,-82],[-20,-52],[-40,0]],-80,4,1.4,[2,6,5,20,4,10,4,4]);
  for(const [a,b] of [[[-60,54],[-183,52]],[[-20,-50],[-126,-80]]]) {
    const dx=b[0]-a[0],dy=b[1]-a[1];
    box(shroud,M.castAlu,[(a[0]+b[0])/2,(a[1]+b[1])/2,-60],[Math.hypot(dx,dy),3,40],1,Math.atan2(dy,dx)/rad+180);
  }
  bolt(shroud,-62,45,-83,5.4);
  bolt(shroud,-34,-52,-93,4.6);
  // Rubber bush over the lower case stud.
  turn(shroud,M.rubber,[[5,-91],[11,-91],[12,-88],[12,-80],[5,-80]],[-100,-12,0],'z',24);
  disc(shroud,M.aluminum,-100,-12,-86,5.4,10,16);
}

function topEnd({model,part}) {
  function component(id,name,offset,desc,m,spec,kind='engine') {
    return group(part(id,name,kind,offset,desc,model.rig.engine,m,spec),[0,0,0],angle);
  }
  const barrel=component('cylinder','Cylinder barrel',[202,-75,0],'Finned cast-iron barrel with 38 mm bore. Port layout unverified.','Cast iron','208.868');
  turn(barrel,M.castIron,[[19,43],[34,43],[34,134],[19,134]],undefined,'x');
  const head=component('cylinder_head','Cylinder head',[319,-15,0],'Air-cooled aluminium head clamped by four studs.','Aluminium','207.747');
  for(let i=0;i<13;i++) {
    const obj=i<9?barrel:head;
    const fin=plate(obj,i<9?M.castIron:M.castAlu,[[-42,-40],[42,-40],[42,40],[-42,40]],0,3,.4,10,
      [{x:0,y:0,r:i<9?31:24,n:24}]);
    fin.rotation.y=Math.PI/2;
    fin.position.x=57+i*7.8;
  }
  rod(head,M.castAlu,[134,0,0],[162,0,0],29,28);
  for(const y of sides) for(const z of sides) {
    rod(head,M.steel,[49,y*31,z*31],[164,y*31,z*31],3.5,8);
    rod(head,M.steel,[159,y*31,z*31],[167,y*31,z*31],7,6);
  }
  // Intake and exhaust flanges face up and down the bore.
  for(const y of sides) {
    const at=y>0?80:90;
    plate(group(barrel,[at,y*41,0]),M.castIron,P.roundedHull([[0,0,16],[0,22,8],[0,-22,8]],null,6),0,1,0,0).rotation.set(Math.PI/2,0,0);
    rod(barrel,M.castIron,[at,y*24,0],[at,y*46,0],16,20);
  }
  const plug=component('spark_plug','Spark plug',[413,22,0],'Central plug, nominal points ignition 1.5 mm before top dead centre.','Steel and ceramic','Bosna F70','electrical');
  put(plug,P.sparkPlug({thread:.014,hex:.021,reach:.012}),[163,0,0],-90).scale.setScalar(1000);
  // Share the plated finish across the plug shell and terminal.
  plug.traverse(mesh=>{ if(mesh.material===M.steel) mesh.material=M.zincBolt; });
  const cowl=component('fan_cowl','Cylinder cooling jacket',[205,-63,-236],'Pressed silver jacket, wide at the fan and tapering to the plug. It steers the fan discharge over the head and fins.','Aluminium','207.754','cooling');
  // Station along the bore: half height, right half width, left half width.
  const stations=[[62,51,57,93],[82,51,57.5,87],[106,50,57.5,75],[130,48.6,57,67],[142,48,56,65],[152,47.4,54,63],[162,46.6,51.5,60.8],[170,45.7,49,58.3],[176,44.3,46.2,55.4],[181,41.8,42.6,51],[184.5,37.5,37.2,44.5],[186,32,31,37.5]];
  // The flat right flank stands slightly proud of the nose. It steps down over
  // a pressed triangular fold and laps over the lower half along the split.
  // Fold lines run from an apex near the top edge, read from the leaflet.
  const apex=36, split=-32;
  const flankAt=x=>interpolate(x,2), interpolate=(x,k)=>{
    const i=Math.max(1,stations.findIndex(([at])=>at>=x)),[p,q]=[stations[i-1],stations[i]];
    return p[k]+(q[k]-p[k])*(x-p[0])/(q[0]-p[0]);
  };
  const skin=(x,slant,lap,t)=>{
    const [h,right,left]=[1,2,3].map(k=>interpolate(x,k)), w=right+left-2*t, shift=(right-left)/2;
    const ring=P.roundedRectPoints(w,2*(h-t),15-t,6,shift,0).map(p=>[p.x,p.y]);
    // The first corner ends at the foot of the flank, the second starts at its top.
    const [foot,top]=[ring[6],ring[7]], flank=[];
    for(let i=0;i<=8;i++) {
      const y=mix(split,Math.min(apex,top[1]-.4),i/8), k=(apex-y)/(apex-split);
      const p=[foot[0]+lap*k,y,slant*k];
      if(i===0) flank.push([foot[0],split-.2,slant],[foot[0],split-.2,slant],p,p);
      else flank.push(p);
    }
    ring.splice(7,0,...flank);
    // Below the split the slant fades out round the lower corner.
    for(let i=1;i<7;i++) ring[i]=[...ring[i],slant*i/6];
    return ring.map(([z,y,dx=0])=>{
      // The right edge starts behind the carburettor, so the mouth is raked.
      const open=T.MathUtils.clamp((z+20)/60,0,1)*20*T.MathUtils.clamp((112-x)/50,0,1);
      return [x+open+dx,y,z];
    });
  };
  const outer=[[62,0,.8],[82,0,1.2],[106,-5,1.8],[128,-10,2.4],[144.5,-12,2.8],[144.5,-12,2.8],[147,-2,0],[147,-2,0],[149.5,6.5,.9],[149.5,6.5,.9],[152.5,6.5,0],[162,3,0],[170,1,0],[176,0,0],[181,0,0],[184.5,0,0],[186,0,0]]
    .map(([x,slant,lap])=>skin(x,slant,lap,0));
  const inner=[184.5,181,176,170,162,142,106,82,62].map(x=>skin(x,0,0,2.4));
  rings(cowl,M.castAlu,outer,{caps:false});
  rings(cowl,M.castAlu,inner,{caps:false,flip:true});
  // Rolled lip closes the gap between the two skins at the mouth.
  rings(cowl,M.castAlu,[inner.at(-1),outer[0]],{caps:false});
  const nose=plate(cowl,M.castAlu,P.roundedRectPoints(69.5,65,15,6,3.2,0),0,3,1.2,0,[{x:0,y:0,r:15,n:24}]);
  nose.rotation.y=Math.PI/2;
  nose.position.x=184.8;
  // Nose screws.
  for(const y of [26,-26]) {
    rod(cowl,M.zincBolt,[185,y,y>0?18:22],[190,y,y>0?18:22],5.4,14);
    box(cowl,M.darkSteel,[190.2,y,y>0?18:22],[.8,8,1.4],0);
  }
  // Shadow gap under the lapped edge.
  tube(cowl,M.darkSteel,[84,100,118,134,145].map(x=>[x,split-.9,flankAt(x)+.1]),.8,6);
}
export function engine(K) {
  K.model.rig.engine=K.node('engine',K.model.root,[...crankAt,0]);
  internals(K);
  cases(K);
  topEnd(K);
}

export function plumbing({part}) {
  const carb=part('carburettor','Bing slide carburettor','fuel',[-80,20,255],
    'Upright slide chamber over a side float bowl, with tickler and idle screw.',undefined,'Die-cast alloy','Bing 1/12/346 · 219.999');
  const body=group(carb,[573,414,30],-8);
  turn(body,M.castAlu,[[0,-22],[8,-22],[13,-18],[13,14],[15,15],[15,21],[0,21]],undefined,'y',22);
  turn(body,M.zincBolt,[[0,20],[15.4,20],[15.4,27],[12,30],[5,31],[5,37],[0,37]],undefined,'y',22);
  turn(body,M.castAlu,[[0,-24],[14,-24],[17,-20],[17,-1],[18.4,0],[18.4,5],[14,8],[0,9]],[-2,-4,25],'y',26);
  rod(body,M.castAlu,[-24,-6,0],[22,-6,0],10.5,20);
  rod(body,M.castAlu,[0,-8,0],[0,-8,24],8,14);
  rod(body,M.brass,[-10,4,30],[-10,12,30],2.6,8);
  rod(body,M.brass,[4,2,10],[4,2,19],3,8);
  const intake=part('intake_manifolds','Intake elbow & bellows','fuel',[62,73,170],'Short inlet stub to the barrel and the rubber hose up to the air filter inside the frame.');
  tube(intake,M.castAlu,[[592,412,28],[603,408,20],[604,398,8],[596,386,0]],10.5,16);
  tube(intake,M.rubber,[[552,418,28],[541,426,26],[536,442,18],[540,466,8]],14,16);
  for(let i=0;i<5;i++) {
    const p=[[551,418.5,28],[543.5,424,26.4],[538.4,433,22],[536.2,443,17.6],[537.6,454,12.8]][i], q=[[549.6,419.2,27.8],[542.4,425.4,25.8],[537.8,434.6,21.3],[536.2,444.8,16.9],[538,455.8,12.1]][i];
    rod(intake,M.rubber,p,q,16,16);
  }
  const fuel=part('petcock','Fuel tap & line','fuel',[19,90,269],'Tap in the rear corner of the tank with a clear drop to the float bowl.');
  // The body hangs level with the frame sticker and its lever points forward, so only the 6 is covered (leaflet).
  rod(fuel,M.zincBolt,[552,572,60],[538,550,64],9,8);
  box(fuel,M.zincBolt,[531,543,65],[22,20,20],2.5,42);
  rod(fuel,M.zincBolt,[531,543,72],[531,543,82],6,14);
  box(fuel,M.zincBolt,[538,547,83],[25,7,4],1.4,32);
  rod(fuel,M.zincBolt,[537,534,66],[544,524,67],4.2,10);
  tube(fuel,M.rubber,[[541,528,67],[556,522,76],[579,501,82],[589,471,82],[585,441,72],[572,421,57]],3.6,9);
  const spark=part('ht_lead_plug_cap','Ignition coil, lead & cap','electrical',[109,47,-147],'Coil sits above the inlet and feeds the plug through a screened metal elbow.');
  // Elbow follows the bore, then turns up into the rubber boot.
  const nose=n=>[crankAt[0]+n*axis[0],crankAt[1]+n*axis[1],0];
  tube(spark,M.aluminum,[nose(186),nose(213),nose(223),[741,438,0],[743,449,0]],10.6,16);
  rod(spark,M.aluminum,nose(184),nose(194),12.4,18);
  rod(spark,M.rubber,[742.2,444,0],[744.2,453,0],11.6,18);
  rod(spark,M.rubber,[744.2,453,0],[750,474,0],11.6,18,5);
  tube(spark,M.rubber,[[749,470,0],[757,492,-3],[753,518,-8],[731,534,-13],[694,523,-17],[646,490,-20],[614,467,-22]],3.6,9);
  rod(spark,M.blackPlastic,[616,468,-22],[572,443,-26],13,18);
  const pipe=part('exhaust_header','Chromed exhaust elbow','exhaust',[165,-104,185],
    'Header drops from the underside of the barrel, turns back and runs beside the clutch cover.',undefined,'Chromed steel','217.749');
  tube(pipe,M.polishedAlu,[[637,336,0],[644,319,0],[648,298,3],[646,274,12],[632,254,34],[608,240,66],[578,232,93],[542,228,109],[495,226,115],[407,224.5,117]],12.5,20);
  const flange=group(pipe,[641.5,327,0],-60);
  plate(flange,M.zincBolt,P.roundedHull([[0,0,16],[24,0,8],[-24,0,8]],null,6),0,5,1,0).rotation.set(0,Math.PI/2,0);
  for(const z of sides) rod(flange,M.zincBolt,[-4,0,z*24],[7,0,z*24],5,6);
  const can=part('silencer','Tapered silencer','exhaust',[-190,-122,267],
    'One long rolled cone, widest at the tail, with a welded seam flange that takes the hanger bolts.',undefined,'Blackened steel','209.712');
  const axisY=x=>196+(x+143)*.0515, shell=(x,r)=>[r,x];
  const body2=group(can,[0,axisY(0),118],2.95);
  turn(body2,M.exhaustBlack,[shell(-143,36),shell(-143,40.5),shell(-138,41.4),shell(-60,41),shell(40,39.6),shell(110,37),shell(170,33.4),shell(240,28),shell(310,21.6),shell(370,16.4),shell(400,14.6),shell(426,14.2),shell(427,12.4),shell(396,12.4),shell(300,19),shell(40,37),shell(-130,38.6)],undefined,'x',40);
  rod(body2,M.exhaustBlack,[-141,0,0],[-137,0,0],42.4,40);
  rod(body2,M.aluminum,[419,0,0],[428,0,0],15.4,20);
  // Upright seam with two square holes, then the clamp band at the front.
  plate(can,M.exhaustBlack,[[250,234],[312,262],[374,258],[404,236],[404,226],[250,216]],112,3,.6,[4,8,8,4,4,4]);
  const insert=part('silencer_baffle','Baffle & end piece','exhaust',[-396,-100,269],
    'Ribbed cast end cap and removable baffle tube. Internal shape is illustrative.',undefined,'Aluminium and steel','213.280 / 211.697');
  const end=group(insert,[0,axisY(0),118],2.95);
  turn(end,M.aluminum,[[10,-160],[25.5,-160],[27,-172],[31.4,-172],[33,-170],[39.4,-146],[39.4,-141],[34,-141],[28,-156],[10,-156]],undefined,'x',40);
  rod(end,M.darkSteel,[-166,0,0],[150,0,0],9.5,20);
  for(let i=0;i<26;i++) {
    const [y,z]=polar(1,i*360/26);
    rod(end,M.aluminum,[-170,y*32.6,z*32.6],[-145,y*39.2,z*39.2],1.7,5);
  }
  for(const z of sides) rod(end,M.darkSteel,[-160.4,0,z*18],[-162,0,z*18],4,10);
  const bracket=part('silencer_bracket','Silencer support','exhaust',[0,-42,333],'Slotted triangular hanger from the swingarm pivot to the silencer seam.');
  plate(bracket,M.zincBolt,[[309,240],[331,308],[355,308],[378,240]],107,3.4,.8,[8,11,11,8],[{slot:[338,268,346,272],r:4.6}]);
  rod(bracket,M.zincBolt,[343,298,86],[343,298,116],9.5,16);
  bolt(bracket,343,298,118,7);
  for(const [x,y] of [[321,248],[366,248]]) bolt(bracket,x,y,111,5.6);
}
