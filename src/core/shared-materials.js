// The caches that let parts share materials. Every module that keeps one makes it here, so that ownMaterials() can
// hand out separate copies from all of them at once.
let own = null;
/** A cache of materials by key: `const memo = materialCache(); memo('steel', () => new …)`. */
export function materialCache() {
  const shared = new Map();
  return (key, make) => {
    let c = shared;
    if (own) { c = own.get(shared); if (!c) own.set(shared, c = new Map()); }
    if (!c.has(key)) c.set(key, make());
    return c.get(key);
  };
}
/** Build something with materials of its own: whatever happens to them there never reaches the garage's bikes. */
export function ownMaterials(make) {
  const before = own; own = new Map();
  try { return make(); } finally { own = before; }
}
