// Bike registry. Each bike module default-exports { id, build } where
// build({ THREE, specs }) returns a finalized BikeModel (see src/core/bike-model.js).
export const BIKES = [
  { id: 'xr650r', name: 'Honda XR650R', load: () => import('./xr650r.js') },
  { id: 'xr650l', name: 'Honda XR650L', load: () => import('./xr650l.js') },
  { id: 'xt600', name: 'Yamaha XT600', load: () => import('./xt600.js') },
  { id: 'dr650se', name: 'Suzuki DR650SE', load: () => import('./dr650se.js') },
  { id: 'nx650', name: 'Honda NX650 Dominator', load: () => import('./nx650.js') },
  { id: 'tomos_apn6', name: 'Tomos APN 6', load: () => import('./tomos_apn6.js') },
  { id: 'tomos_a35', name: 'Tomos Automatic A35', load: () => import('./tomos_a35.js') },
  { id: 'sm610', name: 'Husqvarna SM 610 i.e.', load: () => import('./sm610.js') },
  { id: 'sx125', name: 'Aprilia SX 125 4T', load: () => import('./sx125.js') },
  { id: 'vit401g1', name: 'Husqvarna Vitpilen 401', load: () => import('./vit401g1.js') },
  { id: 'fz6', name: 'Yamaha FZ6-S Fazer S1', load: () => import('./fz6.js') },
  { id: 'vit401g2', name: 'Husqvarna Vitpilen 401 Gen 2', load: () => import('./vit401g2.js') },
  { id: 'f900xr', name: 'BMW F 900 XR', load: () => import('./f900xr.js') },
];
export const bikeById = (id) => BIKES.find((b) => b.id === id);
