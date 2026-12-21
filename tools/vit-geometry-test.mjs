// Integrated CPU-only Vitpilen geometry and rig acceptance test.
import assert from 'node:assert/strict';
import { Box3, Matrix4, Raycaster, Vector3 } from 'three';
import bike from '../src/bikes/vit401g1.js';
import { makeLayout } from '../src/bikes/vit401g1/layout.js';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles, setDetail } from '../src/core/primitives.js';
import { vit401g1 } from '../src/data/vit401g1.js';

const L = makeLayout();
const near = (a,b,tolerance=1e-6) => assert.ok(Math.abs(a-b) < tolerance, `${a} vs ${b} (tolerance ${tolerance})`);
const same = (a,b) => near(a.distanceTo(b),0);
const bounds = node => new Box3().setFromObject(node,true);
const world = node => node.getWorldPosition(new Vector3());
const tau = 2*Math.PI;

function checkRotors(get) {
  const ray = new Raycaster();
  for (const [end,radius,sign] of [['front',.160,-1],['rear',.115,1]]) {
    const disc = get(end+'_disc'), rotor = disc.getObjectByName('rotor');
    const { innerRadius, effectiveRadius } = disc.userData;
    near(disc.userData.radius,radius);
    assert.ok(sign * disc.position.z > 0);
    const rows = Math.round(tau * effectiveRadius / .021);
    // Look through every drill and check the web between adjacent holes.
    for (let k=0;k<rows;k++) for(let j=0;j<3;j++) {
      const r = innerRadius + (radius-innerRadius)*(.25+.25*j);
      const a = k*tau/rows+j*.055;
      for (const [angle, blocked] of [[a,false],[a+Math.PI/rows,true]]) {
        const origin = disc.localToWorld(new Vector3(r*Math.cos(angle),r*Math.sin(angle),.03));
        ray.set(origin,new Vector3(0,0,-1).transformDirection(disc.matrixWorld));
        assert.equal(ray.intersectObject(rotor,false).length>0,blocked,`${end} rotor row ${j}, hole ${k}`);
      }
    }
  }
}

function checkChain(get) {
  const chain = get('drive_chain');
  const matrix = new Matrix4(), point = new Vector3();
  assert.equal(chain.userData.links,118);
  near(chain.userData.length/118,.015875,.0001);
  for (const [end,teeth] of [['front',15],['rear',45]]) {
    const gear = get(end+'_sprocket');
    const { pitchRadius } = gear.userData;
    assert.equal(gear.userData.teeth,teeth);
    let rollers = 0;
    for (const links of chain.children) for (let i=0;i<links.count;i++) {
      links.getMatrixAt(i,matrix);
      point.setFromMatrixPosition(matrix).applyMatrix4(links.matrixWorld);
      gear.worldToLocal(point);
      near(point.z,0);
      if (Math.abs(Math.hypot(point.x,point.y)-pitchRadius) > .00002) continue;
      const tooth = Math.atan2(point.y,point.x)*teeth/tau;
      near(tooth,Math.round(tooth),.075);
      rollers++;
    }
    assert.ok(rollers >= (end==='front' ? 6 : 22), `${end} chain wraps the pitch circle`);
  }
}

