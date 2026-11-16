// Takes screenshots of the viewer in headless Chrome.
// usage: node scripts/shots.mjs <out-dir> <name>=<url> ...
// A name ending in "!" keeps the page open and runs the zoom walk-through instead.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const [outDir, ...targets] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--window-size=1600,1000'],
});
const settle = ms => new Promise(r => setTimeout(r, ms));
for (const target of targets) {
  const [name, url] = [target.slice(0, target.indexOf('=')), target.slice(target.indexOf('=') + 1)];
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.app?.debug.graph, { timeout: 15000 }).catch(() => errors.push('app did not start'));
  await settle(1200);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  if (errors.length) console.log(`${name}: ERRORS\n  ${errors.join('\n  ')}`);
  else console.log(`${name}: ok`);
  await page.close();
}
await browser.close();
