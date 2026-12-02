// Drive the built app in headless Chromium and take screenshots.
// usage: node tools/shot.mjs out-prefix "action;action;..."
// actions: wait:ms  click:#sel  key:Enter  shot:name  eval:js  size:WxH
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [prefix = 'shot', script = 'wait:1000;shot:start', file = 'dist/index.html'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack ?? ''}`));
await page.goto('file://' + path.join(ROOT, file));
for (const act of script.split(';').map(s => s.trim()).filter(Boolean)) {
  const i = act.indexOf(':');
  const k = i < 0 ? act : act.slice(0, i), v = i < 0 ? '' : act.slice(i + 1);
  if (k === 'wait') await page.waitForTimeout(+v);
  else if (k === 'click') await page.click(v);
  else if (k === 'key') await page.keyboard.press(v);
  else if (k === 'down') await page.keyboard.down(v);
  else if (k === 'up') await page.keyboard.up(v);
  else if (k === 'shot') { await page.screenshot({ path: path.join(ROOT, 'build', `${prefix}-${v}.png`) }); console.log('saved', `build/${prefix}-${v}.png`); }
  else if (k === 'eval') console.log('eval:', JSON.stringify(await page.evaluate(v)));
  else if (k === 'size') { const [w, h] = v.split('x').map(Number); await page.setViewportSize({ width: w, height: h }); }
  else if (k === 'upload') { const [sel, f] = v.split('='); await page.setInputFiles(sel, f); }
}
for (const l of logs.slice(0, 40)) console.log(l);
await browser.close();
