import assert from 'node:assert/strict';
import { Box3, DoubleSide, Raycaster, Vector3 } from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles } from '../src/core/primitives.js';
import { vit401g2 } from '../src/data/vit401g2.js';
import { makeLayout, V } from '../src/bikes/vit401g2/layout.js';
import { buildChassis, poseChassis } from '../src/bikes/vit401g2/chassis.js';
import { buildBody } from '../src/bikes/vit401g2/body.js';
import { buildEngine, poseEngine } from '../src/bikes/vit401g2/engine.js';
import { buildControls, poseControls, vit2Display, instrumentAspect } from '../src/bikes/vit401g2/controls.js';

const b=new BikeModel({id:'vit401g2-controls-check',name:'Vitpilen 401'});
const L=makeLayout(), S=vit401g2;
const add=def=>b.addPart(def);
const part=(id,name,group,object,explode,desc,material,massKg,parent=b.root)=>
  add({id,name,group,object,explode,parent,info:{desc,material,massKg}});
const ctx={b,L,S,C:S.colors[0],add,part,colorIndex:0};
buildEngine(ctx);
buildChassis(ctx);
buildBody(ctx);
const existing=new Set(b.parts);
buildControls(ctx);
b.geometry.rearAxle.copy(L.rearAxle);
b.geometry.swingarmPivot.copy(L.pivot);
b.onPose=state=>{
  poseEngine(state,b,L);
  poseChassis(state,ctx);
  poseControls(state,b,ctx);
};
b.finalize();

const object=id=>b.partById.get(id).object;
const bbox=id=>new Box3().setFromObject(object(id),true);
const tft=object('speedometer').getObjectByName('tft_face');
assert.ok(tft.material.map.isDataTexture);
assert.equal(tft.material.map.image.data.some(value=>value!==0),true);
assert.ok(Math.abs(Math.hypot(...object('speedometer').userData.activeArea)-.127)<1e-10);
const controls=['bar_end_left','bar_end_right','clutch_lever','front_brake_lever','grip_left','grip_right',
  'handlebar','mirror_left','mirror_right','clutch_perch','front_master_cylinder','switch_left','switch_right','speedometer'];
const atRest=controls.reduce((bounds,id)=>bounds.union(bbox(id)),new Box3());
assert.ok(Math.abs(atRest.getSize(new Vector3()).z-.820)<.004,`Widest control dimension ${atRest.getSize(new Vector3()).z}`);
assert.ok(atRest.max.y>1.28 && atRest.max.y<1.32,`Mirror crest ${atRest.max.y}`);
assert.ok(bbox('mirror_right').max.z < bbox('bar_end_right').max.z);
assert.ok(bbox('mirror_left').min.z > bbox('bar_end_left').min.z);

