import assert from 'node:assert/strict';
import { Box3, Raycaster } from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { f900xr } from '../src/data/f900xr.js';
import { countTriangles, pathLength } from '../src/core/primitives.js';
import { applyConfig, configuredExhaustOutlet, resolveSlots } from '../src/config/slots.js';
import { f900xrWorkshop } from '../src/config/data/f900xr.js';
import { exhaustOptions } from '../src/audio/exhausts.js';
import { buildChassis, poseChassis } from '../src/bikes/f900xr/chassis.js';
import { buildEngine } from '../src/bikes/f900xr/engine.js';
import { buildBody } from '../src/bikes/f900xr/body.js';
import { buildSystems } from '../src/bikes/f900xr/systems.js';
import { makeLayout, V } from '../src/bikes/f900xr/layout.js';
import { coolantRoutes } from '../src/bikes/f900xr/systems-cooling.js';
import { tankPumpFlange } from '../src/bikes/f900xr/systems-intake.js';
import { f900xrExhaust, f900xrSlots } from '../src/bikes/f900xr/workshop.js';

const b = new BikeModel({ id:'f900xr',name:'F 900 XR' }), L = makeLayout();
const part = (id,name,group,object,explode,desc,material,massKg,parent=b.root) =>
  b.addPart({ id,name,group,object,explode,parent,info:{desc,material,massKg} });
const ctx = { b,L,part,S:f900xr,C:{ frame:'#282829',rims:'#b9bcc0',primary:'#efefef',secondary:'#404044',seat:'#202022' },colorIndex:0 };
buildSystems(ctx);
const systems = b.parts.slice();
buildChassis(ctx);
buildEngine(ctx);
buildBody(ctx);
b.geometry.rearAxle.copy(L.rearAxle);
b.geometry.swingarmPivot.copy(L.pivot);
b.completeSlots = f900xrSlots;
b.geometry.exhaustOutlet.copy(L.outlet);
b.onPose = state => poseChassis(state,ctx);
b.finalize();

const obj = id => b.partById.get(id).object;
const bounds = id => new Box3().setFromObject(obj(id),true);
const same = (a,v) => assert.ok(a.distanceTo(v)<1e-8,`${a.toArray()} vs ${v.toArray()}`);
const last = path => path.at(-1);
const slot = f900xrSlots.exhaust;
const { primary,collector,catalyst,link } = f900xrExhaust;
assert.equal(primary.length,2);
assert.equal(slot.cans.length,1);
assert.equal(slot.side,'right');
assert.ok(slot.canMount.dir.dot(slot.canMount.up)<1e-8);
for (const [i,path] of primary.entries()) {
  same(path[0], L.exhaustPorts[i]);
  same(slot.ports[i].pos,path[0]);
  same(slot.ports[i].dir,path[1].clone().sub(path[0]).normalize());
  same(last(path),collector[0]);
  assert.ok(pathLength(path)>=.40 && pathLength(path)<.80);
}
same(last(collector),catalyst[0]);
same(last(catalyst),link[0]);
same(last(link),L.mufflerIn);
same(obj('muffler').userData.inlet,L.mufflerIn);
same(obj('silencer_end_cap').userData.outlet,L.outlet);
assert.equal(obj('silencer_end_cap').userData.outlets.length,2);
assert.equal(obj('exhaust_heat_shield').userData.screwSeats.length,5);
assert.equal(obj('silencer_protection').userData.screwSeats.length,1);
assert.ok(Math.abs(pathLength(catalyst)-.255)<.005);
for (const id of [...slot.stockNodes,...slot.headerNodes,...slot.linkNodes]) assert.ok(b.partById.has(id),id);
assert.ok(slot.headerPaths.every(p=>b.partById.has(p.partId)&&p.points.length>=2));
const resolvedSlots = resolveSlots(b);
assert.equal(resolvedSlots,f900xrSlots);
for (const option of exhaustOptions('f900xr')) {
  const visual = f900xrWorkshop.exhaustVisual(option);
  const applied = applyConfig(b,resolvedSlots,{ exhaust:{ ...option,visual } });
  assert.deepEqual(applied.hidden,[],option.id);
  assert.deepEqual(applied.runtime,[],option.id);
  assert.equal(configuredExhaustOutlet(b),null,option.id);
  same(b.geometry.exhaustOutlet,L.outlet);
  assert.ok(slot.stockNodes.every(id=>obj(id).visible),option.id);
  assert.equal(applied.notes.length,option.id==='f900xr-stock' ? 0 : 1);
}

