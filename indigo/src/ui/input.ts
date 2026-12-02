// Keyboard + gamepad input: feeds the emulated GameCube controllers and the menus.
import type { PadState } from '../emu/hw/si';
import { PAD } from '../emu/hw/si';

export type Control =
  | 'A' | 'B' | 'X' | 'Y' | 'Z' | 'L' | 'R' | 'START'
  | 'DUP' | 'DDOWN' | 'DLEFT' | 'DRIGHT'
  | 'SUP' | 'SDOWN' | 'SLEFT' | 'SRIGHT'
  | 'CUP' | 'CDOWN' | 'CLEFT' | 'CRIGHT'
  | 'HALF' | 'MENU';

export const CONTROL_LABELS: Record<Control, string> = {
  A: 'A Button', B: 'B Button', X: 'X Button', Y: 'Y Button', Z: 'Z Button', L: 'L Trigger', R: 'R Trigger', START: 'START/PAUSE',
  DUP: 'D-Pad Up', DDOWN: 'D-Pad Down', DLEFT: 'D-Pad Left', DRIGHT: 'D-Pad Right',
  SUP: 'Control Stick Up', SDOWN: 'Control Stick Down', SLEFT: 'Control Stick Left', SRIGHT: 'Control Stick Right',
  CUP: 'C Stick Up', CDOWN: 'C Stick Down', CLEFT: 'C Stick Left', CRIGHT: 'C Stick Right',
  HALF: 'Half-tilt modifier', MENU: 'Emulator menu',
};

export const DEFAULT_KEYS: Record<string, Control> = {
  KeyX: 'A', KeyZ: 'B', KeyC: 'X', KeyS: 'Y', KeyD: 'Z', KeyQ: 'L', KeyW: 'R', Enter: 'START',
  KeyT: 'DUP', KeyG: 'DDOWN', KeyF: 'DLEFT', KeyH: 'DRIGHT',
  ArrowUp: 'SUP', ArrowDown: 'SDOWN', ArrowLeft: 'SLEFT', ArrowRight: 'SRIGHT',
  KeyI: 'CUP', KeyK: 'CDOWN', KeyJ: 'CLEFT', KeyL: 'CRIGHT',
  ShiftLeft: 'HALF', ShiftRight: 'HALF', Escape: 'MENU',
};

export type MenuEvent = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'start' | 'menu' | 'x' | 'y' | 'l' | 'r';

const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, HOME: 16 };

export class Input {
  keys: Record<string, Control> = { ...DEFAULT_KEYS };
  private down = new Set<string>();
  private listeners: ((e: MenuEvent) => void)[] = [];
  /** when false, keyboard events are left to the page (e.g. text fields) */
  capture = true;
  private repeat: { ev: MenuEvent; next: number } | null = null;
  private padPrev: Record<number, Set<string>> = {};
  /** which gamepad index drives which port (null = first connected) */
  gamepadForPort: (number | null)[] = [null, null, null, null];
  deadzone = 0.18;
  lastGamepadName = '';
  /** a key or button press is being captured for remapping */
  captureNext: ((code: string) => void) | null = null;
  /** on-screen touch controls (port 0) */
  touch = { buttons: 0, sx: 0, sy: 0, cx: 0, cy: 0, l: 0, r: 0 };

