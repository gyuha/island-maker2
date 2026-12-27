import * as THREE from 'three';
import { U } from './shared';

const loader = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>();
export const texReady: Promise<unknown>[] = [];
export function tex(name: string, srgb = true) {
  let t = cache.get(name);
  if (!t) {
    let ok!: () => void; texReady.push(new Promise<void>(r => ok = r));
    t = loader.load(`textures/${name}.png`, () => ok(), undefined, () => { console.error('텍스처 없음', name); ok(); });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    cache.set(name, t);
  }
  return t;
}

/** 재질 이름 → [텍스처, 한 장이 덮는 미터] */
const TEX: Record<string, [string, number]> = {
  brick: ['brick', 1.7], tile: ['tile', 1.5], stucco: ['stucco', 2.6], concrete: ['concrete', 3], trim: ['granite', 1.6], urethane: ['urethane', 3], giwa: ['giwa', 2.1], slate: ['slate', 2],
  block: ['block', 2.2], stonewall: ['stonewall', 1.8], wood: ['wood', 1.4], bark: ['bark', 1], dirt: ['dirt', 1.6], rock: ['rock', 2.4], rail: ['stucco', 2.2],
};
/** 밤에 켜지는 재질의 빛 색과 세기 */
const GLOW: Record<string, [string, number]> = { glasslit: ['#ff9c3c', 1.5], shopglass: ['#ffc070', .85], bulb: ['#ffc878', 4.5], neon: ['#ff2a1c', 5], screen: ['#5fffe0', 2], sign: ['#ffffff', 1.0] };
export const texScale = (m: string) => TEX[m]?.[1] ?? 1;

export function patch(m: THREE.MeshStandardMaterial, o: { snow?: number; wind?: number; glow?: [string, number]; sheen?: number; leaf?: boolean; pane?: boolean } = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.uTime, uNight: U.uNight, uSnow: U.uSnow, uSunDirW: U.uSunDir, uSunColW: U.uSunCol, uGlowC: { value: new THREE.Color(o.glow?.[0] ?? '#000').multiplyScalar(o.glow?.[1] ?? 0) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;varying vec3 vWN;varying vec3 vWP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${o.wind ? `{vec3 q=transformed;
          #ifdef USE_INSTANCING
          q=(instanceMatrix*vec4(q,1.)).xyz;
          #endif
          float a=uTime*1.7+q.x*.5+q.z*.4;transformed.xz+=vec2(sin(a),cos(a*.8))*${o.wind.toFixed(3)}*max(transformed.y,0.);transformed.x+=sin(uTime*4.+q.x*5.+q.y*4.+q.z*3.)*${(o.wind * .8).toFixed(3)};}` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {mat4 im=modelMatrix;
        #ifdef USE_INSTANCING
        im=modelMatrix*instanceMatrix;
        #endif
        vWN=normalize(mat3(im)*objectNormal);vWP=(im*vec4(transformed,1.)).xyz;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight,uSnow;uniform vec3 uGlowC,uSunDirW,uSunColW;varying vec3 vWN;varying vec3 vWP;')
      .replace('#include <map_fragment>', o.leaf ? `#include <map_fragment>
{float l=dot(diffuseColor.rgb,vec3(.3,.59,.11));float r=length(vMapUv-.5)*2.;diffuseColor.a*=step(r*r*.62-.10,l);diffuseColor.rgb=mix(vec3(pow(l,1.7)*2.6+.05),diffuseColor.rgb*1.7,.2);}` : '#include <map_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${o.snow === 0 ? '' : `float sn=uSnow*smoothstep(.45,.8,vWN.y)*${(o.snow ?? 1).toFixed(2)}*step(.25,vWP.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.72,.80),sn);`}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${o.glow ? `totalEmissiveRadiance+=uGlowC*${o.pane ? 'uNight' : 'diffuseColor.rgb*(uNight+.02)'};` : ''}
        ${o.sheen ? `{vec3 v=normalize(vWP-cameraPosition);totalEmissiveRadiance+=diffuseColor.rgb*uSunColW*pow(max(dot(v,uSunDirW),0.),3.)*${o.sheen.toFixed(2)};}` : ''}`);
  };
  m.customProgramCacheKey = () => JSON.stringify(o);
  return m;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
/** 이름으로 재질을 얻는다. 색은 정점색이 맡고 재질은 공유한다. */
export function material(name: string, src?: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let m = mats.get(name);
  if (m) return m;
  const t = TEX[name], glass = /glass/.test(name);
  m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: src?.roughness ?? .85, metalness: src?.metalness ?? 0, map: t ? tex(t[0]) : null, envMapIntensity: glass ? 1.6 : .55 });
  if (t) m.roughness = name === 'giwa' ? .6 : .9;
  if (glass) { m.roughness = .12; m.metalness = .25; }
  patch(m, { glow: GLOW[name], pane: glass, snow: glass || GLOW[name] ? 0 : 1 });
  m.name = name; mats.set(name, m);
  return m;
}

/** 잎 카드 재질 */
export function leafMaterial(kind: 'leaf' | 'needle' | 'blossom') {
  const k = 'card:' + kind; let m = mats.get(k);
  if (!m) { m = patch(new THREE.MeshStandardMaterial({ map: tex(kind), vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .8, envMapIntensity: .35 }), { wind: .012, sheen: .22, snow: .75, leaf: true }); mats.set(k, m); }
  return m;
}
