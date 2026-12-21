import { T,P,M,sides,v,put,rod,disc,box,plate,bolt,tube,turn } from './kit.js';

function lamp({part,steering,red}) {
  const support=part('headlight_brackets','Lamp brackets','front',[228,186,0],'Pressed lamp ears clamped to the fork.',steering);
  for(const s of sides) {
    plate(support,red,[[928,751],[1003,812],[1022,779],[949,707]],s*62,6,2,12);
    bolt(support,1002,791,s*66,9);
  }
  const lamp=part('headlight','Round headlamp','electrical',[429,186,0],'105 mm round lamp in a black bowl with polished bezel.',steering,'Glass and steel','6 V · 15 W');
  // Ribbed lens uses a single opaque material to avoid a transmission pass on phones.
  const glass=new T.MeshStandardMaterial({color:0xe6e1d3,roughness:.18,metalness:.5,emissive:0x282620});
  turn(lamp,M.blackPlastic,[[0,-88],[26,-87],[50,-66],[57,-31],[57,-8],[0,-8]],[1047,791,0],'x');
  turn(lamp,M.polishedAlu,[[49,-14],[59,-14],[61,-9],[60,1],[55,6],[51,6]],[1047,791,0],'x',44);
  turn(lamp,glass,[[0,-9],[54,-9],[53,3],[48,6],[32,10],[0,13]],[1047,791,0],'x',40);
  for(let i=-9;i<=9;i++) {
    const z=i*5,h=Math.sqrt(51*51-z*z);
    tube(lamp,glass,[[1052,791-h,z],[1060-z*z*.0028,791,z],[1052,791+h,z]],1,6);
  }
  const horn=part('horn','Electric horn','electrical',[389,32,0],'Small diaphragm horn below the headlight.',steering);
  rod(horn,M.blackSteel,[965,690,0],[1014,690,0],32,20);
  for(let i=-2;i<=2;i++) box(horn,M.steel,[1015,690+i*9,0],[3,3,48],1);
}

function cockpit(K) {
  const {model,steering,node,part,ticks}=K;
  const bars=part('handlebar','High-rise handlebar','controls',[102,328,0],'One-piece swept chrome bar with two split clamps.',steering,'Chromed steel','214.810');
  const half=s=>[[873,813,s*65],[799,978,s*129],[750,985,s*179],[699,985,s*305]];
  put(bars,P.bentTube([...half(-1).reverse(),...half(1)],11,{bendRadius:46,material:M.polishedAlu,radial:14}));
  for(const s of sides) {
    box(bars,M.polishedAlu,[878,804,s*41],[41,47,24],7,27);
    rod(bars,M.polishedAlu,[880,821,s*41],[880,834,s*41],6,6);
    const right=s>0,side=right?'right':'left';
    const mount=node('grip_'+side+'Pivot',steering,[744,985,s*194]);
    mount.rotation.y=-s*.384;
    const axle=node('grip_'+side+'Axis',mount);
    if(right) model.rig.throttleGrip=axle;
    const grip=part('grip_'+side,right?'Twist grip':'Left grip','controls',[26,271,260*s],
      right?'Cable-operated twist throttle.':'Ribbed rubber grip.',axle);
    disc(grip,M.rubber,0,0,s*60,15,118);
    disc(grip,M.rubber,0,0,s*3,21,5);
    for(let i=0;i<19;i++) disc(grip,M.rubber,0,0,s*(10+5.7*i),16,2,16);
    const housing=part(right?'throttle_housing':'switchgear_left',right?'Throttle housing':'Light & horn switch','controls',[75,229,s*154],
      right?'Barrel adjuster and cable exit.':'Light selector, horn and stop buttons.',steering);
    box(housing,M.blackPlastic,[755,984,s*177],[39,37,35],7);
    if(!right) {
      box(housing,M.wireRed,[735,989,s*178],[6,9,13]);
      box(housing,M.zincBolt,[754,1005,s*176],[10,9,17]);
    }
    const pivot=node(side+'Lever',steering,[773,979,s*173]);
    const lever=part(right?'front_brake_lever':'clutch_lever',right?'Hand brake lever':'Clutch lever','controls',[215,300,s*216],
      right?'Pulls a cable to the front drum.':'Disengages the wet clutch.',pivot);
    tube(lever,M.polishedAlu,[[0,0,0],[18,-3,s*27],[14,-6,s*66],[-8,-10,s*124]],5.6,12);
    put(lever,new T.Mesh(new T.SphereGeometry(9,12,8),M.polishedAlu),[-8,-10,s*124]);
    rod(lever,M.polishedAlu,[0,-11,0],[0,12,0],9);
    ticks.push(state=>{
      pivot.rotation.y=-s*(right?state.frontBrake:state.clutch)*.26;
      if(right) axle.rotation.z=state.throttle*.98;
    });
  }
}

