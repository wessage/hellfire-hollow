// WebGL2 backend for the GX pipeline: EFB render target, batching, textures and EFB copies.
import type { GxBackend } from './commands';
import type { GxState } from './state';
import type { Memory } from '../memory';
import { VertexLoader, VSTRIDE, VOFF } from './vertex';
import { vertexShader, fragmentShader, vertexKey, fragmentKey } from './shaders';
import { decodeTexture, textureSize, isPaletted, hashBytes, TF } from './texture';

const EFB_W = 640, EFB_H = 528;
const MAX_VERTS = 65536 * 2;
const MAX_IDX = MAX_VERTS * 3;

interface Prog { prog: WebGLProgram; texLoc: (WebGLUniformLocation | null)[]; texMask: number; }
interface TexEntry { tex: WebGLTexture; hash: number; checked: number; w: number; h: number; }

const ATTRS = ['aPos', 'aNrm', 'aBin', 'aTan', 'aCol0', 'aCol1', 'aTex01', 'aTex23', 'aTex45', 'aTex67', 'aMtx0', 'aMtx1', 'aMtx2'];

const COPY_VS = `#version 300 es
in vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;
const XFB_FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D efb;
uniform ivec4 src;     // x, y, w, h
uniform float yScale;  // source rows per output row
uniform vec3 filt;     // weights of previous, current and next row
uniform float gamma;
uniform int rgbOut;     // 1: write RGB (virtual XFB), 0: write packed YUYV
uniform int outH;
out vec4 o;
vec3 px(int x, float fy) {
  int y = int(fy);
  vec3 a = texelFetch(efb, ivec2(x, clamp(y - 1, 0, ${EFB_H - 1})), 0).rgb;
  vec3 b = texelFetch(efb, ivec2(x, clamp(y, 0, ${EFB_H - 1})), 0).rgb;
  vec3 c = texelFetch(efb, ivec2(x, clamp(y + 1, 0, ${EFB_H - 1})), 0).rgb;
  vec3 r = clamp(a * filt.x + b * filt.y + c * filt.z, 0.0, 1.0);
  return gamma != 1.0 ? pow(r, vec3(1.0 / gamma)) : r;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (rgbOut == 1) {
    int line = outH - 1 - p.y;
    o = vec4(px(src.x + p.x, float(src.y) + floor(float(line) * yScale)), 1.0);
    return;
  }
  float fy = float(src.y) + floor(float(p.y) * yScale);
  vec3 c0 = px(src.x + p.x * 2, fy), c1 = px(src.x + p.x * 2 + 1, fy);
  float y0 = dot(c0, vec3(0.257, 0.504, 0.098)) + 0.0627;
  float y1 = dot(c1, vec3(0.257, 0.504, 0.098)) + 0.0627;
  vec3 m = (c0 + c1) * 0.5;
  float u = dot(m, vec3(-0.148, -0.291, 0.439)) + 0.502;
  float v = dot(m, vec3(0.439, -0.368, -0.071)) + 0.502;
  o = vec4(y0, u, y1, v);
}`;
const DEPTH_FS = `#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D dep;
uniform ivec4 src;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float d = texelFetch(dep, ivec2(src.x + p.x, src.y + p.y), 0).r;
  uint z = uint(clamp(d, 0.0, 1.0) * 16777215.0);
  o = vec4(float((z >> 16) & 255u), float((z >> 8) & 255u), float(z & 255u), 255.0) / 255.0;
}`;

function compile(gl: WebGL2RenderingContext, vs: string, fs: string, attrs: string[]): WebGLProgram {
  const p = gl.createProgram()!;
  for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(t)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      throw new Error('GX shader compile failed: ' + log + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
    }
    gl.attachShader(p, s);
  }
  attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('GX program link failed: ' + gl.getProgramInfoLog(p));
  return p;
}

const BLEND_SRC = [0, 1, 0x0306, 0x0307, 0x0302, 0x0303, 0x0304, 0x0305]; // ZERO ONE DST_COLOR 1-DST_COLOR SRC_A 1-SRC_A DST_A 1-DST_A
const BLEND_DST = [0, 1, 0x0300, 0x0301, 0x0302, 0x0303, 0x0304, 0x0305]; // ZERO ONE SRC_COLOR 1-SRC_COLOR ...
const DEPTH_FUNC = [0x0200, 0x0201, 0x0202, 0x0203, 0x0204, 0x0205, 0x0206, 0x0207]; // NEVER LESS EQUAL LEQUAL GREATER NOTEQUAL GEQUAL ALWAYS

export class GxRenderer implements GxBackend {
  private st!: GxState;
  private mem!: Memory;
  private loader!: VertexLoader;
  private efbTex: WebGLTexture;
  private efbDepth: WebGLTexture;
  private efbFbo: WebGLFramebuffer;
  private vbo: WebGLBuffer;
  private ibo: WebGLBuffer;
  private vao: WebGLVertexArrayObject;
  private vbuf = new ArrayBuffer(MAX_VERTS * VSTRIDE);
  private vf32 = new Float32Array(this.vbuf);
  private vu8 = new Uint8Array(this.vbuf);
  private tri = new Uint32Array(MAX_IDX);
  private lines = new Uint32Array(MAX_IDX);
  private points = new Uint32Array(MAX_VERTS);
  private nv = 0; private nt = 0; private nl = 0; private np = 0;
  private hasNormal = false;
  private progs = new Map<string, Prog>();
  private xfUbo: WebGLBuffer;
  private psUbo: WebGLBuffer;
  private xfData = new Float32Array(208 * 4);
  private psData = new ArrayBuffer(64 * 16);
  private psF32 = new Float32Array(this.psData);
  private psI32 = new Int32Array(this.psData);
  private xfSeen = -1;
  private texCache = new Map<string, TexEntry>();
  private samplers = new Map<string, WebGLSampler>();
  private frame = 0;
  private dummyTex: WebGLTexture;
  private quadVao: WebGLVertexArrayObject;
  private xfbProg: WebGLProgram;
  private depthProg: WebGLProgram;
  private copyFbo: WebGLFramebuffer;
  private copyTex: WebGLTexture;
  private copyW = 0; private copyH = 0;
  private failed = new Set<string>();
  /** EFB copies to the XFB kept on the GPU, by destination address */
  private vxfb = new Map<number, { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number; hash: number; stride: number; used: number }>();
  /** when true, XFB copies are read back into emulated RAM (slow, exact) */
  accurateXfb = false;
  stats = { draws: 0, tris: 0, flushes: 0, copies: 0, textures: 0 };

