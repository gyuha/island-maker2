// 원본 타이틀과 같은 구도에서 색·명암을 비교한다.
//   node e2e/mood.mjs                   검사
//   node e2e/mood.mjs --ref 원본.png    원본에서 통계만 뽑아 mood-ref.json에 적는다(그림은 저장소에 넣지 않는다)
import { readFileSync, writeFileSync } from 'node:fs';
import { open } from './lib.mjs';
const REF = new URL('./mood-ref.json', import.meta.url), LIMIT = { dE: 15, dL: 8, ratio: [.75, 1.33] };
// 제목·섬·먼 섬을 피한 자리 [x, y, 너비, 높이]
const AREAS = { 하늘: [[1250, 10, 340, 80]], 수평선: [[10, 226, 380, 22], [1210, 226, 380, 22]], 먼바다: [[10, 335, 430, 85], [1160, 335, 430, 85]], 앞바다: [[10, 800, 590, 90], [1010, 800, 580, 90]] };

const measure = (page, png) => page.evaluate(async ([src, areas]) => {
  const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 1600, 900);
  const lab = (r, gg, b) => { const f = v => (v /= 255) > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92, [R, G, B] = [f(r), f(gg), f(b)], h = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; const x = h((.4124 * R + .3576 * G + .1805 * B) / .95047), y = h(.2126 * R + .7152 * G + .0722 * B), z = h((.0193 * R + .1192 * G + .9505 * B) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const out = {};
  for (const [k, rs] of Object.entries(areas)) { const s = [0, 0, 0]; let n = 0; for (const r of rs) { const d = g.getImageData(...r).data; for (let i = 0; i < d.length; i += 4) { lab(d[i], d[i + 1], d[i + 2]).forEach((v, j) => s[j] += v); n++; } } out[k] = s.map(v => +(v / n).toFixed(2)); }
  const d = g.getImageData(0, 0, 1600, 900).data; let s = 0, q = 0, n = 0; for (let i = 0; i < d.length; i += 16) { const L = lab(d[i], d[i + 1], d[i + 2])[0]; s += L; q += L * L; n++; }
  out.L = +(s / n).toFixed(2); out.sd = +Math.sqrt(q / n - (s / n) ** 2).toFixed(2); return out;
}, ['data:image/png;base64,' + png.toString('base64'), AREAS]);

const g = await open({ url: process.env.URL, start: false }), i = process.argv.indexOf('--ref');
if (i > 0) { const m = await measure(g.page, readFileSync(process.argv[i + 1])); writeFileSync(REF, JSON.stringify(m, null, 1) + '\n'); console.log(m); await g.close(); process.exit(0); }
await g.page.waitForTimeout(1500); const png = await g.page.screenshot({ path: 'e2e/out/mood.png' }), me = await measure(g.page, png), ref = JSON.parse(readFileSync(REF)); let bad = 0; await g.close();
const say = (k, v, ok) => { if (!ok) bad++; console.log(`${ok ? '통과' : '실패'}  ${k}: ${v}`); };
for (const k of Object.keys(AREAS)) { const e = Math.hypot(...me[k].map((v, j) => v - ref[k][j])); say(k, `ΔE76 ${e.toFixed(1)} (기준 ≤ ${LIMIT.dE}) 이 게임 ${me[k]} / 원본 ${ref[k]}`, e <= LIMIT.dE); }
say('평균 휘도', `차 ${Math.abs(me.L - ref.L).toFixed(1)} (기준 ≤ ${LIMIT.dL})`, Math.abs(me.L - ref.L) <= LIMIT.dL);
const r = me.sd / ref.sd; say('명암 표준편차 비', `${r.toFixed(2)} (기준 ${LIMIT.ratio.join('~')})`, r >= LIMIT.ratio[0] && r <= LIMIT.ratio[1]);
process.exit(bad ? 1 : 0);
