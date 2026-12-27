// 믹사모 동작(걷기·달리기·대기)을 주인공 뼈대로 옮겨 src/render/kid-motion.json으로 굽는다.
// 사용: node scripts/motions.mjs <Xbot.glb>   원본: three.js r188 examples/models/gltf/Xbot.glb (동작은 mixamo.com)
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BONES } from '../src/render/kid-bones.ts';

const V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), file = readFileSync(process.argv[2]);
const gltf = await new Promise((ok, no) => new GLTFLoader().parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '', ok, no));
const root = gltf.scene, src = {}, rest = {}; root.updateMatrixWorld(true);
root.traverse(o => { if (o.isSkinnedMesh) o.skeleton.bones.forEach((b, i) => { const n = b.name.replace(/^mixamorig:?/, ''); if (src[n]) return; src[n] = b; const m = o.skeleton.boneInverses[i].clone().invert().premultiply(o.bindMatrixInverse).premultiply(o.matrixWorld), p = V(), q = Q(); m.decompose(p, q, V()); rest[n] = { p, q }; }); });

// 우리 이름 → 믹사모 이름. L은 화면 정면에서 본 왼쪽(-x), 믹사모의 Right
const MAP = { hips: 'Hips', spine: 'Spine1', chest: 'Spine2', neck: 'Neck', head: 'Head' };
for (const [k, s] of [['L', 'Right'], ['R', 'Left']]) Object.assign(MAP, { ['arm' + k]: s + 'Arm', ['fore' + k]: s + 'ForeArm', ['hand' + k]: s + 'Hand', ['thigh' + k]: s + 'UpLeg', ['shin' + k]: s + 'Leg', ['foot' + k]: s + 'Foot', ['toe' + k]: s + 'ToeBase' });
const at = Object.fromEntries(BONES.map(([n, , x, y, z]) => [n, V(x, y, z)])), par = Object.fromEntries(BONES.map(b => [b[0], b[1]])), names = BONES.map(b => b[0]).filter(n => MAP[n]);
const NEXT = { armL: 'foreL', foreL: 'handL', armR: 'foreR', foreR: 'handR', thighL: 'shinL', shinL: 'footL', thighR: 'shinR', shinR: 'footR' };
// 기본 자세가 다르므로(우리는 팔을 내린 자세, 믹사모는 T자) 팔다리 방향을 먼저 맞춘다
const align = Object.fromEntries(names.map(n => { const m = NEXT[n] ?? (n.startsWith('hand') ? n : null); if (!m) return [n, Q()]; const [a, b] = n.startsWith('hand') ? ['fore' + n[4], n] : [n, m]; return [n, Q().setFromUnitVectors(at[b].clone().sub(at[a]).normalize(), rest[MAP[b]].p.clone().sub(rest[MAP[a]].p).normalize())]; }));
const len = (a, b) => at[a].distanceTo(at[b]), slen = (a, b) => rest[MAP[a]].p.distanceTo(rest[MAP[b]].p), K = (len('thighL', 'shinL') + len('shinL', 'footL')) / (slen('thighL', 'shinL') + slen('shinL', 'footL'));

