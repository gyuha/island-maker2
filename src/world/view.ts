// 상태를 화면으로 옮긴다: 지형 갱신, 건물 메시, 인스턴스(소품·식물·담·다리), 전선, 물, 풀.
import * as THREE from 'three';
import { Ground } from '../render/ground';
import { houseMesh } from '../render/houseMesh';
import { patch } from '../render/materials';
import { Instances, type Part } from '../render/models';
import { U } from '../render/shared';
import { clamp, lineDist, resample, rng, TAU, type P2 } from '../util';
import { CRITTERS, PLANTS, PROPS } from './catalog';
import { BAY, houseSize, roofRise } from './house';
import type { State } from './state';
import { pondLevel, SIZE, streamLevels } from './terrain';
import type { Critter, House, Obj, Path } from './types';

const Y = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
const mat4 = (x: number, y: number, z: number, rot = 0, s: number | [number, number, number] = 1) => M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(Y, rot), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
export interface Deck { x: number; z: number; rot: number; w: number; y: number }
interface Pet { o: Critter; x: number; z: number; yaw: number; gx: number; gz: number; wait: number; walk: number; hop: number }

/** 건물 로컬 좌표 */
export const toLocal = (h: House, x: number, z: number): P2 => { const c = Math.cos(h.rot), s = Math.sin(h.rot), a = x - h.x, b = z - h.z; return [a * c - b * s, a * s + b * c]; };
export const toWorld = (h: House, x: number, z: number): P2 => { const c = Math.cos(h.rot), s = Math.sin(h.rot); return [h.x + x * c + z * s, h.z - x * s + z * c]; };

export class View {
  ground: Ground; inst: Instances; pets: Instances; houses = new Map<number, { g: THREE.Group; key: string; base: number; o: House; born: number }>(); decks: Deck[] = [];
  petList: Pet[] = []; private water = new THREE.Group(); private marks: THREE.Mesh; private wires: THREE.LineSegments; private grass: THREE.InstancedMesh; private fall: THREE.Points;
  private lamps = [0, 1, 2, 3].map(() => new THREE.PointLight('#ffb765', 0, 14, 1.8));
  private pop = new Map<number, number>(); time = 0; season = 0; dirty = { terrain: true, objs: true, grass: true }; private grassAt = 0;

