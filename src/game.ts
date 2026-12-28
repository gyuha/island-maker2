import * as THREE from 'three';
import type { Orbit } from './render/camera';
import { clamp, lineDist, type P2 } from './util';
import { CRITTERS, PLANTS, PROPS } from './world/catalog';
import { BAY, FLOOR, houseSize, MAX_FLOORS, normalize, STYLES } from './world/house';
import type { State } from './world/state';
import type { LandMode } from './world/terrain';
import type { House, Path, PathKind, Pond, Prop, Stream, StyleId, Wall, WallKind } from './world/types';
import { toLocal, toWorld, type View } from './world/view';

export type Tool = 'hand' | 'isle' | 'house' | 'wall' | 'path' | 'land' | 'water' | 'plant' | 'prop' | 'critter' | 'erase' | 'ride';
export const TOOLS: Record<Tool, [string, string]> = {
  hand: ['둘러보기', '건물을 누르면 고치고, 차량을 누르면 타요. 동물을 누르면 반겨 줘요'], isle: ['섬 넓히기', '바닷가에서 바다 쪽으로 끌면 땅이 자라요'], house: ['건물', '땅을 끌면 그만큼 건물이 자라요. 지은 건물을 누르면 고칠 수 있어요'], wall: ['담', '선을 그으면 담이 돼요. 길과 만나면 대문이 생겨요'], path: ['길', '선을 그으면 길이 돼요. 물을 만나면 다리가 놓여요'], land: ['지형', '누른 채 움직여 땅을 빚어요'],
  water: ['물', '선을 그으면 개울이 흘러요'], plant: ['식물', '끌면 한꺼번에 심어요'], prop: ['소품', '눌러서 놓고, 끌면 방향이 돌아가요'], critter: ['동물', '눌러서 풀어 주면 알아서 돌아다녀요'], erase: ['지우기', '지나간 자리의 물건을 치워요'], ride: ['차량', '눌러서 세우고, 끌면 방향이 돌아가요. 둘러보기에서 누르면 탈 수 있어요'],
};
export const ORDER = Object.keys(TOOLS) as Tool[];
/** ORDER와 같은 순서의 단축키 */
export const KEYS = ['Esc', ...'1234567890-'];
export type Handle = 'nx' | 'nz' | 'fl' | 'rot';

export class Game {
  tool: Tool = 'hand'; sel: number | null = null; tip: (s: string) => void = () => {}; sync: () => void = () => {}; ride: (o: Prop) => void = () => {};
  opt = { style: 'villa' as StyleId, pal: 0, wall: 'wbrick' as WallKind, path: 'cement' as PathKind, pathW: 2.2, land: 'raise' as LandMode, landR: 4.5, isleR: 5, water: 'stream' as 'stream' | 'pond', waterW: 2.2, plant: 'cherry', plantR: .5, prop: 'pole', ride: 'car', critter: 'dog', critterC: 0, eraseR: .8 };
  private rc = new THREE.Raycaster(); private act: { kind: string; a: P2; pts: P2[]; id?: number; off?: P2; lv?: number; moved?: boolean; x: number; y: number } | null = null; hover: THREE.Vector3 | null = null; space = false; private ptr = new Map<number, P2>(); private gest = { d: 0, a: 0, x: 0, y: 0 };
  constructor(public st: State, public view: View, public orbit: Orbit, private el: HTMLElement) {}

  get selected() { return this.st.get('house').find(h => h.id === this.sel) ?? null; }
  setTool(t: Tool) { this.finish(); this.tool = t; if (t !== 'hand' && t !== 'house') this.sel = null; this.tip(TOOLS[t][1]); this.sync(); }
  select(id: number | null) { this.sel = id; this.sync(); }

