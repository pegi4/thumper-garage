#!/usr/bin/env node
// Bake a Blender export into the runtime GLB with glTF-Transform 4.5.1, keeping part separation.
//
//   node tools/asset-pipeline/bake.mjs --bike dr650se          # build/dr650se.raw.glb -> public/models/dr650se.glb
//   node tools/asset-pipeline/bake.mjs <in.glb> <out.glb> [--report path.json] [--no-compress]
//
// Flags are the "safe" set of MODELING-PLAN section 2 / methodology section 8: the optimize
// defaults (--flatten/--join-named/--palette/--simplify true) destroy part separation and the
// variant materials; `--join false --prune false` keep leaf rig empties, so unused data is pruned
// first by a separate `prune --keep-leaves true` pass. After baking it verifies, against the input:
//   * every named node still exists (instanced children are folded into their parent node by
//     the Blender exporter already, so they are not expected here)
//   * every node's extras are deep-equal
//   * KHR_materials_variants names and material names are unchanged
//   * the official glTF validator reports 0 errors
// and writes a report (default build/reports/<name>.bake.json). Exit code 1 on any failure.
//
// Runtime LOD (optional, --lod <rules.json>, added for the DR650SE M2 bike 2026-12-17): the CAD meshes are
// tessellated with an absolute chord <= 0.2 mm (validation accuracy); coil springs and chains then carry 50-80 k
// triangles each, which breaks the MODELING-PLAN 6.4 triangle budget. The rules {"rules": [{"match": regex on node
// names, "errorMm": e}]} simplify only the matched nodes' meshes (meshoptimizer, error bound e mm absolute = e / mesh
// radius relative, borders locked) between prune and optimize. The raw export (build/<bike>.raw.glb) stays exact:
// every dimension / interference check reads the raw file, never the baked one. The report lists every simplified
// mesh with its triangle count before / after.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readGlbJson, nodeTable, variantNames, deepEqual } from './glb-json.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const GT = path.join(REPO, 'node_modules', '.bin', 'gltf-transform');

export const SAFE_FLAGS = [
  '--flatten', 'false', '--join-named', 'false', '--palette', 'false', '--simplify', 'false',
  '--instance', 'false', '--texture-compress', 'false',
  // prune deletes childless empties (rig pivots, sockets, option-slot anchors), and join runs
  // prune internally: verified locally with 4.5.1, a leaf `steer` empty with extras vanished with
  // `--prune false` alone and survived only with both off. Blender's export already has one
  // primitive per material per mesh (import_part_glb collapses OCCT's per-face primitives) and
  // carries no unused data, so neither step is needed.
  '--join', 'false', '--prune', 'false',
];

export const PRUNE_FLAGS = ['--keep-leaves', 'true', '--keep-attributes', 'false', '--keep-solid-textures', 'true'];

/** Simplify the meshes of the nodes matched by `rules` (runtime LOD), in place on a GLB file. */
export async function lodSimplify(file, rules) {
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const { simplifyPrimitive, weldPrimitive } = await import('@gltf-transform/functions');
  const { MeshoptSimplifier, MeshoptDecoder, MeshoptEncoder } = await import('meshoptimizer');
  await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(file);
  const res = [];
  const done = new Set();
  const res_ = rules.map((r) => ({ ...r, re: new RegExp(r.match) }));
  const triCount = (mesh) => mesh.listPrimitives().reduce((n, p) => n + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || done.has(mesh)) continue;
    const rule = res_.find((r) => r.re.test(node.getName()));
    if (!rule) continue;
    done.add(mesh);
    const before = triCount(mesh);
    let radius = 0;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const lo = pos.getMin([]), hi = pos.getMax([]);
      radius = Math.max(radius, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
    }
    const rel = radius > 0 ? (rule.errorMm / 1000) / radius : 1e-4;
    for (const prim of mesh.listPrimitives()) {
      weldPrimitive(prim, {});
      simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: 0, error: rel, lockBorder: true });
    }
    res.push({ node: node.getName(), mesh: mesh.getName(), errorMm: rule.errorMm, radiusMm: +(radius * 1000).toFixed(1), trisBefore: before, trisAfter: triCount(mesh) });
  }
  await io.write(file, doc);
  return res;
}

