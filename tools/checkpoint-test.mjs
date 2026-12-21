// Deterministic tests for tools/checkpoint.mjs in a detached disposable fixture.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { quickTests, ficheFiles } from './checkpoint-suite.mjs';

const sourceRoot = fileURLToPath(new URL('../', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'checkpoint-test-'));
const repo = join(root, 'repo');
const isolatedTmp = join(root, 'tmp');
const logPath = join(root, 'check.log');
const hookLog = join(root, 'hook.log');
const mutateFlag = join(root, 'mutated');

const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
// Keep Git's worktree, index, hooks and configuration inside this fixture even
// if the caller runs the test from a hook or a custom Git environment.
const envFixture = Object.fromEntries(Object.entries(process.env)
  .filter(([name]) => !name.startsWith('GIT_') && !name.startsWith('CHECKPOINT_') && name !== 'NO_PUBLISH'));
Object.assign(envFixture, { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' });
const fixtureGit = (...args) => execFileSync('git', args, {
  cwd: repo, encoding: 'utf8', env: { ...envFixture, NO_PUBLISH:'1' },
}).trim();
const checkpoint = (message, env = {}) => spawnSync(process.execPath, ['tools/checkpoint.mjs', ...message], {
  cwd: repo,
  encoding: 'utf8',
  env: {
    ...envFixture,
    TMPDIR: isolatedTmp,
    CHECK_LOG: logPath,
    FIXTURE_ROOT: repo,
    FIXTURE_HOOK_LOG: hookLog,
    ...env,
  },
});
const logLines = () => existsSync(logPath)
  ? readFileSync(logPath, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
  : [];
const clearLogs = () => rmSync(logPath, { force: true });
const assertCleanTmp = () => assert.deepEqual(readdirSync(isolatedTmp).filter(name => name.startsWith('thumper-checkpoint-')), [], 'temporary export was not cleaned up');
let base;

try {
  mkdirSync(join(repo, 'tools'), { recursive: true });
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'public'), { recursive: true });
  mkdirSync(join(repo, 'node_modules'), { recursive: true });
  mkdirSync(isolatedTmp, { recursive: true });

  copyFileSync(join(sourceRoot, 'tools/model-trailers.mjs'), join(repo, 'tools/model-trailers.mjs'));
  copyFileSync(join(sourceRoot, 'tools/checkpoint.mjs'), join(repo, 'tools/checkpoint.mjs'));
  copyFileSync(join(sourceRoot, 'tools/checkpoint-suite.mjs'), join(repo, 'tools/checkpoint-suite.mjs'));
  for (const fiche of ficheFiles) write(join(repo, fiche), '{}\n');
  write(join(repo, 'package.json'), JSON.stringify({
    name: 'checkpoint-fixture', private: true, type: 'module',
    scripts: { build: 'node tools/fake-build.mjs', check: 'node tools/checkpoint.mjs --check' },
  }, null, 2) + '\n');
  write(join(repo, 'package-lock.json'), '{}\n');
  write(join(repo, 'index.html'), '<!doctype html>\n');
  write(join(repo, 'vite.config.js'), 'export default {};\n');
  write(join(repo, 'public/keep.txt'), 'keep\n');
  write(join(repo, '.gitignore'), 'node_modules/\nsrc/ignored.txt\n');
  write(join(repo, 'src/partial.txt'), 'base\n');
  write(join(repo, 'src/other.txt'), 'other-base\n');
  write(join(repo, 'tools/probe.mjs'), `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const read = name => existsSync(name) ? readFileSync(name, 'utf8') : null;
if (process.env.CHECK_LOG) appendFileSync(process.env.CHECK_LOG, JSON.stringify({
  script: process.argv[1],
  cwd: process.cwd(),
  partial: read('src/partial.txt'),
  added: read('src/added.txt'),
  untracked: existsSync('src/untracked.txt'),
  excluded: existsSync('src/excluded.txt'),
  ignored: existsSync('src/ignored.txt'),
  gitStatus: spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).status,
}) + '\\n');
if (process.env.MUTATE_STAGED_ON_RUN === '1' && !existsSync(process.env.MUTATE_FLAG)) {
  writeFileSync(process.env.MUTATE_FLAG, '1');
  writeFileSync(process.env.FIXTURE_ROOT + '/src/mutated.txt', 'mutated\\n');
  const result = spawnSync('git', ['add', 'src/mutated.txt'], { cwd: process.env.FIXTURE_ROOT, encoding: 'utf8' });
  if (result.status !== 0) throw Error(result.stderr);
}
`);
  write(join(repo, 'tools/fake-build.mjs'), "import './probe.mjs';\nimport { mkdirSync, writeFileSync } from 'node:fs';\nmkdirSync('dist', { recursive: true });\nwriteFileSync('dist/out.txt', 'built\\n');\n");
  for (const test of quickTests) {
    const probe = '../'.repeat(test.split('/').length - 1) || './';
    write(join(repo, 'tools', test + '.mjs'), "import '" + probe + "probe.mjs';\n");
  }

  fixtureGit('init', '-b', 'main');
  fixtureGit('config', 'user.email', 'fixture@example.invalid');
  fixtureGit('config', 'user.name', 'Checkpoint Fixture');
  fixtureGit('add', '.');
  fixtureGit('commit', '-m', 'Fixture base');
  base = fixtureGit('rev-parse', 'HEAD');

  const hook = join(repo, '.git/hooks/post-commit');
  write(hook, `#!/bin/sh
if [ "$NO_PUBLISH" != "1" ]; then
  echo "NO_PUBLISH_MISSING" >> "$FIXTURE_HOOK_LOG"
  exit 1
fi
echo "NO_PUBLISH=$NO_PUBLISH" >> "$FIXTURE_HOOK_LOG"
`);
  chmodSync(hook, 0o755);
  fixtureGit('checkout', '--detach', 'HEAD');
  assert.throws(() => fixtureGit('symbolic-ref', '-q', 'HEAD'), 'fixture must be detached');

  const reset = () => {
    fixtureGit('reset', '--hard', base);
    fixtureGit('clean', '-fd');
    clearLogs();
    rmSync(hookLog, { force: true });
    rmSync(mutateFlag, { force: true });
  };

  // Staged check sees exact staged blobs, excludes untracked files, runs outside Git, and cleans up.
  reset();
  write(join(repo, 'src/partial.txt'), 'staged\n');
  fixtureGit('add', 'src/partial.txt');
  write(join(repo, 'src/partial.txt'), 'worktree\n');
  write(join(repo, 'src/added.txt'), 'added\n');
  fixtureGit('add', 'src/added.txt');
  write(join(repo, 'src/untracked.txt'), 'untracked\n');
  write(join(repo, 'src/ignored.txt'), 'ignored\n');
  // Neither the extra test nor the new document from a concurrent edit
  // exists in the index. The test runner must use the staged lists.
  write(join(repo, 'tools/checkpoint-suite.mjs'),
    "export const quickTests=['unstaged-test'], ficheFiles=['research/unstaged.json'];\n");
  const treeBeforeCheck = fixtureGit('write-tree');
  let result = checkpoint(['--check'], { CHECKPOINT_STAGED: '1' });
  assert.equal(result.status, 0, result.stderr);
  let lines = logLines();
  assert.equal(lines.length, quickTests.length + 1);
  for (const line of lines) {
    assert.equal(line.partial, 'staged\n');
    assert.equal(line.added, 'added\n');
    assert.equal(line.untracked, false);
    assert.equal(line.excluded, false);
    assert.equal(line.ignored, false);
    assert.notEqual(line.gitStatus, 0, 'checks must not discover a Git repository');
    assert.ok(line.cwd.startsWith(isolatedTmp), 'checks must run in the temporary export');
  }
  assert.equal(fixtureGit('write-tree'), treeBeforeCheck);
  assert.equal(fixtureGit('rev-parse', 'HEAD'), base);
  assertCleanTmp();

  // Staged commit succeeds with unrelated worktree edits, keeps them, and sets NO_PUBLISH=1.
  reset();
  write(join(repo, 'src/partial.txt'), 'staged\n');
  fixtureGit('add', 'src/partial.txt');
  write(join(repo, 'src/partial.txt'), 'live worktree\n');
  write(join(repo, 'src/other.txt'), 'live other\n');
  write(join(repo, 'src/added.txt'), 'added\n');
  fixtureGit('add', 'src/added.txt');
  write(join(repo, 'src/untracked.txt'), 'untracked\n');
  const model = 'implementation,tests|deepseek/deepseek-v4-flash-0731|pi|low';
  const reviewer = 'review,verification|gpt-6.3-astra|codex|persistent';
  for (const payload of [['fake\nAI-Work: ' + model], ['Fake', '--work', 'invalid'], ['Fake', '--work']]) {
    const invalid = checkpoint(payload, { CHECKPOINT_STAGED: '1' });
    assert.notEqual(invalid.status, 0);
    assert.equal(fixtureGit('rev-parse', 'HEAD'), base);
    assert.equal(logLines().length, 0);
  }
  result = checkpoint(['Fixture staged snapshot', '--work', model, '--work=' + reviewer, '--work', model],
    { CHECKPOINT_STAGED: '1' });
  assert.equal(result.status, 0, result.stderr);
  lines = logLines();
  assert.equal(lines.length, quickTests.length + 1);
  for (const line of lines) {
    assert.equal(line.partial, 'staged\n');
    assert.equal(line.added, 'added\n');
    assert.equal(line.untracked, false);
    assert.notEqual(line.gitStatus, 0);
  }
  assert.equal(fixtureGit('show', '-s', '--format=%s'), 'Fixture staged snapshot');
  assert.equal(fixtureGit('show', '-s', '--format=%(trailers:key=AI-Work,valueonly)'),
    [model, reviewer].map(s => s.replaceAll('|', ' | ')).join('\n'));
  assert.equal(fixtureGit('show', '-s', '--format=%an'), 'Checkpoint Fixture');
  assert.equal(fixtureGit('show', 'HEAD:src/partial.txt'), 'staged');
  assert.equal(fixtureGit('show', 'HEAD:src/added.txt'), 'added');
  assert.equal(fixtureGit('ls-tree', '-r', '--name-only', 'HEAD').includes('src/untracked.txt'), false);
  assert.equal(readFileSync(join(repo, 'src/partial.txt'), 'utf8'), 'live worktree\n');
  assert.equal(readFileSync(join(repo, 'src/other.txt'), 'utf8'), 'live other\n');
  assert.equal(readFileSync(hookLog, 'utf8').trim(), 'NO_PUBLISH=1');
  assert.throws(() => fixtureGit('symbolic-ref', '-q', 'HEAD'));
  assert.notEqual(fixtureGit('rev-parse', 'HEAD'), base);
  assertCleanTmp();

  // Default mode still refuses unstaged tracked edits and leaves HEAD alone.
  reset();
  write(join(repo, 'src/partial.txt'), 'staged\n');
  fixtureGit('add', 'src/partial.txt');
  write(join(repo, 'src/partial.txt'), 'live worktree\n');
  result = checkpoint(['Default refusal']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Unstaged tracked edits/);
  assert.equal(fixtureGit('rev-parse', 'HEAD'), base);
  assert.equal(existsSync(hookLog), false);
  assertCleanTmp();

  // Default check still tests the working tree, preserving normal behavior.
  clearLogs();
  result = checkpoint(['--check']);
  assert.equal(result.status, 0, result.stderr);
  for (const line of logLines()) assert.equal(line.partial, 'live worktree\n');

  // Secret checks still reject staged credentials in staged mode.
  reset();
  write(join(repo, '.env'), 'SECRET=1\n');
  fixtureGit('add', '-f', '.env');
  result = checkpoint(['Staged secret'], { CHECKPOINT_STAGED: '1' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Remove private credentials/);
  assert.equal(fixtureGit('rev-parse', 'HEAD'), base);
  assert.equal(existsSync(hookLog), false);
  assertCleanTmp();

  // Fail closed when the staged tree changes while checks run.
  reset();
  write(join(repo, 'src/partial.txt'), 'staged\n');
  fixtureGit('add', 'src/partial.txt');
  result = checkpoint(['Should not commit'], {
    CHECKPOINT_STAGED: '1',
    MUTATE_STAGED_ON_RUN: '1',
    MUTATE_FLAG: mutateFlag,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Changes during checks/);
  assert.equal(fixtureGit('rev-parse', 'HEAD'), base);
  assert.equal(existsSync(hookLog), false);
  assertCleanTmp();

  console.log('checkpoint tests passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
