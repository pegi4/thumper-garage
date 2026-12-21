// Service dimensions and engine kinematics after roadModel has applied its anchors.
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import bike from '../src/bikes/vit401g2.js';
import { makeLayout, V } from '../src/bikes/vit401g2/layout.js';
import { setDetail } from '../src/core/primitives.js';

function near(measured,expected,tolerance=1e-7) {
  assert.ok(Math.abs(measured-expected)<=tolerance,measured+' vs '+expected);
}
for (const [detail,colorIndex] of [[1,0],[.4,1]]) {
  setDetail(detail);
  const model=bike.build({colorIndex}), L=makeLayout();
  const {rig:r,geometry:g,engineParams:e}=model;
  model.pose();
  model.root.updateMatrixWorld(true);
  const envelope=new Box3(), mirrors=new Box3();
  for(const {id,object} of model.parts) {
    const bounds=new Box3().setFromObject(object,true);
    assert.ok([...bounds.min,...bounds.max].every(Number.isFinite),id);
    (id.startsWith('mirror_') ? mirrors : envelope).union(bounds);
  }
  const size=envelope.getSize(new Vector3());
  near(size.x,2.080,.004);
  near(size.z,.820,.002);
  near(envelope.max.y,1.050,.004);
  near(mirrors.max.y,1.300,.004);
  near(envelope.min.y,0,.001);
  near(g.seat.distanceTo(V(.387,.820)),0);
  near(g.wheelbase,1.368);
  assert.ok(new Box3().setFromObject(model.partById.get('grip_right').object,true).containsPoint(g.grip));
  for(const key of ['frontAxle','rearAxle','headlight','frontTravel','rearTravel']) {
    if(typeof g[key]==='number') near(g[key],.150);
    else near(g[key].distanceTo(L[key]),0);
  }
  for (let i=0;i<32;i++) {
    model.pose({crankAngle:i*Math.PI/8});
    const pin=r.conrod.getWorldPosition(V());
    near(pin.distanceTo(L.crank),e.stroke/2);
    near(pin.distanceTo(r.piston.getWorldPosition(V())),e.rodLength);
    near(r.conrod.localToWorld(V(0,e.rodLength)).distanceTo(r.piston.getWorldPosition(V())),0);
  }
  console.log({detail,length:size.x,width:size.z,height:envelope.max.y,mirrorTop:mirrors.max.y});
}
