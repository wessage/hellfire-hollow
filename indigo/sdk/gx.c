// Minimal GX library: writes Flipper command-processor, transform and raster registers through the FIFO.
#include "gx.h"

static u8 fifo_buf[256 * 1024] __attribute__((aligned(32)));
static u32 gen_mode, vcd_lo, vcd_hi, vat_a[8], vat_b[8], vat_c[8], tref[8], ksel[8], tev_c[16], tev_a[16];
static u32 chan_ctrl[4], mat_a, mat_b, cmode0, zmode;
static u32 copy_clear_ar, copy_clear_gb, copy_clear_z;

static inline void bp(u32 v) { GX_FIFO_U8 = 0x61; GX_FIFO_U32 = v; }
static inline void cp(u8 reg, u32 v) { GX_FIFO_U8 = 0x08; GX_FIFO_U8 = reg; GX_FIFO_U32 = v; }
static inline void xf(u16 addr, u32 v) { GX_FIFO_U8 = 0x10; GX_FIFO_U32 = addr; GX_FIFO_U32 = v; }
static inline void xf_begin(u16 addr, u32 n) { GX_FIFO_U8 = 0x10; GX_FIFO_U32 = ((n - 1) << 16) | addr; }
static inline u32 fbits(f32 f) { union { f32 f; u32 u; } x; x.f = f; return x.u; }

void gx_flush(void) { for (int i = 0; i < 8; i++) GX_FIFO_U32 = 0; }

void gx_init(void) {
  u32 base = MEM_PHYS(fifo_buf), end = base + sizeof(fifo_buf) - 4;
  REG16(0xCC000002) = 0;                                    // GP read/link off
  REG16(0xCC000020) = base & 0xFFFF; REG16(0xCC000022) = base >> 16;
  REG16(0xCC000024) = end & 0xFFFF; REG16(0xCC000026) = end >> 16;
  u32 hi = sizeof(fifo_buf) - 16384, lo = sizeof(fifo_buf) / 2;
  REG16(0xCC000028) = hi & 0xFFFF; REG16(0xCC00002A) = hi >> 16;
  REG16(0xCC00002C) = lo & 0xFFFF; REG16(0xCC00002E) = lo >> 16;
  REG16(0xCC000030) = 0; REG16(0xCC000032) = 0;
  REG16(0xCC000034) = base & 0xFFFF; REG16(0xCC000036) = base >> 16;
  REG16(0xCC000038) = base & 0xFFFF; REG16(0xCC00003A) = base >> 16;
  REG32(0xCC00300C) = base; REG32(0xCC003010) = end; REG32(0xCC003014) = base;
  __asm__ volatile("mtspr 921,%0" : : "r"(0x0C008000));    // WPAR: gather pipe target
  u32 hid2; __asm__ volatile("mfspr %0,920" : "=r"(hid2));
  hid2 |= 0x40000000;                                       // WPE
  __asm__ volatile("mtspr 920,%0" : : "r"(hid2));
  REG16(0xCC000002) = 0x11;                                 // GP read + link
  REG16(0xCC00100A) = 0x0C;                                 // clear PE token/finish status

  gen_mode = (1 << 4);                                      // 1 color channel, 1 TEV stage, no texgens
  bp(0x00000000 | gen_mode);
  bp(0x43000040);                                           // RGB8_Z24, z compare before texturing
  gx_set_z_mode(1, GX_LEQUAL, 1);
  cmode0 = (1 << 3) | (1 << 4);                             // color + alpha update
  bp(0x41000000 | cmode0);
  bp(0x42000000);
  gx_set_alpha_compare(GX_ALWAYS, 0, 0, GX_ALWAYS, 0);
  bp(0x59000000 | (342 >> 1) | ((342 >> 1) << 10));       // scissor offset
  gx_set_scissor(0, 0, 640, 528);
  gx_set_viewport(0, 0, 640, 480, 0, 1);
  // swap tables: RGBA, RRRA, GGGA, BBBA
  static const u8 sw[8] = { 0x4, 0xE, 0x0, 0xC, 0x5, 0xD, 0xA, 0xE };
  for (int i = 0; i < 8; i++) { ksel[i] = sw[i]; bp(((0xF6 + i) << 24) | ksel[i]); }
  for (int i = 0; i < 16; i++) { gx_set_tev_op(i, GX_PASSCLR); gx_set_tev_order(i, GX_TEXCOORDNULL, GX_TEXMAP_NULL, GX_COLOR0A0); }
  gx_set_num_tev_stages(1);
  // transform defaults
  gx_set_num_chans(1);
  gx_set_chan_ctrl(0, 0, GX_SRC_REG, GX_SRC_VTX, 0, GX_DF_NONE, GX_AF_NONE);
  gx_set_chan_ctrl(2, 0, GX_SRC_REG, GX_SRC_VTX, 0, GX_DF_NONE, GX_AF_NONE);
  gx_set_chan_amb(0, (GXColor){ 0, 0, 0, 0 });
  gx_set_chan_mat(0, (GXColor){ 255, 255, 255, 255 });
  gx_set_num_tex_gens(0);
  mat_a = 0 | (GX_IDENTITY << 6) | (GX_IDENTITY << 12) | (GX_IDENTITY << 18) | (GX_IDENTITY << 24);
  mat_b = GX_IDENTITY | (GX_IDENTITY << 6) | (GX_IDENTITY << 12) | (GX_IDENTITY << 18);
  cp(0x30, mat_a); cp(0x40, mat_b); xf(0x1018, mat_a); xf(0x1019, mat_b);
  Mtx id; gu_identity(id);
  gx_load_pos_mtx(id, GX_PNMTX0);
  gx_load_nrm_mtx(id, GX_PNMTX0);
  gx_load_tex_mtx(id, GX_IDENTITY);
  Mtx44 o; gu_ortho(o, 0, 480, 0, 640, 0, 1); gx_load_projection(o, 1);
  gx_clear_vtx_desc();
  // EFB copy defaults: full frame, no vertical filtering, black clear
  bp(0x49000000);
  bp(0x4A000000 | (639) | (479 << 10));
  bp(0x4D000000 | (640 * 2 / 32));
  bp(0x4E000000 | 256);
  bp(0x53000000 | (21 << 12) | (22 << 18));
  bp(0x54000000 | 21);
  gx_set_copy_clear((GXColor){ 0, 0, 0, 255 }, 0xFFFFFF);
  gx_flush();
}

