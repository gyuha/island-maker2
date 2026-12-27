import * as THREE from 'three';
import { fbm } from '../util';
import { SKY_GLSL, U } from './shared';

export function makeSky(scene: THREE.Scene) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...U },
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: SKY_GLSL + /* glsl */`
      varying vec3 vD;uniform float uTime,uNight;uniform vec3 uMoonDir,uSunCol;uniform sampler2D uNoise;
      float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main(){
        vec3 d=normalize(vD);vec3 c=skyBase(d);
        if(d.y>0.){
          vec2 q=d.xz/(d.y+.16);float t=uTime*.0012;
          float n=texture2D(uNoise,q*vec2(.075,.12)+t).r*.55+texture2D(uNoise,q*.24-t*1.4).g*.33+texture2D(uNoise,q*.4+t).b*.12;
          float k=smoothstep(.45,.62,n)*smoothstep(.02,.1,d.y);
          float lit=smoothstep(.75,.45,texture2D(uNoise,q*.045+t+uSunDir.xz*.02).r);
          vec3 cc=mix(uSkyHor*.86,uSkyHor*.8+uSunCol*.14,lit)+uGlow*pow(max(dot(d,uSunDir),0.),8.)*.3;
          c=mix(c,cc,k*(.78-.45*uNight));
          vec2 sq=vec2(atan(d.z,d.x)*40.,asin(d.y)*40.),id=floor(sq);float h=h21(id);
          if(h>.86){vec2 o=vec2(h21(id+3.),h21(id+7.))*.7+.15;c+=vec3(.85,.92,1.2)*smoothstep(.09,0.,length(fract(sq)-o))*uNight*uNight*(.5+.5*sin(uTime*2.+h*90.))*(1.-k);}
          c+=vec3(1.3,1.25,1.05)*smoothstep(.9989,.9992,dot(d,uMoonDir))*uNight+vec3(.2,.26,.45)*pow(max(dot(d,uMoonDir),0.),70.)*uNight*.6;
          c+=uSunCol*smoothstep(.9992,.9997,dot(d,uSunDir))*3.*(1.-uNight);
        }
        gl_FragColor=vec4(c,1.);
      }` }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // 멀리 겹쳐 보이는 산줄기: 완만한 남해안 능선
  for (const [i, R] of [[0, 1150], [1, 900], [2, 700]] as const) {
    const g = new THREE.BufferGeometry(), seg = 420, pos: number[] = [], sh: number[] = [], idx: number[] = [];
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * Math.PI * 2, u = a * (5 + i * 2.3) + i * 31, gap = Math.max(0, fbm(a * 2.2 + i * 9, i) - (i === 0 ? .3 : .47)) * 2.6;
      const y = Math.min(1, gap) * (60 + fbm(u, 3 + i) * (i === 0 ? 260 : 130)) - 4;
      const slope = fbm(u + .05, 3 + i) - fbm(u - .05, 3 + i);
      for (const v of [0, 1]) { pos.push(Math.cos(a) * R, v ? y : -8, Math.sin(a) * R); sh.push(v, slope); }
      if (j < seg) { const k = j * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('sh', new THREE.Float32BufferAttribute(sh, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...U, uK: { value: [.30, .42, .55][i] } },
      vertexShader: 'attribute vec2 sh;varying vec2 vS;varying vec3 vP;void main(){vS=sh;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: SKY_GLSL + `varying vec2 vS;varying vec3 vP;uniform float uK,uNight,uSnow;uniform vec3 uSunCol;uniform sampler2D uNoise;
        void main(){vec3 hz=skyBase(normalize(vec3(vP.x,2.,vP.z)));float n=texture2D(uNoise,vec2(atan(vP.z,vP.x)*7.,vP.y*.011)).r;
        vec3 rock=mix(vec3(.34,.42,.52),vec3(.86,.68,.56),clamp(.5+vS.y*5.+(n-.5)*2.2,0.,1.));rock=mix(rock,vec3(.88,.92,.98),uSnow*smoothstep(.35,.7,n+vS.x*.3));
        rock*=mix(vec3(1.),vec3(.1,.13,.22),uNight);gl_FragColor=vec4(mix(hz,rock,uK*(.35+.65*vS.x)),1.);}` }));
    m.renderOrder = -9 + i; m.frustumCulled = false; scene.add(m);
  }
  // 다도해처럼 떠 있는 먼 섬들
  for (const [x, z, R, H, s] of [[-143, -290, 56, 30, 3], [168, -365, 44, 20, 8], [-330, -120, 60, 26, 14], [310, 60, 50, 30, 21], [60, 420, 70, 36, 27], [-240, 260, 46, 22, 33]]) scene.add(islet(x, z, R, H, s));
  return dome;
}

/** 소나무 숲이 덮인 작은 바위섬 */
function islet(x: number, z: number, R: number, H: number, seed: number) {
  const rings: number[] = [], col: number[] = [], idx: number[] = [], n = 26, seg = 72, c = new THREE.Color();
  for (let i = 0; i <= n; i++) for (let j = 0; j <= seg; j++) {
    const a = j / seg * Math.PI * 2, t = i / n, u = Math.cos(a), v = Math.sin(a), edge = .72 + fbm(u * 1.6 + seed, v * 1.6) * .55, k = Math.max(0, 1 - t / .82);
    const y = t > .82 ? (1 - t) / .18 * 2.2 - .8 : 1.4 + H * k * (.35 + fbm(u * t * 3 + seed, v * t * 3 + 4)) + (k > .05 ? fbm(u * t * 26 + seed, v * t * 26) * 6 : 0);
    rings.push(u * t * R * edge, y, v * t * R * edge * .55);
    c.set(t > .8 ? '#e6cb9a' : fbm(u * t * 9 + seed, v * t * 9 + 7) > .6 ? '#8d8578' : '#4d6b45').multiplyScalar(.85 + fbm(u * t * 30, v * t * 30 + seed) * .35); col.push(c.r, c.g, c.b);
    if (i < n && j < seg) { const p = i * (seg + 1) + j; idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1); }
  }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(rings, 3)); m.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); m.setIndex(idx); m.computeVertexNormals();
  const o = new THREE.Mesh(m, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, flatShading: true })); o.position.set(x, 0, z); return o;
}