assert.deepEqual(obj('radiator').userData.coreDimensions,[.044,.210,.350]);
assert.ok(bounds('radiator').max.z<.190);
same(coolantRoutes.hot.at(-1),obj('radiator').userData.necks.hot);
same(coolantRoutes.cold[0],obj('radiator').userData.necks.cold);
same(last(coolantRoutes.cold),V(1.035,.350,.135));
same(coolantRoutes.pump[0],V(1.018,.397,.131));
same(last(coolantRoutes.pump),V(1.076,.501,.104));
same(coolantRoutes.return[0],last(coolantRoutes.pump));
assert.equal(obj('throttle_body').userData.boreDiameter,.048);
assert.equal(obj('throttle_body').userData.boreCount,2);
assert.equal(obj('airbox').userData.stackMouths.length,2);
assert.equal(obj('intake_snorkels').userData.inlets.length,2);
const airbox = bounds('airbox').union(bounds('airbox_lid')).union(bounds('air_filter'));
assert.ok(airbox.min.x>.885 && airbox.max.x<1.090,JSON.stringify(airbox));
assert.ok(airbox.max.y<.935 && Math.abs(airbox.max.z)<.135,JSON.stringify(airbox));
same(obj('fuel_pump').userData.flange,tankPumpFlange);
same(obj('fuel_pump').userData.normal,V(0,-1));
for (const [i,p] of obj('ignition_coils').userData.capSeats.entries()) {
  same(p,L.crank.clone().add(V(Math.sin(L.tilt)*.318,Math.cos(L.tilt)*.318,L.cylZ[i])));
}
same(last(obj('main_harness').userData.paths[1]),V(.844,.508,-.040));
const loom = obj('wire_loom').userData.paths;
for (const plug of [
  obj('radiator_fan').userData.connector,obj('fuel_pump').userData.connector,
  obj('throttle_body').userData.connector,...obj('fuel_injectors').userData.connectors,
  ...obj('ignition_coils').userData.connectors,...obj('oxygen_sensors').userData.connectors,
]) assert.ok(loom.some(path=>last(path).distanceTo(plug)<1e-8),plug.toArray().join(','));

let triangles = 0, batches = 0;
for (const p of systems) {
  const tris = countTriangles(p.object);
  assert.ok(p.info.massKg>0 && tris>0,p.id);
  triangles += tris;
  p.object.traverse(o=>{
    if (!o.isMesh) return;
    batches++;
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite),p.id);
  });
}
assert.ok(triangles<110000 && batches<125,'Representative phone geometry budget');

function vertices(object,reference,sdf) {
  let gap = Infinity;
  const v = V(0,0), ref = reference.matrixWorld.clone().invert();
  object.traverse(o=>{
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position, m = ref.clone().multiply(o.matrixWorld);
    for (let i=0;i<pos.count;i++) {
      v.fromBufferAttribute(pos,i).applyMatrix4(m);
      gap = Math.min(gap,sdf(v));
    }
  });
  return gap;
}
const tyre = (r,w) => p => {
  const ratio = Math.min(1,Math.abs(p.z)/w);
  const mid = (.2159+r)/2;
  const treadRadius = mid+(r-mid)*(1-ratio*ratio)**.375;
  return Math.max(Math.hypot(p.x,p.y)-treadRadius,Math.abs(p.z)-w);
};
const armOutline = [[-.65,-.035],[-.65,.032],[-.508,.035],[-.21,.087],
  [-.102,.076],[-.015,.022],[-.015,-.025],[-.2,-.046],[-.516,-.034]];