void gx_set_viewport(f32 x, f32 y, f32 w, f32 h, f32 n, f32 f) {
  xf_begin(0x101A, 6);
  gx_wf(w * 0.5f); gx_wf(-h * 0.5f); gx_wf((f - n) * 16777215.0f);
  gx_wf(x + w * 0.5f + 342.0f); gx_wf(y + h * 0.5f + 342.0f); gx_wf(f * 16777215.0f);
}

void gx_set_scissor(u32 x, u32 y, u32 w, u32 h) {
  u32 x0 = x + 342, y0 = y + 342, x1 = x0 + w - 1, y1 = y0 + h - 1;
  bp(0x20000000 | y0 | (x0 << 12));
  bp(0x21000000 | y1 | (x1 << 12));
}

void gx_load_projection(const Mtx44 m, int ortho) {
  xf_begin(0x1020, 7);
  gx_wf(m[0][0]);
  gx_wf(ortho ? m[0][3] : m[0][2]);
  gx_wf(m[1][1]);
  gx_wf(ortho ? m[1][3] : m[1][2]);
  gx_wf(m[2][2]);
  gx_wf(m[2][3]);
  GX_FIFO_U32 = ortho ? 1 : 0;
}

void gx_load_pos_mtx(const Mtx m, u32 idx) {
  xf_begin(idx * 4, 12);
  for (int r = 0; r < 3; r++) for (int c = 0; c < 4; c++) gx_wf(m[r][c]);
}
void gx_load_tex_mtx(const Mtx m, u32 idx) { gx_load_pos_mtx(m, idx); }
void gx_load_nrm_mtx(const Mtx m, u32 idx) {
  xf_begin(0x400 + idx * 3, 9);
  for (int r = 0; r < 3; r++) for (int c = 0; c < 3; c++) gx_wf(m[r][c]);
}
void gx_set_current_mtx(u32 idx) {
  mat_a = (mat_a & ~63u) | idx;
  cp(0x30, mat_a); xf(0x1018, mat_a);
}

