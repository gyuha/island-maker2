import { describe, expect, it } from 'vitest';
import { resample } from '../src/util';
import { starter } from '../src/world/starter';
import { State } from '../src/world/state';
import { DEEP, SIZE } from '../src/world/terrain';
const fresh = () => { const s = new State(); starter(s); s.terrain.carve(s.objs); return s; };

describe('저장', () => {
  it('저장하고 불러오면 객체·지형·부가 정보가 그대로다', () => {
    const a = fresh(); a.terrain.grow(26, 0, 6); a.add({ type: 'pond', x: 3, z: 12, r: 2 }); const b = new State(), extra = b.load(a.save({ season: 2, hour: 21 }));
    expect(b.objs).toEqual(a.objs); expect(extra).toMatchObject({ season: 2, hour: 21 });
    expect(Math.max(...a.terrain.base.map((v, i) => Math.abs(v - b.terrain.base[i])))).toBeLessThan(.003);
    const ids = b.objs.map(o => o.id), n = b.add({ type: 'prop', k: 'pole', x: 0, z: 0, rot: 0 }); expect(ids).not.toContain(n.id);
  });
  it('깨진 저장본은 거부한다', () => {
    const s = fresh(); for (const bad of ['', '{}', '{"v":1,"objs":[{"type":"x"}],"h":""}', '{"v":1,"objs":[],"h":"AAAA"}']) expect(() => s.load(bad)).toThrow();
  });
});
describe('실행 취소', () => {
  it('객체와 지형을 함께 되돌리고 다시 실행한다', () => {
    const s = fresh(), n = s.objs.length, y = s.terrain.baseAt(30, 0);
    s.begin(); s.add({ type: 'prop', k: 'mail', x: 0, z: 0, rot: 0 }); s.terrain.grow(30, 0, 5); expect(s.commit()).toBe(true);
    const up = s.terrain.baseAt(30, 0); expect(up).toBeGreaterThan(y);
    s.undo(); expect(s.objs.length).toBe(n); expect(s.terrain.baseAt(30, 0)).toBe(y); s.redo(); expect(s.objs.length).toBe(n + 1); expect(s.terrain.baseAt(30, 0)).toBe(up);
  });
  it('달라진 것이 없으면 단계를 남기지 않는다', () => { const s = fresh(); s.begin(); expect(s.commit()).toBe(false); expect(s.canUndo).toBe(false); });
  it('50단계까지 기억한다', () => { const s = fresh(); for (let i = 0; i < 60; i++) { s.begin(); s.add({ type: 'prop', k: 'pole', x: i, z: 0, rot: 0 }); s.commit(); } let n = 0; while (s.undo()) n++; expect(n).toBe(50); });
  it('처음 섬으로 되돌린 것도 취소할 수 있다', () => { const s = fresh(); s.begin(); s.add({ type: 'prop', k: 'pole', x: 1, z: 0, rot: 0 }); s.commit(); const n = s.objs.length; s.begin(); starter(s); s.commit(); s.undo(); expect(s.objs.length).toBe(n); });
});
describe('지형', () => {
  it('시작 섬은 가운데가 땅이고 먼 곳은 바다다', () => { const t = fresh().terrain; expect(t.at(0, 6)).toBeGreaterThan(.8); expect(t.at(50, 50)).toBeCloseTo(DEEP); });
  it('섬 넓히기는 땅을 돋우기만 하고 바다 끝에서는 거부한다', () => { const s = fresh(), b = s.terrain.base.slice(); expect(s.terrain.grow(24, 4, 6)).toBe(true); s.terrain.carve([]); expect(s.terrain.at(24, 4)).toBeGreaterThan(.8); expect(s.terrain.base.every((v, i) => v >= b[i])).toBe(true); expect(s.terrain.grow(SIZE / 2, 0, 5)).toBe(false); });
  it('개울은 땅을 파고, 지우면 원래 땅으로 돌아온다', () => { const s = fresh(), y = s.terrain.at(2, 8), o = s.add({ type: 'stream', w: 2.4, pts: [[-6, 8], [2, 8], [8, 8]] }); s.terrain.carve(s.objs); expect(s.terrain.at(2, 8)).toBeLessThan(y - .3); s.remove(o.id); s.terrain.carve(s.objs); expect(s.terrain.at(2, 8)).toBeCloseTo(y); });
});
describe('선 다듬기', () => it('일정한 간격으로 나누고 양 끝을 지킨다', () => { const p = resample([[0, 0], [10, 0]], 1); expect(p[0]).toEqual([0, 0]); expect(p.at(-1)![0]).toBeCloseTo(10); for (let i = 1; i < p.length; i++) expect(p[i][0] - p[i - 1][0]).toBeLessThan(1.6); }));
