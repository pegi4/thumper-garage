// Integrated CPU-only Fazer geometry and rig acceptance test.
import assert from 'node:assert/strict';
import { Box3, Matrix4, Raycaster, Vector3 } from 'three';
import bike from '../src/bikes/fz6.js';
import { makeLayout } from '../src/bikes/fz6/layout.js';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles, setDetail } from '../src/core/primitives.js';
import { fz6 } from '../src/data/fz6.js';
import { PartStyler } from '../src/core/picking.js';

const L = makeLayout();
const near = (a,b,tolerance=1e-6) => assert.ok(Math.abs(a-b) < tolerance, `${a} vs ${b} (tolerance ${tolerance})`);
const same = (a,b) => near(a.distanceTo(b),0);
const bounds = node => new Box3().setFromObject(node,true);
const world = node => node.getWorldPosition(new Vector3());
const tau = 2*Math.PI;

function checkRotors(get) {
  const ray = new Raycaster();
  for (const [end,radius,sign] of [['front_left',.149,-1],['front_right',.149,1],['rear',.1225,1]]) {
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
  for (const [end,teeth] of [['front',16],['rear',46]]) {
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
  const {geometry:g,rig,root} = model;
  const get = id => model.partById.get(id).object;
  const chassis = fz6.chassis;
  same(g.frontAxle,L.frontAxle);
  same(g.rearAxle,L.rearAxle);
  same(g.swingarmPivot,L.pivot);
  same(g.footpeg,L.peg);
  near(g.seat.y,chassis.seat_height_mm/1000);
  near(g.wheelbase,chassis.wheelbase_mm/1000);
  near(g.trail,chassis.trail_mm/1000);
  near(g.rakeDeg,chassis.rake_deg);
  near(g.massKg,chassis.wet_weight_kg);
  near(g.frontTravel,.130);
  near(g.rearTravel,.130);
  const size = bounds(root).getSize(new Vector3());
  near(size.x,chassis.length_mm/1000,.006);
  near(size.z,chassis.width_mm/1000,.002);
  near(size.y,chassis.height_mm/1000,.005);
  for (const [end,width] of [['front',.120],['rear',.180]]) {
    const tyre = bounds(get(end+'_tire'));
    near(tyre.min.y,0,.001);
    near(tyre.max.z-tyre.min.z,width);
  }
  const ground = Math.min(...['header','sump','centerstand','sidestand','exhaust_catalyst']
    .map(id=>bounds(get(id)).min.y));
  near(ground,chassis.ground_clearance_mm/1000,.003);
  checkRotors(get);
  const styler = new PartStyler();
  styler.setModel(model);
  const meshes = model.pickables();
  const materials = new Map(meshes.map(m=>[m,m.material]));
  const finish = fz6.colors[colorIndex];
  const trim = colorIndex===0 ? '#10152c' : finish.secondary;
  const painted = ['fuel_tank','grab_rail','fairing_left','fairing_right','side_panel_left','side_panel_right'];
  for (const [id,color] of [...painted.map(id=>[id,finish.primary]), ['front_rim',finish.rims],
    ['rear_rim',finish.rims], ['front_fender',trim], ['fairing_upper',trim]]) {
    assert.ok(styler.meshesOf(id).some(m=>'#'+m.material.color.getHexString()===color),id);
  }
  const reference=id=>model.partById.get(id).info.partNo;
  assert.equal(reference('fuel_tank'),'5VX-Y2410-30-'+['02','06','07'][colorIndex]);
  assert.equal(reference('grab_rail'),'5VX-24773-00-'+['P1','P4','P5'][colorIndex]);
  assert.equal(reference('front_rim'),'5SL-25168-00-'+(colorIndex?'98':'35'));
  assert.equal(reference('rear_rim'),'5SL-25338-00-'+(colorIndex?'98':'35'));
  for (const {id,info} of model.parts) {
    assert.ok(info.desc && info.massKg>0 && styler.meshesOf(id).length,id);
  }
  const rest = new Map();
  root.updateMatrixWorld(true);
  root.traverse(node=>{
    if (node.isMesh) {
      assert.ok(materials.has(node),node.name);
      for (const data of Object.values(node.geometry.attributes)) {
        assert.ok(data.array.every(Number.isFinite),node.userData.partId);
      }
    }
    rest.set(node,{world:node.matrixWorld.clone(),instances:node.instanceMatrix?.array.slice(),
      positions:node.geometry?.attributes.position.array.slice()});
  });
  styler.apply(p=>styler.isShell(p.id)?'xray':'normal');
  for (const id of ['case_upper','cylinder_head','fuel_tank','clutch_cover']) {
    assert.ok(styler.isShell(id) && styler.meshesOf(id).every(m=>m.material.transparent),id);
  }
  const direction = new Vector3(-Math.sin(L.rake),Math.cos(L.rake),0);
  const light = get('headlight_left');
  const fixed = world(light);
  for (let i=0;i<=36;i++) {
    const t=i/36, steer=(2*t-1)*35*Math.PI/180, gear=Math.min(6,1+Math.floor(i/6));
    model.pose({steer,gear,throttle:t,frontTravel:.13*t,rearTravel:.13*t,clutch:t,
      frontBrake:t,rearBrake:t,sidestand:t,frontWheelAngle:-6*t,rearWheelAngle:-5*t,
      crankAngle:2*tau*t,rpm:12000*t,speed:30*t});
    root.updateMatrixWorld(true);
    same(world(rig.frontWheel),L.frontAxle.clone().sub(L.headTop).addScaledVector(direction,.13*t)
      .applyAxisAngle(direction,steer).add(L.headTop));
    same(world(light),fixed);
    near(world(rig.rearWheel).y,L.rR+.13*t);
    near(world(rig.rearWheel).distanceTo(L.pivot),.590);
    near(rig.frontSprocket.rotation.z,-5*t*46/16);
    same(world(rig.extra.pushrod),get('rear_brake_pedal').localToWorld(new Vector3(.006,-.050,-.009)));
    near(get('rear_brake_pedal').rotation.z,-.26-.115*t);
    near(get('front_brake_lever').getObjectByName('brake_blade_pivot').rotation.y,-.21*t);
    near(rig.crank.rotation.z,-2*tau*t);
    for (const {piston,conrod} of rig.extra.four.cylinders) near(world(piston).distanceTo(world(conrod)),.088);
    for (const id of ['piston_1','piston_4','main_gear_'+gear,'counter_gear_'+gear]) {
      assert.ok(styler.isInternal(id) && styler.meshesOf(id).every(m=>m.visible && !m.material.transparent),id);
    }
    checkChain(get);
    root.traverse(node=>{
      assert.ok(node.matrixWorld.elements.every(Number.isFinite),node.name);
      if (node.isInstancedMesh) assert.ok(node.instanceMatrix.array.every(Number.isFinite),node.name);
    });
  }
  near(bounds(get('sidestand')).min.y,0,.015);
  styler.dispose();
  assert.ok(meshes.every(m=>materials.get(m)===m.material && m.visible));
  model.pose({...BikeModel.defaultState(),speed:0});
  model.setExplode(1);
  for (const {object,basePos,id} of model.parts) assert.ok(object.position.distanceTo(basePos)>.001,id);
  model.setExplode(0);
  root.updateMatrixWorld(true);
  for (const [node,base] of rest) {
    const label=node.userData.partId??node.name;
    const matches=(a,b)=>assert.ok(a.length===b.length && a.every((v,i)=>Math.abs(v-b[i])<1e-6),label);
    matches(node.matrixWorld.elements,base.world.elements);
    if (base.instances) matches(node.instanceMatrix.array,base.instances);
    if (base.positions) matches(node.geometry.attributes.position.array,base.positions);
  }
  const result={colorIndex,detail,parts:model.parts.length,meshes:meshes.length,triangles:countTriangles(root),
    size:size.toArray(),ground};
  model.dispose();
  return result;
}
for (const color of [0,1,2]) {
  const high=checkModel(color,1), low=checkModel(color,.4);
  assert.equal(high.parts,low.parts);
  assert.ok(high.triangles>low.triangles);
  console.log(high,low);
}
