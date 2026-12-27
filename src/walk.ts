import * as THREE from 'three';
import { Kid } from './render/kid';
import { clamp } from './util';
import { houseSize } from './world/house';
import { toLocal, type View } from './world/view';

/** 운동복 차림 아이로 섬을 걷는다 */
export class Walk {
  on = false; x = 0; z = 0; y = 0; yaw = 0; pitch = .22; face = 0; dist = 5.5; keys = new Set<string>(); private kid = new Kid();
  constructor(private v: View, scene: THREE.Scene) { scene.add(this.kid.root); }
  enter(x: number, z: number) {
    // 가운데에서 바깥으로 돌며 설 수 있는 곳을 찾는다
    for (let r = 0; r < 40; r += .8) for (let a = 0; a < 6.28; a += .5) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (this.free(px, pz)) { this.x = px; this.z = pz; this.y = this.floor(px, pz); this.on = true; return true; } }
    return false;
  }
  /** 물·벽이 아닌가. 필로티 1층은 계단실만 막힌다 */
  free(x: number, z: number) {
    if (this.v.surface(x, z) < .2) return false; const h = this.v.houseAt(x, z, .28); if (!h) return true; if (!h.piloti) return false;
    const [a, b] = toLocal(h, x, z), { w, d } = houseSize(h), door = Math.floor((h.nx - 1) / 2), cx = (door + .5) * 2.4 - w / 2; return !(Math.abs(a - cx) < 1.5 && b < -d / 2 + 2.75);
  }
  /** 발 딛는 높이. 필로티 아래에서는 바닥판 위 */
  private floor(x: number, z: number) { const h = this.v.houseAt(x, z, .15); return h?.piloti ? this.v.houses.get(h.id)!.base + .05 : this.v.surface(x, z); }
  update(dt: number, cam: THREE.PerspectiveCamera) {
    const k = this.keys, f = +(k.has('w') || k.has('arrowup')) - +(k.has('s') || k.has('arrowdown')), s = +(k.has('d') || k.has('arrowright')) - +(k.has('a') || k.has('arrowleft')), speed = k.has('shift') ? 3.2 : 1.4;
    if (f || s) {
      const a = this.yaw + Math.atan2(-s, f), sp = speed * dt, dx = -Math.sin(a) * sp, dz = -Math.cos(a) * sp;
      if (this.free(this.x + dx, this.z)) this.x += dx; if (this.free(this.x, this.z + dz)) this.z += dz;
      let d = a - this.face; d = Math.atan2(Math.sin(d), Math.cos(d)); this.face += d * Math.min(1, dt * 11);
    }
    this.y = THREE.MathUtils.damp(this.y, this.floor(this.x, this.z), 13, dt);
    const o = new THREE.Vector3(this.x, this.y + 1.25, this.z), dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); let d = this.dist;
    for (let t = .5; t < d; t += .2) { const p = o.clone().addScaledVector(dir, t), h = this.v.houseAt(p.x, p.z, .1), base = h && this.v.houses.get(h.id)!.base; if (p.y < this.v.surface(p.x, p.z) + .2 || (h && p.y < base! + houseSize(h).H && !(h.piloti && p.y < base! + 2.6))) { d = Math.max(.7, t - .3); break; } }
    cam.position.copy(o).addScaledVector(dir, d); cam.lookAt(o); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
  }
  look(dx: number, dy: number) { this.yaw -= dx * .0045; this.pitch = clamp(this.pitch + dy * .0035, -.5, 1.1); }
  draw(dt: number) { this.kid.root.visible = this.on; if (this.on) this.kid.update(dt, { x: this.x, y: this.y, z: this.z, face: this.face + Math.PI }); }
}
