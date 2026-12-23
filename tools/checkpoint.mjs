// Local checkpoints only. This project's post-commit hook otherwise publishes.
import { buildTrailers } from './model-trailers.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { availableParallelism, freemem, tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (process.env.CHECKPOINT_STAGED_EXPORT === '1')
  throw Error('Checkpoint checks cannot run inside a staged export. Run them from the original checkout.');

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
process.chdir(repoRoot);

const baseEnv = { ...process.env, NO_PUBLISH: '1' };
const run = (bin, args, { capture = false, cwd = repoRoot, env = baseEnv } = {}) => execFileSync(bin, args, {
  cwd, encoding: 'utf8', stdio: capture ? ['ignore','pipe','inherit'] : 'inherit', env,
});
const git = (...args) => run('git', args, { capture: true }).trim();
const exportPaths = ['src','tools','public','index.html','package.json','package-lock.json','vite.config.js'];
// The checks are independent Node processes, so run several at once and print each
// one's output as a block. Every test runs even after a failure, then the build is skipped.
// CHECK_JOBS overrides the pool size. Each slot reserves about 1.5 GB of free memory.
const jobs = Math.max(1, Number(process.env.CHECK_JOBS) || Math.min(8, Math.floor(availableParallelism() / 2), Math.floor(freemem() / 1.5e9)));
const runTest = (test, cwd, env) => new Promise((resolve) => {
  const started = Date.now(), chunks = [];
  const child = spawn(process.execPath, ['tools/'+test+'.mjs'], { cwd, env, stdio: ['ignore','pipe','pipe'] });
  child.stdout.on('data', c => chunks.push(c));
  child.stderr.on('data', c => chunks.push(c));
  child.on('error', e => { chunks.push(Buffer.from(String(e))); });
  child.on('close', (code, signal) => {
    process.stdout.write(`\n=== ${test} · ${((Date.now() - started) / 1000).toFixed(1)} s · ${code === 0 ? 'ok' : `FAILED (${signal || code})`}\n${Buffer.concat(chunks)}`);
    resolve(code === 0 ? null : test);
  });
});
async function checkBuild(cwd, env, quickTests) {
  const queue = [...quickTests], failed = [];
  await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
    while (queue.length) {
      const bad = await runTest(queue.shift(), cwd, env);
      if (bad) failed.push(bad);
    }
  }));
  if (failed.length) throw Error(`${failed.length} of ${quickTests.length} checks failed: ${failed.join(', ')}`);
  console.log(`\n${quickTests.length} checks passed with ${jobs} at a time.`);
  run('npm',['run','build'], { cwd, env });
}

const checkOnly = process.argv[2] === '--check';
const staged = process.env.CHECKPOINT_STAGED === '1';

// Parse `--work <roles|model|harness|effort>` rows (also `--work=value`); any
// remaining tokens form the single-line commit subject. The AI-Work trailer
// footer can only be built here from validated rows -- never pasted into the
// title, which keeps fake attributions out of the Git log.
const args = process.argv.slice(2);
const from = checkOnly ? 1 : 0;
const workValues = [];
const titleParts = [];
for (let i = from; i < args.length; i++) {
  const a = args[i];
  if (a === '--work') {
    const value = args[++i];
    if (value === undefined) throw Error('--work requires a value: roles|model|harness|effort');
    workValues.push(value);
  } else if (a.startsWith('--work=')) {
    workValues.push(a.slice('--work='.length));
  } else if (a === '--') {
    titleParts.push(...args.slice(i + 1));
    break;
  } else {
    titleParts.push(a);
  }
}
const rawTitle = titleParts.join(' ');
const title = rawTitle.trim();
if (!checkOnly && !title) throw Error('Stage the intended files and supply a checkpoint message.');
if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(rawTitle)) throw Error('Checkpoint message must be a single line.');
if (/AI-Work\s*:/i.test(title))
  throw Error('Do not embed AI-Work trailers in the message; supply them with --work instead.');

const trailers = buildTrailers(workValues);
const message = trailers.length ? title + '\n\n' + trailers.join('\n') : title;
const tree = git('write-tree');
if (!checkOnly) {
  const paths = git('diff','--cached','--name-only','--diff-filter=ACMRT','-z').split('\0');
  if (tree === git('rev-parse','HEAD^{tree}')) throw Error('No changes staged');
  if (paths.some(p => /(^|\/)(\.env($|\.)|auth\.json$|.*\.(key|pem)$|yt-raw\/|build\/)/i.test(p)))
    throw Error('Remove private credentials or local-only inputs from the staged files.');
  if (!staged && git('diff','--name-only')) throw Error('Unstaged tracked edits would make the checks test different code. Review git status.');
  run('git',['diff','--cached','--stat']);
}
run('git',['diff','--cached','--check']);
if (!staged) run('git',['diff','--check']);

if (staged) {
  let exportDir;
  try {
    exportDir = mkdtempSync(join(tmpdir(), 'thumper-checkpoint-'));
    const realRepo = realpathSync(repoRoot);
    const realExport = realpathSync(exportDir);
    if (realExport === realRepo || realExport.startsWith(realRepo + sep))
      throw Error('Temporary export must be outside the working repository.');
    const extract = paths => {
      if (!paths.length) return;
      const tar = join(exportDir,'staged.tar');
      run('git', ['archive', '--output='+tar, tree, '--', ...paths]);
      run('tar', ['-xf', tar, '-C', exportDir]);
      rmSync(tar);
    };
    // Other workers can be adding tests and fixtures that aren't staged yet.
    // Read both lists from the same Git tree as the code being checked.
    extract(exportPaths);
    const { quickTests, ficheFiles } = await import(pathToFileURL(join(exportDir, 'tools/checkpoint-suite.mjs')));
    extract(ficheFiles);
    const modules = join(repoRoot, 'node_modules');
    if (existsSync(modules)) symlinkSync(modules, join(exportDir, 'node_modules'), 'dir');
    const exportEnv = {
      ...baseEnv,
      GIT_CEILING_DIRECTORIES: dirname(exportDir),
      CHECKPOINT_STAGED_EXPORT: '1',
    };
    for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR']) delete exportEnv[key];
    await checkBuild(exportDir, exportEnv, quickTests);
  } finally {
    if (exportDir) rmSync(exportDir, { recursive: true, force: true });
  }
} else {
  const { quickTests } = await import('./checkpoint-suite.mjs');
  await checkBuild(repoRoot, baseEnv, quickTests);
}

if (!checkOnly) {
  if (tree !== git('write-tree') || (!staged && git('diff','--name-only')))
    throw Error('Changes during checks. Review before committing.');
  run('git',['commit','-m',message]);
  console.log('Local checkpoint',git('rev-parse','--short','HEAD'));
}
