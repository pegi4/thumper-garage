import { T,P,M,sides,v,rad,put,rod,disc,box,plate,bolt,tube,turn } from '../tomos_apn6/kit.js';

function lighting({part,steering,enamel}) {
  const support=part('headlight_brackets','Lamp brackets','front',[228,186,0],'Pressed lamp ears clamped to the fork.',steering);
  for(const s of sides) {
    plate(support,enamel,[[827,790],[936,802],[950,765],[841,752]],s*62,6,2,12);
    bolt(support,935,779,s*66,5);
  }
  const lamp=part('headlight','Round headlamp','electrical',[429,186,0],'Ribbed glass and bright bezel on a black shell.',steering);
  const lens=new T.MeshStandardMaterial({color:0xe6e1d3,roughness:.18,metalness:.5,emissive:0x282620});
  turn(lamp,M.blackPlastic,[[0,-88],[26,-87],[50,-66],[61,-31],[61,-8],[0,-8]],[966,776,0],'x');
  turn(lamp,M.polishedAlu,[[49,-17],[61,-17],[63,-9],[62,1],[57,6],[51,6]],[966,776,0],'x',44);
  turn(lamp,lens,[[0,-9],[55,-9],[54,3],[48,6],[32,10],[0,13]],[966,776,0],'x',40);
  for(let i=-9;i<=9;i++) {
    const z=i*5,h=Math.sqrt(51*51-z*z);
    tube(lamp,lens,[[971,776-h,z],[979-z*z*.0028,776,z],[971,776+h,z]],1,6);
  }
  const horn=part('horn','Electric horn','electrical',[389,32,0],'Small diaphragm horn below the headlight.',steering);
  rod(horn,M.blackSteel,[874,664,0],[902,664,0],31,24);
  for(let i=-2;i<=2;i++) box(horn,M.blackSteel,[903,664+i*9,0],[3,3,44],1);
  plate(horn,M.blackSteel,[[862,632],[880,636],[884,664],[872,664]],0,18,1,2);
  const tail=part('tail_light','Rear lamp','electrical',[-421,90,0],'Rectangular wraparound lens on a mudguard bracket.');
  plate(tail,enamel,[[-203,528],[-262,424],[-279,446],[-273,498],[-262,510],[-262,612],[-228,612],[-203,585]],0,83,4,8);
  box(tail,enamel,[-251,559,0],[26,112,96],6);
  const red=new T.MeshStandardMaterial({color:0xda1220,roughness:.23,emissive:0x340000});
  const amber=new T.MeshStandardMaterial({color:0xe85a10,roughness:.23,emissive:0x2c0c00});
  // Red stop lamp slopes back over the amber lower half.
  plate(tail,red,[[-264,613],[-272,613],[-292,564],[-292,558],[-264,558]],0,92,2,2);
  plate(tail,amber,[[-264,556],[-292,556],[-291,505],[-264,503]],0,92,2,2);
  for(let j=0;j<8;j++) box(tail,amber,[-292.5,510+j*6,0],[2,2,82],0);
}