function parseArgs(argv) {
  const a = { compress: 'meshopt', report: null, pos: [], lod: null };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === '--bike') a.bike = argv[++i];
    else if (t === '--report') a.report = argv[++i];
    else if (t === '--no-compress') a.compress = 'false';
    else if (t === '--compress') a.compress = argv[++i];
    else if (t === '--lod') a.lod = argv[++i];
    else if (t === '-h' || t === '--help') a.help = true;
    else a.pos.push(t);
  }
  if (a.bike) {
    a.input = a.pos[0] ?? path.join(REPO, 'build', `${a.bike}.raw.glb`);
    a.output = a.pos[1] ?? path.join(REPO, 'public', 'models', `${a.bike}.glb`);
  } else [a.input, a.output] = a.pos;
  return a;
}

function run(args) {
  const t0 = performance.now();
  const r = spawnSync(GT, args, { encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, ms: Math.round(performance.now() - t0) };
}

export function validateGlb(file) {
  const r = run(['validate', file, '--format', 'csv']);
  const issues = [];
  for (const line of (r.stdout ?? '').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+),(.*),([0-3]),(\/.*|)$/);
    if (m) issues.push({ code: m[1], message: m[2], severity: +m[3], pointer: m[4] });
  }
  const sev = (s) => issues.filter((i) => i.severity === s);
  return { ok: r.status === 0 && sev(0).length === 0, errors: sev(0), warnings: sev(1),
    infos: sev(2).length, ms: r.ms, status: r.status, stderr: r.stderr?.trim() || undefined };
}

export function compareGlb(inJson, outJson) {
  const problems = [];
  const A = nodeTable(inJson), B = nodeTable(outJson);
  for (const [name, n] of Object.entries(A)) {
    if (!B[name]) { problems.push(`node lost: ${name}`); continue; }
    if (!deepEqual(n.extras, B[name].extras)) problems.push(`extras changed: ${name}`);
    if (n.mesh !== B[name].mesh) problems.push(`mesh binding changed: ${name}`);
    if (n.instanced !== B[name].instanced) problems.push(`instancing changed: ${name}`);
  }
  const extra = Object.keys(B).filter((k) => !A[k]);
  if (extra.length) problems.push(`unexpected new nodes: ${extra.join(', ')}`);
  const va = variantNames(inJson), vb = variantNames(outJson);
  if (!deepEqual(va, vb)) problems.push(`variants changed: ${va} -> ${vb}`);
  const ma = (inJson.materials ?? []).map((m) => m.name).sort();
  const mb = (outJson.materials ?? []).map((m) => m.name).sort();
  if (!deepEqual(ma, mb)) problems.push(`materials changed: [${ma}] -> [${mb}]`);
  return problems;
}