const line=(id)=>object(id).userData.guides;
const near=(a,b,tolerance=1e-6)=>assert.ok(a.distanceTo(b)<tolerance,`${a.toArray()} not near ${b.toArray()}`);
const world=(carrier,point)=>carrier.localToWorld(point.clone());
const verifyEnds=()=>{
  near(line('front_brake_hose').at(-1),world(ctx.frontUnsprung,L.frontBanjo));
  near(line('rear_brake_hose').at(-1),world(ctx.rearUnsprung,L.rearBanjo));
  near(line('front_master_hose')[0],world(ctx.steered,ctx.controls.right.port));
  near(line('clutch_cable')[0],world(ctx.steered,ctx.controls.left.port));
  near(line('clutch_inner_wire').at(-1),world(b.nodes.get('release'),V(.017,.011,-.005)));
};
const rod=object('shift_rod');
const bodyPanels=['fuel_tank','tank_cover','tank_cover_l','tank_cover_r'];
const cast=new Raycaster();
const down=V(0,-1), rayStart=V(0,0);
const vertex=V(0,0);
const overlap=new Set();
const panelMaterials=new Map();
for (const panel of bodyPanels) object(panel).traverse(mesh=>{
  if (!mesh.isMesh) return;
  if (!panelMaterials.has(mesh.material)) panelMaterials.set(mesh.material,mesh.material.side);
  mesh.material.side=DoubleSide;
});
function testClearance(id,panel) {
  const panelBounds=bbox(panel);
  if (!bbox(id).intersectsBox(panelBounds)) return;
  object(id).traverse(mesh=>{
    if (!mesh.isMesh) return;
    const positions=mesh.geometry.attributes.position;
    for(let i=0;i<positions.count;i+=3) {
      vertex.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
      if (!panelBounds.containsPoint(vertex)) continue;
      rayStart.set(vertex.x,panelBounds.max.y+.001,vertex.z);
      cast.set(rayStart,down);
      cast.far=rayStart.y-vertex.y;
      // Coincident edges of adjacent triangles count as one crossing.
      const hits=cast.intersectObject(object(panel),true);
      const crossings=hits.filter((hit,j)=>!j || hit.distance-hits[j-1].distance>1e-6);
      if (crossings.length%2) overlap.add(id+'/'+panel);
    }
  });
}
for (const steer of [-32,-24,-16,-8,0,8,16,24,32]) {
  for (const travel of [0,.075,.150]) {
    const shiftPedal=steer%3, rearBrake=travel/.15;
    b.pose({steer:steer*Math.PI/180,frontTravel:travel,rearTravel:travel,throttle:rearBrake,
      frontBrake:rearBrake,rearBrake,shiftPedal,clutch:rearBrake});
    verifyEnds();
    for (const id of controls) for (const panel of bodyPanels) {
      testClearance(id,panel);
    }
    const pedal=b.nodes.get('shiftPedal'), actuator=b.nodes.get('shiftActuator');
    const toe=world(pedal,V(.021,-.025,.003)), arm=world(actuator,V(.014,-.040,-.032));
    near(rod.position,toe.clone().lerp(arm,.5));
    const neutral=V(.475,.311,-.171).add(V(.021,-.025,.003))
      .distanceTo(V(.635,.324,-.126).add(V(.014,-.040,-.032)));
    assert.ok(Math.abs(toe.distanceTo(arm)-neutral)<1e-8);
    const clevis=world(b.nodes.get('brakePedal'),V(.486-.528,.303-.297,.155-.169));
    assert.ok(Math.abs(clevis.y-(.303+.006*rearBrake))<1e-8);
    assert.ok(Math.abs(clevis.x-.486)<.002);
    for(const id of ['front_brake_hose','rear_brake_hose','front_master_hose','clutch_cable']) {
      const geometry=object(id).geometry;
      assert.ok(geometry.attributes.position.array.every(Number.isFinite));
      assert.ok(geometry.attributes.normal.array.every(Number.isFinite));
    }
  }
}

for (const [material,side] of panelMaterials) material.side=side;
assert.deepEqual([...overlap],[],'Tank clearance at sampled control surface points');
b.pose({speed:25,rpm:6900,gear:3,frontBrake:1,clutch:1,throttle:1,turnLeft:true,highBeam:true});
assert.ok(ctx.controls.right.blade.rotation.y<0);
assert.ok(ctx.controls.left.blade.rotation.y>0);
assert.ok(b.rig.throttleGrip.rotation.z<0);
assert.equal(tft.userData.instrument.speed,90);
assert.equal(tft.userData.instrument.gear,3);
assert.equal(tft.userData.instrument.rpm,6900);
assert.ok(tft.userData.instrument.left && tft.userData.instrument.beam);
assert.equal(tft.userData.instrument.abs,false);
b.setInstrumentUnits(2.236936,'mph');
b.pose({speed:25,blink:false});
assert.equal(tft.userData.instrument.speed,56);
assert.equal(tft.userData.instrument.unit,'MPH');
assert.equal(tft.userData.instrument.left,false);
b.pose({ignition:false});
assert.equal(tft.userData.instrument.ignition,false);
b.pose({ignition:true,speed:0,rpm:0,gear:0});
assert.ok(tft.userData.instrument.abs && tft.userData.instrument.oil && tft.userData.instrument.engine);

const painted=[];
const context={fillRect(){},clearRect(){},setTransform(){},
  fillText(value){painted.push([value,this.fillStyle]);}};
const canvas={width:400,height:254,getContext:()=>context};
const update=vit2Display(canvas,9500,10400);
assert.equal(instrumentAspect,400/254);
assert.equal(update(64,5200,4,'mph',{highBeam:true}),true);
assert.ok(painted.some(([value])=>value==='64') && painted.some(([value])=>value==='MPH'));
assert.ok(painted.some(([value,color])=>value==='BEAM' && color==='#7aa9ff'));
assert.equal(update(64,5200,4,'mph',{highBeam:true}),false);
assert.equal(update(64,5200,4,'km/h',{highBeam:true}),true);
canvas.width=800;
assert.equal(update(64,5200,4,'km/h',{highBeam:true}),true);

const newParts=b.parts.filter(p=>!existing.has(p));
const triangles=newParts.reduce((sum,p)=>sum+countTriangles(p.object),0);
assert.ok(triangles<58000,`Control/swept geometry triangle budget: ${triangles}`);
console.log(`Vitpilen Gen 2 controls passed. Width ${(atRest.getSize(new Vector3()).z*1000).toFixed(1)} mm, mirror crest ${atRest.max.y.toFixed(3)} m, ${triangles} triangles.`);