void gx_clear_vtx_desc(void) { vcd_lo = 0; vcd_hi = 0; cp(0x50, 0); cp(0x60, 0); }

void gx_set_vtx_desc(u32 attr, u32 type) {
  switch (attr) {
    case GX_VA_PNMTXIDX: vcd_lo = (vcd_lo & ~1u) | (type ? 1 : 0); break;
    case GX_VA_POS: vcd_lo = (vcd_lo & ~(3u << 9)) | (type << 9); break;
    case GX_VA_NRM: vcd_lo = (vcd_lo & ~(3u << 11)) | (type << 11); break;
    case GX_VA_CLR0: vcd_lo = (vcd_lo & ~(3u << 13)) | (type << 13); break;
    case GX_VA_CLR1: vcd_lo = (vcd_lo & ~(3u << 15)) | (type << 15); break;
    default:
      if (attr >= GX_VA_TEX0 && attr <= GX_VA_TEX0 + 7) { u32 n = attr - GX_VA_TEX0; vcd_hi = (vcd_hi & ~(3u << (n * 2))) | (type << (n * 2)); }
  }
  cp(0x50, vcd_lo); cp(0x60, vcd_hi);
  // the transform unit's vertex spec: colors, normals, texcoords
  u32 ncol = ((vcd_lo >> 13) & 3 ? 1 : 0) + ((vcd_lo >> 15) & 3 ? 1 : 0);
  u32 ntex = 0; for (int i = 0; i < 8; i++) if ((vcd_hi >> (i * 2)) & 3) ntex++;
  xf(0x1008, ncol | (((vcd_lo >> 11) & 3) ? 1 << 2 : 0) | (ntex << 4));
}

void gx_set_vtx_attr_fmt(u32 f, u32 attr, u32 cnt, u32 type, u32 frac) {
  f &= 7;
  switch (attr) {
    case GX_VA_POS: vat_a[f] = (vat_a[f] & ~0x1FFu) | cnt | (type << 1) | (frac << 4); break;
    case GX_VA_NRM: vat_a[f] = (vat_a[f] & ~(0xFu << 9)) | (cnt << 9) | (type << 10); break;
    case GX_VA_CLR0: vat_a[f] = (vat_a[f] & ~(0xFu << 13)) | (cnt << 13) | (type << 14); break;
    case GX_VA_CLR1: vat_a[f] = (vat_a[f] & ~(0xFu << 17)) | (cnt << 17) | (type << 18); break;
    case GX_VA_TEX0: vat_a[f] = (vat_a[f] & ~(0x1FFu << 21)) | (cnt << 21) | (type << 22) | (frac << 25); break;
    case GX_VA_TEX1: vat_b[f] = (vat_b[f] & ~0x1FFu) | cnt | (type << 1) | (frac << 4); break;
    case GX_VA_TEX2: vat_b[f] = (vat_b[f] & ~(0x1FFu << 9)) | (cnt << 9) | (type << 10) | (frac << 13); break;
    case GX_VA_TEX3: vat_b[f] = (vat_b[f] & ~(0x1FFu << 18)) | (cnt << 18) | (type << 19) | (frac << 22); break;
  }
  vat_a[f] |= 0x40000000;   // byte dequantization
  vat_b[f] |= 0x80000000;   // vertex cache enhance
  cp(0x70 + f, vat_a[f]); cp(0x80 + f, vat_b[f]); cp(0x90 + f, vat_c[f]);
}

void gx_set_array(u32 attr, const void *base, u32 stride) {
  u32 n = attr == GX_VA_POS ? 0 : attr == GX_VA_NRM ? 1 : attr == GX_VA_CLR0 ? 2 : attr == GX_VA_CLR1 ? 3 : 4 + (attr - GX_VA_TEX0);
  cp(0xA0 + n, MEM_PHYS(base));
  cp(0xB0 + n, stride);
}

void gx_set_num_chans(u32 n) {
  gen_mode = (gen_mode & ~(7u << 4)) | (n << 4);
  bp(gen_mode);
  xf(0x1009, n);
}

