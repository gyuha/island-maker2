import * as THREE from 'three';
import type { Instances } from './render/models';
import { clamp } from './util';
import { houseSize } from './world/house';
import { limbPose, toLocal, type View } from './world/view';

/** 운동복 차림 아이로 섬을 걷는다 */
export class Walk {
  on = false; x = 0; z = 0; y = 0; yaw = 0; pitch = .22; face = 0; dist = 5.5; keys = new Set<string>(); private step = 0; private mv = 0;
  constructor(private v: View) {}
  enter(x: number, z: number) {
    // 가운데에서 바깥으로 돌며 설 수 있는 곳을 찾는다
    for (let r = 0; r < 40; r += .8) for (let a = 0; a < 6.28; a += .5) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (this.free(px, pz)) { this.x = px; this.z = pz; this.y = this.v.surface(px, pz); this.on = true; return true; } }
    return false;
  }
  /** 물·벽이 아닌가. 필로티 1층은 계단실만 막힌다 */
  free(x: number, z: number) {
    if (this.v.surface(x, z) < .2) return false; const h = this.v.houseAt(x, z, .28); if (!h) return true; if (!h.piloti) return false;
    const [a, b] = toLocal(h, x, z), { w, d } = houseSize(h), door = Math.floor((h.nx - 1) / 2), cx = (door + .5) * 2.4 - w / 2; return !(Math.abs(a - cx) < 1.5 && b < -d / 2 + 2.75);
  }
  update(dt: number, cam: THREE.PerspectiveCamera) {
    const k = this.keys, f = +(k.has('w') || k.has('arrowup')) - +(k.has('s') || k.has('arrowdown')), s = +(k.has('d') || k.has('arrowright')) - +(k.has('a') || k.has('arrowleft')), run = k.has('shift') ? 1.8 : 1; this.mv = 0;
    if (f || s) {
      const a = this.yaw + Math.atan2(-s, f), sp = 2.7 * run * dt, dx = -Math.sin(a) * sp, dz = -Math.cos(a) * sp;
      if (this.free(this.x + dx, this.z)) this.x += dx; if (this.free(this.x, this.z + dz)) this.z += dz;
      let d = a - this.face; d = Math.atan2(Math.sin(d), Math.cos(d)); this.face += d * Math.min(1, dt * 11); this.mv = 1; this.step += dt * 8.5 * run;
    }
    this.y = THREE.MathUtils.damp(this.y, this.v.surface(this.x, this.z), 13, dt);
    const o = new THREE.Vector3(this.x, this.y + 1.25, this.z), dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); let d = this.dist;
    for (let t = .5; t < d; t += .2) { const p = o.clone().addScaledVector(dir, t), h = this.v.houseAt(p.x, p.z, .1), base = h && this.v.houses.get(h.id)!.base; if (p.y < this.v.surface(p.x, p.z) + .2 || (h && p.y < base! + houseSize(h).H && !(h.piloti && p.y < base! + 2.6))) { d = Math.max(.7, t - .3); break; } }
    cam.position.copy(o).addScaledVector(dir, d); cam.lookAt(o); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
  }
  look(dx: number, dy: number) { this.yaw -= dx * .0045; this.pitch = clamp(this.pitch + dy * .0035, -.5, 1.1); }
  draw(I: Instances) { if (!this.on) return; const root = new THREE.Matrix4().makeRotationY(this.face + Math.PI).setPosition(this.x, this.y + Math.abs(Math.sin(this.step)) * .04 * this.mv, this.z); I.put('kid', root, undefined, undefined, p => limbPose(p, root, this.step, this.mv, 0)); }
}
