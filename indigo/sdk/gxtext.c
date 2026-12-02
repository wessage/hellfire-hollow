#include "gxtext.h"
#include "font.h"

#define ATLAS_W 128
#define ATLAS_H 96
static u8 atlas[ATLAS_W * ATLAS_H * 2] __attribute__((aligned(32)));

void text_init(void) {
  // IA8 texture: 4x4 tiles of (alpha, intensity) byte pairs
  int p = 0;
  for (int ty = 0; ty < ATLAS_H; ty += 4) for (int tx = 0; tx < ATLAS_W; tx += 4) {
    for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
      int px = tx + x, py = ty + y;
      int ch = (py / 16) * 16 + px / 8;
      int on = 0;
      if (ch < 95) on = (font8x16[ch][py % 16] >> (7 - (px % 8))) & 1;
      atlas[p++] = on ? 255 : 0;
      atlas[p++] = 255;
    }
  }
  dcache_flush(atlas, sizeof atlas);
}

void draw2d_begin(void) {
  Mtx44 o; gu_ortho(o, 0, 480, 0, 640, 0, 1);
  gx_load_projection(o, 1);
  Mtx id; gu_identity(id);
  gx_load_pos_mtx(id, GX_PNMTX1);
  gx_set_current_mtx(GX_PNMTX1);
  gx_set_z_mode(0, GX_ALWAYS, 0);
  gx_set_blend_mode(GX_BM_BLEND, GX_BL_SRCALPHA, GX_BL_INVSRCALPHA);
  gx_set_cull_mode(GX_CULL_NONE);
  gx_set_num_chans(1);
  gx_set_chan_ctrl(0, 0, GX_SRC_REG, GX_SRC_VTX, 0, GX_DF_NONE, GX_AF_NONE);
  gx_clear_vtx_desc();
  gx_set_vtx_desc(GX_VA_POS, GX_DIRECT);
  gx_set_vtx_desc(GX_VA_CLR0, GX_DIRECT);
  gx_set_vtx_desc(GX_VA_TEX0, GX_DIRECT);
  gx_set_vtx_attr_fmt(7, GX_VA_POS, GX_POS_XY, GX_F32, 0);
  gx_set_vtx_attr_fmt(7, GX_VA_CLR0, GX_CLR_RGBA, GX_RGBA8, 0);
  gx_set_vtx_attr_fmt(7, GX_VA_TEX0, GX_TEX_ST, GX_F32, 0);
  gx_init_tex(7, atlas, ATLAS_W, ATLAS_H, GX_TF_IA8, GX_CLAMP, GX_CLAMP, GX_NEAR);
  gx_set_num_tex_gens(1);
  gx_set_tex_coord_gen(0, 5, GX_IDENTITY);
  gx_set_tex_scale(0, ATLAS_W, ATLAS_H);
  gx_set_num_tev_stages(1);
}

void draw2d_end(void) {
  gx_set_z_mode(1, GX_LEQUAL, 1);
  gx_set_blend_mode(GX_BM_NONE, GX_BL_ONE, GX_BL_ZERO);
  gx_set_current_mtx(GX_PNMTX0);
}

f32 text_width(const char *s, f32 scale) { return (f32)strlen(s) * 8.0f * scale; }

void text_draw(f32 x, f32 y, f32 scale, u32 rgba, const char *s) {
  gx_set_tev_order(0, 0, 7, GX_COLOR0A0);
  gx_set_tev_op(0, GX_MODULATE);
  int n = (int)strlen(s);
  if (!n) return;
  gx_begin(GX_QUADS, 7, (u16)(n * 4));
  for (int i = 0; i < n; i++) {
    int ch = (u8)s[i] - 32;
    if (ch < 0 || ch > 94) ch = 0;
    f32 u0 = (f32)((ch % 16) * 8) / ATLAS_W, v0 = (f32)((ch / 16) * 16) / ATLAS_H;
    f32 u1 = u0 + 8.0f / ATLAS_W, v1 = v0 + 16.0f / ATLAS_H;
    f32 x0 = x + i * 8 * scale, x1 = x0 + 8 * scale, y1 = y + 16 * scale;
    gx_pos2f(x0, y); gx_clr1u32(rgba); gx_tex2f(u0, v0);
    gx_pos2f(x1, y); gx_clr1u32(rgba); gx_tex2f(u1, v0);
    gx_pos2f(x1, y1); gx_clr1u32(rgba); gx_tex2f(u1, v1);
    gx_pos2f(x0, y1); gx_clr1u32(rgba); gx_tex2f(u0, v1);
  }
}

void rect_draw(f32 x, f32 y, f32 w, f32 h, u32 top, u32 bottom) {
  gx_set_tev_order(0, GX_TEXCOORDNULL, GX_TEXMAP_NULL, GX_COLOR0A0);
  gx_set_tev_op(0, GX_PASSCLR);
  gx_begin(GX_QUADS, 7, 4);
  gx_pos2f(x, y); gx_clr1u32(top); gx_tex2f(0, 0);
  gx_pos2f(x + w, y); gx_clr1u32(top); gx_tex2f(0, 0);
  gx_pos2f(x + w, y + h); gx_clr1u32(bottom); gx_tex2f(0, 0);
  gx_pos2f(x, y + h); gx_clr1u32(bottom); gx_tex2f(0, 0);
}
