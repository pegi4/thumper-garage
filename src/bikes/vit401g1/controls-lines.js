import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { at, batch, V } from './layout.js';

const X = V(1,0), Z = V(0,0,1);
const tube = (points,r,material=M.rubber) => P.tube(points,r,{material,radial:8,segments:(points.length-1)*5});
const box = (w,h,d,r,material,x,y,z) => at(P.roundedBox(w,h,d,r,{material,segments:1}),x,y,z);
const cylinder = (profile,material) => P.lathe(profile,{segments:20,material});
const hex = (p,d) => at(P.bolt({d,len:.008,head:'flange'}),...p.toArray());

// A reusable tube in bike-root coordinates. Sampling by knot interval preserves
// bends at each guide, without recalculating arc length or allocating per frame.
function flexibleLine(points,radius) {
  const radial = 6, segments = (points.length-1)*4;
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve,segments,radius,radial);
  const pos = geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const normal = geo.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const centers = Array.from({length:segments+1},() => V(0,0));
  const frame = Array.from({length:radial+1},(_,j) => [Math.cos(j*2*Math.PI/radial),Math.sin(j*2*Math.PI/radial)]);
  const tangent = V(0,0), side = V(0,0), up = V(0,0), n = V(0,0);
  const mesh = new THREE.Mesh(geo,M.rubber);
  return {mesh,update() {
    for (let i=0;i<=segments;i++) curve.getPoint(i/segments,centers[i]);
    for (let i=0;i<=segments;i++) {
      tangent.copy(centers[Math.min(segments,i+1)]).sub(centers[Math.max(0,i-1)]).normalize();
      side.crossVectors(Math.abs(tangent.z)<.94 ? Z : X,tangent).normalize();
      up.crossVectors(tangent,side);
      for (let j=0;j<=radial;j++) {
        const k = i*(radial+1)+j, c = centers[i], [u,v] = frame[j];
        n.copy(side).multiplyScalar(-u).addScaledVector(up,v);
        normal.setXYZ(k,n.x,n.y,n.z);
        pos.setXYZ(k,c.x+radius*n.x,c.y+radius*n.y,c.z+radius*n.z);
      }
    }
    pos.needsUpdate = normal.needsUpdate = true;
    geo.computeBoundingSphere();
  }};
}

// The fiche identifies the four hydraulic circuits and the rubbers for the
// modulator bracket. Its mounting location is estimated under the tank.
function buildAbs({part}) {
  const ports = [V(.823,.674,-.036),V(.823,.674,-.012),V(.770,.674,.012),V(.770,.674,.036)];
  const abs = batch(
    box(.071,.040,.093,.003,M.blackCastAlu,.796,.650,0),
    box(.065,.027,.090,.004,M.blackPlastic,.796,.624,0),
    box(.025,.027,.045,.004,M.blackPlastic,.748,.635,0),
    at(cylinder([[0,-.013],[.017,-.013],[.018,-.009],[.018,.021],[.015,.026],[0,.026]],M.darkSteel),.788,.648,0),
    box(.083,.006,.114,.003,M.blackSteel,.794,.603,0),
    ...[-1,1].map(s => box(.021,.016,.018,.004,M.rubber,.788,.611,s*.050)),
    ...ports.map(p => {
      const plug = hex(p.clone().add(V(0,-.005)),.008);
      plug.rotation.x = -Math.PI/2;
      return plug;
    }),
  );
  part('abs_modulator','Four-port ABS pressure modulator','brakes',abs,[.06,.22,-.33],
    'Hydraulic block with four line fittings, pump motor, connector and rubber-isolated carrier.','Aluminium and plastic',.74);
  return ports;
}

