import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs: string, u: Record<string, unknown>) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false }));

export class Post {
  main!: THREE.WebGLRenderTarget; private ao!: THREE.WebGLRenderTarget; private half!: THREE.WebGLRenderTarget; private dof!: THREE.WebGLRenderTarget; private mip: THREE.WebGLRenderTarget[] = [];
  focus = 30; blur = 1; exposure = 1; night = 0; w = 0; h = 0;
  private pAo = pass(`uniform sampler2D tD;uniform mat4 uPI;uniform vec2 uPx;uniform float uP;
    vec3 vp(vec2 u){float d=texture2D(tD,u).r;vec4 p=uPI*vec4(vec3(u,d)*2.-1.,1.);return p.xyz/p.w;}
    // 절반 해상도의 픽셀 중심은 깊이 픽셀의 경계라, 중심으로 옮겨 읽지 않으면 행마다 다른 줄을 집어 가로줄이 생긴다
    void main(){vec2 c=(floor(vUv/uPx+.25)+.5)*uPx;vec3 p=vp(c);if(-p.z>220.){gl_FragColor=vec4(1.);return;}
      vec3 r=vp(c+vec2(uPx.x,0.))-p,l=p-vp(c-vec2(uPx.x,0.)),t=vp(c+vec2(0.,uPx.y))-p,b=p-vp(c-vec2(0.,uPx.y));
      vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
      float a=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.283,o=0.;const float R=.95;
      for(int i=0;i<14;i++){float f=(float(i)+.5)/14.;vec2 q=vec2(cos(a),sin(a))*sqrt(f)*min(R*uP/-p.z,.12);a+=2.39996;vec3 v=vp(c+q*vec2(uPx.x/uPx.y,1.))-p;float d2=dot(v,v);o+=max(0.,dot(v,n)-.03+p.z*.0006)/(d2+.06)*step(d2,R*R*2.);}
      gl_FragColor=vec4(clamp(1.-o*.115,0.,1.));}`, { tD: null, uPI: new THREE.Matrix4(), uPx: new THREE.Vector2(), uP: 1 });
  private pHalf = pass(`uniform sampler2D tC,tA,tD;uniform vec2 uPx;uniform float uN,uFr,uF,uB;
    float z(float d){return uN*uFr/(uFr-d*(uFr-uN));}
    void main(){float a=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++)a+=texture2D(tA,vUv+(vec2(i,j)-1.5)*uPx).r;a/=16.;
      vec3 c=texture2D(tC,vUv).rgb*mix(vec3(.30,.27,.34),vec3(1.),a);float d=z(texture2D(tD,vUv).r);float q=(d-uF)/d;q=sign(q)*max(0.,abs(q)-.14);
      gl_FragColor=vec4(min(c,vec3(12.)),clamp(q*(q<0.?1.05:.8),-1.,1.)*uB);}`, { tC: null, tA: null, tD: null, uPx: new THREE.Vector2(), uN: .1, uFr: 1, uF: 30, uB: 1 });
  private pDof = pass(`uniform sampler2D tH;uniform vec2 uPx;
    void main(){vec4 c=texture2D(tH,vUv);vec3 s=c.rgb;float w=1.,a=0.;float mine=abs(c.a);
      for(int i=1;i<34;i++){a+=2.39996;float r=sqrt(float(i)/33.);vec4 q=texture2D(tH,vUv+vec2(cos(a),sin(a))*r*13.*uPx);
        float k=abs(q.a);float use=q.a>c.a+.04?min(k,mine):k;float m=smoothstep(r-.12,r+.06,use);s+=mix(s/w,q.rgb,m);w+=1.;}
      gl_FragColor=vec4(s/w,mine);}`, { tH: null, uPx: new THREE.Vector2() });
  private pDown = pass(`uniform sampler2D tC;uniform vec2 uPx;uniform float uT;void main(){vec3 s=vec3(0.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture2D(tC,vUv+vec2(i,j)*uPx*1.4).rgb;s/=9.;if(uT>0.){float l=max(s.r,max(s.g,s.b));s*=smoothstep(uT,uT*2.2,l);}gl_FragColor=vec4(s,1.);}`, { tC: null, uPx: new THREE.Vector2(), uT: 0 });
  private pOut = pass(`uniform sampler2D tC,tA,tS,b0,b1,b2,b3;uniform vec2 uPx;uniform float uE,uNight,uT,uFl;
    vec3 tone(vec3 x){return clamp((x*(2.35*x+.05))/(x*(2.25*x+.62)+.12),0.,1.);}
    void main(){float a=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++)a+=texture2D(tA,vUv+(vec2(i,j)-1.5)*uPx*2.).r;a/=16.;
      vec3 c=texture2D(tC,vUv).rgb*mix(vec3(.30,.27,.34),vec3(1.),a);vec4 d=texture2D(tS,vUv);c=mix(c,d.rgb,smoothstep(.03,.16,d.a));
      vec3 bl=texture2D(b0,vUv).rgb*.3+texture2D(b1,vUv).rgb*.3+texture2D(b2,vUv).rgb*.25+texture2D(b3,vUv).rgb*.2;c+=bl*mix(.35,.9,uNight);
      c=tone(c*uE);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));
      c=mix(vec3(l),c,1.06);c=mix(c,c*vec3(1.035,1.,.955)+vec3(.012,.006,.0),1.-uNight);c=mix(c,vec3(.50,.52,.56),.035);
      vec2 q=vUv-.5;c*=1.-dot(q,q)*.34;
      c+=(fract(sin(dot(gl_FragCoord.xy+uT,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
      c=mix(c,vec3(1.,.99,.96),uFl);gl_FragColor=vec4(c,1.);}`, { tC: null, tA: null, tS: null, b0: null, b1: null, b2: null, b3: null, uPx: new THREE.Vector2(), uE: 1, uNight: 0, uT: 0, uFl: 0 });
  flash = 0;

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    [this.main, this.ao, this.half, this.dof, ...this.mip].forEach(r => r?.dispose()); this.w = w; this.h = h;
    const rt = (k: number, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w / k | 0), Math.max(1, h / k | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt(1, { samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.ao = rt(2, { type: THREE.UnsignedByteType }); this.half = rt(2); this.dof = rt(2); this.mip = [4, 8, 16, 32].map(k => rt(k));
  }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, time: number) {
    const set = (p: FullScreenQuad, o: Record<string, unknown>) => { const u = (p.material as THREE.ShaderMaterial).uniforms; for (const k in o) u[k].value = o[k]; };
    const go = (p: FullScreenQuad, t: THREE.WebGLRenderTarget | null) => { r.setRenderTarget(t); p.render(r); };
    const { w, h, main } = this, px = new THREE.Vector2(1 / w, 1 / h), px2 = new THREE.Vector2(2 / w, 2 / h);
    r.setRenderTarget(main); r.clear(); r.render(scene, cam);
    set(this.pAo, { tD: main.depthTexture, uPI: cam.projectionMatrixInverse, uPx: px, uP: cam.projectionMatrix.elements[5] * .5 }); go(this.pAo, this.ao);
    set(this.pHalf, { tC: main.texture, tA: this.ao.texture, tD: main.depthTexture, uPx: px2, uN: cam.near, uFr: cam.far, uF: this.focus, uB: this.blur }); go(this.pHalf, this.half);
    set(this.pDof, { tH: this.half.texture, uPx: px2 }); go(this.pDof, this.dof);
    this.mip.forEach((m, i) => { const s = i ? this.mip[i - 1] : this.half; set(this.pDown, { tC: s.texture, uPx: new THREE.Vector2(1 / s.width, 1 / s.height), uT: i ? 0 : 1.15 }); go(this.pDown, m); });
    set(this.pOut, { tC: main.texture, tA: this.ao.texture, tS: this.dof.texture, b0: this.mip[0].texture, b1: this.mip[1].texture, b2: this.mip[2].texture, b3: this.mip[3].texture, uPx: px, uE: this.exposure, uNight: this.night, uT: time % 7, uFl: this.flash }); go(this.pOut, null);
  }
}
