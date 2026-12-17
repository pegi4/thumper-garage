// Bike registry. Each bike module default-exports { id, build } where
// build({ THREE, specs }) returns a finalized BikeModel (see src/core/bike-model.js).
export const BIKES = [
  { id: 'xr650r', name: 'Honda XR650R', load: () => import('./xr650r.js') },
  { id: 'xr650l', name: 'Honda XR650L', load: () => import('./xr650l.js') },
  { id: 'xt600', name: 'Yamaha XT600', load: () => import('./xt600.js') },
  { id: 'dr650se', name: 'Suzuki DR650SE', load: () => import('./dr650se.js') },
  { id: 'nx650', name: 'Honda NX650 Dominator', load: () => import('./nx650.js') },
];
export const bikeById = (id) => BIKES.find((b) => b.id === id);
