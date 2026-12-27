import * as THREE from 'three';
import { layout, STYLES } from '../world/house';
import type { House } from '../world/types';
import { material, texScale } from './materials';
import { boxUV, parts } from './models';
import { signMaterial, signUV } from './signs';

interface Buf { p: number[]; n: number[]; c: number[]; uv: number[]; i: number[] }
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), N3 = new THREE.Matrix3();

/** 배치 목록을 재질별 메시로 합친다. foot은 기초를 땅속으로 내리는 깊이 */
export function houseMesh(h: House, foot: number): THREE.Group {
  const st = STYLES[h.style], pal = st.pals[h.pal % st.pals.length], bufs = new Map<string, Buf>(), col = (s: string) => new THREE.Color(s);
  const C = { wall: col(pal.wall), trim: col(pal.trim), roof: col(pal.roof), rail: col(pal.rail) };
  const buf = (m: string) => { let b = bufs.get(m); if (!b) bufs.set(m, b = { p: [], n: [], c: [], uv: [], i: [] }); return b; };

  const addGeo = (g: THREE.BufferGeometry, mat: string, c: THREE.Color, m: THREE.Matrix4) => {
    const b = buf(mat), P = g.attributes.position, N = g.attributes.normal, base = b.p.length / 3; N3.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); b.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); b.n.push(v.x, v.y, v.z); b.c.push(c.r, c.g, c.b); }
    if (g.index) for (let i = 0; i < g.index.count; i++) b.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) b.i.push(base + i);
  };
  const quad = (m: THREE.Matrix4, w: number, hh: number, o: [number, number, number], axis: 'z' | 'x', uv: [number, number, number, number], face = 1) => {
    const b = buf('sign'), base = b.p.length / 3, nrm = new THREE.Vector3(axis === 'x' ? face : 0, 0, axis === 'z' ? 1 : 0).transformDirection(m);
    for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(o[0] + (axis === 'z' ? a * w / 2 : 0), o[1] + e * hh / 2, o[2] + (axis === 'x' ? -a * face * w / 2 : 0)).applyMatrix4(m); b.p.push(v.x, v.y, v.z); b.n.push(nrm.x, nrm.y, nrm.z); b.c.push(1, 1, 1); b.uv.push(a < 0 ? uv[0] : uv[2], e < 0 ? uv[1] : uv[3]);
    }
    b.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const list = layout(h);
  if (foot > .02) { const w = h.nx * 2.4 + .16, d = h.nz * 2.4 + .16; list.push({ mod: 'unit', x: 0, y: -foot / 2 + .02, z: 0, rot: 0, s: [w, foot, d], floor: 0, tint: '#b9b4a8' }); }
  for (const q of list) {
    M4.compose(new THREE.Vector3(q.x, q.y, q.z), Q.setFromAxisAngle(Y, q.rot), new THREE.Vector3(...(q.s ?? [1, 1, 1])));
    if (q.mod === 'text') { quad(M4, 1.9, 1.35, [0, 0, 0], 'z', signUV('text', Number(q.text) - 101)); continue; }
    for (const p of parts(q.mod === 'deck' ? 'unit' : q.mod)) {
      let mat = p.mat, c = p.color;
      if (q.mod === 'deck') { mat = st.roofTex; c = C.roof; }
      else if (mat === 'wall') { mat = st.tex; c = C.wall; }
      else if (mat === 'roof') { mat = st.roofTex; c = C.roof; }
      else if (mat === 'ridge') { mat = 'concrete'; c = C.roof.clone().multiplyScalar(st.roofTex === 'giwa' ? .42 : .85); }
      else if (mat === 'trim') c = q.tint ? col(q.tint) : C.trim;
      else if (mat === 'rail') { mat = st.tex === 'brick' ? 'brick' : 'rail'; c = C.rail; }
      else if (mat === 'glass' && q.lit && h.light) mat = 'glasslit';
      else if (mat === 'shopglass' && !h.light) mat = 'glass';
      else if (q.tint && (mat === 'carpaint' || mat === 'tank')) c = col(q.tint);
      addGeo(p.geo, mat, c, M4);
    }
    if (q.sign !== undefined && q.mod === 'sign') quad(M4, 2.3, .56, [0, 2.48, .246], 'z', signUV('sign', q.sign));
    if (q.sign !== undefined && q.mod === 'signside') for (const f of [1, -1]) quad(M4, .56, 1.62, [f * .086, 1.5, .42], 'x', signUV('signside', q.sign), f);
  }

  const g = new THREE.Group();
  for (const [m, b] of bufs) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    geo.setAttribute('uv', b.uv.length ? new THREE.Float32BufferAttribute(b.uv, 2) : new THREE.BufferAttribute(boxUV(b.p, b.n, texScale(m), m === 'giwa' || m === 'slate'), 2)); geo.setIndex(b.i);
    const me = new THREE.Mesh(geo, m === 'sign' ? signMaterial() : material(m)); me.castShadow = !/glass|sign/.test(m); me.receiveShadow = true; g.add(me);
  }
  return g;
}
