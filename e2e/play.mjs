// 실제 마우스·키보드로 섬을 만들어 본다
import assert from 'node:assert/strict';
import { open } from './lib.mjs';
const g = await open({ url: process.env.URL }), { page } = g, m = page.mouse; let n = 0;
const ev = (f, a) => page.evaluate(f, a), frame = () => ev(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const step = async (name, f) => { try { await f(); n++; console.log('통과 ', name); } catch (e) { console.log('실패 ', name, '\n', e.message); await page.screenshot({ path: 'e2e/out/fail.png' }); await g.close(); process.exit(1); } };
/** 땅 위의 점을 화면 좌표로 */
const at = (x, z) => ev(([x, z]) => { const { orbit, view } = window.__game, v = orbit.target.clone().set(x, Math.max(view.surface(x, z), 0), z).project(orbit.cam); return [(v.x * .5 + .5) * innerWidth, (.5 - v.y * .5) * innerHeight]; }, [x, z]);
const look = async (x, z, dist = 46, pitch = .95) => { await ev(([x, z, d, p]) => { const o = window.__game.orbit; o.target.set(x, 1, z); o.dist = d; o.pitch = p; o.yaw = 0; o.jump(); }, [x, z, dist, pitch]); await frame(); };
const drag = async (...pts) => { const s = []; for (const p of pts) s.push(await at(...p)); await m.move(...s[0]); await m.down(); for (const p of s.slice(1)) await m.move(...p, { steps: 8 }); await frame(); await m.up(); await frame(); };
const click = async (x, z) => { await m.click(...await at(x, z)); await frame(); };
const tool = async t => { await page.locator(`#tools [data-tool=${t}]`).click(); await frame(); }, pick = (set, v) => page.locator(`#opts [data-set=${set}][data-v="${v}"]`).click(), act = async a => { await page.locator(`[data-act="${a}"]`).click(); await frame(); };
/** 솟아나는 애니메이션이 끝날 때까지 */
const settled = () => page.waitForFunction(() => window.__game.view.pop.size === 0, null, { timeout: 5000 });
const objs = t => ev(t => window.__game.state.objs.filter(o => o.type === t), t), hAt = (x, z) => ev(([x, z]) => window.__game.state.terrain.at(x, z), [x, z]), sel = () => ev(() => ({ ...window.__game.game.selected }));
/** 건물을 지나는 수평 광선이 앞벽에서 뒷벽 사이에 부딪히는 횟수(건물 좌표) */
const ray = (id, x, y) => ev(([id, x, y]) => { const { view, state, game } = window.__game, h = state.objs.find(o => o.id === id), R = game.rc.constructor, V = view.ground.mesh.position.constructor, b = view.baseOf(h).base, D = h.nz * 2.4 / 2, c = Math.cos(h.rot), s = Math.sin(h.rot), w = (a, q) => new V(h.x + a * c + q * s, b + y, h.z - a * s + q * c), o = w(x, D + 3), t = w(x, -D - 3), len = o.distanceTo(t), r = new R(o, t.sub(o).normalize(), 0, len); return r.intersectObject(view.houses.get(id).g, true).length; }, [id, x, y]);
const topOf = id => ev(id => { const { view, state, game } = window.__game, h = state.objs.find(o => o.id === id), R = game.rc.constructor, V = view.ground.mesh.position.constructor, d = h.nz * 1.2 + .06, p = new V(h.x + Math.sin(h.rot) * (d - .12), 60, h.z + Math.cos(h.rot) * (d - .12)), r = new R(p, new V(0, -1, 0)); return r.intersectObject(view.houses.get(id).g, true)[0].point.y - view.baseOf(h).base; }, id);

let id;
await step('섬 넓히기: 바다를 끌면 땅이 된다', async () => { await tool('isle'); await look(26, 4, 60, 1.1); assert.ok(await hAt(30, 6) < 0); await drag([18, 2], [24, 2], [31, 2], [31, 9], [23, 9], [18, 9]); assert.ok(await hAt(30, 6) > .5, '땅이 되지 않음'); });
await step('건물: 땅을 끌면 끈 만큼 건물이 선다', async () => { await tool('house'); await pick('style', 'shop'); await look(25, 5); const k = (await objs('house')).length; await drag([20.5, 1.5], [27.7, 6.3]); const a = await objs('house'); assert.equal(a.length, k + 1); const h = a.at(-1); assert.deepEqual([h.style, h.nx, h.nz], ['shop', 3, 2]); id = h.id; assert.equal((await sel()).id, id); });
await step('층수: 1층부터 5층까지 바뀌고 건물 높이가 따라온다', async () => { while ((await sel()).floors > 1) await act('fl-'); const top = []; for (let f = 1; f <= 5; f++) { assert.equal((await sel()).floors, f); assert.equal(await page.locator('#floors').textContent(), f + '층'); await settled(); top.push(await topOf(id)); if (f < 5) await act('fl+'); } assert.ok(await page.locator('[data-act="fl+"]').isDisabled()); for (let i = 1; i < 5; i++) assert.ok(Math.abs(top[i] - top[i - 1] - 2.8) < .15, '층고 ' + top); });
await step('손잡이: 화살표를 끌어 층수를 내린다', async () => { await look(25, 5, 60, .5); await page.waitForTimeout(150); const b = await page.locator('[data-h=fl]').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await m.move(x, y); await m.down(); await m.move(x, y + 130, { steps: 8 }); await m.up(); await frame(); assert.ok((await sel()).floors < 5); while ((await sel()).floors < 4) await act('fl+'); await look(25, 5); });
await step('필로티: 1층은 뚫려 있고 2층은 막혀 있다', async () => { assert.ok(await ray(id, -2.4, 2.1) > 0, '필로티 전에는 1층이 막혀 있어야 함'); await act('piloti'); assert.equal((await sel()).piloti, true); await settled(); assert.equal(await ray(id, -2.4, 2.1), 0, '1층이 막혀 있음'); assert.ok(await ray(id, -2.4, 4.2) >= 2, '2층이 뚫려 있음'); assert.ok(await ev(id => { const { walk, state } = window.__game, h = state.objs.find(o => o.id === id); return walk.free(h.x - 2.4 * Math.cos(h.rot), h.z + 2.4 * Math.sin(h.rot)); }, id), '필로티 아래를 걸을 수 없음'); });
await step('건물: 겹치거나 물 위에는 지을 수 없다', async () => { const k = (await objs('house')).length; await tool('house'); await ev(() => window.__game.game.select(null)); await drag([33.5, -9], [40, -14]); assert.equal((await objs('house')).length, k, '물 위에 지어짐'); await drag([30.5, 3.5], [25.5, 4.5]); assert.equal((await objs('house')).length, k, '겹쳐 지어짐'); });
await step('담', async () => { await tool('wall'); await pick('wall', 'wblock'); await look(24, 6); await drag([19, 8.4], [29, 8.4]); const w = await objs('wall'); assert.equal(w.length, 1); assert.equal(w[0].kind, 'wblock'); });
await step('길', async () => { await tool('path'); await pick('path', 'asphalt'); const k = (await objs('path')).length; await drag([19, 10.4], [30, 10.4]); const p = await objs('path'); assert.equal(p.length, k + 1); assert.equal(p.at(-1).kind, 'asphalt'); assert.ok(await ev(() => window.__game.view.ground.roadAt(25, 10.4)) > .9); });
await step('아스팔트 선: 겹쳐 칠해도 바깥 윤곽에만 나온다', async () => {
  const r = await ev(() => {
    const { state, view } = window.__game, keep = state.objs.slice(), a = (w, pts) => state.add({ type: 'path', kind: 'asphalt', w, pts }), md = view.ground.md, M = 1024, px = 8; state.objs.length = 0;
    a(2, [[-12, 0], [12, 0]]); a(2, [[0, -12], [0, 12]]); for (let i = 0; i < 6; i++) a(2, [[14, i * 1.8 - 5], [22, i * 1.8 - 5 + (i % 2) * .5]]); // 십자로, 그리고 조금씩 틈이 나게 채운 마당
    const t = performance.now(); view.ground.paint(state.objs); const ms = performance.now() - t, v = (x, z) => md[(Math.floor((z + 64) * px) * M + Math.floor((x + 64) * px)) * 4]; let line = 0, inner = 0;
    for (let y = 9; y < M - 9; y++) for (let x = 9; x < M - 9; x++) { const c = md[(y * M + x) * 4]; if (c < 187 || c > 235) continue; line++; let edge = false; for (let q = -4; q <= 4; q++) for (let p = -4; p <= 4; p++) if (md[((y + q) * M + x + p) * 4] < 128) edge = true; if (!edge) inner++; }
    const out = { line, inner, ms, cross: v(0, 0), curb: v(0, 6), side: v(.8, 6), yard: [-4, -2, 0, 2].map(z => v(18, z)) }; state.objs.length = 0; state.objs.push(...keep); view.ground.paint(state.objs); return out;
  });
  assert.ok(r.line > 200, '선이 없음'); assert.equal(r.inner, 0, '안쪽에 선이 있음'); assert.equal(r.cross, 255); assert.equal(r.curb, 255); assert.ok(Math.abs(r.side - 211) < 25, '길 가장자리에 선이 없음'); assert.deepEqual(r.yard, [255, 255, 255, 255]); assert.ok(r.ms < 60, r.ms + 'ms');
});
await step('지형: 누르고 있으면 솟는다', async () => { await tool('land'); await pick('land', 'raise'); await look(0, -12, 46, 1.2); const y = await hAt(-6, -9); await m.move(...await at(-6, -9)); await m.move(...await at(-6, -9.1)); await m.down(); await page.waitForTimeout(500); await m.up(); await frame(); assert.ok(await hAt(-6, -9) > y + .4); });
await step('물: 개울과 연못', async () => { await look(24, 6); await tool('water'); await pick('water', 'pond'); await drag([32, 5], [33.8, 5]); assert.equal((await objs('pond')).length, 1); await pick('water', 'stream'); await drag([18, 11.6], [24, 12.4], [31, 12.6]); assert.equal((await objs('stream')).length, 1); });
await step('다리: 개울을 건너는 길에 다리가 놓이고, 되돌리면 사라진다', async () => {
  const up = () => ev(() => { const { view, state } = window.__game; return view.surface(25, 12.4) - state.terrain.at(25, 12.4); }); assert.ok(await up() < .01);
  await tool('path'); await pick('path', 'cement'); await drag([25, 9.4], [25, 15.4]); assert.ok(await up() > .3, '다리가 없음'); await act('undo'); assert.ok(await up() < .01);
});
await step('식물', async () => { await tool('plant'); await pick('plant', 'cherry'); const k = (await objs('plant')).length; await drag([31, -1], [33, 1]); assert.ok((await objs('plant')).length > k); });
await step('소품', async () => { await tool('prop'); await pick('prop', 'bench'); const k = (await objs('prop')).length; await click(28.3, 3.6); const p = await objs('prop'); assert.equal(p.length, k + 1); assert.equal(p.at(-1).k, 'bench'); });
await step('동물', async () => { await tool('critter'); await pick('critter', 'dog'); const k = (await objs('critter')).length; await click(29.6, 7); assert.equal((await objs('critter')).length, k + 1); });
await step('지우기: 벤치를 치운다', async () => { await tool('erase'); const k = (await objs('prop')).length; await click(28.3, 3.6); assert.equal((await objs('prop')).length, k - 1); });
await step('둘러보기: 건물을 눌러 고르고, 오른쪽 끌기로 돌린다', async () => { await tool('hand'); await look(25, 5, 40, .6); const [x, y] = await ev(id => { const { view, state, orbit } = window.__game, h = state.objs.find(o => o.id === id), v = orbit.target.clone().set(h.x, view.baseOf(h).base + 6, h.z).project(orbit.cam); return [(v.x * .5 + .5) * innerWidth, (.5 - v.y * .5) * innerHeight]; }, id); await m.click(x, y); await frame(); assert.equal((await sel()).id, id); const yaw = await ev(() => window.__game.orbit.yaw); await m.move(300, 300); await m.down({ button: 'right' }); await m.move(420, 300, { steps: 4 }); await m.up({ button: 'right' }); assert.notEqual(await ev(() => window.__game.orbit.yaw), yaw); });
await step('단축키: Esc·` 둘러보기, 1~9·0 도구', async () => {
  const cur = () => ev(() => window.__game.game.tool), press = async k => { await page.keyboard.press(k); await frame(); }, T = ['isle', 'house', 'wall', 'path', 'land', 'water', 'plant', 'prop', 'critter', 'erase'];
  await press('Minus'); assert.equal(await cur(), 'ride'); await press('Digit1'); await press('NumpadSubtract'); assert.equal(await cur(), 'ride');
  for (const pad of ['Digit', 'Numpad']) for (const [i, t] of T.entries()) { await press(pad + (i + 1) % 10); assert.equal(await cur(), t); assert.equal(await page.locator('#tools .on').getAttribute('data-tool'), t); }
  assert.deepEqual(await page.locator('#tools kbd').allInnerTexts(), ['Esc', ...'1234567890-']);
  for (const b of await page.locator('#tools kbd').all()) assert.equal(await b.evaluate(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return s.opacity === '1' && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), true, '단축키 표시가 가려짐');
  for (const k of ['Escape', 'Backquote']) { await press('Digit2'); await ev(id => window.__game.game.select(id), id); await press(k); assert.deepEqual(await ev(() => [window.__game.game.tool, window.__game.game.sel]), ['hand', null]); }
  await press('Escape'); await ev(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Process', code: 'Digit3', bubbles: true }))); assert.equal(await cur(), 'wall', '한글 입력 중');
  await press('Digit5'); await page.locator('#opts input[type=range]').focus(); await press('Digit7'); assert.equal(await cur(), 'plant', '슬라이더를 만진 뒤');
  await act('menu'); await press('Digit1'); assert.equal(await cur(), 'plant', '메뉴가 열려 있을 때'); await press('Backquote'); assert.equal(await page.locator('#modal.on').count(), 0); assert.equal(await cur(), 'plant');
  await act('walk'); await press('Digit1'); assert.equal(await cur(), 'plant', '걷는 중'); await press('Backquote'); assert.equal(await ev(() => window.__game.walk.on), false); await press('Escape');
});
await step('실행 취소·다시 실행', async () => { const k = (await objs('prop')).length; await act('undo'); assert.equal((await objs('prop')).length, k + 1); await page.keyboard.press('Control+y'); await frame(); assert.equal((await objs('prop')).length, k); await page.keyboard.press('Control+z'); await frame(); assert.equal((await objs('prop')).length, k + 1); await act('redo'); assert.equal((await objs('prop')).length, k); });
await step('계절과 시각', async () => { for (const s of [1, 2, 3, 0, 1]) { await act('season'); assert.equal(await ev(() => window.__game.env.season), s); } await page.locator('#hour').fill('21'); assert.equal(await ev(() => window.__game.env.hour), 21); });
await step('걷기: 들어가서 걷고 나온다', async () => { await act('walk'); const p = await ev(() => { const w = window.__game.walk; return [w.on, w.x, w.z]; }); assert.equal(p[0], true); let moved = 0; for (const k of ['w', 'a', 's', 'd']) { await page.keyboard.down(k); await page.waitForTimeout(350); await page.keyboard.up(k); moved = Math.max(moved, await ev(p => Math.hypot(window.__game.walk.x - p[1], window.__game.walk.z - p[2]), p)); } assert.ok(moved > .5, '움직이지 않음'); await page.keyboard.press('Escape'); assert.equal(await ev(() => window.__game.walk.on), false); });
const car = () => ev(() => { const { walk, state } = window.__game, o = walk.drive?.o ?? state.get('prop').filter(q => q.k === 'car').at(-1); return { x: o.x, z: o.z, rot: o.rot, riding: !!walk.drive, on: walk.on, near: walk.near?.k ?? null }; }), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
let parked;
await step('차량: 놓고, 눌러서 타고, 몰고, 내리고, 걸어가서 다시 탄다', async () => {
  await tool('ride'); await pick('ride', 'car'); await look(20, 8, 40, 1.1); const k = (await objs('prop')).length; await drag([21, 10.4], [25, 10.4]); assert.equal((await objs('prop')).length, k + 1); parked = await car(); assert.ok(Math.abs(parked.rot - Math.PI / 2) < .2, '끈 쪽을 보지 않음');
  await tool('hand'); await click(parked.x, parked.z); assert.equal((await car()).riding, true, '눌러도 타지 않음'); await page.keyboard.down('w'); await page.waitForTimeout(900); await page.keyboard.up('w'); const a = await car(); assert.ok(a.x - parked.x > .8, '앞으로 가지 않음'); assert.equal(await page.locator('#hop').innerText(), 'E\n내리기');
  await page.keyboard.press('e'); await frame(); const b = await car(); assert.equal(b.riding, false); assert.equal(b.on, true); assert.equal(b.near, 'car'); assert.ok(dist(a, b) < 1.5);
  await ev(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ㄷ', code: 'KeyE', bubbles: true }))); assert.equal((await car()).riding, true, '한글 입력 중'); await page.locator('#hop button').click(); assert.equal((await car()).riding, false, '단추로 내리기');
  await page.keyboard.press('Escape'); assert.equal((await car()).on, false); await act('undo'); assert.ok(dist(await car(), parked) < .01, '되돌려도 제자리가 아님');
});
await step('차량: 마구 몰아도 물·건물·담·나무를 뚫지 않는다', async () => {
  const r = await ev(() => {
    const { walk, state, view } = window.__game, out = []; let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (const k of ['car', 'truck', 'scooter']) {
      const o = state.add({ type: 'prop', k, x: -1.2, z: 12, rot: Math.PI }); walk.mount(o); const D = walk.drive; let far = 0, bad = D.stuck(o.x, o.z, o.rot), f = 1, t = 0; const start = bad;
      for (let i = 0; i < 60 * 180; i++) { if (i % 40 === 0) { f = rnd() < .72 ? 1 : -1; t = rnd() < .4 ? 0 : rnd() < .5 ? 1 : -1; } const x = o.x, z = o.z; D.step(1 / 60, f, t); far += Math.hypot(o.x - x, o.z - z); bad = Math.max(bad, D.stuck(o.x, o.z, o.rot)); if (!Number.isFinite(D.y + D.v + o.x)) return 'NaN'; if (view.surface(o.x, o.z) < .2) return k + ' 물에 빠짐'; }
      out.push({ k, start, bad: +bad.toFixed(3), far: Math.round(far) }); walk.dismount(); state.remove(o.id); walk.on = false;
    }
    view.dirty.objs = true; return out;
  });
  assert.ok(Array.isArray(r), r); for (const q of r) { assert.equal(q.start, 0, q.k + ' 출발 자리가 막힘'); assert.equal(q.bad, 0, q.k + '이(가) 뚫음'); assert.ok(q.far > 100, q.k + ' ' + q.far + 'm밖에 못 감'); } console.log('      ', r.map(q => `${q.k} ${q.far}m`).join(', '));
});
await step('사진: PNG가 내려온다', async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), act('photo')]); assert.match(d.suggestedFilename(), /\.png$/); });
await step('저장: 새로고침해도 섬이 그대로다', async () => { const get = () => ev(() => { const { state, env } = window.__game; return { objs: state.objs, season: env.season, hour: env.hour, h: state.terrain.encode() }; }); const a = await get(); await page.reload(); await g.ready(); assert.deepEqual(await get(), a); });
await step('지우기: 종류마다 지워지고, 모두 되돌릴 수 있다', async () => {
  await page.locator('#title').click(); await tool('erase'); await look(25, 6); const before = await ev(() => window.__game.state.objs.length); let k = 0;
  const spots = { wall: [24, 8.4], path: [22, 10.4], stream: [25, 12.4], pond: [32, 5] }; const tree = (await objs('plant')).at(-1); spots.plant = [tree.x, tree.z];
  for (const [t, [x, z]] of Object.entries(spots)) { const c = (await objs(t)).length; await click(x, z); assert.ok((await objs(t)).length < c, t + '이(가) 지워지지 않음'); k++; }
  const c = (await objs('critter')).length, pet = await ev(() => { const p = window.__game.view.petList.at(-1); return [p.x, p.z]; }); await click(...pet); assert.ok((await objs('critter')).length < c, '동물이 지워지지 않음'); k++;
  const h = (await objs('house')).length, o = (await objs('house')).find(q => q.id === id); await ev(() => { const v = window.__game.orbit; v.pitch = 1.3; v.jump(); }); await frame();
  await click(o.x, o.z); if ((await objs('house')).length === h) await click(o.x, o.z + 2); assert.equal((await objs('house')).length, h - 1, '건물이 지워지지 않음'); k++;
  for (let i = 0; i < k; i++) await act('undo'); assert.equal(await ev(() => window.__game.state.objs.length), before);
});
await step('콘솔 오류 없음', async () => assert.deepEqual(g.errors, []));
console.log(`조작 ${n}가지 통과`); await g.close();
