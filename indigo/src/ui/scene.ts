// The menu's 3D world: the rolling-cube boot intro and the glass cube main menu.
import { mat4, perspective, lookAt, mul, trs, quatAxis, quatMul, slerp, ease, seg, Quat, Mat4 } from './math3d';
import type { Synth } from './sound';

const VS = `#version 300 es
in vec3 aPos; in vec3 aNrm;
uniform mat4 uProj, uView, uModel;
out vec3 vN; out vec3 vP; out vec3 vL;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vP = wp.xyz; vL = aPos;
  vN = normalize(mat3(uModel) * aNrm);
  gl_Position = uProj * uView * wp;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vP; in vec3 vL;
uniform vec3 uColor; uniform float uAlpha; uniform float uEmissive; uniform vec3 uEye; uniform float uRim; uniform float uGlow;
out vec4 o;
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uEye - vP);
  vec3 L = normalize(vec3(-0.45, 0.85, 0.55));
  float dif = max(dot(N, L), 0.0);
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 36.0);
  float fr = pow(1.0 - max(dot(N, V), 0.0), 2.5);
  vec3 base = uColor * (0.34 + 0.66 * dif) + vec3(0.85, 0.8, 1.0) * spec * 0.55 + uColor * uEmissive;
  // faint bevel highlight along the rounded edges
  float edge = smoothstep(0.38, 0.5, max(max(abs(vL.x), abs(vL.y)), abs(vL.z)) ) * smoothstep(0.30, 0.48, length(vL.xy) + length(vL.yz) + length(vL.zx) - 0.9);
  base += vec3(0.6, 0.55, 1.0) * fr * uRim + vec3(0.7) * edge * 0.08 * uRim;
  base += uGlow * vec3(0.55, 0.45, 1.0);
  o = vec4(base, clamp(uAlpha + fr * uRim * 0.45, 0.0, 1.0));
}`;
const BG_VS = `#version 300 es
in vec2 aPos; out vec2 uv;
void main() { uv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const BG_FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform vec3 uInner; uniform vec3 uOuter; uniform float uTime; uniform vec2 uRes; uniform float uLight;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  vec2 p = (uv - vec2(0.5, 0.52)) * vec2(uRes.x / uRes.y, 1.0);
  float r = length(p);
  vec3 c = mix(uInner, uOuter, smoothstep(0.0, 0.95, r));
  // slow drifting light bands
  float band = sin(p.x * 3.0 + uTime * 0.15) * sin(p.y * 2.3 - uTime * 0.11);
  c += uInner * 0.08 * band * uLight;
  c += (hash(uv * uRes + uTime) - 0.5) * 0.012;
  o = vec4(c, 1.0);
}`;

function program(gl: WebGL2RenderingContext, vs: string, fs: string, attrs: string[]): WebGLProgram {
  const p = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const sh = gl.createShader(t)!;
    gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
    gl.attachShader(p, sh);
  }
  attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  return p;
}

/** Rounded box mesh with unit size (-0.5..0.5). */
function roundedBox(seg = 10, radius = 0.12): { pos: Float32Array; nrm: Float32Array; idx: Uint16Array } {
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
  const faces: [number[], number[], number[]][] = [
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  const inner = 0.5 - radius;
  for (const [n, u, v] of faces) {
    const base = pos.length / 3;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * 2 - 1, b = (j / seg) * 2 - 1;
      const p = [0, 1, 2].map(k => (n[k] + u[k] * a + v[k] * b) * 0.5);
      const c = p.map(x => Math.max(-inner, Math.min(inner, x)));
      let d = p.map((x, k) => x - c[k]);
      const l = Math.hypot(d[0], d[1], d[2]) || 1;
      d = d.map(x => x / l);
      pos.push(c[0] + d[0] * radius, c[1] + d[1] * radius, c[2] + d[2] * radius);
      nrm.push(d[0], d[1], d[2]);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + 1, c = a + seg + 1, e = c + 1;
      idx.push(a, b, e, a, e, c);
    }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx) };
}

interface Item { m: Mat4; color: number[]; alpha: number; em: number; rim: number; glow: number; z: number; glass: boolean; }
interface Floater { p: number[]; v: number; q: Quat; spin: Quat; s: number; a: number; hue: number; }

export type SceneMode = 'off' | 'boot' | 'menu' | 'panel' | 'game';
export type MenuDir = 'up' | 'down' | 'left' | 'right';

