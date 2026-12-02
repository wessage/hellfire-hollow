// The game screen: boots programs and discs, the pause menu, speed meter and touch controls.
import type { App } from './app';
import { $, esc, hint } from './app';
import type { MenuEvent } from './input';
import type { LibraryEntry } from './storage';
import { storage } from './storage';
import { Session } from '../emu/frontend/session';
import { openDisc, readDiscInfo, bootDisc } from '../emu/boot/disc';
import { PAD } from '../emu/hw/si';
import { createRenderer } from '../emu/gx/renderer';
import { MemoryCardDevice } from '../emu/hw/memcard';
import { setupJit } from '../emu/cpu/jit';
import { saveStateTo, loadStateFrom, stateInfo } from './savestate';

interface PauseItem { label: string; sub?: string; fn: () => void; }

export class GameScreen {
  session: Session | null = null;
  entry: LibraryEntry | null = null;
  paused = false;
  private sel = 0;
  private hudTimer = 0;
  private noPictureTimer = 0;
  private framesSeen = 0;
  private cardDevs: (MemoryCardDevice | null)[] = [null, null];
  private touchBuilt = false;

  constructor(private app: App) { }

  applySettings(): void {
    const s = this.app.settings;
    if (this.session) {
      this.session.limitSpeed = s.limitSpeed;
      this.applyCpuEngine();
    }
    $('hud').hidden = !(s.showFps && this.session?.running);
    this.updateTouch();
  }

  private applyCpuEngine(): void {
    if (!this.session) return;
    const want = this.app.settings.cpu;
    setupJit(this.session.sys, want !== 'interpreter');
  }

  private ensureSession(): Session {
    if (this.session) return this.session;
    const backend = createRenderer(this.app.display.gl, (m) => this.session?.log(m));
    this.app.display.virtualSource = (addr, w, h) => backend.virtualXfb(addr, w, h);
    this.app.display.onTouch = () => backend.contextTouched();
    const s = new Session(this.app.display, this.app.audio, this.app.input, backend);
    s.limitSpeed = this.app.settings.limitSpeed;
    s.onStats = (st) => {
      if (this.app.settings.showFps) $('hud').textContent = `${st.fps.toFixed(0)} FPS · ${(st.speed * 100).toFixed(0)}% speed`;
    };
    s.onHalt = (reason) => this.crashed(reason);
    this.session = s;
    this.applyCpuEngine();
    return s;
  }

  private async insertCards(): Promise<void> {
    const sys = this.session!.sys;
    for (let i = 0; i < 2; i++) {
      const data = await storage.card(i ? 'B' : 'A');
      const dev = data ? new MemoryCardDevice(data, () => storage.putCard(i ? 'B' : 'A', data)) : null;
      this.cardDevs[i] = dev;
      sys.exi.setCard(i, dev);
    }
  }

  /** Memory cards were changed in the menu. */
  cardsChanged(): void { if (this.session && this.session.running) this.insertCards(); }

  private show(): void {
    this.app.enterGame();
    const scr = $('screen') as HTMLCanvasElement;
    scr.hidden = false;
    scr.focus();
    this.app.display.resize();
    this.app.display.clear();
    this.paused = false;
    $('pause').hidden = true;
    this.framesSeen = 0;
    clearTimeout(this.noPictureTimer);
    this.applySettings();
    this.app.audio.start();
  }

  private watchPicture(): void {
    const sys = this.session!.sys;
    const start = sys.vi.frames;
    clearTimeout(this.noPictureTimer);
    this.noPictureTimer = window.setTimeout(() => {
      if (!this.session?.running || this.paused) return;
      if (!this.app.display.hasFrame && sys.vi.frames - start > 0) {
        this.app.toast('No picture yet. This game may not run in Indigo yet — press Esc or Back for the menu.', 6000);
      }
    }, 9000);
  }

  async startProgram(e: LibraryEntry): Promise<void> {
    const s = this.ensureSession();
    this.entry = e;
    this.show();
    s.stop();
    s.bootProgram(e.bytes!);
    s.sys.exi.ipl.defaultSram(false, this.app.settings.language);
    await this.insertCards();
    this.afterBoot();
  }

