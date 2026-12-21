// Own lettering: condensed, chunky, with razor-cut terminals (like a film splice).
// Every glyph is a polygon on a 10-unit cap height; a third number rounds that corner.
import * as THREE from 'three';

export const CAP = 10;
const G = {
  V: { w: 7.1, o: [[0, 10], [2.15, 0], [4.95, 0], [7.1, 10], [4.5, 10], [3.55, 3.4], [2.6, 10]] },
  I: { w: 2.6, o: [[0, 0], [2.6, 0], [2.6, 10], [0, 10]] },
  C: { w: 6.2, o: [[6.2, 6.1], [6.2, 10, 2.2], [0, 10, 2.2], [0, 0, 2.2], [6.2, 0, 2.2], [6.2, 3.9], [3.75, 3.3], [3.75, 2.1, .6], [2.5, 2.1, .6], [2.5, 7.9, .6], [3.75, 7.9, .6], [3.75, 6.7]] },
  K: { w: 6.9, o: [[0, 0], [2.5, 0], [2.5, 2.5], [2.95, 3.5], [4.15, 0], [6.9, 0], [4.7, 5.4], [6.8, 10], [4.1, 10], [2.5, 6.3], [2.5, 10], [0, 10]] },
  Y: { w: 6.9, o: [[2.2, 0], [4.7, 0], [4.7, 3.9], [6.9, 10], [4.25, 10], [3.45, 6.7], [2.65, 10], [0, 10], [2.2, 3.9]] },
  P: { w: 6, o: [[0, 0], [2.5, 0], [2.5, 3.6], [6, 3.6, 2.2], [6, 10, 2.2], [0, 10]], h: [[[2.5, 5.6], [3.6, 5.6, .5], [3.6, 8, .5], [2.5, 8]]] },
  O: { w: 6, o: [[0, 0, 2.2], [6, 0, 2.2], [6, 10, 2.2], [0, 10, 2.2]], h: [[[2.4, 2.1, .58], [3.6, 2.1, .58], [3.6, 7.9, .58], [2.4, 7.9, .58]]] },
  R: { w: 6.3, o: [[0, 0], [2.5, 0], [2.5, 3.9], [2.85, 3.9], [3.7, 0], [6.35, 0], [5.2, 4.2], [6.1, 4.7, .9], [6.1, 10, 2.2], [0, 10]], h: [[[2.5, 5.8], [3.6, 5.8, .5], [3.6, 8.05, .5], [2.5, 8.05]]] },
  T: { w: 6, o: [[1.75, 0], [4.25, 0], [4.25, 7.8], [5.75, 7.8], [6, 10], [0, 10], [.25, 7.8], [1.75, 7.8]] },
  F: { w: 5.3, o: [[0, 0], [2.5, 0], [2.5, 4.1], [4.45, 4.1], [4.7, 6.2], [2.5, 6.2], [2.5, 7.8], [5.05, 7.8], [5.3, 10], [0, 10]] },
  L: { w: 5.1, o: [[0, 0], [5.1, 0], [4.85, 2.2], [2.5, 2.2], [2.5, 10], [0, 10]] },
  D: { w: 6.1, o: [[0, 0], [6.1, 0, 2.4], [6.1, 10, 2.4], [0, 10]], h: [[[2.5, 2.1], [3.65, 2.1, .6], [3.65, 7.9, .6], [2.5, 7.9]]] },
  E: { w: 5.2, o: [[0, 0], [5.2, 0], [4.95, 2.2], [2.5, 2.2], [2.5, 4.0], [4.4, 4.0], [4.6, 6.1], [2.5, 6.1], [2.5, 7.8], [4.95, 7.8], [5.2, 10], [0, 10]] },
};

// -> [{x, y, sharp}] counter-clockwise
function outline(poly, sx = 1, x0 = 0, y0 = 0) {
  const P = poly.map(([x, y, r = 0]) => [x * sx + x0, y + y0, r]), out = [];
  P.forEach(([x, y, r], i) => {
    if (!r) return out.push({ x, y, sharp: true });
    const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length];
    const la = Math.hypot(a[0] - x, a[1] - y), lb = Math.hypot(b[0] - x, b[1] - y);
    const rr = Math.min(r, la * .5, lb * .5), k = .5523, N = r > 1 ? 14 : 7;
    const A = [x + (a[0] - x) * rr / la, y + (a[1] - y) * rr / la], B = [x + (b[0] - x) * rr / lb, y + (b[1] - y) * rr / lb];
    const C1 = [A[0] + (x - A[0]) * k, A[1] + (y - A[1]) * k], C2 = [B[0] + (x - B[0]) * k, B[1] + (y - B[1]) * k];
    for (let j = 0; j <= N; j++) {
      const t = j / N, u = 1 - t;
      out.push({ x: u ** 3 * A[0] + 3 * u * u * t * C1[0] + 3 * u * t * t * C2[0] + t ** 3 * B[0],
                 y: u ** 3 * A[1] + 3 * u * u * t * C1[1] + 3 * u * t * t * C2[1] + t ** 3 * B[1], sharp: false });
    }
  });
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p.x - q.x, p.y - q.y) > 1e-4; });
}

export function layout(text, { sx = 1, gap = .75, kern = {} } = {}) {
  let x = 0; const L = [];
  [...text].forEach((ch, i) => {
    if (i) x += gap + (kern[text[i - 1] + ch] || 0);
    const g = G[ch]; L.push({ ch, x, w: g.w * sx, sx, g }); x += g.w * sx;
  });
  return { letters: L, width: x };
}

const left = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy); return [-dy / l, dx / l]; };

