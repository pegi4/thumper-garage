function cleanText(value, pattern, limit) {
  if (typeof value !== 'string' || value.length > limit || !pattern.test(value)) return undefined;
  return value.trim().replace(/ +/g, ' ');
}

const partNo = /^(?=.*[0-9])[A-Z0-9][A-Z0-9. /-]*$/i;
const note = /^[\p{L}\p{M}\p{N} ()#.,/·×°’'_–-]+$/u;

const fields = [
  ['partNo', 'partNo', partNo, 48],
  ['oemParent', 'OEM_parent', note, 200],
  ['oemComponents', 'OEM_components', note, 1000],
  ['oemNote', 'OEM_note', note, 280],
];

export const metadataKeys = fields.map(([key]) => key);

export function portablePartMetadata(info) {
  const metadata = {};
  for (const [key, source, pattern, limit] of fields) {
    const value = cleanText(info?.[source], pattern, limit);
    if (value) metadata[key] = value;
  }
  return metadata;
}

export function isPortableMetadata(key, value) {
  const field = fields.find(([name]) => name === key);
  return field && cleanText(value, field[2], field[3]) === value;
}
