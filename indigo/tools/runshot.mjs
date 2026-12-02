// Build a C test program and run it inside the browser build, then take a screenshot.
// usage: node tools/runshot.mjs tests/gx/basic.c out-name [wait-ms]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildPPC } from './ppc.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [src, name = 'run', wait = '3000'] = process.argv.slice(2);
const id = path.basename(src).replace(/\.c$/, '');
const { dol } = buildPPC(id, [path.resolve(src)], path.join(ROOT, 'build/tests'), { sdk: ['gx.c'] });
const bytes = fs.readFileSync(dol).toString('base64');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
const logs = [];
page.on('console', (m) => { if (!/GPU stall|ScriptProcessor/.test(m.text())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto('file://' + path.join(ROOT, 'dist/index.html'));
await page.evaluate((b64) => {
  const app = window.indigo;
  app.settings.skipIntro = true;
  app.powerOn();
  const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
  setTimeout(() => app.game.startProgram({ id: 'test', name: 'test', maker: '', kind: 'dol', size: u.length, added: 0, lastPlayed: 0, bytes: u }), 600);
}, bytes);
await page.waitForTimeout(+wait);
await page.screenshot({ path: path.join(ROOT, 'build', name + '.png') });
const info = await page.evaluate(() => { const s = window.indigo.game.session; return { stats: s.stats, log: s.logLines.slice(-25), gx: s.sys.gp.cmd.stats, r: s.sys.gp.cmd.backend.stats }; });
console.log(JSON.stringify(info, null, 1));
for (const l of logs.slice(0, 30)) console.log(l);
await browser.close();