  async startDisc(e: LibraryEntry, f: File): Promise<void> {
    const s = this.ensureSession();
    this.entry = e;
    this.app.busy(`Reading ${e.name}…`);
    try {
      s.stop();
      const disc = await openDisc(f);
      const info = await readDiscInfo(disc);
      this.show();
      this.app.busy(`Starting ${e.name}…`);
      await bootDisc(s.sys, disc, info);
      s.sys.exi.ipl.defaultSram(info.pal, this.app.settings.language);
      await this.insertCards();
      this.app.busy(null);
      s.start();
      this.afterBoot();
    } catch (err) {
      this.app.busy(null);
      this.quit(false);
      this.app.message('This disc can\'t start', (err as Error).message);
    }
  }

  private afterBoot(): void {
    this.watchPicture();
    clearInterval(this.hudTimer);
    this.app.toast(this.app.input.connectedGamepads().length ? 'Controller ready · Back/Share opens the menu' : 'Arrow keys move · X is A · Esc opens the menu', 3500);
  }

  private crashed(reason: string): void {
    this.app.message('The game stopped', `${this.entry?.name ?? 'The program'} stopped running.\n${reason}`, [
      { label: 'Reset', fn: () => this.reset() },
      { label: 'Back to menu', fn: () => this.quit() },
    ]);
  }

  // ------------------------------------------------------------------ pause menu

  private stateLabel = 'Nothing saved yet';
  private stateKey(): string { return 'state:' + (this.entry?.id ?? 'none'); }

  private async refreshStateLabel(): Promise<void> {
    const info = await stateInfo(this.stateKey());
    this.stateLabel = info ? 'Saved ' + new Date(info.when).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Nothing saved yet';
    if (this.paused) this.renderPause();
  }

  private async saveState(): Promise<void> {
    if (!this.session) return;
    this.app.busy('Saving…');
    try {
      const thumb = this.app.display.snapshot(240);
      const bytes = await saveStateTo(this.stateKey(), this.session.sys, thumb);
      this.app.busy(null);
      this.app.toast(`State saved (${(bytes / 1048576).toFixed(1)} MB)`);
      await this.refreshStateLabel();
      this.resume();
    } catch (e) {
      this.app.busy(null);
      this.app.message('Could not save', 'The browser refused to store the save state. ' + ((e as Error).message ?? ''));
    }
  }

  private async loadState(): Promise<void> {
    if (!this.session) return;
    this.app.busy('Loading…');
    try {
      const ok = await loadStateFrom(this.stateKey(), this.session.sys);
      this.app.busy(null);
      if (!ok) { this.app.toast('No saved state for this game yet'); return; }
      this.app.toast('State loaded');
      this.resume();
    } catch (e) {
      this.app.busy(null);
      this.app.message('Could not load', 'The saved state could not be read. ' + ((e as Error).message ?? ''));
    }
  }

  private items(): PauseItem[] {
    return [
      { label: 'Continue', fn: () => this.resume() },
      { label: 'Save state', sub: 'Keep this exact moment', fn: () => this.saveState() },
      { label: 'Load state', sub: this.stateLabel, fn: () => this.loadState() },
      { label: 'Reset', sub: 'Start the game again', fn: () => this.reset() },
      { label: 'Controls', sub: 'Keys and controller', fn: () => this.showControls() },
      { label: this.app.settings.showFps ? 'Hide speed meter' : 'Show speed meter', fn: () => { this.app.settings.showFps = !this.app.settings.showFps; this.app.saveSettings(); this.renderPause(); } },
      { label: this.app.settings.limitSpeed ? 'Speed: normal' : 'Speed: unlimited', sub: 'Toggle the speed limit', fn: () => { this.app.settings.limitSpeed = !this.app.settings.limitSpeed; this.app.saveSettings(); this.renderPause(); } },
      { label: 'Quit to menu', fn: () => this.quit() },
    ];
  }

  pause(): void {
    if (!this.session || this.paused) return;
    this.paused = true;
    this.session.stop();
    this.sel = 0;
    this.app.synth.open();
    this.renderPause();
    $('pause').hidden = false;
    this.refreshStateLabel();
  }

