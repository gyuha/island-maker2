// 건물 한 채를 sculta 모듈 배치 목록으로 바꾼다. 앞면은 +z, 원점은 바닥 가운데.
import { rng } from '../util';
import type { House, RoofKind, StyleId } from './types';

export const BAY = 2.4, FLOOR = 2.8, MAX_FLOORS = 5, MAX_BAYS = 8;
export interface Palette { wall: string; trim: string; roof: string; rail: string }
export interface Style { name: string; tex: string; roof: RoofKind; roofTex: string; floors: number; piloti: boolean; pitch: number; size: [number, number]; pals: Palette[] }
const p = (wall: string, trim: string, roof: string, rail = wall): Palette => ({ wall, trim, roof, rail });

export const STYLES: Record<StyleId, Style> = {
  villa: { name: '빨간벽돌 빌라', tex: 'brick', roof: 'flat', roofTex: 'urethane', floors: 4, piloti: true, pitch: .5, size: [3, 3], pals: [p('#e2cfc6', '#d9d4c8', '#ffffff'), p('#d9b48f', '#cfc9bb', '#e8f0dc', '#e6d2b6'), p('#a98a7c', '#ded8cb', '#d8e6e0'), p('#e9dcc6', '#b98a6a', '#ffffff')] },
  shop: { name: '상가 건물', tex: 'tile', roof: 'flat', roofTex: 'urethane', floors: 3, piloti: false, pitch: .5, size: [3, 2], pals: [p('#fbf6ea', '#c9c4b8', '#ffffff'), p('#e9cfb4', '#bdb3a4', '#e8f0dc'), p('#c6d6d8', '#dfe0da', '#d8e6e0'), p('#e8b9a4', '#d8cfc2', '#ffffff')] },
  yangok: { name: '2층 양옥', tex: 'stucco', roof: 'flat', roofTex: 'urethane', floors: 2, piloti: false, pitch: .55, size: [3, 3], pals: [p('#fff4dc', '#b5684c', '#ffffff', '#c98a68'), p('#f2e3cf', '#7d9a8c', '#e8f0dc', '#8fb0a0'), p('#ecd8cf', '#a4564c', '#d8e6e0', '#b9756a'), p('#e4e8e2', '#6f8796', '#ffffff', '#86a0b0')] },
  hanok: { name: '기와집', tex: 'stucco', roof: 'hip', roofTex: 'giwa', floors: 1, piloti: false, pitch: .56, size: [4, 2], pals: [p('#fbf3e2', '#7a4a30', '#ffffff'), p('#f4ead8', '#6a4632', '#6fa0d8'), p('#f6ead6', '#80503a', '#e88a62'), p('#eef0e6', '#5b4a3a', '#7fbf9a')] },
  slate: { name: '함석지붕 집', tex: 'block', roof: 'gable', roofTex: 'slate', floors: 1, piloti: false, pitch: .5, size: [3, 2], pals: [p('#fff3df', '#cfc6b4', '#5b93d0'), p('#e6efe6', '#c4c8ba', '#e0774c'), p('#f3dccb', '#c9bba9', '#58a583'), p('#dfe6ec', '#b9bdbb', '#c65548')] },
  apt: { name: '주공아파트', tex: 'stucco', roof: 'flat', roofTex: 'concrete', floors: 5, piloti: false, pitch: .5, size: [6, 2], pals: [p('#fffaf0', '#e8e2d2', '#ffffff', '#f2c98c'), p('#f4f6f2', '#dde3e0', '#ffffff', '#9cc4d4'), p('#fdf1e6', '#e8d9cc', '#ffffff', '#e8a894'), p('#f3f5e8', '#dcdfca', '#ffffff', '#a9c890')] },
  church: { name: '동네 교회', tex: 'brick', roof: 'gable', roofTex: 'slate', floors: 2, piloti: false, pitch: .85, size: [3, 4], pals: [p('#ffffff', '#e8e2d4', '#8a4a3e'), p('#e0c0a0', '#ede6d8', '#51636e'), p('#c0a79c', '#e8e2d4', '#4d6a5c'), p('#f0e4d4', '#c9a58c', '#7a4038')] },
};

export interface Placed { mod: string; x: number; y: number; z: number; rot: number; s?: [number, number, number]; floor: number; lit?: boolean; sign?: number; tint?: string; text?: string }

export const houseSize = (h: House) => ({ w: h.nx * BAY, d: h.nz * BAY, H: h.floors * FLOOR });
export const roofRise = (h: House) => h.roof === 'flat' ? .9 : Math.min(houseSize(h).w, houseSize(h).d) / 2 * STYLES[h.style].pitch * 1.25;

/** 지붕·필로티 등 서로 맞지 않는 조합을 바로잡는다 */
export function normalize(h: House): House {
  h.nx = Math.min(MAX_BAYS, Math.max(1, Math.round(h.nx)));
  h.nz = Math.min(MAX_BAYS, Math.max(1, Math.round(h.nz)));
  h.floors = Math.min(MAX_FLOORS, Math.max(h.piloti ? 2 : 1, Math.round(h.floors)));
  return h;
}

