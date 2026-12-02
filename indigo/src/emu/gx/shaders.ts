// GLSL generation for the GX pipeline: transform + lighting + texgen (vertex) and TEV (fragment).
import type { GxState } from './state';

export const XF_UBO = `layout(std140) uniform XF {
  vec4 pm[64]; vec4 nm[32]; vec4 tm[64];
  vec4 lc[8]; vec4 la[8]; vec4 lk[8]; vec4 lp[8]; vec4 ld[8];
  vec4 amb[2]; vec4 mat[2]; vec4 proj[4];
};`;
export const PS_UBO = `layout(std140) uniform PS {
  vec4 reg[4]; vec4 konst[4]; vec4 suSize[8]; vec4 texSize[8];
  vec4 alphaRef; vec4 fogP; vec4 fogColor; ivec4 indMtx[6]; ivec4 indShift[4]; vec4 misc;
};`;

export interface ShaderKeyParts { vs: string; fs: string; }

const f2 = (n: number) => n.toFixed(1);

// ------------------------------------------------------------------ vertex shader

export function vertexKey(st: GxState, hasNormal: boolean): string {
  const x = st.xfRegU32;
  const nt = x[0x3F] & 15;
  let k = `${x[0x09] & 3}|${x[0x0E]}|${x[0x0F]}|${x[0x10]}|${x[0x11]}|${nt}|${x[0x12] & 1}|${hasNormal ? 1 : 0}`;
  for (let i = 0; i < nt; i++) k += `|${x[0x40 + i]}|${x[0x50 + i]}`;
  return k;
}

function lightCode(chan: number, ctrl: number, isAlpha: boolean): string {
  const lighting = (ctrl >>> 1) & 1;
  const mask = ((ctrl >>> 2) & 15) | (((ctrl >>> 11) & 15) << 4);
  const diff = (ctrl >>> 7) & 3;
  const atten = (ctrl >>> 9) & 3;
  const matSrc = ctrl & 1, ambSrc = (ctrl >>> 6) & 1;
  const comp = isAlpha ? 'a' : 'rgb';
  const T = isAlpha ? 'float' : 'vec3';
  let s = `{ ${T} m = ${matSrc ? `aCol${chan}.${comp}` : `mat[${chan}].${comp}`};\n`;
  if (!lighting) return s + `  c${chan}.${comp} = m; }\n`;
  s += `  ${T} acc = ${ambSrc ? `aCol${chan}.${comp}` : `amb[${chan}].${comp}`};\n`;
  for (let i = 0; i < 8; i++) {
    if (!(mask & (1 << i))) continue;
    s += `  { vec3 L; float at;\n`;
    if (atten === 1) { // specular
      s += `    L = normalize(lp[${i}].xyz - pos); at = dot(nrm, L) >= 0.0 ? max(0.0, dot(nrm, ld[${i}].xyz)) : 0.0;\n`;
      s += `    vec3 ca = la[${i}].xyz; vec3 da = ${diff === 0 ? `lk[${i}].xyz` : `normalize(lk[${i}].xyz)`};\n`;
      s += `    at = max(0.0, dot(ca, vec3(1.0, at, at * at))) / max(1e-6, dot(da, vec3(1.0, at, at * at)));\n`;
    } else if (atten === 3) { // spot
      s += `    L = lp[${i}].xyz - pos; float d2 = dot(L, L); float d = sqrt(d2); L = L / max(d, 1e-6);\n`;
      s += `    at = max(0.0, dot(L, ld[${i}].xyz));\n`;
      s += `    at = max(0.0, la[${i}].x + la[${i}].y * at + la[${i}].z * at * at) / max(1e-6, dot(lk[${i}].xyz, vec3(1.0, d, d2)));\n`;
    } else {
      s += `    L = normalize(lp[${i}].xyz - pos); at = 1.0;\n`;
    }
    const dot = diff === 0 ? '1.0' : diff === 1 ? 'dot(L, nrm)' : 'max(0.0, dot(L, nrm))';
    s += `    acc += at * ${dot} * lc[${i}].${comp}; }\n`;
  }
  s += `  c${chan}.${comp} = m * clamp(acc, 0.0, 1.0); }\n`;
  return s;
}