function bars({model,steering,node,part,ticks}) {
  const handle=part('handlebar','High-rise handlebar','controls',[102,328,0],'Cross-braced steel bar with swept ends.',steering,'Chromed steel');
  // One tube: level through the clamps, raked uprights, grips swept back and
  // down. Read from the left photos: +-25 mm.
  const end=s=>v(625,1005,s*325),apex=s=>v(716,1066,s*150);
  const along=(s,distance)=>end(s).addScaledVector(end(s).sub(apex(s)).normalize(),distance-130);
  const half=s=>[[801,826,s*58],apex(s).toArray(),end(s).toArray()];
  put(handle,P.bentTube([...half(-1).reverse(),...half(1)],11,{bendRadius:46,material:M.polishedAlu,radial:18}));
  disc(handle,M.polishedAlu,743,990,0,6,238,16);
  for(const s of sides) {
    box(handle,M.blackSteel,[801,809,s*41],[41,52,24],7,25);
    rod(handle,M.polishedAlu,[801,832,s*41],[801,842,s*41],6,6);
    const right=s>0,side=right?'right':'left';
    const mount=node('grip_'+side+'Pivot',steering,along(s,0).toArray());
    const turned=mount.quaternion.setFromUnitVectors(vZ,end(s).sub(apex(s)).multiplyScalar(s).normalize());
    const axle=node('grip_'+side+'Axis',mount);
    if(right) model.rig.throttleGrip=axle;
    const grip=part('grip_'+side,right?'Twist grip':'Left grip','controls',[26,271,260*s],
      right?'Cable-operated twist throttle.':'Ribbed rubber grip.',axle);
    disc(grip,M.rubber,0,0,s*66,15,134);
    disc(grip,M.rubber,0,0,s*3,21,5);
    for(let i=0;i<8;i++) disc(grip,M.rubber,0,0,s*(9+16*i),16,2,18);
    for(let i=0;i<8;i++) {
      const a=i*45*rad;
      rod(grip,M.rubber,[15*Math.cos(a),15*Math.sin(a),s*10],[15*Math.cos(a),15*Math.sin(a),s*118],1.3,6);
    }
    const housing=part(right?'throttle_housing':'switchgear_left',right?'Throttle housing':'Light & horn switch','controls',[75,229,s*154],
      right?'Barrel adjuster and cable exit.':'Light selector, horn and stop buttons.',steering);
    const clamp=new T.Group();
    put(housing,clamp,along(s,-20).toArray());
    clamp.quaternion.copy(turned);
    box(clamp,M.blackPlastic,[7,0,0],[43,36,33],7);
    if(!right) {
      box(clamp,M.wireRed,[-13,5,0],[6,9,13]);
      box(clamp,M.blackPlastic,[4,19,0],[10,9,17]);
    }
    const pivot=node(side+'Lever',steering,[721,1045,s*198]);
    const lever=part(right?'front_brake_lever':'rear_brake_lever',right?'Front brake lever':'Rear brake lever','controls',[215,300,s*216],
      'Bowden cable to the '+(right?'front':'rear')+' drum.',pivot);
    // The blade hangs steeply below the grip in both left photos: +-25 mm.
    // Set at the near edge of that, where a hand on the grip can pull it.
    const tip=[-12,-84,s*92];
    tube(lever,M.blackSteel,[[0,0,0],[13,-7,s*18],[11,-25,s*40],[0,-51,s*68],tip],5.6,12);
    put(lever,new T.Mesh(new T.SphereGeometry(8,12,8),M.blackSteel),tip);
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
  const mesh=put(sheath,P.tube(path,2.7,{segments:path.length*9,radial:6,material:M.wire}));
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
    // A technical drawing shows the cable at rest, whatever the bars are doing.
    const shown=model.partById.get(id).object.children[0];
    if(!s.steer && !distance && !pull && !shown.drawingGeometry) {
      shown.drawingGeometry=new T.BufferGeometry().copy(geom);
      geom.addEventListener('dispose',()=>shown.drawingGeometry.dispose());
    }
  });
}
const vZ=v(0,0,1);

export function cockpit(K) {
  lighting(K);
  bars(K);
  cable(K,'front_brake_cable','Front brake cable',[[721,1045,198],[772,1058,190],[824,1018,148],[862,918,98],
    [912,776,82],[939,575,83],[1039,403,85],[1119,283,66],[1112,214,50]],true);
  cable(K,'rear_brake_cable','Rear brake cable',[[721,1045,-198],[772,1056,-188],[826,1010,-142],[864,890,-68],[868,780,-38],
    [865,648,-47],[743,506,-72],[545,414,-54],[376,355,55],[201,299,57],[32,214,50]],false,true);
  cable(K,'throttle_cable','Throttle cable',[[708,1052,188],[794,1012,112],[848,860,46],[860,780,38],
    [871,601,49],[722,484,64],[534,419,43],[511,393,45]]);
}
