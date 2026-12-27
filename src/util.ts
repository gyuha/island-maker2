export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export type P2 = [number, number];

export function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
export const fbm = (x: number, y: number) => noise(x, y) * .55 + noise(x * 2.1 + 7, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 3) * .15;

/** 점과 선분의 거리, 그리고 선분 위 위치(0~1) */
export function segDist(px: number, pz: number, a: P2, b: P2): [number, number] {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
  const t = l ? clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / l) : 0;
  return [Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t), t];
}
export function lineDist(px: number, pz: number, pts: P2[]) {
  let best = pts.length === 1 ? Math.hypot(px - pts[0][0], pz - pts[0][1]) : Infinity;
  for (let i = 1; i < pts.length; i++) best = Math.min(best, segDist(px, pz, pts[i - 1], pts[i])[0]);
  return best;
}

/** 손으로 그은 선을 부드럽게 한 뒤 step 간격으로 다시 찍는다 */
export function resample(pts: P2[], step: number): P2[] {
  if (pts.length < 2) return pts.slice();
  const g = (i: number) => pts[clamp(i, 0, pts.length - 1)], fine: P2[] = [];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 8; k++) {
    const t = k / 8, [p, a, b, q] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    const f = (n: 0 | 1) => .5 * (2 * a[n] + (b[n] - p[n]) * t + (2 * p[n] - 5 * a[n] + 4 * b[n] - q[n]) * t * t + (3 * a[n] - p[n] - 3 * b[n] + q[n]) * t ** 3);
    fine.push([f(0), f(1)]);
  }
  fine.push(pts[pts.length - 1]);
  let total = 0;
  for (let i = 1; i < fine.length; i++) total += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]);
  const n = Math.max(1, Math.round(total / step)), d = total / n, out: P2[] = [fine[0]];
  let acc = 0;
  for (let i = 1; i < fine.length && out.length < n; i++) {
    const a = fine[i - 1], b = fine[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (acc + l >= d * out.length && out.length < n) { const t = (d * out.length - acc) / l; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
    acc += l;
  }
  out.push(fine[fine.length - 1]);
  return out;
}
