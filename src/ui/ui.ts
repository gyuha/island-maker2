import * as THREE from 'three';
import { KEYS, ORDER, TOOLS, type Game, type Handle } from '../game';
import type { Env } from '../render/env';
import { SEASONS } from '../render/shared';
import { CRITTERS, PATHS, PLANTS, PROPS, RIDES, WALLS } from '../world/catalog';
import { MAX_FLOORS, STYLES } from '../world/house';
import type { House, PathKind, RoofKind, StyleId, WallKind } from '../world/types';
import { ICON } from './icons';
import type { Thumbs } from './thumbs';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const SE = ['spring', 'summer', 'autumn', 'winter'];
const esc = (s: string) => s.replace(/"/g, '&quot;');

export interface Actions { walk(): void; hop(): void; photo(): void; season(n: number): void; reset(): void }

export class UI {
  private timer = 0;
  constructor(private g: Game, private env: Env, private th: Thumbs, private act: Actions) {
    $('#tools').innerHTML = ORDER.map((t, i) => `<button data-tool="${t}" aria-label="${TOOLS[t][0]}" aria-keyshortcuts="${i ? KEYS[i] : 'Escape `'}"><kbd>${KEYS[i]}</kbd>${ICON[t]}<span>${TOOLS[t][0]}</span></button>`).join('');
    $('#tl').innerHTML = `<button data-act="menu" aria-label="메뉴">${ICON.menu}</button><button data-act="undo" aria-label="실행 취소">${ICON.undo}</button><button data-act="redo" aria-label="다시 실행">${ICON.redo}</button>`;
    $('#br').innerHTML = `<button data-act="photo" aria-label="사진">${ICON.photo}<span>사진</span></button><button data-act="walk" aria-label="걷기" class="big">${ICON.walk}<span>걷기</span></button>`;
    $('#tr').innerHTML = `<div id="dial"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="46" class="ring"/><g id="knob"></g></svg><b id="clock"></b><input id="hour" type="range" min="0" max="23.9" step="0.1" aria-label="시각"></div><div class="row"><button data-act="flow" aria-label="시간 흐르기"></button><button data-act="season" aria-label="계절"></button></div>`;
    document.body.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; if (b.dataset.tool) this.g.setTool(b.dataset.tool as never); else if (b.dataset.act) this.do(b.dataset.act); else if (b.dataset.set) this.set(b.dataset.set, b.dataset.v!); });
    document.body.addEventListener('input', e => { const i = e.target as HTMLInputElement; if (i.id === 'hour') { this.env.hour = +i.value; this.env.flow = false; this.clock(); } else if (i.dataset.size) { (this.g.opt as Record<string, unknown>)[i.dataset.size] = +i.value; const o = $('#sizev'); if (o) o.textContent = (+i.value).toFixed(1) + 'm'; } });
    this.handles(); this.sync();
  }
  do(a: string) {
    const g = this.g;
    if (a === 'undo') g.undo(); if (a === 'redo') g.redo(); if (a === 'walk') this.act.walk(); if (a === 'hop') this.act.hop(); if (a === 'photo') this.act.photo();
    if (a === 'season') { this.act.season((this.env.season + 1) % 4); this.tip(SEASONS[this.env.season]); this.sync(); } if (a === 'flow') { this.env.flow = !this.env.flow; this.sync(); }
    if (a === 'copy') g.duplicate(); if (a === 'del') g.removeSel(); if (a === 'light') g.edit(h => { h.light = !h.light; }); if (a === 'fl+') g.edit(h => { h.floors++; }); if (a === 'fl-') g.edit(h => { h.floors--; });
    if (a === 'piloti') g.edit(h => { h.piloti = !h.piloti; }); if (a === 'close') $('#modal').classList.remove('on'); if (a === 'reset') { this.act.reset(); $('#modal').classList.remove('on'); }
    if (a === 'menu') { $('#modal').innerHTML = `<div class="paper"><button data-act="close" class="x" aria-label="닫기">${ICON.close}</button><h2>섬동네</h2><p>섬은 이 브라우저에 저절로 저장돼요.</p><ul><li><b>왼쪽 끌기</b> 고른 도구로 짓기</li><li><b>오른쪽 끌기</b> 돌려 보기</li><li><b>휠</b> 가까이·멀리</li><li><b>Space + 끌기</b> 옮겨 보기</li><li><b>Esc 또는 \`</b> 둘러보기</li><li><b>1 ~ 9, 0, -</b> 도구 고르기</li><li><b>Ctrl+Z / Ctrl+Y</b> 실행 취소 / 다시 실행</li><li><b>걷기</b> W A S D, Shift로 달리기, Esc로 나오기</li><li><b>차량</b> 옆에서 E로 타고 내리기, W A S D로 운전</li></ul><button data-act="reset" class="wide">처음 섬으로 되돌리기</button></div>`; $('#modal').classList.add('on'); }
  }
  private set(k: string, v: string) {
    const g = this.g, o = g.opt, h = g.selected;
    if (k === 'style') { o.style = v as StyleId; o.pal = 0; if (h) g.edit(q => { const s = STYLES[v as StyleId]; q.style = v as StyleId; q.roof = s.roof; q.pal = 0; }); }
    else if (k === 'pal') { o.pal = +v; if (h) g.edit(q => { q.pal = +v; }); } else if (k === 'roof') g.edit(q => { q.roof = v as RoofKind; });
    else if (k === 'critter') { const c = CRITTERS[v].colors.length; o.critterC = o.critter === v ? (o.critterC + 1) % c : 0; o.critter = v; } else (o as Record<string, unknown>)[k] = v;
    this.sync();
  }

  sync() {
    const g = this.g, o = g.opt, h = g.selected, se = this.env.season;
    document.querySelectorAll<HTMLElement>('#tools button').forEach(b => b.classList.toggle('on', b.dataset.tool === g.tool));
    ($('[data-act=undo]') as HTMLButtonElement).disabled = !g.st.canUndo; ($('[data-act=redo]') as HTMLButtonElement).disabled = !g.st.canRedo;
    $('[data-act=season]').innerHTML = ICON[SE[se]] + `<span>${SEASONS[se]}</span>`; $('[data-act=flow]').innerHTML = ICON[this.env.flow ? 'pause' : 'play'];
    const pic = (set: string, v: string, name: string, src: string, on: boolean) => `<button class="pic${on ? ' on' : ''}" data-set="${set}" data-v="${v}" aria-label="${esc(name)}"><img src="${src}" alt=""><span>${name}</span></button>`;
    const ico = (set: string, v: string, name: string, i: string, on: boolean) => `<button class="${on ? 'on' : ''}" data-set="${set}" data-v="${v}" aria-label="${name}">${ICON[i]}<span>${name}</span></button>`;
    const size = (k: 'isleR' | 'landR' | 'pathW' | 'waterW' | 'eraseR' | 'plantR', a: number, b: number) => `<label class="size"><i></i><input type="range" data-size="${k}" min="${a}" max="${b}" step="0.1" value="${o[k]}" aria-label="크기"><i class="l"></i><b id="sizev">${o[k].toFixed(1)}m</b></label>`;
    let s = '';
    if (h || g.tool === 'house') {
      const st = h?.style ?? o.style, pal = h?.pal ?? o.pal;
      if (h) s += `<div class="grp"><button data-act="fl-" aria-label="층 내리기" ${h.floors <= (h.piloti ? 2 : 1) ? 'disabled' : ''}><em>−</em></button><b class="fl" id="floors">${h.floors}층</b><button data-act="fl+" aria-label="층 올리기" ${h.floors >= MAX_FLOORS ? 'disabled' : ''}><em>＋</em></button><button data-act="piloti" class="${h.piloti ? 'on' : ''}" aria-label="필로티">${ICON[h.piloti ? 'piloti' : 'solid']}<span>필로티</span></button>${(['flat', 'gable', 'hip'] as const).map((r, i) => ico('roof', r, ['옥상', '맞배지붕', '모임지붕'][i], r, h.roof === r)).join('')}<button data-act="light" class="${h.light ? 'on' : ''}" aria-label="불 켜기·끄기">${ICON.light}<span>불</span></button><button data-act="copy" aria-label="복제">${ICON.copy}<span>복제</span></button><button data-act="del" aria-label="철거">${ICON.trash}<span>철거</span></button></div>`;
      s += '<div class="grp">' + (Object.keys(STYLES) as StyleId[]).map(k => pic('style', k, STYLES[k].name, this.th.house(k, 0), k === st)).join('') + '<u></u>' + STYLES[st].pals.map((p, i) => `<button class="sw${i === pal ? ' on' : ''}" data-set="pal" data-v="${i}" aria-label="색 ${i + 1}" style="--a:${st === 'villa' || st === 'church' ? ['#b4563c', '#b98a5c', '#7d5648', '#c9b49a'][i] : p.wall};--b:${p.roof === '#ffffff' ? p.trim : p.roof}"></button>`).join('') + '</div>';
    } else if (g.tool === 'path') s = '<div class="grp">' + size('pathW', 1.2, 5) + '</div><div class="grp">' + (Object.keys(PATHS) as PathKind[]).map(k => pic('path', k, PATHS[k], `textures/${k}.png`, k === o.path)).join('') + '</div>';
    else if (g.tool === 'wall') s = '<div class="grp">' + (Object.keys(WALLS) as WallKind[]).map(k => pic('wall', k, WALLS[k], this.th.prop(k), k === o.wall)).join('') + '</div>';
    else if (g.tool === 'isle') s = '<div class="grp">' + size('isleR', 3, 11) + '</div>';
    else if (g.tool === 'land') s = '<div class="grp">' + size('landR', 1.5, 11) + '</div><div class="grp">' + ico('land', 'raise', '올리기', 'raise', o.land === 'raise') + ico('land', 'dig', '파기', 'dig', o.land === 'dig') + ico('land', 'flat', '고르기', 'flatten', o.land === 'flat') + ico('land', 'smooth', '다듬기', 'smooth', o.land === 'smooth') + '</div>';
    else if (g.tool === 'water') s = '<div class="grp">' + (o.water === 'stream' ? size('waterW', 1.4, 5) : '') + '</div><div class="grp">' + ico('water', 'stream', '개울', 'stream', o.water === 'stream') + ico('water', 'pond', '연못', 'pond', o.water === 'pond') + '</div>';
    else if (g.tool === 'plant') s = '<div class="grp">' + size('plantR', .1, 1.2) + '</div><div class="grp">' + Object.keys(PLANTS).map(k => pic('plant', k, PLANTS[k].name, this.th.plant(k, se), k === o.plant)).join('') + '</div>';
    else if (g.tool === 'prop') s = '<div class="grp wrap">' + Object.keys(PROPS).filter(k => !RIDES[k]).map(k => pic('prop', k, PROPS[k].name, this.th.prop(k), k === o.prop)).join('') + '</div>';
    else if (g.tool === 'ride') s = '<div class="grp">' + Object.keys(RIDES).map(k => pic('ride', k, PROPS[k].name, this.th.prop(k), k === o.ride)).join('') + '</div>';
    else if (g.tool === 'critter') s = '<div class="grp">' + Object.keys(CRITTERS).map(k => pic('critter', k, CRITTERS[k].name, this.th.critter(k), k === o.critter)).join('') + '<u></u>' + CRITTERS[o.critter].colors.map((c, i) => `<i class="dot${i === o.critterC ? ' on' : ''}" style="background:${c}"></i>`).join('') + '</div>';
    else if (g.tool === 'erase') s = '<div class="grp">' + size('eraseR', .4, 4) + '</div>';
    $('#opts').innerHTML = s; $('#handles').classList.toggle('on', !!h); this.clock();
  }
  clock() { const h = this.env.hour, m = Math.floor(h % 1 * 60); $('#clock').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; const a = (h / 24) * 360 - 180, n = h < 6 || h > 19; $('#knob').innerHTML = `<g transform="rotate(${a} 60 60) translate(46 0) rotate(${-a} 14 14)"><svg width="30" height="30" viewBox="0 0 48 48">${ICON[n ? 'moon' : 'sun'].replace(/^<svg[^>]*>/, '<g fill="none" stroke="#2b3a4c" stroke-width="3.500">').replace('</svg>', '</g>')}</svg></g>`; const i = $('#hour') as HTMLInputElement; if (document.activeElement !== i) i.value = String(h); }
  tip(s: string) { const t = $('#tip'); t.textContent = s; t.classList.add('on'); clearTimeout(this.timer); this.timer = window.setTimeout(() => t.classList.remove('on'), 3600); }

  private mode = '';
  /** 조작 안내와 타기·내리기 단추. 걷는 중이 아니면 walk는 null */
  hud(walk: { riding: boolean; near: string | null } | null) {
    const m = walk ? walk.riding + (walk.near ?? '') : 'edit'; if (m === this.mode) return; this.mode = m;
    const rows = !walk ? [['오른쪽 끌기', '돌리기'], ['휠', '확대'], ['Space 끌기', '옮기기']] : walk.riding ? [['W S', '앞으로·뒤로'], ['A D', '방향'], ['끌기', '둘러보기'], ['Esc', '나가기']] : [['W A S D', '걷기'], ['Shift', '달리기'], ['끌기', '둘러보기'], ['Esc', '나가기']];
    $('#keys').innerHTML = rows.map(([a, b]) => `<p><b>${a}</b> ${b}</p>`).join('');
    const say = walk?.riding ? '내리기' : walk?.near ? walk.near + ' 타기' : ''; $('#hop').innerHTML = say && `<button data-act="hop"><kbd>E</kbd><span>${say}</span></button>`;
  }

  private handles() {
    const box = $('#handles'); box.innerHTML = ([['nx', 'side', '너비'], ['nz', 'depth', '깊이'], ['fl', 'up', '층수'], ['rot', 'turn', '돌리기']] as [Handle, string, string][]).map(([k, i, n]) => `<button data-h="${k}" aria-label="${n} 손잡이">${ICON[i]}</button>`).join('');
    let d: { k: Handle; s: { h: House; y: number } } | null = null;
    box.addEventListener('pointerdown', e => { const b = (e.target as HTMLElement).closest('button'); if (!b || !this.g.selected) return; e.stopPropagation(); b.setPointerCapture(e.pointerId); this.g.st.begin(); d = { k: b.dataset.h as Handle, s: { h: { ...this.g.selected }, y: e.clientY } }; });
    box.addEventListener('pointermove', e => { if (d) { this.g.drag(d.k, e.clientX, e.clientY, d.s); const h = this.g.selected, f = $('#floors'); if (h && f) f.textContent = h.floors + '층'; } }); const end = () => { if (d) { this.g.dragEnd(d.s); d = null; } }; box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  }
  placeHandles(cam: THREE.Camera, w: number, h: number) { const p = this.g.handles(); if (!p) return; for (const b of document.querySelectorAll<HTMLElement>('#handles button')) { const v = p[b.dataset.h as Handle].clone().project(cam); b.style.transform = `translate(${(v.x * .5 + .5) * w}px,${(.5 - v.y * .5) * h}px) translate(-50%,-50%)`; } }
}
