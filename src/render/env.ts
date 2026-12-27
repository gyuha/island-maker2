import * as THREE from 'three';
import { lerp } from '../util';
import type { Ground } from './ground';
import type { Post } from './post';
import { U } from './shared';

type C = [number, number, number];
// 시각, 햇빛(달빛), 하늘빛, 땅빛, 천정, 지평선, 해 둘레 빛, 노출
const KEYS: [number, C, C, C, C, C, C, number][] = [
  [0, [.55, .75, 1.4], [.20, .26, .50], [.10, .11, .18], [.010, .018, .060], [.050, .080, .180], [0, 0, 0], 1.25],
  [5, [.50, .60, 1.2], [.24, .28, .50], [.12, .12, .19], [.040, .060, .170], [.260, .220, .360], [.20, .12, .12], 1.2],
  [6.6, [4.6, 2.4, 1.4], [.62, .62, .84], [.38, .31, .30], [.150, .240, .460], [.930, .680, .570], [1.1, .60, .36], 1],
  [9, [7.0, 5.5, 3.9], [.78, .92, 1.2], [.42, .40, .32], [.120, .300, .580], [.660, .770, .860], [.60, .48, .36], .92],
  [13, [7.6, 6.7, 5.4], [.80, .96, 1.25], [.46, .45, .35], [.100, .270, .560], [.580, .740, .860], [.45, .40, .32], .9],
  [16.7, [8.6, 5.7, 3.2], [.74, .84, 1.16], [.50, .42, .32], [.170, .360, .700], [.790, .720, .680], [.80, .56, .36], .9],
  [18.6, [6.6, 2.7, 1.1], [.64, .56, .84], [.40, .28, .28], [.170, .180, .390], [.980, .570, .410], [1.5, .66, .30], 1],
  [20, [.90, .65, .95], [.36, .34, .62], [.18, .16, .25], [.050, .070, .220], [.330, .240, .400], [.35, .15, .15], 1.15],
  [21.5, [.55, .75, 1.4], [.20, .26, .50], [.10, .11, .18], [.012, .022, .080], [.070, .095, .220], [0, 0, 0], 1.25],
  [24, [.55, .75, 1.4], [.20, .26, .50], [.10, .11, .18], [.010, .018, .060], [.050, .080, .180], [0, 0, 0], 1.25],
];
export const sunAt = (h: number) => { const t = (h - 6) / 12 * Math.PI; return new THREE.Vector3(Math.cos(t) * .92, Math.sin(t) * .78 + .1, .62).normalize(); };
const GRASS = ['#dff2a8', '#b9dc8c', '#e6cf86', '#cfc79a'];

export class Env {
  hour = 16.7; season = 0; flow = false; sun = new THREE.DirectionalLight(0xffffff, 1); hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private pm: THREE.PMREMGenerator; private es = new THREE.Scene(); private last = -9; private rt: THREE.WebGLRenderTarget | null = null; private snow = 0; private grass = new THREE.Color(GRASS[0]); private fog = new THREE.FogExp2(0xffffff, .0019);
  constructor(r: THREE.WebGLRenderer, private scene: THREE.Scene, dome: THREE.Mesh, private ground: Ground, private post: Post) {
    this.pm = new THREE.PMREMGenerator(r); this.es.add(new THREE.Mesh(dome.geometry, dome.material));
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(3072, 3072); s.shadow.bias = -.0004; s.shadow.normalBias = .035; s.shadow.radius = 2.2; scene.add(s, s.target, this.hemi); scene.fog = this.fog;
  }
  snap() { this.snow = this.season === 3 ? 1 : 0; this.grass.set(GRASS[this.season]); this.last = -9; }
  update(dt: number, focus: THREE.Vector3, ext: number) {
    if (this.flow) this.hour = (this.hour + dt * .12) % 24;
    let i = 0; while (KEYS[i + 1][0] < this.hour) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = (this.hour - a[0]) / (b[0] - a[0]), m = (k: 1 | 2 | 3 | 4 | 5 | 6) => a[k].map((v, j) => lerp(v, b[k][j], t)) as C;
    const night = THREE.MathUtils.smoothstep(this.hour, 18.7, 20.2) + 1 - THREE.MathUtils.smoothstep(this.hour, 5, 6.5), sc = m(1), k = Math.max(...sc);
    U.uNight.value = Math.min(1, night); U.uSunCol.value.setRGB(...sc).multiplyScalar(.3); U.uSkyTop.value.setRGB(...m(4)); U.uSkyHor.value.setRGB(...m(5)); U.uGlow.value.setRGB(...m(6));
    U.uSunDir.value.copy(sunAt(this.hour)); U.uMoonDir.value.set(-.45, .62, .5).normalize();
    const day = this.hour > 5.8 && this.hour < 19.4, d = day ? U.uSunDir.value : U.uMoonDir.value; this.sun.color.setRGB(sc[0] / k, sc[1] / k, sc[2] / k);
    this.sun.intensity = k * (day ? Math.min(1, Math.max(.05, U.uSunDir.value.y * 6)) : 1);
    this.hemi.color.setRGB(...m(2)); this.hemi.groundColor.setRGB(...m(3)); this.hemi.intensity = 1.5;
    const c = this.sun.shadow.camera; if (Math.abs(c.right - ext) > 1) { c.left = c.bottom = -ext; c.right = c.top = ext; c.near = 1; c.far = 260; c.updateProjectionMatrix(); }
    const g = ext * 2 / 3072 * 16; this.sun.target.position.set(Math.round(focus.x / g) * g, 0, Math.round(focus.z / g) * g); this.sun.position.copy(this.sun.target.position).addScaledVector(d, 120);
    this.snow = THREE.MathUtils.damp(this.snow, this.season === 3 ? 1 : 0, 2.2, dt); U.uSnow.value = this.snow; this.grass.lerp(new THREE.Color(GRASS[this.season]), 1 - Math.exp(-dt * 2.5)); this.ground.grassCol.value.copy(this.grass);
    this.fog.color.copy(U.uSkyHor.value); this.post.exposure = lerp(a[7], b[7], t); this.post.night = U.uNight.value;
    if (Math.abs(this.last - this.hour) > .2) { this.last = this.hour; const o = this.rt; this.rt = this.pm.fromScene(this.es, 0, 1, 3000); this.scene.environment = this.rt.texture; this.scene.environmentIntensity = .75; o?.dispose(); }
  }
}