export function vertexShader(st: GxState, hasNormal: boolean): string {
  const x = st.xfRegU32;
  const nchan = x[0x09] & 3;
  const ntex = x[0x3F] & 15;
  const dual = x[0x12] & 1;
  let s = `#version 300 es
precision highp float; precision highp int;
${XF_UBO}
in vec3 aPos; in vec3 aNrm; in vec3 aBin; in vec3 aTan; in vec4 aCol0; in vec4 aCol1;
in vec4 aTex01; in vec4 aTex23; in vec4 aTex45; in vec4 aTex67; in vec4 aMtx0; in vec4 aMtx1; in vec4 aMtx2;
out vec4 vCol0; out vec4 vCol1; out float vZ;
`;
  for (let i = 0; i < 8; i++) s += `out vec3 vTex${i};\n`;
  s += `void main() {
  int pi = int(aMtx0.x + 0.5);
  vec4 p4 = vec4(aPos, 1.0);
  vec3 pos = vec3(dot(pm[pi], p4), dot(pm[pi + 1], p4), dot(pm[pi + 2], p4));
  int ni = pi & 31;
  vec3 nrm = ${hasNormal ? 'normalize(vec3(dot(nm[ni].xyz, aNrm), dot(nm[ni + 1].xyz, aNrm), dot(nm[ni + 2].xyz, aNrm)))' : 'vec3(0.0, 0.0, 1.0)'};
  vec4 c0 = aCol0, c1 = aCol1;
`;
  for (let c = 0; c < 2; c++) {
    if (c < nchan) {
      s += lightCode(c, x[0x0E + c], false);
      s += lightCode(c, x[0x10 + c], true);
    }
  }
  s += `  vCol0 = c0; vCol1 = c1;\n`;
  const texIn = ['aTex01.xy', 'aTex01.zw', 'aTex23.xy', 'aTex23.zw', 'aTex45.xy', 'aTex45.zw', 'aTex67.xy', 'aTex67.zw'];
  const mtxIn = ['aMtx0.y', 'aMtx0.z', 'aMtx0.w', 'aMtx1.x', 'aMtx1.y', 'aMtx1.z', 'aMtx1.w', 'aMtx2.x'];
  for (let i = 0; i < Math.min(ntex, 8); i++) {
    const info = x[0x40 + i], post = x[0x50 + i];
    const stq = (info >>> 1) & 1, abc1 = (info >>> 2) & 1, type = (info >>> 4) & 7, row = (info >>> 7) & 31;
    s += `  { vec4 src; vec3 o;\n`;
    if (row === 0) s += `    src = vec4(aPos, 1.0);\n`;
    else if (row === 1) s += `    src = vec4(aNrm, 1.0);\n`;
    else if (row === 2) s += `    src = vec4(c0.rgb, 1.0);\n`;
    else if (row === 3) s += `    src = vec4(aTan, 1.0);\n`;
    else if (row === 4) s += `    src = vec4(aBin, 1.0);\n`;
    else if (row >= 5 && row <= 12) s += `    src = vec4(${texIn[row - 5]}, 1.0, 1.0);\n`;
    else s += `    src = vec4(0.0, 0.0, 1.0, 1.0);\n`;
    if (!abc1) s += `    src.z = 1.0;\n`;
    if (type === 0) {
      s += `    int ti = int(${mtxIn[i]} + 0.5);\n`;
      s += stq ? `    o = vec3(dot(pm[ti], src), dot(pm[ti + 1], src), dot(pm[ti + 2], src));\n`
        : `    o = vec3(dot(pm[ti], src), dot(pm[ti + 1], src), 1.0);\n`;
      if (dual) {
        const base = post & 63;
        if ((post >>> 8) & 1) s += `    o = normalize(o);\n`;
        s += `    vec4 q = vec4(o, 1.0); o = vec3(dot(tm[${base}], q), dot(tm[${base + 1}], q), dot(tm[${base + 2}], q));\n`;
      }
    } else if (type === 1) {
      const srcTex = (info >>> 12) & 7, light = (info >>> 15) & 7;
      s += `    vec3 L = normalize(lp[${light}].xyz - pos);\n`;
      s += `    o = vec3(${srcTex < i ? `vTex${srcTex}.xy` : 'vec2(0.0)'} + vec2(dot(L, ${hasNormal ? 'normalize(vec3(dot(nm[ni].xyz, aTan), dot(nm[ni+1].xyz, aTan), dot(nm[ni+2].xyz, aTan)))' : 'vec3(1,0,0)'}), dot(L, ${hasNormal ? 'normalize(vec3(dot(nm[ni].xyz, aBin), dot(nm[ni+1].xyz, aBin), dot(nm[ni+2].xyz, aBin)))' : 'vec3(0,1,0)'})) * 0.0625, 1.0);\n`;
    } else if (type === 2) s += `    o = vec3(c0.r, c0.g, 1.0);\n`;
    else s += `    o = vec3(c1.r, c1.g, 1.0);\n`;
    s += `    vTex${i} = o; }\n`;
  }
  for (let i = Math.min(ntex, 8); i < 8; i++) s += `  vTex${i} = vec3(0.0, 0.0, 1.0);\n`;
  s += `  vec4 clip = vec4(dot(proj[0], vec4(pos, 1.0)), dot(proj[1], vec4(pos, 1.0)), dot(proj[2], vec4(pos, 1.0)), dot(proj[3], vec4(pos, 1.0)));
  vZ = clip.z / clip.w;
  clip.y = -clip.y;
  clip.z = 2.0 * clip.z + clip.w;
  gl_Position = clip;
  gl_PointSize = 1.0;
}
`;
  return s;
}

