import * as THREE from 'three';
import { clamp } from '../util';
export class Orbit {
  cam = new THREE.PerspectiveCamera(40, 1, .3, 3200);
  target = new THREE.Vector3(0, 1.2, 0); yaw = 0; pitch = .28; dist = 62;
  private t = new THREE.Vector3(0, 1.2, 0); private y = 0; private p = .28; private d = 62;
  focus = 60;
  rotate(dx: number, dy: number) { this.yaw -= dx * .0052; this.pitch = clamp(this.pitch + dy * .004, .1, 1.35); }
  zoom(k: number) { this.dist = clamp(this.dist * k, 9, 120); }
  pan(dx: number, dy: number, h: number) { const k = this.dist * .73 / h, s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.target.x = clamp(this.target.x - (dx * c + dy * s) * k, -55, 55); this.target.z = clamp(this.target.z - (-dx * s + dy * c) * k, -55, 55); }
  jump() { this.t.copy(this.target); this.y = this.yaw; this.p = this.pitch; this.d = this.dist; }
  update(dt: number) {
    const k = 1 - Math.exp(-dt * 9); this.t.lerp(this.target, k); this.y += (this.yaw - this.y) * k; this.p += (this.pitch - this.p) * k; this.d += (this.dist - this.d) * k;
    const c = this.cam; c.position.set(this.t.x + Math.sin(this.y) * Math.cos(this.p) * this.d, this.t.y + Math.sin(this.p) * this.d, this.t.z + Math.cos(this.y) * Math.cos(this.p) * this.d);
    // 섬을 화면 아래쪽에 두어 수평선이 보이게 한다
    c.lookAt(this.t.x, this.t.y + this.d * .115 * clamp(1.2 - this.p), this.t.z); this.focus = this.d; if (c.fov !== 40) { c.fov = 40; c.updateProjectionMatrix(); }
  }
}