const C = {
  indigo: [0.36, 0.29, 0.86], deep: [0.22, 0.16, 0.6], lilac: [0.66, 0.6, 1.0], core: [0.62, 0.52, 1.0],
  tile: [0.5, 0.42, 1.0], shadow: [0.02, 0.0, 0.08],
};
const RING: [number, number][] = [[-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0]];

export class Scene {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private bg: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private bgVao: WebGLVertexArrayObject;
  private count: number;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private ub: Record<string, WebGLUniformLocation | null> = {};
  mode: SceneMode = 'off';
  private t0 = performance.now();
  private modeT = 0;
  private raf = 0;
  private floaters: Floater[] = [];
  private cubeQ: Quat = quatAxis(1, 1, 0, 0.5);
  private cubeTarget: Quat | null = null;
  private turnFrom: Quat = [0, 0, 0, 1];
  private turnT = 1;
  private pulse = 0;
  private bootEvents = new Set<string>();
  onBootText: ((show: boolean) => void) | null = null;
  onBootDone: (() => void) | null = null;
  reducedMotion = false;

  constructor(private canvas: HTMLCanvasElement, private synth: Synth) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: false });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.prog = program(gl, VS, FS, ['aPos', 'aNrm']);
    this.bg = program(gl, BG_VS, BG_FS, ['aPos']);
    for (const n of ['uProj', 'uView', 'uModel', 'uColor', 'uAlpha', 'uEmissive', 'uEye', 'uRim', 'uGlow']) this.u[n] = gl.getUniformLocation(this.prog, n);
    for (const n of ['uInner', 'uOuter', 'uTime', 'uRes', 'uLight']) this.ub[n] = gl.getUniformLocation(this.bg, n);
    const box = roundedBox();
    this.count = box.idx.length;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, box.pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, box.nrm, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, box.idx, gl.STATIC_DRAW);
    this.bgVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.bgVao);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      this.floaters.push({
        p: [(rnd() - 0.5) * 16, (rnd() - 0.5) * 10, -4 - rnd() * 10],
        v: 0.08 + rnd() * 0.18,
        q: quatAxis(rnd(), rnd(), rnd(), rnd() * 6),
        spin: quatAxis(rnd() - 0.5, rnd(), rnd() - 0.5, 0.002 + rnd() * 0.004),
        s: 0.25 + rnd() * 0.65, a: 0.12 + rnd() * 0.2, hue: rnd(),
      });
    }
  }

  setMode(m: SceneMode): void {
    if (m === this.mode) return;
    const prev = this.mode;
    this.mode = m;
    this.modeT = this.now();
    if (m === 'boot') this.bootEvents.clear();
    if (m === 'menu' && prev !== 'panel') { this.cubeQ = quatAxis(1, 1, 0, 0.5); this.cubeTarget = null; }
    if (m === 'off' || m === 'game') { cancelAnimationFrame(this.raf); this.raf = 0; this.draw(); }
    else if (!this.raf) this.loop();
  }

  /** Turn the menu cube toward a direction (when the menu selection moves). */
  turn(dir: MenuDir): void {
    const axis = dir === 'up' ? [1, 0, 0] : dir === 'down' ? [-1, 0, 0] : dir === 'left' ? [0, 1, 0] : [0, -1, 0];
    const q = quatMul(quatAxis(axis[0], axis[1], axis[2], -Math.PI / 2), this.cubeTarget ?? this.cubeQ);
    this.turnFrom = this.cubeQ;
    this.cubeTarget = q;
    this.turnT = 0;
  }

  bump(): void { this.pulse = 1; }

  private now(): number { return (performance.now() - this.t0) / 1000; }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    this.draw();
  };

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr)), h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  private draw(): void {
    const gl = this.gl;
    this.resize();
    const W = this.canvas.width, H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    const t = this.now();
    const lt = t - this.modeT;
    // background
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(this.bg);
    let inner = [0.2, 0.13, 0.55], outer = [0.035, 0.02, 0.11], light = 1;
    if (this.mode === 'off' || this.mode === 'game') { inner = [0, 0, 0]; outer = [0, 0, 0]; light = 0; }
    if (this.mode === 'boot') {
      const k = ease.inOutCubic(seg(lt, 4.6, 6.4));
      inner = [0.02 + 0.18 * k, 0.01 + 0.12 * k, 0.05 + 0.5 * k];
      outer = [0.0 + 0.035 * k, 0.0 + 0.02 * k, 0.02 + 0.09 * k];
    }
    if (this.mode === 'panel') { inner = [0.14, 0.09, 0.4]; outer = [0.03, 0.015, 0.09]; }
    gl.uniform3fv(this.ub.uInner, inner); gl.uniform3fv(this.ub.uOuter, outer);
    gl.uniform1f(this.ub.uTime, t); gl.uniform2f(this.ub.uRes, W, H); gl.uniform1f(this.ub.uLight, light);
    gl.bindVertexArray(this.bgVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (this.mode === 'off' || this.mode === 'game') { gl.bindVertexArray(null); return; }

    const items: Item[] = [];
    let eye = [0, 0.35, 7.2], at = [0, 0, 0], fov = 0.72;
    const narrow = W / H < 0.9;
    if (this.mode === 'boot') {
      const k = ease.inOutCubic(seg(lt, 4.9, 6.2));
      const e0 = [0, 6.2, 7.6], a0 = [0, 0.2, 0];
      const e1 = [0, 0.35, narrow ? 10 : 7.2], a1 = [0, 0, 0];
      eye = e0.map((v, i) => v + (e1[i] - v) * k);
      at = a0.map((v, i) => v + (a1[i] - v) * k);
      this.bootItems(lt, items);
    } else {
      if (narrow) eye = [0, 0.35, 10];
      this.menuItems(t, lt, items, narrow);
    }
    const proj = perspective(fov, W / H, 0.1, 100);
    const view = lookAt(eye, at, [0, 1, 0]);
    // sort far to near
    for (const it of items) {
      const vx = view[2] * it.m[12] + view[6] * it.m[13] + view[10] * it.m[14] + view[14];
      it.z = vx;
    }
    items.sort((a, b) => a.z - b.z);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.uniformMatrix4fv(this.u.uProj, false, proj);
    gl.uniformMatrix4fv(this.u.uView, false, view);
    gl.uniform3fv(this.u.uEye, eye);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE);
    for (const it of items) {
      gl.uniformMatrix4fv(this.u.uModel, false, it.m);
      gl.uniform3fv(this.u.uColor, it.color);
      gl.uniform1f(this.u.uAlpha, it.alpha);
      gl.uniform1f(this.u.uEmissive, it.em);
      gl.uniform1f(this.u.uRim, it.rim);
      gl.uniform1f(this.u.uGlow, it.glow);
      if (it.glass) {
        gl.depthMask(false);
        gl.cullFace(gl.FRONT); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
        gl.cullFace(gl.BACK); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
        gl.depthMask(true);
      } else {
        gl.cullFace(gl.BACK);
        gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(null);
  }

  private floaterItems(t: number, items: Item[], fade = 1): void {
    for (const f of this.floaters) {
      f.q = quatMul(f.spin, f.q);
      const y = ((f.p[1] + t * f.v + 6) % 12 + 12) % 12 - 6;
      const col = f.hue < 0.5 ? C.indigo : f.hue < 0.8 ? C.lilac : C.deep;
      items.push({ m: trs([f.p[0], y, f.p[2]], f.q, [f.s, f.s, f.s]), color: col, alpha: f.a * fade, em: 0.15, rim: 0.9, glow: 0, z: 0, glass: true });
    }
  }

  private menuItems(t: number, lt: number, items: Item[], narrow: boolean): void {
    const fadeIn = this.mode === 'menu' ? Math.min(1, lt / 0.6) : 1;
    this.floaterItems(t, items, fadeIn);
    // the big cube: turns toward the selected option, otherwise drifts slowly
    if (this.cubeTarget) {
      this.turnT = Math.min(1, this.turnT + 1 / 22);
      this.cubeQ = slerp(this.turnFrom, this.cubeTarget, ease.outBack(this.turnT));
      if (this.turnT >= 1) { this.cubeQ = this.cubeTarget; this.cubeTarget = null; }
    } else if (!this.reducedMotion) {
      this.cubeQ = quatMul(quatAxis(0.2, 1, 0.1, 0.0035), this.cubeQ);
    }
    this.pulse *= 0.92;
    const panel = this.mode === 'panel';
    const bob = this.reducedMotion ? 0 : Math.sin(t * 1.3) * 0.06;
    const pos = panel ? (narrow ? [0, 3.2, -3] : [-4.6, 0.6, -3]) : [0, bob + (narrow ? 0.9 : 0), 0];
    const s = (panel ? 1.5 : (narrow ? 1.9 : 1.55)) * (1 + this.pulse * 0.06);
    items.push({ m: trs(pos, this.cubeQ, [s, s, s]), color: C.indigo, alpha: 0.32, em: 0.25, rim: 1.25, glow: this.pulse * 0.25, z: 0, glass: true });
    const coreQ = quatMul(quatAxis(1, 0.3, 0, -t * 0.6), quatAxis(0, 1, 0, t * 0.4));
    const cs = s * 0.36;
    items.push({ m: trs(pos, coreQ, [cs, cs, cs]), color: C.core, alpha: 0.95, em: 0.55 + 0.15 * Math.sin(t * 2.1), rim: 0.6, glow: 0.12 + this.pulse * 0.4, z: 0, glass: false });
  }

  private sfx(key: string, fn: () => void): void {
    if (this.bootEvents.has(key)) return;
    this.bootEvents.add(key);
    fn();
  }

  private bootItems(lt: number, items: Item[]): void {
    const synth = this.synth;
    const tiles = new Map<string, number>(); // lit time per tile
    // ---- drop
    const tDrop0 = 0.35, tDrop1 = 1.0;
    let cubePos = [-1, 0.5, 1];
    let cubeQ: Quat = [0, 0, 0, 1];
    if (lt < tDrop1) {
      const k = ease.outBounce(seg(lt, tDrop0, tDrop1));
      cubePos = [-1, 0.5 + (1 - k) * 5.5, 1];
      cubeQ = quatAxis(0, 1, 0, (1 - k) * 1.2);
    }
    if (lt >= 0.68) { tiles.set('-1,1', 0.68); this.sfx('land', () => synth.thud()); }
    // ---- rolls around the ring
    let tRoll = 1.1;
    const notes = [0, 2, 4, 7, 9, 12, 14, 16];
    let gx = -1, gz = 1;
    for (let k = 1; k < RING.length; k++) {
      const d = 0.3 - k * 0.012;
      const [nx, nz] = RING[k];
      if (lt >= tRoll) {
        const p = ease.inOutCubic(seg(lt, tRoll, tRoll + d));
        const dx = nx - gx, dz = nz - gz;
        const axis = [dz, 0, -dx];
        const q = quatAxis(axis[0], axis[1], axis[2], (Math.PI / 2) * p);
        const pivot = [gx + dx * 0.5, 0, gz + dz * 0.5];
        const rel = [gx - pivot[0], 0.5, gz - pivot[2]];
        const r = rotate(q, rel);
        cubePos = [pivot[0] + r[0], pivot[1] + r[1], pivot[2] + r[2]];
        cubeQ = quatMul(q, cubeQ);
        if (p >= 1) {
          gx = nx; gz = nz; cubePos = [gx, 0.5, gz];
          tiles.set(`${nx},${nz}`, tRoll + d);
          this.sfx('roll' + k, () => synth.note(notes[k], 0.18, 'tick'));
        }
      }
      if (lt < tRoll + d) break;
      tRoll += d + 0.05;
    }
    const ringDone = 1.1 + Array.from({ length: 7 }, (_, k) => 0.3 - (k + 1) * 0.012 + 0.05).reduce((a, b) => a + b, 0);
    // ---- hop into the middle
    const tHop0 = ringDone + 0.1, tHop1 = tHop0 + 0.5;
    if (lt >= tHop0) {
      const p = seg(lt, tHop0, tHop1);
      const e = ease.inOutCubic(p);
      cubePos = [-1 + e, 0.5 + Math.sin(p * Math.PI) * 1.4, 0];
      cubeQ = quatAxis(0, 1, 0, e * Math.PI);
      this.sfx('hop', () => synth.whoosh());
      if (p >= 1) { tiles.set('0,0', tHop1); this.sfx('mid', () => synth.note(19, 0.3, 'bell')); }
    }
    // ---- the cube of cubes assembles
    const tRise = tHop1 + 0.15;
    const tLayers = tRise + 0.45;
    const tMerge = tLayers + 0.55;
    if (lt >= tRise) this.sfx('rise', () => synth.note(12, 0.4, 'pad'));
    if (lt >= tLayers) this.sfx('layers', () => synth.note(16, 0.4, 'pad'));
    if (lt >= tMerge) this.sfx('chord', () => synth.chord());
    if (lt >= tMerge + 0.25) this.sfx('text', () => this.onBootText && this.onBootText(true));
    if (lt >= tMerge + 2.3) this.sfx('done', () => this.onBootDone && this.onBootDone());

    const merge = ease.inOutCubic(seg(lt, tMerge, tMerge + 1.2));
    const groupQ = quatAxis(1, 1.2, 0.2, merge * 2.3);
    const center = [0, 0.5 * (1 - merge), 0];
    const groupScale = 1 - merge * (1 - 1.55 / 3);
    const place = (p: number[]) => {
      const r = rotate(groupQ, [p[0], p[1] - 0.5, p[2]]);
      return [center[0] + r[0] * groupScale, center[1] + r[1] * groupScale, center[2] + r[2] * groupScale];
    };
    const unitAlpha = 1 - seg(lt, tMerge + 0.2, tMerge + 1.0);

    // floor tiles (before they rise)
    const rise = ease.outBack(seg(lt, tRise, tRise + 0.45));
    for (const [key, at] of tiles) {
      const [x, z] = key.split(',').map(Number);
      const isCenter = x === 0 && z === 0;
      if (isCenter) continue;
      const glow = Math.max(0, 1 - (lt - at) * 1.6);
      const h = 0.04 + (lt >= tRise ? rise * 0.96 : 0);
      const pos = place([x, h / 2, z]);
      items.push({ m: trs(pos, quatMul(groupQ, [0, 0, 0, 1]), [0.94 * groupScale, h * groupScale, 0.94 * groupScale]), color: C.tile, alpha: (lt >= tRise ? 0.3 : 0.75) * unitAlpha, em: 0.5 + glow, rim: 1.0, glow: glow * 0.5, z: 0, glass: lt >= tRise });
    }
    // top and bottom layers
    if (lt >= tLayers) {
      const k = ease.outCubic(seg(lt, tLayers, tLayers + 0.5));
      for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
        const top = place([x, 1.5 + (1 - k) * 3, z]);
        const bot = place([x, -0.5 - (1 - k) * 3, z]);
        for (const p of [top, bot]) items.push({ m: trs(p, groupQ, [0.94 * groupScale, 0.94 * groupScale, 0.94 * groupScale]), color: C.indigo, alpha: 0.26 * k * unitAlpha, em: 0.3, rim: 1.0, glow: 0, z: 0, glass: true });
      }
    }
    // shadow under the small cube while it is on the floor
    if (lt < tRise) {
      const hgt = Math.max(0, cubePos[1] - 0.5);
      const ss = Math.max(0.3, 1 - hgt * 0.15);
      items.push({ m: trs([cubePos[0], 0.005, cubePos[2]], [0, 0, 0, 1], [ss, 0.01, ss]), color: C.shadow, alpha: 0.5 / (1 + hgt), em: 0, rim: 0, glow: 0, z: -999, glass: false });
    }
    // the small (core) cube
    const corePos = lt >= tHop1 ? place([0, 0.5, 0]) : cubePos;
    const coreScale = lt >= tHop1 ? (0.92 + merge * (1.55 * 0.36 - 0.92)) * 1 : 0.92;
    const coreQ = lt >= tHop1 ? quatMul(groupQ, cubeQ) : cubeQ;
    items.push({ m: trs(corePos, coreQ, [coreScale, coreScale, coreScale]), color: C.core, alpha: 1, em: 0.45 + (lt >= tHop1 ? 0.3 : 0), rim: 0.6, glow: lt >= tHop1 ? 0.15 : 0.05, z: 0, glass: false });
    // the big glass cube fading in
    if (merge > 0) {
      const s = 1.55;
      items.push({ m: trs([0, center[1], 0], groupQ, [s * (0.9 + 0.1 * merge), s * (0.9 + 0.1 * merge), s * (0.9 + 0.1 * merge)]), color: C.indigo, alpha: 0.32 * merge, em: 0.25, rim: 1.25 * merge, glow: 0, z: 0, glass: true });
      this.cubeQ = groupQ;
    }
    if (lt > tMerge + 0.6) this.floaterItems(lt, items, seg(lt, tMerge + 0.6, tMerge + 2));
  }
}

function rotate(q: Quat, v: number[]): number[] {
  const [x, y, z, w] = q;
  const ix = w * v[0] + y * v[2] - z * v[1];
  const iy = w * v[1] + z * v[0] - x * v[2];
  const iz = w * v[2] + x * v[1] - y * v[0];
  const iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}

export { mat4 };
