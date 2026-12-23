import assert from 'node:assert/strict';
import * as T from 'three';
import { BIKES } from '../src/bikes/registry.js';
import { specsFor } from '../src/data/specs.js';
import { Rider } from '../src/sim/rider.js';
import { fingerOver } from '../src/sim/rider-skeleton.js';
import { RideCamera } from '../src/sim/camera.js';

// No pixels required for the decal generators.
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /create(Linear|Radial)Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };
const point = (mesh,x,y,z) => new T.Vector3(x,y,z).applyMatrix4(mesh.matrixWorld);
for (const b of BIKES) {
  const specs = specsFor(b.id);
  const model = await (await b.load()).default.build({THREE:T,specs});
  await Rider.load(specs, b.id === 'xt600' ? 'low' : 'high');
  const r = new Rider(model,specs);
  r.setFirstPerson(true);
  assert(!r.head.visible && r.arms.every(a=>a.fore.visible && a.hand.visible));
  r.setFirstPerson(false);
  assert(r.meshes.length <= 20);
  let stretch = 0;
  for (const [speed, steer, lean, pitchInput, airborne] of [
    [7,0,0,0,false], [7,-.66,.14,0,false], [7,.66,-.14,0,false], [8,.36,.19,0,false], [16,-.28,-.43,0,false],
    [20,.1,0,1,true], [17,-.1,0,-1,false], [7,0,0,0,false],
  ]) {
    model.root.rotation.set(lean,.75,pitchInput*.4);
    model.root.position.set(82,3,-95);
    model.pose({steer,throttle:.75,frontBrake:.85,rearBrake:.7,frontTravel:.04,rearTravel:.04});
    model.rig.steer.updateWorldMatrix(true,false);
    for(let i=0;i<120;i++) r.update(1/60,{speed, lean, pitchInput, airborne,accel:-6});
    model.root.updateMatrixWorld(true);
    for(const a of r.arms) {
      const obj=model.partById.get(a.side<0?'grip_left':'grip_right')?.object || model.partById.get('throttle_grip').object;
      const center=new T.Box3().setFromObject(obj,true).getCenter(new T.Vector3());
      assert(center.distanceTo(point(a.hand,0,0,0)) < .012,b.id+' hand misses grip');
      assert(point(a.fore,0,.145,0).distanceTo(point(a.hand,-.062,.019,0))<1e-5);
      assert(point(a.fore,0,-.145,0).distanceTo(point(a.upper,0,.15,0))<1e-5);
      stretch=Math.max(stretch,a.fore.scale.y);
    }
    for (const leg of r.legs) {
      const sole=model.root.worldToLocal(point(leg.foot,.06,-.07,0));
      const peg=model.geometry.footpeg;
      assert(Math.abs(sole.x-peg.x)<.001 && Math.abs(sole.z-leg.side*peg.z)<.012);
      assert(Math.abs(sole.y-peg.y)<.021);
    }
  }
  assert(stretch < 1.01, b.id + ' excessive forearm stretch');
  // Lever fingers lie on this bike's own levers, at rest and pulled.
  for (const pull of [0, .6]) {
    model.pose({steer:.2,throttle:pull ? 0 : .8,frontBrake:pull,rearBrake:pull,clutch:pull});
    model.root.updateMatrixWorld(true);
    for (let i=0;i<30;i++) r.update(1/60,{speed:7,lean:0});
    model.root.updateMatrixWorld(true);
    r.arms.forEach((a,i) => {
      const gl = r.gripLocal[i];
      assert(gl.lever, b.id+' lever not found');
      const inv = a.hand.matrixWorld.clone().invert(), blade = gl.lever.at.clone().applyMatrix4(gl.lever.mesh.matrixWorld).applyMatrix4(inv);
      // last joint of the finger, 30 mm down the second bone
      const f = fingerOver(Math.max(blade.x,.03), blade.y), mid = a.tip.getWorldPosition(new T.Vector3()).applyMatrix4(inv);
      assert(Math.hypot(mid.x-f.mid[0], mid.y-f.mid[1]) < .002, b.id+' finger is not over the lever');
      assert(Math.hypot(f.last[0]-Math.max(blade.x,.03), f.last[1]-blade.y) < .024, b.id+' finger does not reach the lever');
    });
  }
  // First person: the bar and both gloves stay well inside the frame, sat, stood up, in the air and on the brakes.
  {
    model.pose({steer:0,throttle:.7});
    model.root.position.set(0,0,0); model.root.rotation.set(0,0,0);
    model.root.updateMatrixWorld(true);
    const g = model.geometry, camera = new T.PerspectiveCamera(80, 16/9, .05, 1000), cam = new RideCamera({camera});
    cam.setMode('helmet');
    for (const [speed, airborne, accel] of [[7,false,0],[20,false,0],[15,true,0],[12,false,-9]]) {
      const phys = {pos:new T.Vector3(0,.5,0),yaw:0,speed,yawRate:0,drift:0,vel:new T.Vector3(speed,0,0),grounded:!airborne,airTime:0,crashed:false,pitch:0,lean:0,steer:0};
      for (let i=0;i<120;i++) { r.update(1/60,{speed,lean:0,airborne,accel}); cam.update(1/60,{root:model.root,phys,world:{heightAt:()=>0},model,rider:r,pose:{pos:phys.pos,yaw:0}}); }
      camera.updateMatrixWorld(true);
      const at = new T.Vector3(g.grip.x,g.grip.y,Math.abs(g.grip.z)-.06).project(camera), level = new T.Vector3(500,camera.position.y,0).project(camera);
      const where = `${b.id} at ${speed} m/s${airborne ? ' in the air' : ''}: grips at ${at.x.toFixed(2)}, ${at.y.toFixed(2)}, horizon ${level.y.toFixed(2)}`;
      assert(at.y > -.78 && at.y < -.45, 'bar out of its place in first person, '+where);
      assert(at.x < .7, 'gloves near the edge in first person, '+where);
      assert(level.y > .2 && level.y < .6, 'horizon off in first person, '+where);
    }
  }
  // Thrown off a sliding bike (the slide of physics._crashStep): he ends up beside it, never inside it.
  r.world = { heightAt: () => 0 };
  const g = model.geometry, parts = {};
  let worst = 0;
  for (const [speed, side] of [[4,1],[9,-1],[15,1],[24,-1]]) {
    let v = speed, lean = side*.15, x = 0;
    const place = () => { model.root.position.set(x,0,0); model.root.rotation.set(lean,0,0); model.root.updateMatrixWorld(true); };
    r.update(1/60,{speed:0}); place();
    for (let i=0;i<30;i++) { x += v/60; place(); r.update(1/60,{speed:v,lean}); }
    for (let i=0;i<110;i++) {
      v = Math.max(0, v-6.5/60); x += v/60; lean += (side*1.3-lean)*5/60; place();
      r.update(1/60,{crashed:true,lean});
      if (i < 24) continue;
      for (const [n,k] of Object.entries(r.tb.at)) {
        const q = model.root.worldToLocal(r.tb.x[k].clone());
        if (q.x < 0 || q.x > g.wheelbase || q.y < .28 || q.y > g.seat.y-.06) continue;
        const deep = .1-Math.abs(q.z);
        if (deep > 0) parts[n] = (parts[n]||0)+1;
        worst = Math.max(worst, deep);
      }
    }
    r.update(1/60,{speed:0});
  }
  // At a crawl he ends up leaning on the bike: he still comes to rest and gets up, and his speed is the real one.
  for (const [speed, side] of [[.5,1],[2,1],[2,-1],[4,1]]) {
    let v = speed, lean = side*.15, x = 0, up = null, off = 0;
    const place = () => { model.root.position.set(x,0,0); model.root.rotation.set(lean,0,0); model.root.updateMatrixWorld(true); }, was = new T.Vector3();
    r.update(1/60,{speed:0}); place();
    for (let i=0;i<30;i++) { x += v/60; place(); r.update(1/60,{speed:v,lean}); }
    for (let i=0;i<480 && up==null;i++) {
      v = Math.max(0, v-6.5/60); x += v/60; lean += (side*1.3-lean)*5/60; place();
      if (r.tb) was.copy(r.tb.p);
      r.update(1/60,{crashed:true,lean});
      if (r.tb.up) up = i/60; else if (i) off = Math.max(off, Math.abs(r.tb.v.length()-r.tb.p.distanceTo(was)*60));
    }
    assert(off < .5, `${b.id} thrown at ${speed} m/s: his speed is ${off.toFixed(1)} m/s off`);
    assert(up != null, `${b.id} thrown at ${speed} m/s, side ${side}: never gets up`);
  }
  r.update(1/60,{speed:0});
  assert(worst < .03, b.id+' rider inside the bike by '+(worst*1000).toFixed(0)+' mm: '+JSON.stringify(parts));
  r.world = null;
  for(let i=0;i<240;i++) r.update(1/60,{crashed:true,lean:.3});
  r.group.updateMatrixWorld(true);
  assert(r.meshes.every(m=>m.matrixWorld.elements.every(Number.isFinite)));
  r.update(1/60,{speed:0});
  assert(!r.tb && r.group.position.length()===0);
  r.dispose();
  console.log(b.id, 'passed, max forearm scale', stretch.toFixed(3), 'deepest in the bike after a crash', (worst*1000).toFixed(0), 'mm');
}
