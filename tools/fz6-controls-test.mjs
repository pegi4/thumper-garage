import assert from 'node:assert/strict';
import { Box3, Raycaster, Vector3 } from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { fz6 } from '../src/data/fz6.js';
import model from '../src/bikes/fz6.js';
import { makeLayout, V } from '../src/bikes/fz6/layout.js';
import { buildEngine, poseEngine } from '../src/bikes/fz6/engine.js';
import { buildChassis, poseChassis } from '../src/bikes/fz6/chassis.js';
import { buildSystems } from '../src/bikes/fz6/systems.js';
import { buildBody } from '../src/bikes/fz6/body.js';
import { buildControls, poseControls, fz6Display } from '../src/bikes/fz6/controls.js';

const approx = (p,q,tolerance=1e-6) => {
  assert.ok(p.distanceTo(q) < tolerance, `${p.toArray()} vs ${q.toArray()}`);
};

function fixture(colorIndex) {
  const b = new BikeModel({id:'fz6',name:fz6.name}), L = makeLayout();
  const part = (id,name,group,object,explode,desc,material,massKg,parent=b.root) =>
    b.addPart({id,name,group,object,explode,info:{desc,material,massKg},parent});
  const ctx = {b,L,C:fz6.colors[colorIndex],S:fz6,part,add:def=>b.addPart(def),colorIndex};
  buildEngine(ctx);
  buildChassis(ctx);
  buildSystems(ctx);
  buildBody(ctx);
  buildControls(ctx);
  const g = b.geometry;
  b.rig.frontWheel.getWorldPosition(g.frontAxle);
  b.rig.rearWheel.getWorldPosition(g.rearAxle);
  b.rig.swingarm.getWorldPosition(g.swingarmPivot);
  b.onPose = s => {
    poseEngine(s,b,L);
    poseChassis(s,ctx);
    poseControls(s,b,ctx);
  };
  b.finalize();
  return ctx;
}

function guideEnds(line) {
  const {geometry} = line;
  const g = geometry.attributes.position;
  return [0,g.count-7].map(start => {
    const center = V(0,0);
    for(let i=0;i<6;i++) center.add(new Vector3().fromBufferAttribute(g,start+i));
    return center.multiplyScalar(1/6);
  });
}

