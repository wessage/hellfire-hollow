// Inline SVG artwork for the menus (original drawings).

let uid = 0;
const id = (p: string) => `${p}${++uid}`;

export function discIcon(size = 52): string {
  const g = id('dg'), s = id('ds');
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><defs>
  <radialGradient id="${g}" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#f3f0ff"/><stop offset=".45" stop-color="#b7acff"/><stop offset=".75" stop-color="#7b6cf0"/><stop offset="1" stop-color="#4b3cc6"/></radialGradient>
  <linearGradient id="${s}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
  <circle cx="32" cy="32" r="28" fill="url(#${g})"/><circle cx="32" cy="32" r="28" fill="none" stroke="#2e2380" stroke-width="2"/>
  <path d="M14 22a21 21 0 0 1 14-11" stroke="url(#${s})" stroke-width="5" fill="none" stroke-linecap="round"/>
  <path d="M50 42a21 21 0 0 1-14 11" stroke="url(#${s})" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>
  <circle cx="32" cy="32" r="9.5" fill="#3a2d9e" stroke="#d7d0ff" stroke-width="2"/><circle cx="32" cy="32" r="4" fill="#120b33"/></svg>`;
}

export function cardIcon(size = 52, color = '#8f8aa8'): string {
  const g = id('cg');
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><defs>
  <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient></defs>
  <path d="M16 6h26l8 8v42a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="${color}"/>
  <path d="M16 6h26l8 8v42a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="url(#${g})"/>
  <rect x="18" y="10" width="20" height="9" rx="1.5" fill="#2b2650" opacity=".55"/>
  ${[0, 1, 2, 3, 4].map(i => `<rect x="${19.5 + i * 3.6}" y="11.5" width="2.2" height="6" rx=".6" fill="#e9c24a"/>`).join('')}
  <rect x="18" y="26" width="28" height="22" rx="3" fill="#f4f2fb" opacity=".9"/>
  <rect x="21" y="30" width="16" height="3" rx="1.5" fill="#6a63a0"/><rect x="21" y="36" width="22" height="2.5" rx="1.2" fill="#a29dc8"/><rect x="21" y="41" width="12" height="2.5" rx="1.2" fill="#a29dc8"/></svg>`;
}

export function clockIcon(size = 52): string {
  const g = id('kg');
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><defs>
  <radialGradient id="${g}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cfc8f6"/></radialGradient></defs>
  <circle cx="32" cy="32" r="27" fill="#5c4ddb"/><circle cx="32" cy="32" r="22" fill="url(#${g})"/>
  ${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; const r1 = i % 3 ? 18.5 : 16.5; return `<line x1="${32 + Math.sin(a) * r1}" y1="${32 - Math.cos(a) * r1}" x2="${32 + Math.sin(a) * 20}" y2="${32 - Math.cos(a) * 20}" stroke="#4a3fa8" stroke-width="${i % 3 ? 1.4 : 2.6}" stroke-linecap="round"/>`; }).join('')}
  <line x1="32" y1="32" x2="32" y2="18" stroke="#2b2183" stroke-width="3.2" stroke-linecap="round"/><line x1="32" y1="32" x2="42" y2="36" stroke="#2b2183" stroke-width="2.6" stroke-linecap="round"/>
  <circle cx="32" cy="32" r="2.6" fill="#e2433f"/></svg>`;
}

export function optionsIcon(size = 52): string {
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
  <rect x="6" y="6" width="52" height="52" rx="14" fill="#5c4ddb"/><rect x="6" y="6" width="52" height="26" rx="14" fill="#fff" opacity=".1"/>
  ${[[18, 40], [32, 22], [46, 34]].map(([y, x]) => `<line x1="15" y1="${y}" x2="49" y2="${y}" stroke="#d9d3ff" stroke-width="3" stroke-linecap="round" opacity=".6"/><circle cx="${x}" cy="${y}" r="5.5" fill="#fff" stroke="#2b2183" stroke-width="2"/>`).join('')}</svg>`;
}

