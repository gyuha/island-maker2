import { expect, test } from 'vitest';
import { lineDist, type P2 } from '../src/util';
import { Bridges } from '../src/world/bridge';
import { Terrain } from '../src/world/terrain';
import type { Path } from '../src/world/types';

// 처음 섬: 바닷가에서 20m쯤 나가면 바다다
const T = new Terrain(); T.isle(); T.carve([]);
const road = (pts: P2[], w = 2.2, kind: Path['kind'] = 'cement') => ({ id: 0, type: 'path', kind, w, pts }) as Path;
const build = (...p: Path[]) => { const b = new Bridges(); b.build(p, T); return b; };
const long = (b: Bridges) => b.rails.reduce((s, r) => s + r.l, 0);
const A: P2[] = [[-10, 30], [10, 30]], B: P2[] = [[0, 22], [0, 38]];

test('한 줄 다리는 난간이 둘레를 한 번 두른다', () => {
  const b = build(road(A)); expect(long(b)).toBeGreaterThan(43); expect(long(b)).toBeLessThan(45.5);
  for (const r of b.rails) expect(Math.min(Math.abs(Math.abs(r.z - 30) - 1.18), Math.abs(Math.abs(r.x) - 9.93))).toBeLessThan(.12);
});
test('엇갈린 다리 안쪽에는 난간이 없고 상판이 이어진다', () => {
  const b = build(road(A), road(B, 2.2, 'dirt'));
  for (const r of b.rails) if (Math.abs(r.x) < 5 && Math.abs(r.z - 30) < 5) for (const p of [A, B]) expect(lineDist(r.x, r.z, p)).toBeGreaterThan(.9);
  for (let x = -9; x <= 9; x += .5) expect(b.at(x, 30)).toBeCloseTo(.86, 1); for (let z = 23; z <= 37; z += .5) expect(b.at(0, z)).toBeCloseTo(.86, 1);
  expect(b.at(5, 34)).toBe(-Infinity);
});
test('같은 자리를 여러 번 그어도 한 번 그은 것과 같다', () => {
  const one = build(road(A)), many = build(road(A), road(A), road(A)); const cm = (b: Bridges) => b.rails.map(r => [r.x, r.y, r.z, r.rot, r.l].map(v => Math.round(v * 100) || 0));
  expect(cm(many)).toEqual(cm(one)); expect(many.piers).toEqual(one.piers); expect(many.slabs[0].P.length).toBe(one.slabs[0].P.length);
});
test('나란히 채우면 좁은 틈이 메워진 한 판이 된다', () => {
  const b = build(...[0, 1, 2, 3].map(i => road([[-6, 26 + i * 3], [6, 26 + i * 3]])));
  expect(long(b)).toBeLessThan(2 * (12 + 11.5) + 2); for (let z = 25; z <= 36; z += .25) expect(b.at(0, z)).toBeGreaterThan(.5);
});
test('뭍으로 이어지는 쪽은 열려 있다', () => {
  const b = build(road([[0, 8], [0, 32]])); expect(b.rails.length).toBeGreaterThan(6);
  for (const r of b.rails) expect(r.z).toBeGreaterThan(12); const near = Math.min(...b.rails.map(r => r.z)); for (const r of b.rails) if (r.z < near + 3) expect(Math.abs(r.x)).toBeGreaterThan(.9);
});
test('길을 모두 지우면 상판도 사라진다', () => { const b = build(road(A)); b.build([], T); expect(b.at(0, 30)).toBe(-Infinity); expect(b.rails.length + b.piers.length + b.slabs[0].P.length).toBe(0); });
test('섬 안쪽 개울과 연못도 다리로 건넌다', () => {
  const L = new Terrain(); L.isle(); L.carve([{ id: 1, type: 'stream', w: 3, pts: [[-14, 0], [14, 0]] }, { id: 2, type: 'pond', x: 0, z: 9, r: 2 }]);
  const b = new Bridges(), dry = L.at(5, -6); b.build([road([[5, -8], [5, 6]]), road([[-5, 9], [5, 9]], 1.6, 'dirt')], L); expect(L.at(5, 0)).toBeGreaterThan(.3);
  for (const [x, z] of [[5, -1], [5, 0], [5, 1], [-1, 9], [0, 9], [1, 9]]) expect(b.at(x, z)).toBeGreaterThan(L.at(x, z, L.base)); expect(b.at(5, -6)).toBe(-Infinity); expect(dry).toBeCloseTo(L.at(5, -6, L.base));
  for (const r of b.rails) if (r.x > 3 && Math.abs(r.z) < 4) expect(Math.abs(r.x - 5)).toBeGreaterThan(1);
});
