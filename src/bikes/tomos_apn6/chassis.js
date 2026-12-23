import { M,P,group,rad,sides,polar,v,rod,disc,box,bolt,plate,turn,tube,rings,put,creased,onAxis,steerDir,steerFwd,T } from './kit.js';

// Swingarm pivot, damper eyes and sprocket line come from the leaflet cameras.
export const pivotAt=[342,298];
export const outputShaft=[449,290];

function wheel(K,front,mount) {
  const {model,part,node,ticks}=K;
  const id=front?'front':'rear', title=front?'Front':'Rear', sign=front?1:-1;
  const axle=node(id+'Axle',mount,[front?1180:0,285,0]);
  const hub=model.rig[id+'Wheel']=node(id+'Wheel',axle);
  const component=(key,name,x,z,desc,material)=>part(id+'_'+key,title+' '+name,'wheels',[sign*x,-45,z],desc,hub,material);
  const tyre=component('tire','tyre',640,0,'2½–18 tube tyre with a street block tread. Rolling diameter estimated at 570 mm; the free tread stands 5 mm proud of it.','Rubber');
  turn(tyre,M.tire,[[224,-16],[229,-21],[236,-26.5],[246,-31],[256,-32.6],[266,-31.4],[275,-27],[281.5,-20],[285,-11],[286.3,0],
    [285,11],[281.5,20],[275,27],[266,31.4],[256,32.6],[246,31],[236,26.5],[229,21],[224,16]],undefined,'z',96);
  for(const s of sides) {
    for(const [r,z] of [[240,28.7],[263,32.1]]) turn(tyre,M.tire,[[r-1.1,z*s],[r,(z+1)*s],[r+1.1,z*s],[r,(z-1)*s]],undefined,'z',72);
    // Staggered centre blocks, half-pitch shoulder blocks and short edge lugs.
    for(let i=0;i<54;i++) {
      const row=group(tyre,[0,0,0],i*360/54+(s>0?0:180/54));
      const block=(x,y,z,size,tilt,yaw=0)=>box(row,M.tire,[x,y,s*z],size,0).rotation.set(s*tilt,s*yaw,0);
      block(0,287,4.6,[23,5.6,7.4],.05,.2);
      block(15,285.6,13.2,[20,6,6.6],.27,-.2);
      block(0,281.6,21,[22,6,6.4],.66,.12);
      block(16,275.4,26.6,[11,5,8],1.02);
    }
  }
  const rim=component('rim','rim & valve',455,0,'Rolled steel rim with an 18-inch bead seat.','Chromed steel');
  turn(rim,M.polishedAlu,[[216.5,-4],[218,-9],[223,-13],[224.5,-19.5],[230,-22],[235,-21.6],[236.4,-19.6],[235,-18],[228.6,-17],
    [228.6,17],[235,18],[236.4,19.6],[235,21.6],[230,22],[224.5,19.5],[223,13],[218,9],[216.5,4]],undefined,'z',112);
  rod(rim,M.brass,[0,-219,0],[0,-196,0],3,8);
  rod(rim,M.blackPlastic,[0,-203,0],[0,-187,0],4.4,10);
  const spokes=component('spokes','spokes & nipples',445,-130,'36 crossed spokes, 178 mm long and 2.75 mm thick as listed for the APN 4.','Plated steel');
  for(let i=0;i<36;i++) {
    const s=i%2?1:-1;
    const a=polar(68,i*10+5+(i%4<2?42.6:-42.6),s*(i%4<2?31:33.5));
    const b=polar(219,i*10+5,s*4);
    rod(spokes,M.stainless,a,b,1.375,6);
    rod(spokes,M.stainless,v(...b).lerp(v(...a),.085).toArray(),b,2.7,6,3.2);
    disc(spokes,M.stainless,a[0],a[1],s*34,2.8,3.4,8);
  }
  const drum=component('hub','drum hub',430,60,'Ribbed aluminium hub, drilled flanges and a steel brake track. Estimated 105 mm drum from APN 4.','Cast aluminium');
  // The plain side of the front hub tapers to its bearing. The rear carries the sprocket cushion.
  const plain=front?[[10,-51],[17,-51],[20,-47],[54,-35.5],[62,-34.5]]:[[10,-38],[44,-38],[46,-34.5],[62,-34.5]];
  turn(drum,M.castAlu,[...plain,[73,-34.5],[74,-33.5],[74,-30.5],[73,-29.5],[59,-29.5],[59,29.5],[73,29.5],[74,30.5],[74,33.5],[73,34.5],[58,34.5],[52.5,33],[52.5,2],[10,2]],undefined,'z',48);
  for(let i=0;i<5;i++) {
    const z=-22+i*9.6;
    turn(drum,M.castAlu,[[58,z],[66,z+1.2],[66,z+3.4],[58,z+5]],undefined,'z',40);
  }
  for(let i=0;i<18;i++) for(const s of sides) disc(drum,M.darkSteel,...polar(68,i*20+10,s*34.6).slice(0,2),s*34.4,2.6,.8,8);
  const brake=(key,name,z,desc,parent=axle)=>part(id+'_'+key,title+' '+name,'brakes',[sign*420,-45,z],desc,parent);
  const shoes=brake('brake_shoes','brake shoes',155,'Cam-operated pair. Estimated 25 mm lining width.');
  for(const s of sides) {
    const arcs=[];
    for(let i=-8;i<=8;i++) arcs.push(polar(51.7,i*10+(s<0?180:0)).slice(0,2));
    for(let i=8;i>=-8;i--) arcs.push(polar(40,i*10+(s<0?180:0)).slice(0,2));
    plate(shoes,M.frictionPlate,arcs,17,25,.6,0);
    rod(shoes,M.frictionPlate,[-24,s*38,19],[24,s*38,19],2);
  }
  const cover=brake('brake_plate','brake plate',244,'Domed backing plate with the cam bearing and cable anchor.');
  turn(cover,M.aluminum,[[8,32],[55,33.5],[56,36],[54,38.5],[46,41.5],[24,46],[17,50],[8,50]],undefined,'z',44);
  // Cam centre and lever as seen on each side of the leaflet bike.
  const [cx,cy]=front?[46,10]:[-40,-34], reach=front?[16,-47]:[-28,38];
  disc(cover,M.castAlu,cx*.95,cy*.95,45,11,16);
  const anchor=front?[-22,-42]:[-14,46];
  box(cover,M.castAlu,[...anchor,44],[26,10,16],2,front?-16:38);
  rod(cover,M.zincBolt,[anchor[0]-14,anchor[1]+(front?4:-6),50],[anchor[0]+16,anchor[1]+(front?-4:12),50],3.6,8);
  const cam=node(id+'BrakeCam',axle,[cx,cy,55]);
  const arm=brake('brake_arm','actuating arm',335,'Cable turns the cam to spread the shoes.',cam);
  const len=Math.hypot(...reach), lever=group(arm,[0,0,0],Math.atan2(reach[1],reach[0])/rad+90);
  plate(lever,M.zincBolt,[[-9,9],[9,9],[6.5,-len+4],[5.5,-len-7],[-5.5,-len-7],[-6.5,-len+4]],0,4,.8,5);
  bolt(lever,0,0,3,6);
  disc(lever,M.zincBolt,0,-len,0,4.6,14,12);
  // The outer cable stops at the slotted abutment on the plate.
  const stop=(x,y)=>[(front?1180:0)+x,285+y,50];
  K[id+'Brake']={cam,reach,anchor:[stop(anchor[0]-14,anchor[1]+(front?4:-6)),stop(anchor[0]+16,anchor[1]+(front?-4:12))],home:[(front?1180:0)+cx,285+cy]};
  ticks.push(s=>{cam.rotation.z=-(front?s.frontBrake:s.rearBrake)*.18});
  const pin=part(id+'_axle',title+' axle & nuts','hardware',[420*sign,-45,-315],'Through axle with outer hex nuts and spacers.',axle);
  disc(pin,M.steel,0,0,0,6,front?176:200);
  for(const s of sides) {
    disc(pin,M.steel,0,0,(front?53:55)*s,11,front?16:28);
    if(front) bolt(pin,0,0,82*s,9.5,M.steel);
    else {
      // Chain adjuster snails and domed axle nuts.
      const snail=[];
      for(let i=0;i<=20;i++) snail.push(polar(14+i*.5,i*17+150).slice(0,2));
      plate(pin,M.zincBolt,snail,s*90,3,.6,0);
      bolt(pin,0,0,92.5*s,9.5,M.steel);
    }
  }
}