export function plusIcon(size = 44): string {
  return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="#a99dff" stroke-width="2.5" stroke-dasharray="4 4"/><path d="M24 14v20M14 24h20" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>`;
}

/** Generated cover art for programs without a banner: a pattern seeded by the name. */
export function coverArt(name: string, w = 288, h = 96): string {
  let seed = 0;
  for (const c of name) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const hue = 230 + Math.floor(rnd() * 70);
  const cubes = Array.from({ length: 9 }, () => {
    const s = 14 + rnd() * 34, x = rnd() * w, y = rnd() * h, r = rnd() * 90, o = 0.15 + rnd() * 0.45;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${s.toFixed(1)}" height="${s.toFixed(1)}" rx="${(s * 0.2).toFixed(1)}" transform="rotate(${r.toFixed(0)} ${(x + s / 2).toFixed(1)} ${(y + s / 2).toFixed(1)})" fill="hsl(${hue + rnd() * 40} 80% 75%)" opacity="${o.toFixed(2)}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 70% 42%)"/><stop offset="1" stop-color="hsl(${hue + 30} 75% 18%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/>${cubes}</svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}

/** A GameCube-style controller seen from above, buttons in their usual colours. */
export function controllerArt(highlight: string | null = null): string {
  const hl = (k: string) => highlight === k ? ' stroke="#fff" stroke-width="4"' : '';
  return `<svg class="pad" viewBox="0 0 420 270" aria-label="Controller layout">
  <defs><linearGradient id="padbody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a5ce0"/><stop offset="1" stop-color="#2f2590"/></linearGradient>
  <radialGradient id="stickg" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#f4f2fb"/><stop offset="1" stop-color="#9f9ab8"/></radialGradient>
  <radialGradient id="cg" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#ffe9a0"/><stop offset="1" stop-color="#d9a51e"/></radialGradient></defs>
  <path d="M120 40 h180 q40 0 58 30 l40 120 q12 44 -20 60 q-30 14 -52 -16 l-30 -44 h-172 l-30 44 q-22 30 -52 16 q-32 -16 -20 -60 l40 -120 q18 -30 58 -30z" fill="url(#padbody)" stroke="#1d1660" stroke-width="3"/>
  <path d="M86 44 q30 -18 70 -14 l-6 14 h-58z" fill="#bdb8d6"${hl('L')}/><text x="112" y="34" class="lbl">L</text>
  <path d="M334 44 q-30 -18 -70 -14 l6 14 h58z" fill="#bdb8d6"${hl('R')}/><text x="300" y="34" class="lbl">R</text>
  <path d="M282 46 q22 -10 44 2 l-2 8 h-40z" fill="#8f7cf0"${hl('Z')}/><text x="300" y="70" class="lbl sm">Z</text>
  <circle cx="125" cy="108" r="34" fill="#1d1660"/><circle cx="125" cy="108" r="25" fill="url(#stickg)"${hl('STICK')}/>
  <g transform="translate(166 178)"${hl('DPAD')}><rect x="-9" y="-24" width="18" height="48" rx="3" fill="#bdb8d6"/><rect x="-24" y="-9" width="48" height="18" rx="3" fill="#bdb8d6"/></g>
  <rect x="196" y="100" width="28" height="13" rx="6.5" fill="#bdb8d6"${hl('START')}/>
  <circle cx="306" cy="110" r="23" fill="#22b46c"${hl('A')}/><text x="306" y="117" class="btxt">A</text>
  <circle cx="270" cy="134" r="14" fill="#e2433f"${hl('B')}/><text x="270" y="139" class="btxt sm">B</text>
  <path d="M338 86 q14 6 12 26 q-2 18 -10 24 q-8 -6 -6 -24 q2 -14 4 -26z" fill="#dad6ea"${hl('X')}/><text x="343" y="117" class="btxt dk sm">X</text>
  <path d="M282 80 q8 -14 30 -12 q16 2 22 8 q-8 6 -22 6 q-14 0 -30 -2z" fill="#dad6ea"${hl('Y')}/><text x="307" y="80" class="btxt dk sm">Y</text>
  <circle cx="276" cy="186" r="25" fill="#1d1660"/><circle cx="276" cy="186" r="15" fill="url(#cg)"${hl('C')}/><text x="276" y="191" class="btxt dk sm">C</text>
  <style>.lbl{font:800 16px var(--font);fill:#e9e6fb}.lbl.sm{font-size:13px}.btxt{font:800 18px var(--font);fill:#fff;text-anchor:middle}.btxt.sm{font-size:13px}.btxt.dk{fill:#3c3760}</style></svg>`;
}

export const ICONS = { disc: discIcon, card: cardIcon, clock: clockIcon, options: optionsIcon };