// ------------------------------------------------------------------ fragment shader (TEV)

const CIN = ['prev.rgb', 'prev.aaa', 'c0.rgb', 'c0.aaa', 'c1.rgb', 'c1.aaa', 'c2.rgb', 'c2.aaa', 'tex.rgb', 'tex.aaa', 'ras.rgb', 'ras.aaa', 'vec3(1.0)', 'vec3(0.5)', 'kon.rgb', 'vec3(0.0)'];
const AIN = ['prev.a', 'c0.a', 'c1.a', 'c2.a', 'tex.a', 'ras.a', 'kon.a', '0.0'];
const DEST = ['prev', 'c0', 'c1', 'c2'];
const KFRAC = ['1.0', '0.875', '0.75', '0.625', '0.5', '0.375', '0.25', '0.125'];
const COMPARE = ['false', '(A < R)', '(A == R)', '(A <= R)', '(A > R)', '(A != R)', '(A >= R)', 'true'];

function kcsel(v: number): string {
  if (v < 8) return `vec3(${KFRAC[v]})`;
  if (v >= 12 && v <= 15) return `konst[${v - 12}].rgb`;
  if (v >= 16 && v <= 31) { const c = 'rgba'[(v - 16) >> 2]; return `vec3(konst[${(v - 16) & 3}].${c})`; }
  return 'vec3(0.0)';
}
function kasel(v: number): string {
  if (v < 8) return KFRAC[v];
  if (v >= 16 && v <= 31) { const c = 'rgba'[(v - 16) >> 2]; return `konst[${(v - 16) & 3}].${c}`; }
  return '0.0';
}

function swapTable(bp: Uint32Array, t: number): string {
  const a = bp[0xF6 + t * 2], b = bp[0xF7 + t * 2];
  const c = 'rgba';
  return c[a & 3] + c[(a >>> 2) & 3] + c[b & 3] + c[(b >>> 2) & 3];
}

export function fragmentKey(st: GxState): string {
  const bp = st.bp;
  const gen = bp[0x00];
  const nstages = ((gen >>> 10) & 15) + 1;
  const nind = (gen >>> 16) & 7;
  let k = `${gen & 0x7F0FFF}|${bp[0xF3] >>> 16}|${bp[0xF1] >>> 20}|${bp[0x43] & 7}|${(bp[0x42] >>> 8) & 1}|${bp[0x27]}|${nind}`;
  for (let i = 0; i < nstages; i++) k += `|${bp[0xC0 + i * 2]}|${bp[0xC1 + i * 2]}|${bp[0x10 + i] & 0x1FFFFF}`;
  for (let i = 0; i < (nstages + 1) >> 1; i++) k += `|${bp[0x28 + i]}`;
  for (let i = 0; i < 8; i++) k += `|${bp[0xF6 + i]}`;
  for (let i = 0; i < 8; i++) {
    const tex = (i < 4 ? 0x88 + i : 0xA8 + i - 4);
    k += `|${(bp[tex] >>> 20) & 15}`;
  }
  return k;
}