function buildRearMaster({part}) {
  const lower = V(.408,.352,.165), upper = V(.377,.435,.148), port = V(.374,.450,.145);
  const pushrod = V(.412,.325,.174), length = lower.distanceTo(upper);
  const master = P.placeOnAxis(batch(
    cylinder([[0,0],[.010,0],[.012,.013],[.012,length-.013],[.010,length],[0,length]],M.blackCastAlu),
    cylinder([[0,-.011],[.007,-.011],[.008,0],[.009,.008],[.010,.012]],M.rubber),
    box(.024,.068,.011,.004,M.blackCastAlu,.002,.048,-.008),
    hex(V(.002,.026,.008),.006),hex(V(.002,.072,.008),.006),
  ),lower,upper);
  part('rear_master_cylinder','Rear master cylinder and pushrod','brakes',batch(master,
    tube([pushrod,lower],.0035,M.steel),box(.015,.016,.013,.003,M.darkSteel,...pushrod.toArray()),
    tube([upper,port],.006,M.darkSteel)),[.02,.13,.38],
  'Inclined rear brake pump, pushrod, dust boot and pedal clevis.','Aluminium and steel',.24);
  const reservoir = batch(
    at(cylinder([[0,0],[.012,0],[.017,.004],[.020,.021],[.020,.028],[0,.028]],plastic('#8b8a83')),.545,.508,.147),
    at(cylinder([[0,-.003],[.022,-.003],[.023,0],[.023,.012],[.021,.015],[0,.015]],M.blackPlastic),.545,.536,.147),
    tube([[.545,.511,.147],[.538,.490,.150],[.470,.474,.152],[.410,.450,.152],[.386,.420,.156]],.005),
    box(.022,.030,.020,.003,M.blackSteel,.534,.518,.129),
  );
  part('rear_brake_reservoir','Rear brake fluid reservoir','brakes',reservoir,[-.10,.23,.32],
    'Remote translucent reservoir feeds the rear master cylinder by gravity.','Plastic and rubber',.075);
  return port;
}

