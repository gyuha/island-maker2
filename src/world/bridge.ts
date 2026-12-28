// 물 위를 지나는 길 획을 한 덩어리로 합쳐 상판·난간·교각을 만든다. 겹쳐 그어도 난간은 바깥 윤곽에만 선다.
import { clamp, lerp, mergeDepth, resample, segDist, type P2 } from '../util';
import { SIZE, type Terrain } from './terrain';
import type { Path } from './types';

const PX = 4, W = SIZE * PX, GAP = .4, PAD = GAP + .4, THICK = [.22, .1], PLANK = .2;
interface Seg { a: P2; b: P2; ux: number; uz: number; l: number; ya: number; yb: number; R: number; run: number; stroke: number; wood: number; last: boolean; ends: [P2, number, number][] }
interface Pt { x: number; y: number; z: number; id: number }
export interface Slab { P: number[]; N: number[]; UV: number[]; C: number[] }
export interface Rail { x: number; y: number; z: number; rot: number; l: number; dy: number }

/** 획 하나에서 물 위에 놓이는 구간을 뽑는다 */
function spans(o: Path, stroke: number, T: Terrain, out: Seg[]) {
  const pts = resample(o.pts, 1.2), g = pts.map(p => T.at(p[0], p[1])), low = pts.map(p => T.wet(p[0], p[1])), n = pts.length;
  for (let i = 0; i < n; i++) {
    if (!low[i]) continue; let j = i; while (j < n && low[j]) j++;
    const a = Math.max(0, i - 1), b = Math.min(n - 1, j), ya = i > 0 ? g[a] : null, yb = j < n ? g[b] : null, end0 = Math.max(.8, ya ?? yb ?? .8), end1 = Math.max(.8, yb ?? ya ?? .8); let run = 0;
    const y = (k: number) => { const t = (k - a) / (b - a); return end0 + (end1 - end0) * t + (ya !== null && yb !== null ? Math.sin(t * Math.PI) * Math.min(.55, (b - a) * .06) : 0) + .06; };
    for (let k = a; k < b; k++) { const p = pts[k], q = pts[k + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6; out.push({ a: p, b: q, ux: (q[0] - p[0]) / l, uz: (q[1] - p[1]) / l, l, ya: y(k), yb: y(k + 1), R: o.w / 2 + .15, run, stroke, wood: o.kind === 'dirt' ? 1 : 0, last: k === b - 1, ends: [] }); run += l; }
    // 양 끝을 길과 직각으로 자른다: 끝에서 반폭 안에 있는 토막이 끝선을 넘지 않게 한다
    const strip = out.slice(a - b), A = strip[0], B = strip[strip.length - 1];
    for (const s of strip) { if (s.run < s.R) s.ends.push([A.a, A.ux, A.uz]); if (run - s.run - s.l < s.R) s.ends.push([B.b, -B.ux, -B.uz]); }
    i = j;
  }
}

/** 꺾이는 점만 남긴다 */
function simplify(p: Pt[], tol: number): Pt[] {
  let far = 0, at = 0; const a: P2 = [p[0].x, p[0].z], b: P2 = [p[p.length - 1].x, p[p.length - 1].z];
  for (let i = 1; i < p.length - 1; i++) { const d = segDist(p[i].x, p[i].z, a, b)[0]; if (d > far) { far = d; at = i; } }
  return far > tol ? [...simplify(p.slice(0, at + 1), tol).slice(0, -1), ...simplify(p.slice(at), tol)] : [p[0], p[p.length - 1]];
}

export class Bridges {
  /** [콘크리트, 나무] */
  slabs: Slab[] = []; rails: Rail[] = []; piers: P2[] = [];
  private F = [new Float32Array(W * W), new Float32Array(W * W)]; private own = [new Int32Array(W * W), new Int32Array(W * W)]; private ownF = [new Float32Array(W * W), new Float32Array(W * W)];
  private D = [new Float32Array(W * W), new Float32Array(W * W)]; private U = new Float32Array(W * W).fill(-1); private H = new Float32Array(W * W); private sum = new Float32Array(W * W); private segs: Seg[] = [];

  build(paths: Path[], T: Terrain) {
    const had = this.segs.length; this.segs = []; this.rails = []; this.piers = []; this.slabs = [0, 1].map(() => ({ P: [], N: [], UV: [], C: [] }));
    paths.forEach((o, i) => spans(o, i, T, this.segs)); if (!this.segs.length) { if (had) this.U.fill(-1); return; }
    this.raster();
    for (const k of [0, 1]) if (this.segs.some(s => s.wood === k)) this.slab(k);
    this.rail(T); this.pier();
  }

  /** 상판 높이. 상판이 없는 곳은 -Infinity */
  at(x: number, z: number) {
    const u = (x + SIZE / 2) * PX, v = (z + SIZE / 2) * PX, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i > W - 2 || j > W - 2) return -Infinity;
    const n = j * W + i, f = (A: Float32Array) => lerp(lerp(A[n], A[n + 1], u - i), lerp(A[n + W], A[n + W + 1], u - i), v - j); return f(this.U) < 0 ? -Infinity : f(this.H);
  }

  private raster() {
    const { H, sum, U, D } = this; H.fill(0); sum.fill(0); this.F.forEach(f => f.fill(-9)); this.own.forEach(o => o.fill(-1));
    const lim = (v: number) => clamp(Math.round((v + SIZE / 2) * PX), 0, W - 1);
    this.segs.forEach((s, si) => {
      const { a, b, R } = s, F = this.F[s.wood], own = this.own[s.wood], ownF = this.ownF[s.wood];
      for (let j = lim(Math.min(a[1], b[1]) - R - PAD); j <= lim(Math.max(a[1], b[1]) + R + PAD); j++) for (let i = lim(Math.min(a[0], b[0]) - R - PAD); i <= lim(Math.max(a[0], b[0]) + R + PAD); i++) {
        const x = i / PX - SIZE / 2, z = j / PX - SIZE / 2, t = (x - a[0]) * s.ux + (z - a[1]) * s.uz, n = j * W + i;
        let f = R - segDist(x, z, a, b)[0]; for (const [e, ux, uz] of s.ends) f = Math.min(f, (x - e[0]) * ux + (z - e[1]) * uz); if (f <= -PAD) continue;
        // 가장자리로 갈수록 힘을 빼며 높이를 섞어, 만나는 다리끼리 턱이 지지 않게 한다
        const w = (f + PAD) ** 2; H[n] += w * lerp(s.ya, s.yb, clamp(t / s.l)); sum[n] += w; F[n] = Math.max(F[n], f);
        const o = own[n]; if (o < 0 || ((ownF[n] <= 0 || this.segs[o].stroke === s.stroke) && f > ownF[n])) { own[n] = si; ownF[n] = f; }
      }
    });
    for (let n = 0; n < H.length; n++) if (sum[n]) H[n] /= sum[n];
    for (const k of [0, 1]) { const F = this.F[k], d = D[k]; for (let n = 0; n < d.length; n++) d[n] = F[n] >= -GAP ? 1 : -GAP; if (this.segs.some(s => s.wood === k)) mergeDepth(F, W, PX, GAP, .4, (n, v) => { if (v < d[n]) d[n] = v; }); }
    for (let n = 0; n < U.length; n++) U[n] = Math.max(D[0][n], D[1][n]);
  }

  /** 격자 칸마다 깊이가 iso를 넘는 부분의 다각형과, 그 바깥 변을 준다 */
  private march(D: Float32Array, iso: number, poly: (p: Pt[], n: number) => void, edge: (a: Pt, b: Pt) => void) {
    const H = this.H, I = [0, 1, 1, 0], J = [0, 0, 1, 1];
    for (let j = 0; j < W - 1; j++) for (let i = 0; i < W - 1; i++) {
      const n = j * W + i; if (D[n] < iso && D[n + 1] < iso && D[n + W] < iso && D[n + W + 1] < iso) continue;
      const p: Pt[] = [], exits: number[] = []; let inside = -1;
      for (let k = 0; k < 4; k++) {
        const q = (k + 1) & 3, a = n + J[k] * W + I[k], b = n + J[q] * W + I[q], x = (i + I[k]) / PX - SIZE / 2, z = (j + J[k]) / PX - SIZE / 2, A = D[a] >= iso;
        if (A) { p.push({ x, z, y: H[a], id: -1 }); inside = a; }
        if (A !== D[b] >= iso) { const t = (iso - D[a]) / (D[b] - D[a]); if (A) exits.push(p.length); p.push({ x: x + (I[q] - I[k]) * t / PX, z: z + (J[q] - J[k]) * t / PX, y: lerp(H[a], H[b], t), id: Math.min(a, b) * 2 + (k & 1) }); }
      }
      poly(p, inside); for (const e of exits) edge(p[e], p[(e + 1) % p.length]);
    }
  }

  private slab(k: number) {
    const { P, N, UV, C } = this.slabs[k], thick = THICK[k], drop = k ? .03 : 0, scale = k ? 1.4 : 3;
    const put = (x: number, y: number, z: number, n: number[], u: number, v: number, c: number) => { P.push(x, y - drop, z); N.push(...n); UV.push(u / scale, v / scale); C.push(c); };
    type V = Pt & { u: number; v: number };
    const fan = (p: V[], dy: number, up: boolean, c: number) => { for (let i = 2; i < p.length; i++) for (const q of up ? [p[0], p[i], p[i - 1]] : [p[0], p[i - 1], p[i]]) put(q.x, q.y + dy, q.z, [0, up ? 1 : -1, 0], q.u, q.v, c); };
    /** u가 at인 선에서 자른다 */
    const cut = (p: V[], at: number, s: number) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length], A = (a.u - at) * s, B = (b.u - at) * s, o = A >= 0 ? [a] : []; if (A >= 0 !== B >= 0) { const t = A / (A - B); o.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), id: -1, u: at, v: lerp(a.v, b.v, t) }); } return o; });
    this.march(this.D[k], 0, (p, n) => {
      const s = this.segs[this.own[k][n]], q = p.map(a => { const x = a.x - s.a[0], z = a.z - s.a[1]; return { ...a, u: s.run + x * s.ux + z * s.uz, v: z * s.ux - x * s.uz }; });
      fan(q, -thick, false, 1); if (!k) { fan(q, 0, true, 1); return; }
      // 나무다리: 어두운 바닥 위에 길과 직각으로 널을 깐다
      fan(q, -.02, true, .3); const us = q.map(a => a.u); for (let i = Math.floor(Math.min(...us) / PLANK); i * PLANK < Math.max(...us); i++) fan(cut(cut(q, i * PLANK + .008, 1), (i + 1) * PLANK - .008, -1), 0, true, .9 + ((i * 37 & 7) / 7) * .1);
    }, (a, b) => {
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, n = [(b.z - a.z) / l, 0, (a.x - b.x) / l], u = (p: Pt) => p.x + p.z;
      for (const [p, dy] of [[a, 0], [b, 0], [b, -thick], [a, 0], [b, -thick], [a, -thick]] as [Pt, number][]) put(p.x, p.y + dy, p.z, n, u(p), dy, .9);
    });
  }

  private rail(T: Terrain) {
    const next = new Map<number, [Pt, Pt]>(), has = new Set<number>();
    // 뭍으로 이어지는 쪽은 비워 둔다
    this.march(this.U, .07, () => {}, (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; if (T.wet((a.x + b.x) / 2 + (b.z - a.z) / l * .45, (a.z + b.z) / 2 - (b.x - a.x) / l * .45)) { next.set(a.id, [a, b]); has.add(b.id); } });
    const walk = (id: number) => { const p = [next.get(id)![0]]; for (let e = next.get(id); e; e = next.get(e[1].id)) { next.delete(e[0].id); p.push(e[1]); } return p; };
    const lines = [...next.keys()].filter(id => !has.has(id)).map(walk);
    while (next.size) { const p = walk(next.keys().next().value!), d = p.map(q => Math.hypot(q.x - p[0].x, q.z - p[0].z)), i = d.indexOf(Math.max(...d)); lines.push([...p.slice(i), ...p.slice(1, i + 1)]); }
    for (const line of lines) {
      const p = simplify(line, .08), end = line[line.length - 1]; if (line.reduce((l, q, i) => i ? l + Math.hypot(q.x - line[i - 1].x, q.z - line[i - 1].z) : 0, 0) < 1) continue;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L / 1.2));
        const at = (k: number) => k === 0 ? a.y : k === n ? b.y : this.at(a.x + dx * k / n, a.z + dz * k / n);
        for (let k = 0; k < n; k++) this.rails.push({ x: a.x + dx * (k + .5) / n, z: a.z + dz * (k + .5) / n, y: (at(k) + at(k + 1)) / 2, rot: -Math.atan2(dz, dx), l: L / n, dy: at(k + 1) - at(k) });
      }
      // 모델의 기둥은 앞쪽에만 있다: 끊긴 끝에는 마지막 칸을 뒤집어 겹쳐 기둥을 세운다
      if (line[0].id !== end.id) { const r = this.rails[this.rails.length - 1]; this.rails.push({ ...r, rot: r.rot + Math.PI, dy: -r.dy }); }
    }
  }

  private pier() {
    const put: [number, number, number][] = [];
    this.segs.forEach((s, i) => {
      const k = i - this.segs.findIndex(q => q.stroke === s.stroke); if (k % 3 !== 1 && !s.last) return;
      for (const e of [-1, 1]) { const x = (s.a[0] + s.b[0]) / 2 - s.uz * e * s.R * .72, z = (s.a[1] + s.b[1]) / 2 + s.ux * e * s.R * .72; if (put.some(q => q[2] !== s.stroke && Math.hypot(q[0] - x, q[1] - z) < 1.8)) continue; put.push([x, z, s.stroke]); this.piers.push([x, z]); }
    });
  }
}