  constructor(private scene: THREE.Scene, private st: State) {
    this.ground = new Ground(scene, st.terrain); this.inst = new Instances(scene); this.pets = new Instances(scene); scene.add(this.water);
    this.marks = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); this.marks.receiveShadow = true; this.marks.frustumCulled = false; scene.add(this.marks);
    this.wires = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#23262a' })); this.wires.frustumCulled = false; scene.add(this.wires);
    this.scene.add(...this.lamps); this.grass = this.makeGrass(); this.fall = this.makeFall();
  }

  /** 밤에 보고 있는 곳에서 가까운 가로등·상가 앞 넷을 켠다 */
  private light(center: THREE.Vector3) {
    const at: THREE.Vector3[] = []; if (U.uNight.value > .05) {
      for (const o of this.st.get('prop')) if (o.k === 'lamp' || o.k === 'pocha' || o.k === 'busstop') at.push(new THREE.Vector3(o.x, this.surface(o.x, o.z) + (o.k === 'lamp' ? 3.4 : 2), o.z));
      for (const h of this.st.get('house')) if (h.light && (h.style === 'shop' || h.piloti)) { const [x, z] = toWorld(h, 0, h.piloti ? 0 : houseSize(h).d / 2 + 1.5); at.push(new THREE.Vector3(x, this.baseOf(h).base + 2.3, z)); }
      at.sort((a, b) => a.distanceToSquared(center) - b.distanceToSquared(center));
    }
    this.lamps.forEach((l, i) => { l.intensity = at[i] ? 13 * U.uNight.value : 0; if (at[i]) l.position.copy(at[i]); });
  }
  born(id: number) { this.pop.set(id, this.time); const h = this.houses.get(id); if (h) h.born = this.time; }
  baseOf(h: House) { let mx = -9, mn = 99; for (let i = 0; i <= h.nx * 2; i++) for (let j = 0; j <= h.nz * 2; j++) { const [x, z] = toWorld(h, (i / 2 - h.nx / 2) * BAY, (j / 2 - h.nz / 2) * BAY), y = this.st.terrain.at(x, z); mx = Math.max(mx, y); mn = Math.min(mn, y); } return { base: mx + .1, foot: mx - mn + .35, min: mn }; }
  /** 걸어 다닐 수 있는 표면 높이 */
  surface(x: number, z: number) { let y = this.st.terrain.at(x, z); for (const d of this.decks) { const c = Math.cos(d.rot), s = Math.sin(d.rot), a = x - d.x, b = z - d.z; if (Math.abs(a * c - b * s) < .75 && Math.abs(a * s + b * c) < d.w / 2) y = Math.max(y, d.y); } return y; }
  houseAt(x: number, z: number, m = 0) { return this.st.get('house').find(h => { const [a, b] = toLocal(h, x, z), { w, d } = houseSize(h); return Math.abs(a) < w / 2 + m && Math.abs(b) < d / 2 + m; }); }

  refresh() {
    const D = this.dirty, st = this.st;
    if (D.terrain) { st.terrain.carve(st.objs); this.ground.update(); D.objs = true; }
    if (D.objs) { this.ground.paint(st.objs); this.syncHouses(); this.buildWater(); this.buildMarks(); this.buildWires(); this.syncPets(); D.grass = true; this.grassAt = this.time + .18; }
    const popping = [...this.pop].some(([, t]) => this.time - t < .7);
    if (D.objs || popping || this.pop.size) this.buildInstances();
    if (!popping) this.pop.clear();
    D.terrain = D.objs = false;
    if (D.grass && this.time > this.grassAt) { D.grass = false; this.plantGrass(); }
  }

  private syncHouses() {
    const live = new Set<number>();
    for (const o of this.st.get('house')) {
      live.add(o.id); const { base, foot } = this.baseOf(o), { id: _i, x: _x, z: _z, rot: _r, ...shape } = o, key = JSON.stringify(shape) + foot.toFixed(2); let v = this.houses.get(o.id);
      if (!v || v.key !== key) { const born = v?.born ?? (this.pop.has(o.id) ? this.time : -9); if (v) this.drop(v.g); v = { g: houseMesh(o, foot), key, base, o, born }; this.houses.set(o.id, v); this.scene.add(v.g); }
      v.o = o; v.base = base; v.g.position.set(o.x, base, o.z); v.g.rotation.y = o.rot; v.g.userData.id = o.id;
    }
    for (const [id, v] of this.houses) if (!live.has(id)) { this.drop(v.g); this.houses.delete(id); }
  }
  private drop(g: THREE.Object3D) { g.traverse(o => (o as THREE.Mesh).geometry?.dispose()); g.removeFromParent(); }
  private scaleOf(id: number) { const t = this.pop.get(id); if (t === undefined) return 1; const k = clamp((this.time - t) / .6); return 1 - Math.pow(2, -9 * k) * Math.cos(k * 9) * (k < 1 ? 1 : 0); }

  private buildInstances() {
    const I = this.inst, st = this.st, T = st.terrain; I.begin(); this.decks = [];
    for (const o of st.objs) {
      const s = this.scaleOf(o.id);
      if (o.type === 'prop') { const p = PROPS[o.k], g = T.at(o.x, o.z), y = p.sea === 'float' ? -.28 : p.sea === 'any' ? Math.max(g, -2.2) : this.surface(o.x, o.z); I.put(o.k, mat4(o.x, y, o.z, o.rot, s), p.tints && new THREE.Color(p.tints[o.id % p.tints.length])); }
      if (o.type === 'plant') {
        const sp = PLANTS[o.k], m = mat4(o.x, T.at(o.x, o.z) - .05, o.z, o.rot, o.s * s).clone(), v = .9 + ((o.id * 37) % 21) / 100, se = sp.season?.[this.season];
        if (sp.season) { this.trunk(o.k, m, this.season >= 2); if (se) { const c = new THREE.Color(se[1]).multiplyScalar(v); I.put(o.k, m, c, se[0]); I.core(o.k, m.clone().multiply(new THREE.Matrix4().makeScale(.88, .94, .88)), c.clone().multiplyScalar(.34)); } }
        else I.put(o.k, m);
      }
      if (o.type === 'wall') this.wall(o.kind, o.pts, s);
      if (o.type === 'path') this.bridge(o);
    }
    I.end();
  }
  private trunk(k: string, m: THREE.Matrix4, fruit: boolean) { if (k !== 'persimmon' || fruit) this.inst.put(k, m); else this.inst.put(k, m, undefined, undefined, p => p.mat === 'persimmon' ? new THREE.Matrix4().makeScale(0, 0, 0) : null); }

  private wall(kind: string, raw: P2[], s: number) {
    const pts = resample(raw, 1.2); let skip = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, y = this.st.terrain.at(x, z), rot = -Math.atan2(b[1] - a[1], b[0] - a[0]), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (skip-- > 0 || y < .05 || this.houseAt(x, z, -.1)) continue;
      if (this.ground.roadAt(x, z) > .4) { this.inst.put('gate', mat4(x, y - .05, z, rot, s)); skip = 1; continue; }
      const next = pts[i + 1]; if (next && this.ground.roadAt((b[0] + next[0]) / 2, (b[1] + next[1]) / 2) > .4) { const k = .5; this.inst.put(kind, mat4(a[0] + (x - a[0]) * k, y - .12, a[1] + (z - a[1]) * k, rot, [L / 1.2 * k, s, 1])); continue; }
      this.inst.put(kind, mat4(x, y - .12, z, rot, [L / 1.2 + .01, s, 1]));
    }
  }

  private bridge(o: Path) {
    const pts = resample(o.pts, 1.2), T = this.st.terrain, g = pts.map(p => T.at(p[0], p[1])), low = g.map(v => v < .3), n = pts.length;
    for (let i = 0; i < n; i++) {
      if (!low[i]) continue; let j = i; while (j < n && low[j]) j++;
      const a = Math.max(0, i - 1), b = Math.min(n - 1, j), ya = i > 0 ? g[a] : null, yb = j < n ? g[b] : null, end0 = Math.max(.8, ya ?? yb ?? .8), end1 = Math.max(.8, yb ?? ya ?? .8);
      for (let k = a; k < b; k++) {
        const t = (k + .5 - a) / Math.max(1, b - a), p = pts[k], q = pts[k + 1], x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, rot = -Math.atan2(q[1] - p[1], q[0] - p[0]), arch = ya !== null && yb !== null ? Math.sin(t * Math.PI) * Math.min(.55, (b - a) * .06) : 0, y = end0 + (end1 - end0) * t + arch + .06, w = o.w + .3, sx = Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.2 + .02;
        this.inst.put(o.kind === 'dirt' ? 'deck' : 'bridge', mat4(x, y, z, rot, [sx, 1, w])); this.decks.push({ x, z, rot, w, y });
        if (o.kind !== 'dirt' || w > 1.4) for (const e of [1, -1]) this.inst.put('bridgerail', mat4(x + Math.sin(rot) * e * (w / 2 - .05), y, z + Math.cos(rot) * e * (w / 2 - .05), rot, [sx, 1, 1]));
        if ((k - a) % 3 === 1 || k === b - 1) for (const e of [1, -1]) this.inst.put('pier', mat4(x + Math.sin(rot) * e * w * .36, y - .1, z + Math.cos(rot) * e * w * .36, 0));
      }
      i = j;
    }
  }

  private buildWater() {
    this.water.children.slice().forEach(c => this.drop(c)); const T = this.st.terrain;
    const add = (P: number[], I: number[], E: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(E, 3)); g.setIndex(I); const m = new THREE.Mesh(g, freshMat()); m.renderOrder = 4; this.water.add(m); };
    for (const o of this.st.objs) {
      if (o.type === 'stream') {
        const lv = streamLevels(T, o), P: number[] = [], I: number[] = [], E: number[] = []; let run = 0;
        o.pts.forEach((p, i) => { const a = o.pts[Math.max(0, i - 1)], b = o.pts[Math.min(o.pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if (i) run += Math.hypot(p[0] - o.pts[i - 1][0], p[1] - o.pts[i - 1][1]); const down = lv[0] >= lv[lv.length - 1] ? run : -run; for (let k = 0; k <= 6; k++) { const u = k / 3 - 1; P.push(p[0] + nx * u * (o.w / 2 + .35), lv[i], p[1] + nz * u * (o.w / 2 + .35)); E.push(u, down, Math.abs((lv[Math.max(0, i - 1)] - lv[Math.min(lv.length - 1, i + 1)]) / l)); } if (i) for (let k = 0; k < 6; k++) { const q = (i - 1) * 7 + k; I.push(q, q + 1, q + 7, q + 1, q + 8, q + 7); } });
        add(P, I, E);
      }
      if (o.type === 'pond') { const y = pondLevel(T, o), P = [o.x, y, o.z], I: number[] = [], E = [0, 0, 0], n = 40; for (let i = 0; i <= n; i++) { const a = i / n * TAU; P.push(o.x + Math.cos(a) * (o.r + .5), y, o.z + Math.sin(a) * (o.r + .5)); E.push(1, 0, 0); if (i) I.push(0, i + 1, i); } add(P, I, E); }
    }
  }

  /** 아스팔트의 중앙선과 가장자리 선 */
  private buildMarks() {
    const P: number[] = [], C: number[] = [], N: number[] = [];
    for (const o of this.st.get('path')) if (o.kind === 'asphalt') {
      const pts = resample(o.pts, .6), y = (p: P2) => this.st.terrain.at(p[0], p[1]);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if (y(a) < .3 || y(b) < .3) continue;
        for (const [off, w, c, on] of [[0, .06, [.85, .58, .08], i % 5 < 3 && o.w > 2.6], [o.w / 2 - .22, .045, [.8, .8, .76], true], [.22 - o.w / 2, .045, [.8, .8, .76], true]] as [number, number, number[], boolean][]) {
          if (!on) continue; const q = [[a, off - w], [a, off + w], [b, off + w], [a, off - w], [b, off + w], [b, off - w]] as [P2, number][];
          for (const [p, k] of q) { const x = p[0] + nx * k, z = p[1] + nz * k; P.push(x, this.st.terrain.at(x, z) + .025, z); N.push(0, 1, 0); C.push(...c); }
        }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); this.marks.geometry.dispose(); this.marks.geometry = g; this.marks.visible = P.length > 0; (this.marks.material as THREE.Material).side = THREE.DoubleSide;
  }

  /** 전봇대끼리, 그리고 가까운 건물까지 전선을 늘어뜨린다 */
  private buildWires() {
    const P: number[] = [], poles = this.st.get('prop').filter(o => o.k === 'pole').map(o => ({ o, y: this.surface(o.x, o.z), deg: 0 }));
    const sag = (a: THREE.Vector3, b: THREE.Vector3, k: number) => { let pr = a; for (let i = 1; i <= 12; i++) { const t = i / 12, q = a.clone().lerp(b, t); q.y -= Math.sin(t * Math.PI) * k; P.push(pr.x, pr.y, pr.z, q.x, q.y, q.z); pr = q; } };
    const arm = (p: typeof poles[0], x: number, y: number) => new THREE.Vector3(p.o.x + Math.cos(p.o.rot) * x, p.y + y, p.o.z - Math.sin(p.o.rot) * x);
    const pairs = poles.flatMap((a, i) => poles.slice(i + 1).map(b => ({ a, b, d: Math.hypot(a.o.x - b.o.x, a.o.z - b.o.z) }))).filter(p => p.d < 22).sort((p, q) => p.d - q.d);
    for (const { a, b, d } of pairs) { if (a.deg > 1 || b.deg > 1) continue; a.deg++; b.deg++; const f = Math.cos(a.o.rot - b.o.rot) >= 0 ? 1 : -1; for (const x of [-.85, -.45, .45, .85]) sag(arm(a, x, 7.34), arm(b, x * f, 7.34), d * .05); sag(arm(a, 0, 6.0), arm(b, 0, 6.0), d * .07); }
    for (const p of poles) for (const h of this.st.get('house')) { const [x, z] = toLocal(h, p.o.x, p.o.z), { w, d, H } = houseSize(h), cx = clamp(x, -w / 2, w / 2), cz = clamp(z, -d / 2, d / 2), l = Math.hypot(x - cx, z - cz); if (l > 9 || l < .5) continue; const [wx, wz] = toWorld(h, cx, cz), y = this.baseOf(h).base + Math.min(H - .3, 5.4); sag(arm(p, 0, 6.4), new THREE.Vector3(wx, y, wz), .35); sag(arm(p, .3, 6.4), new THREE.Vector3(wx, y - .12, wz), .5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); this.wires.geometry.dispose(); this.wires.geometry = g; this.wires.visible = P.length > 0;
  }

  // ---- 풀 ----
  private makeGrass() {
    const P: number[] = [], C: number[] = [], N: number[] = [], r = rng(5);
    for (let i = 0; i < 5; i++) { const a = r() * TAU, d = r() * .13, x = Math.cos(a) * d, z = Math.sin(a) * d, h = .13 + r() * .14, w = .018 + r() * .012, b = r() * TAU, bx = Math.cos(b), bz = Math.sin(b), l = .06 + r() * .06; P.push(x - bx * w, 0, z - bz * w, x + bx * w, 0, z + bz * w, x + bz * l, h, z - bx * l); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0); C.push(.5, .5, .5, .5, .5, .5, 1.1, 1.1, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9, envMapIntensity: .3 }), { wind: .35, sheen: .16, snow: .9 }), 60000); m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.scene.add(m); return m;
  }
  private plantGrass() {
    const r = rng(9), T = this.st.terrain, c = new THREE.Color(); let n = 0; const base = new THREE.Color(['#7d9a3c', '#5f8a34', '#a8903e', '#8f8658'][this.season]), hs = this.st.get('house'), ponds = this.st.objs.filter(o => o.type === 'pond' || o.type === 'stream');
    for (let i = 0; i < 420000 && n < 60000; i++) {
      const x = (r() - .5) * SIZE * .9, z = (r() - .5) * SIZE * .9, y = T.at(x, z); if (y < .98 || T.slope(x, z) > .75) continue; if (this.ground.roadAt(x, z) > .15 || (hs.length && this.houseAt(x, z, .1))) continue;
      if (ponds.some(o => o.type === 'pond' ? Math.hypot(x - o.x, z - o.z) < o.r + .3 : o.type === 'stream' && lineDist(x, z, o.pts) < o.w / 2 + .3)) continue;
      this.grass.setMatrixAt(n, mat4(x, y - .01, z, r() * TAU, .65 + r() * .7)); this.grass.setColorAt(n, c.copy(base).multiplyScalar(.75 + r() * .5)); n++;
    }
    this.grass.count = n; this.grass.instanceMatrix.needsUpdate = true; if (this.grass.instanceColor) this.grass.instanceColor.needsUpdate = true;
  }

  // ---- 꽃잎·낙엽·눈 ----
  private makeFall() {
    const n = 900, p = new Float32Array(n * 3), r = rng(3); for (let i = 0; i < n * 3; i++) p[i] = r();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNight: U.uNight, uC: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uN: { value: 0 }, uV: { value: 1 }, uH: { value: 900 }, uS: { value: .1 } },
      vertexShader: 'uniform float uTime,uV,uH,uS,uN;uniform vec3 uC;varying float vA;void main(){vec3 b=vec3(56.,18.,56.);vec3 q=position*b;q.y-=uTime*uV*(.7+position.x*.6);q.x+=uTime*.9+sin(uTime*1.3+position.z*40.)*.8;q.z+=sin(uTime+position.x*50.)*.7;q=mod(q-uC+b*.5,b)-b*.5+uC;q.y=mod(position.y*18.-uTime*uV*(.7+position.x*.6),18.);vec4 v=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=uS*uH/-v.z*(.6+position.z*.8);vA=step(fract(position.x*91.7+position.y*17.3),uN)*smoothstep(0.,.8,q.y);}',
      fragmentShader: 'uniform vec3 uCol;uniform float uNight;varying float vA;void main(){vec2 p=gl_PointCoord-.5;if(vA<.02||length(p*vec2(1.,1.5))>.42)discard;gl_FragColor=vec4(uCol*mix(1.,.3,uNight),vA*.92);}' }));
    m.frustumCulled = false; m.renderOrder = 8; this.scene.add(m); return m;
  }

  // ---- 동물 ----
  private syncPets() { const old = new Map(this.petList.map(p => [p.o.id, p])); this.petList = this.st.get('critter').map(o => { const p = old.get(o.id); if (p) { p.o = o; return p; } return { o, x: o.x, z: o.z, yaw: o.rot, gx: o.x, gz: o.z, wait: 1 + Math.random() * 3, walk: 0, hop: 0 }; }); }
  private stepPets(dt: number) {
    const I = this.pets; I.begin();
    for (const p of this.petList) {
      const k = CRITTERS[p.o.k], dx = p.gx - p.x, dz = p.gz - p.z, d = Math.hypot(dx, dz); let mv = 0;
      if (p.wait > 0) { p.wait -= dt; if (p.wait <= 0) { const a = Math.random() * TAU, r = 1 + Math.random() * 3.5; p.gx = p.o.x + Math.cos(a) * r; p.gz = p.o.z + Math.sin(a) * r; } }
      else if (d < .15) p.wait = 1.5 + Math.random() * 5;
      else { const st = Math.min(d, k.speed * dt), nx = p.x + dx / d * st, nz = p.z + dz / d * st; if (this.surface(nx, nz) < .35 || this.houseAt(nx, nz, .25)) { p.gx = p.x; p.gz = p.z; p.wait = .5; } else { p.x = nx; p.z = nz; mv = 1; let da = Math.atan2(-dx, -dz) + Math.PI - p.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); p.yaw += da * Math.min(1, dt * 7); } }
      p.walk += dt * mv * k.speed * 9; p.hop = Math.max(0, p.hop - dt * 1.8); const y = this.surface(p.x, p.z) + Math.abs(Math.sin(p.hop * Math.PI * 2)) * .35 * p.hop, root = mat4(p.x, y, p.z, p.yaw, k.s * this.scaleOf(p.o.id)).clone();
      I.put(p.o.k, root, new THREE.Color(k.colors[p.o.c % k.colors.length]), undefined, q => limbPose(q, root, p.walk, mv, this.time + p.o.id));
    }
    // 늘 섬 둘레를 도는 갈매기
    for (let i = 0; i < 4; i++) { const a = this.time * .12 + i * 1.7, R = 20 + i * 4, root = mat4(Math.cos(a) * R, 11 + i * 1.6 + Math.sin(this.time * .5 + i), Math.sin(a) * R * .6 - 8, -a - Math.PI, 1.25).clone(); I.put('gull', root, undefined, undefined, q => limbPose(q, root, 0, 0, this.time * 3 + i, true)); }
  }
  petAt(ray: THREE.Ray) { return this.petList.find(p => ray.distanceToPoint(new THREE.Vector3(p.x, this.surface(p.x, p.z) + .4, p.z)) < .55); }

  update(dt: number, center: THREE.Vector3, h: number, extra?: (I: Instances) => void) {
    this.light(center);
    this.time += dt; this.refresh(); this.stepPets(dt); extra?.(this.pets); this.pets.end();
    for (const v of this.houses.values()) { const t = (this.time - v.born) / .85; v.g.scale.y = t < 1 ? Math.max(.02, 1 - Math.pow(2, -8 * t) * Math.cos(t * 8)) : 1; }
    const u = (this.fall.material as THREE.ShaderMaterial).uniforms, S = this.season; u.uC.value.copy(center); u.uH.value = h; u.uCol.value.set(['#ffd9e2', '#ffffff', '#e8a030', '#ffffff'][S]); u.uN.value = [.4, 0, .3, 1][S]; u.uV.value = [.8, 1, 1, 1.5][S]; u.uS.value = [.1, .1, .13, .12][S];
  }
  setSeason(s: number) { this.season = s; this.dirty.objs = true; }
  /** 물체를 눌렀는지: 가까운 순 */
  hitHouse(rc: THREE.Raycaster) { const h = rc.intersectObjects([...this.houses.values()].map(v => v.g), true)[0]; if (!h) return null; return { id: h.object.parent!.userData.id as number, d: h.distance }; }
  top(h: House) { return this.baseOf(h).base + houseSize(h).H + roofRise(h); }
}

