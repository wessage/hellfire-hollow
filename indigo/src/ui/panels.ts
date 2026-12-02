// The four screens behind the cube menu: Start Game (library), Memory Card, Clock and Options.
import type { App, Panel } from './app';
import { $, esc, hint } from './app';
import type { MenuEvent, Control } from './input';
import { CONTROL_LABELS, DEFAULT_KEYS } from './input';
import { storage, LibraryEntry } from './storage';
import { discIcon, cardIcon, clockIcon, optionsIcon, plusIcon, coverArt, controllerArt } from './icons';
import { openDisc, readDiscInfo } from '../emu/boot/disc';
import { parseExecutable } from '../emu/boot/loader';
import { MemoryCardImage, SaveFile } from '../emu/hw/memcardfs';
import { canSaveFiles, saveFile, isZip, unzip } from './files';

const fmtSize = (n: number) => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

function rgbaToDataUrl(rgba: Uint8Array, w: number, h: number): string {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  img.data.set(rgba);
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

function head(icon: string, title: string, lede: string): string {
  return `<header>${icon}<h1>${esc(title)}</h1></header><p class="lede">${lede}</p>`;
}

/** Move a selection index inside a CSS grid of `count` items. */
function gridMove(container: HTMLElement, sel: number, count: number, e: MenuEvent): number {
  const cols = getComputedStyle(container).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  if (e === 'left') return Math.max(0, sel - 1);
  if (e === 'right') return Math.min(count - 1, sel + 1);
  if (e === 'up') return sel - cols >= 0 ? sel - cols : sel;
  if (e === 'down') return sel + cols < count ? sel + cols : (Math.floor(sel / cols) < Math.floor((count - 1) / cols) ? count - 1 : sel);
  return sel;
}

// ====================================================================== Start Game

export class LibraryPanel implements Panel {
  id = 'start';
  title = 'Start Game';
  sel = 0;
  constructor(private app: App) { }

  private items(): (LibraryEntry | null)[] { return [null, ...this.app.library]; }

  open(): void {
    const items = this.items();
    const i = this.app.disc ? items.findIndex(e => e && e.id === this.app.disc!.id) : -1;
    this.sel = i > 0 ? i : (items.length > 1 ? 1 : 0);
    this.render();
  }
  close(): void { }

  hints(): string {
    const e = this.items()[this.sel];
    return (e ? hint('a', 'Play') : hint('a', 'Open file')) + hint('y', 'Open file') + (e && e.kind !== 'demo' ? hint('x', 'Remove') : '') + hint('b', 'Back');
  }

  select(id: string): void {
    const i = this.items().findIndex(e => e && e.id === id);
    if (i >= 0) { this.sel = i; this.render(); }
  }

  render(): void {
    const items = this.items();
    if (this.sel >= items.length) this.sel = items.length - 1;
    const cur = items[this.sel];
    const kindLabel = (e: LibraryEntry) => e.kind === 'disc' ? 'DISC' : e.kind === 'demo' ? 'DEMO' : e.kind.toUpperCase();
    const detail = cur
      ? `<div class="detail"><div><div class="d1">${esc(cur.name)}</div><div class="d2">${esc([cur.maker, cur.gameId, kindLabel(cur), fmtSize(cur.size)].filter(Boolean).join(' · '))}</div>${cur.description ? `<div class="d2">${esc(cur.description)}</div>` : ''}</div><button class="btn primary" id="playbtn"><i class="gb a">A</i>Play</button></div>`
      : `<div class="detail"><div><div class="d1">Open a game file</div><div class="d2">GameCube disc images (.iso, .gcm, .ciso) and homebrew programs (.dol, .elf). You can also drop a file anywhere on this page.</div></div><button class="btn primary" id="playbtn"><i class="gb a">A</i>Open</button></div>`;
    const cards = items.map((e, i) => {
      if (!e) return `<button class="card add${i === this.sel ? ' sel' : ''}" data-i="${i}">${plusIcon()}<span class="t">Open a game file</span><span class="m">.iso · .gcm · .dol · .elf</span></button>`;
      const art = e.banner ?? coverArt(e.name);
      const sub = e.kind === 'disc' && !this.app.files.has(e.id) ? 'Open the file again to play' : (e.maker || (e.kind === 'demo' ? 'Built in' : 'Homebrew'));
      return `<button class="card${i === this.sel ? ' sel' : ''}" data-i="${i}"><img class="art${e.kind === 'disc' && e.banner ? ' pix' : ''}" src="${art}" alt=""><span class="tag">${kindLabel(e)}</span><span class="meta"><span class="t">${esc(e.name)}</span><span class="m">${esc(sub)}</span></span></button>`;
    }).join('');
    $('panel').innerHTML = head(discIcon(40), 'Start Game', 'Pick a game to put in the drive. The demos are built in; add your own GameCube games and homebrew from your computer.') +
      `<div class="body">${detail}<div class="shelf" id="shelf">${cards}</div><p class="note">Indigo runs homebrew and some commercial software. Many retail games do not run yet. Use games you own; Indigo does not include or download any.</p></div>`;
    $('panel').querySelectorAll<HTMLElement>('.card').forEach((el) => {
      el.addEventListener('click', () => {
        const i = +el.dataset.i!;
        if (i === this.sel) this.activate(); else { this.sel = i; this.app.synth.move(); this.render(); }
      });
    });
    $('playbtn').addEventListener('click', () => this.activate());
    const selEl = $('panel').querySelector('.card.sel');
    selEl?.scrollIntoView({ block: 'nearest' });
    this.app.refreshHints();
  }

  onInput(e: MenuEvent): boolean {
    const items = this.items();
    if (e === 'up' || e === 'down' || e === 'left' || e === 'right') {
      const n = gridMove($('shelf'), this.sel, items.length, e);
      if (n !== this.sel) { this.sel = n; this.app.synth.move(); this.render(); }
      return true;
    }
    if (e === 'ok' || e === 'start') { this.activate(); return true; }
    if (e === 'y') { this.app.pickFile(); return true; }
    if (e === 'x') {
      const cur = items[this.sel];
      if (cur && cur.kind !== 'demo') {
        this.app.message('Remove from the list?', `${cur.name} will be removed from Indigo's list. The file on your computer is not touched.`, [
          { label: 'Remove', fn: async () => { await storage.deleteGame(cur.id); if (this.app.disc?.id === cur.id) this.app.setDisc(null); await this.app.loadLibrary(); this.render(); } },
          { label: 'Cancel' },
        ]);
      }
      return true;
    }
    return false;
  }

  activate(): void {
    const cur = this.items()[this.sel];
    if (!cur) { this.app.pickFile(); return; }
    this.play(cur);
  }

  async play(e: LibraryEntry): Promise<void> {
    this.app.setDisc(e);
    if (e.kind === 'disc') {
      const f = this.app.files.get(e.id);
      if (!f) {
        this.app.message('Insert the disc', `Browsers can't keep large game files, so open "${e.name}" again (the .iso or .gcm file) to play it.`, [
          { label: 'Open file', fn: () => this.app.pickFile() }, { label: 'Cancel' },
        ]);
        return;
      }
      e.lastPlayed = Date.now();
      storage.putGame(e);
      this.app.game.startDisc(e, f);
      return;
    }
    if (e.bytes) {
      e.lastPlayed = Date.now();
      if (e.kind !== 'demo') storage.putGame(e);
      this.app.game.startProgram(e);
    }
  }

  async addFile(f: File): Promise<LibraryEntry | null> {
    const name = f.name.replace(/\.[^.]+$/, '');
    const ext = (f.name.split('.').pop() ?? '').toLowerCase();
    if (['dol', 'elf'].includes(ext) || (f.size < 32 * 1024 * 1024 && !['iso', 'gcm', 'ciso', 'gcz', 'rvz', 'wbfs'].includes(ext))) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      let kind: 'dol' | 'elf';
      try { kind = parseExecutable(bytes).kind; } catch {
        if (f.size < 32 * 1024 * 1024 && !['dol', 'elf'].includes(ext)) throw new Error(`"${f.name}" is not a GameCube game or program.`);
        throw new Error(`"${f.name}" is not a GameCube DOL or ELF program.`);
      }
      const entry: LibraryEntry = { id: `${kind}:${name}:${f.size}`, name, maker: 'Homebrew', kind, size: f.size, added: Date.now(), lastPlayed: 0, bytes };
      await storage.putGame(entry);
      await this.app.loadLibrary();
      return entry;
    }
    const disc = await openDisc(f);
    const info = await readDiscInfo(disc);
    const entry: LibraryEntry = {
      id: `disc:${info.gameId}:${f.size}`,
      name: info.banner?.name || info.title || name,
      maker: info.banner?.maker || info.maker,
      kind: 'disc', size: f.size, added: Date.now(), lastPlayed: 0, gameId: info.gameId,
      banner: info.banner ? rgbaToDataUrl(info.banner.rgba, info.banner.width, info.banner.height) : undefined,
      description: info.banner?.description || `${info.region}${info.discNumber ? ' · disc ' + (info.discNumber + 1) : ''}`,
    };
    this.app.files.set(entry.id, f);
    await storage.putGame(entry);
    await this.app.loadLibrary();
    return entry;
  }
}