// Bake a rest cable only once. Deform its vertices on input changes, tracking
// the moving endpoint exactly and easing to zero at the fixed guide.
function cable(K,id,name,points,parent,transform,weight) {
  const mesh=tube(K.part(id,name,'controls',[142,105,126],name+' with flexible outer sheath.',parent),M.wire,points,2.7);
  const position=mesh.geometry.attributes.position;
  const rest=position.array.slice(), blend=new Float32Array(position.count), point=v();
  for(let i=0;i<blend.length;i++) blend[i]=weight(point.fromBufferAttribute(position,i));
  // Compiled parts own the merged metre-space geometry.
  let previous, previousBrake;
  K.ticks.push(state=>{
    const change=transform(state);
    if(change===previous && (parent!==K.steering || previousBrake===state.frontBrake)) return;
    previousBrake=state.frontBrake;
    previous=change;
    const geom=K.model.partById.get(id).object.children[0].geometry;
    const pos=geom.attributes.position;
    for(let i=0;i<pos.count;i++) {
      point.fromArray(rest,i*3);
      if(parent===K.steering) {
        const cam=-state.frontBrake*.18;
        const tip=1-T.MathUtils.smoothstep(point.y,240,290);
        point.x+=axis.x*blend[i]*change*1000+49*Math.sin(cam)*tip;
        point.y+=axis.y*blend[i]*change*1000+49*(1-Math.cos(cam))*tip;
      } else {
        const pivot=K.model.rig.steer.position;
        point.multiplyScalar(.001).sub(pivot).applyAxisAngle(axis,change*blend[i]).add(pivot).multiplyScalar(1000);
      }
      pos.setXYZ(i,point.x*.001,point.y*.001,point.z*.001);
    }
    pos.needsUpdate=true;
    geom.computeBoundingSphere();
  });
}
const axis=v(-Math.sin(27*Math.PI/180),Math.cos(27*Math.PI/180),0);
function cables(K) {
  const reach=p=>T.MathUtils.smoothstep(p.y,639,855);
  cable(K,'throttle_cables','Throttle cable',[[756,975,172],[829,954,171],[927,869,112],[945,778,87],[855,659,91],[709,545,73],[599,475,48],[592,435,26]],K.model.root,s=>s.steer,reach);
  cable(K,'clutch_cable','Clutch cable',[[773,979,-173],[831,928,-166],[933,841,-100],[934,757,-82],[854,640,-95],[728,533,-77],[603,438,-66],[555,379,-57]],K.model.root,s=>s.steer,reach);
  cable(K,'front_brake_cable','Front brake cable',[[773,979,173],[867,917,155],[985,843,106],[1029,661,91],[1042,446,86],[1116,286,87],[1216,236,55]],K.steering,s=>s.frontTravel,p=>1-T.MathUtils.smoothstep(p.y,301,710));
}

