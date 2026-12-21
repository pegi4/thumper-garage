import { Mesh } from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { at, V } from './layout.js';

export const X = V(1, 0), Y = V(0, 1), Z = V(0, 0, 1);
export const detail = (n, min = 8) => Math.max(min, Math.round(n * P.getDetail()));
export const box = (w, h, d, radius, material, pos) =>
  at(P.roundedBox(w, h, d, radius, { material, segments: 1 }), ...pos);
export const axis = (object, pos, dir, local = 'x') =>
  P.placeOnAxis(object, pos, pos.clone().add(dir), { axis: local });
export const bolt = (pos, normal, d) =>
  axis(P.bolt({ d, len: .0075, head: 'flange' }), pos, normal, 'z');
export const radial = (profile, material, segments = 22) =>
  P.lathe(profile, { axis: 'x', closed: true, material, segments: detail(segments) });
export const ring = (pos, dir, inner, outer, length, material) =>
  axis(radial([[inner, -length/2], [outer, -length/2],
    [outer, length/2], [inner, length/2]], material), pos, dir);
export function pipe(path, radius, material, hollow = .0015) {
  return new Mesh(P.sweepGeometry(P.circlePoints(radius, detail(16)), path,
    { hollow, creaseAngle: 180 }), material);
}
export function line(points, radius, material = M.wire) {
  return P.tube(points, radius, { segments: detail((points.length-1)*4, 4), radial: detail(8, 6), material });
}
