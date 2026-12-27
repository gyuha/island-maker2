// 캐릭터 촬영실: 창을 띄우지 않고 정해진 구도로 한 장에 여러 칸을 찍는다 (node e2e/studio.mjs)
import * as THREE from 'three';
import { Kid } from '../src/render/kid';
import { loadModels } from '../src/render/models';
import { Post } from '../src/render/post';
import { U } from '../src/render/shared';
await loadModels(['kid']);
const canvas = document.querySelector<HTMLCanvasElement>('#gl')!, r = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true }), scene = new THREE.Scene(), post = new Post();
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; scene.background = new THREE.Color(.30, .33, .33);
const sun = new THREE.DirectionalLight(new THREE.Color(8.6 / 8.6, 5.7 / 8.6, 3.2 / 8.6), 8.6), hemi = new THREE.HemisphereLight(new THREE.Color(.74, .84, 1.16), new THREE.Color(.5, .42, .32), 1.5);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); sun.shadow.normalBias = .035; sun.shadow.bias = -.0004; scene.add(sun, sun.target, hemi);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7d8f6c' })); floor.receiveShadow = true; scene.add(floor);
const kid = new Kid(); scene.add(kid.root); const cam = new THREE.PerspectiveCamera(8, 1, .1, 200);
export interface Cell { yaw?: number; pitch?: number; y?: number; size?: number; speed?: number; secs?: number; sun?: number; x?: number }
/** 칸마다 상태를 처음부터 되풀이해 같은 결과를 얻는다 */
(window as any).sheet = (cells: Cell[], w: number, h: number, cols: number) => {
  const rows = Math.ceil(cells.length / cols), out = document.createElement('canvas'); out.width = w * cols; out.height = h * rows; const g = out.getContext('2d')!; r.setSize(w, h); post.resize(w, h); post.blur = 0; post.exposure = .92;
  cells.forEach((c, i) => {
    const v = c.speed ?? 0; let z = 0; for (let t = 0; t < (c.secs ?? 1); t += 1 / 120) { z += v / 120; kid.update(1 / 120, { x: 0, y: 0, z, face: 0 }); }
    const a = (c.yaw ?? 0) * Math.PI / 180, p = (c.pitch ?? 0) * Math.PI / 180, size = c.size ?? 1.6, dist = size / 2 / Math.tan(cam.fov * Math.PI / 360), at = new THREE.Vector3(c.x ?? 0, c.y ?? .72, z), s = (c.sun ?? 40) * Math.PI / 180;
    U.uSunDir.value.set(Math.sin(a + s) * .75, .66, Math.cos(a + s) * .75).normalize(); sun.target.position.set(0, .7, z); sun.position.copy(sun.target.position).addScaledVector(U.uSunDir.value, 20); floor.position.z = z;
    cam.aspect = w / h; cam.near = dist * .5; cam.far = dist * 2; cam.position.set(Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)).multiplyScalar(dist).add(at); cam.lookAt(at); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); post.focus = dist;
    post.render(r, scene, cam, 0); g.drawImage(canvas, i % cols * w, Math.floor(i / cols) * h);
  });
  return out.toDataURL('image/png');
};
(window as any).kid = kid; (window as any).THREE = THREE; document.body.classList.add('ready');
