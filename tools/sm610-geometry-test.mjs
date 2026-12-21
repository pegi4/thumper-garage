// Run with node tools/sm610-geometry-test.mjs. No browser, downloads or snapshots.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Matrix4, Raycaster, Vector3 } from 'three';
import { bikeById } from '../src/bikes/registry.js';
import { PartStyler } from '../src/core/picking.js';
import { ENGINE_FRONT_MOUNT } from '../src/bikes/sm610/engine.js';
import { countTriangles, setDetail } from '../src/core/primitives.js';
import { makeLayout } from '../src/bikes/sm610/layout.js';
import { GearHighlight } from '../src/ui/dyno-highlight.js';
import { sm610, sm610ValveTimingDeg } from '../src/data/sm610.js';

const { default: bike } = await bikeById('sm610').load();
const near = (a,b,tolerance=1e-6) => assert.ok(Math.abs(a-b) < tolerance, a+' vs '+b);
const world = o => o.getWorldPosition(new Vector3());
const L = makeLayout();
const model = bike.build();
const { rig,geometry:g } = model;
const part = id => model.partById.get(id).object;
const bounds = id => new Box3().setFromObject(part(id),true);
model.pose();
model.root.updateMatrixWorld(true);
near(world(rig.frontWheel).x,1.485);
near(world(rig.rearWheel).x,0);
near(world(rig.frontWheel).y,.2999);
near(world(rig.rearWheel).y,.3059);
{
  const { x, y, seatZ } = ENGINE_FRONT_MOUNT;
  const ray = new Raycaster();
  for (const [side,sign] of [['left',-1],['right',1]]) {
    const caseHalf = part('crankcase_'+side);
    const boss = caseHalf.getObjectByName('frontMountSeat');
    const box = new Box3().setFromObject(boss,true);
    const center = box.getCenter(new Vector3());
    near(center.x,x);
    near(center.y,y);
    near(sign<0 ? box.min.z : box.max.z,sign*seatZ);

    // Through the aperture, the fastener is the only surface at the mount.
    ray.set(new Vector3(x,y,sign*.15),new Vector3(0,0,-sign));
    const bore = [part('frame'),caseHalf,part('clutch_cover'),part('stator_cover')];
    assert.ok(ray.intersectObjects(bore,true).every(hit => hit.distance>.15),side+' bolt bore');
    const fastener = ray.intersectObject(part('frame_fasteners'),true)[0];
    assert.ok(fastener,side+' through-bolt');
    assert.ok(sign*fastener.point.z>seatZ+.009);

    // Just off axis, the frame cheek and the engine seat share a contact plane.
    ray.set(new Vector3(x+.0105,y,sign*.15),new Vector3(0,0,-sign));
    const faces = ray.intersectObject(part('frame'),true);
    assert.ok(faces.length>=1,side+' cradle cheek');
    near(faces[0].point.z,sign*(seatZ+.009));
    near(ray.intersectObject(boss,true)[0].point.z,sign*seatZ);
  }
}
near(world(rig.steer).x+world(rig.steer).y*Math.tan(L.rake)-g.wheelbase,.07);
near(g.seat.y,.91);
near(g.footpeg.z,.17);
assert.ok(g.grip.z>.33 && g.grip.z<.39);
for (const id of ['front_tire','rear_tire']) near(bounds(id).min.y,0,.001);
for (const id of ['front_disc','muffler','drive_chain','rear_sprocket']) assert.ok(bounds(id).max.z<0,id);
assert.ok(bounds('rear_disc').min.z>0);
near(bounds('front_disc').getSize(new Vector3()).y,.32,.001);
near(bounds('rear_disc').getSize(new Vector3()).y,.22,.001);
near(part('muffler').localToWorld(part('muffler').userData.outlet.pos.clone()).distanceTo(g.exhaustOutlet),0);
assert.equal(part('drive_chain').userData.links,112);
assert.equal(part('cam_sprocket').userData.teeth,42);
assert.equal(part('crank_timing_gear').userData.teeth,21);
assert.equal(part('balancer_drive').userData.teeth,39);