function frameChecks(ctx) {
  const {b,L} = ctx;
  const get = id=>b.partById.get(id).object;
  const face = get('speedometer').getObjectByName('lcd_face');
  const r = face.userData.instrument;
  const hoseIds = ['front_master_hose','front_brake_hose_left','front_brake_hose_right','rear_brake_hose','clutch_cable',
    'throttle_pull_cable','throttle_return_cable','switch_loom_left','switch_loom_right'];
  const rest = hoseIds.map(id=>get(id).geometry.attributes.position.array.slice());
  const meterRest = face.getWorldPosition(V(0,0));
  const {left,right,grip} = ctx.controls;
  approx(grip,ctx.steered.localToWorld(right.grip.clone()));
  approx(V(0,0,1).applyQuaternion(get('speedometer').quaternion),V(-.81,.59).normalize());
  approx(get('speedometer').position,V(1.254,.981));
  b.pose({throttle:1,clutch:1,frontBrake:1,rpm:1300,gear:0,speed:30});
  assert.equal(right.movingGrip.rotation.z,-1.26);
  assert.equal(left.pivot.rotation.y,.22);
  assert.equal(right.pivot.rotation.y,-.21);
  assert.equal(r.speed,108);
  assert.equal(r.lamps,4);
  b.setInstrumentUnits(2.236936,'mph');
  b.pose({rpm:14100,gear:2,turnRight:true,highBeam:true,fuel:.1});
  assert.equal(r.speed,67);
  assert.equal(r.unit,'mph');
  assert.equal(r.tach,28);
  assert.equal(r.lamps,72);
  assert.equal(r.mode,'TRIP F');
  b.pose({ignition:false,immobilizer:true});
  assert.equal(r.lamps,16);

  const ray = new Raycaster();
  const tank = get('fuel_tank');
  const obstructions = ['fairing_left','fairing_right','fairing_upper','windscreen','speedometer'].map(get);
  const rays = [V(1,0),V(-1,0),V(0,1),V(0,-1),V(0,0,1),V(0,0,-1)];
  let clearance = Infinity, hoseClearance = Infinity;
  for (const steer of [-L.lockDeg, -20, 0, 20, L.lockDeg]) {
    for (const stroke of [0,.5,1]) {
      b.pose({steer:steer*Math.PI/180,frontTravel:L.frontTravel*stroke,rearTravel:L.rearTravel*stroke,
        clutch:stroke,frontBrake:stroke});
      b.root.updateMatrixWorld(true);
      approx(face.getWorldPosition(V(0,0)),meterRest);
      approx(guideEnds(get('front_master_hose'))[0],ctx.steered.localToWorld(right.port.clone()));
      approx(guideEnds(get('front_brake_hose_left'))[1],b.rig.forkSlider.localToWorld(ctx.frontLeftCaliperLocal.clone()));
      approx(guideEnds(get('front_brake_hose_right'))[1],b.rig.forkSlider.localToWorld(ctx.frontRightCaliperLocal.clone()));
      approx(guideEnds(get('rear_brake_hose'))[1],b.rig.swingarm.localToWorld(ctx.rearCaliperLocal.clone()));
      approx(guideEnds(get('clutch_cable'))[1],V(.767,.486,.198));
      for (const id of hoseIds) {
        const hose = get(id);
        const attr = hose.geometry.attributes.position;
        for (const v of attr.array) assert.ok(Number.isFinite(v), id);
        let maxStep = 0;
        for (let i=7;i<attr.count;i+=7) {
          const a = new Vector3().fromBufferAttribute(attr,i-7);
          const z = new Vector3().fromBufferAttribute(attr,i);
          maxStep = Math.max(maxStep,a.distanceTo(z));
        }
        assert.ok(maxStep<.085,`${id} stretched ${maxStep} m per bend segment`);
      }
      for (const [id,wheel,fender,radius,halfWidth] of [
        ['front_brake_hose_left',b.rig.frontWheel,get('front_fender'),L.rF,.060],
        ['front_brake_hose_right',b.rig.frontWheel,get('front_fender'),L.rF,.060],
        ['rear_brake_hose',b.rig.rearWheel,get('rear_hugger'),L.rR,.080],
      ]) {
        const hose = get(id);
        const attr = hose.geometry.attributes.position;
        for (let i=0;i<attr.count;i+=7) {
          const point = new Vector3().fromBufferAttribute(attr,i);
          const wheelLocal = wheel.worldToLocal(point.clone());
          assert.ok(Math.abs(wheelLocal.z)>halfWidth || Math.hypot(wheelLocal.x,wheelLocal.y)>radius,
            `${id} enters the tyre envelope`);
          ray.far = .06;
          for (const dir of rays) {
            ray.set(point,dir);
            const hit = ray.intersectObject(fender,true)[0];
            if (hit && hit.distance<hoseClearance) hoseClearance = hit.distance;
          }
        }
      }
      // Sample actual hand controls against the fixed tank, fairing, windshield
      // and combination meter surfaces. Three orthogonal directions each way.
      for (const id of ['grip_left','grip_right','front_master_cylinder','clutch_perch','switch_left','switch_right',
        'clutch_lever','front_brake_lever','bar_end_left','bar_end_right']) {
        const control = get(id);
        control.traverse(mesh=>{
          if (!mesh.isMesh) return;
          const attr = mesh.geometry.attributes.position;
          for (let i=0;i<attr.count;i+=Math.max(1,Math.floor(attr.count/22))) {
            const point = mesh.localToWorld(new Vector3().fromBufferAttribute(attr,i));
            for (const dir of rays) {
              ray.set(point,dir);
              ray.far = .045;
              const hit = ray.intersectObjects([tank,...obstructions],true)[0];
              if (hit && hit.distance<clearance) clearance = hit.distance;
            }
          }
        });
      }
    }
  }
  assert.ok(clearance > .002, `Cockpit surface clearance sample ${clearance.toFixed(5)} m`);
  b.pose({steer:0,frontTravel:0,rearTravel:0,throttle:0,clutch:0,frontBrake:0});
  hoseIds.forEach((id,i)=>assert.deepEqual(get(id).geometry.attributes.position.array,rest[i], id));
  assert.ok(right.movingGrip.rotation.z === 0 && right.pivot.rotation.y === 0 && left.pivot.rotation.y === 0);
  const barBounds = new Box3().setFromObject(get('bar_end_left')).union(new Box3().setFromObject(get('bar_end_right')));
  assert.ok(Math.abs((barBounds.max.z-barBounds.min.z)-.750)<.002,'Handlebar width outside the 750 mm nominal envelope');
  assert.ok(hoseClearance > .002, `Brake hose to mudguard surface sample ${hoseClearance.toFixed(5)} m`);
  return {cockpitMm:Math.round(clearance*1000),hoseMm:Math.round(hoseClearance*1000)};
}

const commands = [];
const context = new Proxy({}, {
  get: (target,key) => target[key] ?? ((...args) => commands.push([key,...args])),
  set: (target,key,value) => { target[key] = value; return true; },
});
const canvas = { width:384,height:256,getContext:()=>context };
const display = fz6Display(canvas,14000,14250);
assert.equal(display(105,1300,0,'km/h',{turnLeft:true}),true);
assert.equal(display(105,1390,0,'km/h',{turnLeft:true}),false);
assert.ok(commands.some(([fn,value]) => fn === 'fillText' && value === 'km/h'));
assert.equal(display(65,14500,6,'mph',{highBeam:true,clock:'9:30'}),true);
assert.ok(commands.some(([fn,value]) => fn === 'fillText' && value === 'mph'));
assert.equal(display(65,14500,6,'mph',{highBeam:true,clock:'9:30',ignition:false}),true);
canvas.width = 256;
assert.equal(display(65,14500,6,'mph',{highBeam:true,clock:'9:30',ignition:false}),true);
assert.ok(!commands.some(([fn,value]) => fn === 'fillText' && ['ABS','GEAR'].includes(value)));

const complete = model.build({colorIndex:2});
assert.equal(complete.createInstrumentDisplay,fz6Display);
complete.setInstrumentUnits(2.236936,'mph');
complete.pose({speed:30,rpm:12000,gear:3,steer:.42,frontTravel:.105,rearTravel:.085});
assert.equal(complete.partById.get('speedometer').object.getObjectByName('lcd_face').userData.instrument.speed,67);
assert.equal(complete.geometry.grip.z > .26,true);

const clearances = fz6.colors.map((scheme,i) => [scheme.name,frameChecks(fixture(i))]);
console.log('FZ6 5VX6 cockpit: units, LCD, motion, brake/clutch endpoints, hose reset and surface clearances passed.');
console.table(clearances.map(([scheme,clearance]) => ({scheme,...clearance})));
