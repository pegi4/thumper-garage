import { M,P,group,rad,sides,polar,v,rod,disc,box,bolt,plate,turn,put } from './kit.js';

function wheel(K,front,mount) {
  const {model,part,node,ticks}=K;
  const id=front?'front':'rear', title=front?'Front':'Rear', sign=front?1:-1;
  const axle=node(id+'Axle',mount,[front?1180:0,285,0]);
  const hub=model.rig[id+'Wheel']=node(id+'Wheel',axle);
  const component=(key,name,x,z,desc,material)=>part(id+'_'+key,title+' '+name,'wheels',[sign*x,-45,z],desc,hub,material);
  const tyre=component('tire','tyre',640,0,'2½–18 tube tyre. Rolling diameter estimated at 570 mm.','Rubber');
  turn(tyre,M.tire,[[224,-17],[229,-22],[238,-28],[248,-31],[254,-31.75],[264,-30],[273,-25],[280,-15],[282,0],
    [280,15],[273,25],[264,30],[254,31.75],[248,31],[238,28],[229,22],[224,17]],undefined,'z',112);
  for(const s of sides) {
    for(const [r,z] of [[241,29.3],[255,31.55],[259,31]]) {
      turn(tyre,M.tire,[[r-1,z*s],[r,(z+1)*s],[r+1,z*s],[r,(z-1)*s]],undefined,'z',80);
    }
    // Offset chevrons wrap from the centre strip to the shoulder.
    for(let i=0;i<80;i++) {
      const row=group(tyre,[0,0,0],4.5*i+s*.5);
      const inner=box(row,M.tire,[0,282,s*7],[15,5,14],0);
      inner.rotation.set(-s*.14,s*.29,0);
      const outer=box(row,M.tire,[s*4,276,s*21],[14,6,16],0);
      outer.rotation.set(-s*.64,s*.15,0);
    }
  }
  const rim=component('rim','rim & valve',455,0,'Rolled steel rim with an 18-inch bead seat.','Chromed steel');
  turn(rim,M.polishedAlu,[[218,-5],[220,-10],[225,-14],[226,-20],[231,-22],[235,-21],[236,-19],[228.6,-17],
    [228.6,17],[236,19],[235,21],[231,22],[226,20],[225,14],[220,10],[218,5]],undefined,'z',112);
  rod(rim,M.polishedAlu,[0,-219,0],[0,-194,0],3.7,8);
  const spokes=component('spokes','spokes & nipples',445,-130,'36 crossed spokes. Wire diameter estimated from APN 4.','Plated steel');
  for(let i=0;i<36;i++) {
    const s=i%2?1:-1;
    const a=polar(60,i*10+5+(i%4<2?40:-40),s*30);
    const b=polar(220,i*10+5,s*4);
    rod(spokes,M.stainless,a,b,1.375,6);
    rod(spokes,M.stainless,v(...b).lerp(v(...a),.067).toArray(),b,2.7,6);
    disc(spokes,M.stainless,a[0],a[1],s*32,2.7,3,8);
  }
  const drum=component('hub','drum hub',430,60,'Flanged hub with a steel brake track. Estimated 105 mm drum from APN 4.','Cast aluminium');
  turn(drum,M.castAlu,[[10,-32],[60,-32],[64,-31],[64,-27],[56,-26],[56,26],[64,27],[64,31],[61,32],[52.5,32],[52.5,2],[10,2]]);
  for(let z=-20;z<26;z+=9) turn(drum,M.castAlu,[[55,z],[59,z+1],[59,z+3],[55,z+4]]);
  const brake=(key,name,z,desc,parent=axle)=>part(id+'_'+key,title+' '+name,'brakes',[sign*420,-45,z],desc,parent);
  const shoes=brake('brake_shoes','brake shoes',155,'Cam-operated pair. Estimated 25 mm lining width.');
  for(const s of sides) {
    const arcs=[];
    for(let i=-8;i<=8;i++) arcs.push(polar(51.7,i*10+(s<0?180:0)).slice(0,2));
    for(let i=8;i>=-8;i--) arcs.push(polar(40,i*10+(s<0?180:0)).slice(0,2));
    plate(shoes,M.frictionPlate,arcs,17,25,.6,0);
    rod(shoes,M.steel,[-24,s*38,19],[24,s*38,19],2);
  }
  const cover=brake('brake_plate','brake plate',244,'Fixed backing plate and brake cam.');
  turn(cover,M.castAlu,[[8,31],[53,33],[54,37],[50,41],[22,44],[17,51],[8,51]]);
  disc(cover,M.castAlu,36,0,45,11,17);
  const cam=node(id+'BrakeCam',axle,[36,0,55]);
  const arm=brake('brake_arm','actuating arm',335,'Cable or rod turns the cam to spread the shoes.',cam);
  plate(arm,M.steel,[[-11,10],[11,10],[6,-57],[-6,-57]],0,6,1,6);
  bolt(arm,0,0,4,6,M.steel);
  disc(arm,M.steel,0,-49,0,6,16);
  if(!front) K.brakeCam=cam;
  ticks.push(s=>{cam.rotation.z=(front?-s.frontBrake:s.rearBrake)*.18});
  const pin=part(id+'_axle',title+' axle & nuts','hardware',[420*sign,-45,-315],'Through axle with outer hex nuts and spacers.',axle);
  disc(pin,M.steel,0,0,0,7,180);
  for(const s of sides) {
    disc(pin,M.steel,0,0,52*s,14,39);
    bolt(pin,0,0,82*s,12,M.steel);
  }
}

