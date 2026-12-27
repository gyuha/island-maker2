// 빌드된 게임을 실제 Chrome(하드웨어 GPU)으로 연다
import { chromium } from 'playwright-core';
import { preview } from 'vite';
export const W = 1600, H = 900;
export async function open({ url, start = true } = {}) {
  const server = url ? null : await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  const at = url ?? `http://127.0.0.1:${server.httpServer.address().port}/`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } }), errors = [];
  page.on('pageerror', e => errors.push('예외: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('콘솔: ' + m.text()); });
  page.on('requestfailed', r => errors.push('요청 실패: ' + r.url()));
  const ready = () => page.waitForFunction(() => window.__game && document.body.classList.contains('ready'), null, { timeout: 40000 });
  await page.goto(at); await ready();
  if (start) await page.locator('#title').click();
  return { page, errors, ready, close: async () => { await browser.close(); await server?.close(); } };
}