  constructor() {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.down.clear());
  }

  onMenu(fn: (e: MenuEvent) => void): () => void {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter(f => f !== fn); };
  }

  private emit(e: MenuEvent): void {
    const ls = this.listeners.slice();
    if (ls.length) ls[ls.length - 1](e); // only the top-most screen gets menu events
  }

  private onKey(e: KeyboardEvent, isDown: boolean): void {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') && t.getAttribute('type') !== 'range') return;
    if (this.captureNext && isDown) {
      e.preventDefault();
      const fn = this.captureNext; this.captureNext = null; fn(e.code);
      return;
    }
    if (!this.capture) return;
    if (isDown) {
      if (!this.down.has(e.code)) {
        const ev = this.keyMenuEvent(e.code);
        if (ev) { this.emit(ev); this.repeat = (ev === 'up' || ev === 'down' || ev === 'left' || ev === 'right') ? { ev, next: performance.now() + 380 } : null; }
      }
      this.down.add(e.code);
      if (this.keys[e.code] || /^Arrow|^Enter$|^Escape$|^Space$|^Backspace$/.test(e.code)) e.preventDefault();
    } else {
      this.down.delete(e.code);
      if (this.repeat && this.keyMenuEvent(e.code) === this.repeat.ev) this.repeat = null;
    }
  }

  private keyMenuEvent(code: string): MenuEvent | null {
    switch (code) {
      case 'ArrowUp': return 'up';
      case 'ArrowDown': return 'down';
      case 'ArrowLeft': return 'left';
      case 'ArrowRight': return 'right';
      case 'Enter': case 'Space': return 'ok';
      case 'Escape': return 'menu';
      case 'Backspace': return 'back';
    }
    const c = this.keys[code];
    if (c === 'A') return 'ok';
    if (c === 'B') return 'back';
    if (c === 'X') return 'x';
    if (c === 'Y') return 'y';
    if (c === 'L') return 'l';
    if (c === 'R') return 'r';
    return null;
  }

  isDown(c: Control): boolean {
    for (const k of this.down) if (this.keys[k] === c) return true;
    return false;
  }

  private gamepads(): (Gamepad | null)[] {
    try { return Array.from(navigator.getGamepads ? navigator.getGamepads() : []); } catch { return []; }
  }

  private padFor(port: number): Gamepad | null {
    const pads = this.gamepads().filter((p): p is Gamepad => !!p && p.connected);
    const want = this.gamepadForPort[port];
    if (want !== null) return pads.find(p => p.index === want) ?? null;
    return pads[port] ?? null;
  }

  connectedGamepads(): Gamepad[] {
    return this.gamepads().filter((p): p is Gamepad => !!p && p.connected);
  }

  /** Poll gamepads for menu navigation; call once per animation frame. */
  pollMenu(): void {
    const now = performance.now();
    for (const gp of this.connectedGamepads()) {
      const prev = this.padPrev[gp.index] ?? new Set<string>();
      const cur = new Set<string>();
      const b = (i: number) => !!gp.buttons[i] && gp.buttons[i].pressed;
      const ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
      if (b(BTN.UP) || ay < -0.6) cur.add('up');
      if (b(BTN.DOWN) || ay > 0.6) cur.add('down');
      if (b(BTN.LEFT) || ax < -0.6) cur.add('left');
      if (b(BTN.RIGHT) || ax > 0.6) cur.add('right');
      if (b(BTN.A)) cur.add('ok');
      if (b(BTN.B)) cur.add('back');
      if (b(BTN.X)) cur.add('x');
      if (b(BTN.Y)) cur.add('y');
      if (b(BTN.START)) cur.add('start');
      if (b(BTN.BACK) || b(BTN.HOME)) cur.add('menu');
      if (b(BTN.LB) || (gp.buttons[BTN.LT]?.value ?? 0) > 0.6) cur.add('l');
      if (b(BTN.RB) || (gp.buttons[BTN.RT]?.value ?? 0) > 0.6) cur.add('r');
      for (const e of cur) {
        if (!prev.has(e)) {
          this.emit(e as MenuEvent);
          if (e === 'up' || e === 'down' || e === 'left' || e === 'right') this.repeat = { ev: e as MenuEvent, next: now + 380 };
          this.lastGamepadName = gp.id;
        }
      }
      if (this.repeat && prev.has(this.repeat.ev) && !cur.has(this.repeat.ev)) this.repeat = null;
      this.padPrev[gp.index] = cur;
    }
    if (this.repeat) {
      const stillHeld = this.isMenuHeld(this.repeat.ev);
      if (!stillHeld) this.repeat = null;
      else if (now >= this.repeat.next) { this.emit(this.repeat.ev); this.repeat.next = now + 110; }
    }
  }

  private isMenuHeld(ev: MenuEvent): boolean {
    for (const k of this.down) if (this.keyMenuEvent(k) === ev) return true;
    for (const set of Object.values(this.padPrev)) if (set.has(ev)) return true;
    return false;
  }

  /** Fill an emulated controller from the keyboard (port 0) and/or a gamepad. */
  updatePad(port: number, pad: PadState): void {
    let buttons = 0;
    let sx = 0, sy = 0, cx = 0, cy = 0, tl = 0, tr = 0;
    const gp = this.padFor(port);
    if (gp) {
      const b = (i: number) => !!gp.buttons[i] && gp.buttons[i].pressed;
      if (b(BTN.A)) buttons |= PAD.A;
      if (b(BTN.B)) buttons |= PAD.B;
      if (b(BTN.X)) buttons |= PAD.X;
      if (b(BTN.Y)) buttons |= PAD.Y;
      if (b(BTN.RB) || b(BTN.LB)) buttons |= PAD.Z;
      if (b(BTN.START)) buttons |= PAD.START;
      if (b(BTN.UP)) buttons |= PAD.UP;
      if (b(BTN.DOWN)) buttons |= PAD.DOWN;
      if (b(BTN.LEFT)) buttons |= PAD.LEFT;
      if (b(BTN.RIGHT)) buttons |= PAD.RIGHT;
      const lt = gp.buttons[BTN.LT]?.value ?? 0, rt = gp.buttons[BTN.RT]?.value ?? 0;
      tl = Math.max(tl, lt); tr = Math.max(tr, rt);
      if (lt > 0.92) buttons |= PAD.L;
      if (rt > 0.92) buttons |= PAD.R;
      const dz = (v: number) => Math.abs(v) < this.deadzone ? 0 : (v - Math.sign(v) * this.deadzone) / (1 - this.deadzone);
      sx = dz(gp.axes[0] ?? 0); sy = -dz(gp.axes[1] ?? 0);
      cx = dz(gp.axes[2] ?? 0); cy = -dz(gp.axes[3] ?? 0);
    }
    if (port === 0 && this.capture) {
      const k = (c: Control) => this.isDown(c);
      if (k('A')) buttons |= PAD.A;
      if (k('B')) buttons |= PAD.B;
      if (k('X')) buttons |= PAD.X;
      if (k('Y')) buttons |= PAD.Y;
      if (k('Z')) buttons |= PAD.Z;
      if (k('START')) buttons |= PAD.START;
      if (k('DUP')) buttons |= PAD.UP;
      if (k('DDOWN')) buttons |= PAD.DOWN;
      if (k('DLEFT')) buttons |= PAD.LEFT;
      if (k('DRIGHT')) buttons |= PAD.RIGHT;
      if (k('L')) { buttons |= PAD.L; tl = 1; }
      if (k('R')) { buttons |= PAD.R; tr = 1; }
      const half = k('HALF') ? 0.5 : 1;
      let kx = (k('SRIGHT') ? 1 : 0) - (k('SLEFT') ? 1 : 0);
      let ky = (k('SUP') ? 1 : 0) - (k('SDOWN') ? 1 : 0);
      if (kx && ky) { kx *= 0.7071; ky *= 0.7071; }
      if (kx || ky) { sx = kx * half; sy = ky * half; }
      const kcx = (k('CRIGHT') ? 1 : 0) - (k('CLEFT') ? 1 : 0);
      const kcy = (k('CUP') ? 1 : 0) - (k('CDOWN') ? 1 : 0);
      if (kcx || kcy) { cx = kcx; cy = kcy; }
    }
    if (port === 0) {
      const t = this.touch;
      buttons |= t.buttons;
      if (t.sx || t.sy) { sx = t.sx; sy = t.sy; }
      if (t.cx || t.cy) { cx = t.cx; cy = t.cy; }
      tl = Math.max(tl, t.l); tr = Math.max(tr, t.r);
      if (t.l >= 1) buttons |= PAD.L;
      if (t.r >= 1) buttons |= PAD.R;
    }
    const axis = (v: number) => Math.max(0, Math.min(255, Math.round(128 + Math.max(-1, Math.min(1, v)) * 100)));
    pad.buttons = buttons;
    pad.stickX = axis(sx); pad.stickY = axis(sy);
    pad.substickX = axis(cx); pad.substickY = axis(cy);
    pad.triggerL = Math.round(Math.min(1, tl) * 255);
    pad.triggerR = Math.round(Math.min(1, tr) * 255);
    pad.connected = port === 0 || !!gp;
  }

  /** Rumble the gamepad driving a port, if supported. */
  rumble(port: number, on: boolean): void {
    const gp = this.padFor(port) as any;
    const act = gp?.vibrationActuator;
    if (!act || !act.playEffect) return;
    if (on) act.playEffect('dual-rumble', { duration: 120, strongMagnitude: 0.6, weakMagnitude: 0.4 }).catch(() => { });
  }

  menuHeld(c: Control): boolean { return this.isDown(c); }
}
