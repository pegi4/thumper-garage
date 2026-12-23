// gcc -O3 -march=native -o erode erode.c -lm ; ./erode in.f32 mask.f32 out.f32 N cell droplets seed
// Droplet hydraulic erosion followed by talus relaxation (scree) on an N x N float32 heightfield in metres.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
static unsigned long long st;
static double rnd(void) { st ^= st << 13; st ^= st >> 7; st ^= st << 17; return (st >> 11) * (1.0 / 9007199254740992.0); }
int main(int c, char **v) {
  int N = atoi(v[4]); double cell = atof(v[5]); long drops = atol(v[6]); st = 88172645463325252ull + atol(v[7]);
  size_t n = (size_t)N * N; float *H = malloc(n * 4), *M = malloc(n * 4), *D = calloc(n, 4);
  FILE *f = fopen(v[1], "rb"); if (fread(H, 4, n, f) != n) return 1; fclose(f);
  f = fopen(v[2], "rb"); if (fread(M, 4, n, f) != n) return 1; fclose(f);
  for (size_t i = 0; i < n; i++) H[i] /= cell;
  const int R = 3; float br[49]; float bs = 0;
  for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) { float w = fmaxf(0, R - sqrtf(i * i + j * j)); br[(j + R) * 7 + i + R] = w; bs += w; }
  for (int k = 0; k < 49; k++) br[k] /= bs;
  for (long d = 0; d < drops; d++) {
    double x = R + 1 + rnd() * (N - 2 * R - 3), y = R + 1 + rnd() * (N - 2 * R - 3);
    if (M[(int)y * N + (int)x] < 0.05) continue;
    double dx = 0, dy = 0, sp = 1, w = 1, sed = 0;
    for (int s = 0; s < 90; s++) {
      int X = x, Y = y; double u = x - X, t = y - Y; size_t k = (size_t)Y * N + X;
      double a = H[k], b = H[k + 1], cc = H[k + N], e = H[k + N + 1];
      double gx = (b - a) * (1 - t) + (e - cc) * t, gy = (cc - a) * (1 - u) + (e - b) * u;
      double h = a * (1 - u) * (1 - t) + b * u * (1 - t) + cc * (1 - u) * t + e * u * t;
      dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92; double L = hypot(dx, dy); if (L < 1e-9) break;
      dx /= L; dy /= L; x += dx; y += dy;
      if (x < R + 1 || y < R + 1 || x >= N - R - 2 || y >= N - R - 2) break;
      int X2 = x, Y2 = y; double u2 = x - X2, t2 = y - Y2; size_t q = (size_t)Y2 * N + X2;
      double h2 = H[q] * (1 - u2) * (1 - t2) + H[q + 1] * u2 * (1 - t2) + H[q + N] * (1 - u2) * t2 + H[q + N + 1] * u2 * t2;
      double dh = h2 - h, cap = fmax(-dh, 0.01) * sp * w * 4;
      if (sed > cap || dh > 0) {
        double dep = dh > 0 ? fmin(dh, sed) : (sed - cap) * 0.25; sed -= dep; dep *= M[k];
        H[k] += dep * (1 - u) * (1 - t); H[k + 1] += dep * u * (1 - t); H[k + N] += dep * (1 - u) * t; H[k + N + 1] += dep * u * t; D[k] += dep;
      } else {
        double er = fmin((cap - sed) * 0.3, -dh) * M[k];
        for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) H[k + j * N + i] -= er * br[(j + R) * 7 + i + R];
        sed += er;
      }
      sp = sqrt(fmax(0, sp * sp - dh * 4)); w *= 0.985;
    }
  }
  // talus: loose material above 38 deg slides, but only where the wall is not solid rock (steeper than 62 deg stays)
  for (int it = 0; it < 40; it++) for (int j = 1; j < N - 1; j++) for (int i = 1; i < N - 1; i++) {
    size_t k = (size_t)j * N + i; if (M[k] < 0.05 || D[k] <= 0) continue;
    size_t best = k; float bd = 0; size_t nb[4] = { k - 1, k + 1, k - N, k + N };
    for (int q = 0; q < 4; q++) { float dd = H[k] - H[nb[q]]; if (dd > bd) { bd = dd; best = nb[q]; } }
    if (bd > 0.75 && bd < 1.9) { float mv = fminf((bd - 0.75f) * 0.5f, D[k]) * 0.5f; H[k] -= mv; H[best] += mv; D[k] -= mv; D[best] += mv; }
  }
  for (size_t i = 0; i < n; i++) { H[i] *= cell; D[i] *= cell; }
  f = fopen(v[3], "wb"); fwrite(H, 4, n, f); fwrite(D, 4, n, f); fclose(f); return 0;
}
