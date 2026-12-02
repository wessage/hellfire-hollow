// @name: Cube Garden
// @desc: A 3D scene drawn by the emulated graphics chip: lit, textured cubes in fog. Move the stick to look around, A changes colors.
// @order: 1
// @sources: ../sdk/gx.c ../sdk/gxtext.c
#include "gx.h"
#include "gxtext.h"

static u8 ground_tex[64 * 64 * 4] __attribute__((aligned(32)));
static u8 cube_tex[32 * 32 * 4] __attribute__((aligned(32)));

typedef struct { f32 x, z, base, size, phase, speed; int color; } Block;
static Block blocks[64];
static int nblocks;

static const GXColor palettes[3][5] = {
  { { 112, 92, 255, 255 }, { 160, 140, 255, 255 }, { 80, 200, 255, 255 }, { 255, 205, 90, 255 }, { 235, 110, 200, 255 } },
  { { 60, 200, 140, 255 }, { 140, 230, 120, 255 }, { 250, 240, 140, 255 }, { 90, 170, 255, 255 }, { 255, 150, 90, 255 } },
  { { 255, 120, 90, 255 }, { 255, 190, 110, 255 }, { 250, 90, 140, 255 }, { 180, 110, 255, 255 }, { 255, 230, 170, 255 } },
};
static const GXColor skies[3] = { { 34, 22, 84, 255 }, { 20, 52, 64, 255 }, { 70, 26, 52, 255 } };

static u32 rng = 1234567;
static f32 frand(void) { rng = rng * 1103515245u + 12345u; return (f32)((rng >> 8) & 0xFFFF) / 65535.0f; }

// RGBA8 texture writer: (x, y) -> color, in GX 4x4 tiles
static void put_rgba8(u8 *dst, int w, int x, int y, u8 r, u8 g, u8 b, u8 a) {
  int tile = (y / 4) * (w / 4) + x / 4, i = (y % 4) * 4 + (x % 4);
  u8 *blk = dst + tile * 64;
  blk[i * 2] = a; blk[i * 2 + 1] = r; blk[32 + i * 2] = g; blk[32 + i * 2 + 1] = b;
}

static void make_textures(void) {
  for (int y = 0; y < 64; y++) for (int x = 0; x < 64; x++) {
    int edge = (x % 32 < 2) || (y % 32 < 2);
    int check = ((x / 32) ^ (y / 32)) & 1;
    u8 v = edge ? 255 : check ? 210 : 190;
    put_rgba8(ground_tex, 64, x, y, v, v, v, 255);
  }
  for (int y = 0; y < 32; y++) for (int x = 0; x < 32; x++) {
    int dx = x < 16 ? x : 31 - x, dy = y < 16 ? y : 31 - y;
    int d = dx < dy ? dx : dy;
    u8 v = d < 2 ? 255 : d < 4 ? 235 : 205 + (u8)((x * 7 + y * 3) % 12);
    put_rgba8(cube_tex, 32, x, y, v, v, v, 255);
  }
  dcache_flush(ground_tex, sizeof ground_tex);
  dcache_flush(cube_tex, sizeof cube_tex);
}

static void make_garden(void) {
  // two rings of pillars and some scattered stones
  for (int i = 0; i < 12; i++) {
    f32 a = i * 30.0f;
    blocks[nblocks++] = (Block){ gu_cos(a) * 7.0f, gu_sin(a) * 7.0f, 0.6f + (i % 3) * 0.5f, 0.9f, frand() * 360, 40 + frand() * 40, i % 5 };
  }
  for (int i = 0; i < 18; i++) {
    f32 a = i * 20.0f + 10;
    blocks[nblocks++] = (Block){ gu_cos(a) * 12.0f, gu_sin(a) * 12.0f, 0.4f + frand() * 1.6f, 0.7f + frand() * 0.8f, frand() * 360, 20 + frand() * 30, (i + 2) % 5 };
  }
  while (nblocks < 56) {
    f32 x = (frand() - 0.5f) * 34, z = (frand() - 0.5f) * 34;
    if (x * x + z * z < 20) continue;
    blocks[nblocks++] = (Block){ x, z, 0.2f + frand() * 0.4f, 0.35f + frand() * 0.5f, frand() * 360, 60 + frand() * 60, nblocks % 5 };
  }
}