void gx_set_chan_ctrl(u32 chan, int enable, u32 ambsrc, u32 matsrc, u32 litmask, u32 diff, u32 attn) {
  u32 v = (matsrc & 1) | ((enable ? 1 : 0) << 1) | ((litmask & 0xF) << 2) | ((ambsrc & 1) << 6)
    | ((attn == GX_AF_SPEC ? GX_DF_NONE : diff) << 7) | ((attn != GX_AF_NONE) << 9) | ((attn != GX_AF_SPEC) << 10) | (((litmask >> 4) & 0xF) << 11);
  chan_ctrl[chan & 3] = v;
  xf(0x100E + (chan & 3), v);
  if (chan == 0) { chan_ctrl[2] = v; xf(0x1010, v); }   // COLOR0A0 sets alpha too
  if (chan == 1) { chan_ctrl[3] = v; xf(0x1011, v); }
}

static u32 col32(GXColor c) { return ((u32)c.r << 24) | ((u32)c.g << 16) | ((u32)c.b << 8) | c.a; }
void gx_set_chan_amb(u32 chan, GXColor c) { xf(0x100A + (chan & 1), col32(c)); }
void gx_set_chan_mat(u32 chan, GXColor c) { xf(0x100C + (chan & 1), col32(c)); }

void gx_load_light(u32 id, guVector pos, guVector dir, GXColor color, f32 a0, f32 a1, f32 a2, f32 k0, f32 k1, f32 k2) {
  xf_begin(0x603 + id * 16, 13);
  GX_FIFO_U32 = col32(color);
  gx_wf(a0); gx_wf(a1); gx_wf(a2);
  gx_wf(k0); gx_wf(k1); gx_wf(k2);
  gx_wf(pos.x); gx_wf(pos.y); gx_wf(pos.z);
  gx_wf(dir.x); gx_wf(dir.y); gx_wf(dir.z);
}

void gx_set_num_tex_gens(u32 n) {
  gen_mode = (gen_mode & ~0xFu) | n;
  bp(gen_mode);
  xf(0x103F, n);
}

void gx_set_tex_coord_gen(u32 n, u32 src_row, u32 mtx) {
  u32 abc1 = src_row < 5 ? 1 : 0;   // position / normal sources use 3 components
  xf(0x1040 + n, (src_row << 7) | (abc1 << 2));
  xf(0x1050 + n, 125);
  if (n < 4) { u32 sh = 6 + n * 6; mat_a = (mat_a & ~(63u << sh)) | (mtx << sh); cp(0x30, mat_a); xf(0x1018, mat_a); }
  else { u32 sh = (n - 4) * 6; mat_b = (mat_b & ~(63u << sh)) | (mtx << sh); cp(0x40, mat_b); xf(0x1019, mat_b); }
}

void gx_set_num_tev_stages(u32 n) {
  gen_mode = (gen_mode & ~(0xFu << 10)) | ((n - 1) << 10);
  bp(gen_mode);
}

void gx_set_tev_order(u32 stage, u32 coord, u32 map, u32 color) {
  u32 en = map != GX_TEXMAP_NULL;
  u32 v = (en ? map : 0) | ((coord == GX_TEXCOORDNULL ? 0 : coord) << 3) | (en << 6) | ((color == GX_COLORNULL ? 7 : color) << 7);
  u32 r = stage >> 1, sh = (stage & 1) * 12;
  tref[r] = (tref[r] & ~(0xFFFu << sh)) | (v << sh);
  bp(((0x28 + r) << 24) | tref[r]);
}

static void put_tev(u32 stage) {
  bp(((0xC0 + stage * 2) << 24) | tev_c[stage]);
  bp(((0xC1 + stage * 2) << 24) | tev_a[stage]);
}

void gx_set_tev_color_in(u32 s, u32 a, u32 b, u32 c, u32 d) { tev_c[s] = (tev_c[s] & ~0xFFFFu) | d | (c << 4) | (b << 8) | (a << 12); put_tev(s); }
void gx_set_tev_alpha_in(u32 s, u32 a, u32 b, u32 c, u32 d) { tev_a[s] = (tev_a[s] & ~(0xFFFu << 4)) | (d << 4) | (c << 7) | (b << 10) | (a << 13); put_tev(s); }
void gx_set_tev_color_op(u32 s, u32 sub, u32 bias, u32 scale, int clamp, u32 dest) {
  tev_c[s] = (tev_c[s] & 0xFFFF) | (bias << 16) | (sub << 18) | ((clamp ? 1 : 0) << 19) | (scale << 20) | (dest << 22); put_tev(s);
}
void gx_set_tev_alpha_op(u32 s, u32 sub, u32 bias, u32 scale, int clamp, u32 dest) {
  tev_a[s] = (tev_a[s] & 0xFFFF) | (bias << 16) | (sub << 18) | ((clamp ? 1 : 0) << 19) | (scale << 20) | (dest << 22); put_tev(s);
}

