import { T,P,M,sides,v,rad,put,rod,disc,box,plate,bolt,tube,turn } from '../tomos_apn6/kit.js';

function lighting({part,steering,enamel}) {
  const support=part('headlight_brackets','Lamp brackets','front',[228,186,0],'Pressed lamp ears clamped to the fork.',steering);
  for(const s of sides) {
    plate(support,enamel,[[837,771],[926,782],[937,747],[851,735]],s*62,6,2,12);
    bolt(support,921,756,s*66,9);
  }
  const lamp=part('headlight','Round headlamp','electrical',[429,186,0],'Ribbed glass and bright bezel on a black shell.',steering);
  const lens=new T.MeshStandardMaterial({color:0xe6e1d3,roughness:.18,metalness:.5,emissive:0x282620});
  turn(lamp,M.blackPlastic,[[0,-88],[26,-87],[50,-66],[61,-31],[61,-8],[0,-8]],[954,756,0],'x');
  turn(lamp,M.polishedAlu,[[49,-17],[61,-17],[63,-9],[62,1],[57,6],[51,6]],[954,756,0],'x',44);
  turn(lamp,lens,[[0,-9],[55,-9],[54,3],[48,6],[32,10],[0,13]],[954,756,0],'x',40);
  for(let i=-9;i<=9;i++) {
    const z=i*5,h=Math.sqrt(51*51-z*z);
    tube(lamp,lens,[[959,756-h,z],[967-z*z*.0028,756,z],[959,756+h,z]],1,6);
  }
  const horn=part('horn','Electric horn','electrical',[389,32,0],'Small diaphragm horn below the headlight.',steering);
  rod(horn,M.blackSteel,[903,662,0],[951,662,0],32,20);
  for(let i=-2;i<=2;i++) box(horn,M.blackSteel,[952,662+i*9,0],[3,3,44],1);
  const tail=part('tail_light','Rear lamp','electrical',[-421,90,0],'Rectangular wraparound lens on a mudguard bracket.');
  plate(tail,enamel,[[-315,353],[-268,524],[-174,524],[-227,479],[-269,425]],0,83,4,8);
  box(tail,enamel,[-249,507,0],[46,75,105],11,-15);
  const red=new T.MeshStandardMaterial({color:0xda1220,roughness:.23,emissive:0x340000});
  box(tail,red,[-273,506,0],[32,81,106],9,-9);
  for(let j=-5;j<=5;j++) box(tail,red,[-289+j,508+j*5.7,0],[6,2,89],.6,10);
}

function bars({model,steering,node,part,ticks}) {
  const handle=part('handlebar','High-rise handlebar','controls',[102,328,0],'Cross-braced steel bar with swept ends.',steering,'Chromed steel');
  const half=s=>[[801,821,s*71],[757,1080,s*131],[741,1080,s*195],[695,1080,s*310]];
  put(handle,P.bentTube([...half(-1).reverse(),...half(1)],11,{bendRadius:46,material:M.polishedAlu,radial:18}));
  disc(handle,M.polishedAlu,767,1020,0,6,234);
  for(const s of sides) {
    box(handle,M.polishedAlu,[801,805,s*41],[41,52,24],7,25);
    rod(handle,M.polishedAlu,[801,821,s*41],[801,834,s*41],6,6);
    const right=s>0,side=right?'right':'left';
    const mount=node('grip_'+side+'Pivot',steering,[741,1080,s*195]);
    mount.rotation.y=-s*Math.atan(.4);
    const axle=node('grip_'+side+'Axis',mount);
    if(right) model.rig.throttleGrip=axle;
    const grip=part('grip_'+side,right?'Twist grip':'Left grip','controls',[26,271,260*s],
      right?'Cable-operated twist throttle.':'Ribbed rubber grip.',axle);
    disc(grip,M.rubber,0,0,s*62,15,125);
    disc(grip,M.rubber,0,0,s*3,21,5);
    for(let i=0;i<8;i++) disc(grip,M.rubber,0,0,s*(9+16*i),16,2,18);
    for(let i=0;i<8;i++) {
      const a=i*45*rad;
      rod(grip,M.rubber,[15*Math.cos(a),15*Math.sin(a),s*10],[15*Math.cos(a),15*Math.sin(a),s*118],1.3,6);
    }
    const housing=part(right?'throttle_housing':'switchgear_left',right?'Throttle housing':'Light & horn switch','controls',[75,229,s*154],
      right?'Barrel adjuster and cable exit.':'Light selector, horn and stop buttons.',steering);
    box(housing,M.blackPlastic,[750,1080,s*177],[41,37,35],7);
    if(!right) {
      box(housing,M.wireRed,[730,1085,s*178],[6,9,13]);
      box(housing,M.zincBolt,[750,1100,s*176],[10,9,17]);
    }
    const pivot=node(side+'Lever',steering,[771,1074,s*173]);
    const lever=part(right?'front_brake_lever':'rear_brake_lever',right?'Front brake lever':'Rear brake lever','controls',[215,300,s*216],
      'Bowden cable to the '+(right?'front':'rear')+' drum.',pivot);
    tube(lever,M.blackSteel,[[0,0,0],[18,-3,s*27],[14,-6,s*66],[-8,-10,s*124]],5.6,12);
    put(lever,new T.Mesh(new T.SphereGeometry(9,12,8),M.blackSteel),[-8,-10,s*124]);
    rod(lever,M.blackSteel,[0,-11,0],[0,12,0],9);
    ticks.push(state=>{
      pivot.rotation.y=-s*(right?state.frontBrake:state.rearBrake)*.26;
      if(right) axle.rotation.z=state.throttle*.98;
    });
  }
}

