import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, lerp } from '../util';
import { parts, type Part } from './models';
import { U } from './shared';

// 걷기 모드의 주인공. 모양은 models/kid.sculta, 여기서는 뼈·툰 셰이더·얼굴·걸음·흔들림을 맡는다. 앞은 +z, 단위는 m.
const KIND: Record<string, number> = { face: 0, skin: 1, hair: 2, jersey: 3, sleeve: 4, pants: 5, rib: 6, bag: 7, dark: 8, sock: 9, strap: 10, rubber: 11, cord: 12, silver: 13 };
const HAIR = 8, HIP = .62, ANKLE = .09, THIGH = .25, SHIN = .28, BALL = .125, FOOT = { x: .080, z: -.004 };
const X = new THREE.Vector3(1, 0, 0), smooth = THREE.MathUtils.smoothstep;

/** 이름, 부모, 관절 위치 */
const BONES: [string, string, number, number, number][] = [
  ['hips', '', 0, .66, 0], ['spine', 'hips', 0, .80, 0], ['chest', 'spine', 0, .93, 0], ['neck', 'chest', 0, 1.08, 0], ['head', 'neck', 0, 1.125, 0],
  ...[-1, 1].flatMap(s => { const k = s < 0 ? 'L' : 'R'; return [['arm' + k, 'chest', s * .110, 1.012, 0], ['fore' + k, 'arm' + k, s * .154, .83, 0], ['hand' + k, 'fore' + k, s * .201, .645, .004],
    ['thigh' + k, 'hips', s * .068, HIP, 0], ['shin' + k, 'thigh' + k, s * .075, HIP - THIGH, 0], ['foot' + k, 'shin' + k, s * FOOT.x, ANKLE, FOOT.z]] as [string, string, number, number, number][]; }),
  ['player', 'chest', 0, 1.05, .070], ['bag', 'chest', 0, 1.0, -.10],
  ...Array.from({ length: HAIR }, (_, i) => { const a = hairAngle(i); return [`hair${i}`, 'head', Math.sin(a) * .115, 1.262, Math.cos(a) * .12] as [string, string, number, number, number]; }),
];
function hairAngle(i: number) { return .95 + i / (HAIR - 1) * (Math.PI * 2 - 1.9); }
const ID = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

/** 몸 위의 자리로 정하는 뼈 가중치 */
function weights(part: string, x: number, y: number, z: number): [string, number][] {
  const s = x < 0 ? 'L' : 'R', two = (a: string, b: string, t: number): [string, number][] => [[a, 1 - t], [b, t]];
  if (/^(face)$/.test(part)) return [['head', 1]];
  if (/hair|locks/.test(part)) {
    let a = Math.atan2(x, z); if (a < 0) a += Math.PI * 2; const f = clamp((a - .95) / (Math.PI * 2 - 1.9) * (HAIR - 1), 0, HAIR - 1), i = Math.min(HAIR - 2, Math.floor(f)), t = smooth(f - i, 0, 1), k = part === 'locks' ? 0 : smooth(y, 1.29, 1.14);
    const kk = 1 - smooth(y, 1.14, 1.29); return k === 0 && part === 'locks' ? [['head', 1]] : [['head', 1 - kk], [`hair${i}`, kk * (1 - t)], [`hair${i + 1}`, kk * t]];
  }
  if (part === 'neck') return two('neck', 'head', smooth(y, 1.09, 1.14));
  if (part === 'collar') return two('chest', 'neck', smooth(y, 1.05, 1.13) * .5);
  if (part === 'player') return [['player', 1]];
  if (/^cord/.test(part)) return two('chest', 'player', 1 - smooth(y, .97, 1.075));
  if (/^(bag|pocket|handle)$/.test(part)) return [['bag', 1]];
  if (/^sleeve/.test(part)) { const e = 1 - smooth(y, .79, .87), u = 1 - smooth(Math.abs(x) * -.5 + y, .925, .995); return [['chest', 1 - u], ['arm' + s, u * (1 - e)], ['fore' + s, u * e]]; }
  if (part === 'cuffs') return [['fore' + s, 1]];
  if (/^hand/.test(part)) return two('hand' + s, 'fore' + s, smooth(y, .635, .655));
  if (part === 'pants') {
    const side = smooth(x, -.025, .025), hip = 1 - smooth(y, .56, .665), knee = 1 - smooth(y, .33, .41);
    return [['hips', 1 - hip], ['thighL', hip * (1 - side) * (1 - knee)], ['thighR', hip * side * (1 - knee)], ['shin' + s, hip * knee]];
  }
  if (part === 'hems') return [['shin' + s, 1]];
  if (part === 'socks') return two('foot' + s, 'shin' + s, smooth(y, .085, .125));
  if (/^(soles|strap)/.test(part)) return [['foot' + s, 1]];
  const a = smooth(y, .72, .80), b = smooth(y, .86, .96); return [['hips', 1 - a], ['spine', a * (1 - b)], ['chest', a * b]];
}

