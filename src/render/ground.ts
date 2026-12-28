import * as THREE from 'three';
import { clamp, segDist } from '../util';
import { CELL, N, SIZE, type Terrain } from '../world/terrain';
import type { Obj, PathKind } from '../world/types';
import { tex } from './materials';
import { U } from './shared';

const M = 1024, CH: Record<PathKind, number> = { asphalt: 0, cement: 1, paver: 2, dirt: 3 };
/** 아스팔트: 메울 틈의 반지름(m), 흰 선의 깊이(m), 마스크 값이 깊이 1m에 바뀌는 양 */
const GAP = .4, LINE = .22, RAMP = 1.5;

export class Ground {
  mesh: THREE.Mesh; mask: THREE.DataTexture; height: THREE.DataTexture;
  grassCol = { value: new THREE.Color(1, 1, 1) };
  private md = new Uint8Array(M * M * 4); private asph = new Float32Array(M * M);

  constructor(scene: THREE.Scene, private t: Terrain) {
    this.height = new THREE.DataTexture(t.h, N, N, THREE.RedFormat, THREE.FloatType); this.height.magFilter = this.height.minFilter = THREE.LinearFilter;
    this.mask = new THREE.DataTexture(this.md, M, M); this.mask.magFilter = this.mask.minFilter = THREE.LinearFilter;
    U.uHeight.value = this.height;
    const g = new THREE.PlaneGeometry(SIZE, SIZE, N - 1, N - 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .4 }), u = { tGrass: { value: tex('grass') }, tSand: { value: tex('sand') }, tRock: { value: tex('rock') }, tDirt: { value: tex('dirt') }, tPaver: { value: tex('paver') }, tAsph: { value: tex('asphalt') }, tCem: { value: tex('cement') }, tMask: { value: this.mask }, uGrass: this.grassCol, uNoise: U.uNoise, uSnow: U.uSnow, uTime: U.uTime };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWN=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW;varying vec3 vWN;uniform sampler2D tGrass,tSand,tRock,tDirt,tPaver,tAsph,tCem,tMask,uNoise;uniform vec3 uGrass;uniform float uSnow,uTime;`)
        .replace('#include <map_fragment>', `{
          vec2 p=vW.xz;float n=texture2D(uNoise,p*.045).r,n2=texture2D(uNoise,p*.31).g;float up=normalize(vWN).y;
          vec3 g=mix(texture2D(tGrass,p*.42).rgb,texture2D(tGrass,p*.13+.3).rgb,.45)*uGrass*(.72+n*.62);
          vec3 s=mix(texture2D(tSand,p*.3).rgb,texture2D(tSand,p*.09+.2).rgb,.4)*vec3(.99,.96,.98);
          vec3 r=(abs(vWN.x)>abs(vWN.z)?texture2D(tRock,vW.zy*.34):texture2D(tRock,vW.xy*.34)).rgb*(.8+n2*.35);
          vec3 d=texture2D(tDirt,p*.45).rgb;
          float gr=smoothstep(.80,.92,vW.y+(n2-.5)*.4+(n-.5)*.35);
          vec3 c=mix(s,g,gr);c=mix(c,d*.8,smoothstep(.36,.0,abs(vW.y-.84+(n2-.5)*.3))*.35);
          c=mix(c,r,smoothstep(.80,.66,up+(n2-.5)*.12));
          float wet=smoothstep(.36,.06,vW.y+(n-.5)*.16);c*=mix(1.,.62,wet);
          vec4 k=texture2D(tMask,p/${SIZE.toFixed(1)}+.5);float e=(n2-.5)*.35;
          c=mix(c,d*1.02,smoothstep(.35,.6,k.a+e*k.a*1.6));c=mix(c,texture2D(tCem,p*.33).rgb*.94,smoothstep(.42,.55,k.g+e*.4*k.g));
          c=mix(c,texture2D(tPaver,p*.55).rgb*1.02,smoothstep(.46,.54,k.b));c=mix(c,texture2D(tAsph,p*.36).rgb*.9,smoothstep(.465,.535,k.r));
          float lw=${(.045 * RAMP).toFixed(4)},la=fwidth(k.r)+.01;c=mix(c,vec3(.8,.8,.76),clamp((lw-abs(k.r-${(.5 + LINE * RAMP).toFixed(3)}))/la+.5,0.,1.)*min(1.,2.*lw/la)*smoothstep(.25,.35,vW.y));
          float road=max(k.r,max(k.g,k.b));c=mix(c,vec3(.62,.68,.77),uSnow*smoothstep(.55,.85,up)*smoothstep(.55,.85,vW.y+n*.3)*(1.-road*.72)*(.86+n2*.2));
          diffuseColor.rgb*=c;}`);
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.receiveShadow = true; this.mesh.castShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
  }

  update() {
    const g = this.mesh.geometry, p = g.attributes.position.array as Float32Array, n = g.attributes.normal.array as Float32Array, h = this.t.h;
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const l = h[k - (i > 0 ? 1 : 0)], r = h[k + (i < N - 1 ? 1 : 0)], u = h[k - (j > 0 ? N : 0)], d = h[k + (j < N - 1 ? N : 0)];
      const nx = l - r, ny = 2 * CELL, nz = u - d, q = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      p[k * 3 + 1] = h[k]; n[k * 3] = nx * q; n[k * 3 + 1] = ny * q; n[k * 3 + 2] = nz * q;
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; this.height.needsUpdate = true;
  }

  paint(objs: Obj[]) {
    const d = this.md; d.fill(0); const px = M / SIZE, F = this.asph.fill(-9);
    for (const o of objs) if (o.type === 'path') {
      const c = CH[o.kind], R = o.w / 2, pad = c ? .4 : GAP + .25;
      for (let i = 1; i < o.pts.length; i++) {
        const a = o.pts[i - 1], b = o.pts[i], lim = (v: number) => clamp(Math.round((v + SIZE / 2) * px), 0, M - 1);
        for (let y = lim(Math.min(a[1], b[1]) - R - pad); y <= lim(Math.max(a[1], b[1]) + R + pad); y++) for (let x = lim(Math.min(a[0], b[0]) - R - pad); x <= lim(Math.max(a[0], b[0]) + R + pad); x++) {
          const e = R - segDist((x + .5) / px - SIZE / 2, (y + .5) / px - SIZE / 2, a, b)[0], j = y * M + x; if (!c) { if (e > F[j]) F[j] = e; continue; }
          const v = clamp(.5 + e * 2.2) * 255, k = j * 4 + c;
          if (v > d[k]) d[k] = v;
        }
      }
    }
    if (objs.some(o => o.type === 'path' && o.kind === 'asphalt')) this.outline(px);
    this.mask.needsUpdate = true;
  }
  /** 겹친 아스팔트를 한 덩어리로 합치고(좁은 틈은 메운다) 바깥 윤곽에서 안쪽으로 들어온 깊이를 적는다. 흰 선은 셰이더가 깊이 LINE인 곳에 긋는다 */
  private outline(px: number) {
    const F = this.asph, d = this.md, n = Math.ceil((GAP + .5 / RAMP + .2) * px);
    for (let j = 0; j < F.length; j++) if (F[j] >= -GAP) d[j * 4] = 255;
    for (let y = n; y < M - n; y++) for (let x = n; x < M - n; x++) {
      const out = -GAP - F[y * M + x]; if (out <= 0 || out > .2) continue;
      for (let v = -n; v <= n; v++) for (let u = -n; u <= n; u++) { const j = (y + v) * M + x + u; if (F[j] >= -GAP) d[j * 4] = Math.min(d[j * 4], clamp(.5 + (Math.hypot(u, v) / px - out - GAP) * RAMP) * 255); }
    }
  }
  /** 길이 깔린 정도(0~1) */
  roadAt(x: number, z: number) { const k = (clamp(Math.floor((z / SIZE + .5) * M), 0, M - 1) * M + clamp(Math.floor((x / SIZE + .5) * M), 0, M - 1)) * 4; return Math.max(this.md[k], this.md[k + 1], this.md[k + 2], this.md[k + 3]) / 255; }
}
