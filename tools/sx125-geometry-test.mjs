// Offline assembled-model check. Direct import keeps it runnable before registry integration.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Matrix4, Raycaster, Vector3 } from 'three';
import bike from '../src/bikes/sx125.js';
import { makeLayout } from '../src/bikes/sx125/layout.js';
import { BikeModel } from '../src/core/bike-model.js';
import { PartStyler } from '../src/core/picking.js';
import { countTriangles, setDetail } from '../src/core/primitives.js';
import { sx125 } from '../src/data/sx125.js';
import { GearHighlight } from '../src/ui/dyno-highlight.js';

const L = makeLayout();
const catalogue = JSON.parse(readFileSync(new URL('../research/aprilia-sx125/parts.json', import.meta.url), 'utf8'));
const oemRows = new Set(catalogue.assemblies.flatMap(a => a.parts
  .filter(p => p.appliesTo?.includes('2021-sx-125-e5-eu-off-road'))
  .map(p => `${a.id} #${p.ref} ${p.partNo}`)));
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b} (tolerance ${tol})`);
const matches = (a, b, tol) => near(a.distanceTo(b), 0, tol);
const world = node => node.getWorldPosition(new Vector3());
const bounds = node => new Box3().setFromObject(node, true);

function checkClearance(model, side, partIds, steeringAngles) {
  const { rig, geometry: g } = model;
  const tyre = model.partById.get(`${side}_tire`).object;
  const wheel = rig[`${side}Wheel`];
  const { radius, beadRadius, width } = tyre.userData;
  const crownBase = (radius + beadRadius) / 2;
  const worldToWheel = new Matrix4(), meshToWheel = new Matrix4();
  const wheelBox = new Box3(), meshBox = new Box3();
  const position = new Vector3(), radial = new Vector3(), origin = new Vector3();
  const ray = new Raycaster(undefined, undefined, 0, .1);
  const parts = partIds.map(id => model.partById.get(id));
  for (const steer of steeringAngles) {
    for (let step = 0; step <= 8; step++) {
      const travel = g[`${side}Travel`] * step / 8;
      model.pose({ ...BikeModel.defaultState(), steer, [`${side}Travel`]: travel });
      model.root.updateMatrixWorld(true);
      wheelBox.setFromObject(tyre);
      worldToWheel.copy(wheel.matrixWorld).invert();
      for (const { id, object } of parts) {
        object.traverse(mesh => {
          if (!mesh.isMesh || mesh.userData.partId !== id) return;
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          if (!meshBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld).intersectsBox(wheelBox)) return;
          meshToWheel.multiplyMatrices(worldToWheel, mesh.matrixWorld);
          const vertices = mesh.geometry.attributes.position;
          for (let i = 0; i < vertices.count; i++) {
            position.fromBufferAttribute(vertices, i).applyMatrix4(meshToWheel);
            const lateral = 2 * Math.abs(position.z) / width;
            const distance = Math.hypot(position.x, position.y);
            if (lateral >= 1 || distance < crownBase) continue;
            // The tread profile is an upper bound used to skip distant vertices.
            // Use an actual carcass triangle to confirm any point near the profile.
            const crown = crownBase + (radius - crownBase) * Math.pow(1 - lateral * lateral, .375);
            if (distance > crown + .001) continue;
            radial.set(position.x, position.y, 0).normalize();
            origin.copy(position).addScaledVector(radial, .1).applyMatrix4(wheel.matrixWorld);
            ray.set(origin, radial.negate().transformDirection(wheel.matrixWorld));
            const hit = ray.intersectObject(tyre, false)[0];
            if (hit) assert.ok(.1 - hit.distance < .001,
              `${side} tyre intersects ${id} by ${((.1 - hit.distance) * 1000).toFixed(2)} mm at steer ${steer}, travel ${travel}`);
          }
        });
      }
    }
  }
  model.pose(BikeModel.defaultState());
}

function checkModel(colorIndex, detail) {
  setDetail(detail);
  const model = bike.build({ specs: sx125, colorIndex });
  const { geometry: g, rig } = model;
  const part = id => model.partById.get(id).object;
  assert.equal(model.id, sx125.id);
  assert.equal(model.name, sx125.name);
  assert.equal(typeof model.createInstrumentDisplay, 'function');
  const { rims, tyres, exhaust } = model.completeSlots;
  for (const id of [...rims.frontPartIds, ...rims.rearPartIds, tyres.frontTyrePartId, tyres.rearTyrePartId,
    ...exhaust.stockNodes, ...exhaust.headerNodes]) assert.ok(model.partById.has(id), `Workshop slot references ${id}`);
  matches(g.frontAxle, L.frontAxle);
  matches(g.rearAxle, L.rearAxle);
  matches(g.swingarmPivot, L.pivot);
  matches(g.seat, new Vector3(.62, .880, 0));
  matches(g.footpeg, L.peg);
  near(g.massKg, 134);
  near(g.comHeight, .56);
  near(g.wheelbase, 1.430);
  near(g.frontTravel, .240);
  near(g.rearTravel, .210);
  near(world(rig.steer).x + world(rig.steer).y * Math.tan(L.rake) - g.wheelbase, .095);
  for (const id of ['front_tire', 'rear_tire']) near(bounds(part(id)).min.y, 0, .002);
  near(part('front_disc').userData.radius, .150);
  near(part('rear_disc').userData.radius, .110);
  assert.ok(bounds(part('front_disc')).max.z < 0 && bounds(part('rear_disc')).min.z > 0);
  assert.ok(bounds(part('rear_sprocket')).max.z < 0 && bounds(part('muffler')).min.z > 0);
  assert.ok(bounds(part('footpeg_right')).containsPoint(g.footpeg));
  assert.ok(bounds(part('grip_right')).containsPoint(g.grip));
  const muffler = part('muffler');
  matches(muffler.localToWorld(muffler.userData.outlet.pos.clone()), g.exhaustOutlet);
  const size = bounds(model.root).getSize(new Vector3());
  near(size.x, sx125.chassis.length_mm / 1000, .04);
  near(size.z, sx125.chassis.width_mm / 1000, .04);

  const ray = new Raycaster();
  for (const [side, sign] of [['left', -1], ['right', 1]]) {
    const caseHalf = part(`crankcase_${side}`);
    for (const mount of [L.frontMount, L.rearMount]) {
      ray.set(new Vector3(mount.x, mount.y, sign * .15), new Vector3(0, 0, -sign));
      assert.ok(ray.intersectObject(caseHalf, true).every(hit => hit.distance > .15), `${side} engine mount bore`);
      const hardware = ray.intersectObjects([part('frame'), part('frame_fasteners')], true)[0];
      assert.equal(hardware?.object.userData.partId, 'frame_fasteners', `${side} tool access at x=${mount.x}`);
      assert.ok(hardware.point.z * sign > .092);
      ray.set(new Vector3(mount.x + .0105, mount.y, sign * .15), new Vector3(0, 0, -sign));
      near(ray.intersectObject(caseHalf, true)[0]?.point.z, sign * .083);
      assert.ok(ray.intersectObject(part('frame'), true).some(hit => Math.abs(hit.point.z - sign * .092) < 1e-6));
    }
    // Check clearance for the socket wall up to the face of the recessed cheek.
    ray.far = .057;
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      const x = L.rearMount.x + .0115 * Math.cos(angle);
      const y = L.rearMount.y + .0115 * Math.sin(angle);
      ray.set(new Vector3(x, y, sign * .15), new Vector3(0, 0, -sign));
      assert.equal(ray.intersectObject(part('frame'), true).length, 0, `${side} socket clearance at ${angle}`);
    }
    ray.far = Infinity;
  }
  for (const [id, point, forward] of [['headlight', g.headlight, 1], ['tailLight', g.tailLight, -1]]) {
    assert.ok(bounds(part(id)).containsPoint(point));
    const direction = new Vector3(-forward, 0, 0);
    ray.set(point.clone().addScaledVector(direction, -.5), direction);
    const hit = ray.intersectObject(model.root, true)[0];
    assert.equal(hit?.object.userData.partId, id);
    assert.equal(hit.object.name, 'lens');
  }

  const seatRayOrigin = g.seat.clone().add(new Vector3(0, .15, 0));
  ray.set(seatRayOrigin, new Vector3(0, -1, 0));
  const seatHit = ray.intersectObject(model.root, true)[0];
  assert.equal(seatHit?.object.userData.partId, 'seat');
  near(seatHit.point.y, g.seat.y, .010);

  const throttleBody = part('throttle_body');
  const lowerCables = part('control_cables_lower');
  for (const [x, y] of [[.609, .612], [.597, .604]]) {
    ray.set(new Vector3(x, y, .10), new Vector3(0, 0, -1));
    const actuatorFace = ray.intersectObject(throttleBody, true)[0];
    assert.ok(actuatorFace, `Throttle actuator face at ${x}, ${y}`);
    assert.ok(ray.intersectObject(lowerCables, true).some(hit => Math.abs(hit.distance - actuatorFace.distance) < .002),
      `Cable terminates against the throttle actuator at ${x}, ${y}`);
  }

  const stand = part('sidestand');
  model.pose({ sidestand: 1 });
  const deployedStand = bounds(stand);
  near(deployedStand.min.y, 0, .025);
  assert.ok(deployedStand.min.z < stand.position.z - .070, 'The lowered left sidestand supports the bike outboard');
  model.pose({ sidestand: 0 });

  const styler = new PartStyler();
  styler.setModel(model);
  const meshes = model.pickables();
  const original = new Map(meshes.map(mesh => [mesh, mesh.material]));
  model.root.traverse(node => {
    if (node.isMesh) assert.ok(original.has(node), `Visible mesh ${node.name} must belong to a selectable part`);
  });
  let references = 0;
  for (const { id, info } of model.parts) {
    assert.ok(info.desc, id);
    assert.ok(styler.meshesOf(id).length, `${id} must be selectable`);
    if (!info.partNo) continue;
    assert.ok(oemRows.has(`${info.fiche} ${info.partNo}`), `${id} has a 2021 Euro 5 SX fiche row`);
    references++;
  }
  assert.ok(references >= 95);
  for (const id of ['frontFender', 'headlightMask']) {
    assert.equal(Boolean(model.partById.get(id).info.partNo), colorIndex === 0, `${id} has a catalogue number for the black finish`);
  }
  for (const mesh of meshes) {
    assert.ok(model.partById.has(mesh.userData.partId));
    for (const [key, attr] of Object.entries(mesh.geometry.attributes)) {
      assert.ok(attr.array.every(Number.isFinite), `${mesh.userData.partId} ${key}`);
    }
  }

  const inspected = 'radiatorShroud_right';
  styler.apply(p => p.id === inspected ? 'normal' : 'ghost');
  assert.ok(styler.meshesOf(inspected).every(mesh => mesh.material === original.get(mesh) && mesh.visible));
  assert.ok(styler.meshesOf('frame').every(mesh => mesh.material.transparent));
  assert.ok(styler.isShell('clutch_cover'));
  styler.apply(p => styler.isShell(p.id) ? 'xray' : 'normal');
  assert.ok(styler.meshesOf('clutch_cover').every(mesh => mesh.material.transparent));

  const glow = new GearHighlight();
  const forkRest = rig.frontWheel.position.clone();
  const rearRest = g.rearAxle.clone();
  const frontDirection = new Vector3(-Math.sin(L.rake), Math.cos(L.rake), 0);
  const frontLocal = g.frontAxle.clone().sub(L.headTop);
  const headlight = part('headlight'), tailLight = part('tailLight');
  const headlightAroundSteer = g.headlight.clone().sub(L.headTop);
  const headlightAnchor = headlight.worldToLocal(g.headlight.clone());
  const tailLightAnchor = tailLight.worldToLocal(g.tailLight.clone());
  let shockLength = Infinity;
  for (let i = 0; i <= 36; i++) {
    const phase = i / 36;
    const gear = Math.min(6, Math.floor(i / 6) + 1);
    const steer = (phase * 2 - 1) * .68;
    const frontTravel = g.frontTravel * phase, rearTravel = g.rearTravel * phase;
    model.pose({ steer, frontTravel, rearTravel, gear, throttle: phase, clutch: phase,
      frontBrake: phase, rearBrake: phase, sidestand: phase, speed: 20 * phase, rpm: 10000 * phase,
      crankAngle: phase * 4 * Math.PI, frontWheelAngle: -6 * phase, rearWheelAngle: -5 * phase });
    model.root.updateMatrixWorld(true);
    matches(rig.frontWheel.position, forkRest);
    const frontAxle = frontLocal.clone().addScaledVector(frontDirection, frontTravel);
    matches(world(rig.frontWheel), frontAxle.applyAxisAngle(frontDirection, steer).add(L.headTop));
    matches(headlight.localToWorld(headlightAnchor.clone()), headlightAroundSteer.clone().applyAxisAngle(frontDirection, steer).add(L.headTop));
    matches(tailLight.localToWorld(tailLightAnchor.clone()), g.tailLight);
    near(world(rig.rearWheel).y, rearRest.y + rearTravel);
    near(world(rig.rearWheel).distanceTo(L.pivot), rearRest.distanceTo(L.pivot));
    near(world(rig.conrod).distanceTo(world(rig.piston)), .095);
    near(rig.frontSprocket.rotation.z, -5 * phase * 62 / 13);
    const shock = part('rear_shock');
    matches(world(shock.upper), L.shockTop);
    assert.ok(shock.userData.length < shockLength);
    shockLength = shock.userData.length;
    const gears = [`gear_${gear}_input`, `gear_${gear}_output`];
    for (const id of gears) assert.ok(styler.isInternal(id) && styler.meshesOf(id).every(mesh => mesh.visible && !mesh.material.transparent));
    assert.deepEqual(GearHighlight.gearObjects(model, gear), gears.map(part));
    assert.equal(glow.set(model, gear), 2);
    assert.equal(model.pickables().length, meshes.length);
    model.root.traverse(node => {
      assert.ok(node.matrixWorld.elements.every(Number.isFinite), node.name);
      if (node.isInstancedMesh) assert.ok(node.instanceMatrix.array.every(Number.isFinite), node.name);
    });
  }
  assert.equal(glow.set(model, 0), 0);
  glow.mat.dispose();
  styler.dispose();
  assert.ok(meshes.every(mesh => mesh.material === original.get(mesh) && mesh.visible));

  model.pose(BikeModel.defaultState());
  model.setExplode(1, new Set(['bodywork']));
  for (const { id, group, object, basePos } of model.parts) {
    if (group === 'bodywork') assert.ok(object.position.distanceTo(basePos) > .001, id);
    else matches(object.position, basePos);
  }
  model.setExplode(1);
  for (const { id, object, basePos } of model.parts) assert.ok(object.position.distanceTo(basePos) > .001, id);
  model.setExplode(0);
  for (const { object, basePos } of model.parts) matches(object.position, basePos);

  const colorPart = model.partById.get('radiatorShroud_right');
  const result = { assemblies: model.parts.length, references, meshes: meshes.length, triangles: countTriangles(model.root),
    length: size.x, width: size.z, heightWithMirrors: size.y,
    shroudColor: styler.meshesOf(colorPart.id)[0].material.color.getHex(), shroudPartNo: colorPart.info.partNo };
  checkClearance(model, 'front', ['frontFender', 'headlightMask', 'radiator', 'radiatorShroud_left', 'radiatorShroud_right', 'frame'], [-.68, -.34, 0, .34, .68]);
  checkClearance(model, 'rear', ['rearFender', 'tailTidy', 'frame', 'swingarm', 'shock_arm', 'airbox', 'battery', 'battery_holder', 'main_harness', 'header', 'muffler'], [0]);
  model.dispose();
  return result;
}

const red = { high: checkModel(0, 1), low: checkModel(0, .4) };
const rally = { high: checkModel(1, 1), low: checkModel(1, .4) };
for (const finish of [red, rally]) {
  assert.equal(finish.high.assemblies, finish.low.assemblies);
  assert.equal(finish.high.references, finish.low.references);
  assert.equal(finish.high.shroudColor, finish.low.shroudColor);
  assert.ok(finish.low.triangles < finish.high.triangles);
}
assert.equal(red.high.assemblies, rally.high.assemblies);
assert.notEqual(red.high.shroudColor, rally.high.shroudColor);
assert.notEqual(red.high.shroudPartNo, rally.high.shroudPartNo);
console.log('SX 125 assembled geometry, controls, six gears, explosion and OEM references passed', { red, rally });