function build(ps: Part[]) {
  return mergeGeometries(ps.map(p => {
    const g0 = p.geo.clone(); g0.deleteAttribute('normal'); const g = mergeVertices(g0, 1e-5); g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, C = new Float32Array(n * 3), K = new Float32Array(n).fill(KIND[p.mat]), I = new Uint16Array(n * 4), W = new Float32Array(n * 4), e = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      p.color.toArray(C, i * 3); const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      // 얼굴과 머리는 법선을 매끈한 달걀 쪽으로 돌려 빛이 굴곡을 따라 얼룩지지 않게 한다
      const egg = p.mat === 'face' ? .8 : p.mat === 'hair' ? .6 : 0; if (egg) { e.set(x / .10, (y - 1.24) / .16, z / .11).normalize(); v.fromBufferAttribute(N, i).lerp(e, egg).normalize(); N.setXYZ(i, v.x, v.y, v.z); }
      weights(p.name, x, y, z).filter(w => w[1] > .001).forEach(([b, w], j) => { I[i * 4 + j] = ID[b]; W[i * 4 + j] = w; });
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('kind', new THREE.BufferAttribute(K, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
    return g;
  }))!;
}

const uShut = { value: 0 }, uGaze = { value: new THREE.Vector2() }, uHigh = { value: 900 };

/** 자리(m)로 그리는 무늬와 얼굴. 선은 확대해도 또렷하다 */
const PAINT = /* glsl */`
varying vec3 vR;varying float vK;uniform float uShut;uniform vec2 uGaze;
float ink(float d){return clamp(.5-d/max(fwidth(d),1e-6),0.,1.);}
float oval(vec2 p,vec2 s){float k=length(p/s);return k<.01?-min(s.x,s.y):k*(k-1.)/length(p/(s*s));}
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
// p: 눈 가운데에서 잰 mm. x는 눈꼬리 쪽이 +
vec3 eye(vec3 c,vec2 p,float side){
  float w=p.x<0.?20.:21.5,q=clamp(abs(p.x)/w,0.,1.),arch=pow(max(1.-pow(q,2.3),0.),.62),seam=-9.+.014*p.x*p.x;
  float up=mix(19.5*arch+p.x*.06-1.,seam,uShut),lo=mix(-17.5*arch+p.x*.05-1.5,seam,uShut),open=max(max(p.y-up,lo-p.y),abs(p.x+.3)-w);
  vec2 g=vec2(p.x*side,p.y)-uGaze*vec2(4.,3.);
  vec3 b=mix(lin(vec3(.985,.985,.98)),lin(vec3(.76,.75,.80)),smoothstep(-.5,.5,p.y-(up-4.2)));
  float rim=oval(g+vec2(side*1.,.5),vec2(14.,18.));
  vec3 iris=mix(lin(vec3(.50,.31,.20)),lin(vec3(.20,.125,.10)),smoothstep(-9.,1.,g.y+.012*g.x*g.x));
  iris=mix(iris,lin(vec3(.10,.06,.055)),max(smoothstep(-2.4,-1.2,rim),ink(oval(g+vec2(side*1.,-.5),vec2(7.4,10.4)))));
  iris=mix(iris,lin(vec3(.12,.07,.06)),smoothstep(up-9.,up-4.,p.y)*.7);
  b=mix(b,iris,ink(rim));
  b=mix(b,vec3(1.),max(ink(oval(g-vec2(-4.8+side*-1.,7.),vec2(4.3,5.2))),.85*ink(length(g-vec2(5.-side,-8.5))-2.1)));
  c=mix(c,b,ink(open)*smoothstep(1.,.86,uShut));
  float thick=mix(4.6,3.,uShut)*smoothstep(-22.,-6.,p.x),lash=max(max(p.y-up-thick,up-.7-p.y),max(-20.-p.x,p.x-21.+.25*(p.y-up)));
  c=mix(c,lin(vec3(.13,.085,.08)),ink(lash));
  c=mix(c,lin(vec3(.52,.33,.27)),ink(abs(p.y-lo)-.55)*smoothstep(19.,8.,abs(p.x-1.))*.8*(1.-uShut));
  return mix(c,lin(vec3(.62,.38,.30)),ink(max(abs(p.y-up-7.5+.012*p.x*p.x)-.45,abs(p.x-2.)-13.))*.55*(1.-uShut));
}
vec3 paint(vec3 c,int k,vec3 r,vec3 toEye){
  float x=abs(r.x),out1=0.;vec3 white=vec3(.80,.80,.78),dark=c*.30;
  if(k==0&&r.z>.02){
    vec2 m=vec2(r.x,r.y-1.113)*1000.;float s=r.x<0.?-1.:1.;
    c=mix(c,lin(vec3(.97,.60,.50)),.42*smoothstep(1.,.25,length((vec2(abs(m.x),m.y)-vec2(56.,72.))/vec2(17.,10.))));
    c=mix(c,c*vec3(.86,.70,.68),ink((141.+2.2*sin(m.x*.085+.6))-m.y));
    c=eye(c,vec2(abs(m.x)-45.,m.y-101.),s);
    c=mix(c,lin(vec3(.17,.12,.11)),ink(seg(vec2(abs(m.x),m.y+.0065*(abs(m.x)-46.)*(abs(m.x)-46.)),vec2(31.,134.),vec2(62.,134.))-1.5+.03*(abs(m.x)-45.)));
    c=mix(c,lin(vec3(.60,.30,.24)),ink(max(abs(m.y-42.5-.030*m.x*m.x)-.85,abs(m.x)-12.)));
    c=mix(c,lin(vec3(.80,.48,.38)),ink(seg(m,vec2(-2.8,64.2),vec2(3.2,64.))-.8));
  }else if(k==1&&r.y>1.05)c*=vec3(.78,.58,.55);
  else if(k==2){
    float a=atan(r.x,r.z),t=abs(fract(a*4.3+.18*sin(a*9.))-.5)*2.,t2=abs(fract(a*11.+.3)-.5)*2.,y=r.y-1.332-toEye.y*.022+.010*cos(a*2.);
    float band=ink(max(y-.010-.010*t+.005*t2,-y-.006-.016*(1.-t)-.004*t2));c=mix(c,vec3(.115,.105,.125),band*step(.18,t)*.85);
    c*=mix(.62,1.,smoothstep(.0,.0025,abs(fract(a*5.+.35*sin(r.y*24.))-.5)*.11+step(1.31,r.y)));
  }else if(k==3){
    if(r.z>0.){c=mix(c,dark,ink(x-.0042)*step(.70,r.y));c=mix(c,vec3(.62,.62,.64),ink(x-.0021)*step(.68,r.y));
      c=mix(c,dark,ink(seg(vec2(x,r.y),vec2(.066,.812),vec2(.097,.752))-.0014));}
    c=mix(c,white,ink(abs(abs(r.z)-.0085)-.0036)*step(1.005,r.y)*step(.066,x));
    float rib=step(r.y,.7195);c=mix(c,c*mix(.62,1.,smoothstep(.2,.5,abs(fract(atan(r.x,r.z)*13.)-.5)*2.)),rib);c=mix(c,dark,ink(abs(r.y-.7205)-.0016));
  }else if(k==4||k==5){
    float side=k==4?x-.121-(.97-r.y)*.236:x-.085;float w=k==4?.0085:.0095;c=mix(c,white,ink(abs(abs(r.z)-w)-w*.42)*step(0.,side));
    if(k==5&&r.y>.56)c=mix(c,dark,ink(x-.0014));
    if(k==5)c=mix(c,c*.62,max(ink(seg(vec2(x,r.y),vec2(.030,.385),vec2(.070,.362))-.0018),ink(seg(vec2(x,r.y),vec2(.034,.352),vec2(.058,.343))-.0014))*step(0.,r.z));
  }else if(k==6){vec2 o=r.y>.4?vec2(x-.19,r.z):vec2(x-.08,r.z);c*=mix(.62,1.,smoothstep(.2,.5,abs(fract(atan(o.x,o.y)*4.4)-.5)*2.));}
  else if(k==7&&r.z<-.10){c=mix(c,dark,ink(abs(r.z+.176)-.0016)*step(r.z,-.1)*step(-.187,r.z));c=mix(c,dark,ink(max(abs(r.y-.818)-.0018,max(x-.072,r.z+.19))));c=mix(c,vec3(.75,.7,.55),ink(max(abs(r.y-.808)-.009,max(abs(r.x-.055)-.0025,r.z+.2))));}
  else if(k==9)c=mix(c,c*.80,ink(abs(r.y-.166)-.0012));
  else if(k==10)c=mix(c,white,ink(abs(mod(r.z+.004+x*.12,.0225)-.01125)-.0042));
  else if(k==13&&r.z>.131){c=mix(c,vec3(.05,.07,.08),ink(max(x-.0145,abs(r.y-.8255)-.0095)));c=mix(c,vec3(.20,.55,.50),ink(max(abs(r.x+.002)-.009,abs(abs(r.y-.8255)-.0032)-.0011)));c=mix(c,c*.45,ink(abs(length(vec2(r.x,r.y-.799))-.0085)-.0011));}
  return c;
}`;

const LIGHT = /* glsl */`
  vec3 outgoingLight;{int k=int(vK+.5);vec3 base=diffuseColor.rgb,key=directionalLights[0].direction,view=normalize(vViewPosition);
    bool skin=k<2,hair=k==2,gear=k==7||k==8||k>=11;float fall=1.;
    #if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
    fall=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
    #endif
    float turned=dot(normal,key)*.5+.5+(k==0?.20:skin?.06:hair?.08:.05);
    float lit=smoothstep(.485,.53,turned)*mix(1.,smoothstep(.15,.85,fall),.95);
    float lum=dot(base,vec3(.2126,.7152,.0722));vec3 tint=skin?vec3(.90,.76,.73):hair?vec3(.60,.60,.74):gear?vec3(.54,.50,.62):mix(vec3(.66,.65,.82),vec3(.52,.53,.68),smoothstep(.30,.10,lum));
    vec3 sky=.5*(ambientLightColor+hemisphereLights[0].skyColor*.6+hemisphereLights[0].groundColor*.4)*RECIPROCAL_PI*(skin?4.4:3.4),sun=directionalLights[0].color*RECIPROCAL_PI;sun=mix(sun,vec3(dot(sun,vec3(.35,.5,.15))),skin?.45:.25);
    vec3 day=sky+sun*.56,dim=sky+sun*mix(skin?.30:.17,.34,fall);
    outgoingLight=base*mix(tint*dim,day,lit);
    vec3 whole=directionalLights[0].color*max(dot(normal,key),0.)*RECIPROCAL_PI*base*fall;outgoingLight+=max(reflectedLight.directDiffuse-whole,vec3(0.))*.8;
    if(k!=0){float edge=smoothstep(.62,.80,1.-max(dot(normal,view),0.));outgoingLight+=(base*.35+.012)*edge*mix(sky,day,lit)*(hair?.5:1.);}
    if(gear)outgoingLight+=(base*.7+.03)*smoothstep(.90,.95,dot(normal,normalize(view+key)))*(.3+.7*lit)*day*.7;
  }`;

function materials() {
  const toon = new THREE.MeshLambertMaterial({ vertexColors: true });
  toon.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uShut, uGaze, uSunW: U.uSunDir, uMoonW: U.uMoonDir, uNight: U.uNight });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;varying vec3 vR;varying vec3 vEye;varying float vK;uniform vec3 uSunW,uMoonW;uniform float uNight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;vK=kind;')
      // 자기 그림자는 쓰지 않는다: 빛 쪽으로 옮긴 자리에서 그림자를 읽어 둘레 물체의 그늘만 받는다
      .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
        #if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
        vDirectionalShadowCoord[0]+=directionalShadowMatrix[0]*vec4((uNight>.5?uMoonW:uSunW)*.75,0.);
        #endif
        vEye=normalize(cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye;' + PAINT)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=paint(diffuseColor.rgb,int(vK+.5),vR,normalize(vEye));')
      .replace(/vec3 outgoingLight = [^;]+;/, LIGHT);
  };
  const line = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  line.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uHigh });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uHigh;attribute float kind;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        mvPosition.xyz-=normalize(transformedNormal)*clamp(-mvPosition.z*2./(projectionMatrix[1][1]*uHigh)*1.6,.0004,.0055)*(kind==12.?.5:1.)*(kind==0.&&position.z>.099?smoothstep(.96,.80,normalize(modelViewMatrix[2].xyz).z):1.);gl_Position=projectionMatrix*mvPosition;
        vColor.rgb=kind<1.5?vColor.rgb*vec3(.16,.07,.06)+vec3(.030,.012,.012):vColor.rgb*.06+vec3(.004,.0045,.0085);`);
  };
  return [toon, line] as const;
}

/** 관절 하나짜리 용수철: 애니메이션된 몸이 있을 자리로 끌려간다 */
interface Spring { bone: THREE.Bone; at: THREE.Vector3; tip: THREE.Vector3; len: number; k: number; z: number; max: number; pos: THREE.Vector3; vel: THREE.Vector3; goal: THREE.Vector3; out: THREE.Vector3 | null }

export interface Move { x: number; y: number; z: number; face: number }

export class Kid {
  root = new THREE.Group();
  private b: Record<string, THREE.Bone> = {}; private springs: Spring[] = []; private ph = 0; private go = 0; private fast = 0; private t = 0; private last: Move | null = null; private blink = 1.5; private look = 0;
  constructor() {
    const bones = BONES.map(([n, p, x, y, z]) => { const b = this.b[n] = new THREE.Bone(), q = BONES[ID[p]]; b.name = n; b.position.set(x - (q?.[2] ?? 0), y - (q?.[3] ?? 0), z - (q?.[4] ?? 0)); if (p) this.b[p].add(b); return b; });
    this.root.add(bones[0]); this.root.updateMatrixWorld(true);
    const geo = build(parts('kid')), skel = new THREE.Skeleton(bones);
    for (const [i, m] of materials().entries()) { const me = new THREE.SkinnedMesh(geo, m); me.bind(skel, new THREE.Matrix4()); me.frustumCulled = false; me.castShadow = me.receiveShadow = !i; if (i) me.onBeforeRender = r => { uHigh.value = r.getDrawingBufferSize(new THREE.Vector2()).y; }; this.root.add(me); }
    const add = (n: string, tip: [number, number, number], k: number, z: number, max: number, out: THREE.Vector3 | null = null) => { const v = new THREE.Vector3(...tip); this.springs.push({ bone: this.b[n], at: this.b[n].position.clone(), tip: v.clone().normalize(), len: v.length(), k, z, max, pos: new THREE.Vector3(), vel: new THREE.Vector3(), goal: new THREE.Vector3(), out }); };
    for (let i = 0; i < HAIR; i++) { const a = hairAngle(i); add(`hair${i}`, [0, -.13, 0], 17, .5, .42, new THREE.Vector3(Math.sin(a), 0, Math.cos(a))); }
    add('player', [0, -.238, .057], 9, .22, .5, new THREE.Vector3(0, 0, 1)); add('bag', [0, -.16, -.05], 26, .35, .10, new THREE.Vector3(0, 0, -1));
  }

  /** 한쪽 발: 딛는 동안은 땅과 똑같은 거리만큼 뒤로 가고, 나머지 동안 앞으로 되돌아온다 */
  private foot(ph: number, stride: number, D: number, lift: number) {
    const reach = stride * D / 2, off = .5, roll = (s: number) => off * smooth(s, .55, 1.05);
    const on = (s: number) => { const p = roll(s); return { z: lerp(reach, -reach, s) + BALL + ANKLE * Math.sin(p) - BALL * Math.cos(p), y: ANKLE * Math.cos(p) + BALL * Math.sin(p), p }; };
    if (ph < D) return on(ph / D);
    const u = (ph - D) / (1 - D), a = on(1), b = on(0), m = -stride * (1 - D) * .42, h = u * u * (3 - 2 * u);
    return { z: lerp(a.z, b.z, h) + (u * (1 - u) * (1 - u) - u * u * (1 - u)) * m, y: lerp(a.y, b.y, h) + lift * Math.sin(Math.PI * Math.pow(u, .85)) ** 1.4, p: a.p * (1 - h) + .55 * Math.sin(Math.PI * u) * (1 - u) - .12 * Math.sin(Math.PI * u) * u };
  }

  update(dt: number, m: Move) {
    const b = this.b, l = this.last ?? m, moved = Math.hypot(m.x - l.x, m.z - l.z), d = moved > 1 ? 0 : moved, v = dt > 0 ? d / dt : 0; this.last = { ...m }; this.t += dt; const t = this.t;
    this.go = THREE.MathUtils.damp(this.go, clamp(v / 1.8, 0, 1), 14, dt); if (v > .5) this.fast = THREE.MathUtils.damp(this.fast, clamp((v - 2.7) / 2.16, 0, 1), 8, dt);
    const g = this.go, f = this.fast, stride = lerp(1.62, 2.40, f), D = lerp(.26, .175, f), lift = lerp(.13, .22, f); this.ph = (this.ph + d / stride) % 1; const ph = this.ph;
    const c1 = Math.cos((ph - D / 2) * Math.PI * 2), c2 = Math.cos((ph - D / 2) * Math.PI * 4), idle = 1 - g, breath = Math.sin(t * 1.9), sway = Math.sin(t * .62);
    this.root.position.set(m.x, m.y, m.z); this.root.rotation.y = m.face;
    const drop = g * (.052 + lerp(.020, .028, f) * c2) + idle * (.004 + .002 * breath);
    b.hips.position.set(idle * sway * .010, .66 - drop, 0); b.hips.rotation.set(0, g * c1 * .13, idle * sway * .025 + g * c1 * -.03);
    b.spine.rotation.set(g * lerp(.07, .16, f), g * -c1 * .11, idle * -sway * .022 + g * c1 * .02); b.chest.rotation.set(idle * (.012 * breath - .01) + g * lerp(.05, .10, f), g * -c1 * .16, idle * -sway * .012 + g * c1 * .015);
    this.look = THREE.MathUtils.damp(this.look, g > .2 ? 0 : Math.sin(t * .37) > .55 ? .42 : Math.sin(t * .37 + 2.2) > .7 ? -.38 : 0, 3.2, dt);
    b.neck.rotation.set(g * lerp(-.05, -.11, f), g * c1 * .07 + this.look * .35, 0); b.head.rotation.set(g * (lerp(-.05, -.12, f) + .025 * c2) + idle * (.015 * Math.sin(t * 1.9 - .8) + .02), g * c1 * .06 + this.look * .65, this.look * .12 + idle * sway * .02);
    [-1, 1].forEach(s => {
      const k = s < 0 ? 'L' : 'R', q = this.foot((ph + (s < 0 ? 0 : .5)) % 1, stride, D, lift), z = lerp(s * -.012, q.z, g), y = lerp(ANKLE, q.y, g), p = q.p * g;
      const j = new THREE.Vector3(s * .068, HIP - .66, 0).applyEuler(b.hips.rotation).add(b.hips.position), dz = z - j.z, dy = j.y - y, L = clamp(Math.hypot(dz, dy), .16, THIGH + SHIN - .0008), a = Math.atan2(dz, dy), h = Math.acos(clamp((THIGH * THIGH + L * L - SHIN * SHIN) / (2 * THIGH * L), -1, 1)), kn = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - L * L) / (2 * THIGH * SHIN), -1, 1));
      b['thigh' + k].quaternion.setFromAxisAngle(X, -(a + h)).premultiply(b.hips.quaternion.clone().invert()); b['shin' + k].rotation.x = kn; b['foot' + k].rotation.x = p + a + h - kn;
      // 팔은 같은 쪽 다리와 반대로, 팔꿈치는 조금 늦게
      const sw = Math.cos((ph - D / 2 + (s < 0 ? 0 : .5) - .03) * Math.PI * 2), w = -sw * lerp(.44, .80, f);
      b['arm' + k].rotation.set(g * (w + .12) + idle * (.03 * breath * .5 + .02), g * -s * .15, s * (g * .02 - idle * .015)); b['fore' + k].rotation.set(-(g * (lerp(1.22, 1.5, f) - .28 * w) + idle * .20), g * -s * .35, 0); b['hand' + k].rotation.set(-.08 * idle, 0, s * -.05);
    });
    this.root.updateMatrixWorld(true); this.swing(dt); this.face(dt);
  }

  private swing(dt: number) {
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n, w = new THREE.Vector3(), piv = new THREE.Vector3(), a = new THREE.Vector3(), gv = new THREE.Vector3(), im = new THREE.Matrix4(), t = this.t, wind = Math.sin(t * 1.3) * Math.sin(t * .71 + 1) * .5 + .25;
    for (const s of this.springs) {
      const M = s.bone.parent!.matrixWorld; piv.copy(s.at).applyMatrix4(M); w.copy(s.tip).multiplyScalar(s.len).add(s.at).applyMatrix4(M);
      if (s.goal.lengthSq() === 0 || s.goal.distanceTo(w) > 1) { s.pos.copy(w); s.vel.set(0, 0, 0); s.goal.copy(w); }
      gv.copy(w).sub(s.goal).divideScalar(dt || 1); s.goal.copy(w);
      for (let i = 0; i < n; i++) { a.copy(w).sub(s.pos).multiplyScalar(s.k * s.k).addScaledVector(s.vel, -2 * s.z * s.k).addScaledVector(gv, 2 * s.z * s.k * .82); a.x += wind * 1.6; a.z += wind * .9; s.vel.addScaledVector(a, h); s.pos.addScaledVector(s.vel, h); }
      im.copy(M).invert(); a.copy(s.pos).applyMatrix4(im).sub(s.at).normalize(); if (s.out) { const o = a.dot(s.out) - s.tip.dot(s.out); if (o < -.03) a.addScaledVector(s.out, -.03 - o).normalize(); }
      const ang = a.angleTo(s.tip); if (ang > 1e-4) a.sub(s.tip).multiplyScalar(Math.min(1, s.max * Math.tanh(ang / s.max) / ang)).add(s.tip).normalize();
      s.bone.quaternion.setFromUnitVectors(s.tip, a); s.pos.copy(a).multiplyScalar(s.len).add(s.at).applyMatrix4(M);
    }
    this.root.updateMatrixWorld(true);
  }

  /** 감는 데 .075초, 감은 채 .10초, 뜨는 데 .18초 */
  private face(dt: number) {
    this.blink -= dt; if (this.blink < -.355) this.blink = Math.random() < .15 ? .08 : 2 + Math.random() * 2; const u = -this.blink;
    uShut.value = u < 0 ? 0 : u < .075 ? u / .075 : u < .175 ? 1 : 1 - (u - .175) / .18; uGaze.value.set(clamp(this.look * 1.6, -.6, .6), 0);
  }
}
