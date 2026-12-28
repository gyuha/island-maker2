import { clamp, fbm, lerp, lineDist, noise, segDist, smooth, type P2 } from '../util';
import type { Obj, Pond, Stream } from './types';

export const SIZE = 128, N = 257, CELL = SIZE / (N - 1), DEEP = -7;
/** 해안에서 안쪽으로 d미터 들어간 곳의 높이: 바닷속 → 모래톱 → 풀밭 */
export const shoreProfile = (d: number) => d < 0 ? Math.max(DEEP, d * .62) : d < 2.4 ? d * .3 : Math.min(1.35, .72 + (d - 2.4) * .5);
export type LandMode = 'raise' | 'dig' | 'flat' | 'smooth';

export class Terrain {
  /** 사용자가 빚은 높이 */
  base = new Float32Array(N * N).fill(DEEP);
  /** 물길을 파낸 뒤의 실제 높이 */
  h = new Float32Array(N * N).fill(DEEP);

  at(x: number, z: number, h = this.h) {
    const u = clamp((x + SIZE / 2) / CELL, 0, N - 1.001), v = clamp((z + SIZE / 2) / CELL, 0, N - 1.001);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
    return lerp(lerp(h[k], h[k + 1], a), lerp(h[k + N], h[k + N + 1], a), b);
  }
  /** 길이 다리로 건너야 하는 곳: 바다, 그리고 개울·연못이 파낸 자리 */
  wet(x: number, z: number) { const y = this.at(x, z); return y < .3 || this.at(x, z, this.base) - y > .12; }
  slope(x: number, z: number) { const e = .5; return Math.hypot(this.at(x + e, z) - this.at(x - e, z), this.at(x, z + e) - this.at(x, z - e)); }

  private each(x: number, z: number, r: number, f: (k: number, d: number, px: number, pz: number) => void) {
    const c = (v: number) => clamp(Math.round((v + SIZE / 2) / CELL), 0, N - 1);
    for (let j = c(z - r); j <= c(z + r); j++) for (let i = c(x - r); i <= c(x + r); i++) {
      const px = i * CELL - SIZE / 2, pz = j * CELL - SIZE / 2, d = Math.hypot(px - x, pz - z);
      if (d <= r) f(j * N + i, d, px, pz);
    }
  }

  isle() {
    this.base.fill(DEEP);
    this.each(0, 0, 40, (k, d, x, z) => {
      const a = Math.atan2(z, x), r = 16.5 + 3.2 * (noise(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7 + 2) - .5) * 2 + 1.1 * Math.cos(a * 2);
      const hill = 3.4 * smooth(9, 0, Math.hypot(x - 7, z + 9)) + 1.1 * smooth(8, 0, Math.hypot(x + 9, z + 9));
      this.base[k] = shoreProfile(r - d) + (d < r - 2 ? hill * smooth(1, 6, r - d) + (fbm(x * .2, z * .2) - .5) * .25 : 0);
    });
  }

  /** 섬 넓히기: 붓이 지나간 곳을 땅으로 돋운다 */
  grow(x: number, z: number, r: number) {
    const m = 11;
    if (Math.hypot(x, z) + r > SIZE / 2 - 8) return false;
    this.each(x, z, r + m, (k, d, px, pz) => { this.base[k] = Math.max(this.base[k], shoreProfile(r - d + (noise(px * .35, pz * .35) - .5) * 1.6)); });
    return true;
  }

  brush(mode: LandMode, x: number, z: number, r: number, amt: number, level: number) {
    const src = mode === 'smooth' ? this.base.slice() : this.base;
    this.each(x, z, r, (k, d) => {
      const w = smooth(r, r * .15, d) * amt, h = this.base[k];
      if (mode === 'raise') this.base[k] = Math.min(14, h + w);
      else if (mode === 'dig') this.base[k] = Math.max(DEEP, h - w);
      else if (mode === 'flat') this.base[k] = lerp(h, level, clamp(w * 1.4));
      else if (k > N && k < N * N - N - 1) this.base[k] = lerp(h, (src[k - 1] + src[k + 1] + src[k - N] + src[k + N]) / 4, clamp(w * 3));
    });
  }

  /** base에 물길·못을 파서 h를 만든다 */
  carve(objs: Obj[]) {
    this.h.set(this.base);
    for (const o of objs) {
      if (o.type === 'stream') {
        const lv = streamLevels(this, o);
        for (let i = 1; i < o.pts.length; i++) {
          const a = o.pts[i - 1], b = o.pts[i], R = o.w / 2 + 1.1;
          this.each((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + R, (k, _d, x, z) => {
            const [d, t] = segDist(x, z, a, b);
            if (d < R) this.h[k] = Math.min(this.h[k], lerp(lv[i - 1], lv[i], t) - .55 + 1.05 * smooth(o.w * .28, R, d) + (d > o.w / 2 + .6 ? 9 : 0));
          });
        }
      }
      if (o.type === 'pond') { const y = pondLevel(this, o); this.each(o.x, o.z, o.r + 1, (k, d) => { this.h[k] = Math.min(this.h[k], y - .8 + 1.1 * smooth(o.r * .5, o.r + .7, d)); }); }
    }
  }

  baseAt(x: number, z: number) {
    const i = clamp(Math.round((x + SIZE / 2) / CELL), 0, N - 1), j = clamp(Math.round((z + SIZE / 2) / CELL), 0, N - 1);
    return this.base[j * N + i];
  }

  encode() {
    const q = new Int16Array(N * N);
    for (let i = 0; i < q.length; i++) q[i] = Math.round(this.base[i] * 200);
    const b = new Uint8Array(q.buffer); let s = '';
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return btoa(s);
  }
  decode(s: string) {
    const b = Uint8Array.from(atob(s), c => c.charCodeAt(0));
    if (b.length !== N * N * 2) throw new Error('지형 크기가 다릅니다');
    const q = new Int16Array(b.buffer);
    for (let i = 0; i < q.length; i++) this.base[i] = q[i] / 200;
  }
}

/** 물길의 수면 높이: 상류에서 하류로 내려가기만 한다 */
export function streamLevels(t: Terrain, o: Pick<Stream, 'pts'>) {
  const g = o.pts.map(p => t.baseAt(p[0], p[1])), up = g[0] >= g[g.length - 1];
  const s = up ? g : g.slice().reverse(), out: number[] = [];
  let y = Infinity;
  for (const v of s) { y = Math.min(y, v - .16); out.push(Math.max(y, -.02)); }
  return up ? out : out.reverse();
}
export function pondLevel(t: Terrain, o: Pick<Pond, 'x' | 'z' | 'r'>) {
  let y = Infinity;
  for (let i = 0; i < 16; i++) y = Math.min(y, t.baseAt(o.x + Math.cos(i / 16 * 6.283) * o.r, o.z + Math.sin(i / 16 * 6.283) * o.r));
  return Math.max(y - .12, 0);
}
/** 민물(개울·못)의 수면. 없으면 -Infinity */
export function freshWater(t: Terrain, objs: Obj[], x: number, z: number) {
  let y = -Infinity;
  for (const o of objs) {
    if (o.type === 'pond' && Math.hypot(x - o.x, z - o.z) < o.r) y = Math.max(y, pondLevel(t, o));
    if (o.type === 'stream' && lineDist(x, z, o.pts) < o.w / 2) { const lv = streamLevels(t, o); let b = Infinity, bi = 0; o.pts.forEach((p: P2, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < b) { b = d; bi = i; } }); y = Math.max(y, lv[bi]); }
  }
  return y;
}
