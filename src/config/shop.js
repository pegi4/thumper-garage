// The custom shop's fitters, paint shader and ready builds are a separate download: a visitor who only looks at the bikes
// never fetches them. The controller loads them when a build needs them, the panel when it opens.
import { ownMeshes } from '../core/aftermarket/meshes.js';
export { ownMeshes };

let kit = null, wait = null;
/** the shop module, or null until it is loaded */
export const shop = () => kit;
/** @returns {Promise<object>} */
export const loadShop = () => (wait ??= import('./shop-kit.js').then((m) => (kit = m), (e) => { wait = null; throw e; }));
/** does this resolved build (resolveConfig) use anything from the shop? */
export const needsShop = (resolved) => !!resolved && (!!resolved.custom || Object.values(resolved.accessories || {}).some((c) => String(c?.visual || '').startsWith('shop:')));