  constructor(private gl: WebGL2RenderingContext, private log: (m: string) => void) {
    // EFB: color + depth textures
    this.efbTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.efbTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, EFB_W, EFB_H);
    this.efbDepth = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.efbDepth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, EFB_W, EFB_H);
    for (const t of [this.efbTex, this.efbDepth]) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    this.efbFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.efbFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.efbTex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.efbDepth, 0);
    gl.viewport(0, 0, EFB_W, EFB_H);
    gl.clearColor(0, 0, 0, 1); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // geometry buffers
    this.vbo = gl.createBuffer()!;
    this.ibo = gl.createBuffer()!;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.vbuf.byteLength, gl.DYNAMIC_DRAW);
    const fattr = (i: number, n: number, off: number) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, VSTRIDE, off); };
    fattr(0, 3, VOFF.POS); fattr(1, 3, VOFF.NRM); fattr(2, 3, VOFF.BIN); fattr(3, 3, VOFF.TAN);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, VSTRIDE, VOFF.COL0);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, true, VSTRIDE, VOFF.COL1);
    for (let i = 0; i < 4; i++) fattr(6 + i, 4, VOFF.TEX + i * 16);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(10 + i); gl.vertexAttribPointer(10 + i, 4, gl.UNSIGNED_BYTE, false, VSTRIDE, VOFF.MTX + i * 4); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, MAX_IDX * 4, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
    this.xfUbo = gl.createBuffer()!;
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.xfUbo);
    gl.bufferData(gl.UNIFORM_BUFFER, this.xfData.byteLength, gl.DYNAMIC_DRAW);
    this.psUbo = gl.createBuffer()!;
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.psUbo);
    gl.bufferData(gl.UNIFORM_BUFFER, this.psData.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    this.dummyTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.dummyTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    // full-screen helpers for EFB copies
    this.quadVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.quadVao);
    const qb = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.xfbProg = compile(gl, COPY_VS, XFB_FS, ['aPos']);
    this.depthProg = compile(gl, COPY_VS, DEPTH_FS, ['aPos']);
    this.copyFbo = gl.createFramebuffer()!;
    this.copyTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /** Called by the display after it used the shared GL context. */
  contextTouched(): void { this.forgetBindings(); }

  attach(st: GxState, mem: Memory): void {
    this.st = st;
    this.mem = mem;
    this.loader = new VertexLoader(st, mem.dv);
  }

  // ------------------------------------------------------------------ geometry

  draw(prim: number, vat: number, data: Uint8Array, off: number, count: number, stride: number): void {
    if (!this.st) return;
    const plan = this.loader.getPlan(vat);
    if (!plan.posType) return;
    if (this.nv + count > MAX_VERTS || this.nt + count * 3 > MAX_IDX || this.nl + count * 2 > MAX_IDX) this.flush();
    if (count > MAX_VERTS) count = MAX_VERTS;
    if (this.nv === 0) this.hasNormal = plan.hasNormal;
    else if (plan.hasNormal !== this.hasNormal) { this.flush(); this.hasNormal = plan.hasNormal; }
    const base = this.nv;
    this.loader.decode(plan, data, off, count, stride, this.vf32, this.vu8, base);
    this.nv += count;
    this.stats.draws++;
    const t = this.tri;
    let n = this.nt;
    switch (prim) {
      case 0x80: case 0x88: // quads
        for (let i = 0; i + 3 < count; i += 4) {
          const a = base + i;
          t[n++] = a; t[n++] = a + 1; t[n++] = a + 2;
          t[n++] = a; t[n++] = a + 2; t[n++] = a + 3;
        }
        break;
      case 0x90: // triangles
        for (let i = 0; i + 2 < count; i += 3) { t[n++] = base + i; t[n++] = base + i + 1; t[n++] = base + i + 2; }
        break;
      case 0x98: // triangle strip
        for (let i = 0; i + 2 < count; i++) {
          if (i & 1) { t[n++] = base + i + 1; t[n++] = base + i; t[n++] = base + i + 2; }
          else { t[n++] = base + i; t[n++] = base + i + 1; t[n++] = base + i + 2; }
        }
        break;
      case 0xA0: // triangle fan
        for (let i = 1; i + 1 < count; i++) { t[n++] = base; t[n++] = base + i; t[n++] = base + i + 1; }
        break;
      case 0xA8: // lines
        for (let i = 0; i + 1 < count; i += 2) { this.lines[this.nl++] = base + i; this.lines[this.nl++] = base + i + 1; }
        break;
      case 0xB0: // line strip
        for (let i = 0; i + 1 < count; i++) { this.lines[this.nl++] = base + i; this.lines[this.nl++] = base + i + 1; }
        break;
      case 0xB8: // points
        for (let i = 0; i < count; i++) this.points[this.np++] = base + i;
        break;
    }
    this.stats.tris += (n - this.nt) / 3;
    this.nt = n;
  }

  flush(): void {
    if (!this.nv) return;
    if (!this.nt && !this.nl && !this.np) { this.nv = 0; return; }
    const gl = this.gl;
    this.stats.flushes++;
    let prog: Prog | null = null;
    try { prog = this.program(); } catch (e) {
      const msg = (e as Error).message;
      if (!this.failed.has(msg.slice(0, 200))) { this.failed.add(msg.slice(0, 200)); this.log(msg.slice(0, 2000)); }
    }
    if (!prog) { this.nv = this.nt = this.nl = this.np = 0; return; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.efbFbo);
    this.applyState();
    gl.useProgram(prog.prog);
    this.uploadUniforms(prog);
    this.bindTextures(prog);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vu8, 0, this.nv * VSTRIDE);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    if (this.nt) {
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, this.tri, 0, this.nt);
      gl.drawElements(gl.TRIANGLES, this.nt, gl.UNSIGNED_INT, 0);
    }
    if (this.nl) {
      gl.disable(gl.CULL_FACE);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, this.lines, 0, this.nl);
      gl.drawElements(gl.LINES, this.nl, gl.UNSIGNED_INT, 0);
    }
    if (this.np) {
      gl.disable(gl.CULL_FACE);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, this.points, 0, this.np);
      gl.drawElements(gl.POINTS, this.np, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);
    this.nv = this.nt = this.nl = this.np = 0;
  }

  private program(): Prog {
    const vk = vertexKey(this.st, this.hasNormal), fk = fragmentKey(this.st);
    const key = vk + '#' + fk;
    let p = this.progs.get(key);
    if (p) return p;
    const gl = this.gl;
    const prog = compile(gl, vertexShader(this.st, this.hasNormal), fragmentShader(this.st), ATTRS);
    const xi = gl.getUniformBlockIndex(prog, 'XF');
    if (xi !== gl.INVALID_INDEX) gl.uniformBlockBinding(prog, xi, 0);
    const pi = gl.getUniformBlockIndex(prog, 'PS');
    if (pi !== gl.INVALID_INDEX) gl.uniformBlockBinding(prog, pi, 1);
    const texLoc = Array.from({ length: 8 }, (_, i) => gl.getUniformLocation(prog, 'tex' + i));
    let texMask = 0;
    gl.useProgram(prog);
    texLoc.forEach((l, i) => { if (l) { texMask |= 1 << i; gl.uniform1i(l, i); } });
    p = { prog, texLoc, texMask };
    this.progs.set(key, p);
    return p;
  }

  // ------------------------------------------------------------------ fixed-function state

  private glCache = new Map<string, string>();
  private same(key: string, val: string): boolean {
    if (this.glCache.get(key) === val) return true;
    this.glCache.set(key, val);
    return false;
  }

  private applyState(): void {
    const gl = this.gl, st = this.st, bp = st.bp, xf = st.xfRegF32;
    const sig = `${bp[0x59]}|${xf[0x1A]}|${xf[0x1B]}|${xf[0x1C]}|${xf[0x1D]}|${xf[0x1E]}|${xf[0x1F]}|${bp[0x20]}|${bp[0x21]}|${bp[0x00] & 0xC000}|${bp[0x40]}|${bp[0x41]}|${bp[0x43] & 7}`;
    if (this.same('state', sig)) return;
    // viewport (offsets include the hardware's 342 bias, cancelled by the scissor offset)
    const so = bp[0x59];
    const sox = (so & 0x3FF) * 2, soy = ((so >>> 10) & 0x3FF) * 2;
    const xs = xf[0x1A], ys = xf[0x1B], zs = xf[0x1C], xo = xf[0x1D], yo = xf[0x1E], zo = xf[0x1F];
    let vx = xo - Math.abs(xs) - sox, vy = yo - Math.abs(ys) - soy;
    const vw = Math.abs(2 * xs), vh = Math.abs(2 * ys);
    if (!isFinite(vx) || !isFinite(vy) || vw < 1 || vh < 1) { vx = 0; vy = 0; }
    gl.viewport(Math.round(vx), Math.round(vy), Math.max(1, Math.round(vw)) || EFB_W, Math.max(1, Math.round(vh)) || EFB_H);
    const near = (zo - zs) / 16777216, far = zo / 16777216;
    gl.depthRange(Math.min(1, Math.max(0, near)), Math.min(1, Math.max(0, far)));
    // scissor
    const tl = bp[0x20], br = bp[0x21];
    const x0 = ((tl >>> 12) & 0x7FF) - sox, y0 = (tl & 0x7FF) - soy;
    const x1 = ((br >>> 12) & 0x7FF) - sox + 1, y1 = (br & 0x7FF) - soy + 1;
    gl.enable(gl.SCISSOR_TEST);
    const sx = Math.max(0, x0), sy = Math.max(0, y0);
    gl.scissor(sx, sy, Math.max(0, Math.min(EFB_W, x1) - sx), Math.max(0, Math.min(EFB_H, y1) - sy));
    // culling
    const cull = (bp[0x00] >>> 14) & 3;
    if (cull === 0) gl.disable(gl.CULL_FACE);
    else { gl.enable(gl.CULL_FACE); gl.cullFace(cull === 1 ? gl.BACK : cull === 2 ? gl.FRONT : gl.FRONT_AND_BACK); }
    // depth
    const z = bp[0x40];
    if (z & 1) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(DEPTH_FUNC[(z >>> 1) & 7]); gl.depthMask((z & 0x10) !== 0); }
    else { gl.disable(gl.DEPTH_TEST); gl.depthMask(false); }
    // blending / logic ops / write masks
    const bm = bp[0x41];
    const pixFmt = bp[0x43] & 7;
    const hasAlpha = pixFmt === 1;
    let colorOn = (bm & 8) !== 0;
    const alphaOn = (bm & 0x10) !== 0 && hasAlpha;
    const fixDst = (f: number) => (!hasAlpha && f === 6) ? 1 : (!hasAlpha && f === 7) ? 0 : f;
    if (bm & 1) {
      gl.enable(gl.BLEND);
      if (bm & 0x800) { gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); }
      else {
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFunc(BLEND_SRC[fixDst((bm >>> 8) & 7)], BLEND_DST[fixDst((bm >>> 5) & 7)]);
      }
    } else if (bm & 2) {
      // logic ops have no WebGL equivalent; emulate the common ones with blending
      const op = (bm >>> 12) & 15;
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
      switch (op) {
        case 0: gl.blendFunc(gl.ZERO, gl.ZERO); break;                    // clear
        case 5: gl.blendFunc(gl.ZERO, gl.ONE); break;                     // noop
        case 7: case 14: gl.blendFunc(gl.ONE, gl.ONE); break;             // or / nand-ish
        case 10: case 12: gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ZERO); break; // invert
        case 15: gl.blendFunc(gl.ONE, gl.ONE); break;                     // set
        default: gl.disable(gl.BLEND);                                     // copy and others
      }
    } else gl.disable(gl.BLEND);
    if (!colorOn && !alphaOn) colorOn = false;
    gl.colorMask(colorOn, colorOn, colorOn, alphaOn);
  }

  private uploadUniforms(_p: Prog): void {
    const gl = this.gl, st = this.st;
    if (st.xfVersion !== this.xfSeen) {
      this.xfSeen = st.xfVersion;
      const d = this.xfData, m = st.xfF32, u = st.xfU32, r = st.xfRegF32, ru = st.xfRegU32;
      d.set(m.subarray(0, 256), 0);                                   // pm: 64 rows
      for (let i = 0; i < 32; i++) {                                  // nm: 32 rows of 3
        d[256 + i * 4] = m[0x400 + i * 3]; d[256 + i * 4 + 1] = m[0x401 + i * 3]; d[256 + i * 4 + 2] = m[0x402 + i * 3]; d[256 + i * 4 + 3] = 0;
      }
      d.set(m.subarray(0x500, 0x600), 384);                           // tm: 64 rows
      const L = 640;
      for (let i = 0; i < 8; i++) {
        const b = 0x600 + i * 16;
        const c = u[b + 3];
        d[L + i * 4] = (c >>> 24) / 255; d[L + i * 4 + 1] = ((c >>> 16) & 255) / 255; d[L + i * 4 + 2] = ((c >>> 8) & 255) / 255; d[L + i * 4 + 3] = (c & 255) / 255;
        for (let k = 0; k < 3; k++) {
          d[L + 32 + i * 4 + k] = m[b + 4 + k];
          d[L + 64 + i * 4 + k] = m[b + 7 + k];
          d[L + 96 + i * 4 + k] = m[b + 10 + k];
          d[L + 128 + i * 4 + k] = m[b + 13 + k];
        }
      }
      const col = (v: number, o: number) => { d[o] = (v >>> 24) / 255; d[o + 1] = ((v >>> 16) & 255) / 255; d[o + 2] = ((v >>> 8) & 255) / 255; d[o + 3] = (v & 255) / 255; };
      col(ru[0x0A], 800); col(ru[0x0B], 804); col(ru[0x0C], 808); col(ru[0x0D], 812);
      const P = 816, p = [r[0x20], r[0x21], r[0x22], r[0x23], r[0x24], r[0x25]];
      d.fill(0, P, P + 16);
      if (ru[0x26] & 1) { // orthographic
        d[P] = p[0]; d[P + 3] = p[1]; d[P + 5] = p[2]; d[P + 7] = p[3]; d[P + 10] = p[4]; d[P + 11] = p[5]; d[P + 15] = 1;
      } else {
        d[P] = p[0]; d[P + 2] = p[1]; d[P + 5] = p[2]; d[P + 6] = p[3]; d[P + 10] = p[4]; d[P + 11] = p[5]; d[P + 14] = -1;
      }
      gl.bindBuffer(gl.UNIFORM_BUFFER, this.xfUbo);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);
    }
    // pixel uniforms
    const bp = st.bp, f = this.psF32, i32 = this.psI32;
    const s11 = (v: number) => ((v << 21) >> 21) / 255;
    for (let k = 0; k < 4; k++) {
      const ra = this.tevReg[k * 2], bg = this.tevReg[k * 2 + 1];
      f[k * 4] = s11(ra & 0x7FF); f[k * 4 + 3] = s11((ra >>> 12) & 0x7FF);
      f[k * 4 + 2] = s11(bg & 0x7FF); f[k * 4 + 1] = s11((bg >>> 12) & 0x7FF);
      const kra = this.konstReg[k * 2], kbg = this.konstReg[k * 2 + 1];
      f[16 + k * 4] = (kra & 0xFF) / 255; f[16 + k * 4 + 3] = ((kra >>> 12) & 0xFF) / 255;
      f[16 + k * 4 + 2] = (kbg & 0xFF) / 255; f[16 + k * 4 + 1] = ((kbg >>> 12) & 0xFF) / 255;
    }
    for (let t = 0; t < 8; t++) {
      const ss = bp[0x30 + t * 2], ts = bp[0x31 + t * 2];
      f[32 + t * 4] = (ss & 0xFFFF) + 1; f[32 + t * 4 + 1] = (ts & 0xFFFF) + 1;
      const img0 = bp[t < 4 ? 0x88 + t : 0xA8 + t - 4];
      f[64 + t * 4] = (img0 & 0x3FF) + 1; f[64 + t * 4 + 1] = ((img0 >>> 10) & 0x3FF) + 1;
    }
    const ac = bp[0xF3];
    f[96] = ac & 0xFF; f[97] = (ac >>> 8) & 0xFF;
    const fl = (v: number) => { const b = ((((v >>> 19) & 1) << 31) | (((v >>> 11) & 0xFF) << 23) | ((v & 0x7FF) << 12)) >>> 0; this.cv.setUint32(0, b); return this.cv.getFloat32(0); };
    f[100] = fl(bp[0xEE]); f[101] = fl(bp[0xF1]); f[102] = bp[0xEF] & 0xFFFFFF; f[103] = Math.pow(2, bp[0xF0] & 31);
    const fc = bp[0xF2];
    f[104] = ((fc >>> 16) & 255) / 255; f[105] = ((fc >>> 8) & 255) / 255; f[106] = (fc & 255) / 255; f[107] = 1;
    for (let m = 0; m < 3; m++) {
      const c0 = bp[0x06 + m * 3], c1 = bp[0x07 + m * 3], c2 = bp[0x08 + m * 3];
      const sx = (v: number) => (v << 21) >> 21;
      const scale = ((c0 >>> 22) & 3) | (((c1 >>> 22) & 3) << 2) | (((c2 >>> 22) & 3) << 4);
      const o = 108 + m * 8;
      i32[o] = sx(c0 & 0x7FF); i32[o + 1] = sx(c1 & 0x7FF); i32[o + 2] = sx(c2 & 0x7FF); i32[o + 3] = 17 - scale;
      i32[o + 4] = sx((c0 >>> 11) & 0x7FF); i32[o + 5] = sx((c1 >>> 11) & 0x7FF); i32[o + 6] = sx((c2 >>> 11) & 0x7FF); i32[o + 7] = 17 - scale;
      i32[132 + m * 4] = 17 - scale;
    }
    f[148] = (bp[0x42] & 0xFF) / 255;
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.psUbo);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.psF32, 0, 152);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.xfUbo);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, this.psUbo);
  }
  private cv = new DataView(new ArrayBuffer(4));
  /** TEV color registers and konst colors latched from BP writes (raw 'RA' and 'BG' halves) */
  private tevReg = new Uint32Array(8);
  private konstReg = new Uint32Array(8);

  /** Track TEV register writes (they share BP addresses between registers and konst colors). */
  noteBp(reg: number, v: number): void {
    if (reg >= 0xE0 && reg <= 0xE7) {
      const idx = reg - 0xE0;
      if (v & 0x800000) this.konstReg[idx] = v;
      else this.tevReg[idx] = v;
    }
  }

  // ------------------------------------------------------------------ textures

  private boundTex: (WebGLTexture | null)[] = [null, null, null, null, null, null, null, null];
  private boundSampler: (WebGLSampler | null)[] = [null, null, null, null, null, null, null, null];

  private bindTextures(p: Prog): void {
    const gl = this.gl, bp = this.st.bp;
    for (let t = 0; t < 8; t++) {
      if (!(p.texMask & (1 << t))) continue;
      const hi = t >= 4 ? 0x20 : 0;
      const tn = t & 3;
      const mode0 = bp[0x80 + hi + tn], mode1 = bp[0x84 + hi + tn], img0 = bp[0x88 + hi + tn], img1 = bp[0x8C + hi + tn], img3 = bp[0x94 + hi + tn], tlut = bp[0x98 + hi + tn];
      const w = (img0 & 0x3FF) + 1, h = ((img0 >>> 10) & 0x3FF) + 1, fmt = (img0 >>> 20) & 15;
      const preloaded = (img1 >>> 21) & 1;
      const addr = preloaded ? -1 : (img3 << 5) & 0x01FFFFFF;
      let tex: WebGLTexture, smp: WebGLSampler | null = null;
      if (!addr && !preloaded) tex = this.dummyTex;
      else {
        const minf = (mode0 >>> 5) & 7;
        const useMips = (minf === 1 || minf === 2 || minf === 5 || minf === 6) && ((mode1 >>> 8) & 0xFF) > 0;
        tex = this.texture(addr, preloaded ? (img1 & 0x7FFF) << 5 : 0, w, h, fmt, tlut, useMips ? Math.min(((mode1 >>> 8) & 0xFF) >> 4, 10) : 0);
        smp = this.sampler(mode0, mode1, useMips);
      }
      if (this.boundTex[t] !== tex) { gl.activeTexture(gl.TEXTURE0 + t); gl.bindTexture(gl.TEXTURE_2D, tex); this.boundTex[t] = tex; }
      if (this.boundSampler[t] !== smp) { gl.bindSampler(t, smp); this.boundSampler[t] = smp; }
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Other code bound textures on the shared context: forget our cache. */
  private forgetBindings(): void { this.boundTex.fill(null); this.boundSampler.fill(null); this.glCache.clear(); }

  private sampler(mode0: number, mode1: number, mips: boolean): WebGLSampler {
    const key = `${mode0 & 0x1FF}:${mode1 & 0xFFFF}:${mips}`;
    let s = this.samplers.get(key);
    if (s) return s;
    const gl = this.gl;
    s = gl.createSampler()!;
    const wrap = (v: number) => v === 0 ? gl.CLAMP_TO_EDGE : v === 1 ? gl.REPEAT : gl.MIRRORED_REPEAT;
    gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, wrap(mode0 & 3));
    gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, wrap((mode0 >>> 2) & 3));
    gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, (mode0 >>> 4) & 1 ? gl.LINEAR : gl.NEAREST);
    const minf = (mode0 >>> 5) & 7;
    const lin = minf >= 4;
    let mf: number = lin ? gl.LINEAR : gl.NEAREST;
    if (mips) mf = minf === 1 ? gl.NEAREST_MIPMAP_NEAREST : minf === 2 ? gl.NEAREST_MIPMAP_LINEAR : minf === 5 ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR;
    gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, mf);
    if (mips) {
      gl.samplerParameterf(s, gl.TEXTURE_MIN_LOD, (mode1 & 0xFF) / 16);
      gl.samplerParameterf(s, gl.TEXTURE_MAX_LOD, ((mode1 >>> 8) & 0xFF) / 16);
    }
    this.samplers.set(key, s);
    return s;
  }

  private texture(addr: number, tmemAddr: number, w: number, h: number, fmt: number, tlut: number, levels: number): WebGLTexture {
    const pal = isPaletted(fmt);
    const tlutOff = (tlut & 0x3FF) << 9, tlutFmt = (tlut >>> 10) & 3;
    const key = `${addr}:${tmemAddr}:${w}:${h}:${fmt}:${levels}:${pal ? tlut : 0}`;
    let e = this.texCache.get(key);
    const src = addr >= 0 ? this.mem.u8 : this.st.tmem;
    const off = addr >= 0 ? addr : tmemAddr;
    let total = 0;
    for (let l = 0, lw = w, lh = h; l <= levels; l++, lw = Math.max(1, lw >> 1), lh = Math.max(1, lh >> 1)) total += textureSize(fmt, lw, lh);
    if (e && e.checked === this.frame) return e.tex;
    let hash = hashBytes(src, off, Math.min(total, src.length - off));
    if (pal) hash = (hash ^ Math.imul(hashBytes(this.st.tmem, tlutOff, fmt === TF.C4 ? 32 : fmt === TF.C8 ? 512 : 32768), 31)) >>> 0;
    if (e && e.hash === hash) { e.checked = this.frame; return e.tex; }
    const gl = this.gl;
    if (!e) {
      e = { tex: gl.createTexture()!, hash: 0, checked: 0, w, h };
      this.texCache.set(key, e);
      if (this.texCache.size > 600) this.evict();
    }
    e.hash = hash; e.checked = this.frame;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, e.tex);
    this.boundTex[0] = e.tex;
    let p = off;
    for (let l = 0, lw = w, lh = h; l <= levels; l++, lw = Math.max(1, lw >> 1), lh = Math.max(1, lh >> 1)) {
      const rgba = decodeTexture(src, p, lw, lh, fmt, this.st.tmem, tlutOff, tlutFmt);
      gl.texImage2D(gl.TEXTURE_2D, l, gl.RGBA8, lw, lh, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      p += textureSize(fmt, lw, lh);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, levels);
    this.stats.textures++;
    return e.tex;
  }

  private evict(): void {
    const gl = this.gl;
    for (const [k, e] of this.texCache) {
      if (this.frame - e.checked > 30) { gl.deleteTexture(e.tex); this.texCache.delete(k); }
    }
  }

  invalidateTextures(): void {
    // force re-hashing on next use
    for (const e of this.texCache.values()) e.checked = -1;
  }

  // ------------------------------------------------------------------ EFB copies

  efbCopy(v: number): void {
    const gl = this.gl, st = this.st, bp = st.bp;
    this.stats.copies++;
    const tl = bp[0x49], wh = bp[0x4A];
    const sx = tl & 0x3FF, sy = (tl >>> 10) & 0x3FF;
    const sw = (wh & 0x3FF) + 1, sh = ((wh >>> 10) & 0x3FF) + 1;
    const dest = (bp[0x4B] << 5) & 0x01FFFFFF;
    const stride = (bp[0x4D] & 0x3FF) << 5;
    if (v & 0x4000) this.copyToXfb(sx, sy, sw, sh, dest, stride, v);
    else this.copyToTexture(sx, sy, sw, sh, dest, stride, v);
    if (v & 0x800) this.clearEfb(sx, sy, sw, sh);
    if (v & 0x4000) this.frame++;
  }

  private ensureCopyTarget(w: number, h: number): void {
    const gl = this.gl;
    if (this.copyW >= w && this.copyH >= h) return;
    this.copyW = Math.max(this.copyW, w); this.copyH = Math.max(this.copyH, h);
    gl.bindTexture(gl.TEXTURE_2D, this.copyTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.copyW, this.copyH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.copyFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.copyTex, 0);
  }

  private resetCopyState(): void {
    const gl = this.gl;
    this.forgetBindings();
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.colorMask(true, true, true, true); gl.depthMask(true);
  }

  /** Sampled hash of an XFB region in RAM, to notice CPU drawing over a GPU copy. */
  private xfbHash(dest: number, stride: number, lines: number, w: number): number {
    const ram = this.mem.u8;
    let h = 2166136261 >>> 0;
    for (let i = 0; i < 384; i++) {
      const y = (i * 7919) % lines, x = ((i * 104729) % w) & ~3;
      const a = dest + y * stride + x * 2;
      if (a + 4 > ram.length) continue;
      h = Math.imul(h ^ ((ram[a] << 24) | (ram[a + 1] << 16) | (ram[a + 2] << 8) | ram[a + 3]), 16777619);
    }
    return h >>> 0;
  }

  /** The GPU copy for an XFB address, if it is still current. */
  virtualXfb(addr: number, width: number, lines: number): WebGLTexture | null {
    if (this.accurateXfb) return null;
    const e = this.vxfb.get(addr & 0x01FFFFFF);
    if (!e) return null;
    if (e.hash !== this.xfbHash(addr & 0x01FFFFFF, e.stride, Math.min(lines, e.h), Math.min(width, e.w))) { this.vxfb.delete(addr & 0x01FFFFFF); return null; }
    e.used = this.frame;
    return e.tex;
  }

  private copyToXfb(sx: number, sy: number, sw: number, sh: number, dest: number, stride: number, v: number): void {
    const gl = this.gl, bp = this.st.bp;
    const yscaleReg = bp[0x4E] & 0x1FF;
    const scaled = (v & 0x400) !== 0 && yscaleReg > 0;
    const lines = scaled ? Math.floor((sh - 1) * 256 / yscaleReg) + 1 : sh;
    const outW = sw >> 1;
    if (outW <= 0 || lines <= 0) return;
    if (!this.accurateXfb) { this.copyToVirtualXfb(sx, sy, sw, sh, dest, stride || sw * 2, v, lines, scaled ? yscaleReg / 256 : 1); return; }
    this.ensureCopyTarget(outW, lines);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.copyFbo);
    this.resetCopyState();
    gl.viewport(0, 0, outW, lines);
    gl.useProgram(this.xfbProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.efbTex);
    gl.bindSampler(0, null);
    gl.uniform1i(gl.getUniformLocation(this.xfbProg, 'efb'), 0);
    gl.uniform4i(gl.getUniformLocation(this.xfbProg, 'src'), sx, sy, sw, sh);
    gl.uniform1f(gl.getUniformLocation(this.xfbProg, 'yScale'), scaled ? yscaleReg / 256 : 1);
    const c0 = bp[0x53], c1 = bp[0x54];
    const k = [c0 & 63, (c0 >>> 6) & 63, (c0 >>> 12) & 63, (c0 >>> 18) & 63, c1 & 63, (c1 >>> 6) & 63, (c1 >>> 12) & 63];
    let wPrev = (k[0] + k[1]) / 64, wCur = (k[2] + k[3] + k[4]) / 64, wNext = (k[5] + k[6]) / 64;
    if (wPrev + wCur + wNext === 0) { wPrev = 0; wCur = 1; wNext = 0; }
    gl.uniform3f(gl.getUniformLocation(this.xfbProg, 'filt'), wPrev, wCur, wNext);
    const g = (v >>> 7) & 3;
    gl.uniform1f(gl.getUniformLocation(this.xfbProg, 'gamma'), g === 1 ? 1.7 : g === 2 ? 2.2 : 1.0);
    gl.uniform1i(gl.getUniformLocation(this.xfbProg, 'rgbOut'), 0);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    const px = new Uint8Array(outW * lines * 4);
    gl.readPixels(0, 0, outW, lines, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const ram = this.mem.u8;
    const rowBytes = outW * 4;
    const st = stride || sw * 2;
    for (let y = 0; y < lines; y++) {
      const d = dest + y * st;
      if (d + rowBytes > ram.length) break;
      ram.set(px.subarray(y * rowBytes, (y + 1) * rowBytes), d);
    }
  }

  private copyToVirtualXfb(sx: number, sy: number, sw: number, sh: number, dest: number, stride: number, v: number, lines: number, yScale: number): void {
    const gl = this.gl, bp = this.st.bp;
    let e = this.vxfb.get(dest);
    if (!e || e.w !== sw || e.h !== lines) {
      if (e) { gl.deleteTexture(e.tex); gl.deleteFramebuffer(e.fbo); }
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, sw, lines);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      e = { tex, fbo, w: sw, h: lines, hash: 0, stride, used: this.frame };
      this.vxfb.set(dest, e);
      // forget stale copies (games normally use two or three buffers)
      if (this.vxfb.size > 8) for (const [k, o] of this.vxfb) if (this.frame - o.used > 120 && k !== dest) { gl.deleteTexture(o.tex); gl.deleteFramebuffer(o.fbo); this.vxfb.delete(k); }
    }
    e.stride = stride;
    gl.bindFramebuffer(gl.FRAMEBUFFER, e.fbo);
    this.resetCopyState();
    gl.viewport(0, 0, sw, lines);
    gl.useProgram(this.xfbProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.efbTex);
    gl.bindSampler(0, null);
    gl.uniform1i(gl.getUniformLocation(this.xfbProg, 'efb'), 0);
    gl.uniform4i(gl.getUniformLocation(this.xfbProg, 'src'), sx, sy, sw, sh);
    gl.uniform1f(gl.getUniformLocation(this.xfbProg, 'yScale'), yScale);
    const c0 = bp[0x53], c1 = bp[0x54];
    const k = [c0 & 63, (c0 >>> 6) & 63, (c0 >>> 12) & 63, (c0 >>> 18) & 63, c1 & 63, (c1 >>> 6) & 63, (c1 >>> 12) & 63];
    let wPrev = (k[0] + k[1]) / 64, wCur = (k[2] + k[3] + k[4]) / 64, wNext = (k[5] + k[6]) / 64;
    if (wPrev + wCur + wNext === 0) { wPrev = 0; wCur = 1; wNext = 0; }
    gl.uniform3f(gl.getUniformLocation(this.xfbProg, 'filt'), wPrev, wCur, wNext);
    const g = (v >>> 7) & 3;
    gl.uniform1f(gl.getUniformLocation(this.xfbProg, 'gamma'), g === 1 ? 1.7 : g === 2 ? 2.2 : 1.0);
    gl.uniform1i(gl.getUniformLocation(this.xfbProg, 'rgbOut'), 1);
    gl.uniform1i(gl.getUniformLocation(this.xfbProg, 'outH'), lines);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    e.hash = this.xfbHash(dest, stride, lines, sw);
    e.used = this.frame;
  }

  private readEfb(x: number, y: number, w: number, h: number, depth: boolean): Uint8Array {
    const gl = this.gl;
    const px = new Uint8Array(w * h * 4);
    if (!depth) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.efbFbo);
      gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    } else {
      this.ensureCopyTarget(w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.copyFbo);
      this.resetCopyState();
      gl.viewport(0, 0, w, h);
      gl.useProgram(this.depthProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.efbDepth);
      gl.bindSampler(0, null);
      gl.uniform1i(gl.getUniformLocation(this.depthProg, 'dep'), 0);
      gl.uniform4i(gl.getUniformLocation(this.depthProg, 'src'), x, y, w, h);
      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return px;
  }

  private copyToTexture(sx: number, sy: number, sw: number, sh: number, dest: number, stride: number, v: number): void {
    const bp = this.st.bp;
    const depth = (bp[0x43] & 7) === 3;
    const half = (v & 0x200) !== 0;
    let px = this.readEfb(sx, sy, sw, sh, depth);
    let w = sw, h = sh;
    if (half) {
      const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1);
      const out = new Uint8Array(nw * nh * 4);
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let c = 0; c < 4; c++) {
        const a = ((y * 2) * w + x * 2) * 4 + c;
        out[(y * nw + x) * 4 + c] = (px[a] + px[a + 4] + px[a + w * 4] + px[a + w * 4 + 4] + 2) >> 2;
      }
      px = out; w = nw; h = nh;
    }
    const tfmt = ((v >>> 4) & 7) | (((v >>> 3) & 1) << 3);
    const intensity = (v & 0x8000) !== 0;
    encodeEfbCopy(px, w, h, tfmt, intensity, depth, this.mem.u8, dest, stride);
    if (this.mem.onCodeWrite) { /* textures only; nothing to invalidate in the CPU code cache */ }
    this.invalidateTextures();
  }

  private clearEfb(x: number, y: number, w: number, h: number): void {
    const gl = this.gl, bp = this.st.bp;
    this.forgetBindings();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.efbFbo);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x, y, w, h);
    const bm = bp[0x41];
    const hasAlpha = (bp[0x43] & 7) === 1;
    const col = (bm & 8) !== 0, alpha = (bm & 0x10) !== 0;
    gl.colorMask(col, col, col, hasAlpha ? alpha : true);
    const ar = bp[0x4F], gb = bp[0x50];
    gl.clearColor((ar & 255) / 255, ((gb >>> 8) & 255) / 255, (gb & 255) / 255, hasAlpha ? ((ar >>> 8) & 255) / 255 : 1);
    const zUpd = (bp[0x40] & 0x10) !== 0;
    gl.depthMask(zUpd);
    gl.clearDepth((bp[0x51] & 0xFFFFFF) / 16777215);
    gl.clear(gl.COLOR_BUFFER_BIT | (zUpd ? gl.DEPTH_BUFFER_BIT : 0));
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ------------------------------------------------------------------ CPU access to the EFB

  efbRead(x: number, y: number, z: boolean): number {
    this.flush();
    if (x >= EFB_W || y >= EFB_H) return 0;
    const px = this.readEfb(x, y, 1, 1, z);
    if (z) return ((px[0] << 16) | (px[1] << 8) | px[2]) >>> 0;
    return ((px[3] << 24) | (px[0] << 16) | (px[1] << 8) | px[2]) >>> 0;
  }

  efbWrite(x: number, y: number, z: boolean, v: number): void {
    if (z || x >= EFB_W || y >= EFB_H) return;
    const gl = this.gl;
    this.flush();
    this.forgetBindings();
    gl.bindTexture(gl.TEXTURE_2D, this.efbTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([(v >>> 16) & 255, (v >>> 8) & 255, v & 255, v >>> 24]));
  }
}

