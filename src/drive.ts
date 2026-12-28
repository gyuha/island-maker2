import * as THREE from 'three';
import { clamp, resample } from './util';
import { PLANTS, PROPS, RIDES } from './world/catalog';
import { houseSize, layout } from './world/house';
import type { Prop } from './world/types';
import { toWorld, type View } from './world/view';

const damp = THREE.MathUtils.damp;

/** 타고 있는 차량 하나: 속도와 방향, 부딪힘, 땅에 맞춘 기울기 */
export class Drive {
  v = 0; y: number; readonly q = new THREE.Quaternion(); readonly spec;
  private steer = 0; private pitch: number; private roll: number; private lean = 0; private solid: [number, number, number][] = [];
  constructor(private view: View, readonly o: Prop, private open: (x: number, z: number) => boolean) {
    this.spec = RIDES[o.k]; const p = view.stand(o); this.y = p.y; this.pitch = p.pitch; this.roll = p.roll;
    // 타고 있는 동안 섬은 바뀌지 않으므로 부딪힐 것을 한 번만 모은다(원: x, z, 반지름)
    const S = this.solid, long = (x: number, z: number, rot: number, w: number, l: number) => { for (const k of [-1, 0, 1]) S.push([x + Math.sin(rot) * k * (l - w), z + Math.cos(rot) * k * (l - w), w]); };
    for (const q of view.st.objs) {
      if (q.type === 'plant' && PLANTS[q.k].r > .75) S.push([q.x, q.z, (q.k.startsWith('rock') ? PLANTS[q.k].r * .8 : .3) * q.s]);
      if (q.type === 'prop' && q !== o) { const r = RIDES[q.k]; if (r) long(q.x, q.z, q.rot, r.w, r.l); else S.push([q.x, q.z, PROPS[q.k].r * .7]); }
      if (q.type === 'wall') { const pts = resample(q.pts, .3), gate = pts.filter(p => view.ground.roadAt(p[0], p[1]) > .4); for (const p of pts) if (!gate.some(g => Math.hypot(g[0] - p[0], g[1] - p[1]) < 1)) S.push([p[0], p[1], .15]); }
      if (q.type === 'house') {
        const { w, d } = houseSize(q); for (const a of [-1, 1]) for (const b of [-1, 1]) S.push([...toWorld(q, a * w / 2, b * d / 2), .05]);
        if (q.piloti) for (const m of layout(q)) { const p = toWorld(q, m.x, m.z); if (m.mod === 'piloti') S.push([...p, .24]); if (m.mod === 'car') long(...p, q.rot + m.rot, RIDES.car.w, RIDES.car.l); }
      }
    }
  }
  /** 그 자리에 섰을 때 걸리는 정도. 0이면 걸리는 것이 없다 */
  private stuck(x: number, z: number, rot: number) {
    const { w, l } = this.spec, s = Math.sin(rot), c = Math.cos(rot), at = (a: number, b: number): [number, number] => [x + a * c + b * s, z - a * s + b * c]; let n = 0;
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if ((a || b) && !this.open(...at(a * w, b * l))) n++;
    if (Math.abs(this.view.floor(...at(0, l * .65)) - this.view.floor(...at(0, -l * .65))) > l * 1.1) n++;
    for (const [px, pz, r] of this.solid) { const dx = px - x, dz = pz - z; if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue; const d = r - Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - w), Math.max(0, Math.abs(dx * s + dz * c) - l)); if (d > 0) n += d; }
    return n;
  }
  /** f: 앞(+)·뒤(-), s: 왼쪽(+)·오른쪽(-) */
  step(dt: number, f: number, s: number) {
    const o = this.o, { max, acc, base, lean } = this.spec;
    this.v = f ? clamp(this.v + f * acc * (f * this.v < 0 ? 2.4 : 1) * dt, -max * .35, max) : damp(this.v, 0, 1.4, dt); if (!f && Math.abs(this.v) < .05) this.v = 0;
    this.steer = damp(this.steer, s * .6 / (1 + Math.abs(this.v) * .09), 7, dt);
    const rot = o.rot + this.v / base * Math.tan(this.steer) * dt, x = o.x + Math.sin(rot) * this.v * dt, z = o.z + Math.cos(rot) * this.v * dt, now = this.stuck(o.x, o.z, o.rot);
    // 이미 어딘가에 걸쳐 세워 둔 차는 덜 걸리는 쪽으로 빠져나올 수 있다
    const ok = (a: number, b: number, r: number) => { const n = this.stuck(a, b, r); return n === 0 || n < now || (now >= 1 && n <= now); };
    if (ok(x, z, rot)) { o.x = x; o.z = z; o.rot = rot; } else if (ok(o.x + Math.sin(o.rot) * this.v * dt, o.z + Math.cos(o.rot) * this.v * dt, o.rot)) { o.x += Math.sin(o.rot) * this.v * dt; o.z += Math.cos(o.rot) * this.v * dt; } else this.v *= -.2;
    const p = this.view.stand(o); this.y = damp(this.y, p.y, 16, dt); this.pitch = damp(this.pitch, p.pitch, 10, dt); this.roll = damp(this.roll, p.roll, 10, dt); this.lean = damp(this.lean, this.steer * this.v * lean, 8, dt);
    this.q.setFromEuler(new THREE.Euler(this.pitch, o.rot, this.roll + this.lean, 'YXZ'));
  }
}