const tdc = world(rig.piston);
model.pose({crankAngle:Math.PI});
near(tdc.distanceTo(world(rig.piston)),.0764);
const { mainshaft,countershaft,balancer,basketNode } = rig.extra.sm610Engine;
const gearAngle = gear => {
  const axis = gear.localToWorld(new Vector3(1,0,0)).sub(world(gear));
  return Math.atan2(axis.y,axis.x);
};
function meshed(first,second) {
  const delta = world(second).sub(world(first));
  near(delta.z,0);
  near(delta.length(),first.userData.pitchRadius+second.userData.pitchRadius);
  const line = Math.atan2(delta.y,delta.x);
  const toothPhase = (line-gearAngle(first))*first.userData.teeth +
    (line+Math.PI-gearAngle(second))*second.userData.teeth;
  near(Math.cos(toothPhase),-1);
}
const primary = part('clutch_basket').getObjectByName('primaryGear');
const balanceGear = part('balancer').children.find(mesh => mesh.userData.teeth === 39);
const camChain = part('cam_chain');
for (const [id,chainRadius] of [
  ['cam_sprocket',camChain.userData.frontPitchRadius],
  ['crank_timing_gear',camChain.userData.rearPitchRadius],
]) {
  const sprocket = part(id);
  const center = world(sprocket);
  near(center.z,world(camChain).z);
  near(chainRadius*camChain.scale.x,sprocket.userData.pitchRadius);
  let closest = Infinity;
  for (let i=0;i<100;i++) {
    const point = camChain.pointAt(i * camChain.userData.length / 100);
    closest = Math.min(closest,camChain.localToWorld(point).distanceTo(center));
  }
  near(closest,sprocket.userData.pitchRadius);
}
for (const [i,ratio] of [34/13,29/16,27/20,24/22,22/24,20/26].entries()) {
  const crankAngle = 3*ratio*75/32;
  model.pose({gear:i+1,crankAngle,rearWheelAngle:-1});
  near(rig.crank.rotation.z,-crankAngle);
  near(basketNode.rotation.z,crankAngle*32/75);
  near(mainshaft.rotation.z,basketNode.rotation.z);
  near(countershaft.rotation.z,-3);
  near(rig.frontSprocket.rotation.z,-3);
  near(rig.rearWheel.rotation.z,-1);
  near(mainshaft.rotation.z,3*ratio);
  near(rig.cams[0].rotation.z,-crankAngle/2);
  near(balancer.rotation.z,crankAngle);
  meshed(part('primary_gear'),primary);
  meshed(part('balancer_drive'),balanceGear);
  for (const { driving, driven } of rig.extra.sm610Engine.gearMeshes) meshed(driving,driven);
  const output = world(countershaft), sprocket = world(part('front_sprocket'));
  near(output.x,sprocket.x);
  near(output.y,sprocket.y);
  near(sprocket.z,world(part('rear_sprocket')).z);
}

const timing = sm610ValveTimingDeg;
const valveSets = [
  [rig.intakeValves,timing.ivo,timing.ivc,sm610.engine.valve_lift_in_mm/1000],
  [rig.exhaustValves,timing.evo,timing.evc,sm610.engine.valve_lift_ex_mm/1000],
];
const poseAt = deg => model.pose({crankAngle:deg*Math.PI/180});
const valveLift = valve => valve.position.distanceTo(valve.userData.base);
for (const [valves,open,close,peak] of valveSets) {
  assert.equal(valves.length,2);
  for (const [deg,lift] of [[0,0],[720,0],[open-26,0],[open,.001],[(open+close)/2,peak],[close,.001],[close+26,0]]) {
    poseAt(deg);
    for (const valve of valves) near(valveLift(valve),lift);
  }
  for (const [deg,opening] of [[open,true],[close,false]]) {
    poseAt(deg-1);
    assert.equal(valveLift(valves[0])<.001,opening);
    poseAt(deg+1);
    assert.equal(valveLift(valves[0])>.001,opening);
  }
}
poseAt(360);
assert.ok(valveSets.every(([valves]) => valves.every(valve => valveLift(valve)>.001)));

