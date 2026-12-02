// The console shell: power button, boot intro, cube menu and the panels behind it.
import { Scene, MenuDir } from './scene';
import { Synth } from './sound';
import { Input, MenuEvent } from './input';
import { loadSettings, saveSettings, Settings } from './settings';
import { storage, LibraryEntry } from './storage';
import { discIcon, cardIcon, clockIcon, optionsIcon } from './icons';
import { Display } from '../emu/frontend/display';
import { AudioOut } from '../emu/frontend/audio';
import { LibraryPanel, ClockPanel, OptionsPanel, CardsPanel } from './panels';
import { GameScreen } from './game';
import { BUILTIN_DEMOS } from './demos';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export interface Panel {
  id: string;
  title: string;
  open(): void;
  close(): void;
  onInput(e: MenuEvent): boolean | void;
  hints(): string;
}

type Mode = 'power' | 'boot' | 'menu' | 'panel' | 'game';

const MENU = [
  { id: 'start', label: 'Start Game', icon: discIcon, dir: 'up' as MenuDir },
  { id: 'cards', label: 'Memory Card', icon: (s: number) => cardIcon(s), dir: 'left' as MenuDir },
  { id: 'clock', label: 'Clock', icon: clockIcon, dir: 'right' as MenuDir },
  { id: 'options', label: 'Options', icon: optionsIcon, dir: 'down' as MenuDir },
];

export function hint(btn: 'a' | 'b' | 'x' | 'y' | 'st' | 'l' | 'r', label: string, glyph?: string): string {
  const g = glyph ?? (btn === 'st' ? 'START' : btn.toUpperCase());
  return `<span><i class="gb ${btn}">${g}</i>${esc(label)}</span>`;
}

export class App {
  settings: Settings = loadSettings();
  synth = new Synth();
  input = new Input();
  scene: Scene;
  display: Display;
  audio = new AudioOut();
  mode: Mode = 'power';
  menuSel = 0;
  panel: Panel | null = null;
  panels: Record<string, Panel>;
  library: LibraryEntry[] = [];
  /** the game shown as inserted in the drive */
  disc: LibraryEntry | null = null;
  /** files opened during this visit (disc images can't be stored) */
  files = new Map<string, File>();
  game: GameScreen;
  private toastTimer = 0;

