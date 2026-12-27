import * as THREE from 'three';
export const SEASONS = ['봄', '여름', '가을', '겨울'] as const;
const c = () => ({ value: new THREE.Color() });
/** 모든 셰이더가 함께 쓰는 값 */
export const U = {
  uTime: { value: 0 }, uNight: { value: 0 }, uSnow: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: c(), uSkyTop: c(), uSkyHor: c(), uGlow: c(),
  uHeight: { value: null as THREE.Texture | null }, uNoise: { value: null as THREE.Texture | null },
};

export const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir,uSkyTop,uSkyHor,uGlow;
vec3 skyBase(vec3 d){
  float y=max(d.y,0.);vec3 c=mix(uSkyHor,uSkyTop,1.-exp(-y*6.5));
  float s=max(dot(d,uSunDir),0.);
  return c+uGlow*(pow(s,6.)*.16+pow(s,48.)*.3)*(1.-smoothstep(.0,.7,y)*.4);
}`;

/** 이음매 없는 RGBA 잡음 */
export function noiseTexture(n = 256) {
  const d = new Uint8Array(n * n * 4), h = (x: number, y: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (let k = 0; k < 4; k++) {
    const f = new Float32Array(n * n);
    for (let o = 0, a = .5, p = 4 << (k > 1 ? 1 : 0); o < 5; o++, a *= .5, p *= 2) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * p, v = y / n * p, i = Math.floor(u), j = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), a1 = s(u - i), b1 = s(v - j), g = (q: number, w: number) => h(q % p, w % p, k * 9 + o);
      f[y * n + x] += a * ((g(i, j) * (1 - a1) + g(i + 1, j) * a1) * (1 - b1) + (g(i, j + 1) * (1 - a1) + g(i + 1, j + 1) * a1) * b1);
    }
    for (let i = 0; i < n * n; i++) d[i * 4 + k] = Math.min(255, f[i] / .97 * 255);
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