static const f32 FACES[6][4][3] = {
  { { -1, 1, 1 }, { 1, 1, 1 }, { 1, -1, 1 }, { -1, -1, 1 } }, { { 1, 1, -1 }, { -1, 1, -1 }, { -1, -1, -1 }, { 1, -1, -1 } },
  { { -1, 1, -1 }, { 1, 1, -1 }, { 1, 1, 1 }, { -1, 1, 1 } }, { { -1, -1, 1 }, { 1, -1, 1 }, { 1, -1, -1 }, { -1, -1, -1 } },
  { { 1, 1, 1 }, { 1, 1, -1 }, { 1, -1, -1 }, { 1, -1, 1 } }, { { -1, 1, -1 }, { -1, 1, 1 }, { -1, -1, 1 }, { -1, -1, -1 } },
};
static const f32 NORMALS[6][3] = { { 0, 0, 1 }, { 0, 0, -1 }, { 0, 1, 0 }, { 0, -1, 0 }, { 1, 0, 0 }, { -1, 0, 0 } };
static const f32 UV[4][2] = { { 0, 0 }, { 1, 0 }, { 1, 1 }, { 0, 1 } };

static void draw_cube(void) {
  gx_begin(GX_QUADS, 1, 24);
  for (int f = 0; f < 6; f++) for (int i = 0; i < 4; i++) {
    gx_pos3f(FACES[f][i][0], FACES[f][i][1], FACES[f][i][2]);
    gx_nrm3f(NORMALS[f][0], NORMALS[f][1], NORMALS[f][2]);
    gx_tex2f(UV[i][0], UV[i][1]);
  }
}

static void set_model(const Mtx view, f32 x, f32 y, f32 z, f32 s, f32 ry, f32 rx) {
  Mtx m, r1, r2, sc, t, mv;
  gu_rotate(r1, 'y', ry); gu_rotate(r2, 'x', rx); gu_concat(r1, r2, m);
  gu_scale(sc, s, s, s); gu_concat(m, sc, m);
  gu_translate(t, x, y, z); gu_concat(t, m, m);
  gu_concat(view, m, mv);
  gx_load_pos_mtx(mv, GX_PNMTX0);
  gx_load_nrm_mtx(mv, GX_PNMTX0);
}

static GXColor mix(GXColor a, GXColor b, f32 t) {
  return (GXColor){ (u8)(a.r + (b.r - a.r) * t), (u8)(a.g + (b.g - a.g) * t), (u8)(a.b + (b.b - a.b) * t), 255 };
}