function footControls({model,node,part,ticks,red,brakeCam,arm}) {
  const pegs=part('footpegs','Rider footrests','controls',[-45,-156,141],'Rubber sleeves on a steel crossbar.');
  rod(pegs,red,[478,221,-201],[478,221,201],9);
  for(const s of sides) {
    disc(pegs,M.rubber,478,221,s*162,17,89);
    for(let i=0;i<13;i++) disc(pegs,M.rubber,478,221,s*(123+6*i),18,2,16);
  }
  const kick=model.rig.kickLever=node('kickLever',model.root,[440,314,-114]);
  const lever=part('kickstart_lever','Kickstarter','controls',[-64,58,-391],'Folding kick lever. Side estimated from a surviving example.',kick);
  tube(lever,M.stainless,[[0,0,15],[0,19,-7],[-13,120,-26],[-23,126,-77]],7);
  disc(lever,M.stainless,0,0,14,9,38);
  disc(lever,M.rubber,-19,125,-56,11,53);
  const selector=node('selector',model.root,[477,251,-121]);
  const shift=part('shift_lever','Gear lever','controls',[0,-88,-296],'Foot shift. Left placement estimated from the APN 4.',selector);
  disc(shift,M.stainless,0,0,35,7,48);
  tube(shift,M.stainless,[[0,0,24],[20,-8,-6],[106,0,-13]],6);
  disc(shift,M.rubber,106,0,-32,11,50);
  const pedal=node('pedal',model.root,[400,264,83]);
  const rear=part('rear_brake_pedal','Rear brake pedal','controls',[46,-78,317],'Right pedal operates the rear drum via a pull rod.',pedal);
  tube(rear,M.steel,[[0,0,0],[24,-80,2],[60,-88,59],[146,-83,76],[168,-31,79]],6);
  box(rear,M.steel,[168,-31,79],[31,8,47]);
  // Track the two rotating eyes. Use bike space even while the ride scene leans.
  const linkage=node('brakeLink',model.root);
  // The rod is authored along +X and scaled to the current eye separation.
  const linkPart=part('rear_brake_link','Rear brake linkage','brakes',[-115,-115,201],'Clevis and rigid pull rod.',linkage);
  rod(linkPart,M.steel,[0,0,0],[370,0,0],2.2,8);
  disc(linkPart,M.steel,0,0,0,5,9);
  disc(linkPart,M.steel,370,0,0,5,9);
  const support=part('stand_bracket','Centre stand & footrest mount','frame',[-32,-84,-164],
    'Pressed brackets carry the centre stand pivot and footrest crossbar.');
  disc(support,red,372,223,0,10,110);
  for(const s of sides) {
    plate(support,red,[[355,281],[403,294],[390,214],[359,210]],s*34,6,1,7);
    bolt(support,372,223,s*54,8);
    plate(support,M.steel,[[436,264],[501,264],[493,211],[459,211]],s*34,6,1,8);
  }
  const stand=node('stand',model.root,[372,223,0]);
  const legs=part('center_stand','Centre stand','frame',[-203,-166,-70],'Twin-leg parking stand with lateral foot tang.',stand);
  for(const s of sides) {
    rod(legs,red,[0,0,s*45],[-217,-51,s*76],8);
    box(legs,red,[-216,-51,s*76],[7,34,32]);
  }
  disc(legs,red,-133,-31,0,7,125);
  disc(legs,red,-185,-44,-103,6,77);
  const endpoint=v(),xAxis=v(1),zAxis=v(0,0,1);
  rod(rear,M.steel,[0,0,0],[0,-44,-28],5);
  ticks.push(s=>{
    kick.rotation.z=s.kick*1.94;
    pedal.rotation.z=-s.rearBrake*.17;
    stand.rotation.z=s.sidestand*1.34;
    linkage.position.set(0,-.049,0).applyQuaternion(brakeCam.quaternion)
      .add(brakeCam.position).add(brakeCam.parent.position)
      .add(arm.position)
      .applyQuaternion(model.rig.swingarm.quaternion).add(model.rig.swingarm.position);
    endpoint.set(0,-.044,-.028).applyAxisAngle(zAxis,pedal.rotation.z).add(pedal.position).sub(linkage.position);
    linkage.scale.x=endpoint.length()/.370;
    linkage.quaternion.setFromUnitVectors(xAxis,endpoint.normalize());
  });
}
export function controls(K) {
  lamp(K);
  cockpit(K);
  cables(K);
  footControls(K);
}
