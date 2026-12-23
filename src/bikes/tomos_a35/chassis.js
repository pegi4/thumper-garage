import { M,P,T,group,rad,sides,polar,rod,disc,box,bolt,plate,turn,put,rings } from '../tomos_apn6/kit.js';
import { plastic, powder } from '../../core/materials.js';

function wheel(K,front,mount) {
  const {model,part,node,ticks}=K;
  const id=front?'front':'rear', title=front?'Front':'Rear', sign=front?1:-1;
  const axle=node(id+'Axle',mount,[front?1080:0,259,0]);
  const hub=model.rig[id+'Wheel']=node(id+'Wheel',axle);
  const component=(key,name,x,z,desc,material)=>part(id+'_'+key,title+' '+name,'wheels',[sign*x,-45,z],desc,hub,material);
  const tyre=component('tire','tyre',640,0,'2¼–16 tube tyre. Rolling radius 259 mm.','Rubber');
  // Road tread: plain shoulders and two shallow rain grooves.
  const crown=[[201,-16],[209,-22],[218,-27],[228,-28.6],[238,-27],[249,-21.5],[254.5,-15],[257.5,-9],[255.8,-8],[255.8,-6.5],[258.6,-5.5],[259,0]];
  turn(tyre,M.tire,[...crown,...crown.slice(0,-1).reverse().map(([r,z])=>[r,-z])],undefined,'z',112);
  for(const s of sides) {
    for(const [r,z] of [[216,26],[233,28],[236,27.7]]) {
      turn(tyre,M.tire,[[r-1,z*s],[r,(z+1)*s],[r+1,z*s],[r,(z-1)*s]],undefined,'z',80);
    }
    for(let i=0;i<60;i++) {
      const row=group(tyre,[0,0,0],6*i+s*1.5);
      box(row,M.tire,[0,251.4,s*17.5],[20,2.4,9.5],0).rotation.set(s*.69,s*.24,0);
    }
  }
  const rim=component('rim','split-spoke wheel',455,0,'Five pairs of tapered ribs cast into the 16-inch rim.','Painted alloy');
  const alloy=powder(front?'#e1e2e3':'#c4c6c9',{roughness:.42});
  turn(rim,alloy,[[189,-7],[194,-14],[198,-20],[208,-21],[210,-19],[203.2,-16],
    [203.2,16],[210,19],[208,21],[198,20],[194,14],[189,7]],undefined,'z',112);
  for(let i=0;i<5;i++) {
    const pair=group(rim,[0,0,0],i*72);
    // The limbs leave the hub side by side. One runs straight to the rim,
    // the other bends away from it. Read from the left photo.
    for(const y of [[19,17,15.5,15.5,18,24,31,39,44],[-14,-18,-23.5,-28,-32,-35.5,-38.5,-41.5,-44]]) {
      rings(pair,alloy,[[42,22,33],[62,14,26],[88,12,21],[112,11,17],[128,11,16],[145,11.5,15],[160,13,15],[176,18,17],[187,28,21]]
        .map(([x,h,w],k)=>P.roundedRectPoints(h,w,3,3).map(p=>[x,y[k]+p.x,p.y])));
    }
  }
  rod(rim,M.rubber,[0,-190,0],[0,-171,0],3.7,8);
  const drum=component('hub','drum hub',430,60,'90 mm drum with bearing bosses.','Cast aluminium');
  turn(drum,alloy,[[6,-34],[42,-34],[51,-26],[53,25],[51,30],[45,30],[45,4],[6,4]]);
  for(const z of [-19,-14,22]) turn(drum,alloy,[[50,z],[54,z+1],[54,z+3],[50,z+4]]);
  const brake=(key,name,z,desc,parent=axle)=>part(id+'_'+key,title+' '+name,'brakes',[sign*420,-45,z],desc,parent);
  const shoes=brake('brake_shoes','brake shoes',155,'Cam-operated pair with 18 mm linings.');
  for(const s of sides) {
    const arcs=[];
    for(const [r,d] of [[44,1],[33,-1]]) for(let i=-8;i<=8;i++) arcs.push(polar(r,d*i*10+(s<0?180:0)).slice(0,2));
    plate(shoes,M.frictionPlate,arcs,17,18,.6,0);
    rod(shoes,M.steel,[-20,s*32,19],[20,s*32,19],1.6);
  }
  const cover=brake('brake_plate','brake plate',244,'Fixed backing plate and brake cam.');
  turn(cover,alloy,[[7,30],[50,31],[51,34],[49,38],[22,42],[17,46],[7,46]]);
  disc(cover,alloy,32,0,41,10,12);
  // Brake torque reaction goes into the fork or the right swingarm.
  if(front) {
    plate(cover,alloy,[[-33,23],[-36,73],[-23,71],[-3,32]],44,6,1,4);
    disc(cover,alloy,-30,65,48,7,9,6);
  } else {
    rod(cover,alloy,[21,20,40],[166,7,72],5);
    disc(cover,alloy,166,7,82,7,19,6);
  }
  const cam=node(id+'BrakeCam',axle,[32,0,50]);
  const arm=brake('brake_arm','actuating arm',335,'Hand lever pulls the actuating arm through a cable.',cam);
  plate(arm,M.steel,[[-9,9],[9,9],[6,-50],[-6,-50]],0,5,1,6);
  bolt(arm,0,0,4,6,M.steel);
  disc(arm,M.steel,0,-45,0,6,14);
  ticks.push(s=>{cam.rotation.z=(front?-s.frontBrake:s.rearBrake)*.18});
  const pin=part(id+'_axle',title+' axle & nuts','hardware',[420*sign,-45,-315],'Through axle with outer hex nuts and spacers.',axle);
  disc(pin,M.steel,0,0,0,6,front?165:182);
  for(const s of sides) {
    disc(pin,M.steel,0,0,49*s,12,30);
    bolt(pin,0,0,(front?74:84)*s,10,M.steel);
    if(!front) {
      // Drawbolt and axle washer in the end of each arm.
      plate(pin,M.steel,[[-23,-11],[13,-11],[13,11],[-23,11]],84*s,3,1,5);
      rod(pin,M.steel,[-45,0,82*s],[-13,0,82*s],3,8);
      rod(pin,M.steel,[-32,0,82*s],[-23,0,82*s],6,6);
    }
  }
}

