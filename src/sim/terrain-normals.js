function writeUnit(out, i, x, y, z) {
  const scale = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
  out[i] = x * scale;
  out[i + 1] = y * scale;
  out[i + 2] = z * scale;
}

// Area-weighted normals for a row-major rectangular grid only. Each cell has
// indices (a,c,b), (b,c,d) where b is right of a and c is below it. A row is
// finalized in place once both triangles touching its left edge are consumed.
// This mirrors Three's Float32 accumulation order, including degenerate faces.
export function terrainNormals(pos, columns) {
  const out = new Float32Array(pos.length);
  const stride = 3 * columns;
  const last = pos.length - stride;
  const round = Math.fround;

  for (let row = 0; row < last; row += stride) {
    // Carry the left edge across the row. The lower row starts untouched.
    let ax = out[row], ay = out[row + 1], az = out[row + 2];
    let cx = 0, cy = 0, cz = 0;
    const end = row + stride - 3;
    for (let a = row; a < end; a += 3) {
      const b = a + 3, c = a + stride, d = c + 3;
      const x = pos[c], y = pos[c + 1], z = pos[c + 2];
      const bx = pos[b] - x, by = pos[b + 1] - y, bz = pos[b + 2] - z;
      const ux = pos[a] - x, uy = pos[a + 1] - y, uz = pos[a + 2] - z;
      const vx = pos[d] - x, vy = pos[d + 1] - y, vz = pos[d + 2] - z;

      // Both faces use c as origin. Keep Three.js's Float32 rounding per face.
      const fx = by * uz - bz * uy;
      const fy = bz * ux - bx * uz;
      const fz = bx * uy - by * ux;
      const gx = vy * bz - vz * by;
      const gy = vz * bx - vx * bz;
      const gz = vx * by - vy * bx;

      // No later triangle touches a. Store c for the next row.
      writeUnit(out, a, round(ax + fx), round(ay + fy), round(az + fz));
      out[c] = round(cx + fx) + gx;
      out[c + 1] = round(cy + fy) + gy;
      out[c + 2] = round(cz + fz) + gz;
      ax = round(round(out[b] + fx) + gx);
      ay = round(round(out[b + 1] + fy) + gy);
      az = round(round(out[b + 2] + fz) + gz);
      // d was zero-initialized. Match Float32Array += even for negative zero
      // from a degenerate triangle.
      cx = round(0 + gx);
      cy = round(0 + gy);
      cz = round(0 + gz);
    }
    writeUnit(out, end, ax, ay, az);
    out[end + stride] = cx;
    out[end + stride + 1] = cy;
    out[end + stride + 2] = cz;
  }
  for (let i = last; i < out.length; i += 3) {
    writeUnit(out, i, out[i], out[i + 1], out[i + 2]);
  }
  return out;
}
