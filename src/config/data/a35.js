import { a35 } from '../../data/tomos-a35.js';
import { mopedExhaustVisual } from './moped.js';

const sheet = 'research/tomos/automatic_a3/MODELING-SHEET.md';
const wheel = side => ({
  size: '16-inch cast alloy', name: side + ' split-spoke alloy wheel, 16 in',
  src: 'research/tomos/automatic_a3/VERIFICATION.md · A35 S/L/SL index p.19 · cast wheels',
});

export const a35Workshop = {
  colors: a35.colors,
  paintTitle: '1990s Automatic A35 · high bars', paintBadge: 'Model finish',
  paintMap: [{ scheme: null, match: 'estimate', note: 'Black pressed-steel frame with an integrated tank and split saddle. The colour is an estimate.' }],
  rims: {
    front: wheel('Front'), rear: wheel('Rear'),
    finishes: [
      { id: 'oem', label: 'Model finish' },
      { id: 'paint-black', label: 'Satin black', hex: '#202126', metalness: 0.18, roughness: 0.48 },
      { id: 'paint-white', label: 'White', hex: '#efefeb', metalness: 0.18, roughness: 0.38 },
    ],
    note: 'Paint preview inspired by the black S/L and white SL cast wheels. Shades are approximate.',
  },
  tyres: {
    oem: { brand: 'Tube tyre', front: a35.wheels.front_tire, rear: a35.wheels.rear_tire,
      knobPattern: 'chevron (illustrative)', src: sheet + ' · A3 chassis dimensions, 2¼-16' },
    alternatives: [],
  },
  stockExhaustParts: [{ partNo: '227571', name: 'Silencer with baffle tube', src: sheet + ' · OBN-A35SLSL exhaust' }],
  insertNote: 'Baffle tube 227565 removed.',
  stockIntakeParts: [{ name: 'Intake silencer and filter', src: 'src/audio/physical/networks-2t.js · A35 stock intake' }],
  accessories: {
    rack: [
      { id: 'stock', label: 'Carrier with passenger pad', stock: true, note: 'Tubular carrier and separate passenger pad.' },
      { id: 'removed', label: 'Remove carrier and pad', visual: 'hide', note: 'Carrier and passenger pad removed.' },
    ],
  },
  exhaustVisual: mopedExhaustVisual,
};
