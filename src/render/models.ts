import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rng } from '../util';
import { leafMaterial, material, patch, texScale } from './materials';

export interface Part { geo: THREE.BufferGeometry; mat: string; color: THREE.Color; pivot: THREE.Vector3; name: string }
const mods = new Map<string, Part[]>();
/** 재질별 '색을 입힐 수 있는' 부분 */
const TINT = new Set(['carpaint', 'fur', 'parasol', 'tank', 'canopy']);

export async function loadModels(files: string[]) {
  const L = new GLTFLoader();
  for (const g of await Promise.all(files.map(f => L.loadAsync(`models/${f}.glb`)))) {
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      const name = me.name.includes('__') ? me.name : me.parent!.name, [mod, part] = name.split('__'), src = me.material as THREE.MeshStandardMaterial;
      const pivot = new THREE.Vector3().setFromMatrixPosition(me.matrixWorld), geo = me.geometry.clone().applyMatrix4(me.matrixWorld);
      for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
      material(src.name, src);
      if (!mods.has(mod)) mods.set(mod, []);
      mods.get(mod)!.push({ geo, mat: src.name, color: src.color.clone(), pivot, name: part });
    });
  }
  for (const [k, ps] of [...mods]) for (const p of ps) if (p.mat === 'canopy') mods.set(k + ':cards', [{ ...p, geo: cards(p.geo, k === 'pine' ? .8 : k === 'gaenari' || k === 'azalea' ? .3 : .58, /gaenari|azalea/.test(k) ? 220 : 620) }]);
}
export const parts = (mod: string) => { const p = mods.get(mod); if (!p) throw new Error('모델 없음: ' + mod); return p; };

/** 가장 넓은 축으로 투영한 미터 단위 UV */
export function boxUV(pos: ArrayLike<number>, nor: ArrayLike<number>, scale: number, roof = false) {
  const n = pos.length / 3, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = Math.abs(nor[i * 3]), b = Math.abs(nor[i * 3 + 1]), c = Math.abs(nor[i * 3 + 2]);
    let u = x, v = y;
    if (b >= a && b >= c) { if (roof && a > c) { u = z; v = x; } else { u = x; v = z; } } else if (a > c) u = z;
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  return uv;
}
function ready(p: Part): THREE.BufferGeometry {
  const g = p.geo.clone(), n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(boxUV(g.attributes.position.array, g.attributes.normal.array, texScale(p.mat)), 2));
  if (!g.attributes.color) { const c = new Float32Array(n * 3), k = TINT.has(p.mat) && p.mat !== 'parasol' && p.mat !== 'tank' ? new THREE.Color(1, 1, 1) : p.color; for (let i = 0; i < n; i++) k.toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  return g;
}

/** 수관 표면에 잎 뭉치 카드를 뿌린다. 법선은 표면 것을 써서 둥글게 음영이 진다. */
function cards(src: THREE.BufferGeometry, size: number, count: number) {
  const g = src.toNonIndexed(), p = g.attributes.position.array, r = rng(77), tri: number[] = []; let sum = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.length; i += 9) { a.fromArray(p, i); b.fromArray(p, i + 3); c.fromArray(p, i + 6); sum += b.sub(a).cross(c.sub(a)).length(); tri.push(sum); }
  src.computeBoundingBox(); const bb = src.boundingBox!, mid = bb.getCenter(new THREE.Vector3()), H = bb.max.y - bb.min.y;
  const P: number[] = [], N: number[] = [], T: number[] = [], C: number[] = [], I: number[] = [];
  for (let k = 0; k < count; k++) {
    const t = r() * sum; let i = tri.findIndex(v => v >= t) * 9; if (i < 0) i = 0;
    a.fromArray(p, i); b.fromArray(p, i + 3); c.fromArray(p, i + 6); let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    n.copy(b).sub(a).cross(new THREE.Vector3().copy(c).sub(a)).normalize();
    const o = a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v), deep = r() * .6 - .25; o.addScaledVector(n, -deep * size);
    const face = n.clone().add(new THREE.Vector3(r() - .5, r() - .5, r() - .5).multiplyScalar(2.6)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), face), rot = r() * 6.283, s = size * (.7 + r() * .6);
    const out = o.clone().sub(mid).normalize().lerp(n, .5).normalize(), ao = (.52 + .48 * Math.min(1, (o.y - bb.min.y) / H * 1.15)) * (1 - Math.max(0, deep) * 1.1), tone = .86 + r() * .28, base = P.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const w = new THREE.Vector3((x * Math.cos(rot) - y * Math.sin(rot)) * s / 2, (x * Math.sin(rot) + y * Math.cos(rot)) * s / 2, 0).applyQuaternion(q).add(o);
      P.push(w.x, w.y, w.z); N.push(out.x, out.y, out.z); T.push(x * .5 + .5, y * .5 + .5); C.push(ao * tone, ao * tone, ao * (2 - tone) * .97);
    }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); o.setIndex(I);
  return o;
}

