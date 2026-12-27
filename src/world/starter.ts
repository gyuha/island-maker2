import type { P2 } from '../util';
import type { State } from './state';
/** 처음 만나는 섬: 필로티 빌라, 상가, 기와집과 골목 */
export function starter(st: State) {
  st.objs = []; st.terrain.isle();
  const H = Math.PI;
  st.add({ type: 'path', kind: 'cement', w: 2.4, pts: [[-2.2, 25], [-1.8, 20], [-1.4, 14], [-.6, 9.5], [1.5, 6.2], [6, 5], [10.5, 5.6]] as P2[] });
  st.add({ type: 'path', kind: 'paver', w: 1.8, pts: [[-.4, 9], [-4, 7.4], [-8.4, 7]] as P2[] });
  st.add({ type: 'house', style: 'villa', x: -4.6, z: .2, rot: .12, nx: 3, nz: 3, floors: 4, piloti: true, roof: 'flat', pal: 0, light: true, seed: 12 });
  st.add({ type: 'house', style: 'shop', x: 5.4, z: .2, rot: -.16, nx: 3, nz: 2, floors: 3, piloti: false, roof: 'flat', pal: 0, light: true, seed: 5 });
  st.add({ type: 'house', style: 'hanok', x: -10.4, z: 3.2, rot: .75, nx: 2, nz: 2, floors: 1, piloti: false, roof: 'hip', pal: 1, light: true, seed: 3 });
  for (const [k, x, z, s] of [['cherry', -9.6, 8.8, 1.05], ['cherry', 9.4, 8.6, 1.1], ['cherry', -6.6, 11, .8], ['pine', 7.6, -7.8, 1.25], ['pine', 4.6, -9.6, 1.4], ['pine', 10.2, -6, 1.05], ['pine', -2.6, -9.4, 1.2], ['ginkgo', 11.6, -1.2, 1.1], ['zelkova', 12.6, 2.6, .85], ['persimmon', -12.2, -1.8, 1], ['gaenari', -12.4, 6.6, 1], ['gaenari', 3, 11.4, .9], ['gaenari', 13, 5.6, 1], ['azalea', -4.4, 10.2, 1], ['azalea', 1.9, 9.6, .9], ['azalea', 6.9, 9.9, 1], ['cosmos', -7.7, 9.4, 1], ['cosmos', 4.6, 9, 1], ['rock', -13.6, 9.4, 1.3], ['rockb', 5.2, 14.4, 1.2], ['rock', 13.8, 9, 1.4], ['rockb', -3.8, 15, .7], ['rock', -17.6, 4, 1.5]] as [string, number, number, number][]) st.add({ type: 'plant', k, x, z, rot: x * 2.3, s });
  for (const [k, x, z, rot] of [['pole', 1.2, 8.2, .3], ['pole', 11.4, 7.1, -.2], ['pole', -8.2, 5.6, .6], ['lamp', -3.4, 11.8, H / 2], ['parasol', 8.6, 6.9, .4], ['pyeong', 4.4, 7.4, .2], ['mail', 2.6, 4.7, -.16], ['phone', 9.6, 3.5, -.16], ['scooter', 1.6, 4.6, 1.2], ['jangdok', -12.6, 1.4, 1], ['boat', 4.4, 20.4, 1.1], ['tetrapod', 15.6, 6.6, .4], ['tetrapod', 16.6, 4.8, 1.7], ['tetrapod', 15.2, 8.6, 2.6]] as [string, number, number, number][]) st.add({ type: 'prop', k, x, z, rot });
  st.add({ type: 'critter', k: 'dog', x: 1.4, z: 11.2, rot: .4, c: 0 }); st.add({ type: 'critter', k: 'cat', x: 5.8, z: 9.2, rot: 1.2, c: 0 }); st.add({ type: 'critter', k: 'hen', x: -8, z: 8, rot: 2, c: 0 });
}
