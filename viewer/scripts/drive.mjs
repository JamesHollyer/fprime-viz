// Drives the viewer in headless Chrome for manual checks.
// usage: node scripts/drive.mjs <url> <out-dir> <scenario.mjs>
// The scenario module default-exports async ({ page, shot, zoomAt, centreOf, settle, info }) => {}.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [url, outDir, scenarioPath] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: process.env.SCHEME ?? 'light' }]);
page.on('pageerror', e => console.log('PAGE ERROR', String(e)));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) console.log('CONSOLE', m.text()); });
await page.goto(url, { waitUntil: 'networkidle0' });
await page.waitForFunction(() => window.app?.debug.graph, { timeout: 15000 });
const settle = (ms = 900) => new Promise(r => setTimeout(r, ms));
await settle();

const tools = {
  page,
  settle,
  shot: async name => { await page.screenshot({ path: `${outDir}/${name}.png` }); },
  /** Screen centre of a node, by id or label */
  centreOf: key => page.evaluate(key => {
    const { graph, layout, diagram } = window.app.debug;
    const node = [...graph.nodes.values()].find(n => n.id === key || n.label === key);
    if (!node) return null;
    const b = diagram.screenBox(layout.boxes.get(node.id));
    const r = diagram.svg.getBoundingClientRect();
    return { x: r.left + b.x + b.w / 2, y: r.top + b.y + b.h / 2, w: b.w, h: b.h };
  }, key),
  /** Wheel-zoom at a screen point; positive steps zoom in */
  zoomAt: async (p, steps) => {
    await page.mouse.move(p.x, p.y);
    for (let i = 0; i < Math.abs(steps); i++) {
      await page.mouse.wheel({ deltaY: steps > 0 ? -120 : 120 });
      await settle(60);
    }
    await settle(900);
  },
  info: () => page.evaluate(() => {
    const { graph, state, diagram } = window.app.debug;
    const nodes = [...graph.nodes.values()];
    return {
      k: +diagram.transform.k.toFixed(2),
      open: nodes.filter(n => n.kind === 'group' && !n.collapsed && n.depth > 0).map(n => `${n.label}:${n.level}`),
      instances: nodes.filter(n => n.kind === 'instance').length,
      edges: graph.edges.length,
      status: document.getElementById('status').textContent,
    };
  }),
};
const scenario = (await import(pathToFileURL(scenarioPath).href)).default;
await scenario(tools);
await browser.close();
