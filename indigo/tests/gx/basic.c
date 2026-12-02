// GX smoke test: vertex colors, a lit + textured cube, alpha blending and the EFB->XFB copy.
#include "gx.h"

static u8 tex[64 * 64 * 4] __attribute__((aligned(32)));

// write a 64x64 RGBA8 texture in GX tile layout (4x4 tiles, AR block then GB block)
static void make_texture(void) {
  int p = 0;
  for (int ty = 0; ty < 64; ty += 4) for (int tx = 0; tx < 64; tx += 4) {
    u8 *blk = tex + p;
    for (int i = 0; i < 16; i++) {
      int x = tx + (i & 3), y = ty + (i >> 2);
      int check = ((x >> 3) ^ (y >> 3)) & 1;
      u8 r = check ? 250 : 60, g = check ? 200 : 40, b = check ? 80 : 140;
      blk[i * 2] = 255; blk[i * 2 + 1] = r;
      blk[32 + i * 2] = g; blk[32 + i * 2 + 1] = b;
    }
    p += 64;
  }
  dcache_flush(tex, sizeof tex);
}

static void cube_face(f32 nx, f32 ny, f32 nz, const f32 v[4][3]) {
  static const f32 uv[4][2] = { { 0, 0 }, { 1, 0 }, { 1, 1 }, { 0, 1 } };
  for (int i = 0; i < 4; i++) { gx_pos3f(v[i][0], v[i][1], v[i][2]); gx_nrm3f(nx, ny, nz); gx_tex2f(uv[i][0], uv[i][1]); }
}

