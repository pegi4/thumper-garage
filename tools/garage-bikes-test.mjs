// The garage UI against the real parts and specs of every bike: what the take-apart slider leaves inside the engine,
// and that no part card or spec sheet falls back to a raw data key.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { BIKES } from '../src/bikes/registry.js';
import { PartStyler } from '../src/core/picking.js';
import { specsFor } from '../src/data/specs.js';
import { DETAILS } from '../src/ui/inspector.js';
import { StripDown } from '../src/ui/strip-down.js';

// No pixels required for the decal generators.
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /create(Linear|Radial)Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };

const REACH = 0.4; // m from the crank and piston; the largest cases here end at 0.36
const LABELS = new Set([...readFileSync(new URL('../src/ui/spec-sheet.js', import.meta.url), 'utf8').match(/const LABELS = \{([\s\S]*?)\n\};/)[1].matchAll(/(\w+): '/g)].map((m) => m[1]));
const SKIP = new Set(['torque_curve', 'spark_cut', 'stockExhaustId']); // not shown

for (const b of BIKES) test(b.id, async () => {
  const specs = specsFor(b.id);
  const model = await (await b.load()).default.build({ THREE: T, specs });
  model.root.updateMatrixWorld(true);
  const styler = new PartStyler(); styler.setModel(model);
  const strip = new StripDown({ explode: { refresh() {} }, styler });

  // Taking the bike apart sends the wheels the same way however far they have turned.
  const wheelParts = model.parts.filter(p => p.parentObject === model.rig.frontWheel || p.parentObject === model.rig.rearWheel);
  const places = () => { model.root.updateMatrixWorld(true); return wheelParts.map(p => p.object.getWorldPosition(new T.Vector3())); };
  model.setExplode(1);
  const fresh = places();
  model.pose({ frontWheelAngle: -362, rearWheelAngle: -311 });
  const turned = places();
  assert.ok(wheelParts.length > 3 && turned.every((v, i) => v.distanceTo(fresh[i]) < 1e-3), 'wheel parts fly off when the wheels have turned');
  model.pose({ frontWheelAngle: 0, rearWheelAngle: 0 });
  model.setExplode(0);
  model.root.updateMatrixWorld(true);

  const core = new T.Box3().expandByObject(model.rig.crank).expandByObject(model.rig.piston);
  const c = core.getCenter(new T.Vector3());
  const strays = [], inside = { normal: [], xray: [] };
  for (const p of model.parts) {
    const style = strip.style(p, 4);
    if (style === 'hidden') continue;
    inside[style].push(p.id);
    const box = new T.Box3();
    for (const m of styler.meshesOf(p.id)) box.expandByObject(m, true);
    if (box.isEmpty()) continue;
    const far = Math.hypot(Math.max(c.x - box.min.x, box.max.x - c.x), Math.max(c.y - box.min.y, box.max.y - c.y));
    if (far > REACH) strays.push(`${p.id} ${far.toFixed(2)} m`);
  }
  assert.deepEqual(strays, [], 'parts left hanging away from the engine at the Inside stop');
  for (const want of [/^crank/, /^piston/, /^conrod/, /gear|countershaft/, /rotor/, /spark_plug/]) assert.ok(inside.normal.some((id) => want.test(id)), `${want} is on show inside`);
  for (const want of [/case/, /cylinder/, /clutch_cover/]) assert.ok(inside.xray.some((id) => want.test(id)), `${want} turns to glass`);

  const plain = new Set(['desc', 'material', 'massKg', 'spec']);
  const raw = new Set(model.parts.flatMap((p) => Object.entries(p.info || {}).filter(([k, v]) => v != null && typeof v !== 'object' && !plain.has(k) && !DETAILS[k]).map(([k]) => k)));
  assert.deepEqual([...raw], [], 'part card rows without a readable label');
  const keys = new Set();
  const walk = (o) => { for (const [k, v] of Object.entries(o)) { if (!LABELS.has(k) && !SKIP.has(k)) keys.add(k); if (v && typeof v === 'object' && !Array.isArray(v)) walk(v); } };
  for (const s of ['engine', 'transmission', 'chassis', 'suspension', 'wheels', 'brakes', 'electrical', 'sound']) walk(specs[s] || {});
  assert.deepEqual([...keys], [], 'spec rows without a label in both languages');
});