function finalDrive({model,part,node,ticks,red,arm}) {
  const r=model.rig;
  const frontCenter=[.448,.314], rearCenter=[0,.285];
  r.frontSprocket=node('frontSprocket',model.root,[448,314,0]);
  r.rearSprocket=r.rearWheel;
  for(const front of [true,false]) {
    const teeth=front?12:34;
    const sprocket=part(front?'front_sprocket':'rear_sprocket',front?'Countershaft sprocket':'Rear sprocket',
      'drivetrain',[front?0:-420,-45,-245],teeth+' teeth, estimated early gearing from APN 4.',front?r.frontSprocket:r.rearWheel,'Steel');
    const cog=P.sprocket({teeth,material:M.steel,pitch:.0127,roller:.00775,thickness:.0045,bore:front?.015:.058,boltCircle:.04,bolts:4});
    put(sprocket,cog,[0,0,-53]).scale.setScalar(1000);
    if(!front) {
      disc(sprocket,M.steel,0,0,-41,47,18);
      for(let i=0;i<4;i++) bolt(sprocket,...polar(40,i*90,-56),6,M.steel);
    }
  }
  const chain=P.chain({pitch:.0127,roller:.00775,innerWidth:.00476,frontCenter,rearCenter,frontTeeth:12,rearTeeth:34,side:-.053});
  model.addPart({id:'drive_chain',name:'Roller chain',group:'drivetrain',object:chain,explode:[-.1,-.05,-.42],
    info:{desc:'Half-inch pitch. The lower run follows the rear axle through suspension travel.',material:'Steel'}});
  const guard=part('chain_guard','Upper chain guard','drivetrain',[-130,60,-310],'Folded cover over the returning chain.',arm,'Painted steel');
  plate(guard,red,[[-36,364],[375,347],[387,322],[12,331],[-50,304]],-66,4,1,9);
  box(guard,red,[174,356,-54],[405,4,28],1,-2.4);
  let lastA,lastY;
  ticks.push(s=>{
    if(lastA===s.rearWheelAngle && lastY===s.rearTravel) return;
    lastA=s.rearWheelAngle; lastY=s.rearTravel;
    const a=r.swingarm.rotation.z;
    rearCenter[0]=.375-.375*Math.cos(a)+.011*Math.sin(a);
    rearCenter[1]=.285+lastY;
    chain.update(-lastA*chain.userData.rearPitchRadius,{rearCenter,frontCenter});
    r.frontSprocket.rotation.z=lastA*34/12;
  });
}

