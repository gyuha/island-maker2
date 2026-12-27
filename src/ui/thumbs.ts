import * as THREE from 'three';
import { houseMesh } from '../render/houseMesh';
import { Instances } from '../render/models';
import { PLANTS, PROPS, CRITTERS } from '../world/catalog';
import { STYLES } from '../world/house';
import type { House, StyleId } from '../world/types';

const N = 144;
/** 실제 모델을 작은 그림으로 찍어 단추에 쓴다 */
export class Thumbs {
  private sc = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(24, 1, .1, 200); private rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 }); private inst: Instances; private hold = new THREE.Group(); private cache = new Map<string, string>();
  constructor(private r: THREE.WebGLRenderer) { const s = new THREE.DirectionalLight('#fff0dc', 4.4); s.position.set(-4, 7, 6); this.sc.add(s, new THREE.HemisphereLight('#dfeaff', '#b9a88e', 3), this.hold); this.inst = new Instances(this.hold); }
  private shot(key: string, make: () => THREE.Object3D | null, box?: THREE.Box3) {
    const c = this.cache.get(key); if (c) return c; const o = make(); if (o) this.sc.add(o);
    const b = box ?? (o ? new THREE.Box3().setFromObject(o) : this.box), m = b.getCenter(new THREE.Vector3()), R = b.getSize(new THREE.Vector3()).length() / 2;
    this.cam.position.copy(m).add(new THREE.Vector3(.55, .42, 1).normalize().multiplyScalar(R * 4.5)); this.cam.lookAt(m); const a = new THREE.Color(); this.r.getClearColor(a); const al = this.r.getClearAlpha();
    this.r.setRenderTarget(this.rt); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(this.sc, this.cam); const px = new Uint8Array(N * N * 4); this.r.readRenderTargetPixels(this.rt, 0, 0, N, N, px); this.r.setRenderTarget(null); this.r.setClearColor(a, al);
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!, im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const s = ((N - 1 - y) * N + x) * 4, d = (y * N + x) * 4, A = px[s + 3]; for (let k = 0; k < 3; k++) im.data[d + k] = Math.pow(Math.min(1, px[s + k] / Math.max(A, 1)), 1 / 2.2) * 255; im.data[d + 3] = A; }
    g.putImageData(im, 0, 0); if (o) { this.sc.remove(o); o.traverse(q => (q as THREE.Mesh).geometry?.dispose()); }
    const u = cv.toDataURL(); this.cache.set(key, u); return u;
  }
  house(style: StyleId, pal: number) { const s = STYLES[style]; return this.shot(`h:${style}:${pal}`, () => houseMesh({ id: 0, type: 'house', style, x: 0, z: 0, rot: 0, nx: Math.min(3, s.size[0]), nz: 2, floors: Math.min(4, s.floors), piloti: s.piloti, roof: s.roof, pal, light: false, seed: 4 } as House, 0)); }
  private model(key: string, mod: string, put: (I: Instances, m: THREE.Matrix4) => void) { return this.shot(key, () => { this.inst.begin(); put(this.inst, new THREE.Matrix4()); this.inst.end(); this.hold.updateMatrixWorld(true); this.box = new THREE.Box3(); this.hold.traverse(o => { const q = o as THREE.InstancedMesh; if (q.isInstancedMesh && q.visible) { q.geometry.computeBoundingBox(); this.box.union(q.geometry.boundingBox!); } }); return null; }, undefined) || mod; }
  private box = new THREE.Box3();
  plant(k: string, season: number) { const se = PLANTS[k].season?.[season]; return this.model(`p:${k}:${season}`, k, (I, m) => { I.put(k, m); if (se) { I.put(k, m, new THREE.Color(se[1]), se[0]); I.core(k, new THREE.Matrix4().makeScale(.88, .94, .88), new THREE.Color(se[1]).multiplyScalar(.4)); } }); }
  prop(k: string) { const t = PROPS[k]?.tints; return this.model('o:' + k, k, (I, m) => { I.put(k, m, t && new THREE.Color(t[0])); }); }
  critter(k: string) { return this.model('c:' + k, k, (I, m) => I.put(k, m, new THREE.Color(CRITTERS[k].colors[0]))); }
}