function finalDrive({model,part,node,ticks,red,arm}) {
  const r=model.rig;
  const frontCenter=outputShaft.map(n=>n/1000), rearCenter=[0,.285], [px,py]=pivotAt.map(n=>n/1000);
  r.frontSprocket=node('frontSprocket',model.root,[...outputShaft,0]);
  r.rearSprocket=r.rearWheel;
  for(const front of [true,false]) {
    const teeth=front?12:34;
    const sprocket=part(front?'front_sprocket':'rear_sprocket',front?'Countershaft sprocket':'Rear sprocket',
      'drivetrain',[front?0:-420,-45,-245],teeth+' teeth, estimated early gearing from APN 4.',front?r.frontSprocket:r.rearWheel,'Steel');
    if(front) {
      const cog=P.sprocket({teeth,material:M.steel,pitch:.0127,roller:.00775,thickness:.0045,bore:.015});
      put(sprocket,cog,[0,0,-53]).scale.setScalar(1000);
    } else {
      // PC6 group 15: four long slots, a round retaining plate and four bolts.
      const {outline}=P.sprocketOutline(teeth,12.7,7.75,3), slots=[];
      for(let i=0;i<4;i++) {
        const a=(i*90+45)*rad, c=[49*Math.cos(a),49*Math.sin(a)], t=[-15*Math.sin(a),15*Math.cos(a)];
        slots.push({slot:[c[0]-t[0],c[1]-t[1],c[0]+t[0],c[1]+t[1]],r:5.5});
      }
      plate(sprocket,M.zincBolt,outline,-53,4.5,.7,0,[{x:0,y:0,r:22,n:28},...slots]);
      turn(sprocket,M.zincBolt,[[12,-58],[33,-58],[34,-57],[34,-55.4],[12,-55.4]]);
      disc(sprocket,M.castAlu,0,0,-46,44,9);
      for(let i=0;i<4;i++) bolt(sprocket,...polar(28,i*90,-59),4.6,M.steel);
    }
  }
  const chain=P.chain({pitch:.0127,roller:.00775,innerWidth:.00476,frontCenter,rearCenter,frontTeeth:12,rearTeeth:34,side:-.053,outerMaterial:M.darkSteel});
  model.addPart({id:'drive_chain',name:'Roller chain',group:'drivetrain',object:chain,explode:[-.1,-.05,-.42],
    info:{desc:'Half-inch pitch. The lower run follows the rear axle through suspension travel.',material:'Steel'}});
  const guard=part('chain_guard','Chain case','drivetrain',[-130,60,-310],'Deep pressed panel over the upper chain run and the left swingarm.',arm,'Painted steel','219.114');
  plate(guard,red,[[-64,349],[-38,368],[150,369],[300,366],[360,362],[369,316],[366,262],[344,254],[210,254],[82,256],[62,272],[30,276],[8,300],[-26,322]],-85.2,3,1,[3,8,60,40,5,30,12,16,40,5,5,8,10,8]);
  for(const [a,b] of [[[-38,366.5],[356,361.5]],[[86,257],[338,255.5]]]) rod(guard,red,[a[0],a[1],-85.2],[b[0],b[1],-85.2],2.4,8);
  box(guard,red,[144,366.5,-76],[360,2.4,20],0,-.4);
  // Three pressed beads, the lower pair closing around the pivot screw.
  tube(guard,red,[[338,342,-85.4],[250,337,-85.6],[60,331,-85.2]],2.6,6);
  tube(guard,red,[[160,322,-85],[300,326,-85.4],[344,323,-85.4],[360,303,-85.4],[348,281,-85.4],[300,279,-85.4],[90,281,-85]],2.8,6);
  for(const [x,y] of [[343,331],[343,298]]) bolt(guard,x,y,-87.2,4.4);
  let lastA,lastY;
  ticks.push(s=>{
    if(lastA===s.rearWheelAngle && lastY===s.rearTravel) return;
    lastA=s.rearWheelAngle; lastY=s.rearTravel;
    const a=r.swingarm.rotation.z;
    rearCenter[0]=px-px*Math.cos(a)+(py-.285)*Math.sin(a);
    rearCenter[1]=.285+lastY;
    chain.update(-lastA*chain.userData.rearPitchRadius,{rearCenter,frontCenter});
    r.frontSprocket.rotation.z=lastA*34/12;
  });
}