function finalDrive({model,part,node,ticks,arm}) {
  const r=model.rig;
  const frontCenter=[.419,.259], rearCenter=[0,.259];
  r.frontSprocket=node('frontSprocket',model.root,[419,259,0]);
  r.rearSprocket=r.rearWheel;
  for(const front of [true,false]) {
    const teeth=front?26:22;
    const sprocket=part(front?'front_sprocket':'rear_sprocket',front?'Mainshaft sprocket':'Rear sprocket',
      'drivetrain',[front?0:-420,-45,-245],teeth+' teeth, half-inch pitch.',front?r.frontSprocket:r.rearWheel,'Steel');
    const cog=P.sprocket({teeth,material:M.steel,pitch:.0127,roller:.00775,thickness:.0045,bore:front?.015:.038,boltCircle:.031,bolts:4});
    put(sprocket,cog,[0,0,-54]).scale.setScalar(1000);
    if(!front) {
      disc(sprocket,M.steel,0,0,-42,37,19);
      for(let i=0;i<4;i++) bolt(sprocket,...polar(31,i*90,-57),5,M.steel);
    }
  }
  const chain=P.chain({pitch:.0127,roller:.00775,innerWidth:.00476,frontCenter,rearCenter,frontTeeth:26,rearTeeth:22,side:-.054});
  model.addPart({id:'drive_chain',name:'Roller chain',group:'drivetrain',object:chain,explode:[-.1,-.05,-.42],
    info:{desc:'415 roller chain. The lower run follows the rear axle through suspension travel.',material:'Steel'}});
  const guard=part('chain_guard','Upper chain guard','drivetrain',[-130,60,-310],'Covers the returning chain.',arm,'Grey moulded plastic');
  const grey=plastic('#6d6e71');
  const brow=[[-63,276],[-62,300],[-46,321],[-12,335],[28,335],[90,328],[317,340]];
  plate(guard,grey,[...brow,[326,301],[80,286],[5,286]],-66,4,1,5);
  plate(guard,grey,[...brow,[317,336],[90,324],[28,331],[-12,331],[-43,318],[-58,299],[-59,276]],-53,28,0,0);
  let lastA,lastY;
  ticks.push(s=>{
    if(lastA===s.rearWheelAngle && lastY===s.rearTravel) return;
    lastA=s.rearWheelAngle; lastY=s.rearTravel;
    const a=r.swingarm.rotation.z;
    rearCenter[0]=.35-.35*Math.cos(a)+.016*Math.sin(a);
    rearCenter[1]=.259+lastY;
    chain.update(-lastA*chain.userData.rearPitchRadius,{rearCenter,frontCenter});
    r.frontSprocket.rotation.z=lastA*22/26;
  });
}

