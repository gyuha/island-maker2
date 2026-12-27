// models/*.sculta → public/models/*.glb. --check 는 임시 폴더에 다시 만들어 비교하고 메시 결함을 검사한다.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';

const check = process.argv.includes('--check');
const out = check ? mkdtempSync(join(tmpdir(), 'models-')) : 'public/models';
mkdirSync(out, { recursive: true });
const bad = [];
let parts = 0;
for (const f of readdirSync('models').filter(f => f.endsWith('.sculta'))) {
  const glb = join(out, basename(f, '.sculta') + '.glb');
  let r;
  try { r = execFileSync('sculta', ['eval', '--strict', '--scene', '--out', glb, join('models', f)], { encoding: 'utf8' }); }
  catch (e) { bad.push(`${f}: ${(e.stdout + e.stderr).trim().slice(0, 600)}`); continue; }
  for (const l of r.split('\n').filter(l => l.startsWith('- '))) {
    parts++;
    if (!/WT=ok NM=0 B=0/.test(l)) bad.push(`${f} ${l}`);
    if (!/^- [a-z]+\w*__\w+:/.test(l)) bad.push(`${f}: 이름 규칙 위반 ${l}`);
  }
  if (check && !readFileSync(glb).equals(readFileSync(join('public/models', basename(glb))))) bad.push(`${f}: 저장된 GLB가 소스와 다름`);
}
console.log(bad.join('\n') || `모델 부품 ${parts}개 통과`);
process.exit(bad.length ? 1 : 0);