// Inspect the assembled spring, valve tip, rocker and lobe through both revolutions.
const lobes = part('camshaft').getObjectByName('lobes');
const ray = new Raycaster();
for (let deg=0;deg<=720;deg+=5) {
  poseAt(deg);
  lobes.updateWorldMatrix(true,false);
  for (const [i,[valves]] of valveSets.entries()) {
    const { rocker } = rig.extra.sm610Engine.rockers[i];
    const pad = world(rocker.getObjectByName('pad'));
    const cam = rig.cams[0].localToWorld(new Vector3(0,0,pad.z));
    const towardPad = pad.clone().sub(cam).normalize();
    ray.set(cam.addScaledVector(towardPad,.03),towardPad.negate());
    const hit = ray.intersectObject(lobes)[0];
    assert.ok(hit,`missing cam lobe at ${deg}°`);
    near(hit.point.distanceTo(pad),.004,.0015);
    const tips = rocker.children.filter(object => object.name==='adjuster').map(adjuster => {
      adjuster.geometry.computeBoundingBox();
      const { min } = adjuster.geometry.boundingBox;
      return adjuster.localToWorld(new Vector3(0,0,min.z));
    }).sort((a,b) => a.z-b.z);
    for (const [j,valve] of valves.entries()) {
      near(valve.localToWorld(new Vector3(0,.110,0)).distanceTo(tips[j]),0,.0021);
      const { spring } = rig.extra.sm610Engine.springs.find(item => item.valve===valve);
      near(world(spring.getObjectByName('retainer')).distanceTo(valve.localToWorld(new Vector3(0,.105,0))),0);
    }
  }
}

// Project a small grid of sightlines across each assembly. Only case, head and
// cover triangles can occlude the target, so the frame or bodywork cannot mask a leak.
const casing = [
  'crankcase_left','crankcase_right','crankcase_gasket','stator_cover','clutch_cover',
  'base_gasket','head_gasket','cylinder','cylinder_head','valve_cover','water_pump','cam_cover',
].map(part);
const enclosed = [
  ['gear_1_output',270,0],['gear_2_output',270,0],['decompressor',90,70],['decompressor',300,65],
  ['balancer',60,0],['starter_idler',150,70],['oil_pump',90,-35],
  ['valve_intake_left_spring',240,0],['valve_intake_right_spring',300,0],
  ['valve_exhaust_left_spring',90,0],['valve_exhaust_right_spring',90,0],
  ['cam_chain',0,0],['cam_chain_guides',300,35],['cam_sprocket',0,20],['crank_timing_gear',0,0],
];
for (const deg of [0,60,127.8,360,563.4]) {
  poseAt(deg);
  model.root.updateMatrixWorld(true);
  for (const [id,azimuth,elevation] of enclosed) {
    const box = bounds(id);
    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    let hitCount = 0;
    for (const offset of [-30,0,30]) {
      const az = (azimuth+offset)*Math.PI/180, el = elevation*Math.PI/180;
      const facing = new Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
      const right = new Vector3(0,1,0).cross(facing).normalize();
      const up = facing.clone().cross(right);
      const screenSpan = axis => Math.abs(axis.x)*size.x+Math.abs(axis.y)*size.y+Math.abs(axis.z)*size.z;
      const w = screenSpan(right)/8, h = screenSpan(up)/8;
      for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) {
        const origin = center.clone().addScaledVector(facing,1).addScaledVector(right,i*w).addScaledVector(up,j*h);
        ray.set(origin,facing.clone().negate());
        const target = ray.intersectObject(part(id),true)[0];
        if (!target) continue;
        hitCount++;
        const cover = ray.intersectObjects(casing,true)[0];
        assert.ok(cover && cover.distance<target.distance,`${id} visible at crank ${deg}°, azimuth ${azimuth+offset}°, elevation ${elevation}°`);
      }
    }
    assert.ok(hitCount>0,`sightlines missed ${id} at crank ${deg}°`);
  }
}