function rear({model,node,mount,part,ticks,enamel}) {
  const {pivotNode,rest}=mount('swingarm',[350,275,0]);
  model.rig.swingarm=pivotNode;
  const steel=part('swingarm','Swinging fork','rear',[-170,-160,0],'Twin pressed arms joined by a pivot tube.',rest,'Painted steel');
  disc(steel,enamel,350,275,0,18,144);
  for(const s of sides) {
    plate(steel,enamel,[[-18,242],[-18,277],[358,297],[365,255]],s*76,13,3,14);
    box(steel,enamel,[176,267,s*83],[303,22,4],1,2.6);
    bolt(steel,350,275,s*79,10);
    const key=s>0?'right':'left';
    const top=node('shock_'+key,model.root,[178,525,s*98]);
    const sleeve=part('rear_shock_'+key,'Damper upper · '+key,'rear',[-85,75,s*260],
      'Piston rod and upper eye of one of the twin dampers.',top);
    rod(sleeve,M.stainless,[0,-17,0],[0,-235,0],7);
    rod(sleeve,M.stainless,[0,-15,0],[0,-29,0],22);
    const lower=node('lower_'+key,top);
    const piston=part('rear_shock_lower_'+key,'Damper lower · '+key,'rear',[-130,-100,s*260],'Telescoping lower body with spring seat.',lower);
    rod(piston,M.blackSteel,[0,10,0],[0,203,0],13,22);
    rod(piston,M.blackSteel,[0,72,0],[0,81,0],23);
    for(const obj of [piston,sleeve]) {
      disc(obj,M.stainless,0,0,0,16,24);
      disc(obj,M.blackSteel,0,0,0,11,27);
      bolt(obj,0,0,s*14,9,M.stainless);
      disc(obj,M.stainless,0,0,-s*20,8,36);
    }
    const spring=node('coil_'+key,lower,[0,80,0]);
    const coil=part('spring_'+key,'Coil spring · '+key,'rear',[-100,0,s*370],'Exposed compression spring between damper seats.',spring);
    put(coil,new T.Mesh(P.springGeometry({coils:11,radius:19,wire:8,length:185,segPerCoil:18,radial:7}),M.blackSteel));
    ticks.push(()=>{
      const a=pivotNode.rotation.z;
      // Rotate the lower eye at (36,261) about the swingarm pivot.
      const dx=172-314*Math.cos(a)+14*Math.sin(a),dy=-250-314*Math.sin(a)-14*Math.cos(a);
      top.rotation.z=Math.atan2(dx,-dy);
      const distance=Math.hypot(dx,dy);
      lower.position.y=-distance/1000;
      spring.scale.y=(distance-108)/185;
    });
  }
  return rest;
}