function checkModel(colorIndex,detail) {
  setDetail(detail);
  const model = bike.build({ colorIndex });
  const {geometry:g,rig} = model;
  const get = id => {
    const part = model.partById.get(id);
    assert.ok(part,id);
    return part.object;
  };
  assert.equal(model.id,vit401g1.id);
  same(g.frontAxle,L.frontAxle);
  same(g.rearAxle,L.rearAxle);
  same(g.swingarmPivot,L.pivot);
  same(g.footpeg,L.peg);
  near(g.seat.y,.835);
  near(g.wheelbase,1.357);
  near(g.trail,.100,.002);
  near(g.rakeDeg,25);
  near(g.frontTravel,.142);
  near(g.rearTravel,.142);
  for (const [end,width] of [['front',.110],['rear',.150]]) {
    const tyre = bounds(get(end+'_tire'));
    near(tyre.min.y,0,.001);
    near(tyre.max.z-tyre.min.z,width);
  }
  assert.ok(bounds(get('footpeg_right')).containsPoint(g.footpeg));
  assert.ok(bounds(get('grip_right')).containsPoint(g.grip));
  const size = bounds(model.root).getSize(new Vector3());
  near(size.x,vit401g1.chassis.length_mm/1000,.002);
  near(size.z,vit401g1.chassis.width_mm/1000,.002);
  const withoutMirrors = new Box3();
  for (const { id, object } of model.parts) {
    if (!id.startsWith('mirror_')) withoutMirrors.expandByObject(object,true);
  }
  near(withoutMirrors.max.y,vit401g1.chassis.height_mm/1000,.004);

  const references = model.parts.filter(p=>p.info.partNo);
  assert.equal(references.length,136);
  assert.ok(references.every(p=>/^C8-WCM-20(20|23)-VIT /.test(p.info.fiche)));
  const panel = model.partById.get('side_panel_1');
  assert.equal(panel.info.partNo,colorIndex ? '28108042000KDA' : '28108042000BH');
  const pickables = new Set(model.pickables());
  const ids = new Set();
  const restMatrix = new Map();
  model.root.traverse(node => {
    restMatrix.set(node,node.matrixWorld.clone());
    if (!node.isMesh) return;
    assert.ok(pickables.has(node) && model.partById.has(node.userData.partId),node.name);
    ids.add(node.userData.partId);
    for (const [key,attr] of Object.entries(node.geometry.attributes)) {
      assert.ok(attr.array.every(Number.isFinite),`${node.userData.partId} ${key}`);
    }
  });
  assert.equal(ids.size,model.parts.length);
  checkRotors(get);
  const axleRay = new Raycaster(undefined,undefined,0,.4);
  for (const [axle,ids] of [
    [L.frontAxle,['fork_inner_left','fork_inner_right','front_hub']],
    [L.rearAxle,['swingarm','rear_hub','rear_sprocket','rear_disc','rear_caliper']],
  ]) {
    const origin = axle.clone().add(new Vector3(0,0,.2));
    for (let i=0;i<8;i++) {
      const direction = i*tau/8;
      axleRay.set(origin.clone().add(new Vector3(.007*Math.cos(direction),.007*Math.sin(direction),0)),
        new Vector3(0,0,-1));
      for (const id of ids) assert.equal(axleRay.intersectObject(get(id),true).length,0,`${id} spindle bore`);
    }
  }
  const exhaust = model.completeSlots.exhaust;
  for (const id of [...exhaust.stockNodes,...exhaust.headerNodes,...exhaust.linkNodes]) get(id);
  const { pos, dir, length } = exhaust.cans[0].canMount;
  same(pos.clone().addScaledVector(dir,length/2),g.exhaustOutlet);

  const steerAxis = new Vector3(-Math.sin(L.rake),Math.cos(L.rake),0);
  const shock = get('rear_shock');
  let previousShock = Infinity;
  for (let i=0;i<=24;i++) {
    const fraction = i/24;
    const steer = (.96*fraction)-.48, travel = .142*fraction, roll = -2.37*fraction;
    model.pose({ steer, frontTravel:travel, rearTravel:travel, frontWheelAngle:roll,
      rearWheelAngle:roll, crankAngle:4*tau*fraction, sidestand:fraction });
    model.root.updateMatrixWorld(true);
    const front = L.frontAxle.clone().sub(L.headTop).addScaledVector(steerAxis,travel)
      .applyAxisAngle(steerAxis,steer).add(L.headTop);
    same(world(rig.frontWheel),front);
    const rear = world(rig.rearWheel);
    near(rear.y,L.rearAxle.y+travel);
    near(rear.distanceTo(L.pivot),L.rearAxle.distanceTo(L.pivot));
    same(world(shock.upper),L.shockTop);
    near(world(shock.lower).distanceTo(L.pivot),L.shockBottom.distanceTo(L.pivot));
    assert.ok(shock.userData.length < previousShock);
    previousShock = shock.userData.length;
    near(rig.frontSprocket.rotation.z,3*roll);
    checkChain(get);
    model.root.traverse(node => {
      assert.ok(node.matrixWorld.elements.every(Number.isFinite),node.name);
      if (node.isInstancedMesh) assert.ok(node.instanceMatrix.array.every(Number.isFinite),node.name);
    });
  }
  const stand = bounds(get('sidestand'));
  near(stand.min.y,0,.012);
  assert.ok(stand.min.z<-.25);
  model.pose(BikeModel.defaultState());

  model.setExplode(1,new Set(['bodywork']));
  for (const {group,object,basePos} of model.parts) {
    if (group==='bodywork') assert.ok(object.position.distanceTo(basePos)>.001);
    else same(object.position,basePos);
  }
  model.setExplode(1);
  for (const {object,basePos,id} of model.parts) assert.ok(object.position.distanceTo(basePos)>.001,id);
  model.setExplode(0);
  model.root.updateMatrixWorld(true);
  for (const [node,original] of restMatrix) {
    for (let i=0;i<16;i++) near(node.matrixWorld.elements[i],original.elements[i]);
  }
  const result = { assemblies:model.parts.length, references:references.length, triangles:countTriangles(model.root) };
  model.dispose();
  return result;
}

for (const color of [0,1]) {
  const high = checkModel(color,1), low = checkModel(color,.4);
  assert.equal(high.assemblies,low.assemblies);
  assert.equal(high.references,low.references);
  assert.ok(low.triangles<high.triangles);
  console.log(`Vitpilen geometry passed for scheme ${color}`,{ high, low });
}
