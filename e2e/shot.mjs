// 사용: node e2e/shot.mjs <이름> [title] [--js "식"]   화면 확인용 촬영
import { open } from './lib.mjs';
const [name = 'shot', ...rest] = process.argv.slice(2), js = rest.includes('--js') ? rest[rest.indexOf('--js') + 1] : '';
const g = await open({ url: process.env.URL, start: !rest.includes('title') }).catch(e => { console.error(e.message); process.exit(1); });
if (js) console.log(JSON.stringify(await g.page.evaluate(js)));
await g.page.waitForTimeout(1800); await g.page.screenshot({ path: `e2e/out/${name}.png` });
console.log(JSON.stringify(await g.page.evaluate(() => window.__game.stats)), g.errors.slice(0, 8).join('\n')); await g.close();
