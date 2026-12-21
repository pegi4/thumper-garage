import { Mesh } from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { at, V } from './layout.js';

export const detail = (segments, min = 8) => Math.max(min, Math.round(segments * P.getDetail()));
export const X = V(1, 0), Y = V(0, 1), Z = V(0, 0, 1);
export const box = (w, h, d, r, material, pos) =>
  at(P.roundedBox(w, h, d, r, { material, segments: 1 }), ...pos);
export const axis = (object, pos, dir, local = 'x') =>
  P.placeOnAxis(object, pos, pos.clone().add(dir), { axis: local });
export const bolt = (pos, normal = Z, d = .006) =>
  axis(P.bolt({ d, len: .009, head: 'flange' }), pos, normal, 'z');

export function radial(profile, material, segments = 22) {
  return P.lathe(profile, { axis: 'x', closed: true, material, segments: detail(segments) });
}
export function pipe(path, radius, material, { hollow = .0013, colors, scale, radialSegments = 16 } = {}) {
  const geometry = P.sweepGeometry(P.circlePoints(radius, detail(radialSegments)), path,
    { hollow, colors, scale, creaseAngle: 180 });
  return new Mesh(geometry, material);
}
export function cable(points, radius, material = M.wire) {
  return P.tube(points, radius, { segments: detail((points.length - 1) * 4, 4), radial: detail(8, 6), material });
}