export function fragmentShader(st: GxState): string {
  const bp = st.bp;
  const gen = bp[0x00];
  const ntex = gen & 15;
  const nstages = ((gen >>> 10) & 15) + 1;
  const nind = (gen >>> 16) & 7;
  const pixFmt = bp[0x43] & 7;
  const hasAlpha = pixFmt === 1;
  let s = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${PS_UBO}
uniform sampler2D tex0, tex1, tex2, tex3, tex4, tex5, tex6, tex7;
in vec4 vCol0; in vec4 vCol1; in float vZ;
`;
  for (let i = 0; i < 8; i++) s += `in vec3 vTex${i};\n`;
  s += `out vec4 fragColor;
vec2 tcOf(vec3 t) { return t.z != 0.0 ? t.xy / t.z : t.xy; }
void main() {
  vec4 prev = reg[0], c0 = reg[1], c1 = reg[2], c2 = reg[3];
  vec4 tex = vec4(1.0), ras = vec4(0.0), kon = vec4(0.0);
  ivec2 tevcoord = ivec2(0);
  int alphabump = 0;
`;
  // indirect stages: sample the indirect textures
  const iref = bp[0x27];
  for (let i = 0; i < nind; i++) {
    const map = (iref >>> (i * 6)) & 7, coord = (iref >>> (i * 6 + 3)) & 7;
    const ss = bp[0x25 + (i >> 1)];
    const sh = (ss >>> ((i & 1) * 8)) & 0xFF;
    const sS = sh & 15, sT = (sh >>> 4) & 15;
    if (coord < 8) {
      s += `  ivec3 iind${i};\n  { vec2 uv = tcOf(vTex${coord}) * suSize[${coord}].xy;\n    uv = uv / vec2(${1 << sS}.0, ${1 << sT}.0);\n    vec4 t = texture(tex${map}, uv / texSize[${map}].xy);\n    iind${i} = ivec3(floor(t.abg * 255.0 + 0.5)); }\n`;
    } else s += `  ivec3 iind${i} = ivec3(0);\n`;
  }
  for (let n = 0; n < nstages; n++) {
    const tref = bp[0x28 + (n >> 1)] >>> ((n & 1) * 12);
    const map = tref & 7, coord = (tref >>> 3) & 7, en = (tref >>> 6) & 1, chan = (tref >>> 7) & 7;
    const cenv = bp[0xC0 + n * 2], aenv = bp[0xC1 + n * 2];
    const ksel = bp[0xF6 + (n >> 1)];
    const kc = (ksel >>> ((n & 1) ? 14 : 4)) & 31, ka = (ksel >>> ((n & 1) ? 19 : 9)) & 31;
    const rswap = swapTable(bp, aenv & 3), tswap = swapTable(bp, (aenv >>> 2) & 3);
    const ind = bp[0x10 + n];
    s += `  // stage ${n}\n`;
    // texture coordinate, with indirect offsets
    const bt = ind & 3, ifmt = (ind >>> 2) & 3, bias = (ind >>> 4) & 7, bs = (ind >>> 7) & 3, mid = (ind >>> 9) & 15, sw = (ind >>> 13) & 7, tw = (ind >>> 16) & 7, fb = (ind >>> 20) & 1;
    const indActive = bt < nind && (mid !== 0 || bs !== 0 || sw !== 0 || tw !== 0 || fb !== 0);
    if (en) {
      if (indActive) {
        s += `  { ivec2 fuv = ivec2(tcOf(vTex${coord}) * suSize[${coord}].xy * 128.0);\n`;
        if (bs) s += `    alphabump = iind${bt}.${'xyz'[bs - 1]} & ${[248, 224, 240, 248][ifmt]};\n`;
        s += `    ivec2 itr = ivec2(0);\n`;
        if (mid) {
          s += `    ivec3 ic = iind${bt} & ${[255, 31, 15, 7][ifmt]};\n`;
          const biasAdd = ifmt === 0 ? -128 : 1;
          const comps = ['', 'x', 'y', 'xy', 'z', 'xz', 'yz', 'xyz'][bias];
          for (const c of comps) s += `    ic.${c} += ${biasAdd};\n`;
          const mi = mid & 3, kind = mid >> 2;
          if (kind === 0 && mi >= 1) {
            const r = (mi - 1) * 2;
            s += `    itr = ivec2(indMtx[${r}].x * ic.x + indMtx[${r}].y * ic.y + indMtx[${r}].z * ic.z, indMtx[${r + 1}].x * ic.x + indMtx[${r + 1}].y * ic.y + indMtx[${r + 1}].z * ic.z) >> 3;\n`;
            s += `    int sh = indMtx[${r}].w; if (sh >= 0) itr >>= sh; else itr <<= -sh;\n`;
          } else if (kind === 1 && mi >= 1) {
            s += `    itr = (fuv * ic.xx) >> 8;\n    int sh = indShift[${mi - 1}].x; if (sh >= 0) itr >>= sh; else itr <<= -sh;\n`;
          } else if (kind === 2 && mi >= 1) {
            s += `    itr = (fuv * ic.yy) >> 8;\n    int sh = indShift[${mi - 1}].x; if (sh >= 0) itr >>= sh; else itr <<= -sh;\n`;
          }
        }
        const wrap = (v: number, c: string) => v === 0 ? `fuv.${c}` : v === 6 ? '0' : `(fuv.${c} & ${(256 >> (v - 1)) * 128 - 1})`;
        s += `    ivec2 wc = ivec2(${wrap(sw, 'x')}, ${wrap(tw, 'y')});\n`;
        s += fb ? `    tevcoord += wc + itr;\n` : `    tevcoord = wc + itr;\n`;
        s += `    vec2 uv = vec2(tevcoord) / 128.0;\n`;
        s += `    tex = texture(tex${map}, uv / texSize[${map}].xy).${tswap}; }\n`;
      } else {
        s += `  tex = texture(tex${map}, tcOf(vTex${coord}) * suSize[${coord}].xy / texSize[${map}].xy).${tswap};\n`;
      }
    } else {
      s += `  tex = vec4(1.0);\n`;
    }
    if (chan === 0) s += `  ras = vCol0.${rswap};\n`;
    else if (chan === 1) s += `  ras = vCol1.${rswap};\n`;
    else if (chan === 5) s += `  ras = vec4(float(alphabump) / 255.0);\n`;
    else if (chan === 6) s += `  ras = vec4(float(alphabump | (alphabump >> 5)) / 255.0);\n`;
    else s += `  ras = vec4(0.0);\n`;
    s += `  kon = vec4(${kcsel(kc)}, ${kasel(ka)});\n`;
    // color combiner
    {
      const d = cenv & 15, c = (cenv >>> 4) & 15, b = (cenv >>> 8) & 15, a = (cenv >>> 12) & 15;
      const bias = (cenv >>> 16) & 3, sub = (cenv >>> 18) & 1, clamp = (cenv >>> 19) & 1, scale = (cenv >>> 20) & 3, dest = (cenv >>> 22) & 3;
      s += `  { vec3 A = clamp(${CIN[a]}, 0.0, 1.0), B = clamp(${CIN[b]}, 0.0, 1.0), C = clamp(${CIN[c]}, 0.0, 1.0), D = ${CIN[d]}; vec3 r;\n`;
      if (bias === 3) {
        const mode = (scale << 1) | sub;
        const to8 = (v: string) => `floor(${v} * 255.0 + 0.5)`;
        let cond: string;
        switch (mode) {
          case 0: cond = `(${to8('A.r')} > ${to8('B.r')})`; break;
          case 1: cond = `(${to8('A.r')} == ${to8('B.r')})`; break;
          case 2: cond = `(${to8('A.g')} * 256.0 + ${to8('A.r')} > ${to8('B.g')} * 256.0 + ${to8('B.r')})`; break;
          case 3: cond = `(${to8('A.g')} * 256.0 + ${to8('A.r')} == ${to8('B.g')} * 256.0 + ${to8('B.r')})`; break;
          case 4: cond = `(dot(floor(A * 255.0 + 0.5), vec3(1.0, 256.0, 65536.0)) > dot(floor(B * 255.0 + 0.5), vec3(1.0, 256.0, 65536.0)))`; break;
          case 5: cond = `(dot(floor(A * 255.0 + 0.5), vec3(1.0, 256.0, 65536.0)) == dot(floor(B * 255.0 + 0.5), vec3(1.0, 256.0, 65536.0)))`; break;
          case 6: cond = ''; s += `    r = D + mix(vec3(0.0), C, vec3(greaterThan(floor(A * 255.0 + 0.5), floor(B * 255.0 + 0.5))));\n`; break;
          default: cond = ''; s += `    r = D + mix(vec3(0.0), C, vec3(equal(floor(A * 255.0 + 0.5), floor(B * 255.0 + 0.5))));\n`; break;
        }
        if (cond) s += `    r = D + (${cond} ? C : vec3(0.0));\n`;
      } else {
        s += `    r = D ${sub ? '-' : '+'} mix(A, B, C)${bias === 1 ? ' + 0.5' : bias === 2 ? ' - 0.5' : ''};\n`;
        if (scale) s += `    r *= ${['1.0', '2.0', '4.0', '0.5'][scale]};\n`;
      }
      s += clamp ? `    r = clamp(r, 0.0, 1.0);\n` : `    r = clamp(r, -4.0156, 4.0118);\n`;
      s += `    ${DEST[dest]}.rgb = r; }\n`;
    }
    // alpha combiner
    {
      const d = (aenv >>> 4) & 7, c = (aenv >>> 7) & 7, b = (aenv >>> 10) & 7, a = (aenv >>> 13) & 7;
      const bias = (aenv >>> 16) & 3, sub = (aenv >>> 18) & 1, clamp = (aenv >>> 19) & 1, scale = (aenv >>> 20) & 3, dest = (aenv >>> 22) & 3;
      s += `  { float A = clamp(${AIN[a]}, 0.0, 1.0), B = clamp(${AIN[b]}, 0.0, 1.0), C = clamp(${AIN[c]}, 0.0, 1.0), D = ${AIN[d]}; float r;\n`;
      if (bias === 3) {
        const mode = (scale << 1) | sub;
        const gt = (mode & 1) === 0;
        s += `    r = D + ((floor(A * 255.0 + 0.5) ${gt ? '>' : '=='} floor(B * 255.0 + 0.5)) ? C : 0.0);\n`;
      } else {
        s += `    r = D ${sub ? '-' : '+'} mix(A, B, C)${bias === 1 ? ' + 0.5' : bias === 2 ? ' - 0.5' : ''};\n`;
        if (scale) s += `    r *= ${['1.0', '2.0', '4.0', '0.5'][scale]};\n`;
      }
      s += clamp ? `    r = clamp(r, 0.0, 1.0);\n` : `    r = clamp(r, -4.0156, 4.0118);\n`;
      s += `    ${DEST[dest]}.a = r; }\n`;
    }
  }
  // alpha test
  const ac = bp[0xF3];
  const comp0 = (ac >>> 16) & 7, comp1 = (ac >>> 19) & 7, logic = (ac >>> 22) & 3;
  s += `  prev = clamp(prev, 0.0, 1.0);\n`;
  if (!(comp0 === 7 && comp1 === 7 && logic === 0)) {
    s += `  { float A = floor(prev.a * 255.0 + 0.5), R;\n`;
    s += `    R = alphaRef.x; bool t0 = ${COMPARE[comp0]};\n`;
    s += `    R = alphaRef.y; bool t1 = ${COMPARE[comp1]};\n`;
    const op = ['(t0 && t1)', '(t0 || t1)', '(t0 != t1)', '(t0 == t1)'][logic];
    s += `    if (!${op}) discard; }\n`;
  }
  // fog
  const f3 = bp[0xF1];
  const fogType = (f3 >>> 21) & 7, ortho = (f3 >>> 20) & 1;
  if (fogType >= 2) {
    s += `  { float zs = gl_FragCoord.z * 16777215.0;\n`;
    if (!ortho) s += `    float ze = fogP.x * 16777216.0 / (fogP.z - floor(zs / fogP.w));\n`;
    else s += `    float ze = fogP.x * zs / 16777216.0;\n`;
    s += `    float fog = clamp(ze - fogP.y, 0.0, 1.0);\n`;
    if (fogType === 4) s += `    fog = 1.0 - exp2(-8.0 * fog);\n`;
    else if (fogType === 5) s += `    fog = 1.0 - exp2(-8.0 * fog * fog);\n`;
    else if (fogType === 6) s += `    fog = exp2(-8.0 * (1.0 - fog));\n`;
    else if (fogType === 7) s += `    fog = 1.0 - fog; fog = exp2(-8.0 * fog * fog);\n`;
    s += `    prev.rgb = mix(prev.rgb, fogColor.rgb, fog); }\n`;
  }
  const constAlpha = (bp[0x42] >>> 8) & 1;
  if (constAlpha) s += `  prev.a = misc.x;\n`;
  else if (!hasAlpha) s += `  // no alpha channel in this EFB format: alpha only feeds blending\n`;
  s += `  fragColor = prev;\n}\n`;
  void f2;
  return s;
}