// Exact garage viewpoints that previously exposed the chain, guide and cam sprocket.
poseAt(0);
model.root.updateMatrixWorld(true);
const timingParts = ['cam_chain','cam_chain_guides','cam_sprocket','crank_timing_gear'];
for (const [origin, direction] of [
  [[.8,.52,1],[0,0,-1]],
  [[.8016,.51707,1],[0,0,-1]],
  [[.8501216,.5377604,1.0563458],[0,.2425356,-.9701425]],
]) {
  ray.set(new Vector3(...origin),new Vector3(...direction).normalize());
  const cover = ray.intersectObject(part('cam_cover'),true)[0];
  const exposed = ray.intersectObjects(timingParts.map(part),true)[0];
  assert.ok(cover && exposed && cover.distance<exposed.distance,'timing cover shields the drive at the reported garage viewpoint');
}
{
  const styler = new PartStyler();
  styler.setModel(model);
  assert.ok(styler.isShell('cam_cover'));
  styler.apply(p => styler.isShell(p.id) ? 'xray' : 'normal');
  assert.ok(styler.meshesOf('cam_cover').every(mesh => mesh.material.transparent));
  for (const id of timingParts) {
    assert.ok(styler.isInternal(id));
    assert.ok(styler.meshesOf(id).every(mesh => mesh.visible && !mesh.material.transparent));
  }
  const chainLinks = part('cam_chain').children[0];
  const start = new Matrix4(), next = new Matrix4();
  chainLinks.getMatrixAt(0,start);
  poseAt(37);
  chainLinks.getMatrixAt(0,next);
  assert.ok(!start.equals(next),'chain moves while exposed in X-ray');
  styler.dispose();
}

let prevLength=Infinity;
const chain = part('drive_chain');
for(let i=0;i<=40;i++) {
  const t = i/40;
  model.pose({steer:(t-.5)*78*Math.PI/180,frontTravel:t*.25,rearTravel:t*.29,
    crankAngle:t*4*Math.PI,throttle:t,rearBrake:t,frontBrake:t,clutch:t,rearWheelAngle:-5*t});
  model.root.updateMatrixWorld(true);
  near(world(rig.rearWheel).y,.3059+t*.29);
  near(world(rig.conrod).distanceTo(world(rig.piston)),.135);
  near(world(part('crankshaft').getObjectByName('crankpin')).distanceTo(world(rig.conrod)),0);
  near(rig.forkSlider.position.y,t*.25);
  near(world(rig.frontWheel).distanceTo(world(rig.steer)),
    L.frontAxle.clone().addScaledVector(new Vector3(-Math.sin(L.rake),Math.cos(L.rake),0),t*.25).distanceTo(L.headTop));
  const shock = part('rear_shock');
  near(world(shock.upper).distanceTo(L.shockTop),0);
  assert.ok(shock.userData.length<prevLength);
  prevLength=shock.userData.length;
  assert.ok(Math.abs(chain.userData.length/1.778-1)<.004);
  for (const p of model.parts) assert.ok(p.object.matrixWorld.elements.every(Number.isFinite),p.id);
}
model.pose({frontTravel:0,rearTravel:0,steer:0,gear:0,crankAngle:0,rearWheelAngle:0});
model.setExplode(1);
for (const p of model.parts) assert.ok(p.object.position.distanceTo(p.basePos)>.001,p.id);
const explodedCover = bounds('cam_cover');
for (const id of timingParts) assert.ok(!explodedCover.intersectsBox(bounds(id)),id+' separates from its cover');
model.setExplode(0);
for (const p of model.parts) near(p.object.position.distanceTo(p.basePos),0);