/** 관절을 중심으로 다리·머리·날개를 움직인 행렬 */
export function limbPose(p: Part, root: THREE.Matrix4, walk: number, mv: number, t: number, fly = false): THREE.Matrix4 | null {
  if (p.pivot.lengthSq() < .001) return null;
  let rx = 0, rz = 0; const n = p.name, s = Math.sin(walk);
  if (n === 'legfl' || n === 'legbr' || n === 'armr') rx = s * .6 * mv; else if (n === 'legfr' || n === 'legbl' || n === 'arml') rx = -s * .6 * mv;
  else if (n === 'tail') rz = Math.sin(t * 6) * .35; else if (['head', 'face', 'comb'].includes(n)) rx = Math.max(0, Math.sin(t * .8) - .75) * 1.6;
  else if (n === 'wingl') rz = fly ? Math.sin(t * 2) * .5 : 1.25; else if (n === 'wingr') rz = fly ? -Math.sin(t * 2) * .5 : -1.25; else return null;
  return root.clone().multiply(new THREE.Matrix4().makeTranslation(p.pivot)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz))).multiply(new THREE.Matrix4().makeTranslation(-p.pivot.x, -p.pivot.y, -p.pivot.z));
}

let fresh: THREE.ShaderMaterial;
function freshMat() {
  return fresh ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U },
    vertexShader: 'attribute vec3 e;varying vec3 vE;varying vec3 vP;void main(){vE=e;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vE;varying vec3 vP;uniform float uTime,uNight;uniform vec3 uSkyHor,uSkyTop,uSunCol,uSunDir;uniform sampler2D uNoise;
      void main(){vec2 q=vP.xz*.22;float fl=vE.y*.16-uTime*.12;float n=texture2D(uNoise,vec2(vE.x*.18+q.x*.3,fl)).r,n2=texture2D(uNoise,q*1.7+vec2(uTime*.02,-uTime*.03)).g;
      vec3 V=normalize(cameraPosition-vP),N=normalize(vec3((n-.5)*.5,1.,(n2-.5)*.5));float f=.04+.96*pow(1.-max(dot(N,V),0.),4.);
      vec3 c=mix(vec3(.10,.42,.40)*mix(.75+uSunCol.r*.15,.12,uNight),mix(uSkyHor,uSkyTop,.4),clamp(f,0.,.7));c+=uSunCol*pow(max(dot(normalize(uSunDir+V),N),0.),90.)*.7;
      float foam=smoothstep(.62,.95,abs(vE.x)+(n2-.5)*.5)*.55+smoothstep(.52,.68,n)*clamp(vE.z*2.2,0.,.8);c=mix(c,vec3(.85,.92,.92)*mix(1.,.2,uNight),clamp(foam,0.,.9));gl_FragColor=vec4(c,.74+foam*.2);}` });
}
export type { Obj };
