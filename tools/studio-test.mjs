// Garage studio look: shader hooks still match this three.js version, colours are not shifted,
// and the soft floor shadow uses a fair set of light directions. No WebGL needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FINISHES, plastic, powder, rideFinish, setDetailQuality, setStudioLight, thinGlass, withFinish, enhanceMaterials } from '../src/core/materials.js';
import { installStudioToneMapping, lightDirs } from '../src/core/studio.js';

const compile = (mat, lib = 'physical') => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader };
  mat.onBeforeCompile(sh);
  return sh;
};

test('every bike material gets the studio lighting, with and without a finish, and glass', () => {
  const mats = [withFinish(new THREE.MeshStandardMaterial(), 'cast'), withFinish(new THREE.MeshStandardMaterial(), 'none'),
    thinGlass(withFinish(new THREE.MeshPhysicalMaterial({ transmission: 0.9 }), 'none'))];
  for (const m of mats) {
    const f = compile(m).fragmentShader;
    for (const s of ['tdNear(worldNormal, 0.0)', 'tdNear(reflectVec, roughness)', 'tdBlock(worldNormal, 1.0)', 'tdBlock(reflectVec, roughness)', 'reflectedLight.directSpecular *='])
      assert.equal(f.split(s).length - 1, 1, s);
  }
  assert.equal(mats[2].transmission, 0, 'glass never triggers the transmission pass');
});

test('ride mode turns the studio lighting off for already compiled materials', () => {
  const { uniforms } = compile(withFinish(new THREE.MeshStandardMaterial(), 'paint'));
  setStudioLight(false); assert.equal(uniforms.tdStudio.value, 0);
  setStudioLight(true); assert.equal(uniforms.tdStudio.value, 1);
});

test('distant ride batches get every shading term that acts with the detail off', () => {
  const m = withFinish(new THREE.MeshStandardMaterial(), 'tyre'), cast = withFinish(new THREE.MeshStandardMaterial(), 'cast');
  assert.equal(rideFinish(m), null, 'textured detail can not be packed');
  setDetailQuality('low');
  try {
    assert.deepEqual(rideFinish(m), { lift: FINISHES.tyre.lift, tyre: 1, metal: 0, rmax: 1 });
    assert.deepEqual(rideFinish(cast), { lift: 0, tyre: 0, metal: FINISHES.cast.metal, rmax: FINISHES.cast.rmax });
    assert.deepEqual(rideFinish(withFinish(new THREE.MeshStandardMaterial(), 'none')), { lift: 0, tyre: 0, metal: 0, rmax: 1 });
    const foreign = new THREE.MeshStandardMaterial(); foreign.onBeforeCompile = () => {};
    assert.equal(rideFinish(foreign), null);
  } finally { setDetailQuality('high'); }
});

test('studio tone mapping is installed and keeps hue up to the shoulder', () => {
  installStudioToneMapping();
  assert.ok(THREE.ShaderChunk.tonemapping_pars_fragment.includes('const float START = 0.70'));
  // the curve below the shoulder is one common factor for r, g and b
  assert.ok(/color \*= lum \/ \( lum \+ 0\.0\d+ \);/.test(THREE.ShaderChunk.tonemapping_pars_fragment));
});

test('floor shadow directions: weights sum to 1, all from above, any prefix is balanced', () => {
  for (const n of [16, 32, 48]) {
    const d = lightDirs(n);
    assert.equal(d.length, n);
    assert.ok(Math.abs(d.reduce((s, o) => s + o.w, 0) - 1) < 1e-9);
    assert.ok(d.every(({ v }) => v.y > 0.6 && Math.abs(v.length() - 1) < 1e-9));
    const mean = d.slice(0, 12).reduce((s, { v }) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / 12);
    assert.ok(Math.hypot(mean.x, mean.z) < 0.35, 'first 12 directions are not one-sided');
  }
});

test('a seat built from panel plastic gets its own vinyl cover; the shared panel keeps its finish', () => {
  const shared = plastic('#202126', { roughness: 0.73 }), root = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(), shared), panel = new THREE.Mesh(new THREE.BoxGeometry(), shared);
  seat.userData.partId = 'seat'; panel.userData.partId = 'side_panel'; root.add(seat, panel);
  enhanceMaterials(root);
  assert.equal(seat.material.userData.tdFinish, 'vinyl');
  assert.ok(seat.material.color.equals(shared.color));
  assert.ok(panel.material === shared && shared.userData.tdFinish === 'plasticMatte');
});

test('silver frame coats are metal flake; coloured and white coats are not', () => {
  assert.ok(powder('#b5b7b9').metalness > 0.7);
  for (const c of ['#d43022', '#f4f4f2', '#1a1a1a', '#2445ad']) assert.ok(powder(c).metalness < 0.4, c);
  // the mottle channel has 3 cm cells: on smooth body panels it reads as dirt
  for (const k of ['paint', 'powder', 'polished', 'brushed']) assert.ok(FINISHES[k].rw[1] * FINISHES[k].ra < 0.05 && FINISHES[k].ca < 0.02, `${k} surface has no centimetre-wide blotches`);
  assert.ok(Object.values(FINISHES).every((f) => !f || (f.lift ?? 0) < 0.02), 'black lift stays below 2 % reflectance');
});