/** Encode RGBA8 pixels (row 0 = top) into a GX texture layout at `dest`. */
export function encodeEfbCopy(px: Uint8Array, w: number, h: number, fmt: number, intensity: boolean, depth: boolean, ram: Uint8Array, dest: number, stride: number): void {
  // pick the GX texture layout that matches the copy format
  let layout: number;
  switch (fmt) {
    case 0: layout = TF.I4; break;
    case 1: case 7: case 8: case 9: case 10: layout = TF.I8; break;
    case 2: layout = TF.IA4; break;
    case 3: case 11: case 12: layout = TF.IA8; break;
    case 4: layout = TF.RGB565; break;
    case 5: layout = TF.RGB5A3; break;
    default: layout = TF.RGBA8;
  }
  const bw = layout === TF.I4 ? 8 : (layout === TF.I8 || layout === TF.IA4) ? 8 : 4;
  const bh = layout === TF.I4 ? 8 : 4;
  const bytes = layout === TF.RGBA8 ? 64 : 32;
  const bx = Math.ceil(w / bw), by = Math.ceil(h / bh);
  const rowStride = stride || bx * bytes;
  const get = (x: number, y: number, c: number) => (x < w && y < h) ? px[(y * w + x) * 4 + c] : 0;
  const lum = (x: number, y: number) => {
    const r = get(x, y, 0), g = get(x, y, 1), b = get(x, y, 2);
    return Math.min(255, Math.max(0, Math.round(0.257 * r + 0.504 * g + 0.098 * b + 16)));
  };
  const chan = (x: number, y: number): number => {
    if (depth) return get(x, y, fmt === 9 ? 1 : fmt === 10 ? 2 : 0);
    switch (fmt) {
      case 7: return get(x, y, 3);
      case 9: return get(x, y, 1);
      case 10: return get(x, y, 2);
      default: return intensity ? lum(x, y) : get(x, y, 0);
    }
  };
  for (let ty = 0; ty < by; ty++) for (let tx = 0; tx < bx; tx++) {
    let p = dest + ty * rowStride + tx * bytes;
    if (p + bytes > ram.length) return;
    const x0 = tx * bw, y0 = ty * bh;
    switch (layout) {
      case TF.I4:
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x += 2) ram[p++] = (chan(x0 + x, y0 + y) & 0xF0) | (chan(x0 + x + 1, y0 + y) >> 4);
        break;
      case TF.I8:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) ram[p++] = chan(x0 + x, y0 + y);
        break;
      case TF.IA4:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) ram[p++] = (get(x0 + x, y0 + y, 3) & 0xF0) | (chan(x0 + x, y0 + y) >> 4);
        break;
      case TF.IA8:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          const X = x0 + x, Y = y0 + y;
          if (fmt === 11) { ram[p++] = get(X, Y, 1); ram[p++] = get(X, Y, 0); }
          else if (fmt === 12) { ram[p++] = get(X, Y, 2); ram[p++] = get(X, Y, 1); }
          else { ram[p++] = depth ? get(X, Y, 1) : get(X, Y, 3); ram[p++] = chan(X, Y); }
        }
        break;
      case TF.RGB565:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          const r = get(x0 + x, y0 + y, 0), g = get(x0 + x, y0 + y, 1), b = get(x0 + x, y0 + y, 2);
          const v = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
          ram[p++] = v >> 8; ram[p++] = v & 255;
        }
        break;
      case TF.RGB5A3:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          const r = get(x0 + x, y0 + y, 0), g = get(x0 + x, y0 + y, 1), b = get(x0 + x, y0 + y, 2), a = get(x0 + x, y0 + y, 3);
          const v = a >= 0xE0 ? (0x8000 | ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)) : (((a >> 5) << 12) | ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
          ram[p++] = v >> 8; ram[p++] = v & 255;
        }
        break;
      default:
        for (let i = 0; i < 16; i++) {
          const X = x0 + (i & 3), Y = y0 + (i >> 2);
          ram[p + i * 2] = depth ? 255 : get(X, Y, 3); ram[p + i * 2 + 1] = get(X, Y, 0);
          ram[p + 32 + i * 2] = get(X, Y, 1); ram[p + 32 + i * 2 + 1] = get(X, Y, 2);
        }
    }
  }
}

export function createRenderer(gl: WebGL2RenderingContext, log: (m: string) => void): GxRenderer {
  return new GxRenderer(gl, log);
}
