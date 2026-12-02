// @name: Cube Dash
// @desc: A small racing game made for Indigo. Steer with the stick, jump with A, grab the gold cubes and dodge the walls.
// @order: 0
// @sources: ../sdk/gx.c ../sdk/gxtext.c
#include "gx.h"
#include "gxtext.h"

// ------------------------------------------------------------------ music (generated at startup)
#define RATE 32000
#define BPM 144
#define STEP_FRAMES (RATE * 60 / BPM / 4)          // one 16th note
#define LOOP_STEPS (16 * 4)                         // 4 bars (the DMA plays at most ~1 MB)
#define LOOP_FRAMES (STEP_FRAMES * LOOP_STEPS)
static s16 music[LOOP_FRAMES * 2] __attribute__((aligned(32)));

static u32 note_inc[128];
static void make_note_table(void) {
  f32 f = 8.1757989f;  // MIDI note 0
  for (int n = 0; n < 128; n++) { note_inc[n] = (u32)(f * (4294967296.0f / RATE)); f *= 1.0594630943f; }
}

// chords (root notes, MIDI): Am F C G, twice
static const u8 roots[8] = { 45, 41, 48, 43, 45, 41, 48, 43 };
static const u8 chord_kind[8] = { 0, 1, 1, 1, 0, 1, 1, 1 }; // 0 minor, 1 major
// lead melody: one note per 8th (0 = rest), 8 per bar
static const u8 lead[64] = {
  76, 0, 72, 74, 76, 79, 76, 72,   77, 0, 76, 74, 72, 0, 69, 72,
  72, 0, 76, 79, 84, 0, 79, 76,    74, 0, 71, 74, 79, 0, 74, 71,
  76, 79, 81, 0, 79, 76, 72, 0,    77, 76, 74, 72, 74, 0, 72, 69,
  72, 76, 79, 84, 83, 0, 79, 76,   74, 0, 79, 0, 83, 81, 79, 74,
};

static void make_music(void) {
  make_note_table();
  u32 seed = 1;
  u32 pb = 0, pl = 0, pa = 0;
  for (int step = 0; step < LOOP_STEPS; step++) {
    int bar = step / 16, s16i = step % 16;
    int root = roots[bar];
    int third = chord_kind[bar] ? 4 : 3;
    int arp[4] = { root + 12, root + 12 + third, root + 19, root + 24 };
    int ln = lead[bar * 8 + s16i / 2];
    int lead_on = ln && (s16i % 2 == 0 || lead[bar * 8 + s16i / 2] == ln);
    u32 ib = note_inc[root - 12 + ((s16i % 4 == 2) ? 12 : 0)];
    u32 il = ln ? note_inc[ln] : 0;
    u32 ia = note_inc[arp[s16i % 4]];
    for (int f = 0; f < STEP_FRAMES; f++) {
      int t = f * 256 / STEP_FRAMES;                         // 0..255 progress through the step
      // bass: triangle with a short decay
      pb += ib;
      int tri = (int)(pb >> 16) - 32768; tri = tri < 0 ? -tri : tri; tri = (tri - 16384) * 2;
      int bass = tri * (300 - t) / 300 / 5;
      // lead: square 25% duty, slight decay
      pl += il;
      int lead_s = 0;
      if (lead_on && il) lead_s = ((pl >> 30) == 0 ? 5200 : -1700) * (420 - t) / 420;
      // arpeggio: thin square, quiet
      pa += ia;
      int arp_s = ((pa >> 29) == 0 ? 1600 : -230) * (256 - t) / 256;
      // drums
      int drum = 0;
      if (s16i % 4 == 0 && f < 2400) {                       // kick on each beat
        f32 env = 1.0f - f / 2400.0f;
        static u32 kp; kp += (u32)((60 + 140 * env) * (4294967296.0f / RATE));
        int sq = (int)(kp >> 16) - 32768;
        drum += (int)(sq * env * 0.45f);
      }
      if (s16i % 4 == 2 && f < 900) {                        // hi-hat on the off-beat
        seed = seed * 1103515245u + 12345u;
        drum += (int)((s16)(seed >> 16)) * (900 - f) / 900 / 6;
      }
      if (s16i % 8 == 4 && f < 3000) {                       // snare
        seed = seed * 1103515245u + 12345u;
        drum += (int)((s16)(seed >> 16)) * (3000 - f) / 3000 / 3;
      }
      int l = bass + lead_s * 6 / 10 + arp_s + drum;
      int r = bass + lead_s * 4 / 10 + arp_s * 7 / 10 + drum;
      if (l > 32767) l = 32767; if (l < -32768) l = -32768;
      if (r > 32767) r = 32767; if (r < -32768) r = -32768;
      int idx = (step * STEP_FRAMES + f) * 2;
      music[idx] = (s16)l; music[idx + 1] = (s16)r;
    }
  }
  dcache_flush(music, sizeof music);
}

