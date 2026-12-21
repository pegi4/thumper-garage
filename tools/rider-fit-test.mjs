import assert from 'node:assert/strict';
import * as T from 'three';
import { BIKES } from '../src/bikes/registry.js';
import { specsFor } from '../src/data/specs.js';
import { Rider } from '../src/sim/rider.js';

// No pixels required for the decal generators.
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /create(Linear|Radial)Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };
const point = (mesh,x,y,z) => new T.Vector3(x,y,z).applyMatrix4(mesh.matrixWorld);
for (const b of BIKES) {
  const specs = specsFor(b.id);
  const model = await (await b.load()).default.build({THREE:T,specs});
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
  for(let i=0;i<240;i++) r.update(1/60,{crashed:true,lean:.3});
  r.group.updateMatrixWorld(true);
  assert(r.meshes.every(m=>m.matrixWorld.elements.every(Number.isFinite)));
  r.update(1/60,{speed:0});
  assert(!r.tb && r.group.position.length()===0);
  r.dispose();
  console.log(b.id, 'passed, max forearm scale', stretch.toFixed(3));
}
