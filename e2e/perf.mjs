// 1600×900에서 건물이 많은 섬을 돌려 보며 평균 fps와 콘솔 오류를 잰다
import { open, W, H } from './lib.mjs';
const g = await open({ url: process.env.URL });
const r = await g.page.evaluate(async () => {
  const { state, view, orbit, env, stats, game } = window.__game, gl = document.querySelector('#gl').getContext('webgl2'), ext = gl.getExtension('WEBGL_debug_renderer_info');
  for (const [x, z] of [[24, 0], [24, 14], [-24, 0], [-24, 14], [12, 22], [-12, 22]]) state.terrain.grow(x, z, 10); view.dirty.terrain = true;
  const styles = ['villa', 'shop', 'apt', 'yangok', 'hanok', 'slate', 'church']; let k = 0;
  for (const x of [-27, -18, 20, 29]) for (const z of [-2, 7, 16]) { state.add({ type: 'house', style: styles[k % 7], x, z, rot: 0, nx: 3, nz: 2, floors: 1 + k % 5, piloti: k % 3 === 0, roof: 'flat', pal: k % 4, light: true, seed: k + 1 }); k++; }
  for (let i = 0; i < 40; i++) state.add({ type: 'plant', k: ['cherry', 'pine', 'ginkgo', 'zelkova'][i % 4], x: -30 + i * 1.5, z: 22 + (i % 3) * 2, rot: i, s: 1 }); view.dirty.objs = true;
  const out = [], next = () => new Promise(q => requestAnimationFrame(q)); for (let i = 0; i < 40; i++) await next();
  for (const [name, hour, season] of [['봄 오후', 16.7, 0], ['여름 한낮', 13, 1], ['가을 저녁', 18.6, 2], ['겨울 밤', 21.5, 3]]) {
    env.hour = hour; env.season = season; view.setSeason(season); for (let i = 0; i < 20; i++) await next();
    const t = performance.now(); let n = 0, worst = 0, p = t; while (performance.now() - t < 4000) { orbit.yaw += .008; const q = await next(); worst = Math.max(worst, q - p); p = q; n++; } out.push([name, n * 1000 / (performance.now() - t), worst]);
  }
  void game; return { out, gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '?', size: [gl.drawingBufferWidth, gl.drawingBufferHeight], houses: state.get('house').length, tris: stats.tris, calls: stats.calls };
});
await g.page.screenshot({ path: 'e2e/out/perf.png' }); await g.close();
const fps = r.out.reduce((s, o) => s + o[1], 0) / r.out.length; for (const [k, f, w] of r.out) console.log(`${k}: ${f.toFixed(1)}fps, 가장 긴 프레임 ${w.toFixed(0)}ms`);
console.log(`GPU ${r.gpu}\n버퍼 ${r.size.join('×')}, 건물 ${r.houses}채, 삼각형 ${r.tris}, 드로콜 ${r.calls}\n평균 ${fps.toFixed(1)}fps (기준 ≥ 30), 콘솔 오류 ${g.errors.length}건`); if (g.errors.length) console.log(g.errors.join('\n'));
const full = r.size[0] === W && r.size[1] === H; if (!full) console.log('해상도가 1600×900이 아님'); process.exit(fps >= 30 && !g.errors.length && full ? 0 : 1);
