// Probe the actual moving drive in the assembled road model. Only count
// castings as occluders, so the exhaust and belly pan cannot hide a leak.
import assert from 'node:assert/strict';
import { Raycaster } from 'three';
import bike from '../src/bikes/vit401g2.js';
import { V } from '../src/bikes/vit401g2/layout.js';
import { setDetail } from '../src/core/primitives.js';

const drive=['crankshaft','primary_gear','clutch_basket','clutch_pack',
  'clutch_pressure_plate','clutch_friction_plates','oil_pump','oil_pump_idler',
  'oil_pump_driven','oil_pump_shaft'];
const casting=['crankcase_left','crankcase_right','clutch_cover','stator_cover'];
const views=[[0,0,1],[0,0,-1],[1,.3,1],[-1,.3,1],[1,0,0],[-1,0,0],
  [0,-1,0],[1,-.6,1],[-1,-.6,1]].map(d=>V(...d).normalize());

for(const detail of [1,.4]) {
  setDetail(detail);
  const model=bike.build();
  const meshes=model.pickables();
  const shells=meshes.filter(m=>casting.includes(m.userData.partId));
  const targets=meshes.filter(m=>drive.includes(m.userData.partId));
  assert.deepEqual(new Set(targets.map(m=>m.userData.partId)),new Set(drive));
  let probes=0;
  for(const crankAngle of [0,.73,3.14]) {
    model.pose({crankAngle,clutch:crankAngle===0?0:1,gear:2,rearWheelAngle:-crankAngle*.05});
    model.root.updateMatrixWorld(true);
    for(const mesh of targets) {
      // Sample the silhouette extremities of each mesh, plus evenly spaced
      // vertices to catch exposed tooth faces between those extremities.
      const pos=mesh.geometry.attributes.position;
      const points=new Set(), vertex=V();
      const support=views.map(()=>({depth:-Infinity}));
      for(let i=0;i<pos.count;i++) {
        vertex.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
        if(i%Math.ceil(pos.count/12)===0) points.add(i);
        for(const [k,d] of views.entries()) {
          const depth=vertex.dot(d);
          if(depth>support[k].depth) support[k]={depth,i};
        }
      }
      for(const {i} of support) points.add(i);
      for(const i of points) {
        vertex.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
        for(const d of views) {
          const ray=new Raycaster(vertex.clone().add(d),d.clone().negate(),0,.9995);
          assert.ok(ray.intersectObjects(shells,false).length,
            `${mesh.userData.partId} exposed at ${vertex.toArray()} from ${d.toArray()}`);
          probes++;
        }
      }
    }
  }
  console.log({detail,probes});
}
