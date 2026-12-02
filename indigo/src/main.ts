// Entry point: start the console shell.
import { App } from './ui/app';

function boot(): void {
  try {
    const app = new App();
    (window as any).indigo = app;
  } catch (e) {
    document.body.innerHTML = `<div style="padding:32px;font:16px/1.5 system-ui;color:#f3f0ff;background:#0c0726;height:100%">
      <h1 style="margin:0 0 12px">Indigo can't start</h1><p>${String((e as Error).message ?? e).replace(/</g, '&lt;')}</p>
      <p>Indigo needs a browser with WebGL 2 (current Chrome, Edge, Firefox or Safari).</p></div>`;
    console.error(e);
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