// Blend steering and travel in bike space. Keep the three outer sheaths
// on their respective drums and adjusters without rebuilding tubes.
function cable({part,model,ticks},id,name,path,front=false,rear=false) {
  const sheath=part(id,name,'controls',[142,105,126],name+' with flexible outer sheath.');
  const mesh=tube(sheath,M.wire,path,2.7);
  const rest=mesh.geometry.attributes.position.array.slice();
  const axis=v(-Math.sin(25*rad),Math.cos(25*rad),0);
  const point=v(),arm=v(.35,.275,0),tip=v(),steer=model.rig.steer.position;
  const smooth=T.MathUtils.smoothstep;
  let previous,travel,brake;
  ticks.push(s=>{
    const distance=front?s.frontTravel:rear?s.rearTravel:0;
    const pull=front?-s.frontBrake:rear?s.rearBrake:0;
    if(previous===s.steer && travel===distance && brake===pull) return;
    previous=s.steer; travel=distance; brake=pull;
    const geom=model.partById.get(id).object.children[0].geometry;
    const pos=geom.attributes.position;
    tip.set(.045*Math.sin(pull*.18),.045*(1-Math.cos(pull*.18)),0);
    for(let i=0;i<pos.count;i++) {
      point.fromArray(rest,i*3).multiplyScalar(.001);
      const y=point.y;
      if(front || rear) point.addScaledVector(tip,1-smooth(y,.225,.32));
      if(front) point.addScaledVector(axis,distance*(1-smooth(y,.41,.62)));
      if(rear) {
        const blend=1-smooth(point.x,.06,.33);
        point.sub(arm).applyAxisAngle(vZ,model.rig.swingarm.rotation.z*blend).add(arm);
      }
      point.sub(steer).applyAxisAngle(axis,s.steer*(front?1:smooth(y,.48,.80))).add(steer);
      pos.setXYZ(i,point.x,point.y,point.z);
    }
    pos.needsUpdate=true;
    geom.computeBoundingSphere();
  });
}
const vZ=v(0,0,1);

export function cockpit(K) {
  lighting(K);
  bars(K);
  cable(K,'front_brake_cable','Front brake cable',[[771,1074,173],[854,1062,130],[875,883,54],
    [907,776,79],[939,575,83],[1039,403,85],[1119,283,66],[1112,214,50]],true);
  cable(K,'rear_brake_cable','Rear brake cable',[[771,1074,-173],[884,1039,-124],[876,868,-37],
    [865,648,-47],[743,506,-72],[545,414,-54],[376,355,55],[201,299,57],[32,214,50]],false,true);
  cable(K,'throttle_cable','Throttle cable',[[760,1080,171],[833,997,78],[845,802,39],
    [871,601,49],[722,484,64],[534,419,43],[511,393,45]]);
}
