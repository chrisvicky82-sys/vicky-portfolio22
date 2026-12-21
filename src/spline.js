// Natural/clamped cubic spline through keys [t, a, b, c, ...].
// Position, velocity AND acceleration are continuous, so speed can never jump.
export function cubicSpline(keys, { endAtRest = true } = {}) {
  const n = keys.length, t = keys.map(k => k[0]), dim = keys[0].length - 1;
  const h = t.slice(1).map((v, i) => v - t[i]);
  const M = []; // second derivatives per dimension
  for (let d = 0; d < dim; d++) {
    const y = keys.map(k => k[d + 1]), a = [], b = [], c = [], r = [];
    b[0] = 1; c[0] = 0; r[0] = 0; a[0] = 0;
    for (let i = 1; i < n - 1; i++) {
      a[i] = h[i - 1]; b[i] = 2 * (h[i - 1] + h[i]); c[i] = h[i];
      r[i] = 6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1]);
    }
    if (endAtRest) { a[n - 1] = h[n - 2]; b[n - 1] = 2 * h[n - 2]; r[n - 1] = 6 * (0 - (y[n - 1] - y[n - 2]) / h[n - 2]); }
    else { a[n - 1] = 0; b[n - 1] = 1; r[n - 1] = 0; }
    c[n - 1] = 0;
    for (let i = 1; i < n; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; r[i] -= w * r[i - 1]; }
    const m = []; m[n - 1] = r[n - 1] / b[n - 1];
    for (let i = n - 2; i >= 0; i--) m[i] = (r[i] - c[i] * m[i + 1]) / b[i];
    M.push(m);
  }
  return (x) => {
    x = Math.min(Math.max(x, t[0]), t[n - 1]);
    let i = 0; while (i < n - 2 && x > t[i + 1]) i++;
    const A = (t[i + 1] - x) / h[i], B = 1 - A;
    return M.map((m, d) => A * keys[i][d + 1] + B * keys[i + 1][d + 1] +
      ((A ** 3 - A) * m[i] + (B ** 3 - B) * m[i + 1]) * h[i] * h[i] / 6);
  };
}
export const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smoother = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10); };