  private renderPause(): void {
    const items = this.items();
    $('pause').innerHTML = `<div class="pausebox" role="menu"><h2>Paused</h2><div class="gname">${esc(this.entry?.name ?? '')}</div>${items.map((it, i) => `<div class="pitem${i === this.sel ? ' sel' : ''}" data-i="${i}">${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</div>`).join('')}<div class="hints" style="position:static;background:none;padding:8px 0 0;justify-content:flex-start">${hint('a', 'Choose')}${hint('b', 'Continue')}</div></div>`;
    $('pause').querySelectorAll<HTMLElement>('.pitem').forEach(el => el.addEventListener('click', () => { this.sel = +el.dataset.i!; this.items()[this.sel].fn(); }));
  }

  resume(): void {
    if (!this.session) return;
    this.paused = false;
    $('pause').hidden = true;
    this.app.synth.back();
    this.session.start();
    ($('screen') as HTMLCanvasElement).focus();
  }

  reset(): void {
    $('pause').hidden = true;
    this.paused = false;
    if (!this.entry) return;
    if (this.entry.kind === 'disc') {
      const f = this.app.files.get(this.entry.id);
      if (f) this.startDisc(this.entry, f);
    } else this.startProgram(this.entry);
  }

  quit(withSound = true): void {
    this.session?.stop();
    this.paused = false;
    $('pause').hidden = true;
    $('hud').hidden = true;
    $('touch').hidden = true;
    clearTimeout(this.noPictureTimer);
    if (withSound) this.app.synth.back();
    this.app.leaveGame();
  }

  private showControls(): void {
    this.app.message('Controls', 'Keyboard: arrow keys = Control Stick, X = A, Z = B, C = X, S = Y, D = Z, Q/W = L/R, Enter = START, I/J/K/L = C Stick, T/F/G/H = D-Pad, Shift = half tilt, Esc = this menu.\n\nControllers: A/✕ = A, B/○ = B, X/□ = X, Y/△ = Y, bumpers = Z, triggers = L/R, Start = START, Back/Share = this menu.\n\nChange keys in Options > Controls.', [{ label: 'OK', fn: () => this.renderPause() }]);
  }

  onInput(e: MenuEvent): void {
    if (!this.paused) {
      if (e === 'menu') this.pause();
      return;
    }
    const items = this.items();
    if (e === 'up') { this.sel = (this.sel - 1 + items.length) % items.length; this.app.synth.move(); this.renderPause(); }
    else if (e === 'down') { this.sel = (this.sel + 1) % items.length; this.app.synth.move(); this.renderPause(); }
    else if (e === 'ok') { this.app.synth.select(); items[this.sel].fn(); }
    else if (e === 'back' || e === 'menu' || e === 'start') this.resume();
  }

  // ------------------------------------------------------------------ touch controls

  private updateTouch(): void {
    const s = this.app.settings;
    const want = s.touch === 'on' || (s.touch === 'auto' && matchMedia('(pointer: coarse)').matches);
    const show = want && !!this.session?.running && this.app.mode === 'game';
    if (show && !this.touchBuilt) this.buildTouch();
    $('touch').hidden = !show;
  }

  private buildTouch(): void {
    this.touchBuilt = true;
    const root = $('touch');
    const t = this.app.input.touch;
    const btn = (label: string, css: string, bit: number | 'L' | 'R' | 'MENU', bg: string, fg = '#fff') => {
      const el = document.createElement('div');
      el.className = 'tb';
      el.textContent = label;
      el.setAttribute('style', `${css};background:${bg};color:${fg}`);
      const set = (on: boolean) => {
        el.classList.toggle('on', on);
        if (bit === 'L') t.l = on ? 1 : 0;
        else if (bit === 'R') t.r = on ? 1 : 0;
        else if (bit === 'MENU') { if (on) this.pause(); }
        else t.buttons = on ? (t.buttons | bit) : (t.buttons & ~bit);
      };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); set(true); });
      el.addEventListener('pointerup', () => set(false));
      el.addEventListener('pointercancel', () => set(false));
      root.appendChild(el);
    };
    const stick = (css: string, c: boolean) => {
      const el = document.createElement('div');
      el.className = 'stick';
      el.setAttribute('style', css);
      const knob = document.createElement('div');
      knob.className = 'knob' + (c ? ' c' : '');
      el.appendChild(knob);
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        const l = Math.hypot(x, y);
        if (l > 1) { x /= l; y /= l; }
        knob.style.transform = `translate(${x * r.width * 0.3}px,${y * r.height * 0.3}px)`;
        if (c) { t.cx = x; t.cy = -y; } else { t.sx = x; t.sy = -y; }
      };
      const end = () => { knob.style.transform = ''; if (c) { t.cx = 0; t.cy = 0; } else { t.sx = 0; t.sy = 0; } };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); move(e); });
      el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture(e.pointerId)) move(e); });
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      root.appendChild(el);
    };
    const B = 'env(safe-area-inset-bottom,0px)';
    stick(`left:calc(3vmin + env(safe-area-inset-left,0px));bottom:calc(4vmin + ${B});width:30vmin;height:30vmin`, false);
    stick(`right:calc(30vmin + env(safe-area-inset-right,0px));bottom:calc(3vmin + ${B});width:17vmin;height:17vmin`, true);
    btn('A', `right:calc(9vmin + env(safe-area-inset-right,0px));bottom:calc(14vmin + ${B});width:15vmin;height:15vmin;font-size:5vmin`, PAD.A, '#22b46c');
    btn('B', `right:calc(25vmin + env(safe-area-inset-right,0px));bottom:calc(22vmin + ${B});width:10vmin;height:10vmin;font-size:3.6vmin`, PAD.B, '#e2433f');
    btn('X', `right:calc(2vmin + env(safe-area-inset-right,0px));bottom:calc(30vmin + ${B});width:10vmin;height:10vmin;font-size:3.4vmin;border-radius:40%`, PAD.X, '#dad6ea', '#3c3760');
    btn('Y', `right:calc(13vmin + env(safe-area-inset-right,0px));bottom:calc(31vmin + ${B});width:10vmin;height:9vmin;font-size:3.4vmin;border-radius:40%`, PAD.Y, '#dad6ea', '#3c3760');
    btn('L', `left:calc(2vmin + env(safe-area-inset-left,0px));top:calc(3vmin + env(safe-area-inset-top,0px));width:15vmin;height:8vmin;border-radius:3vmin;font-size:3.4vmin`, 'L', '#bdb8d6', '#3c3760');
    btn('R', `right:calc(2vmin + env(safe-area-inset-right,0px));top:calc(3vmin + env(safe-area-inset-top,0px));width:15vmin;height:8vmin;border-radius:3vmin;font-size:3.4vmin`, 'R', '#bdb8d6', '#3c3760');
    btn('Z', `right:calc(19vmin + env(safe-area-inset-right,0px));top:calc(4vmin + env(safe-area-inset-top,0px));width:11vmin;height:7vmin;border-radius:3vmin;font-size:3.2vmin`, PAD.Z, '#8f7cf0');
    btn('START', `left:50%;transform:translateX(-50%);bottom:calc(3vmin + ${B});width:16vmin;height:6vmin;border-radius:3vmin;font-size:2.4vmin`, PAD.START, '#bdb8d6', '#3c3760');
    btn('≡', `left:50%;transform:translateX(-50%);top:calc(2vmin + env(safe-area-inset-top,0px));width:9vmin;height:7vmin;border-radius:3vmin;font-size:4vmin`, 'MENU', 'rgba(20,12,60,.7)');
    const dp = (lab: string, x: number, y: number, bit: number) => btn(lab, `left:calc(${x}vmin + env(safe-area-inset-left,0px));bottom:calc(${y}vmin + ${B});width:7vmin;height:7vmin;border-radius:1.6vmin;font-size:2.6vmin`, bit, '#bdb8d6', '#3c3760');
    dp('▲', 9, 49, PAD.UP);
    dp('▼', 9, 35, PAD.DOWN);
    dp('◀', 2, 42, PAD.LEFT);
    dp('▶', 16, 42, PAD.RIGHT);
  }
}