function fork(K) {
  const {model,mount,part,ticks,enamel,node}=K,r=model.rig;
  const rake=25*rad;
  const axis=y=>[1156-y*Math.tan(rake),y,0];
  const steering=mount('steer',axis(720),model.root,25);
  r.steer=steering.pivotNode;
  K.steering=steering.rest;
  r.forkSlider=node('forkSlider',r.steer);
  K.slider=node('sliderRest',r.forkSlider);
  K.slider.position.copy(K.steering.position);
  K.slider.rotation.z=-rake;
  const at=(y,z)=>[1080-(y-259)*Math.tan(rake),y,z];
  const neck=part('steering_head','Steering head','frame',[105,150,0],'Head tube with upper and lower bearing cups. Rake and trail estimated.');
  rod(neck,enamel,axis(634),axis(783),24,28);
  for(const y of [627,782]) rod(neck,M.stainless,axis(y),axis(y+7),29,28);
  for(const y of [619,797]) {
    const crown=part(y===619?'bottom_triple_clamp':'top_triple_clamp',y===619?'Lower fork crown':'Top yoke','front',[225,y===619?25:220,0],'Pressed crown locates the fork legs.',K.steering);
    box(crown,enamel,[at(y,0)[0]-23,y,0],[81,15,154],6,25);
    rod(crown,M.zincBolt,axis(y-5),axis(y+18),16,6);
  }
  for(const s of sides) {
    const z=s*62,key=s===1?'right':'left';
    const fork=part('fork_'+key,'Fork leg · '+key,'front',[235,130,s*170],'Upper sleeve and telescoping tube.',K.steering);
    const slider=part('fork_slider_'+key,'Lower leg · '+key,'front',[295,-95,s*215],'Lower tube and axle boss.',K.slider);
    for(const [a,b,radius,m] of [[393,587,12,M.stainless],[566,795,20,enamel],[561,570,21,M.stainless],[792,810,16,M.stainless]]) {
      rod(fork,m,at(a,z),at(b,z),radius,24);
    }
    rod(slider,enamel,at(257,z),at(431,z),15,22);
    rod(slider,M.steel,at(424,z),at(433,z),17,22);
    disc(slider,enamel,1080,259,z,17,28);
    const boot=node('gaiter_'+key,K.steering,at(566,z));
    boot.rotation.z=rake;
    const rubber=part('fork_boot_'+key,'Fork gaiter · '+key,'front',[282,50,s*225],'Accordion cover protects the sliding surface.',boot);
    const profile=[[14,-150],[20,-150]];
    for(let i=0;i<10;i++) profile.push([24.5,-144+i*14],[24.5,-139+i*14],[17,-134+i*14]);
    turn(rubber,M.rubber,[...profile,[23,-3],[23,2],[14,2]],undefined,'y',22);
    ticks.push(s=>{boot.scale.y=1-s.frontTravel/.15});
  }
}

function fenders({part,slider,enamel}) {
  for(const front of [true,false]) {
    const fender=part(front?'front_fender':'rear_fender',front?'Front mudguard':'Rear mudguard',
      'bodywork',front?[340,100,0]:[-270,55,0],'Curved steel pressing with folded edges and stays.',front?slider:undefined);
    const x=front?1080:0, r=front?278:315;
    const section=[[-43,-19],[-43,-10],[-39,-3],[-32,2],[-18,5],[0,6],[18,5],[32,2],[39,-3],[43,-10],[43,-19],
      [40,-19],[40,-10],[37,-5],[30,-1],[17,2],[0,3],[-17,2],[-30,-1],[-37,-5],[-40,-10],[-40,-19]];
    rings(fender,enamel,Array.from({length:57},(_,i)=>{
      const a=(front?49+i*2.7:23+i*2.8)*rad;
      return section.map(([z,d])=>[x+(r+d)*Math.cos(a),259+(r+d)*Math.sin(a),z*(front?.86:1)]);
    }));
    if(front) {
      for(const s of sides) {
        rod(fender,enamel,[1080,259,46*s],[812,303,39*s],5);
        rod(fender,enamel,[995,434,49*s],[955,497,36*s],7);
        bolt(fender,812,303,42*s,5,enamel);
      }
    } else box(fender,M.rubber,[-317,248,0],[5,44,80],2,0);
  }
}

export function chassis(K) {
  K.arm=rear(K);
  fork(K);
  wheel(K,true,K.slider);
  wheel(K,false,K.arm);
  finalDrive(K);
  fenders(K);
}