void gx_set_tev_op(u32 s, u32 mode) {
  switch (mode) {
    case GX_MODULATE: gx_set_tev_color_in(s, GX_CC_ZERO, GX_CC_TEXC, GX_CC_RASC, GX_CC_ZERO); gx_set_tev_alpha_in(s, GX_CA_ZERO, GX_CA_TEXA, GX_CA_RASA, GX_CA_ZERO); break;
    case GX_DECAL: gx_set_tev_color_in(s, GX_CC_RASC, GX_CC_TEXC, GX_CC_TEXA, GX_CC_ZERO); gx_set_tev_alpha_in(s, GX_CA_ZERO, GX_CA_ZERO, GX_CA_ZERO, GX_CA_RASA); break;
    case GX_BLEND: gx_set_tev_color_in(s, GX_CC_RASC, GX_CC_ONE, GX_CC_TEXC, GX_CC_ZERO); gx_set_tev_alpha_in(s, GX_CA_ZERO, GX_CA_TEXA, GX_CA_RASA, GX_CA_ZERO); break;
    case GX_REPLACE: gx_set_tev_color_in(s, GX_CC_ZERO, GX_CC_ZERO, GX_CC_ZERO, GX_CC_TEXC); gx_set_tev_alpha_in(s, GX_CA_ZERO, GX_CA_ZERO, GX_CA_ZERO, GX_CA_TEXA); break;
    default: gx_set_tev_color_in(s, GX_CC_ZERO, GX_CC_ZERO, GX_CC_ZERO, GX_CC_RASC); gx_set_tev_alpha_in(s, GX_CA_ZERO, GX_CA_ZERO, GX_CA_ZERO, GX_CA_RASA); break;
  }
  gx_set_tev_color_op(s, 0, 0, 0, 1, GX_TEVPREV);
  gx_set_tev_alpha_op(s, 0, 0, 0, 1, GX_TEVPREV);
}

void gx_set_tev_color(u32 reg, GXColor c) {
  bp(((0xE0 + reg * 2) << 24) | c.r | ((u32)c.a << 12));
  bp(((0xE1 + reg * 2) << 24) | c.b | ((u32)c.g << 12));
}
void gx_set_tev_kcolor(u32 reg, GXColor c) {
  bp(((0xE0 + reg * 2) << 24) | c.r | ((u32)c.a << 12) | (1u << 23));
  bp(((0xE1 + reg * 2) << 24) | c.b | ((u32)c.g << 12) | (1u << 23));
}
void gx_set_tev_ksel(u32 stage, u32 kcsel, u32 kasel) {
  u32 r = stage >> 1;
  if (stage & 1) ksel[r] = (ksel[r] & ~(0x3FFu << 14)) | (kcsel << 14) | (kasel << 19);
  else ksel[r] = (ksel[r] & ~(0x3FFu << 4)) | (kcsel << 4) | (kasel << 9);
  bp(((0xF6 + r) << 24) | ksel[r]);
}

void gx_set_z_mode(int enable, u32 func, int update) { zmode = (enable ? 1 : 0) | (func << 1) | ((update ? 1 : 0) << 4); bp(0x40000000 | zmode); }

void gx_set_blend_mode(u32 type, u32 src, u32 dst) {
  cmode0 = (cmode0 & ~(1u | 2u | (7u << 5) | (7u << 8) | (1u << 11)))
    | ((type == GX_BM_BLEND || type == GX_BM_SUBTRACT) ? 1 : 0) | ((type == GX_BM_LOGIC) ? 2 : 0)
    | (dst << 5) | (src << 8) | ((type == GX_BM_SUBTRACT) ? (1u << 11) : 0);
  bp(0x41000000 | cmode0);
}

void gx_set_alpha_compare(u32 comp0, u8 ref0, u32 op, u32 comp1, u8 ref1) {
  bp(0xF3000000 | ref0 | ((u32)ref1 << 8) | (comp0 << 16) | (comp1 << 19) | (op << 22));
}

