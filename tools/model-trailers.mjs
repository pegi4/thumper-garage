// Role-specific model attribution for local checkpoints.
//
// Parses, validates and formats the canonical `AI-Work:` Git trailer that
// records verified per-milestone contributions while keeping the real Git
// author. Pure module: no I/O, no network, no environment guessing, no
// inventing authors. The caller supplies every field explicitly.
//
// --work row syntax (pipe separated, four fields):
//   <roles,comma,separated>|<model>|<harness>|<effort>
// e.g. `implementation,tests|deepseek/deepseek-v4-flash-0731|pi|low`
//
export const ROLES = Object.freeze([
  'implementation', 'tests', 'review', 'research', 'integration', 'verification', 'coordination', 'documentation',
].sort());

export const EFFORTS = Object.freeze([
  'none', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent', 'unknown',
].sort());

export const PREFIX = 'AI-Work:';

const roleSet = new Set(ROLES);
const effortSet = new Set(EFFORTS);

// Model: optional `<provider>/` prefix followed by the model segment.
const MODEL_RE = /^(?:[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
// Harness: a single lowercase ASCII identifier, e.g. `pi`, `codex`.
const HARNESS_RE = /^[a-z0-9][a-z0-9._-]*$/;

const CONTROL_RE = /[\u0000-\u001f\u007f]/u;

// Parse and validate one `--work` row (without the `AI-Work:` prefix).
// Returns { roles, model, harness, effort }. Throws on malformed input so a
// bad attribution can never silently reach a commit.
export function parseWork(value) {
  if (typeof value !== 'string')
    throw Error(`Work row must be a string, got ${typeof value}`);
  if (CONTROL_RE.test(value)) throw Error('Work row contains control characters');
  if (/(?:^|[| /])(?:sk-|github_pat_|gh[oprsu]_)/i.test(value))
    throw Error('Work row resembles a credential');
  const raw = value.trim();
  if (!raw) throw Error('Work row is empty');
  if (/AI-Work\s*:/i.test(raw))
    throw Error('Work row must not embed an AI-Work prefix; it is added by the formatter');

  const fields = raw.split('|').map(f => f.trim());
  if (fields.length !== 4)
    throw Error(`Expected "roles|model|harness|effort", got ${fields.length} fields`);

  const [rolesRaw, model, harness, effort] = fields;

  const roleParts = rolesRaw.split(',');
  const roles = roleParts.map(r => r.trim());
  for (const role of roles) {
    if (!role) throw Error('Empty role in role list');
    if (!roleSet.has(role)) throw Error(`Unknown role: ${JSON.stringify(role)}`);
  }

  if (model.length > 100 || !MODEL_RE.test(model))
    throw Error('Invalid model identifier');
  if (harness.length > 40 || !HARNESS_RE.test(harness))
    throw Error('Invalid harness identifier');
  if (!effortSet.has(effort))
    throw Error(`Unknown effort: ${JSON.stringify(effort)}`);

  return { roles: [...new Set(roles)], model, harness, effort };
}

// Format a parsed work object back into the full canonical trailer line,
// e.g. `AI-Work: implementation,tests | deepseek/deepseek-v4-flash-0731 | pi | low`.
// Validates and normalizes the input through parseWork, so roles stay in the
// allowlisted, de-duplicated order and every field remains a legal identifier.
export function formatWork(work) {
  if (typeof work !== 'object' || work === null || Array.isArray(work))
    throw Error('Work object (with roles, model, harness, effort) required');
  const { roles, model, harness, effort } = work;
  if (!Array.isArray(roles) || [...roles, model, harness, effort].some(field => typeof field !== 'string' || field.includes('|')))
    throw Error('Invalid work row');
  const raw = `${roles.join(',')}|${model}|${harness}|${effort}`;
  const parsed = parseWork(raw);
  return `${PREFIX} ${parsed.roles.join(',')} | ${parsed.model} | ${parsed.harness} | ${parsed.effort}`;
}

// Parse a set of --work rows and return one deduplicated, formatted trailer
// line per distinct contribution, in first-seen order.
export function buildTrailers(rawWorkValues) {
  if (!Array.isArray(rawWorkValues)) throw Error('Work values must be an array');
  const lines = [];
  const seen = new Set();
  for (const raw of rawWorkValues) {
    const line = formatWork(parseWork(raw));
    if (!seen.has(line)) { seen.add(line); lines.push(line); }
  }
  return lines;
}