static void start_music(void) {
  AI_REG(0) = (AI_REG(0) & ~0x40) | 0x40;                   // DMA at 32 kHz
  u32 a = MEM_PHYS(music);
  DSP_REG16(0x30) = a >> 16; DSP_REG16(0x32) = a & 0xFFFF;
  DSP_REG16(0x36) = 0x8000 | (sizeof music / 32);
}

// ------------------------------------------------------------------ game
#define ROWS 24
#define ROW_GAP 7.0f
typedef struct { f32 z; f32 gap_x; f32 gap_w; int kind; int gem_lane; int gem_taken; } Row;
static Row rows[ROWS];
static u32 rng = 99;
static f32 frand(void) { rng = rng * 1103515245u + 12345u; return (f32)((rng >> 8) & 0xFFFF) / 65535.0f; }

static f32 px, py, vy, speed, dist, roll;
static int score, best, gems, state; // state 0 title, 1 play, 2 crash
static f32 crash_t;

static void new_row(Row *r, f32 z, int easy) {
  r->z = z;
  r->kind = easy ? 0 : (frand() < 0.25f ? 2 : 1);          // 0 empty, 1 wall with gap, 2 low wall (jump)
  r->gap_w = 2.6f - (speed - 14) * 0.03f; if (r->gap_w < 1.9f) r->gap_w = 1.9f;
  r->gap_x = (frand() - 0.5f) * (8 - r->gap_w);
  r->gem_lane = (int)(frand() * 5) - 2;
  r->gem_taken = frand() < 0.4f;
}

static void reset_game(void) {
  px = 0; py = 0; vy = 0; speed = 14; dist = 0; roll = 0; score = 0; gems = 0;
  for (int i = 0; i < ROWS; i++) new_row(&rows[i], -20 - i * ROW_GAP, i < 2);
}

static const f32 FACES[6][4][3] = {
  { { -1, 1, 1 }, { 1, 1, 1 }, { 1, -1, 1 }, { -1, -1, 1 } }, { { 1, 1, -1 }, { -1, 1, -1 }, { -1, -1, -1 }, { 1, -1, -1 } },
  { { -1, 1, -1 }, { 1, 1, -1 }, { 1, 1, 1 }, { -1, 1, 1 } }, { { -1, -1, 1 }, { 1, -1, 1 }, { 1, -1, -1 }, { -1, -1, -1 } },
  { { 1, 1, 1 }, { 1, 1, -1 }, { 1, -1, -1 }, { 1, -1, 1 } }, { { -1, 1, -1 }, { -1, 1, 1 }, { -1, -1, 1 }, { -1, -1, -1 } },
};
static const f32 NORMALS[6][3] = { { 0, 0, 1 }, { 0, 0, -1 }, { 0, 1, 0 }, { 0, -1, 0 }, { 1, 0, 0 }, { -1, 0, 0 } };

