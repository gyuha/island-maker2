// 사용: node e2e/studio.mjs [full|bust|face|turn|run|front|dash|back|hands|feet ...]   캐릭터를 e2e/out/kid-*.png로 찍는다
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const VIEWS = {
  full: [[{ yaw: 0 }, { yaw: 35 }, { yaw: 90 }, { yaw: 180 }], 420, 760, 4], bust: [[{ yaw: 0, y: 1.1, size: .62 }, { yaw: 40, y: 1.1, size: .62 }, { yaw: 90, y: 1.1, size: .62 }, { yaw: 180, y: 1.1, size: .62 }], 560, 560, 4],
  face: [[{ y: 1.21, size: .27 }, { yaw: 30, y: 1.21, size: .27 }], 900, 900, 2], turn: [range(16, i => ({ yaw: i * 22.5, y: 1.2, size: .42 })), 300, 300, 8],
  run: [range(8, i => ({ yaw: 90, speed: 1.4, secs: i ? .0805 : 2 })), 400, 560, 4], front: [range(8, i => ({ yaw: 15, speed: i < 4 ? 1.4 : 3.2, secs: i % 4 ? .16 : 2 })), 400, 560, 4],
  dash: [range(8, i => ({ yaw: 60, speed: 3.2, secs: i ? .0594 : 2 })), 400, 560, 4],
  back: [range(8, i => ({ yaw: 205, pitch: 8, speed: i < 4 ? 1.4 : 3.2, secs: i % 4 ? .16 : 2 })), 400, 560, 4],
  hands: [[{ yaw: 0, x: .2, y: .61, size: .2 }, { yaw: 90, y: .61, size: .2 }], 500, 500, 2], feet: [[{ y: .12, size: .34 }, { yaw: 60, y: .12, size: .34 }, { yaw: 90, y: .12, size: .34 }], 500, 500, 3],
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VIEWS), server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage();
page.on('pageerror', e => console.error('예외:', e.message)); page.on('console', m => { if (/error|warning/.test(m.type())) console.error(m.text().slice(0, 1500)); });
try {
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/e2e/studio.html`); await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 12000 }); mkdirSync('e2e/out', { recursive: true });
  for (const n of names) { const url = await page.evaluate(v => window.sheet(...v), VIEWS[n]); writeFileSync(`e2e/out/kid-${n}.png`, Buffer.from(url.split(',')[1], 'base64')); console.log(`e2e/out/kid-${n}.png`); }
} finally { await browser.close(); await server.close(); }