function bake(name, N) {
  const clip = THREE.AnimationClip.findByName(gltf.animations, name), mixer = new THREE.AnimationMixer(root); mixer.clipAction(clip).play(); const frames = [], feet = [];
  for (let i = 0; i < N; i++) {
    mixer.setTime(clip.duration * i / N); root.updateMatrixWorld(true);
    const P = {}, D = {}; for (const n of names) { const p = V(), q = Q(); src[MAP[n]].matrixWorld.decompose(p, q, V()); P[n] = p; D[n] = q.multiply(rest[MAP[n]].q.clone().invert()).multiply(align[n]); }
    const hips = P.hips.clone().sub(rest.Hips.p).multiplyScalar(K), W = D, foot = {}; if (name === 'idle') hips.y += .005;
    for (const s of ['L', 'R']) {
      const [T, S, F] = ['thigh' + s, 'shin' + s, 'foot' + s], a = len(T, S), b = len(S, F), j = at[T].clone().sub(at.hips).applyQuaternion(W.hips).add(at.hips).add(hips);
      // 옆 간격은 바지끼리 겹치지 않고 너무 벌리지도 않게
      const goal = P[F].clone().sub(rest[MAP[F]].p).multiplyScalar(K).add(at[F]); goal.x = Math.sign(at[F].x) * Math.min(Math.max(.062, Math.abs(goal.x)), .086);
      const to = goal.clone().sub(j), l = Math.min(to.length(), a + b - .0005); to.normalize(); const pole = name === 'idle' ? V(0, 0, 1) : P[S].clone().sub(P[T]); // 대기는 발을 모았으니 무릎도 앞을 보게
      pole.addScaledVector(to, -pole.dot(to)); if (pole.length() < .004) pole.set(0, 0, 1).addScaledVector(to, -to.z); pole.normalize();
      const c = (a * a + l * l - b * b) / (2 * a * l), knee = j.clone().addScaledVector(to, a * c).addScaledVector(pole, a * Math.sqrt(Math.max(0, 1 - c * c))), end = j.clone().addScaledVector(to, l);
      for (const [n, d0, d1] of [[T, at[S].clone().sub(at[T]), knee.clone().sub(j)], [S, at[F].clone().sub(at[S]), end.sub(knee)]]) W[n].premultiply(Q().setFromUnitVectors(d0.applyQuaternion(W[n]).normalize(), d1.normalize()));
    }
    // 발바닥의 뒤꿈치·앞꿈치·발끝이 있는 곳
    for (const s of ['L', 'R']) { const [T, S, F, O] = ['thigh', 'shin', 'foot', 'toe'].map(k => k + s), seg = (a, b, w) => (b.isVector3 ? b.clone() : at[b].clone()).sub(at[a]).applyQuaternion(W[w]), x = at[F].x, f = at[T].clone().sub(at.hips).applyQuaternion(W.hips).add(at.hips).add(hips).add(seg(T, S, T)).add(seg(S, F, S)), t = f.clone().add(seg(F, O, F)); foot[s] = [f.clone().add(seg(F, V(x, 0, -.06), F)), f.clone().add(seg(F, V(x, 0, .05), F)), t.add(seg(O, V(x, 0, .13), O))]; }
    feet.push(foot); frames.push([hips.toArray(), ...names.map(n => (par[n] ? W[par[n]].clone().invert().multiply(W[n]) : W[n].clone()).toArray())]);
  }
  const mid = frames.reduce((s, f) => s + f[0][2], 0) / N; for (const f of frames) f[0][2] -= mid; // 몸이 제자리에 오게
  mixer.stopAllAction(); mixer.uncacheRoot(root); return { frames, feet, secs: clip.duration };
}
const round = f => f.map(a => a.map(v => +v.toFixed(4))), out = { bones: names, clips: {} };
for (const [k, name, N] of [['idle', 'idle', 40], ['walk', 'walk', 32], ['run', 'run', 32]]) {
  const { frames, feet, secs } = bake(name, N), clip = { secs: +secs.toFixed(3), stride: 0, frames };
  if (k !== 'idle') {
    // 땅에 닿은 점이 뒤로 가는 거리를 모아 한 바퀴 거리를 정하고, 그 속도가 일정하도록 골반을 앞뒤로 조금 옮긴다(제자리 동작에서 빠진 흔들림을 되살려 발이 미끄러지지 않게)
    const pts = feet.map(f => [...f.L, ...f.R]), low = Math.min(...pts.flat().map(p => p.y)), back = pts.map((p, i) => { const q = pts[(i + 1) % N], on = p.map((a, k) => ({ y: Math.max(a.y, q[k].y), d: a.z - q[k].z })).filter(a => a.y < low + .02 && a.d > 0).sort((a, b) => a.y - b.y)[0]; return on ? on.d : null; }), hit = back.filter(x => x !== null), step = hit.reduce((a, x) => a + x, 0) / hit.length;
    clip.stride = +(step * N).toFixed(3); let o = 0; const off = back.map(x => { const v = o; o += x === null ? 0 : x - step; return v; }), mid = off.reduce((a, x) => a + x, 0) / N; frames.forEach((f, i) => { f[0][2] += off[i] - mid; });
    // 두 동작의 박자를 맞춘다: 오른쪽(+x) 발이 가장 앞에 있는 순간을 0으로
    const i0 = feet.reduce((m, f, i) => f.R[1].z - f.L[1].z > feet[m].R[1].z - feet[m].L[1].z ? i : m, 0); clip.frames = [...frames.slice(i0), ...frames.slice(0, i0)];
  }
  const hx = frames.map(f => f[0]); console.log(k, `${secs.toFixed(2)}초`, `한 바퀴 ${clip.stride}m`, `자연 속도 ${(clip.stride / secs).toFixed(2)}m/s`, `골반 y ${Math.min(...hx.map(h => h[1])).toFixed(3)}~${Math.max(...hx.map(h => h[1])).toFixed(3)} z ${Math.min(...hx.map(h => h[2])).toFixed(3)}~${Math.max(...hx.map(h => h[2])).toFixed(3)}`, '발바닥 최저 ' + Math.min(...feet.flatMap(f => [...f.L, ...f.R].map(p => p.y))).toFixed(3));
  clip.frames = clip.frames.map(round); out.clips[k] = clip;
}
console.log('배율', K.toFixed(3)); writeFileSync('src/render/kid-motion.json', JSON.stringify(out) + '\n');
