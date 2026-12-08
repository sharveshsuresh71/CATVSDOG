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

const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);

const errors = [];
const httpErrors = [];
page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
page.on('console', msg => {
  if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
});
page.on('response', res => {
  if (res.status() >= 400) httpErrors.push(`${res.status()} ${res.url()}`);
});

async function snap(name) {
  await page.waitForTimeout(450);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
  console.log('Captured', name);
}

await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.dataset.screen === 'title' && window.__game?.game, { timeout: 30000 });
await snap('01-title');

// Go to select -> mode -> character
await page.click('[data-act="race"]');
await page.click('[data-act="mode"][data-id="quick-race"]');
await snap('02-char-cat');

await page.click('[data-act="pick"][data-id="goldenretriever"]');
await snap('03-char-dog');

// Advance to kart select
await page.click('[data-act="next"]');
const karts = ['speed', 'monster', 'rocket', 'sports', 'legendary', 'master'];
for (let i = 0; i < karts.length; i += 1) {
  const id = karts[i];
  await page.click(`[data-act="pick"][data-id="${id}"]`);
  await snap(`04-kart-${id}`);
}

// Advance to track select
await page.click('[data-act="next"]');
await snap('05-track-select');

// Switch to sports kart + tiger and test all 6 tracks in live race
const tracks = ['pet-city', 'dog-park', 'cat-kingdom', 'candy-island', 'jungle-chaos', 'volcano-rush'];
for (let i = 0; i < tracks.length; i += 1) {
  const tr = tracks[i];
  await page.evaluate(async (trackId) => {
    const g = window.__game;
    await g.ui.actions.startRace('tiger', 'sports', trackId, 'quick-race', 'easy');
    setTimeout(() => g.game?.skipIntro(), 120);
  }, tr);
  await page.waitForFunction((trackId) => window.__game?.game?.track?.trackId === trackId && document.body.dataset.screen === 'hud', tr, { timeout: 20000 });
  await page.waitForTimeout(600);
  // Let countdown finish or skip, hold gas to move onto course
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3400);
  await page.keyboard.up('KeyW');
  await snap(`06-race-${tr}`);
}

console.log('ERRORS:', JSON.stringify(errors));
console.log('HTTP_ERRORS:', JSON.stringify(httpErrors));

await browser.close();
if (errors.length || httpErrors.length) process.exit(1);
