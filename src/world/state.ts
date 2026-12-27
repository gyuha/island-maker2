// 섬의 상태(객체 + 지형), 직렬화와 실행 취소. 화면과 무관하다.
import { normalize } from './house';
import { Terrain } from './terrain';
import type { NewObj, Obj } from './types';

interface Snap { objs: string; base: Float32Array }
const TYPES = new Set(['house', 'path', 'wall', 'stream', 'pond', 'plant', 'prop', 'critter']);

export class State {
  objs: Obj[] = []; terrain = new Terrain(); private next = 1;
  private undoS: Snap[] = []; private redoS: Snap[] = []; private open: Snap | null = null;

  add<T extends NewObj>(o: T) { const q = { ...o, id: this.next++ } as unknown as Obj; if (q.type === 'house') normalize(q); this.objs.push(q); return q as Extract<Obj, { type: T['type'] }>; }
  remove(id: number) { this.objs = this.objs.filter(o => o.id !== id); }
  get<T extends Obj['type']>(type: T) { return this.objs.filter(o => o.type === type) as Extract<Obj, { type: T }>[]; }

  private snap(): Snap { return { objs: JSON.stringify(this.objs), base: this.terrain.base.slice() }; }
  begin() { this.open = this.snap(); }
  /** begin 이후 달라진 것이 있으면 실행 취소 단계로 남긴다 */
  commit() {
    const a = this.open; this.open = null; if (!a) return false;
    if (a.objs === JSON.stringify(this.objs) && a.base.every((v, i) => v === this.terrain.base[i])) return false;
    this.undoS.push(a); if (this.undoS.length > 50) this.undoS.shift(); this.redoS = []; return true;
  }
  get canUndo() { return this.undoS.length > 0; }
  get canRedo() { return this.redoS.length > 0; }
  private swap(from: Snap[], to: Snap[]) { const s = from.pop(); if (!s) return false; to.push(this.snap()); this.objs = JSON.parse(s.objs); this.terrain.base.set(s.base); this.next = Math.max(this.next, ...this.objs.map(o => o.id + 1)); return true; }
  undo() { return this.swap(this.undoS, this.redoS); }
  redo() { return this.swap(this.redoS, this.undoS); }

  save(extra: object = {}) { return JSON.stringify({ v: 1, objs: this.objs, h: this.terrain.encode(), ...extra }); }
  load(s: string) {
    const d = JSON.parse(s); if (d.v !== 1 || !Array.isArray(d.objs) || d.objs.some((o: Obj) => !TYPES.has(o.type))) throw new Error('저장 형식이 다릅니다');
    this.terrain.decode(d.h); this.objs = d.objs; this.next = Math.max(0, ...this.objs.map(o => o.id)) + 1; this.undoS = []; this.redoS = []; return d;
  }
}
