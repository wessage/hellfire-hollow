// WebGL2 output: converts the console's YUV external frame buffer (XFB) to RGB and draws it.
import type { FrameInfo } from '../hw/vi';

const VS = `#version 300 es
in vec2 pos;
out vec2 uv;
uniform vec4 rect; // x, y, w, h in clip space
void main() {
  uv = pos;
  gl_Position = vec4(rect.xy + pos * rect.zw, 0.0, 1.0);
}`;

const FS_YUV = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D top;
uniform sampler2D bottom;
uniform int interlaced;
uniform int outH;
uniform int texW;
out vec4 color;
vec3 yuv(float y, float u, float v) {
  float yy = 1.164383 * (y - 0.0627451);
  u -= 0.5019608; v -= 0.5019608;
  return vec3(yy + 1.596027 * v, yy - 0.391762 * u - 0.812968 * v, yy + 2.017232 * u);
}
vec4 fetch(int field, int x, int row) {
  return field == 0 ? texelFetch(top, ivec2(x, row), 0) : texelFetch(bottom, ivec2(x, row), 0);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int y = outH - 1 - p.y;
  int field = interlaced == 1 ? (y & 1) : 0;
  int row = interlaced == 1 ? (y >> 1) : y;
  int tx = p.x >> 1;
  vec4 t = fetch(field, tx, row);
  float Y = (p.x & 1) == 0 ? t.r : t.b;
  float U = t.g, V = t.a;
  if ((p.x & 1) == 1 && tx + 1 < texW) {
    vec4 n = fetch(field, tx + 1, row);
    U = (U + n.g) * 0.5; V = (V + n.a) * 0.5;
  }
  color = vec4(clamp(yuv(Y, U, V), 0.0, 1.0), 1.0);
}`;

const FS_BLIT = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D src;
uniform float scanlines;
uniform vec2 srcSize;
out vec4 color;
void main() {
  vec3 c = texture(src, vec2(uv.x, uv.y)).rgb;
  if (scanlines > 0.0) {
    float l = sin(uv.y * srcSize.y * 3.14159265);
    c *= 1.0 - scanlines * (0.5 - 0.5 * l * l);
  }
  color = vec4(c, 1.0);
}`;

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s) + '\n' + src);
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'pos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  return p;
}

export interface DisplayOptions { smooth: boolean; scanlines: number; aspect: 'auto' | '4:3' | '16:9' | 'stretch'; }

