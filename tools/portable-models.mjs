import { fileURLToPath } from 'node:url';
import { bikeById } from '../src/bikes/registry.js';

const root = new URL('../', import.meta.url);

// Supported portable assemblies and their expected selectable part counts.
export const portableInventory = Object.freeze({
  tomos_apn6: 101,
  tomos_a35: 99,
  sm610: 161,
  sx125: 189,
  vit401g1: 189,
  fz6: 199,
  vit401g2: 195,
  f900xr: 215,
});

// Each alias uses the stock bike's recording with a different assembly.
export const portableVariants = Object.freeze({
  'sm610-road': { bikeId: 'sm610', colorIndex: 2, expectedParts: 161, variant: 'Road trim' },
  'sm610-track': { bikeId: 'sm610', colorIndex: 3, expectedParts: 155, variant: 'Track trim' },
  'vit401g2-white': { bikeId: 'vit401g2', colorIndex: 1, expectedParts: 195, variant: 'Factory white' },
  'f900xr-sport': { bikeId: 'f900xr', colorIndex: 1, expectedParts: 215, variant: 'Racing Red Sport' },
});

export const portableModelIds = Object.freeze([...Object.keys(portableInventory), ...Object.keys(portableVariants)]);

export function portableModel(id) {
  if (!portableModelIds.includes(id)) throw new Error('Unsupported portable motorcycle: ' + id);
  const { bikeId, colorIndex, expectedParts, variant } = Object.hasOwn(portableVariants, id)
    ? portableVariants[id]
    : { bikeId: id, colorIndex: 0, expectedParts: portableInventory[id] };
  const name = bikeById(bikeId).name;
  return { id, bikeId, colorIndex, expectedParts, variant, name: variant ? name + ' · ' + variant : name };
}

// Three loaded upshifts and a closed-throttle finish under the 20 s recorder limit.
export const auditionShiftRatio = Object.freeze({
  sx125: .83,
  vit401g1: .93,
  fz6: 12000 / 14000,
  vit401g2: 8500 / 9500,
  f900xr: 8100 / 9000,
});

export const defaultModelsDir = fileURLToPath(new URL('build/iteration-04/models/', root));
export const defaultAuditionDir = fileURLToPath(new URL('build/iteration-04/audition/', root));