export function buildHydraulics(ctx,left,right) {
  const {b,part,steered} = ctx;
  const {steer,forkSlider,swingarm} = b.rig;
  const [frontIn,frontOut,rearIn,rearOut] = buildAbs(ctx);
  const masterOut = buildRearMaster(ctx);
  const rearInLine = tube([masterOut,V(.388,.480,.147),V(.500,.546,.111),
    V(.623,.614,.084),V(.725,.672,.043),rearIn],.0034);
  part('rear_master_hose','Rear pump to ABS hose','brakes',rearInLine,[-.16,.11,.31],
    'Hydraulic line leads from the rear master cylinder to the ABS inlet.','Reinforced rubber',.09);

  // Each mixed-frame line stores mutable guide points in root-local coordinates.
  const steerChanges = [], forkChanges = [], armChanges = [];
  const steerToRoot = new THREE.Matrix4(), slideToRoot = new THREE.Matrix4();
  const steeredPoint = (p,changes=steerChanges) => {
    const point = p.clone();
    changes.push(() => point.copy(p).applyMatrix4(steerToRoot));
    return point;
  };
  const slidingPoint = (p,track,index) => {
    const point = p.clone();
    track.push(() => point.copy(p).applyMatrix4(index));
    return point;
  };
  const frontFeed = flexibleLine([steeredPoint(right.perchPort),steeredPoint(V(1.112,.965,.151)),
    steeredPoint(V(1.094,.927,.132)),V(1.054,.791,.115),V(.988,.759,.078),
    V(.884,.699,.055),frontIn],.0035);
  part('front_master_hose','Front pump to ABS hose','brakes',frontFeed.mesh,[.20,.12,.33],
    'Flexible steering loop carries pressure from the front pump to the ABS inlet.','Reinforced rubber',.09);
  const clutch = flexibleLine([steeredPoint(left.perchPort),steeredPoint(V(1.085,.955,-.173)),
    steeredPoint(V(1.087,.934,-.089)),steeredPoint(V(1.104,.901,.046)),
    V(1.055,.801,.090),V(.978,.743,.108),V(.914,.673,.118),V(.832,.603,.137),
    V(.748,.517,.142),V(.721,.450,.121)],.0030);
  part('clutch_cable','Clutch release cable','controls',clutch.mesh,[.13,.14,-.27],
    'Bowden cable loops ahead of the steering head and ends at the right-side clutch release arm.','Steel and polymer',.11);

  const frontGuide = V(1.224,.761,-.124);
  const sliderGuide = ctx.frontCaliperLocal.clone().add(V(.084,.153,-.024));
  const sliderLead = ctx.frontCaliperLocal.clone().add(V(.019,.065,-.010));
  const frontSlack = V(1.234,.645,-.132);
  forkChanges.push(s => frontSlack.set(1.234+.16*(s.frontTravel ?? 0),.645+.40*(s.frontTravel ?? 0),-.132-.31*(s.frontTravel ?? 0)).applyMatrix4(steerToRoot));
  const frontHose = flexibleLine([frontOut,V(.900,.706,-.045),V(.972,.733,-.047),V(1.026,.752,-.058),
    steeredPoint(V(1.112,.787,-.131),forkChanges),steeredPoint(frontGuide,forkChanges),frontSlack,
    slidingPoint(sliderGuide,forkChanges,slideToRoot),slidingPoint(sliderLead,forkChanges,slideToRoot),
    slidingPoint(ctx.frontCaliperLocal,forkChanges,slideToRoot)],.0037);
  part('front_brake_hose','ABS to front caliper hose','brakes',frontHose.mesh,[.28,.07,-.38],
    'A slack loop below the lower yoke takes up fork travel before the hose reaches the left brake caliper.','Reinforced rubber',.12);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(.0066,.0023,6,16),M.blackPlastic);
  eye.rotation.x = Math.PI/2;
  eye.position.copy(frontGuide);
  part('front_brake_hose_guide','Lower yoke hose guide','brakes',batch(eye,
    tube([frontGuide,frontGuide.clone().add(V(-.033,.016,.022))],.0035,M.blackSteel)),[.20,.08,-.24],
  'Rubber eye locates the front caliper hose below the lower yoke.','Rubber and steel',.024,steered);

  const armGuide = slidingPoint(V(-.085,.064,.143),armChanges,swingarm.matrix);
  // Lead the rear segment inboard of the pillion hanger as the arm rises.
  const rearGuide = slidingPoint(V(-.325,.059,.119),armChanges,swingarm.matrix);
  const rearLead = slidingPoint(ctx.rearCaliperLocal.clone().add(V(.045,.018,0)),armChanges,swingarm.matrix);
  const rearHose = flexibleLine([rearOut,V(.726,.619,.099),V(.682,.529,.134),V(.622,.425,.148),
    V(.569,.442,.152),armGuide,rearGuide,rearLead,slidingPoint(ctx.rearCaliperLocal,armChanges,swingarm.matrix)],.0035);
  part('rear_brake_hose','ABS to rear caliper hose','brakes',rearHose.mesh,[-.25,.04,.37],
    'Frame-side pressure line loops at the swingarm pivot and clips to the right rail.','Reinforced rubber',.14);
  const clips = [
    box(.012,.026,.011,.003,M.blackPlastic,-.085,.054,.143),
    box(.012,.027,.014,.003,M.blackPlastic,-.325,.052,.120),
  ];
  part('rear_brake_hose_clips','Swingarm hose clips','brakes',batch(...clips),[-.25,.06,.24],
    'Moulded clips secure the caliper hose to the cast swingarm.','Plastic',.020,swingarm);

  let steering, travel, arm;
  return { update(s) {
    const steerAngle = s.steer ?? 0, stroke = s.frontTravel ?? 0;
    const steerMoved = steerAngle !== steering;
    const forkMoved = stroke !== travel;
    if (steerMoved) {
      steering = steerAngle;
      steer.updateMatrix();
      steered.updateMatrix();
      steerToRoot.multiplyMatrices(steer.matrix,steered.matrix);
      steerChanges.forEach(update => update());
      frontFeed.update();
      clutch.update();
    }
    if (steerMoved || forkMoved) {
      travel = stroke;
      forkSlider.updateMatrix();
      slideToRoot.multiplyMatrices(steer.matrix,forkSlider.matrix);
      forkChanges.forEach(update => update(s));
      frontHose.update();
    }
    if (swingarm.rotation.z !== arm) {
      arm = swingarm.rotation.z;
      swingarm.updateMatrix();
      armChanges.forEach(update => update());
      rearHose.update();
    }
  }};
}