int main(void) {
  video_init();
  gx_init();
  make_texture();
  gx_set_copy_clear((GXColor){ 30, 20, 70, 255 }, 0xFFFFFF);
  Mtx44 proj; gu_perspective(proj, 60, 640.0f / 480.0f, 1.0f, 100.0f);
  Mtx view; gu_lookat(view, (guVector){ 0, 1.5f, 6 }, (guVector){ 0, 1, 0 }, (guVector){ 0, 0, 0 });
  int fb = 1;
  for (u32 frame = 0;; frame++) {
    gx_load_projection(proj, 0);
    // --- triangle with vertex colors (format 0: pos f32 xyz + color rgba8)
    gx_clear_vtx_desc();
    gx_set_vtx_desc(GX_VA_POS, GX_DIRECT);
    gx_set_vtx_desc(GX_VA_CLR0, GX_DIRECT);
    gx_set_vtx_attr_fmt(0, GX_VA_POS, GX_POS_XYZ, GX_F32, 0);
    gx_set_vtx_attr_fmt(0, GX_VA_CLR0, GX_CLR_RGBA, GX_RGBA8, 0);
    gx_set_num_chans(1); gx_set_num_tex_gens(0);
    gx_set_chan_ctrl(0, 0, GX_SRC_REG, GX_SRC_VTX, 0, GX_DF_NONE, GX_AF_NONE);
    gx_set_tev_order(0, GX_TEXCOORDNULL, GX_TEXMAP_NULL, GX_COLOR0A0);
    gx_set_tev_op(0, GX_PASSCLR);
    gx_set_blend_mode(GX_BM_NONE, GX_BL_ONE, GX_BL_ZERO);
    Mtx m, mv; gu_translate(m, -2.2f, 0, 0); gu_concat(view, m, mv);
    gx_load_pos_mtx(mv, GX_PNMTX0); gx_set_current_mtx(GX_PNMTX0);
    gx_begin(GX_TRIANGLES, 0, 3);
    gx_pos3f(0, 1.2f, 0); gx_clr4u8(255, 40, 40, 255);
    gx_pos3f(-1, -0.8f, 0); gx_clr4u8(40, 255, 40, 255);
    gx_pos3f(1, -0.8f, 0); gx_clr4u8(40, 80, 255, 255);
    gx_end();
    // --- lit textured cube (format 1: pos f32, normal f32, tex0 f32 st)
    gx_clear_vtx_desc();
    gx_set_vtx_desc(GX_VA_POS, GX_DIRECT);
    gx_set_vtx_desc(GX_VA_NRM, GX_DIRECT);
    gx_set_vtx_desc(GX_VA_TEX0, GX_DIRECT);
    gx_set_vtx_attr_fmt(1, GX_VA_POS, GX_POS_XYZ, GX_F32, 0);
    gx_set_vtx_attr_fmt(1, GX_VA_NRM, GX_NRM_XYZ, GX_F32, 0);
    gx_set_vtx_attr_fmt(1, GX_VA_TEX0, GX_TEX_ST, GX_F32, 0);
    gx_init_tex(0, tex, 64, 64, GX_TF_RGBA8, GX_REPEAT, GX_REPEAT, GX_LINEAR);
    gx_set_num_tex_gens(1);
    gx_set_tex_coord_gen(0, 5, GX_IDENTITY);
    gx_set_tex_scale(0, 64, 64);
    gx_set_chan_ctrl(0, 1, GX_SRC_REG, GX_SRC_REG, 1, GX_DF_CLAMP, GX_AF_NONE);
    gx_set_chan_amb(0, (GXColor){ 60, 60, 70, 255 });
    gx_set_chan_mat(0, (GXColor){ 255, 255, 255, 255 });
    gx_load_light(0, (guVector){ 50, 80, 100 }, (guVector){ 0, 0, -1 }, (GXColor){ 255, 255, 240, 255 }, 1, 0, 0, 1, 0, 0);
    gx_set_tev_order(0, 0, 0, GX_COLOR0A0);
    gx_set_tev_op(0, GX_MODULATE);
    Mtx rx, ry, rot, t; gu_rotate(rx, 'x', 25); gu_rotate(ry, 'y', (f32)(frame * 2 % 360)); gu_concat(ry, rx, rot);
    gu_translate(t, 1.6f, 0, 0); gu_concat(t, rot, m); gu_concat(view, m, mv);
    gx_load_pos_mtx(mv, GX_PNMTX0);
    gx_load_nrm_mtx(mv, GX_PNMTX0);
    static const f32 F[6][4][3] = {
      { { -1, 1, 1 }, { 1, 1, 1 }, { 1, -1, 1 }, { -1, -1, 1 } }, { { 1, 1, -1 }, { -1, 1, -1 }, { -1, -1, -1 }, { 1, -1, -1 } },
      { { -1, 1, -1 }, { 1, 1, -1 }, { 1, 1, 1 }, { -1, 1, 1 } }, { { -1, -1, 1 }, { 1, -1, 1 }, { 1, -1, -1 }, { -1, -1, -1 } },
      { { 1, 1, 1 }, { 1, 1, -1 }, { 1, -1, -1 }, { 1, -1, 1 } }, { { -1, 1, -1 }, { -1, 1, 1 }, { -1, -1, 1 }, { -1, -1, -1 } },
    };
    static const f32 N[6][3] = { { 0, 0, 1 }, { 0, 0, -1 }, { 0, 1, 0 }, { 0, -1, 0 }, { 1, 0, 0 }, { -1, 0, 0 } };
    gx_begin(GX_QUADS, 1, 24);
    for (int f = 0; f < 6; f++) cube_face(N[f][0], N[f][1], N[f][2], F[f]);
    gx_end();
    // --- translucent overlay quad (orthographic, alpha blended)
    Mtx44 ortho; gu_ortho(ortho, 0, 480, 0, 640, 0, 1);
    gx_load_projection(ortho, 1);
    Mtx id; gu_identity(id); gx_load_pos_mtx(id, GX_PNMTX0);
    gx_clear_vtx_desc();
    gx_set_vtx_desc(GX_VA_POS, GX_DIRECT);
    gx_set_vtx_desc(GX_VA_CLR0, GX_DIRECT);
    gx_set_num_tex_gens(0);
    gx_set_chan_ctrl(0, 0, GX_SRC_REG, GX_SRC_VTX, 0, GX_DF_NONE, GX_AF_NONE);
    gx_set_tev_order(0, GX_TEXCOORDNULL, GX_TEXMAP_NULL, GX_COLOR0A0);
    gx_set_tev_op(0, GX_PASSCLR);
    gx_set_z_mode(0, GX_ALWAYS, 0);
    gx_set_blend_mode(GX_BM_BLEND, GX_BL_SRCALPHA, GX_BL_INVSRCALPHA);
    gx_begin(GX_QUADS, 0, 4);
    gx_pos3f(40, 380, 0); gx_clr4u8(255, 255, 255, 120);
    gx_pos3f(600, 380, 0); gx_clr4u8(255, 255, 255, 120);
    gx_pos3f(600, 440, 0); gx_clr4u8(80, 200, 255, 200);
    gx_pos3f(40, 440, 0); gx_clr4u8(80, 200, 255, 200);
    gx_end();
    gx_set_z_mode(1, GX_LEQUAL, 1);
    gx_set_blend_mode(GX_BM_NONE, GX_BL_ONE, GX_BL_ZERO);
    gx_draw_done();
    gx_copy_disp(xfb[fb], 1);
    gx_draw_done();
    video_set_xfb(xfb[fb]);
    video_wait_vsync();
    fb ^= 1;
    if (frame == 2) printf("gx frame ok\n");
  }
}