void gx_set_cull_mode(u32 mode) {
  static const u8 hw[4] = { 0, 2, 1, 3 }; // GX_CULL_FRONT/BACK swap in hardware
  gen_mode = (gen_mode & ~(3u << 14)) | ((u32)hw[mode & 3] << 14);
  bp(gen_mode);
}

void gx_set_fog(u32 type, f32 startz, f32 endz, f32 nearz, f32 farz, GXColor color) {
  // linear fog in screen depth, perspective projection
  f32 A = farz * nearz / ((farz - nearz) * (endz - startz));
  f32 B = farz / (farz - nearz);
  f32 C = startz / (endz - startz);
  u32 b_shf = 0; f32 b = B;
  while (b > 1.0f && b_shf < 31) { b *= 0.5f; b_shf++; }
  while (b < 0.5f && b_shf > 0) { b *= 2.0f; b_shf--; }
  f32 a = A / (f32)(1 << (b_shf + 1));
  u32 bm = (u32)(b * 8388638.0f);
  u32 ab = fbits(a), cb = fbits(C);
  bp(0xEE000000 | (((ab >> 12) & 0x7FF)) | (((ab >> 23) & 0xFF) << 11) | ((ab >> 31) << 19));
  bp(0xEF000000 | (bm & 0xFFFFFF));
  bp(0xF0000000 | (b_shf + 1));
  bp(0xF1000000 | ((cb >> 12) & 0x7FF) | (((cb >> 23) & 0xFF) << 11) | ((cb >> 31) << 19) | (type << 21));
  bp(0xF2000000 | ((u32)color.r << 16) | ((u32)color.g << 8) | color.b);
}

void gx_set_copy_clear(GXColor c, u32 z) {
  copy_clear_ar = c.r | ((u32)c.a << 8); copy_clear_gb = c.b | ((u32)c.g << 8); copy_clear_z = z & 0xFFFFFF;
  bp(0x4F000000 | copy_clear_ar); bp(0x50000000 | copy_clear_gb); bp(0x51000000 | copy_clear_z);
}

void gx_copy_disp(void *xfbp, int clear) {
  bp(0x4B000000 | (MEM_PHYS(xfbp) >> 5));
  bp(0x52000000 | (1u << 14) | ((clear ? 1u : 0u) << 11) | 3);
}

void gx_init_tex(u32 map, const void *data, u32 w, u32 h, u32 fmt, u32 wrap_s, u32 wrap_t, u32 filter) {
  u32 hi = map >= 4 ? 0x20 : 0, n = map & 3;
  u32 mode0 = wrap_s | (wrap_t << 2) | ((filter ? 1u : 0u) << 4) | ((filter ? 4u : 0u) << 5);
  bp(((0x80 + hi + n) << 24) | mode0);
  bp(((0x84 + hi + n) << 24) | 0);
  bp(((0x88 + hi + n) << 24) | (w - 1) | ((h - 1) << 10) | (fmt << 20));
  bp(((0x8C + hi + n) << 24) | 0);
  bp(((0x94 + hi + n) << 24) | (MEM_PHYS(data) >> 5));
  bp(0x66001000);
}

void gx_set_tex_scale(u32 coord, u32 w, u32 h) {
  bp(((0x30 + coord * 2) << 24) | (w - 1));
  bp(((0x31 + coord * 2) << 24) | (h - 1));
}

void gx_draw_done(void) {
  bp(0x45000002);
  gx_flush();
  while (!(REG16(0xCC00100A) & 0x8)) { }
  REG16(0xCC00100A) = REG16(0xCC00100A) | 0x8;
}

u32 gx_pe_token(void) { return REG16(0xCC00100E); }

// ---------------------------------------------------------------- matrix helpers

f32 gu_sin(f32 deg) {
  f32 x = deg * 0.0174532925f;
  while (x > 3.14159265f) x -= 6.2831853f;
  while (x < -3.14159265f) x += 6.2831853f;
  f32 x2 = x * x;
  return x * (1.0f - x2 / 6.0f * (1.0f - x2 / 20.0f * (1.0f - x2 / 42.0f * (1.0f - x2 / 72.0f * (1.0f - x2 / 110.0f)))));
}
f32 gu_cos(f32 deg) { return gu_sin(deg + 90.0f); }
f32 gu_sqrt(f32 v) {
  if (v <= 0) return 0;
  f32 r = v > 1 ? v : 1;
  for (int i = 0; i < 20; i++) r = 0.5f * (r + v / r);
  return r;
}