// contours run with the metal on their left
function metal(contours, depth, bevel, capShape) {
  const pos = [], nor = [];
  const tri = (a, b, c, na, nb, nc) => { pos.push(...a, ...b, ...c); nor.push(...na, ...nb, ...nc); };
  const insets = contours.map((C, ci) => {
    const n = C.length;
    const inset = C.map((p, i) => {
      const n0 = left(C[(i + n - 1) % n], p), n1 = left(p, C[(i + 1) % n]), k = bevel / Math.max(.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
      return { x: p.x + (n0[0] + n1[0]) * k, y: p.y + (n0[1] + n1[1]) * k };
    });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, p = C[i], q = C[j], e = left(p, q);
      const vn = (k) => {
        if (C[k].sharp) return [-e[0], -e[1]];
        const a = left(C[(k + n - 1) % n], C[k]), b = left(C[k], C[(k + 1) % n]), x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y);
        return [-x / l, -y / l];
      };
      const np = vn(i), nq = vn(j), s = Math.SQRT1_2;
      const bp = [np[0] * s, np[1] * s, s], bq = [nq[0] * s, nq[1] * s, s], sp = [...np, 0], sq = [...nq, 0];
      const p1 = [inset[i].x, inset[i].y, 0], q1 = [inset[j].x, inset[j].y, 0], p0 = [p.x, p.y, -bevel], q0 = [q.x, q.y, -bevel];
      tri(p0, q0, q1, bp, bq, bq); tri(p0, q1, p1, bp, bq, bp);
      if (capShape && ci) continue; // the picture walls live here
      const pb = [p.x, p.y, -depth], qb = [q.x, q.y, -depth];
      tri(pb, qb, q0, sp, sq, sq); tri(pb, q0, p0, sp, sq, sp);
    }
    return inset;
  });
  const v = insets.map(c => c.map(p => new THREE.Vector2(p.x, p.y)));
  const flat = v.flat(), z = [0, 0, 1], zb = [0, 0, -1];
  for (const f of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) {
    let [a, b, c] = f.map(i => flat[i]);
    if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0) [b, c] = [c, b];
    tri([a.x, a.y, 0], [b.x, b.y, 0], [c.x, c.y, 0], z, z, z);
    if (!capShape) tri([a.x, a.y, -depth], [c.x, c.y, -depth], [b.x, b.y, -depth], zb, zb, zb);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

export function solidLetter(L, depth, bevel = .16) {
  return metal([outline(L.g.o, L.sx), ...(L.g.h || []).map(h => outline(h, L.sx).reverse())], depth, bevel);
}

// plate with the name cut through it + the picture walls inside each cut
export function plateWithName(lay, { border, depth, bevel = .13, panel = 4.6 }) {
  const holes = lay.letters.map(L => outline(L.g.o, L.sx, L.x, 0));
  const plate = outline([[-border, -border, .5], [lay.width + border, -border, .5], [lay.width + border, CAP + border, .5], [-border, CAP + border, .5]]);
  const rev = holes.map(h => [...h].reverse());
  const geo = metal([plate, ...rev], depth, bevel, true);

  const pos = [], nor = [], uv = [], info = [], panels = [];
  holes.forEach((C, li) => {
    // split into runs between sharp corners
    const start = Math.max(0, C.findIndex(p => p.sharp)), R = [...C.slice(start), ...C.slice(0, start)];
    R.push(R[0]);
    let run = [R[0]];
    const flush = () => {
      const len = [0]; for (let i = 1; i < run.length; i++) len.push(len[i - 1] + Math.hypot(run[i].x - run[i - 1].x, run[i].y - run[i - 1].y));
      const T = len[len.length - 1], n = Math.max(1, Math.round(T / panel)), w = T / n;
      for (let k = 0; k < n; k++) {
        const id = panels.length, a = k * w, b = a + w;
        const mid = run[0];
        const far = lay.letters[li].ch === 'I' && Math.abs(run[0].y - CAP) < 1e-6 && Math.abs(run[run.length - 1].y - CAP) < 1e-6;
        const side = lay.letters[li].ch === 'I' && run[0].x === run[run.length - 1].x;
        panels.push({ id, letter: li, far, side, k, x: mid.x });
        for (let i = 1; i < run.length; i++) {
          const l0 = Math.max(a, len[i - 1]), l1 = Math.min(b, len[i]); if (l1 - l0 < 1e-5) continue;
          const at = (l) => { const f = (l - len[i - 1]) / (len[i] - len[i - 1]); return [run[i - 1].x + (run[i].x - run[i - 1].x) * f, run[i - 1].y + (run[i].y - run[i - 1].y) * f]; };
          const p = at(l0), q = at(l1), N = left(run[i - 1], run[i]);
          const u0 = 1 - (l0 - a) / w, u1 = 1 - (l1 - a) / w, zt = -bevel, zb = -depth;
          const v = [[...q, zb, u1, 0], [...p, zb, u0, 0], [...p, zt, u0, 1], [...q, zb, u1, 0], [...p, zt, u0, 1], [...q, zt, u1, 1]];
          for (const e of v) { pos.push(e[0], e[1], e[2]); nor.push(N[0], N[1], 0); uv.push(e[3], e[4]); info.push(id, w / (depth - bevel), far ? 1 : 0); }
        }
      }
    };
    for (let i = 1; i < R.length; i++) { run.push(R[i]); if (R[i].sharp || i === R.length - 1) { flush(); run = [R[i]]; } }
  });
  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  walls.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  walls.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  walls.setAttribute('info', new THREE.Float32BufferAttribute(info, 3));
  return { geo, walls, panels };
}