static Mtx view;
static void box(f32 x, f32 y, f32 z, f32 sx, f32 sy, f32 sz, f32 rx, f32 ry, GXColor c) {
  Mtx m, r1, r2, s, t, mv;
  gu_rotate(r1, 'y', ry); gu_rotate(r2, 'x', rx); gu_concat(r1, r2, m);
  gu_scale(s, sx, sy, sz); gu_concat(m, s, m);
  gu_translate(t, x, y, z); gu_concat(t, m, m);
  gu_concat(view, m, mv);
  gx_load_pos_mtx(mv, GX_PNMTX0);
  Mtx nm; gu_concat(view, r1, nm); gu_concat(nm, r2, nm);
  gx_load_nrm_mtx(nm, GX_PNMTX0);
  gx_set_chan_mat(0, c);
  gx_begin(GX_QUADS, 2, 24);
  for (int f = 0; f < 6; f++) for (int i = 0; i < 4; i++) {
    gx_pos3f(FACES[f][i][0], FACES[f][i][1], FACES[f][i][2]);
    gx_nrm3f(NORMALS[f][0], NORMALS[f][1], NORMALS[f][2]);
  }
}

static void draw_track(f32 scroll) {
  Mtx id; gu_identity(id); gu_concat(view, id, id);
  gx_load_pos_mtx(id, GX_PNMTX0); gx_load_nrm_mtx(id, GX_PNMTX0);
  // road
  gx_set_chan_mat(0, (GXColor){ 46, 36, 120, 255 });
  gx_begin(GX_QUADS, 2, 4);
  gx_pos3f(-4.5f, 0, -170); gx_nrm3f(0, 1, 0);
  gx_pos3f(4.5f, 0, -170); gx_nrm3f(0, 1, 0);
  gx_pos3f(4.5f, 0, 12); gx_nrm3f(0, 1, 0);
  gx_pos3f(-4.5f, 0, 12); gx_nrm3f(0, 1, 0);
  // stripes scrolling toward the player
  gx_set_chan_mat(0, (GXColor){ 120, 104, 255, 255 });
  f32 off = scroll - (int)(scroll / 6) * 6;
  gx_begin(GX_QUADS, 2, 4 * 2 * 30);
  for (int i = 0; i < 30; i++) {
    f32 z = 12 - i * 6 + off;
    for (int s = -1; s <= 1; s += 2) {
      f32 x = s * 4.3f;
      gx_pos3f(x - 0.12f, 0.01f, z - 3); gx_nrm3f(0, 1, 0);
      gx_pos3f(x + 0.12f, 0.01f, z - 3); gx_nrm3f(0, 1, 0);
      gx_pos3f(x + 0.12f, 0.01f, z); gx_nrm3f(0, 1, 0);
      gx_pos3f(x - 0.12f, 0.01f, z); gx_nrm3f(0, 1, 0);
    }
  }
}

static void center_text(f32 y, f32 scale, u32 c, const char *s) { text_draw(320 - text_width(s, scale) / 2, y, scale, c, s); }