void gu_identity(Mtx m) { for (int r = 0; r < 3; r++) for (int c = 0; c < 4; c++) m[r][c] = (r == c) ? 1.0f : 0.0f; }
void gu_translate(Mtx m, f32 x, f32 y, f32 z) { gu_identity(m); m[0][3] = x; m[1][3] = y; m[2][3] = z; }
void gu_scale(Mtx m, f32 x, f32 y, f32 z) { gu_identity(m); m[0][0] = x; m[1][1] = y; m[2][2] = z; }
void gu_rotate(Mtx m, char axis, f32 deg) {
  f32 s = gu_sin(deg), c = gu_cos(deg);
  gu_identity(m);
  if (axis == 'x') { m[1][1] = c; m[1][2] = -s; m[2][1] = s; m[2][2] = c; }
  else if (axis == 'y') { m[0][0] = c; m[0][2] = s; m[2][0] = -s; m[2][2] = c; }
  else { m[0][0] = c; m[0][1] = -s; m[1][0] = s; m[1][1] = c; }
}
void gu_concat(const Mtx a, const Mtx b, Mtx out) {
  Mtx t;
  for (int r = 0; r < 3; r++) for (int c = 0; c < 4; c++) {
    t[r][c] = a[r][0] * b[0][c] + a[r][1] * b[1][c] + a[r][2] * b[2][c] + (c == 3 ? a[r][3] : 0.0f);
  }
  for (int r = 0; r < 3; r++) for (int c = 0; c < 4; c++) out[r][c] = t[r][c];
}
void gu_perspective(Mtx44 m, f32 fovy, f32 aspect, f32 n, f32 f) {
  f32 a = fovy * 0.5f;
  f32 cot = gu_cos(a) / gu_sin(a);
  for (int r = 0; r < 4; r++) for (int c = 0; c < 4; c++) m[r][c] = 0;
  m[0][0] = cot / aspect; m[1][1] = cot;
  f32 tmp = 1.0f / (f - n);
  m[2][2] = -n * tmp; m[2][3] = -(f * n) * tmp; m[3][2] = -1.0f;
}
void gu_ortho(Mtx44 m, f32 t, f32 b, f32 l, f32 r, f32 n, f32 f) {
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) m[i][j] = 0;
  f32 tmp = 1.0f / (r - l); m[0][0] = 2.0f * tmp; m[0][3] = -(r + l) * tmp;
  tmp = 1.0f / (t - b); m[1][1] = 2.0f * tmp; m[1][3] = -(t + b) * tmp;
  tmp = 1.0f / (f - n); m[2][2] = -tmp; m[2][3] = -f * tmp;
  m[3][3] = 1.0f;
}
void gu_lookat(Mtx m, guVector eye, guVector up, guVector at) {
  guVector l = { eye.x - at.x, eye.y - at.y, eye.z - at.z };
  f32 n = gu_sqrt(l.x * l.x + l.y * l.y + l.z * l.z); l.x /= n; l.y /= n; l.z /= n;
  guVector r = { up.y * l.z - up.z * l.y, up.z * l.x - up.x * l.z, up.x * l.y - up.y * l.x };
  n = gu_sqrt(r.x * r.x + r.y * r.y + r.z * r.z); r.x /= n; r.y /= n; r.z /= n;
  guVector u = { l.y * r.z - l.z * r.y, l.z * r.x - l.x * r.z, l.x * r.y - l.y * r.x };
  m[0][0] = r.x; m[0][1] = r.y; m[0][2] = r.z; m[0][3] = -(eye.x * r.x + eye.y * r.y + eye.z * r.z);
  m[1][0] = u.x; m[1][1] = u.y; m[1][2] = u.z; m[1][3] = -(eye.x * u.x + eye.y * u.y + eye.z * u.z);
  m[2][0] = l.x; m[2][1] = l.y; m[2][2] = l.z; m[2][3] = -(eye.x * l.x + eye.y * l.y + eye.z * l.z);
}
