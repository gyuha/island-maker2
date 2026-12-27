import { describe, expect, it } from 'vitest';
import { BAY, FLOOR, houseSize, layout, MAX_FLOORS, normalize, STYLES } from '../src/world/house';
import type { House, StyleId } from '../src/world/types';
const mk = (o: Partial<House> = {}) => normalize({ id: 1, type: 'house', style: 'villa', x: 0, z: 0, rot: 0, nx: 3, nz: 3, floors: 4, piloti: false, roof: 'flat', pal: 0, light: true, seed: 7, ...o });
const WALLS = ['win', 'winbar', 'winsmall', 'blank', 'balcony', 'veranda', 'door', 'homedoor', 'shop', 'shutter', 'ribbon'];

describe('건물', () => {
  for (const style of Object.keys(STYLES) as StyleId[]) it(`${STYLES[style].name}: 층마다 네 면이 빈틈없이 찬다`, () => {
    for (let floors = 1; floors <= MAX_FLOORS; floors++) {
      const h = mk({ style, floors }), w = layout(h).filter(p => WALLS.includes(p.mod));
      expect(houseSize(h).H).toBeCloseTo(floors * FLOOR);
      for (let f = 0; f < floors; f++) { const q = w.filter(p => p.floor === f && Math.abs(p.y - f * FLOOR) < .01); expect(q.length).toBeGreaterThanOrEqual(2 * (h.nx + h.nz)); }
      expect(Math.max(...w.map(p => p.floor))).toBe(floors - 1);
    }
  });
  it('필로티는 1층에 기둥만 두고 외벽 모듈을 놓지 않는다', () => {
    const h = mk({ piloti: true }), p = layout(h), { w, d } = houseSize(h);
    expect(p.filter(q => q.mod === 'piloti').length).toBeGreaterThanOrEqual(4);
    const onEdge = p.filter(q => WALLS.includes(q.mod) && q.y < FLOOR - .1 && q.z > d / 2 - .1);
    expect(onEdge).toEqual([]);
    expect(p.filter(q => WALLS.includes(q.mod) && Math.abs(q.y - FLOOR) < .01).length).toBeGreaterThanOrEqual(2 * (h.nx + h.nz));
    expect(w).toBeCloseTo(3 * BAY);
  });
  it('층수·칸수를 범위 안으로 맞추고, 필로티는 최소 2층이다', () => {
    expect(mk({ floors: 99, nx: 0, nz: 50 })).toMatchObject({ floors: 5, nx: 1, nz: 8 });
    expect(mk({ floors: 1, piloti: true }).floors).toBe(2);
  });
  it('같은 씨앗이면 같은 건물이 나온다', () => expect(layout(mk())).toEqual(layout(mk())));
});