// ====================================================================== Clock

export class ClockPanel implements Panel {
  id = 'clock';
  title = 'Clock';
  private timer = 0;
  constructor(private app: App) { }
  hints(): string { return hint('b', 'Back'); }
  open(): void {
    $('panel').innerHTML = head(clockIcon(40), 'Clock', 'The console clock follows your computer\'s time. Games read it for dates, seasons and save times.') +
      `<div class="body"><div class="clock"><svg class="face" viewBox="0 0 200 200" id="face"></svg><div><div class="digital" id="dig"></div><div class="date" id="date"></div><div class="cal" id="cal"></div></div></div></div>`;
    this.draw();
    this.timer = window.setInterval(() => this.draw(), 1000);
  }
  close(): void { clearInterval(this.timer); }
  onInput(): boolean { return false; }
  private draw(): void {
    const d = new Date();
    const h = d.getHours() % 12, m = d.getMinutes(), s = d.getSeconds();
    const hand = (deg: number, len: number, w: number, col: string) => {
      const a = deg * Math.PI / 180;
      return `<line x1="100" y1="100" x2="${(100 + Math.sin(a) * len).toFixed(2)}" y2="${(100 - Math.cos(a) * len).toFixed(2)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
    };
    const ticks = Array.from({ length: 60 }, (_, i) => {
      const a = i * Math.PI / 30, big = i % 5 === 0, r1 = big ? 72 : 78;
      return `<line x1="${(100 + Math.sin(a) * r1).toFixed(2)}" y1="${(100 - Math.cos(a) * r1).toFixed(2)}" x2="${(100 + Math.sin(a) * 84).toFixed(2)}" y2="${(100 - Math.cos(a) * 84).toFixed(2)}" stroke="${big ? '#3a2d9e' : '#9a90d8'}" stroke-width="${big ? 4 : 1.5}" stroke-linecap="round"/>`;
    }).join('');
    const nums = [12, 3, 6, 9].map((n, i) => { const a = i * Math.PI / 2; return `<text x="${100 + Math.sin(a) * 58}" y="${100 - Math.cos(a) * 58 + 7}" text-anchor="middle" font-size="20" font-weight="800" fill="#2b2183" font-family="inherit">${n}</text>`; }).join('');
    $('face').innerHTML = `<defs><radialGradient id="fg" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d6cff9"/></radialGradient></defs>
      <circle cx="100" cy="100" r="97" fill="#5c4ddb"/><circle cx="100" cy="100" r="90" fill="url(#fg)"/>${ticks}${nums}
      ${hand(h * 30 + m * 0.5, 44, 7, '#2b2183')}${hand(m * 6 + s * 0.1, 66, 5, '#2b2183')}${hand(s * 6, 74, 2, '#e2433f')}
      <circle cx="100" cy="100" r="6" fill="#e2433f"/><circle cx="100" cy="100" r="2.5" fill="#fff"/>`;
    $('dig').textContent = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    $('date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const start = first.getDay();
    const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const prevDays = new Date(d.getFullYear(), d.getMonth(), 0).getDate();
    const names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }));
    let cells = names.map(n => `<b>${n}</b>`).join('');
    const total = Math.ceil((start + days) / 7) * 7;
    for (let i = 0; i < total; i++) {
      const day = i - start + 1;
      if (day < 1) cells += `<span class="out">${prevDays + day}</span>`;
      else if (day > days) cells += `<span class="out">${day - days}</span>`;
      else cells += `<span${day === d.getDate() ? ' class="today"' : ''}>${day}</span>`;
    }
    $('cal').innerHTML = cells;
  }
}

// ====================================================================== Options

interface Row { label: string; help?: string; value: () => string; change?: (dir: number) => void; act?: () => void; }

export class OptionsPanel implements Panel {
  id = 'options';
  title = 'Options';
  tab = 0;
  row = 0;
  focusTabs = false;
  private remapping: string | null = null;
  constructor(private app: App) { }

  private tabs = ['Sound', 'Screen', 'Controls', 'Emulation', 'About'];

  hints(): string {
    if (this.tabs[this.tab] === 'About') return hint('l', 'Tabs', 'L') + hint('b', 'Back');
    return hint('a', this.tabs[this.tab] === 'Controls' ? 'Change key' : 'Change') + hint('l', 'Tab', 'L') + hint('r', 'Tab', 'R') + hint('b', 'Back');
  }

  private rows(): Row[] {
    const s = this.app.settings;
    const save = () => this.app.saveSettings();
    const toggle = (k: 'stereo' | 'swapChannels' | 'menuSounds' | 'smooth' | 'showFps' | 'limitSpeed' | 'skipIntro' | 'progressive', on: string, off: string): Row['value'] => () => (s[k] ? on : off);
    const flip = (k: 'stereo' | 'swapChannels' | 'menuSounds' | 'smooth' | 'showFps' | 'limitSpeed' | 'skipIntro' | 'progressive') => () => { (s as any)[k] = !s[k]; save(); };
    const cycle = <T,>(list: T[], get: () => T, set: (v: T) => void) => (d: number) => { const i = list.indexOf(get()); set(list[(i + d + list.length) % list.length]); save(); };
    switch (this.tabs[this.tab]) {
      case 'Sound': return [
        { label: 'Volume', value: () => Math.round(s.volume * 100) + '%', change: (d) => { s.volume = Math.max(0, Math.min(1, Math.round((s.volume + d * 0.1) * 10) / 10)); save(); this.app.synth.move(); } },
        { label: 'Sound', help: 'Mono mixes both speakers together.', value: toggle('stereo', 'Stereo', 'Mono'), change: flip('stereo') },
        { label: 'Swap left and right', value: toggle('swapChannels', 'On', 'Off'), change: flip('swapChannels') },
        { label: 'Menu sounds', value: toggle('menuSounds', 'On', 'Off'), change: flip('menuSounds') },
      ];
      case 'Screen': return [
        { label: 'Picture', help: 'Smooth blends pixels when the picture is enlarged.', value: toggle('smooth', 'Smooth', 'Sharp pixels'), change: flip('smooth') },
        { label: 'Scanlines', help: 'Dark lines like an old TV.', value: () => s.scanlines === 0 ? 'Off' : s.scanlines < 0.3 ? 'Light' : 'Strong', change: cycle([0, 0.22, 0.45], () => s.scanlines, v => s.scanlines = v) },
        { label: 'Shape', value: () => ({ auto: 'TV (4:3)', '4:3': 'TV (4:3)', '16:9': 'Widescreen (16:9)', stretch: 'Fill the window' }[s.aspect]), change: cycle(['auto', '16:9', 'stretch'] as const, () => s.aspect === '4:3' ? 'auto' : s.aspect, v => s.aspect = v) },
        { label: 'Speed meter', help: 'Shows frames per second while playing.', value: toggle('showFps', 'Shown', 'Hidden'), change: flip('showFps') },
        { label: 'Touch controls', help: 'On-screen buttons for phones and tablets.', value: () => ({ auto: 'Automatic', on: 'Always', off: 'Never' }[s.touch]), change: cycle(['auto', 'on', 'off'] as const, () => s.touch, v => s.touch = v) },
      ];
      case 'Controls': {
        const controls = Object.keys(CONTROL_LABELS) as Control[];
        const keyFor = (c: Control) => Object.entries(s.keys).filter(([, v]) => v === c).map(([k]) => k.replace(/^Key/, '').replace(/^Arrow/, '').replace(/^Digit/, '').replace('Left', ' L').replace('Right', ' R')).join(', ') || '—';
        return [
          ...controls.map((c): Row => ({
            label: CONTROL_LABELS[c], value: () => this.remapping === c ? 'Press a key…' : keyFor(c),
            act: () => {
              this.remapping = c; this.render();
              this.app.input.captureNext = (code) => {
                if (code !== 'Escape' || c === 'MENU') {
                  for (const [k, v] of Object.entries(s.keys)) if (v === c) delete s.keys[k];
                  s.keys[code] = c; save();
                }
                this.remapping = null; this.render();
              };
            },
          })),
          { label: 'Reset keys to defaults', value: () => '', act: () => { s.keys = { ...DEFAULT_KEYS }; save(); this.app.toast('Keyboard keys reset'); } },
        ];
      }
      case 'Emulation': return [
        { label: 'Speed limit', help: 'Off runs games as fast as your computer can.', value: toggle('limitSpeed', 'Normal speed', 'Unlimited'), change: flip('limitSpeed') },
        { label: 'CPU engine', help: 'Recompiler is faster. Interpreter is slower but simpler.', value: () => ({ auto: 'Automatic', jit: 'Recompiler', interpreter: 'Interpreter' }[s.cpu]), change: cycle(['auto', 'jit', 'interpreter'] as const, () => s.cpu, v => s.cpu = v) },
        { label: 'Console language', help: 'Games made for Europe use this.', value: () => ['English', 'German', 'French', 'Spanish', 'Italian', 'Dutch'][s.language] ?? 'English', change: cycle([0, 1, 2, 3, 4, 5], () => s.language, v => s.language = v) },
        { label: 'Boot animation', value: toggle('skipIntro', 'Skip', 'Play'), change: flip('skipIntro') },
      ];
    }
    return [];
  }

  open(): void { this.tab = 0; this.row = 0; this.focusTabs = false; this.render(); }
  close(): void { this.app.input.captureNext = null; this.remapping = null; }

  render(): void {
    const name = this.tabs[this.tab];
    const tabs = this.tabs.map((t, i) => `<div class="tab${i === this.tab ? ' sel' : ''}" data-t="${i}">${t}</div>`).join('');
    let content = '';
    if (name === 'About') {
      content = `<div class="about"><p><b>Indigo</b> is a GameCube emulator that runs in your web browser. It recreates the console's PowerPC "Gekko" processor, its graphics chip, sound and controllers in JavaScript and WebGL.</p>
        <p><b>Controls.</b> Xbox, PlayStation and Switch controllers work automatically: A/✕ is A, B/○ is B, X/□ is X, Y/△ is Y, the right bumper is Z, the triggers are L and R, and Back/Share opens the emulator menu. On a keyboard the stick is the arrow keys and A is X (see Controls).</p>
        <p><b>Games.</b> Open a GameCube disc image (.iso, .gcm, .ciso) or a homebrew program (.dol, .elf). Homebrew and the built-in demos run well; many retail games don't run yet. No Nintendo software, BIOS or firmware is included or needed.</p>
        <p>GameCube is a trademark of Nintendo. Indigo is an independent project, not affiliated with or endorsed by Nintendo. Interface font: M PLUS Rounded 1c (SIL Open Font License).</p></div>`;
    } else {
      const rows = this.rows();
      if (this.row >= rows.length) this.row = rows.length - 1;
      const list = rows.map((r, i) => `<div class="row${i === this.row && !this.focusTabs ? ' sel' : ''}" data-r="${i}"><span class="rl">${esc(r.label)}${r.help ? `<span class="rh">${esc(r.help)}</span>` : ''}</span><span class="val">${r.change ? '<span class="arr">◀</span>' : ''}${esc(r.value())}${r.change ? '<span class="arr">▶</span>' : ''}</span></div>`).join('');
      content = name === 'Controls'
        ? `<div class="ctl"><div>${controllerArt(null)}<p class="note">Controllers connected: ${this.app.input.connectedGamepads().map(g => esc(g.id.split('(')[0].trim())).join(', ') || 'none (press a button on yours)'}</p></div><div class="rows">${list}</div></div>`
        : `<div class="rows">${list}</div>`;
    }
    $('panel').innerHTML = head(optionsIcon(40), 'Options', 'Settings are saved in this browser.') +
      `<div class="body"><div class="opts"><div class="tabs">${tabs}</div><div>${content}</div></div></div>`;
    $('panel').querySelectorAll<HTMLElement>('.tab').forEach(el => el.addEventListener('click', () => { this.tab = +el.dataset.t!; this.row = 0; this.app.synth.move(); this.render(); this.app.refreshHints(); }));
    $('panel').querySelectorAll<HTMLElement>('.row').forEach(el => el.addEventListener('click', (ev) => {
      const i = +el.dataset.r!;
      this.row = i; this.focusTabs = false;
      const r = this.rows()[i];
      if (r.act) r.act();
      else if (r.change) {
        const rect = el.getBoundingClientRect();
        r.change((ev as MouseEvent).clientX < rect.left + rect.width * 0.75 && (ev as MouseEvent).clientX > rect.right - 90 ? -1 : 1);
      }
      this.app.synth.move();
      this.render();
    }));
    $('panel').querySelector('.row.sel')?.scrollIntoView({ block: 'nearest' });
  }

  onInput(e: MenuEvent): boolean {
    if (this.remapping) return true;
    const rows = this.rows();
    if (e === 'l' || e === 'r') {
      this.tab = (this.tab + (e === 'l' ? -1 : 1) + this.tabs.length) % this.tabs.length;
      this.row = 0; this.app.synth.move(); this.render(); this.app.refreshHints();
      return true;
    }
    if (this.focusTabs) {
      if (e === 'left' || e === 'right') { this.tab = (this.tab + (e === 'left' ? -1 : 1) + this.tabs.length) % this.tabs.length; this.row = 0; this.app.synth.move(); this.render(); this.app.refreshHints(); return true; }
      if (e === 'down' && rows.length) { this.focusTabs = false; this.render(); return true; }
      return e === 'up' || e === 'ok';
    }
    if (e === 'up') { if (this.row > 0) this.row--; else this.focusTabs = true; this.app.synth.move(); this.render(); return true; }
    if (e === 'down') { if (this.row < rows.length - 1) { this.row++; this.app.synth.move(); this.render(); } return true; }
    const r = rows[this.row];
    if (!r) return false;
    if ((e === 'left' || e === 'right') && r.change) { r.change(e === 'left' ? -1 : 1); this.app.synth.move(); this.render(); return true; }
    if (e === 'ok') { if (r.act) r.act(); else if (r.change) r.change(1); this.app.synth.select(); this.render(); return true; }
    return false;
  }
}

// ====================================================================== Memory Card

export class CardsPanel implements Panel {
  id = 'cards';
  title = 'Memory Card';
  slot = 0;
  file = -1;   // -1: the slot itself is selected
  cards: (MemoryCardImage | null)[] = [null, null];
  private loaded = false;
  constructor(private app: App) { }

  hints(): string {
    const dl = canSaveFiles();
    if (this.file >= 0) return hint('x', 'Delete') + (dl ? hint('y', 'Export') : '') + hint('b', 'Back');
    return (this.cards[this.slot] ? (dl ? hint('a', 'Download card') : '') : hint('a', 'Insert card')) + hint('b', 'Back');
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    for (let i = 0; i < 2; i++) {
      const d = await storage.card(i ? 'B' : 'A');
      this.cards[i] = d ? new MemoryCardImage(d) : null;
    }
    if (!this.cards[0]) { this.cards[0] = MemoryCardImage.format(251); await storage.putCard('A', this.cards[0].data); }
    this.loaded = true;
  }

  async save(i: number): Promise<void> {
    const c = this.cards[i];
    if (c) await storage.putCard(i ? 'B' : 'A', c.data); else await storage.deleteCard(i ? 'B' : 'A');
    this.app.game.cardsChanged();
  }

  async open(): Promise<void> {
    this.file = -1;
    $('panel').innerHTML = head(cardIcon(40), 'Memory Card', 'Saves are kept in this browser.') + '<div class="body"></div>';
    await this.load();
    this.render();
    this.app.refreshHints();
  }
  close(): void { }

  private files(): SaveFile[] { const c = this.cards[this.slot]; return c && c.isFormatted() ? c.files() : []; }

  render(): void {
    const slotHtml = [0, 1].map(i => {
      const c = this.cards[i];
      const label = i ? 'Slot B' : 'Slot A';
      let info = 'Empty slot';
      let pct = 0;
      if (c) {
        if (!c.isFormatted()) info = `${c.userBlocks} blocks · needs formatting`;
        else { const free = c.freeBlocks(); info = `${c.userBlocks}-block card · ${free} blocks free · ${c.files().length} saves`; pct = (1 - free / c.userBlocks) * 100; }
      }
      const color = !c ? '#4d466e' : c.userBlocks > 500 ? '#ecebf3' : c.userBlocks > 100 ? '#2a2733' : '#8f8aa8';
      return `<div class="slot${i === this.slot && this.file < 0 ? ' sel' : ''}" data-s="${i}">${cardIcon(72, color)}<div><div class="t">${label}</div><div class="m">${esc(info)}</div>${c ? `<div class="blocks"><i style="width:${pct.toFixed(1)}%"></i></div>` : ''}</div></div>`;
    }).join('');
    const files = this.files();
    const list = files.length ? files.map((f, i) => `<div class="file${i === this.file ? ' sel' : ''}" data-f="${i}"><canvas width="32" height="32" data-icon="${i}"></canvas><div><div class="n">${esc(f.name.replace(/\.[^.]*$/, '') || f.gameCode)}</div><div class="s">${esc(f.comment || f.gameCode + f.maker)}</div></div><div class="s">${f.blocks} ${f.blocks === 1 ? 'block' : 'blocks'}</div></div>`).join('')
      : `<p class="note">${this.cards[this.slot] ? 'No saves on this card yet. Games you play save here.' : 'No card in this slot.'}</p>`;
    const c = this.cards[this.slot];
    const actions = c
      ? `<button class="btn" data-a="import">Import save (.gci)</button>${canSaveFiles() ? '<button class="btn" data-a="export">Download card</button>' : ''}<button class="btn" data-a="loadraw">Load card image</button><button class="btn" data-a="format">Format</button><button class="btn" data-a="eject">Remove card</button>`
      : `<button class="btn" data-a="insert59">Insert 59-block card</button><button class="btn" data-a="insert251">Insert 251-block card</button><button class="btn" data-a="insert1019">Insert 1019-block card</button><button class="btn" data-a="loadraw">Load card image</button>`;
    $('panel').querySelector('.body')!.innerHTML = `<div class="slots">${slotHtml}</div><div class="files">${list}</div><div class="actions">${actions}</div>`;
    $('panel').querySelectorAll<HTMLCanvasElement>('canvas[data-icon]').forEach(cv => {
      const f = files[+cv.dataset.icon!];
      if (!f?.icon) return;
      const ctx = cv.getContext('2d')!;
      const img = ctx.createImageData(32, 32);
      img.data.set(f.icon);
      ctx.putImageData(img, 0, 0);
    });
    $('panel').querySelectorAll<HTMLElement>('.slot').forEach(el => el.addEventListener('click', () => { this.slot = +el.dataset.s!; this.file = -1; this.app.synth.move(); this.render(); this.app.refreshHints(); }));
    $('panel').querySelectorAll<HTMLElement>('.file').forEach(el => el.addEventListener('click', () => { this.file = +el.dataset.f!; this.app.synth.move(); this.render(); this.app.refreshHints(); }));
    $('panel').querySelectorAll<HTMLElement>('[data-a]').forEach(el => el.addEventListener('click', () => this.action(el.dataset.a!)));
  }

  private async download(data: Uint8Array, name: string): Promise<void> {
    const { outcome, filename } = await saveFile(data, name);
    if (outcome === 'started') this.app.toast(`Downloading ${filename}`);
    else if (outcome === 'saved') this.app.toast(`Saved ${filename}`);
    else if (outcome === 'busy') this.app.toast('A save is already waiting for your answer');
    else if (outcome === 'failed') this.app.message('Could not save the file', 'Try again in a moment.');
    else if (outcome === 'host') this.app.message('Saving files isn\'t possible here', 'Open this page in a web browser or on a computer to download the card.');
    else if (outcome === 'unavailable') this.app.toast('Downloads aren\'t available here');
    if (this.app.mode === 'panel') { this.render(); this.app.refreshHints(); }
  }

  /** Ask for a card image or save file; a .zip holding one is unpacked. */
  private pick(prefer: RegExp): Promise<Uint8Array | null> {
    return new Promise((resolve) => {
      const inp = $('cardpick') as HTMLInputElement;
      inp.onchange = async () => {
        const f = inp.files?.[0]; inp.value = '';
        if (!f) { resolve(null); return; }
        const d = new Uint8Array(await f.arrayBuffer());
        resolve(isZip(d) ? (await unzip(d, prefer)) ?? new Uint8Array(0) : d);
      };
      inp.click();
    });
  }

  private async action(a: string): Promise<void> {
    const i = this.slot;
    const c = this.cards[i];
    const name = i ? 'B' : 'A';
    switch (a) {
      case 'insert59': case 'insert251': case 'insert1019':
        this.cards[i] = MemoryCardImage.format(+a.slice(6) as 59 | 251 | 1019);
        await this.save(i); this.app.synth.select(); this.app.toast(`Memory card inserted in Slot ${name}`);
        break;
      case 'format':
        this.app.message(`Format the card in Slot ${name}?`, 'Every save on it will be erased.', [
          { label: 'Format', fn: async () => { this.cards[i] = MemoryCardImage.format(c!.userBlocks as 59 | 251 | 1019); await this.save(i); this.render(); this.app.toast('Card formatted'); } },
          { label: 'Cancel' },
        ]);
        break;
      case 'eject':
        this.app.message(`Remove the card from Slot ${name}?`, canSaveFiles() ? 'Its saves are deleted from this browser. Download the card first to keep them.' : 'Its saves are deleted from this browser.', [
          ...(canSaveFiles() ? [{ label: 'Download first', fn: () => { this.action('export'); } }] : []),
          { label: 'Remove', fn: async () => { this.cards[i] = null; await this.save(i); this.render(); } },
          { label: 'Cancel' },
        ]);
        break;
      case 'export':
        if (c) await this.download(c.data, `MemoryCard${name}.raw`);
        break;
      case 'loadraw': {
        const d = await this.pick(/\.(raw|gcp|mci)$/i);
        if (!d) break;
        if (![0x80000, 0x200000, 0x800000].includes(d.length)) { this.app.message('Not a card image', 'Card images are .raw files of 512 KB, 2 MB or 8 MB (Dolphin uses this format).'); break; }
        this.cards[i] = new MemoryCardImage(d);
        await this.save(i); this.app.toast(`Card image loaded into Slot ${name}`);
        break;
      }
      case 'import': {
        if (!c) break;
        const d = await this.pick(/\.gci$/i);
        if (!d) break;
        try { c.importGci(d); await this.save(i); this.app.toast('Save imported'); } catch (e) { this.app.message('Could not import the save', (e as Error).message); }
        break;
      }
    }
    this.render();
    this.app.refreshHints();
  }

  onInput(e: MenuEvent): boolean {
    const files = this.files();
    if (this.file < 0) {
      if (e === 'left' || e === 'right') { const n = e === 'left' ? 0 : 1; if (n !== this.slot) { this.slot = n; this.app.synth.move(); this.render(); } return true; }
      if (e === 'down' && files.length) { this.file = 0; this.app.synth.move(); this.render(); this.app.refreshHints(); return true; }
      if (e === 'ok') { if (!this.cards[this.slot]) this.action('insert251'); else if (canSaveFiles()) this.action('export'); return true; }
      return e === 'up';
    }
    if (e === 'up') { this.file--; this.app.synth.move(); this.render(); this.app.refreshHints(); return true; }
    if (e === 'down') { if (this.file < files.length - 1) { this.file++; this.app.synth.move(); this.render(); } return true; }
    const f = files[this.file];
    const c = this.cards[this.slot];
    if (e === 'x' && f && c) {
      this.app.message('Delete this save?', `${f.name} (${f.blocks} blocks) will be erased from the card.`, [
        { label: 'Delete', fn: async () => { c.deleteFile(f); await this.save(this.slot); this.file = Math.min(this.file, c.files().length - 1); this.render(); this.app.refreshHints(); } },
        { label: 'Cancel' },
      ]);
      return true;
    }
    if (e === 'y' && f && c && canSaveFiles()) { this.download(c.exportGci(f), `${f.gameCode}${f.maker}-${f.name.replace(/[^\w.-]+/g, '_')}.gci`); return true; }
    return e === 'left' || e === 'right' || e === 'ok';
  }
}
