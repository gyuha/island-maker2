import * as THREE from 'three';
import { patch } from './materials';

const NAMES = ['행복슈퍼', '별나라 PC방', '메아리 노래방', '으뜸비디오', '꼬꼬 치킨호프', '새싹문방구', '정미용실', '백조세탁소', '엄마손 분식', '우리약국', '한빛속셈학원', '대박부동산', '무지개사진관', '은하수다방', '승리당구장', '바다횟집', '왕대포집', '또와식당', '용궁반점', '피아노교습소', '신발나라', '형제철물', '만화천국', '솔밭목욕탕'];
const LOOK: [string, string, string][] = [['#d8301f', '#ffffff', '#ffe14a'], ['#1c4fa8', '#ffffff', '#ffe14a'], ['#f6cf23', '#c4211a', '#1b3f94'], ['#ffffff', '#d2261c', '#1c4fa8'], ['#1d7a4a', '#ffffff', '#ffe14a'], ['#f3f0e4', '#1c4fa8', '#d2261c'], ['#f08a1e', '#ffffff', '#5a1c10'], ['#5b2c86', '#ffe14a', '#ffffff']];
const S = 2048, W = 512, H = 128;
let mat: THREE.MeshStandardMaterial;

/** 간판 아틀라스: 위 6줄은 가로 간판 24개, 아래는 세로 간판 16개와 동 번호 */
export function signMaterial() {
  if (mat) return mat;
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (t: string, font: string, size: number, w: number) => { do g.font = `${size}px ${font}`; while (g.measureText(t).width > w && (size -= 3) > 10); };
  NAMES.forEach((t, i) => {
    const x = i % 4 * W, y = Math.floor(i / 4) * H, [bg, fg, ac] = LOOK[(i * 5) % LOOK.length];
    g.fillStyle = bg; g.fillRect(x, y, W, H); g.fillStyle = ac; g.fillRect(x, y + H - 26, W, 26); g.fillRect(x, y, W, 7);
    g.fillStyle = fg; fit(t, i % 2 ? '"Do Hyeon"' : '"Black Han Sans"', 82, W - 36); g.fillText(t, x + W / 2, y + 56);
    g.fillStyle = bg; g.font = '21px "Do Hyeon"'; g.fillText(`☎ 555-${2000 + i * 37}`, x + W / 2, y + H - 12);
  });
  for (let i = 0; i < 16; i++) {
    const t = NAMES[(i * 3 + 1) % NAMES.length].replace(/\s/g, '').slice(0, 5), x = i * 128, y = 6 * H, [bg, fg, ac] = LOOK[(i * 3 + 1) % LOOK.length], n = t.length;
    g.fillStyle = bg; g.fillRect(x, y, 128, 384); g.strokeStyle = ac; g.lineWidth = 8; g.strokeRect(x + 6, y + 6, 116, 372); g.fillStyle = fg; g.font = `${Math.min(92, 340 / n)}px "Black Han Sans"`;
    [...t].forEach((q, k) => g.fillText(q, x + 64, y + 22 + (k + .5) * 340 / n));
  }
  g.fillStyle = '#fffaf0'; g.fillRect(0, 1152, S, 256); g.fillStyle = '#4a6a86'; g.font = '150px "Black Han Sans"';
  for (let i = 0; i < 9; i++) g.fillText(String(101 + i), 113 + i * 227, 1290);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  mat = patch(new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: .5, envMapIntensity: .4 }), { glow: ['#ffffff', 1.25], snow: 0 }); mat.name = 'sign';
  return mat;
}
/** [u0, v0, u1, v1] */
export function signUV(kind: 'sign' | 'signside' | 'text', i: number): [number, number, number, number] {
  const f = (x: number, y: number, w: number, h: number): [number, number, number, number] => [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S];
  if (kind === 'sign') { const k = i % NAMES.length; return f(k % 4 * W + 1, Math.floor(k / 4) * H + 1, W - 2, H - 2); }
  if (kind === 'signside') return f(i % 16 * 128 + 1, 6 * H + 1, 126, 382);
  return f(113 + i % 9 * 227 - 110, 1210, 220, 160);
}