export class Display {
  readonly gl: WebGL2RenderingContext;
  private quad: WebGLBuffer;
  private vao: WebGLVertexArrayObject;
  private progYuv: WebGLProgram;
  private progBlit: WebGLProgram;
  private fieldTex: WebGLTexture[];
  private outTex: WebGLTexture;
  private outFbo: WebGLFramebuffer;
  private outW = 640;
  private outH = 480;
  private texW = [0, 0];
  private texH = [0, 0];
  hasFrame = false;
  /** GPU-side frame buffers (virtual XFB) offered by the graphics renderer */
  virtualSource: ((addr: number, width: number, lines: number) => WebGLTexture | null) | null = null;
  /** told whenever this class changes GL state on the shared context */
  onTouch: (() => void) | null = null;
  private srcTex: WebGLTexture | null = null;
  private srcW = 640;
  private srcH = 480;
  opts: DisplayOptions = { smooth: true, scanlines: 0, aspect: 'auto' };
  /** last frame size, for screenshots / overlays */
  width = 640;
  height = 480;

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available in this browser');
    this.gl = gl;
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.progYuv = compile(gl, VS, FS_YUV);
    this.progBlit = compile(gl, VS, FS_BLIT);
    this.fieldTex = [gl.createTexture()!, gl.createTexture()!];
    for (const t of this.fieldTex) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    this.outTex = gl.createTexture()!;
    this.outFbo = gl.createFramebuffer()!;
    this.allocOut(640, 480);
  }

  private allocOut(w: number, h: number): void {
    const gl = this.gl;
    this.outW = w; this.outH = h;
    gl.bindTexture(gl.TEXTURE_2D, this.outTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.outFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.outTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private upload(i: number, ram: Uint8Array, addr: number, texW: number, rows: number, strideBytes: number): void {
    const gl = this.gl;
    const a = addr & 0x01FFFFFF;
    const rowLen = Math.max(texW, strideBytes >> 2);
    const need = (rows - 1) * rowLen * 4 + texW * 4;
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex[i]);
    if (this.texW[i] !== texW || this.texH[i] !== rows) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, texW, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      this.texW[i] = texW; this.texH[i] = rows;
    }
    if (a + need > ram.length) return;
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, rowLen);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, texW, rows, gl.RGBA, gl.UNSIGNED_BYTE, ram.subarray(a, a + need));
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
  }

  /** Convert the XFB described by `info` (read from `ram`) into the output texture. */
  presentXfb(ram: Uint8Array, info: FrameInfo): void {
    if (!info.enabled || info.width <= 0 || info.lines <= 0 || (!info.top && !info.bottom)) return;
    const gl = this.gl;
    const texW = info.width >> 1;
    const interlaced = info.interlaced;
    const outH = interlaced ? info.lines * 2 : info.lines;
    if (this.virtualSource) {
      const v = this.virtualSource(info.top, info.width, outH);
      if (v) { this.srcTex = v; this.srcW = info.width; this.srcH = outH; this.width = info.width; this.height = outH; this.hasFrame = true; return; }
    }
    this.srcTex = null;
    if (this.onTouch) this.onTouch();
    if (this.outW !== info.width || this.outH !== outH) this.allocOut(info.width, outH);
    this.width = info.width; this.height = outH;
    this.upload(0, ram, info.top, texW, info.lines, info.stride);
    if (interlaced) this.upload(1, ram, info.bottom, texW, info.lines, info.stride);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.outFbo);
    gl.viewport(0, 0, this.outW, this.outH);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE);
    gl.colorMask(true, true, true, true);
    gl.useProgram(this.progYuv);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fieldTex[0]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fieldTex[interlaced ? 1 : 0]);
    gl.uniform1i(gl.getUniformLocation(this.progYuv, 'top'), 0);
    gl.uniform1i(gl.getUniformLocation(this.progYuv, 'bottom'), 1);
    gl.uniform1i(gl.getUniformLocation(this.progYuv, 'interlaced'), interlaced ? 1 : 0);
    gl.uniform1i(gl.getUniformLocation(this.progYuv, 'outH'), outH);
    gl.uniform1i(gl.getUniformLocation(this.progYuv, 'texW'), texW);
    gl.uniform4f(gl.getUniformLocation(this.progYuv, 'rect'), -1, -1, 2, 2);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.hasFrame = true;
  }

  /** Draw the last converted frame to the canvas. */
  draw(): void {
    const gl = this.gl;
    if (this.onTouch) this.onTouch();
    const cw = this.canvas.width, ch = this.canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.hasFrame) return;
    let aspect = this.opts.aspect === '16:9' ? 16 / 9 : this.opts.aspect === 'stretch' ? cw / ch : 4 / 3;
    let w = cw, h = ch;
    if (w / h > aspect) w = h * aspect; else h = w / aspect;
    const rect = [-w / cw, -h / ch, (2 * w) / cw, (2 * h) / ch];
    gl.useProgram(this.progBlit);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex ?? this.outTex);
    gl.bindSampler(0, null);
    const filt = this.opts.smooth ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
    gl.uniform1i(gl.getUniformLocation(this.progBlit, 'src'), 0);
    gl.uniform1f(gl.getUniformLocation(this.progBlit, 'scanlines'), this.opts.scanlines);
    gl.uniform2f(gl.getUniformLocation(this.progBlit, 'srcSize'), this.srcTex ? this.srcW : this.outW, this.srcTex ? this.srcH : this.outH);
    gl.uniform4f(gl.getUniformLocation(this.progBlit, 'rect'), rect[0], rect[1], rect[2], rect[3]);
    gl.bindVertexArray(this.vao);
    // the output texture is stored top row last, so flip vertically by drawing uv as-is (fbo y up)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  clear(): void { this.hasFrame = false; this.srcTex = null; this.draw(); }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  /** Snapshot of the current frame as a PNG data URL (for save state thumbnails). */
  snapshot(maxW = 320): string {
    const gl = this.gl;
    const w = this.srcTex ? this.srcW : this.outW, h = this.srcTex ? this.srcH : this.outH;
    const px = new Uint8Array(w * h * 4);
    if (this.srcTex) {
      const fb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.srcTex, 0);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.deleteFramebuffer(fb);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.outFbo);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const scale = Math.min(1, maxW / w);
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const tmp = document.createElement('canvas');
    tmp.width = w; tmp.height = h;
    const ctx = tmp.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    ctx.putImageData(img, 0, 0);
    c.getContext('2d')!.drawImage(tmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }
}
