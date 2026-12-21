// Read-only account lookup. No model request, key enumeration or inference-key fallback.
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

async function main() {
  const file = join(homedir(), '.config', 'thumper-garage', 'openrouter-management.key');
  const key = (process.env.OPENROUTER_MANAGEMENT_KEY || await readFile(file, 'utf8')).trim();
  if (!key || /\s/.test(key)) throw Error('Invalid key format');
  const response = await fetch('https://openrouter.ai/api/v1/credits', {
    headers: { Authorization: 'Bearer ' + key },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    console.error('OpenRouter credit check failed (HTTP ' + response.status + ').');
    process.exitCode = 1;
    return;
  }
  const { data } = await response.json();
  if (!Number.isFinite(data?.total_credits) || !Number.isFinite(data?.total_usage)) {
    throw Error('Unexpected credit response');
  }
  const { total_credits: credits, total_usage: usage } = data;
  const remaining = credits - usage;
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ at: new Date().toISOString(), credits, usage, remaining }));
  } else {
    console.log(`OpenRouter account · $${remaining.toFixed(2)} remaining · $${usage.toFixed(2)} used of $${credits.toFixed(2)}`);
  }
}
main().catch(e => {
  // Do not print request errors, account payloads, or headers.
  console.error(e.code === 'ENOENT' ? 'No local management key configured.' : 'Unable to verify OpenRouter credits.');
  process.exitCode = 1;
});
