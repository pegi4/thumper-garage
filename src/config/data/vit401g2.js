// MY2024 EU F1303X1. Catalogue rows are independently checked in vit2-config-test.
import { vit401g2 } from '../../data/vit401g2.js';
import { exhaustVisualSpec } from '../../core/aftermarket/visual.js';

const root = 'research/husqvarna-vitpilen401/';
const fiche = (assembly, ref) => root + 'parts.json · C8-WCM-2024-VIT ' + assembly + ' #' + ref;
const part = (assembly, ref, partNo, name) => ({ partNo, name, src: fiche(assembly, ref) });
const pipe = (ref, partNo, name) => part('exhaust-system', ref, partNo, name);
const filter = (ref, partNo, name) => part('air-filter', ref, partNo, name);

export const vit401g2Workshop = {
  colors: vit401g2.colors,
  defaultExhaustId: vit401g2.sound.stockExhaustId,
  paintTitle: 'Vitpilen 401 · 2024 EU reference',
  paintMap: [
    { match: 'estimate', photo: true, badge: 'Photo estimate',
      note: 'Midnight recreates the dark panels, light numerals and bronze covers in the photos. The paint code, exact year and fitted exhaust are unknown.',
      exhaustNote: 'The stock sound uses the 2024 EU pipe and silencer. The exhaust in the photos is unconfirmed.' },
    { match: 'estimate', badge: 'Factory scheme',
      note: 'White fairings, a yellow stripe and dark radiator covers follow the EU 2024 parts catalogue. Screen colours are estimates.' },
  ],
  async partsByPaint(index) {
    if (index !== 1) return null;
    const { stockPaint } = await import('../../bikes/vit401g2/oem.js');
    return { panels: Object.entries(stockPaint).map(([id, [partNo, src]]) => ({
      partNo, src, name: (id.endsWith('_l') ? 'Left ' : 'Right ') +
        (id.startsWith('tank') ? 'tank fairing' : 'radiator cover'),
    })) };
  },
  rims: {
    front: { size: '17 × MT3.00', spokes: 6, ...part('front-wheel', 1, 'A61609001044C1', 'Front wheel kit · six-spoke alloy') },
    rear: { size: '17 × MT4.00', spokes: 6, ...part('rear-wheel', 1, 'A61610001044C1', 'Rear wheel kit · six-spoke alloy') },
    finishes: [
      { id: 'oem', label: 'Factory black alloy', hex: '#141719', metalness: .48, roughness: .38 },
      { id: 'silver', label: 'Silver preview', hex: '#c4c6ca', metalness: .86, roughness: .26 },
      { id: 'gold', label: 'Gold preview', hex: '#b9944e', metalness: .72, roughness: .32 },
      { id: 'polished', label: 'Polished alloy preview', hex: '#e8eaec', metalness: 1, roughness: .12 },
    ],
    note: 'Only the finish changes. Both six-spoke cast wheels keep their 17-inch dimensions and factory hubs.',
  },
  tyres: {
    oem: { brand: 'Michelin Power 6', front: '110/70 ZR17 M/C 54W TL', rear: '150/60 ZR17 M/C 66W TL',
      knobPattern: 'street', street: true, src: root + 'service-data.json · OM24 p.132 · tyre fitment' },
    alternatives: [],
  },
  stockExhaustParts: [
    pipe(12, '96305107000', 'Pipe assembly A · double catalyst'),
    pipe(1, '96305050000', 'Under-engine silencer'),
    pipe(7, '96305090000', 'Silencer shield'),
    pipe(9, '96341190000', 'Oxygen sensor · position 9'),
    pipe(10, '96341090000', 'Oxygen sensor · position 10'),
    pipe(11, '96305004000', 'Exhaust flange gasket'),
    pipe(14, '94305050172', 'Exhaust gasket'),
    pipe(15, '96305051000', 'Silencer clamp'),
    pipe(22, 'A61705032033', 'Shield assembly'),
    pipe(23, 'A61705030000', 'Exhaust shield'),
  ],
  stockIntakeParts: [
    filter(1, '96306001000', 'Air filter box'),
    filter(2, '96306015000', 'Air filter element'),
    filter(4, '96306003010', 'Airbox side cover'),
    filter(9, '96306026000', 'Connecting tube'),
    filter(27, '96306040000', 'Front intake duct'),
    part('throttle-body', 1, '96341001033', 'Throttle body'),
  ],
  accessories: {},
  exhaustVisual(option) {
    const v = exhaustVisualSpec(option, { bikeSilencers: 1 });
    if (option.id === vit401g2.sound.stockExhaustId)
      return { ...v, label: 'EU 2024 · 96305107000 header and 96305050000 under-engine silencer' };
    return { ...v, kind: 'sound-only', label: 'Sound only · stock 2024 EU 3D exhaust retained' };
  },
};