export function chassis(K) {
  const {model,mount,part,ticks,red}=K,r=model.rig;
  const swing=mount('swingarm',[375,296,0]);
  r.swingarm=swing.pivotNode;
  K.arm=swing.rest;
  const steel=part('swingarm','Pressed swingarm','rear',[-170,-160,0],'Twin pressed arms joined by a pivot tube.',K.arm,'Painted steel','219.642');
  disc(steel,red,375,296,0,21,144);
  const spindle=part('swingarm_pivot_shaft','Swingarm pivot','hardware',[0,0,320],'Cross shaft through frame and arm.');
  disc(spindle,M.steel,375,296,0,10,170);
  for(const s of sides) {
    plate(steel,red,[[-22,269],[0,309],[387,320],[403,274]],s*73,12,3,14);
    box(steel,red,[205,294,s*79],[330,25,5],2,1.6);
    bolt(spindle,375,296,s*83,11,M.steel);
    const suffix=s===1?'right':'left';
    const top=K.node('damper_'+suffix,model.root,[214,656,s*92]);
    const sleeve=part('rear_shock_'+suffix,'Rear damper · '+suffix,'rear',[-85,75,s*260],
      'Enclosed spring and oil damper. 48 cm³ per unit.',top,'Steel','219.190');
    rod(sleeve,M.blackSteel,[0,-17,0],[0,-190,0],21,24);
    rod(sleeve,M.polishedAlu,[0,-187,0],[0,-194,0],21.5,24);
    const lower=K.node('lower_'+suffix,top);
    const piston=part('rear_shock_lower_'+suffix,'Damper lower · '+suffix,'rear',[-130,-100,s*260],'Telescoping lower body.',lower);
    rod(piston,M.polishedAlu,[0,10,0],[0,268,0],15,24);
    for(const obj of [piston,sleeve]) {
      const y=0;
      disc(obj,M.polishedAlu,0,y,0,16,24);
      disc(obj,M.rubber,0,y,0,11,27);
      bolt(obj,0,y,s*14,9,M.polishedAlu);
      disc(obj,M.polishedAlu,0,y,-s*20,8,36);
    }
    ticks.push(()=>{
      const a=r.swingarm.rotation.z;
      const dx=161-304*Math.cos(a)+10*Math.sin(a),dy=-360-304*Math.sin(a)-10*Math.cos(a);
      top.rotation.z=Math.atan2(dx,-dy);
      lower.position.y=-Math.hypot(dx,dy)/1000;
    });
  }
  const rake=27*rad;
  const head=[1265-725*Math.tan(rake),725,0];
  const steering=mount('steer',head,model.root,27);
  r.steer=steering.pivotNode;
  K.steering=steering.rest;
  r.forkSlider=K.node('forkSlider',r.steer);
  K.slider=K.node('sliderRest',r.forkSlider);
  K.slider.position.copy(K.steering.position);
  K.slider.rotation.z=-rake;
  const forkAt=(y,z)=>[1180-(y-285)*Math.tan(rake),y,z];
  const neck=part('steering_head','Steering head','frame',[105,150,0],'Head tube with upper and lower bearing cups. Rake and trail estimated.');
  const axis=y=>[1265-y*Math.tan(rake),y,0];
  rod(neck,red,axis(653),axis(778),27,28);
  for(const y of [650,778]) rod(neck,M.stainless,axis(y),axis(y+7),29,28);
  for(const y of [640,793]) {
    const crown=part(y===640?'bottom_triple_clamp':'top_triple_clamp',y===640?'Lower fork crown':'Top yoke','front',[225,y===640?25:220,0],'Pressed crown locates the fork legs.',K.steering);
    box(crown,red,[forkAt(y,0)[0]-23,y,0],[81,17,155],6,27);
    rod(crown,M.zincBolt,axis(y-5),axis(y+18),16,6);
  }
  for(const s of sides) {
    const z=s*66,key=s===1?'right':'left';
    const fork=part('fork_'+key,'Fork leg · '+key,'front',[235,130,s*170],'Upper sleeve and telescoping tube. 40 cm³ oil per leg.',K.steering);
    const slider=part('fork_slider_'+key,'Lower leg · '+key,'front',[295,-95,s*215],'Lower tube and axle boss. 60 mm travel.',K.slider);
    for(const [a,b,radius,m] of [[406,621,13,M.polishedAlu],[463,795,22,red],[458,467,22,M.rubber],[790,810,16,M.polishedAlu]]) {
      rod(fork,m,forkAt(a,z),forkAt(b,z),radius,24);
    }
    rod(slider,red,forkAt(284,z),forkAt(455,z),16,22);
    rod(slider,M.steel,forkAt(449,z),forkAt(458,z),17,22);
    disc(slider,red,1180,285,z,20,30);
  }
  wheel(K,true,K.slider);
  wheel(K,false,K.arm);
  finalDrive(K);
}