export function layout(h: House): Placed[] {
  const out: Placed[] = [], r = rng(h.seed), { w, d, H } = houseSize(h), st = STYLES[h.style];
  const put = (mod: string, x: number, y: number, z: number, rot = 0, floor = 0, more: Partial<Placed> = {}) => out.push({ mod, x, y, z, rot, floor, ...more });
  const box = (x: number, y: number, z: number, s: [number, number, number], floor: number, tint?: string) => put('unit', x, y, z, 0, floor, { s, tint });
  const sides = [ // 앞, 오른쪽, 뒤, 왼쪽
    { n: h.nx, rot: 0, at: (i: number): [number, number] => [(i + .5) * BAY - w / 2, d / 2] },
    { n: h.nz, rot: Math.PI / 2, at: (i: number): [number, number] => [w / 2, d / 2 - (i + .5) * BAY] },
    { n: h.nx, rot: Math.PI, at: (i: number): [number, number] => [w / 2 - (i + .5) * BAY, -d / 2] },
    { n: h.nz, rot: -Math.PI / 2, at: (i: number): [number, number] => [-w / 2, (i + .5) * BAY - d / 2] },
  ];
  const door = h.style === 'shop' && h.nx > 1 ? h.nx - 1 : Math.floor((h.nx - 1) / 2);

  const pick = (s: number, f: number, i: number, n: number): string => {
    const front = s === 0, back = s === 2, q = r();
    if (front && f === 0 && i === door && !h.piloti) return ['yangok', 'hanok', 'slate'].includes(h.style) ? 'homedoor' : 'door';
    switch (h.style) {
      case 'villa': return front ? (i === door ? 'win' : f === 0 ? 'winbar' : 'balcony') : back ? (i % 2 ? 'winsmall' : f === 0 ? 'winbar' : 'win') : i === n >> 1 ? (f === 0 ? 'winbar' : 'win') : 'blank';
      case 'shop': return f === 0 ? (front || (s === 1 && i === 0) ? (q < .14 && front ? 'shutter' : 'shop') : back && i === 0 ? 'homedoor' : 'blank') : front || s === 1 ? 'ribbon' : i % 2 ? 'winsmall' : 'win';
      case 'yangok': return front ? (f > 0 && i !== door ? 'veranda' : 'win') : back ? (i % 2 ? 'winsmall' : 'win') : i % 2 ? 'win' : 'blank';
      case 'apt': return front ? 'balcony' : back ? (i % 3 === 1 ? 'winsmall' : 'win') : 'blank';
      case 'church': return front ? (f === 0 && i !== door ? 'win' : 'blank') : back ? 'blank' : 'win';
      default: return back && i % 2 ? 'winsmall' : (s === 1 || s === 3) && i > 0 ? 'blank' : 'win';
    }
  };

  for (let f = 0; f < h.floors; f++) {
    const y = f * FLOOR;
    if (f === 0 && h.piloti) { piloti(); continue; }
    sides.forEach((s, si) => {
      for (let i = 0; i < s.n; i++) {
        const [x, z] = s.at(i), mod = pick(si, f, i, s.n);
        put(mod, x, y, z, s.rot, f, { lit: r() < .62 });
        const nx = Math.sin(s.rot), nz = Math.cos(s.rot), tx = nz, tz = -nx;
        if (mod === 'shop' || mod === 'shutter') put('sign', x, y, z, s.rot, f, { sign: Math.floor(r() * 64) });
        if (mod === 'ribbon' && si === 0 && r() < .6) put('sign', x, y - .3, z, s.rot, f, { sign: Math.floor(r() * 64) });
        if (mod === 'ribbon' && si === 0 && i === s.n - 1) put('signside', x + tx * 1.1, y + .1, z + tz * 1.1, s.rot, f, { sign: Math.floor(r() * 64) });
        if (['win', 'winsmall', 'blank'].includes(mod) && si > 0 && f > 0 && h.style !== 'church' && h.style !== 'hanok' && r() < .3) put('aircon', x + tx * .1, y + .05, z + tz * .1, s.rot, f);
      }
    });
    // 층 사이 띠
    if (h.style !== 'hanok' && h.style !== 'slate' && f > 0) box(0, y, 0, [w + .1, h.style === 'apt' ? .1 : .18, d + .1], f);
    // 층 바닥
    box(0, y + .04, 0, [w - .3, .08, d - .3], f);
  }

  // 배관은 벽이 있는 층에만
  if (h.style === 'villa' || h.style === 'apt') for (let f = h.piloti ? 1 : 0; f < h.floors; f++) put('gaspipe', -w / 2, f * FLOOR, -d / 2 + .5, -Math.PI / 2, f);
  if (h.style === 'yangok' && h.floors > 1 && h.nz > 1) put('stair', w / 2 + .55, 0, -d / 2 + 2.1, 0, 0);
  if (h.style === 'apt') {
    for (const s of [1, -1]) box(s * (w / 2 + .012), H * .5, d * .28, [.03, H - .2, .7], 1, st.pals[h.pal % st.pals.length].rail);
    put('text', w / 2 + .03, H - 1.6, -d * .08, Math.PI / 2, h.floors - 1, { text: String(101 + h.seed % 9) });
    put('text', -w / 2 - .03, H - 1.6, -d * .08, -Math.PI / 2, h.floors - 1, { text: String(101 + h.seed % 9) });
  }

  roof();
  return out;

  function piloti() {
    const nodes = new Set<string>();
    for (let i = 0; i <= h.nx; i++) for (let j = 0; j <= h.nz; j++) {
      const edge = i === 0 || i === h.nx || j === 0 || j === h.nz, step = (i % 2 === 0 || i === h.nx) && (j % 2 === 0 || j === h.nz);
      if (edge && step) nodes.add(`${i},${j}`);
    }
    for (const k of nodes) { const [i, j] = k.split(',').map(Number); put('piloti', (i * BAY - w / 2) * (1 - .5 / w), 0, (j * BAY - d / 2) * (1 - .5 / d), 0, 0); }
    // 계단실: 뒤쪽 한 칸만 벽으로 막는다
    const cx = (door + .5) * BAY - w / 2, cz = -d / 2 + BAY / 2;
    put('door', cx, 0, cz + BAY / 2, 0, 0, { lit: true });
    put('blank', cx + BAY / 2, 0, cz, Math.PI / 2, 0); put('blank', cx, 0, cz - BAY / 2, Math.PI, 0); put('blank', cx - BAY / 2, 0, cz, -Math.PI / 2, 0);
    box(0, FLOOR - .06, 0, [w - .02, .14, d - .02], 0, '#cfcabd');
    box(0, .02, 0, [w + .3, .06, d + .3], 0, '#a7a49c');
    for (let i = 0; i < h.nx; i++) {
      const x = (i + .5) * BAY - w / 2;
      if (i !== door || h.nz > 2) { put('pilotilamp', x, 0, d / 2 - BAY * .7, 0, 0, { lit: true }); }
      if (h.nz > 1) for (const k of [0, 1]) box(x - BAY / 2 + .12 + k * (BAY - .24), .056, d / 2 - 1.9, [.09, .012, 3.6], 0, '#f4f1e6');
      if (i !== door && h.nz > 1) { put('parkstop', x, .05, d / 2 - 4.1, 0, 0); if (r() < .55) put('car', x, .05, d / 2 - 2.1, 0, 0, { tint: ['#e8e6de', '#9fb6c4', '#c9463a', '#d8b84a', '#5e6a72'][Math.floor(r() * 5)] }); }
    }
  }

  function roof() {
    const f = h.floors - 1;
    if (h.roof !== 'flat') {
      const along = w >= d, L = (along ? w : d) + (h.style === 'hanok' ? 1.7 : .9), D = (along ? d : w) + (h.style === 'hanok' ? 1.7 : 1.0), up = roofRise(h);
      put(h.roof, 0, H, 0, along ? 0 : Math.PI / 2, f, { s: [L, up, D] });
      if (h.style === 'hanok' || h.style === 'slate') box(0, H, 0, [w + .12, .16, d + .12], f);
      const rl = h.roof === 'hip' ? L * .5 : L + .06;
      put('ridge', 0, H + up * (h.roof === 'hip' ? 1 : 1.07), 0, along ? 0 : Math.PI / 2, f, { s: [rl, 1.1, 1.1] });
      if (h.style === 'church') { put('cross', 0, H + .1, d / 2 - .8, 0, f, { lit: true }); }
      return;
    }
    box(0, H + .06, 0, [w, .14, d], f); put('deck', 0, H + .14, 0, 0, f, { s: [w - .36, .02, d - .36] });
    sides.forEach(s => { for (let i = 0; i < s.n; i++) { const [x, z] = s.at(i); put('parapet', x, H + .1, z, s.rot, f); } });
    const room = Math.min(w, d);
    if (h.style === 'church') { put('cross', 0, H + .1, d / 2 - .9, 0, f, { lit: true }); return; }
    const right = r() < .5 ? 1 : -1;
    if (room > 4.6) put('oktap', right * (w / 2 - 1.75), H + .14, -d / 2 + 1.5, 0, f, { lit: r() < .7 });
    if (room > 2.5) put('tank', -right * (w / 2 - 1.3), H + .14, -d / 2 + 1.25, 0, f, { tint: r() < .6 ? '#f2b81f' : '#3f7fc0' });
    if (h.style !== 'apt') put(r() < .5 ? 'dish' : 'antenna', -right * (w / 2 - .6), H + .14, d / 2 - .6, 0, f);
    if (room > 4.6 && (h.style === 'yangok' || h.style === 'villa')) put(h.style === 'yangok' ? 'jangdok' : 'laundry', right * (w / 2 - 2), H + .14, d / 2 - 1.3, 0, f);
  }
}
