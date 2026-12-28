import * as THREE from 'three';
import { Drive } from './drive';
import { Kid } from './render/kid';
import { clamp } from './util';
import { RIDES } from './world/catalog';
import { houseSize } from './world/house';
import type { Prop } from './world/types';
import { toLocal, type View } from './world/view';

/** 운동복 차림 아이로 섬을 걷고, 차량을 탄다 */
export class Walk {
  on = false; x = 0; z = 0; y = 0; yaw = 0; pitch = .22; face = 0; dist = 5.5; keys = new Set<string>(); drive: Drive | null = null; near: Prop | null = null; private looked = 0; private kid = new Kid();
  constructor(private v: View, scene: THREE.Scene) { scene.add(this.kid.root); }
  enter(x: number, z: number) {
    // 가운데에서 바깥으로 돌며 설 수 있는 곳을 찾는다
    for (let r = 0; r < 40; r += .8) for (let a = 0; a < 6.28; a += .5) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (this.free(px, pz)) { this.x = px; this.z = pz; this.y = this.v.floor(px, pz); this.on = true; return true; } }
    return false;
  }
  /** 물·벽이 아닌가. 필로티 1층은 계단실만 막힌다 */
  free(x: number, z: number) {
    if (this.v.surface(x, z) < .2) return false; const h = this.v.houseAt(x, z, .28); if (!h) return true; if (!h.piloti) return false;
    const [a, b] = toLocal(h, x, z), { w, d } = houseSize(h), door = Math.floor((h.nx - 1) / 2), cx = (door + .5) * 2.4 - w / 2; return !(Math.abs(a - cx) < 1.5 && b < -d / 2 + 2.75);
  }
  /** 카메라와 주인공 사이의 거리 */
  get back() { return this.drive ? this.dist + this.drive.spec.l * 1.2 : this.dist; }
  mount(o: Prop) { this.v.st.begin(); this.drive = new Drive(this.v, o, (x, z) => this.free(x, z)); this.v.ridden = { o, m: new THREE.Matrix4() }; this.v.dirty.objs = true; this.near = null; this.on = true; this.yaw = o.rot + Math.PI; this.looked = 0; }
  /** 차를 그 자리에 세우고 옆에 내린다. 운전한 거리는 실행 취소 한 단계로 남는다 */
  dismount() {
    const o = this.drive!.o, { w, l } = RIDES[o.k], s = Math.sin(o.rot), c = Math.cos(o.rot); this.drive = null; this.v.ridden = null; this.v.st.commit(); this.v.dirty.objs = true;
    const side = [[w + .4, 0], [-w - .4, 0], [0, -l - .4], [0, l + .4]].map(([a, b]) => [o.x + a * c + b * s, o.z - a * s + b * c]).find(p => this.free(p[0], p[1])); this.face = o.rot + Math.PI;
    if (side) { [this.x, this.z] = side; this.y = this.v.floor(this.x, this.z); } else this.enter(o.x, o.z);
  }
  update(dt: number, cam: THREE.PerspectiveCamera) {
    const k = this.keys, f = +(k.has('w') || k.has('arrowup')) - +(k.has('s') || k.has('arrowdown')), s = +(k.has('d') || k.has('arrowright')) - +(k.has('a') || k.has('arrowleft')), speed = k.has('shift') ? 3.2 : 1.4;
    if (this.drive) {
      const D = this.drive, o = D.o; D.step(dt, f, -s); this.x = o.x; this.z = o.z; this.y = D.y; this.v.ridden!.m.compose(new THREE.Vector3(o.x, D.y, o.z), D.q, new THREE.Vector3(1, 1, 1));
      // 둘러보지 않을 때는 카메라가 차 뒤로 돌아온다
      this.looked -= dt; if (this.looked < 0 && Math.abs(D.v) > .4) { let d = o.rot + Math.PI - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 2.6); }
    } else if (f || s) {
      const a = this.yaw + Math.atan2(-s, f), sp = speed * dt, dx = -Math.sin(a) * sp, dz = -Math.cos(a) * sp;
      if (this.free(this.x + dx, this.z)) this.x += dx; if (this.free(this.x, this.z + dz)) this.z += dz;
      let d = a - this.face; d = Math.atan2(Math.sin(d), Math.cos(d)); this.face += d * Math.min(1, dt * 11);
    }
    if (!this.drive) {
      this.y = THREE.MathUtils.damp(this.y, this.v.floor(this.x, this.z), 13, dt); let best = .9; this.near = null;
      for (const q of this.v.st.get('prop')) { const r = RIDES[q.k]; if (!r) continue; const dx = this.x - q.x, dz = this.z - q.z, c = Math.cos(q.rot), n = Math.sin(q.rot), d = Math.hypot(Math.max(0, Math.abs(dx * c - dz * n) - r.w), Math.max(0, Math.abs(dx * n + dz * c) - r.l)); if (d < best) { best = d; this.near = q; } }
    }
    const o = new THREE.Vector3(this.x, this.y + 1.25, this.z), dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); let d = this.back;
    for (let t = .5; t < d; t += .2) { const p = o.clone().addScaledVector(dir, t), h = this.v.houseAt(p.x, p.z, .1), base = h && this.v.houses.get(h.id)!.base; if (p.y < this.v.surface(p.x, p.z) + .2 || (h && p.y < base! + houseSize(h).H && !(h.piloti && p.y < base! + 2.6))) { d = Math.max(.7, t - .3); break; } }
    cam.position.copy(o).addScaledVector(dir, d); cam.lookAt(o); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
  }
  look(dx: number, dy: number) { this.looked = 1.5; this.yaw -= dx * .0045; this.pitch = clamp(this.pitch + dy * .0035, -.5, 1.1); }
  /** 차 안에서는 보이지 않고, 오토바이에는 앉은 모습으로 보인다 */
  draw(dt: number) {
    const D = this.drive, seat = D?.spec.seat; this.kid.root.visible = this.on && (!D || !!seat); if (!this.kid.root.visible) return;
    this.kid.update(dt, D && seat ? { x: this.x, y: this.y, z: this.z, face: D.o.rot, sit: { q: D.q, seat } } : { x: this.x, y: this.y, z: this.z, face: this.face + Math.PI });
  }
}
