import * as THREE from 'three';
import '@fontsource/jua/korean-400.css'; import '@fontsource/jua/latin-400.css'; import '@fontsource/black-han-sans/korean-400.css'; import '@fontsource/black-han-sans/latin-400.css'; import '@fontsource/do-hyeon/korean-400.css'; import '@fontsource/do-hyeon/latin-400.css';
import './style.css';
import { Game, ORDER } from './game';
import { Orbit } from './render/camera';
import { Env } from './render/env';
import { texReady } from './render/materials';
import { loadModels } from './render/models';
import { Post } from './render/post';
import { makeSea } from './render/sea';
import { noiseTexture, U } from './render/shared';
import { makeSky } from './render/sky';
import { UI } from './ui/ui';
import { Thumbs } from './ui/thumbs';
import { Walk } from './walk';
import { PROPS } from './world/catalog';
import { starter } from './world/starter';
import { State } from './world/state';
import { View } from './world/view';

const KEY = 'seomdongne-v1', canvas = document.querySelector<HTMLCanvasElement>('#gl')!, title = document.querySelector<HTMLElement>('#title')!, bar = (v: number) => document.documentElement.style.setProperty('--load', String(v));

async function start() {
  title.querySelector('h1')!.innerHTML = [...'섬동네'].map((c, i) => `<b style="--c:${['#ef6f5b', '#ffcf4d', '#8cc56b'][i]};--i:${i}">${c}</b>`).join('');
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
  U.uNoise.value = noiseTexture(); await loadModels(['kit', 'props', 'critters', 'flora', 'kid']); bar(.4);
  await Promise.all([document.fonts.load('82px "Black Han Sans"', '행복슈퍼'), document.fonts.load('82px "Do Hyeon"', '별나라'), document.fonts.load('40px "Jua"', '섬동네')]); bar(.55);

  const scene = new THREE.Scene(), orbit = new Orbit(), post = new Post(), state = new State(), dome = makeSky(scene); makeSea(scene); const view = new View(scene, state), env = new Env(r, scene, dome, view.ground, post);
  let saved: string | null = null; try { saved = localStorage.getItem(KEY); } catch { /* 저장소를 못 쓰면 저장 없이 진행 */ }
  if (saved) try { const d = state.load(saved); env.season = d.season ?? 0; env.hour = d.hour ?? 16.7; } catch (e) { console.warn('저장본을 읽지 못해 처음 섬으로 시작합니다', e); starter(state); } else starter(state);
  view.season = env.season; env.snap();
  const game = new Game(state, view, orbit, canvas), walk = new Walk(view, scene), save = () => { try { localStorage.setItem(KEY, state.save({ season: env.season, hour: env.hour })); } catch { ui.tip('브라우저 저장 공간이 부족해요'); } };
  const hop = () => { if (walk.drive) { walk.dismount(); game.sync(); } else if (walk.near) walk.mount(walk.near); };
  const setWalk = (on: boolean) => { if (walk.drive) hop(); if (on && !walk.enter(orbit.target.x, orbit.target.z + 9)) return; walk.on = on; walk.keys.clear(); if (on) { game.select(null); walk.yaw = walk.face = orbit.yaw; } document.body.classList.toggle('walking', on); };
  view.update(0, orbit.target, innerHeight); await Promise.all(texReady); bar(.8);
  const ui = new UI(game, env, new Thumbs(r), {
    walk: () => setWalk(!walk.on), hop, season: n => { env.season = n; view.setSeason(n); save(); }, reset: () => { state.begin(); starter(state); state.commit(); view.dirty.terrain = true; game.select(null); save(); ui.tip('처음 섬으로 되돌렸어요. 실행 취소로 되살릴 수 있어요'); },
    photo: () => { frame(performance.now(), true); const a = document.createElement('a'); a.download = `섬동네-${Date.now()}.png`; a.href = canvas.toDataURL('image/png'); a.click(); post.flash = 1; ui.tip('사진을 저장했어요'); },
  });
  game.tip = s => ui.tip(s); let dirtySave = 0; game.sync = () => { ui.sync(); dirtySave = 1; }; game.ride = o => { game.select(null); walk.keys.clear(); walk.mount(o); document.body.classList.add('walking'); };

  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); if (walk.on) look = true; else game.down(e); }); let look = false;
  canvas.addEventListener('pointermove', e => { if (walk.on) { if (look) walk.look(e.movementX, e.movementY); } else game.move(e); }); for (const k of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(k, e => { look = false; if (!walk.on) game.up(e); });
  canvas.addEventListener('contextmenu', e => e.preventDefault()); canvas.addEventListener('wheel', e => { e.preventDefault(); const k = Math.exp(Math.max(-160, Math.min(160, e.deltaY)) * .0012); if (walk.on) walk.dist = Math.min(9, Math.max(2, walk.dist * k)); else orbit.zoom(k); }, { passive: false });
  /** 한글 입력 상태에서도 W A S D가 먹도록 글쇠는 자리로 읽는다 */
  const place = (e: KeyboardEvent) => /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : e.key.toLowerCase();
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); if (document.body.classList.contains('titled')) { begin(); return; } const esc = k === 'escape' || e.code === 'Backquote', num = !e.altKey && /^(?:Digit|Numpad)(\d|Subtract)$|^Minus$/.exec(e.code); // 한글 입력 중에도 되도록 글자가 아닌 자판 위치로 본다
    if ((e.target as HTMLElement).tagName === 'INPUT' && !esc && !num) return;
    if (e.ctrlKey || e.metaKey) { if (walk.drive) return; if (k === 'z') { e.preventDefault(); if (e.shiftKey) game.redo(); else game.undo(); } if (k === 'y') { e.preventDefault(); game.redo(); } return; }
    const modal = document.querySelector('#modal.on'); if (esc) { if (modal) ui.do('close'); else if (walk.on) setWalk(false); else { game.sel = null; game.setTool('hand'); } }
    if (num && !modal && !walk.on) game.setTool(ORDER[num[1] && num[1] !== 'Subtract' ? +num[1] || 10 : 11]);
    if (walk.on) { walk.keys.add(place(e)); if (e.code === 'KeyE' && !e.repeat && !modal) hop(); if (k.startsWith('arrow') || k === ' ') e.preventDefault(); } else { if (k === ' ') { game.space = true; e.preventDefault(); } if ((k === 'delete' || k === 'backspace') && game.sel !== null) game.removeSel(); }
  });
  addEventListener('keyup', e => { walk.keys.delete(place(e)); if (e.key === ' ') game.space = false; }); addEventListener('blur', () => { walk.keys.clear(); game.space = false; }); addEventListener('pagehide', save); document.querySelector('#modal')!.addEventListener('click', e => { if (e.target === e.currentTarget) ui.do('close'); });
  const begin = () => { document.body.classList.remove('titled'); ui.tip('땅을 끌어 건물을 지어 보세요'); game.setTool('house'); }; title.addEventListener('click', begin);

  // 붓 크기를 보여 주는 고리
  const ring = new THREE.Mesh(new THREE.RingGeometry(.96, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: .85, depthTest: false })); ring.renderOrder = 20; ring.visible = false; scene.add(ring);
  const stats = { fps: 0, calls: 0, tris: 0 }; let last = performance.now(), n = 0, acc = 0, scale = 1, slow = 0, saveAt = 0, clockAt = 0;
  function frame(now: number, still = false) {
    const dt = still ? 0 : Math.min(.05, (now - last) / 1000), real = now - last; if (!still) last = now; U.uTime.value += dt;
    const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, 1.5) * scale; if (r.getPixelRatio() !== pr || canvas.clientWidth !== w || canvas.clientHeight !== h || post.w === 0) { r.setPixelRatio(pr); r.setSize(w, h); orbit.cam.aspect = w / h; orbit.cam.updateProjectionMatrix(); }
    post.resize(canvas.width, canvas.height); game.tick(dt); if (walk.on) walk.update(dt, orbit.cam); else orbit.update(dt); orbit.cam.updateMatrixWorld();
    const f = walk.on ? new THREE.Vector3(walk.x, walk.y, walk.z) : orbit.target; walk.draw(dt); view.update(dt, f, canvas.height); env.update(dt, f, walk.on ? 26 : Math.min(60, Math.max(26, orbit.dist * .62)));
    post.focus = walk.on ? walk.back : orbit.focus; ui.hud(walk.on ? { riding: !!walk.drive, near: walk.near && PROPS[walk.near.k].name } : null); post.blur = walk.on ? .35 : 1; post.flash = Math.max(0, post.flash - dt * 2.4);
    const R = { isle: game.opt.isleR, land: game.opt.landR, erase: game.opt.eraseR, plant: game.opt.plantR * 5 }[game.tool as string]; ring.visible = !!R && !!game.hover && !walk.on; if (R && game.hover) { ring.position.set(game.hover.x, Math.max(view.surface(game.hover.x, game.hover.z), 0) + .15, game.hover.z); ring.scale.setScalar(R); }
    r.info.reset(); post.render(r, scene, orbit.cam, U.uTime.value); stats.calls = r.info.render.calls; stats.tris = r.info.render.triangles; if (!walk.on) ui.placeHandles(orbit.cam, w, h);
    if (still) return; if (env.flow && now > clockAt) { clockAt = now + 200; ui.clock(); } if (dirtySave && now > saveAt) { dirtySave = 0; saveAt = now + 1500; save(); }
    n++; acc += real; if (acc > 1000) { stats.fps = n * 1000 / acc; slow = stats.fps < 34 && document.hasFocus() ? slow + 1 : 0; if (slow > 3 && scale > .6) { scale *= .85; slow = 0; } n = acc = 0; }
  }
  const loop = (t: number) => { frame(t); requestAnimationFrame(loop); }; env.update(0, orbit.target, 38); frame(performance.now()); bar(1); requestAnimationFrame(loop); document.body.classList.add('ready');
  Object.assign(window, { __game: { game, state, view, env, orbit, walk, stats, post } });
}
start().catch(e => { console.error(e); document.querySelector('#load p')!.textContent = '게임을 불러오지 못했어요. 새로고침해 주세요.'; });
