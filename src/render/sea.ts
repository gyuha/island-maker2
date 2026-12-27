import * as THREE from 'three';
import { SIZE } from '../world/terrain';
import { SKY_GLSL, U } from './shared';

export function makeSea(scene: THREE.Scene) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, uniforms: { ...U },
    vertexShader: 'varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: SKY_GLSL + /* glsl */`
      varying vec3 vP;uniform float uTime,uNight,uSnow;uniform vec3 uSunCol,uMoonDir;uniform sampler2D uHeight,uNoise;
      float hAt(vec2 p){vec2 q=p/${SIZE.toFixed(1)}+.5;float e=max(abs(p.x),abs(p.y))/${(SIZE / 2).toFixed(1)};return e>.99?-7.:mix(texture2D(uHeight,q).r,-7.,smoothstep(.9,.99,e));}
      vec2 wv(vec2 p,float s,vec2 v){vec2 q=p*s+v*uTime;float e=.012;float a=texture2D(uNoise,q).r;return vec2(texture2D(uNoise,q+vec2(e,0.)).r-a,texture2D(uNoise,q+vec2(0.,e)).r-a)/e;}
      void main(){
        vec2 p=vP.xz;vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;
        float far=smoothstep(60.,520.,dist);
        vec2 g=wv(p,.021,vec2(.006,.004))*.12*(1.-far*.5)+wv(p,.055,vec2(-.009,.012))*.085*(1.-far*.7)+wv(p,.19,vec2(.02,-.016))*.05*(1.-far);
        vec3 N=normalize(vec3(-g.x,1.,-g.y));
        float depth=max(-hAt(p+N.xz*.5),0.),d0=max(-hAt(p),0.);
        float day=1.-uNight*.9;
        // 얕은 옥빛에서 깊은 남색으로
        vec3 sh=vec3(.17,.60,.52),mid=vec3(.030,.38,.43),dp=vec3(.030,.17,.42);
        vec3 body=mix(sh,mid,smoothstep(.2,3.2,depth));body=mix(body,dp,smoothstep(3.6,7.2,depth)*.45+smoothstep(24.,95.,length(p))*.55);
        body*=mix(vec3(.10,.14,.26),vec3(.55)+uSunCol*.17,day);
        float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);
        vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 col=mix(body,skyBase(R),clamp(fr,0.,.5));
        vec3 L=uNight>.5?uMoonDir:uSunDir;float sp=pow(max(dot(normalize(L+V),N),0.),260.);
        col+=mix(uSunCol,vec3(.35,.45,.75),uNight)*sp*(1.1-far*.6);
        // 물결 골의 바닥 빛무늬
        float ca=texture2D(uNoise,p*.11+N.xz*.3+uTime*.01).g*texture2D(uNoise,p*.13-uTime*.012).b;col+=sh*smoothstep(.26,.42,ca)*.32*day*smoothstep(3.,.3,depth);
        // 해안 거품: 밀려오는 띠 + 레이스 무늬
        float n1=texture2D(uNoise,p*.09+uTime*.004).r,n2=texture2D(uNoise,p*.31-uTime*.007).g,n3=texture2D(uNoise,p*.75+uTime*.01).b;
        float lace=smoothstep(.09,.0,abs(n2-.5+(n3-.5)*.5));
        float sw=.5+.5*sin(uTime*.55+n1*7.);
        float edge=smoothstep(.34+.2*sw,.0,d0+(n2-.5)*.35);
        float band=smoothstep(.55,.0,abs(d0-1.0-sw*.28-(n1-.5)*1.5));
        float cap=smoothstep(.70,.8,n1*.55+n2*.45)*lace*.10*smoothstep(3.,6.,depth)*(1.-far);
        float foam=clamp(edge*(.5+.5*smoothstep(.3,.6,n3))+band*lace*1.6+band*smoothstep(.50,.60,n2)*1.0+cap,0.,1.);
        col=mix(col,(vec3(.30)+uSunCol*.21)*mix(1.,.2,uNight),foam*.93);
        float hz=1.-exp(-max(dist-90.,0.)*.0012);vec3 hc=skyBase(normalize(vec3(-V.x,.015,-V.z)));
        col=mix(col,hc,hz*.8);
        float a=mix(smoothstep(-.02,1.9,d0)*.62+.30,1.,smoothstep(1.2,4.4,d0));a=mix(a,1.,max(foam*.95,smoothstep(60.,90.,dist)));a*=smoothstep(-.03,.05,d0+edge*.08);
        gl_FragColor=vec4(col,a);
      }` });
  const s = new THREE.Mesh(new THREE.RingGeometry(0, 1400, 96, 24), m);
  s.rotation.x = -Math.PI / 2; s.renderOrder = 5; s.frustumCulled = false; scene.add(s);
  return s;
}