const WHITE = new THREE.Color(1, 1, 1), core = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { snow: .5 });
const geos = new Map<Part, THREE.BufferGeometry>();
interface Slot { mesh: THREE.InstancedMesh; n: number; part: Part; mat: THREE.Material }

/** 같은 모델을 한 번에 그리는 인스턴스 묶음. begin → put… → end */
export class Instances {
  private slots = new Map<string, Slot[]>();
  constructor(private scene: THREE.Object3D) {}
  begin() { for (const s of this.slots.values()) for (const q of s) q.n = 0; }
  put(mod: string, m: THREE.Matrix4, tint?: THREE.Color, card?: 'leaf' | 'needle' | 'blossom', pose?: (p: Part) => THREE.Matrix4 | null) {
    const key = card ? mod + ':cards|' + card : mod;
    let s = this.slots.get(key);
    if (!s) { s = parts(card ? mod + ':cards' : mod).filter(p => card || p.mat !== 'canopy').map(p => this.slot(p, card ? leafMaterial(card) : material(p.mat), 16)); this.slots.set(key, s); }
    for (const q of s) {
      if (q.n >= q.mesh.instanceMatrix.count) { const o = q.mesh, g = this.slot(q.part, q.mat, o.instanceMatrix.count * 2); (g.mesh.instanceMatrix.array as Float32Array).set(o.instanceMatrix.array); g.mesh.instanceColor!.array.set(o.instanceColor!.array); this.scene.remove(o); o.dispose(); q.mesh = g.mesh; }
      q.mesh.setMatrixAt(q.n, pose ? pose(q.part) ?? m : m); q.mesh.setColorAt(q.n, tint && TINT.has(q.part.mat) ? tint : WHITE); q.n++;
    }
  }
  /** 잎 뒤가 비치지 않게 채우는 속 */
  core(mod: string, m: THREE.Matrix4, tint: THREE.Color) {
    const key = mod + ':core'; let s = this.slots.get(key);
    if (!s) { s = parts(mod).filter(p => p.mat === 'canopy').map(p => this.slot(p, core, 16)); this.slots.set(key, s); }
    for (const q of s) { if (q.n >= q.mesh.instanceMatrix.count) { const o = q.mesh, g = this.slot(q.part, q.mat, o.instanceMatrix.count * 2); (g.mesh.instanceMatrix.array as Float32Array).set(o.instanceMatrix.array); g.mesh.instanceColor!.array.set(o.instanceColor!.array); this.scene.remove(o); o.dispose(); q.mesh = g.mesh; } q.mesh.setMatrixAt(q.n, m); q.mesh.setColorAt(q.n, tint); q.n++; }
  }
  private slot(part: Part, mat: THREE.Material, cap: number): Slot {
    if (!geos.has(part)) geos.set(part, ready(part));
    const mesh = new THREE.InstancedMesh(geos.get(part)!, mat, cap); mesh.setColorAt(0, WHITE); mesh.frustumCulled = false;
    mesh.castShadow = !/glass|bulb/.test(part.mat); mesh.receiveShadow = true; this.scene.add(mesh);
    return { mesh, n: 0, part, mat };
  }
  end() { for (const s of this.slots.values()) for (const q of s) { q.mesh.count = q.n; q.mesh.visible = q.n > 0; q.mesh.instanceMatrix.needsUpdate = true; q.mesh.instanceColor!.needsUpdate = true; } }
}