  constructor() {
    this.scene = new Scene($('scene') as HTMLCanvasElement, this.synth);
    this.display = new Display($('screen') as HTMLCanvasElement);
    this.game = new GameScreen(this);
    this.panels = {
      start: new LibraryPanel(this),
      cards: new CardsPanel(this),
      clock: new ClockPanel(this),
      options: new OptionsPanel(this),
    };
    this.applySettings();
    this.buildMenu();
    this.input.onMenu((e) => this.onInput(e));
    const tick = () => { this.input.pollMenu(); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    setInterval(() => this.updateClock(), 5000);
    this.updateClock();
    this.wirePower();
    this.wireDrop();
    this.loadLibrary();
    this.scene.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.scene.setMode('off');
  }

  // ------------------------------------------------------------------ settings

  applySettings(): void {
    const s = this.settings;
    this.input.keys = s.keys;
    this.synth.enabled = s.menuSounds;
    this.synth.setVolume(0.5 * s.volume);
    this.audio.setVolume(s.volume);
    this.audio.mono = !s.stereo;
    this.audio.swap = s.swapChannels;
    this.display.opts = { smooth: s.smooth, scanlines: s.scanlines, aspect: s.aspect };
    this.game.applySettings();
  }

  saveSettings(): void { saveSettings(this.settings); this.applySettings(); }

  // ------------------------------------------------------------------ power + boot

  private wirePower(): void {
    const btn = $('powerbtn');
    btn.addEventListener('click', () => this.powerOn());
    $('power').addEventListener('click', (e) => { if (e.target === $('power')) this.powerOn(); });
  }

  powerOn(): void {
    if (this.mode !== 'power') return;
    this.audio.start();
    this.synth.start(this.audio.ctx);
    $('powerbtn').classList.add('pressed');
    $('led').classList.add('on');
    this.synth.power();
    setTimeout(() => {
      $('power').classList.add('gone');
      if (this.settings.skipIntro) { this.toMenu(); return; }
      this.mode = 'boot';
      $('skip').classList.remove('gone');
      this.scene.onBootText = (show) => $('wordmark').classList.toggle('show', show);
      this.scene.onBootDone = () => { if (this.mode === 'boot') this.toMenu(); };
      this.scene.setMode('boot');
    }, 380);
  }

  toMenu(): void {
    this.mode = 'menu';
    $('skip').classList.add('gone');
    $('wordmark').classList.add('out');
    $('wordmark').classList.remove('show');
    $('power').classList.add('gone');
    $('menu').classList.remove('gone');
    $('topbar').classList.remove('gone');
    $('hints').classList.remove('gone');
    this.scene.setMode('menu');
    this.renderMenu();
    this.setHints(hint('a', 'Select') + (this.disc ? hint('st', 'Play ' + this.disc.name.slice(0, 28)) : ''));
  }

  // ------------------------------------------------------------------ main menu

  private buildMenu(): void {
    $('menu').innerHTML = MENU.map((m, i) => `<div class="opt" id="o-${m.id}" role="menuitem" data-i="${i}">${m.icon(52)}<div class="label">${m.label}</div><div class="sub" id="sub-${m.id}"></div></div>`).join('');
    $('menu').querySelectorAll<HTMLElement>('.opt').forEach((el) => {
      el.addEventListener('click', () => {
        const i = +el.dataset.i!;
        if (this.mode !== 'menu') return;
        if (i !== this.menuSel) { this.menuSel = i; this.scene.turn(MENU[i].dir); this.renderMenu(); }
        this.openPanel(MENU[i].id);
      });
      el.addEventListener('pointerenter', () => {
        const i = +el.dataset.i!;
        if (this.mode === 'menu' && i !== this.menuSel) { this.menuSel = i; this.synth.move(); this.scene.turn(MENU[i].dir); this.renderMenu(); }
      });
    });
  }

  renderMenu(): void {
    MENU.forEach((m, i) => $(`o-${m.id}`).classList.toggle('sel', i === this.menuSel));
    $('sub-start').textContent = this.disc ? this.disc.name : 'Choose a game';
    const n = this.library.length;
    $('sub-cards').textContent = 'Slot A and Slot B';
    $('sub-clock').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    $('sub-options').textContent = 'Sound, screen, controls';
    void n;
  }

  private menuMove(dir: MenuDir): void {
    // grid: start (top), cards (left), clock (right), options (bottom)
    const cur = MENU[this.menuSel].id;
    const narrow = matchMedia('(max-width:760px),(orientation:portrait)').matches;
    let next = cur;
    if (narrow) {
      const order = ['start', 'cards', 'clock', 'options'];
      const i = order.indexOf(cur);
      if (dir === 'left' && i % 2 === 1) next = order[i - 1];
      if (dir === 'right' && i % 2 === 0) next = order[i + 1];
      if (dir === 'up' && i >= 2) next = order[i - 2];
      if (dir === 'down' && i < 2) next = order[i + 2];
    } else {
      const map: Record<string, Partial<Record<MenuDir, string>>> = {
        start: { left: 'cards', right: 'clock', down: 'options' },
        cards: { up: 'start', right: 'clock', down: 'options' },
        clock: { up: 'start', left: 'cards', down: 'options' },
        options: { up: 'start', left: 'cards', right: 'clock' },
      };
      next = map[cur][dir] ?? cur;
    }
    if (next === cur) return;
    this.menuSel = MENU.findIndex(m => m.id === next);
    this.synth.move();
    this.scene.turn(dir);
    this.renderMenu();
  }

  openPanel(id: string): void {
    const p = this.panels[id];
    if (!p) return;
    this.synth.select();
    this.scene.bump();
    this.panel = p;
    this.mode = 'panel';
    $('menu').classList.add('gone');
    this.scene.setMode('panel');
    p.open();
    $('panel').classList.add('open');
    this.setHints(p.hints());
  }

  closePanel(): void {
    if (!this.panel) return;
    this.synth.back();
    this.panel.close();
    $('panel').classList.remove('open');
    this.panel = null;
    this.toMenu();
  }

  refreshHints(): void { if (this.panel) this.setHints(this.panel.hints()); }

  setHints(html: string): void { $('hints').innerHTML = html; }

  // ------------------------------------------------------------------ input

  private onInput(e: MenuEvent): void {
    switch (this.mode) {
      case 'power':
        if (e === 'ok' || e === 'start') this.powerOn();
        return;
      case 'boot':
        if (e === 'ok' || e === 'start' || e === 'back') this.toMenu();
        return;
      case 'menu':
        if (e === 'up' || e === 'down' || e === 'left' || e === 'right') this.menuMove(e);
        else if (e === 'ok') this.openPanel(MENU[this.menuSel].id);
        else if (e === 'start' && this.disc) (this.panels.start as LibraryPanel).play(this.disc);
        return;
      case 'panel':
        if (this.panel && this.panel.onInput(e)) return;
        if (e === 'back') this.closePanel();
        return;
      case 'game':
        this.game.onInput(e);
        return;
    }
  }

  // ------------------------------------------------------------------ game hand-off

  enterGame(): void {
    this.mode = 'game';
    $('panel').classList.remove('open');
    this.panel?.close();
    this.panel = null;
    for (const id of ['menu', 'topbar', 'hints']) $(id).classList.add('gone');
    this.scene.setMode('game');
  }

  leaveGame(): void {
    $('screen').hidden = true;
    this.toMenu();
  }

  // ------------------------------------------------------------------ library

  async loadLibrary(): Promise<void> {
    const stored = await storage.games();
    stored.sort((a, b) => (b.lastPlayed || b.added) - (a.lastPlayed || a.added));
    this.library = [...BUILTIN_DEMOS, ...stored];
    const lastId = (() => { try { return localStorage.getItem('indigo.disc'); } catch { return null; } })();
    this.disc = this.library.find(e => e.id === lastId) ?? null;
    this.renderMenu();
    this.updateClock();
    if (this.panel === this.panels.start) (this.panel as LibraryPanel).render();
  }

  setDisc(e: LibraryEntry | null): void {
    this.disc = e;
    try { if (e) localStorage.setItem('indigo.disc', e.id); else localStorage.removeItem('indigo.disc'); } catch { /* ignore */ }
    this.updateClock();
    this.renderMenu();
  }

  updateClock(): void {
    const d = new Date();
    $('clocktxt').innerHTML = `<span class="date-txt">${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} &nbsp;</span>${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
    $('discstatus').innerHTML = this.disc ? `${discIcon(16)}<span>${esc(this.disc.name)}</span>` : '<span>No disc</span>';
  }

  // ------------------------------------------------------------------ files

  private wireDrop(): void {
    let depth = 0;
    window.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { depth++; $('drop').hidden = false; e.preventDefault(); } });
    window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) $('drop').hidden = true; });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      depth = 0; $('drop').hidden = true;
      const f = e.dataTransfer?.files?.[0];
      if (f) this.openFile(f);
    });
    $('filepick').addEventListener('change', () => {
      const inp = $('filepick') as HTMLInputElement;
      const f = inp.files?.[0];
      inp.value = '';
      if (f) this.openFile(f);
    });
  }

  pickFile(): void {
    this.audio.start(); this.synth.start(this.audio.ctx);
    ($('filepick') as HTMLInputElement).click();
  }

  async openFile(f: File): Promise<void> {
    try {
      const entry = await (this.panels.start as LibraryPanel).addFile(f);
      if (entry) {
        this.toast(`Added ${entry.name}`);
        if (this.mode === 'power') return;
        if (this.mode === 'game') return;
        if (this.mode !== 'panel' || this.panel !== this.panels.start) {
          if (this.panel) { this.panel.close(); $('panel').classList.remove('open'); this.panel = null; }
          this.menuSel = 0;
          this.openPanel('start');
        }
        (this.panels.start as LibraryPanel).select(entry.id);
      }
    } catch (e) {
      this.message('Can\'t open this file', (e as Error).message);
    }
  }

  // ------------------------------------------------------------------ feedback

  toast(text: string, ms = 2600): void {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), ms);
  }

  message(title: string, text: string, actions: { label: string; fn?: () => void; primary?: boolean }[] = [{ label: 'OK' }]): void {
    const box = $('msg');
    this.synth.error();
    box.innerHTML = `<div class="msgbox" role="alertdialog"><h3>${esc(title)}</h3><p>${esc(text)}</p><div class="actions">${actions.map((a, i) => `<button class="btn${a.primary || i === 0 ? ' sel' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div></div>`;
    box.hidden = false;
    const close = (i: number) => {
      box.hidden = true;
      unsub();
      actions[i]?.fn?.();
    };
    let sel = 0;
    const btns = Array.from(box.querySelectorAll<HTMLButtonElement>('button'));
    btns.forEach((b, i) => b.addEventListener('click', () => close(i)));
    const unsub = this.input.onMenu((e) => {
      if (e === 'left' || e === 'right' || e === 'up' || e === 'down') {
        sel = (sel + (e === 'left' || e === 'up' ? -1 : 1) + btns.length) % btns.length;
        btns.forEach((b, i) => b.classList.toggle('sel', i === sel));
      } else if (e === 'ok' || e === 'start') close(sel);
      else if (e === 'back' || e === 'menu') close(btns.length - 1);
    });
  }

  busy(text: string | null): void {
    const box = $('msg');
    if (text === null) { box.hidden = true; return; }
    box.innerHTML = `<div class="msgbox" style="align-items:center;text-align:center"><div class="spinner"></div><p>${esc(text)}</p></div>`;
    box.hidden = false;
  }
}

export { cardIcon };
