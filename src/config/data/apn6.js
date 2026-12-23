// Early 6 V machine. PC6 shows the later 17-inch wheels, so don't borrow
// those part numbers for the 18-inch fitment in TN and the factory leaflet.
import { mopedExhaustVisual } from './moped.js';
import { apn6 } from '../../data/tomos-apn6.js';

const sheet = 'research/tomos/apn/MODELING-SHEET.md';
const wheel = (side) => ({
  size: apn6.wheels[side + '_rim'], holes: apn6.wheels['spokes_' + side],
  name: side + ' steel rim, 18 in, 36 holes', src: sheet + ' §1 · TN / OM4 / PC6',
});
export const apnWorkshop = {
  colors: apn6.colors,
  paintTitle: 'Early APN 6 · 6 V', paintBadge: '1986 leaflet',
  paintMap: [{ scheme: null, match: 'leaflet', note: '1986 factory leaflet · Orange-red frame with black tank, saddle and side covers. Colours are approximate.' }],
  rims: {
    front: wheel('front'), rear: wheel('rear'),
    finishes: [
      { id: 'oem', label: 'Chromed steel' },
      { id: 'paint-black', label: 'Satin black', hex: '#202126', metalness: 0.18, roughness: 0.48 },
      { id: 'paint-red', label: 'Frame red', hex: apn6.colors[0].frame, metalness: 0.18, roughness: 0.38 },
    ],
    note: 'Custom paint preview on the original steel rims.',
  },
  tyres: {
    oem: { brand: 'Tube tyre', front: apn6.wheels.front_tire, rear: apn6.wheels.rear_tire,
      knobPattern: 'street block (illustrative)', src: sheet + ' §0 · TN / 1986 factory leaflet' },
    alternatives: [],
  },
  stockExhaustParts: [{ partNo: '217.748', name: 'Complete exhaust with baffle and end piece', src: sheet + ' §2 · PC6 group 8' }],
  stockIntakeParts: [{ partNo: '222.651', name: 'Frame air filter', src: sheet + ' §2 · PC6 group 7' }],
  accessories: {
    rack: [
      { id: 'stock', label: 'Chrome carrier', oem: true, stock: true, parts: [{ partNo: '217.655', name: 'Luggage carrier', src: sheet + ' §2 · PC6 group 9' }] },
      { id: 'removed', label: 'Remove carrier', visual: 'hide', note: 'Carrier 217.655 removed.' },
    ],
  },
  exhaustVisual: mopedExhaustVisual,
  insertNote: 'Baffle 213.280 and end piece 211.697 removed.',
};
