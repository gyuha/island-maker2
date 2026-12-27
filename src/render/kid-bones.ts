// 주인공의 뼈. scripts/motions.mjs도 이 표를 읽어 동작을 옮긴다
export const HAIR = 8;
/** 이름, 부모, 관절 위치 */
export const BONES: [string, string, number, number, number][] = [
  ['hips', '', 0, .66, 0], ['spine', 'hips', 0, .80, 0], ['chest', 'spine', 0, .93, 0], ['neck', 'chest', 0, 1.08, 0], ['head', 'neck', 0, 1.125, 0],
  ...[-1, 1].flatMap(s => { const k = s < 0 ? 'L' : 'R'; return [['arm' + k, 'chest', s * .110, 1.012, 0], ['fore' + k, 'arm' + k, s * .154, .83, 0], ['hand' + k, 'fore' + k, s * .201, .645, .004],
    ['thigh' + k, 'hips', s * .068, .62, 0], ['shin' + k, 'thigh' + k, s * .075, .37, 0], ['foot' + k, 'shin' + k, s * .080, .09, -.004], ['toe' + k, 'foot' + k, s * .088, .022, .070]] as [string, string, number, number, number][]; }),
  ['player', 'chest', 0, 1.05, .070], ['bag', 'chest', 0, 1.0, -.10],
  ...Array.from({ length: HAIR }, (_, i) => { const a = hairAngle(i); return [`hair${i}`, 'head', Math.sin(a) * .115, 1.262, Math.cos(a) * .12] as [string, string, number, number, number]; }),
];
export function hairAngle(i: number) { return .95 + i / (HAIR - 1) * (Math.PI * 2 - 1.9); }