int main(void) {
  video_init();
  pad_init();
  gx_init();
  text_init();
  make_textures();
  make_garden();
  Mtx44 proj; gu_perspective(proj, 55, 640.0f / 480.0f, 0.5f, 120.0f);
  f32 yaw = 30, pitch = 22, dist = 19, t = 0;
  int pal = 0, prevPal = 0; f32 palMix = 1;
  u16 prevButtons = 0;
  int idle = 0, fb = 1;
  for (u32 frame = 0;; frame++) {
    pad_t pad; pad_read(&pad, 1);
    u16 pressed = pad.buttons & ~prevButtons; prevButtons = pad.buttons;
    if (pressed & PAD_A) { prevPal = pal; pal = (pal + 1) % 3; palMix = 0; }
    f32 sx = pad.stick_x / 100.0f, sy = pad.stick_y / 100.0f;
    if (sx * sx < 0.01f) sx = 0; if (sy * sy < 0.01f) sy = 0;
    f32 cy = pad.substick_y / 100.0f; if (cy * cy < 0.01f) cy = 0;
    if (sx || sy || cy || pad.buttons) idle = 0; else idle++;
    yaw += sx * 2.0f + (idle > 90 ? 0.15f : 0);
    dist -= sy * 0.3f; if (dist < 8) dist = 8; if (dist > 32) dist = 32;
    pitch += cy * 1.2f; if (pitch < 6) pitch = 6; if (pitch > 70) pitch = 70;
    if (pad.buttons & PAD_UP) pitch += 1; if (pad.buttons & PAD_DOWN) pitch -= 1;
    t += 1.0f / 60.0f;
    if (palMix < 1) palMix += 0.03f; if (palMix > 1) palMix = 1;
    GXColor sky = mix(skies[prevPal], skies[pal], palMix);

    guVector eye = { gu_cos(yaw) * gu_cos(pitch) * dist, gu_sin(pitch) * dist + 1, gu_sin(yaw) * gu_cos(pitch) * dist };
    Mtx view; gu_lookat(view, eye, (guVector){ 0, 1, 0 }, (guVector){ 0, 1.2f, 0 });
    gx_set_copy_clear(sky, 0xFFFFFF);
    gx_load_projection(proj, 0);
    gx_set_viewport(0, 0, 640, 480, 0, 1);
    gx_set_fog(2, 14.0f, 48.0f, 0.5f, 120.0f, sky);
    // light: a far "sun" transformed into view space
    guVector sun = { 30, 60, 20 };
    guVector ls = { view[0][0] * sun.x + view[0][1] * sun.y + view[0][2] * sun.z + view[0][3],
                    view[1][0] * sun.x + view[1][1] * sun.y + view[1][2] * sun.z + view[1][3],
                    view[2][0] * sun.x + view[2][1] * sun.y + view[2][2] * sun.z + view[2][3] };
    gx_load_light(0, ls, (guVector){ 0, 0, -1 }, (GXColor){ 255, 246, 230, 255 }, 1, 0, 0, 1, 0, 0);
    // shared 3D state: position, normal, texcoord; lit material color modulated by texture
    gx_clear_vtx_desc();
    gx_set_vtx_desc(GX_VA_POS, GX_DIRECT);
    gx_set_vtx_desc(GX_VA_NRM, GX_DIRECT);
    gx_set_vtx_desc(GX_VA_TEX0, GX_DIRECT);
    gx_set_vtx_attr_fmt(1, GX_VA_POS, GX_POS_XYZ, GX_F32, 0);
    gx_set_vtx_attr_fmt(1, GX_VA_NRM, GX_NRM_XYZ, GX_F32, 0);
    gx_set_vtx_attr_fmt(1, GX_VA_TEX0, GX_TEX_ST, GX_F32, 0);
    gx_set_num_chans(1);
    gx_set_chan_ctrl(0, 1, GX_SRC_REG, GX_SRC_REG, 1, GX_DF_CLAMP, GX_AF_NONE);
    gx_set_chan_amb(0, (GXColor){ 70, 62, 110, 255 });
    gx_set_num_tex_gens(1);
    gx_set_tex_coord_gen(0, 5, GX_IDENTITY);
    gx_set_num_tev_stages(1);
    gx_set_tev_order(0, 0, 0, GX_COLOR0A0);
    gx_set_tev_op(0, GX_MODULATE);
    gx_set_cull_mode(GX_CULL_BACK);
    gx_set_blend_mode(GX_BM_NONE, GX_BL_ONE, GX_BL_ZERO);
    gx_set_z_mode(1, GX_LEQUAL, 1);
    // ground: tiled plane
    gx_init_tex(0, ground_tex, 64, 64, GX_TF_RGBA8, GX_REPEAT, GX_REPEAT, GX_LINEAR);
    gx_set_tex_scale(0, 64, 64);
    GXColor groundCol = mix(palettes[prevPal][0], palettes[pal][0], palMix);
    gx_set_chan_mat(0, (GXColor){ (u8)(groundCol.r / 2 + 40), (u8)(groundCol.g / 2 + 30), (u8)(groundCol.b / 2 + 50), 255 });
    { Mtx id; gu_identity(id); gu_concat(view, id, id); gx_load_pos_mtx(id, GX_PNMTX0); gx_load_nrm_mtx(id, GX_PNMTX0); }
    for (int gz = -5; gz < 5; gz++) {
      gx_begin(GX_QUADS, 1, 40);
      for (int gxi = -5; gxi < 5; gxi++) {
        f32 x0 = gxi * 4.0f, z0 = gz * 4.0f;
        gx_pos3f(x0, 0, z0); gx_nrm3f(0, 1, 0); gx_tex2f(0, 0);
        gx_pos3f(x0 + 4, 0, z0); gx_nrm3f(0, 1, 0); gx_tex2f(1, 0);
        gx_pos3f(x0 + 4, 0, z0 + 4); gx_nrm3f(0, 1, 0); gx_tex2f(1, 1);
        gx_pos3f(x0, 0, z0 + 4); gx_nrm3f(0, 1, 0); gx_tex2f(0, 1);
      }
    }
    // cubes
    gx_init_tex(0, cube_tex, 32, 32, GX_TF_RGBA8, GX_CLAMP, GX_CLAMP, GX_LINEAR);
    gx_set_tex_scale(0, 32, 32);
    for (int i = 0; i < nblocks; i++) {
      Block *b = &blocks[i];
      f32 bob = gu_sin(b->phase + t * b->speed) * 0.25f;
      gx_set_chan_mat(0, mix(palettes[prevPal][b->color], palettes[pal][b->color], palMix));
      set_model(view, b->x, b->base + b->size + bob, b->z, b->size, b->phase + t * b->speed * 0.5f, 0);
      draw_cube();
    }
    // the glowing core and its glass shell in the middle
    gx_set_chan_ctrl(0, 0, GX_SRC_REG, GX_SRC_REG, 0, GX_DF_NONE, GX_AF_NONE);
    gx_set_chan_mat(0, (GXColor){ 225, 210, 255, 255 });
    set_model(view, 0, 2.2f + gu_sin(t * 70) * 0.2f, 0, 0.7f, t * 50, t * 35);
    draw_cube();
    gx_set_chan_ctrl(0, 1, GX_SRC_REG, GX_SRC_REG, 1, GX_DF_CLAMP, GX_AF_NONE);
    gx_set_blend_mode(GX_BM_BLEND, GX_BL_SRCALPHA, GX_BL_INVSRCALPHA);
    gx_set_z_mode(1, GX_LEQUAL, 0);
    gx_set_chan_mat(0, (GXColor){ 120, 100, 255, 90 });
    gx_set_chan_ctrl(2, 0, GX_SRC_REG, GX_SRC_REG, 0, GX_DF_NONE, GX_AF_NONE);
    gx_set_tev_op(0, GX_PASSCLR);
    set_model(view, 0, 2.2f, 0, 1.6f, -t * 20, 20);
    gx_set_cull_mode(GX_CULL_FRONT); draw_cube();
    gx_set_cull_mode(GX_CULL_BACK); draw_cube();
    gx_set_chan_ctrl(2, 0, GX_SRC_REG, GX_SRC_VTX, 0, GX_DF_NONE, GX_AF_NONE);
    gx_set_fog(0, 0, 0, 0, 0, sky);
    // 2D overlay
    draw2d_begin();
    rect_draw(0, 0, 640, 56, 0x0C062AE0, 0x0C062A00);
    text_draw(32, 16, 2, 0xFFFFFFFF, "CUBE GARDEN");
    rect_draw(0, 430, 640, 50, 0x0C062A00, 0x0C062AE0);
    text_draw(32, 448, 1, 0xCFC6FFFF, "Stick: orbit and zoom   C-Stick: tilt   A: new colors");
    draw2d_end();

    gx_draw_done();
    gx_copy_disp(xfb[fb], 1);
    gx_draw_done();
    video_set_xfb(xfb[fb]);
    video_wait_vsync();
    fb ^= 1;
  }
}