function rearSuspension({model,mount,part,ticks,red,node},K) {
  const r=model.rig,[px,py]=pivotAt;
  const swing=mount('swingarm',[px,py,0]);
  r.swingarm=swing.pivotNode;
  K.arm=swing.rest;
  const steel=part('swingarm','Pressed swingarm','rear',[-170,-160,0],'Twin box-section arms joined by a pivot tube.',K.arm,'Painted steel','219.642');
  disc(steel,red,px,py,0,19,144);
  const spindle=part('swingarm_pivot_shaft','Swingarm pivot','hardware',[0,0,320],'Cross shaft through frame and arm.');
  disc(spindle,M.steel,px,py,0,8,180);
  // Damper eye positions in side view.
  const top=[200,626],low=[100,280],dx0=low[0]-px,dy0=low[1]-py;
  for(const s of sides) {
    plate(steel,red,[[-17,256],[-19,303],[60,309],[338,327],[362,320],[372,298],[360,276],[338,270],[60,257]],s*77,13,3.4,[7,8,60,30,14,14,14,30,60]);
    // Pressing lips leave a shallow channel down the arm. The chain case
    // lies flat against the left one and hides it.
    if(s>0) for(const y of [-1,1]) rod(steel,red,[-10,280+y*19,s*83],[320,299+y*20,s*83],2.6,8);
    disc(steel,red,px,py,s>0?83:-82,23,s>0?5:3,28);
    bolt(spindle,px,py,s*87,9);
    disc(steel,red,...low,s*87,12,12,20);
    const suffix=s===1?'right':'left';
    const eye=node('damper_'+suffix,model.root,[...top,s*103]);
    const sleeve=part('rear_shock_'+suffix,'Rear damper · '+suffix,'rear',[-85,75,s*260],
      'Enclosed spring and oil damper. 48 cm³ per unit.',eye,'Steel','219.190');
    rod(sleeve,M.blackSteel,[0,-10,0],[0,-26,0],12,20,18);
    turn(sleeve,M.blackSteel,[[0,-182],[16,-182],[18.4,-180],[19,-174],[19,-34],[17.8,-28],[14,-24],[0,-24]],undefined,'y',28);
    const lower=node('lower_'+suffix,eye);
    const piston=part('rear_shock_lower_'+suffix,'Damper lower · '+suffix,'rear',[-130,-100,s*260],'Telescoping lower body.',lower);
    turn(piston,M.aluminum,[[0,8],[9,8],[12.8,20],[13.5,24],[13.5,210],[0,210]],undefined,'y',24);
    for(const obj of [piston,sleeve]) {
      disc(obj,M.aluminum,0,0,0,12.5,22,20);
      disc(obj,M.rubber,0,0,0,9,23,16);
      bolt(obj,0,0,s*(obj===sleeve?19:13),8,M.aluminum);
    }
    ticks.push(()=>{
      const a=r.swingarm.rotation.z,c=Math.cos(a),q=Math.sin(a);
      const dx=px+dx0*c-dy0*q-top[0],dy=py+dx0*q+dy0*c-top[1];
      eye.rotation.z=Math.atan2(dx,-dy);
      lower.position.y=-Math.hypot(dx,dy)/1000;
    });
  }
}

