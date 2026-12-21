// Exercise production scene assembly and camera math without a WebGL context.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BIKES } from '../src/bikes/registry.js';
import { SPECS } from '../src/data/specs.js';
import { computeKeys } from '../src/bikes/nx650/ctx.js';
import { PartStyler } from '../src/core/picking.js';
import { renderElevation } from '../src/ui/drawing-render.js';

const near = (a, b) => assert.ok(Math.abs(a-b) < 1e-6, `${a} vs ${b}`);
const previous = {};
let target = previous, alpha = .3, color = new THREE.Color(0x003366);
let camera, fail = false, disposed = 0;
const renderer = {
  shadowMap: { enabled: true },
  getRenderTarget: () => target,
  getActiveCubeFace: () => 0,
  getActiveMipmapLevel: () => 0,
  setRenderTarget(t) {
    target = t;
    if (t !== previous) t.addEventListener('dispose', () => ++disposed);
  },
  getClearColor: c => c.copy(color),
  getClearAlpha: () => alpha,
  setClearColor(c, a) { color.set(c); alpha = a; },
  clear() {},
  render(scene, cam) {
    scene.updateMatrixWorld();
    camera = cam;
    camera.updateMatrixWorld();
    scene.children[0].material.addEventListener('dispose', () => ++disposed);
    if (fail) throw new Error('test interruption');
  },
  readRenderTargetPixels() {},
};

// Stub both decal painting during bike construction and PNG encoding.
const context = new Proxy({
  measureText: () => ({ width: 10 }),
  createImageData: (w,h) => ({ data: new Uint8ClampedArray(w*h*4) }),
  getImageData: () => ({ data: new Uint8ClampedArray(4) }),
}, {
  get(target, key) {
    if (/create(Linear|Radial)Gradient|createPattern/.test(String(key))) return () => ({ addColorStop() {} });
    return target[key] ?? (() => {});
  },
});
globalThis.Path2D = class {
  moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {}
  closePath() {} arc() {} rect() {} ellipse() {} addPath() {}
};
globalThis.document = { createElement: () => ({
  style: {}, getContext: () => context, toDataURL: () => 'data:image/png,',
}) };

function draw(model, styler, side) {
  disposed = 0;
  try {
    return renderElevation({ viewer: { renderer }, model, styler, side, width: 256 });
  } finally {
    assert.equal(target, previous);
    assert.equal(alpha, .3);
    assert.equal(color.getHex(), 0x003366);
    assert.equal(renderer.shadowMap.enabled, true);
    assert.equal(disposed, 2);
  }
}

function snapshot(model) {
  const values = [model.explodeT, { ...model.state }];
  model.root.traverse(o => values.push(o.uuid, o.parent?.uuid, o.visible, o.material?.uuid,
    ...o.position, ...o.quaternion, ...o.scale, ...o.matrix.elements, ...o.matrixWorld.elements));
  return values;
}

// Include both instances, discard hidden stock geometry and selection overlays.
const geometry = new THREE.BoxGeometry(1, 1, 1);
const pair = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), 2);
pair.setMatrixAt(1, new THREE.Matrix4().makeTranslation(3, 1, 2));
const root = new THREE.Group(), stash = new THREE.Group();
stash.visible = false;
const glow = new THREE.Mesh(geometry);
glow.userData.dynoGlow = true;
glow.position.x = 100;
stash.position.x = -100;
stash.add(new THREE.Mesh(geometry));
root.add(stash, pair, glow);
const fixture = { root, rig: {}, parts: [] };
assert.deepEqual(draw(fixture).bounds, { minX: -.5, maxX: 3.5, minY: -.5, maxY: 1.5, minZ: -.5, maxZ: 2.5 });
fail = true;
assert.throws(() => draw(fixture), /test interruption/);
fail = false;

// Both steering bearings must follow the front axle when adapting the
// later NX650 reference coordinates to the earlier model's 1,435 mm datum.
const early = computeKeys(SPECS.nx650);
near(early.wb, 1.435);
for (const bearing of [early.headTop, early.headBottom]) {
  assert.ok(Math.abs(bearing.clone().sub(early.steerOrigin).dot(early.n)) < .00001);
}
near(early.A0.x - early.A0.y * early.u.x / early.u.y - early.frontAxle.x, .115);

for (const bike of BIKES) {
  const model = await (await bike.load()).default.build();
  const { wheelbase, frontAxle, rearAxle } = model.geometry;
  near(wheelbase, SPECS[bike.id].chassis.wheelbase_mm / 1000);
  near(frontAxle.x - rearAxle.x, wheelbase);
  if (bike.id === 'nx650') {
    const axle = part => part.getWorldPosition(new THREE.Vector3());
    near(axle(model.rig.frontWheel).x - axle(model.rig.rearWheel).x, wheelbase);
  }
  const rest = draw(model);
  if (bike.id === 'vit401g2') assert.ok(Math.abs(rest.bodyHeight - 1.0484) < .002);
  const styler = new PartStyler();
  styler.setModel(model);
  styler.apply(() => 'hidden');
  model.setExplode(.83, new Set(['wheels', 'controls', 'bodywork']));
  model.pose({ steer: .27, frontTravel: .03, rearTravel: .04, frontWheelAngle: 1, rearWheelAngle: 2 });
  model.root.rotation.y = 1.2;
  model.root.position.x = 12;
  const before = snapshot(model);
  for (const side of ['left', 'right']) {
    const { frame, bounds, width, height, bodyHeight } = draw(model, styler, side);
    near(bodyHeight, rest.bodyHeight);
    for (const k in bounds) near(bounds[k], rest.bounds[k]);
    const { left, right, top, bottom } = frame;
    assert.equal(left > right, side === 'left');
    near(Math.abs(right-left)/width, (top-bottom)/height);
    for (const [x,y,sign] of [[left,bottom,-1],[right,top,1]]) {
      const p = new THREE.Vector3(x,y,bounds.maxZ).project(camera);
      near(p.x, sign);
      near(p.y, sign);
      assert.ok(Math.abs(p.z) < 1);
    }
    assert.ok(bounds.minX < 0 && bounds.maxX > model.geometry.wheelbase);
    assert.ok(bounds.minY < .05 && bounds.maxY > .8);
    assert.deepEqual(snapshot(model), before);
  }
  console.log(bike.id, 'passed');
  styler.dispose();
  model.dispose();
}
