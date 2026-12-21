import assert from 'node:assert/strict';
import * as THREE from 'three';
import bike from '../src/bikes/sm610.js';
import { sm610 } from '../src/data/sm610.js';
import { sm610Slots } from '../src/bikes/sm610/workshop.js';
import { stockConfig, resolveConfig } from '../src/config/options.js';
import { applyConfig, resetModel } from '../src/config/slots.js';
import { Effects } from '../src/sim/effects.js';

// Exercise decal and instrument creation without a browser or recorded images.
const context = new Proxy({}, {get: (_,key) => key === 'measureText' ? () => ({width:10}) :
  /create(Linear|Radial)Gradient|createPattern/.test(String(key)) ? () => ({addColorStop(){}}) : () => {}});
globalThis.document = {createElement: () => ({getContext: () => context, style:{}})};

for (const colorIndex of [2,3,0,1]) {
  const model = bike.build({colorIndex});
  const track = colorIndex === 3, custom = colorIndex >= 2;
  const object = id => model.partById.get(id)?.object;
  const partCount = model.parts.length;
  const lights = Object.assign(Object.create(Effects.prototype), { model });
  lights._headlight();
  assert.equal(lights.headlightOn, !track);
  lights.setHeadlight(false);
  assert.equal(lights.headlightOn, false);
  lights.setHeadlight(true);
  assert.equal(lights.headlightOn, !track);
  if (track) assert.equal(model.root.getObjectByName('ride-headlight'), undefined);
  else {
    assert.equal(lights.headlight.parent, model.rig.steer);
    lights.headlight.removeFromParent();
    lights._hlTarget.removeFromParent();
    lights.headlight.dispose();
  }
  assert.equal(!!object('numberBoard'),track);
  for (const id of ['headlight','headlightMask','mirror_left','mirror_right','tailTidy','rear_signal_right','front_signal_left']) {
    assert.equal(!!object(id),!track,id);
  }
  assert.equal(!!object('collector').getObjectByName('heatWrap'),colorIndex===2);
  if (custom) {
    const wing = object('frontFender');
    const crest = wing.getObjectByName('monogram');
    assert.ok(crest.geometry.attributes.position.count>0);
    assert.ok(object('footpeg_right').getObjectByName('heelPlate'));
    model.root.updateMatrixWorld(true);
    const guard = new THREE.Box3().setFromObject(wing,true);
    assert.ok(guard.max.z>.09 && guard.max.x>1.75);
    if (!track) {
      assert.ok(object('collector').getObjectByName('heatGuard'));
      assert.equal(object('headlight').children.filter(c=>c.name==='lampLens').length,2);
      const mask = object('headlightMask');
      const vertices = mask.geometry.attributes.position;
      for(let i=0;i<vertices.count;i++) {
        const point = mask.localToWorld(new THREE.Vector3().fromBufferAttribute(vertices,i));
        const hit = new THREE.Raycaster(point,new THREE.Vector3(0,1,0)).intersectObject(wing,false);
        assert.equal(hit.length,0,'road mask above fender');
      }
    }
  }
  assert.equal(object('frontFender').parent,model.nodes.get('steered'));
  assert.equal(object(track?'numberBoard':'headlight').parent,object('frontFender').parent);
  for (const id of ['radiatorShroud_left','frontFender','rear_rim','muffler']) {
    assert.equal(!!model.partById.get(id).info.partNo,!custom,id);
  }
  model.pose({steer:.38,frontTravel:.105,rearTravel:.086,frontWheelAngle:-1.7,rearWheelAngle:-1.6,
    throttle:.42,clutch:.18,frontBrake:.22,rearBrake:.1,crankAngle:1.75,gear:2,speed:14});
  model.root.updateMatrixWorld(true);
  for (const end of ['front','rear']) {
    const rim = object(end+'_rim'), wheel = model.rig[end+'Wheel'];
    assert.equal(rim.parent,wheel);
    const split = custom && !(track && end==='front');
    assert.equal(rim.material.vertexColors,split);
    if (split) {
      const {color,position} = rim.geometry.attributes;
      assert.equal(new Set(Array.from({length:color.count},(_,i)=>color.getY(i))).size,2);
      if (track) for (let i=0;i<position.count;i++) {
        if (Math.abs(position.getY(i))>.03) assert.equal(color.getY(i)<.1,position.getY(i)<0);
      }
    }
    const sliders = object(end+'_sliders');
    assert.equal(!!sliders,track);
    if (track) {
      assert.equal(sliders.parent,wheel.parent);
      assert.ok(sliders.position.distanceTo(wheel.position)<1e-8);
    }
  }
  let triangles = 0;
  model.root.traverse(o => {
    if (o.isMesh) {
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count)/3;
      o.geometry.computeBoundingSphere();
      assert.ok(Number.isFinite(o.geometry.boundingSphere.radius),o.name);
    }
  });
  const rims = ['front_rim','rear_rim'].map(object);
  const original = rims.map(r=>r.material);
  for (const finish of ['black','silver']) {
    const resolved = resolveConfig({...stockConfig('sm610'),paint:colorIndex,rims:finish,
      exhaust:'sm610-gpr-furore-poppy-midfull'}, sm610);
    const result = applyConfig(model,sm610Slots,resolved);
    assert.ok(result.hidden.includes('collector'));
    for (const rim of rims) {
      assert.equal(rim.material.vertexColors,false);
      assert.equal(rim.material.color.getHex(),new THREE.Color(resolved.rimFinish.hex).getHex());
    }
  }
  resetModel(model);
  rims.forEach((rim,i)=>assert.equal(rim.material,original[i]));
  assert.equal(model.parts.length,partCount);
  assert.ok(!model.parts.some(p=>p.configHidden||p.runtime));
  console.log('SM 610 trim',colorIndex,partCount,'parts,',triangles,'triangles, motion and workshop reset OK');
  model.dispose();
}
