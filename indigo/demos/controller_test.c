// @name: Controller Test
// @desc: Shows every button, both sticks and the triggers of the four controller ports.
// @order: 3
#include "gc.h"

#define BG 18, 12, 52
static u32 *fb;

static void panel(int x, int y, int w, int h) { xfb_rect(fb, x, y, w, h, 34, 24, 92); xfb_rect(fb, x, y, w, 2, 90, 76, 200); }

static void button(int x, int y, int w, int h, int on, u8 r, u8 g, u8 b, const char *label) {
  if (on) xfb_rect(fb, x, y, w, h, r, g, b);
  else { xfb_rect(fb, x, y, w, h, r / 4 + 20, g / 4 + 16, b / 4 + 40); xfb_rect(fb, x + 3, y + 3, w - 6, h - 6, 26, 18, 70); }
  int tw = (int)strlen(label) * 8;
  xfb_text(fb, x + (w - tw) / 2, y + (h - 16) / 2, label, on ? 255 : 170, on ? 255 : 160, on ? 255 : 220, 1);
}

static void stick_box(int cx, int cy, int r, int sx, int sy, u8 cr, u8 cg, u8 cb, int *px, int *py) {
  // erase the previous dot, redraw the gate and the new dot
  xfb_rect(fb, *px - 7, *py - 7, 14, 14, 26, 18, 70);
  xfb_rect(fb, cx - r, cy, 2 * r, 1, 70, 60, 150);
  xfb_rect(fb, cx, cy - r, 2, 2 * r, 70, 60, 150);
  int nx = cx + sx * r / 100, ny = cy - sy * r / 100;
  xfb_rect(fb, nx - 6, ny - 6, 12, 12, cr, cg, cb);
  *px = nx; *py = ny;
}

static void bar(int x, int y, int w, int h, int v, u8 r, u8 g, u8 b) {
  int f = v * w / 255;
  xfb_rect(fb, x, y, f, h, r, g, b);
  xfb_rect(fb, x + f, y, w - f, h, 40, 30, 96);
}

int main(void) {
  video_init();
  pad_init();
  fb = xfb[0];
  xfb_fill(fb, BG);
  video_set_xfb(fb);
  xfb_text(fb, 40, 28, "CONTROLLER TEST", 255, 255, 255, 2);
  xfb_text(fb, 40, 66, "Press buttons and move the sticks.", 180, 170, 230, 1);
  panel(30, 96, 580, 290);
  for (int i = 0; i < 4; i++) panel(30 + i * 148, 400, 136, 50);
  xfb_rect(fb, 70, 150, 160, 160, 26, 18, 70);
  xfb_rect(fb, 330, 200, 120, 120, 26, 18, 70);
  xfb_text(fb, 110, 318, "CONTROL STICK", 170, 160, 220, 1);
  xfb_text(fb, 352, 326, "C STICK", 240, 200, 80, 1);
  int px = 150, py = 230, cpx = 390, cpy = 260;
  u32 frame = 0;
  for (;;) {
    pad_t p[4];
    pad_read(p, 4);
    u16 b = p[0].buttons;
    button(490, 170, 60, 60, b & PAD_A, 34, 180, 108, "A");
    button(440, 230, 40, 40, b & PAD_B, 226, 67, 63, "B");
    button(560, 160, 36, 56, b & PAD_X, 220, 214, 234, "X");
    button(470, 120, 60, 36, b & PAD_Y, 220, 214, 234, "Y");
    button(520, 118, 70, 28, b & PAD_Z, 143, 124, 240, "Z");
    button(270, 120, 90, 30, b & PAD_START, 189, 184, 214, "START");
    button(40, 108, 70, 28, b & PAD_L, 189, 184, 214, "L");
    button(530, 330, 70, 28, b & PAD_R, 189, 184, 214, "R");
    button(274, 230, 30, 30, b & PAD_UP, 189, 184, 214, "^");
    button(274, 290, 30, 30, b & PAD_DOWN, 189, 184, 214, "v");
    button(244, 260, 30, 30, b & PAD_LEFT, 189, 184, 214, "<");
    button(304, 260, 30, 30, b & PAD_RIGHT, 189, 184, 214, ">");
    stick_box(150, 230, 70, p[0].stick_x, p[0].stick_y, 230, 228, 245, &px, &py);
    stick_box(390, 260, 50, p[0].substick_x, p[0].substick_y, 243, 196, 60, &cpx, &cpy);
    bar(120, 112, 140, 12, p[0].trig_l, 189, 184, 214);
    bar(380, 336, 140, 12, p[0].trig_r, 189, 184, 214);
    char line[64];
    snprintf(line, sizeof line, "X %4d  Y %4d   C %4d %4d   L %3u  R %3u   ", p[0].stick_x, p[0].stick_y, p[0].substick_x, p[0].substick_y, p[0].trig_l, p[0].trig_r);
    xfb_rect(fb, 40, 356, 480, 16, 34, 24, 92);
    xfb_text(fb, 40, 356, line, 200, 192, 240, 1);
    for (int i = 0; i < 4; i++) {
      char t[24];
      snprintf(t, sizeof t, "PORT %d", i + 1);
      xfb_text(fb, 44 + i * 148, 408, t, 255, 255, 255, 1);
      xfb_rect(fb, 44 + i * 148, 426, 120, 16, 34, 24, 92);
      if (p[i].connected) xfb_text(fb, 44 + i * 148, 426, p[i].buttons ? "PRESSING" : "CONNECTED", 120, 230, 160, 1);
      else xfb_text(fb, 44 + i * 148, 426, "EMPTY", 140, 130, 180, 1);
    }
    frame++;
    video_wait_vsync();
  }
}