int main(void) {
  video_init();
  pad_init();
  gx_init();
  text_init();
  make_music();
  start_music();
  reset_game();
  Mtx44 proj; gu_perspective(proj, 62, 640.0f / 480.0f, 0.5f, 200.0f);
  u16 prev = 0;
  int fb = 1;
  for (u32 frame = 0;; frame++) {
    pad_t pad; pad_read(&pad, 1);
    u16 pressed = pad.buttons & ~prev; prev = pad.buttons;
    f32 dt = 1.0f / 60.0f;
    f32 steer = pad.stick_x / 80.0f;
    if (pad.buttons & PAD_LEFT) steer = -1; if (pad.buttons & PAD_RIGHT) steer = 1;
    if (steer > 1) steer = 1; if (steer < -1) steer = -1;
    if (state == 0) {
      dist += 6 * dt;
      if (pressed & (PAD_START | PAD_A)) { reset_game(); state = 1; }
    } else if (state == 1) {
      speed += 0.35f * dt;
      px += steer * 9 * dt;
      if (px < -3.5f) px = -3.5f; if (px > 3.5f) px = 3.5f;
      if ((pressed & PAD_A) && py <= 0.001f) vy = 9.5f;
      vy -= 28 * dt; py += vy * dt; if (py < 0) { py = 0; vy = 0; }
      f32 dz = speed * dt;
      dist += dz; roll += dz * 57.3f / 0.5f * 0.5f;
      for (int i = 0; i < ROWS; i++) {
        Row *r = &rows[i];
        f32 oldz = r->z;
        r->z += dz;
        // passing the player's plane (z = 0): check for a crash
        if (oldz < 0 && r->z >= 0) {
          if (r->kind == 1 && (px - 0.45f < r->gap_x - r->gap_w / 2 || px + 0.45f > r->gap_x + r->gap_w / 2)) { state = 2; crash_t = 0; }
          if (r->kind == 2 && py < 0.9f) { state = 2; crash_t = 0; }
        }
        // gems sit halfway between rows
        f32 gz = r->z + ROW_GAP / 2;
        if (!r->gem_taken && gz > -0.8f && gz < 0.8f) {
          f32 gx = r->gem_lane * 1.4f;
          f32 d = px - gx; if (d < 0) d = -d;
          if (d < 0.8f && py < 1.6f) { r->gem_taken = 1; gems++; }
        }
        if (r->z > 14) {
          f32 far = 0; for (int k = 0; k < ROWS; k++) if (rows[k].z < far) far = rows[k].z;
          new_row(r, far - ROW_GAP, 0);
        }
      }
      score = (int)dist + gems * 50;
      if (state == 2 && score > best) best = score;
      if (pressed & PAD_START) state = 3;
    } else if (state == 2) {
      crash_t += dt;
      if (crash_t > 0.8f && (pressed & (PAD_A | PAD_START))) { reset_game(); state = 1; }
    } else if (state == 3) {
      if (pressed & PAD_START) state = 1;
    }

    // ---------------- draw
    GXColor sky = { 22, 12, 60, 255 };
    gx_set_copy_clear(sky, 0xFFFFFF);
    guVector eye = { px * 0.6f, 3.4f + py * 0.3f, 7.0f };
    gu_lookat(view, eye, (guVector){ 0, 1, 0 }, (guVector){ px * 0.8f, 0.8f, -6 });
    gx_load_projection(proj, 0);
    gx_set_fog(2, 30.0f, 150.0f, 0.5f, 200.0f, sky);
    guVector sun = { -20, 40, 30 };
    guVector ls = { view[0][0] * sun.x + view[0][1] * sun.y + view[0][2] * sun.z + view[0][3],
                    view[1][0] * sun.x + view[1][1] * sun.y + view[1][2] * sun.z + view[1][3],
                    view[2][0] * sun.x + view[2][1] * sun.y + view[2][2] * sun.z + view[2][3] };
    gx_load_light(0, ls, (guVector){ 0, 0, -1 }, (GXColor){ 255, 245, 235, 255 }, 1, 0, 0, 1, 0, 0);
    gx_clear_vtx_desc();
    gx_set_vtx_desc(GX_VA_POS, GX_DIRECT);
    gx_set_vtx_desc(GX_VA_NRM, GX_DIRECT);
    gx_set_vtx_attr_fmt(2, GX_VA_POS, GX_POS_XYZ, GX_F32, 0);
    gx_set_vtx_attr_fmt(2, GX_VA_NRM, GX_NRM_XYZ, GX_F32, 0);
    gx_set_num_chans(1);
    gx_set_num_tex_gens(0);
    gx_set_chan_ctrl(0, 1, GX_SRC_REG, GX_SRC_REG, 1, GX_DF_CLAMP, GX_AF_NONE);
    gx_set_chan_amb(0, (GXColor){ 80, 70, 120, 255 });
    gx_set_num_tev_stages(1);
    gx_set_tev_order(0, GX_TEXCOORDNULL, GX_TEXMAP_NULL, GX_COLOR0A0);
    gx_set_tev_op(0, GX_PASSCLR);
    gx_set_cull_mode(GX_CULL_BACK);
    gx_set_z_mode(1, GX_LEQUAL, 1);
    gx_set_blend_mode(GX_BM_NONE, GX_BL_ONE, GX_BL_ZERO);
    draw_track(dist);
    // side pillars
    for (int i = 0; i < 16; i++) {
      f32 z = 10 - i * 10 + (dist - (int)(dist / 10) * 10);
      box(-5.4f, 1.2f, z, 0.35f, 1.2f, 0.35f, 0, 0, (GXColor){ 92, 78, 220, 255 });
      box(5.4f, 1.2f, z, 0.35f, 1.2f, 0.35f, 0, 0, (GXColor){ 92, 78, 220, 255 });
    }
    // rows: walls and gems
    for (int i = 0; i < ROWS; i++) {
      Row *r = &rows[i];
      if (r->z < -165 || r->z > 12) continue;
      if (r->kind == 1) {
        f32 l0 = -4.5f, l1 = r->gap_x - r->gap_w / 2, r0 = r->gap_x + r->gap_w / 2, r1 = 4.5f;
        if (l1 > l0) box((l0 + l1) / 2, 0.9f, r->z, (l1 - l0) / 2, 0.9f, 0.3f, 0, 0, (GXColor){ 240, 80, 120, 255 });
        if (r1 > r0) box((r0 + r1) / 2, 0.9f, r->z, (r1 - r0) / 2, 0.9f, 0.3f, 0, 0, (GXColor){ 240, 80, 120, 255 });
      } else if (r->kind == 2) {
        box(0, 0.3f, r->z, 4.5f, 0.3f, 0.3f, 0, 0, (GXColor){ 255, 150, 70, 255 });
      }
      if (!r->gem_taken && r->kind != 2) {
        f32 gx = r->gem_lane * 1.4f;
        box(gx, 1.0f + gu_sin(frame * 6.0f + i * 40) * 0.15f, r->z + ROW_GAP / 2, 0.28f, 0.28f, 0.28f, 45, frame * 4.0f, (GXColor){ 255, 210, 80, 255 });
      }
    }
    // the player
    if (state != 2 || ((int)(crash_t * 10) & 1)) {
      gx_set_chan_amb(0, (GXColor){ 150, 140, 220, 255 });
      box(px, 0.5f + py, 0, 0.5f, 0.5f, 0.5f, -roll, steer * -12, (GXColor){ 200, 190, 255, 255 });
    }
    gx_set_fog(0, 0, 0, 0, 0, sky);
    // 2D: score and messages
    char buf[48];
    draw2d_begin();
    rect_draw(0, 0, 640, 52, 0x0C062AD0, 0x0C062A00);
    snprintf(buf, sizeof buf, "SCORE %d", score);
    text_draw(24, 14, 2, 0xFFFFFFFF, buf);
    snprintf(buf, sizeof buf, "BEST %d", best);
    text_draw(616 - text_width(buf, 1), 22, 1, 0xCFC6FFFF, buf);
    snprintf(buf, sizeof buf, "x%d", gems);
    text_draw(260, 22, 1, 0xFFD25AFF, buf);
    if (state == 0) {
      rect_draw(120, 150, 400, 170, 0x140C46E8, 0x0C062AE8);
      center_text(176, 4, 0xFFFFFFFF, "CUBE DASH");
      center_text(256, 1, 0xCFC6FFFF, "Stick or D-Pad: steer    A: jump");
      center_text(284, 1, (frame / 30) & 1 ? 0xFFD25AFF : 0xFFFFFFFF, "Press START");
    } else if (state == 2) {
      rect_draw(150, 170, 340, 130, 0x46082AE8, 0x2A0618E8);
      center_text(190, 3, 0xFFFFFFFF, "CRASH!");
      snprintf(buf, sizeof buf, "Score %d   Gold %d", score, gems);
      center_text(246, 1, 0xFFE0E8FF, buf);
      if (crash_t > 0.8f) center_text(272, 1, 0xFFD25AFF, "Press A to try again");
    } else if (state == 3) {
      center_text(220, 3, 0xFFFFFFFF, "PAUSED");
    }
    draw2d_end();
    gx_draw_done();
    gx_copy_disp(xfb[fb], 1);
    gx_draw_done();
    video_set_xfb(xfb[fb]);
    video_wait_vsync();
    fb ^= 1;
  }
}