  private ray(x: number, y: number) { const r = this.el.getBoundingClientRect(); this.rc.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), this.orbit.cam); return this.rc; }
  /** 화면 좌표 → 땅(또는 바다) 위의 점 */
  ground(x: number, y: number): THREE.Vector3 | null {
    const { origin: o, direction: d } = this.ray(x, y).ray, T = this.st.terrain, f = (t: number) => o.y + d.y * t - Math.max(T.at(o.x + d.x * t, o.z + d.z * t), 0); let a = 0;
    for (let t = 1; t < 400; t += .5) { if (f(t) <= 0) { let b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; } return o.clone().addScaledVector(d, b); } a = t; }
    return null;
  }
  private wet() { this.view.dirty.terrain = true; }
  private touch() { this.view.dirty.objs = true; }

  /** 건물을 놓을 수 있는 자리인가: 땅 위이고 다른 건물과 겹치지 않아야 한다 */
  fits(h: House) {
    if (this.view.baseOf(h).min < .3) return '땅 위에만 지을 수 있어요. 섬을 먼저 넓혀 보세요';
    const pts = (q: House) => { const { w, d } = houseSize(q); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => toWorld(q, a * w / 2, b * d / 2)); }, A = pts(h);
    for (const o of this.st.get('house')) { if (o.id === h.id) continue; const B = pts(o), hit = [h.rot, o.rot].every(r => [0, Math.PI / 2].every(e => { const ax = Math.cos(r + e), az = -Math.sin(r + e), p = (s: P2[]) => s.map(q => q[0] * ax + q[1] * az), a = p(A), b = p(B); return Math.max(...a) > Math.min(...b) + .05 && Math.max(...b) > Math.min(...a) + .05; })); if (hit) return '다른 건물과 겹쳐요'; }
    return null;
  }
  /** 건물 자리에 있던 풀나무·소품을 치운다 */
  private clear(h: House) { const { w, d } = houseSize(h); this.st.objs = this.st.objs.filter(o => { if (o.type !== 'plant' && o.type !== 'prop') return true; const [a, b] = toLocal(h, o.x, o.z), m = o.type === 'plant' ? PLANTS[o.k].r * o.s * .5 : .2; return Math.abs(a) > w / 2 + m || Math.abs(b) > d / 2 + m; }); }

  /** 고른 건물을 바꾼다. 맞지 않으면 되돌린다 */
  edit(f: (h: House) => void) {
    const h = this.selected; if (!h) return false; const old = { ...h }; this.st.begin(); f(h); normalize(h); const e = this.fits(h);
    if (e) { Object.assign(h, old); this.tip(e); } else { this.clear(h); this.view.born(h.id); } this.st.commit(); this.touch(); this.sync(); return !e;
  }
  duplicate() {
    const h = this.selected; if (!h) return; this.st.begin(); const { w, d } = houseSize(h), q = this.st.add({ ...h, seed: h.seed + 1 }); let ok = false;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { [q.x, q.z] = toWorld(h, a * (w + 1), b * (d + 1)); if (!this.fits(q)) { ok = true; break; } }
    if (ok) { this.clear(q); this.view.born(q.id); this.sel = q.id; } else { this.st.remove(q.id); this.tip('옆에 놓을 자리가 없어요'); } this.st.commit(); this.touch(); this.sync();
  }
  removeSel() { if (this.sel === null) return; this.st.begin(); this.st.remove(this.sel); this.sel = null; this.st.commit(); this.touch(); this.sync(); }
  undo() { this.finish(); if (this.st.undo()) { this.sel = null; this.wet(); this.sync(); } }
  redo() { this.finish(); if (this.st.redo()) { this.sel = null; this.wet(); this.sync(); } }

  // ---- 포인터 ----
  down(e: PointerEvent) {
    this.ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (this.ptr.size === 2) { this.finish(true); this.gest = this.pinch(); return; }
    if (e.button === 2) { this.act = { kind: 'rot', a: [0, 0], pts: [], x: e.clientX, y: e.clientY }; return; }
    if (e.button === 1 || this.space) { this.act = { kind: 'pan', a: [0, 0], pts: [], x: e.clientX, y: e.clientY }; return; }
    const p = this.ground(e.clientX, e.clientY), st = this.st, o = this.opt, base = { a: p ? [p.x, p.z] as P2 : [0, 0] as P2, pts: [], x: e.clientX, y: e.clientY };
    if (this.tool === 'hand' || this.tool === 'house') {
      const hit = this.view.hitHouse(this.ray(e.clientX, e.clientY)), g = p ? p.distanceTo(this.orbit.cam.position) : 1e9;
      if (this.tool === 'hand') { const pet = this.view.petAt(this.rc.ray); if (pet) { pet.hop = 1; this.tip(CRITTERS[pet.o.k].name + '가 폴짝 뛰어요'); return; } }
      if (this.tool === 'hand') { const car = this.view.rideAt(this.rc.ray); if (car && Math.hypot(car.x - this.orbit.cam.position.x, car.z - this.orbit.cam.position.z) < (hit?.d ?? 1e9)) { this.act = { ...base, kind: 'rot', id: car.id }; return; } }
      if (hit && hit.d < g + .5) { const h = st.get('house').find(q => q.id === hit.id)!; if (this.sel === hit.id && p) { st.begin(); this.act = { ...base, kind: 'move', id: hit.id, off: [h.x - p.x, h.z - p.z] }; } else this.select(hit.id); return; }
      if (this.tool === 'hand') { this.act = { ...base, kind: 'rot' }; return; }
      if (this.sel !== null) this.select(null);
    }
    if (!p) return; st.begin(); this.act = { ...base, kind: this.tool, lv: Math.max(st.terrain.at(p.x, p.z), .9) };
    const a: P2 = [p.x, p.z];
    switch (this.tool) {
      case 'house': { const s = STYLES[o.style], rot = Math.round(this.orbit.yaw / (Math.PI / 12)) * Math.PI / 12, h = st.add({ type: 'house', style: o.style, x: p.x, z: p.z, rot, nx: s.size[0], nz: s.size[1], floors: s.floors, piloti: s.piloti, roof: s.roof, pal: o.pal, light: true, seed: 1 + Math.floor(Math.random() * 9999) }); this.act.id = h.id; this.view.born(h.id); this.touch(); break; }
      case 'path': this.act.id = st.add({ type: 'path', kind: o.path, w: o.pathW, pts: [a] }).id; break;
      case 'wall': this.act.id = st.add({ type: 'wall', kind: o.wall, pts: [a] }).id; break;
      case 'water': this.act.id = o.water === 'stream' ? st.add({ type: 'stream', w: o.waterW, pts: [a] }).id : st.add({ type: 'pond', x: p.x, z: p.z, r: 1.4 }).id; this.wet(); break;
      case 'prop': case 'ride': { const id = this.tool === 'ride' ? o.ride : o.prop, k = PROPS[id], sea = st.terrain.at(p.x, p.z) < 0 && this.view.surface(p.x, p.z) < .3; if (sea ? !k.sea : k.sea === 'float') { this.tip(sea ? '물 위에는 놓을 수 없어요' : '물 위에 띄워 주세요'); this.finish(); return; } if (this.view.houseAt(p.x, p.z, .1) && !this.view.houseAt(p.x, p.z, .1)!.piloti) { this.tip('건물 안에는 놓을 수 없어요'); this.finish(); return; } const q = st.add({ type: 'prop', k: id, x: p.x, z: p.z, rot: this.orbit.yaw }); this.act.id = q.id; this.view.born(q.id); this.touch(); break; }
      case 'critter': if (this.view.surface(p.x, p.z) > .35 && !this.view.houseAt(p.x, p.z, .3)) { const q = st.add({ type: 'critter', k: o.critter, x: p.x, z: p.z, rot: Math.random() * 6, c: o.critterC }); this.view.born(q.id); this.touch(); } else this.tip('땅 위에 놓아 주세요'); break;
      default: this.stroke(p);
    }
  }
  move(e: PointerEvent) {
    const q = this.ptr.get(e.pointerId), dx = q ? e.clientX - q[0] : 0, dy = q ? e.clientY - q[1] : 0; if (q) this.ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (this.ptr.size === 2) { const g = this.pinch(), o = this.gest; this.orbit.zoom(o.d / g.d); let t = g.a - o.a; t = Math.atan2(Math.sin(t), Math.cos(t)); this.orbit.yaw += t; this.orbit.pan(g.x - o.x, g.y - o.y, this.el.clientHeight); this.gest = g; return; }
    const A = this.act; this.hover = this.ground(e.clientX, e.clientY); if (!A) return;
    if (Math.hypot(e.clientX - A.x, e.clientY - A.y) > 5) A.moved = true;
    if (A.kind === 'rot') { this.orbit.rotate(dx, dy); return; } if (A.kind === 'pan') { this.orbit.pan(dx, dy, this.el.clientHeight); return; }
    const p = this.hover; if (!p) return; const o = this.st.objs.find(v => v.id === A.id);
    switch (A.kind) {
      case 'move': { const h = o as House; h.x = p.x + A.off![0]; h.z = p.z + A.off![1]; this.touch(); break; }
      case 'house': { if (!A.moved) break; const h = o as House, c = Math.cos(h.rot), s = Math.sin(h.rot), wx = p.x - A.a[0], wz = p.z - A.a[1], lx = wx * c - wz * s, lz = wx * s + wz * c; h.nx = clamp(Math.round(Math.abs(lx) / BAY), 1, 8); h.nz = clamp(Math.round(Math.abs(lz) / BAY), 1, 8); const mx = Math.sign(lx || 1) * h.nx * BAY / 2, mz = Math.sign(lz || 1) * h.nz * BAY / 2; h.x = A.a[0] + mx * c + mz * s; h.z = A.a[1] - mx * s + mz * c; normalize(h); this.touch(); break; }
      case 'path': case 'wall': { const v = o as Path | Wall, l = v.pts[v.pts.length - 1]; if (Math.hypot(p.x - l[0], p.z - l[1]) > .9) { v.pts.push([p.x, p.z]); this.touch(); } break; }
      case 'water': if (o?.type === 'pond') { (o as Pond).r = clamp(Math.hypot(p.x - o.x, p.z - o.z), 1.2, 8); this.wet(); } else if (o) { const v = o as Stream, l = v.pts[v.pts.length - 1]; if (Math.hypot(p.x - l[0], p.z - l[1]) > .9) { v.pts.push([p.x, p.z]); this.wet(); } } break;
      case 'prop': case 'ride': if (A.moved && o) { (o as Prop).rot = Math.atan2(p.x - (o as Prop).x, p.z - (o as Prop).z); this.touch(); } break;
      case 'critter': break;
      default: this.stroke(p);
    }
  }
  private stroke(p: THREE.Vector3) {
    const st = this.st, o = this.opt;
    if (this.tool === 'isle') { if (st.terrain.grow(p.x, p.z, o.isleR)) this.wet(); else this.tip('여기까지가 바다 끝이에요'); }
    if (this.tool === 'plant') {
      const R = o.plantR * 5, sp = PLANTS[o.plant], n = o.plantR < .15 ? 1 : 3;
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = n === 1 ? 0 : Math.sqrt(Math.random()) * R, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = st.terrain.at(x, z); if (y < (o.plant.startsWith('rock') ? -1.5 : .5) || this.view.houseAt(x, z, sp.r * .5) || this.view.ground.roadAt(x, z) > .3) continue; if (st.get('plant').some(q => Math.hypot(q.x - x, q.z - z) < (PLANTS[q.k].r + sp.r) * .62)) continue; const q = st.add({ type: 'plant', k: o.plant, x, z, rot: Math.random() * 6.28, s: .8 + Math.random() * .4 }); this.view.born(q.id); this.touch(); }
    }
    if (this.tool === 'erase') {
      const r = o.eraseR, n = st.objs.length, pet = this.view.petList.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < r).map(q => q.o.id), h = this.view.houseAt(p.x, p.z), fluid = st.objs.filter(q => q.type === 'stream' || q.type === 'pond').length;
      st.objs = st.objs.filter(q => q.type === 'house' ? q !== h : q.type === 'critter' ? !pet.includes(q.id) : 'pts' in q ? lineDist(p.x, p.z, q.pts) > r * .5 + ('w' in q ? q.w / 2 : .2) : q.type === 'pond' ? Math.hypot(q.x - p.x, q.z - p.z) > q.r : Math.hypot(q.x - p.x, q.z - p.z) > r + (q.type === 'prop' ? PROPS[q.k].r : PLANTS[q.k].r) * .4);
      if (st.objs.length !== n) { this.touch(); if (st.objs.filter(q => q.type === 'stream' || q.type === 'pond').length !== fluid) this.wet(); }
    }
  }
  /** 지형 붓은 누르고 있는 동안 계속 먹는다 */
  tick(dt: number) { const A = this.act; if (A?.kind === 'land' && this.hover) { this.st.terrain.brush(this.opt.land, this.hover.x, this.hover.z, this.opt.landR, dt * (this.opt.land === 'flat' || this.opt.land === 'smooth' ? 3 : 2.6), A.lv!); this.wet(); } }
  up(e: PointerEvent) { this.ptr.delete(e.pointerId); const car = this.act?.kind === 'rot' && !this.act.moved && e.type === 'pointerup' && this.st.get('prop').find(q => q.id === this.act!.id); if (car) { this.act = null; this.ride(car); return; } if (this.act?.kind === 'rot' && !this.act.moved && this.tool === 'hand' && e.button === 0 && this.sel !== null) this.select(null); this.finish(); }

  private finish(cancel = false) {
    const A = this.act; this.act = null; if (!A || A.kind === 'rot' || A.kind === 'pan') return; const st = this.st, o = st.objs.find(q => q.id === A.id);
    if (o?.type === 'house') {
      const e = cancel ? '' : this.fits(o);
      if (e !== null) { if (A.kind === 'house') st.remove(o.id); else { st.commit(); st.undo(); } if (e) this.tip(e); this.wet(); }
      else { this.clear(o); if (A.kind === 'house') { this.view.born(o.id); this.sel = o.id; } }
    } else if (o && 'pts' in o && (o.pts.length < 2 || cancel)) st.remove(o.id);
    st.commit(); this.touch(); if (A.kind === 'water') this.wet(); this.sync();
  }
  private pinch() { const [a, b] = [...this.ptr.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, a: Math.atan2(b[1] - a[1], b[0] - a[0]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; }

  // ---- 고른 건물의 손잡이 ----
  handles(): Record<Handle, THREE.Vector3> | null {
    const h = this.selected; if (!h) return null; const { w, d, H } = houseSize(h), b = this.view.baseOf(h).base, at = (x: number, y: number, z: number) => { const [X, Z] = toWorld(h, x, z); return new THREE.Vector3(X, b + y, Z); };
    return { nx: at(w / 2 + 1, 1, 0), nz: at(0, .4, d / 2 + 1.4), fl: at(0, H + 2.6, 0), rot: at(-w / 2 - .9, .4, d / 2 + .9) };
  }
  drag(k: Handle, x: number, y: number, s: { h: House; y: number }) {
    const h = this.selected, p = this.ground(x, y); if (!h) return; const o = s.h, { w, d } = houseSize(o);
    if (k === 'fl') { const px = this.el.clientHeight / (this.orbit.dist * .73); h.floors = clamp(o.floors + Math.round((s.y - y) / (px * FLOOR)), h.piloti ? 2 : 1, MAX_FLOORS); }
    else if (p) {
      const [lx, lz] = toLocal(o, p.x, p.z);
      if (k === 'rot') h.rot = Math.round((Math.atan2(p.x - o.x, p.z - o.z) + Math.atan2(w, d)) / (Math.PI / 24)) * Math.PI / 24;
      if (k === 'nx') { h.nx = clamp(Math.round((lx + w / 2 - 1) / BAY), 1, 8); [h.x, h.z] = toWorld(o, (h.nx - o.nx) * BAY / 2, 0); }
      if (k === 'nz') { h.nz = clamp(Math.round((lz + d / 2 - 1.4) / BAY), 1, 8); [h.x, h.z] = toWorld(o, 0, (h.nz - o.nz) * BAY / 2); }
    }
    this.touch();
  }
  dragEnd(s: { h: House }) { const h = this.selected; if (!h) return; const e = this.fits(h); if (e) { Object.assign(h, s.h); this.tip(e); } else this.clear(h); this.st.commit(); this.touch(); this.sync(); }
}
