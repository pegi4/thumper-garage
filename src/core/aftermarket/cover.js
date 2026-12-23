// How far a point of a bigger tank is from the panels bolted over it, seen from the side. Used by the oversize tanks:
// what lies behind a shroud keeps its stock size, the extra volume goes where nothing covers the tank.
import { Vector3, Matrix4 } from 'three';

/** @returns {(x:number, y:number) => number} 0 behind the parts (bike space, as built), rising to 1 `fade` metres away from their outline */
export function openSide(model, ids, fade = 0.05) {
  const S = 0.008, cells = new Set(), v = [new Vector3(), new Vector3(), new Vector3()]; model.root.updateMatrixWorld(true);
  const inv = new Matrix4().copy(model.root.matrixWorld).invert();
  for (const id of ids) {
    const part = model.partById.get(id); if (!part) continue;
    const off = part.basePos.clone().sub(part.object.position); // as built, not exploded (these parts hang on the root)
    part.object.traverse((o) => {
      if (!o.isMesh) return;
      const m = new Matrix4().multiplyMatrices(inv, o.matrixWorld), p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
      for (let i = 0; i + 2 < n; i += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m).add(off);
        const [a, b, c] = v, d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y), x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y);
        for (let I = Math.floor(x0 / S); I <= Math.ceil(x1 / S); I++) for (let J = Math.floor(y0 / S); J <= Math.ceil(y1 / S); J++) {
          const x = I * S, y = J * S, u = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d, w = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d;
          if (Math.abs(d) > 1e-12 && u >= -0.05 && w >= -0.05 && u + w <= 1.05) cells.add(I * 4096 + J);
        }
      }
    });
  }
  const list = [...cells].map((k) => { const J = ((k % 4096) + 4096) % 4096; return [(k - J) / 4096 * S, J * S]; });
  return (x, y) => { let d = Infinity; for (const [a, b] of list) d = Math.min(d, (a - x) ** 2 + (b - y) ** 2); const t = Math.min(1, Math.max(0, Math.sqrt(d) - S) / fade); return t * t * (3 - 2 * t); };
}