function polyDistance(p,outline) {
  let inside = false, squared = Infinity;
  for (let i=0;i<outline.length;i++) {
    const [ax,ay] = outline[i], [bx,by] = outline[(i+1)%outline.length];
    if ((ay>p.y)!==(by>p.y) && p.x<(bx-ax)*(p.y-ay)/(by-ay)+ax) inside = !inside;
    const dx = bx-ax, dy = by-ay;
    const t = Math.max(0,Math.min(1,((p.x-ax)*dx+(p.y-ay)*dy)/(dx*dx+dy*dy)));
    squared = Math.min(squared,(p.x-ax-t*dx)**2+(p.y-ay-t*dy)**2);
  }
  return (inside ? -1 : 1)*Math.sqrt(squared);
}
const arm = p => {
  const tuck = Math.max(0,Math.min(1,(p.x+.152)/.1))*.83;
  const track = .139-.153*tuck;
  const rail = Math.max(polyDistance(p,armOutline),Math.abs(Math.abs(p.z)-track)-.014*(1-tuck));
  const crossmember = Math.max(Math.abs(p.x+.219)-.0285,Math.abs(p.y)-.0265,Math.abs(p.z)-.1355);
  const pivot = Math.max(Math.hypot(p.x,p.y)-.026,Math.abs(p.z)-.134);
  return Math.min(rail,crossmember,pivot);
};


const ray = new Raycaster();
const collisionParts = ['valve_cover','cylinder_head','cylinder_block','case_upper','case_lower'];
const facings = collisionParts.map(obj);
function engineClearance(p) {
  ray.set(V(1.4,p.y,p.z),V(-1,0));
  const intersections = ray.intersectObjects(facings,true);
  return intersections.length ? p.x-intersections[0].point.x : Infinity;
}
for (const id of ['header','radiator','radiator_fan']) {
  const clearance = vertices(obj(id),b.root,p=>p.y>.509 && id==='header' ? Infinity : engineClearance(p));
  assert.ok(clearance>.004,`${id} versus the engine: ${clearance}`);
}

const front = ['header','oxygen_sensors','radiator','radiator_cap','radiator_fan','coolant_hoses',
  'thermostat','coolant_reservoir','wire_loom'];
const rear = ['muffler','silencer_end_cap','silencer_protection','silencer_hanger','exhaust_link',
  'exhaust_catalyst','exhaust_heat_shield','battery_holder'];
const frontTyre = tyre(L.rF,.060), rearTyre = tyre(L.rR,.090);
const gaps = { front:{},rear:{},arm:{},fork:{} };
const note = (kind,id,gap,pose) => {
  if (gap<(gaps[kind][id]?.gap??Infinity)) gaps[kind][id] = { gap,pose };
};
for (let i=0;i<=17;i++) {
  for (const steer of [-33,-22,-11,0,11,22,33]) {
    const pose = [i*10,steer];
    b.pose({ steer:steer*Math.PI/180,frontTravel:i*.010,rearTravel:i*.172/17 });
    b.root.updateMatrixWorld(true);
    for (const id of front) {
      note('front',id,vertices(obj(id),b.rig.frontWheel,frontTyre),pose);
      note('fork',id,vertices(obj(id),b.rig.steer,p=>
        Math.max(Math.hypot(p.x-L.offset,Math.abs(p.z)-L.forkZ)-.028,p.y-.025,-p.y-.785)
      ),pose);
    }
    if (steer!==0) continue;
    for (const id of rear) {
      note('rear',id,vertices(obj(id),b.rig.rearWheel,rearTyre),pose);
      note('arm',id,vertices(obj(id),b.rig.swingarm,arm),pose);
    }
  }
}
const minimumGaps = {};
for (const [kind,entries] of Object.entries(gaps)) {
  for (const [id,{gap,pose}] of Object.entries(entries)) {
    assert.ok(gap>.001,`${kind} gap of ${gap} m at ${pose[0]} mm, ${pose[1]}° for ${id}`);
  }
  minimumGaps[kind] = Math.min(...Object.values(entries).map(entry=>entry.gap));
}
console.log({ assemblyParts:systems.length,triangles,batches,minimumGaps });
