import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT = '.tmp-shots';
fs.mkdirSync(OUT, { recursive: true });

const EXEC_PATH = '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({
  headless: true,
  executablePath: EXEC_PATH,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const errors = [];
const httpErrors = [];

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('response', res => {
    if (res.status() >= 400) httpErrors.push(`${res.status()} ${res.url()}`);
  });

  async function snap(name) {
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.waitForTimeout(350);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
    console.log('Captured', name);
  }

  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.dataset.screen === 'title' && window.__game?.game, { timeout: 30000 });
  await snap('01-title');

  await page.click('[data-act="race"]');
  await page.click('[data-act="mode"][data-id="quick-race"]');
  await snap('02-char-cat');

  await page.click('[data-act="pick"][data-id="goldenretriever"]');
  await snap('03-char-dog');

  await page.click('[data-act="next"]');
  const karts = ['speed', 'monster', 'rocket', 'sports', 'legendary', 'master'];
  for (const id of karts) {
    await page.click(`[data-act="pick"][data-id="${id}"]`);
    await snap(`04-kart-${id}`);
  }

  await page.click('[data-act="next"]');
  await snap('05-track-select');
} finally {
  await browser.close();
}

console.log('ERRORS:', JSON.stringify(errors));
console.log('HTTP_ERRORS:', JSON.stringify(httpErrors));
if (errors.length || httpErrors.length) process.exit(1);