function fork(K) {
  const {model,mount,part,red}=K,r=model.rig,rake=27*rad;
  const steering=mount('steer',[1265-725*Math.tan(rake),725,0],model.root,27);
  r.steer=steering.pivotNode;
  K.steering=steering.rest;
  r.forkSlider=K.node('forkSlider',r.steer);
  K.slider=K.node('sliderRest',r.forkSlider);
  K.slider.position.copy(K.steering.position);
  K.slider.rotation.z=-rake;
  // Legs run 40 mm ahead of the steering axis. The axle leads them by 13 mm.
  const legX=y=>1165-(y-285)*Math.tan(rake), forkAt=(y,z)=>[legX(y),y,z];
  const neck=part('steering_head','Steering head','frame',[105,150,0],'Head tube with upper and lower bearing cups. Rake and trail estimated.');
  rod(neck,red,onAxis(650),onAxis(778),23,28);
  for(const [y,m] of [[641,M.zincBolt],[776,M.zincBolt]]) rod(neck,m,onAxis(y),onAxis(y+10),26,28);
  const yokePlane=new T.Matrix4().makeBasis(v(...steerFwd),v(0,0,1),v(...steerDir).negate());
  for(const top of [false,true]) {
    const y=top?794:631;
    const crown=part(top?'top_triple_clamp':'bottom_triple_clamp',top?'Top yoke':'Lower fork crown','front',[225,top?220:25,0],
      top?'Pressed upper crown. The fork caps, stem nut and handlebar risers bolt through it.':'Pressed crown clamps the fork legs and carries the mudguard.',K.steering);
    const flat=group(crown,onAxis(y));
    flat.quaternion.setFromRotationMatrix(yokePlane);
    plate(flat,red,P.roundedHull([[-2,0,top?22:30],[40,68,top?21:24],[40,-68,top?21:24]],null,8),0,top?9:12,2,0);
    for(const s of sides) {
      const f=group(crown,onAxis(y,40,s*68));
      f.rotation.z=rake;
      if(top) {
        rod(f,M.zincBolt,[0,4,0],[0,7,0],17,20);
        rod(f,M.zincBolt,[0,7,0],[0,16,0],12.5,6);
      } else {
        rod(f,red,[0,-9,0],[0,12,0],23.5,26);
        rod(f,M.zincBolt,[-26,2,s*8],[-26,2,s*-14],5,6);
      }
    }
    if(top) {
      const f=group(crown,onAxis(y));
      f.rotation.z=rake;
      rod(f,M.zincBolt,[0,4,0],[0,9,0],19,24);
      rod(f,M.zincBolt,[0,9,0],[0,18,0],16,6);
    }
  }
  for(const s of sides) {
    const z=s*68,key=s===1?'right':'left';
    const leg=part('fork_'+key,'Fork leg · '+key,'front',[235,130,s*170],'Painted shrouds over the telescoping tube. 40 cm³ oil per leg.',K.steering);
    const slider=part('fork_slider_'+key,'Lower leg · '+key,'front',[295,-95,s*215],'Lower tube with a split axle clamp. 60 mm travel.',K.slider);
    rod(leg,red,forkAt(655,z),forkAt(806,z),17.5,26);
    rod(leg,M.rubber,forkAt(803,z),forkAt(808,z),18.6,24);
    rod(leg,red,forkAt(508,z),forkAt(640,z),20.6,28);
    rod(leg,red,forkAt(504,z),forkAt(513,z),21.4,28);
    rod(leg,M.blackPlastic,forkAt(636,z),forkAt(642,z),22,24);
    rod(leg,M.blackPlastic,forkAt(503,z),forkAt(505,z),20,24);
    rod(slider,red,forkAt(308,z),forkAt(560,z),16.8,26);
    // Clamp forging steps forward to the axle.
    rod(slider,red,forkAt(318,z),forkAt(286,z),17.6,22,15.5);
    disc(slider,red,1180,285,z,17.5,26,26);
    plate(slider,red,[[1159,306],[1184,303],[1196,284],[1184,268],[1160,268],[1152,286]],z,22,3,8);
    box(slider,M.zincBolt,[1180,265,z],[2.4,14,22.6],0);
    bolt(slider,1163,276,z+s*12,4.6);
  }
}

export function chassis(K) {
  rearSuspension(K,K);
  fork(K);
  wheel(K,true,K.slider);
  wheel(K,false,K.arm);
  finalDrive(K);
}