export async function bake(input, output, { compress = 'meshopt', report = null, lod = null } = {}) {
  if (!fs.existsSync(GT)) throw new Error(`gltf-transform CLI missing (${GT}); run tools/asset-pipeline/setup.sh`);
  if (!fs.existsSync(input)) throw new Error(`input missing: ${input}`);
  fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
  const inJson = readGlbJson(input);
  // 1) prune unused data (e.g. unused TEXCOORD_0) but KEEP empty leaf nodes, 2) optimize safely
  const tmp = path.join(REPO, 'build', 'tmp', `${path.basename(output, '.glb')}.pruned.glb`);
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  const pr = run(['prune', input, tmp, ...PRUNE_FLAGS]);
  if (pr.status !== 0) throw new Error(`prune failed (${pr.status}):\n${pr.stderr}\n${pr.stdout}`);
  let lodRows = null, lodMs = 0;
  if (lod) {
    const t1 = performance.now();
    const rules = JSON.parse(fs.readFileSync(lod, 'utf8')).rules;
    lodRows = await lodSimplify(tmp, rules);
    lodMs = Math.round(performance.now() - t1);
  }
  const opt = run(['optimize', tmp, output, ...SAFE_FLAGS, '--compress', compress]);
  fs.rmSync(tmp, { force: true });
  if (opt.status !== 0) throw new Error(`optimize failed (${opt.status}):\n${opt.stderr}\n${opt.stdout}`);
  const outJson = readGlbJson(output);
  const problems = compareGlb(inJson, outJson);
  const validation = validateGlb(output);
  if (!validation.ok) problems.push(`validator: ${validation.errors.length} error(s): ` +
    validation.errors.slice(0, 5).map((e) => `${e.code} ${e.pointer}`).join('; '));
  const rep = {
    input: path.relative(REPO, path.resolve(input)), output: path.relative(REPO, path.resolve(output)),
    generated: new Date().toISOString(), gltfTransform: '4.5.1', flags: { prune: PRUNE_FLAGS, optimize: [...SAFE_FLAGS, '--compress', compress] },
    bytes: { in: fs.statSync(input).size, out: fs.statSync(output).size },
    nodes: { in: (inJson.nodes ?? []).length, out: (outJson.nodes ?? []).length },
    meshes: { in: (inJson.meshes ?? []).length, out: (outJson.meshes ?? []).length },
    primitives: {
      in: (inJson.meshes ?? []).reduce((s, m) => s + m.primitives.length, 0),
      out: (outJson.meshes ?? []).reduce((s, m) => s + m.primitives.length, 0),
    },
    extensionsUsed: outJson.extensionsUsed ?? [], variants: variantNames(outJson),
    ms: { prune: pr.ms, lod: lodMs, optimize: opt.ms, validate: validation.ms },
    ...(lodRows ? { lod: { rules: path.relative(REPO, path.resolve(lod)), meshes: lodRows,
      trisBefore: lodRows.reduce((n, r) => n + r.trisBefore, 0), trisAfter: lodRows.reduce((n, r) => n + r.trisAfter, 0) } } : {}),
    validation: { ok: validation.ok, errors: validation.errors, warnings: validation.warnings, infos: validation.infos },
    problems, ok: problems.length === 0,
  };
  const repPath = report ?? path.join(REPO, 'build', 'reports', `${path.basename(output, '.glb')}.bake.json`);
  fs.mkdirSync(path.dirname(repPath), { recursive: true });
  fs.writeFileSync(repPath, JSON.stringify(rep, null, 1));
  rep.reportPath = repPath;
  return rep;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2));
  if (a.help || !a.input || !a.output) {
    console.log('usage: bake.mjs --bike <id> | bake.mjs <in.glb> <out.glb> [--report r.json] [--no-compress] [--lod rules.json]');
    process.exit(a.help ? 0 : 2);
  }
  try {
    const r = await bake(a.input, a.output, { compress: a.compress, report: a.report, lod: a.lod });
    console.log(`[bake] ${r.input} -> ${r.output}  ${r.bytes.in} -> ${r.bytes.out} bytes, ` +
      `prims ${r.primitives.in} -> ${r.primitives.out}, prune ${r.ms.prune} ms, optimize ${r.ms.optimize} ms, validate ${r.ms.validate} ms`);
    if (r.lod) console.log(`[bake] lod: ${r.lod.meshes.length} meshes simplified, ${r.lod.trisBefore} -> ${r.lod.trisAfter} triangles (${r.ms.lod} ms)`);
    console.log(`[bake] ${r.ok ? 'OK' : 'FAIL'}${r.problems.length ? ':\n  ' + r.problems.join('\n  ') : ''}  report ${path.relative(REPO, r.reportPath)}`);
    process.exit(r.ok ? 0 : 1);
  } catch (e) {
    console.error('[bake] ERROR', e.message);
    process.exit(1);
  }
}