// Engaged gear pair glow: SM 610 parts gear_<n>_input / gear_<n>_output, all six gears, neutral, cleanup.
{
  const glow = new GearHighlight();
  const overlays = () => {
    const list = [];
    model.root.traverse((o) => { if (o.userData.dynoGlow) list.push(o); });
    return list;
  };
  const basePickables = model.pickables().length;
  for (let g = 1; g <= 6; g++) {
    const input = model.partById.get(`gear_${g}_input`).object;
    const output = model.partById.get(`gear_${g}_output`).object;
    assert.deepEqual(GearHighlight.gearObjects(model, g), [input, output], `gear ${g}: input/output pair resolved`);
    assert.equal(glow.set(model, g), 2, `gear ${g}: two overlays`);
    assert.equal(glow.overlays.length, 2);
    assert.deepEqual(new Set(glow.overlays.map((o) => o.parent)), new Set([input, output]));
    assert.equal(overlays().length, 2, `gear ${g}: exactly two glow meshes in the model`);
    assert.equal(glow.set(model, g), 2, `gear ${g}: repeated set is stable`);
    assert.equal(overlays().length, 2, `gear ${g}: repeated set does not duplicate glow`);
    assert.equal(model.pickables().length, basePickables, `gear ${g}: glow is not pickable`);
    for (const ov of glow.overlays) {
      assert.equal(ov.name, 'dynoGearGlow');
      assert.equal(ov.castShadow, false);
      assert.equal(ov.receiveShadow, false);
    }
  }
  assert.equal(glow.set(model, 0), 0, 'neutral clears the glow');
  assert.equal(glow.overlays.length, 0);
  assert.equal(overlays().length, 0);
  assert.equal(GearHighlight.gearObjects(model, 0).length, 0);
  assert.equal(glow.set(model, 3), 2);
  assert.equal(overlays().length, 2);
  glow.clear();
  assert.equal(glow.overlays.length, 0);
  assert.equal(overlays().length, 0, 'clear removes every overlay mesh');
  glow.mat.dispose();
}

const catalogueURL = new URL('../research/husqvarna-sm610ie/parts.json',import.meta.url);
const catalogue = JSON.parse(readFileSync(catalogueURL,'utf8'));
const records = new Set(catalogue.assemblies.flatMap(a=>a.items.filter(i=>i.appliesToSM610 && i.inMY2008Catalogue)
  .map(i=>a.ficheCode+' #'+i.ref+' '+i.partNo)));
function check(model) {
  const meshes=model.pickables(), triangles=countTriangles(model.root);
  for(const mesh of meshes) {
    assert.ok(model.partById.has(mesh.userData.partId));
    for (const key of ['position','normal']) assert.ok(mesh.geometry.attributes[key].array.every(Number.isFinite),mesh.name);
  }
  let references=0;
  for (const {id,info} of model.parts) {
    assert.ok(info.desc,id);
    if (!info.partNo) continue;
    assert.ok(records.has(info.fiche+' '+info.partNo),id);
    references++;
  }
  assert.ok(references>=75 && model.parts.length>=150);
  assert.ok(meshes.length<475 && triangles<800000);
  return {parts:model.parts.length,meshes:meshes.length,triangles,references};
}
const standard = check(model);
setDetail(.55);
const greyModel=bike.build({specs:sm610,colorIndex:1});
assert.notEqual(model.partById.get('frontFender').info.partNo,greyModel.partById.get('frontFender').info.partNo);
const reduced=check(greyModel);
assert.ok(reduced.triangles<standard.triangles);
console.log('SM 610 geometry, rig, six gears, explosion and OEM references passed',{standard,reduced});
