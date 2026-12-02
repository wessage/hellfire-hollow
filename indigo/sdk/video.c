// Video Interface setup (NTSC 640x480 interlaced) and XFB drawing helpers.
#include "gc.h"
#include "font.h"

static u32 fb_store[2][XFB_W * XFB_H / 2] __attribute__((aligned(32)));
u32 *xfb[2] = { fb_store[0], fb_store[1] };
volatile u32 vi_retraces;
static u32 *next_fb;

static void set_fb_regs(u32 *fb) {
  u32 phys = MEM_PHYS(fb);
  VI_REG32(0x1C) = (1u << 28) | (phys >> 5);                 // top field
  VI_REG32(0x24) = (1u << 28) | ((phys + XFB_W * 2) >> 5);   // bottom field = next line
}

static void vi_irq(u32 cause) {
  if (cause & 0x100) {
    for (int i = 0; i < 4; i++) {
      u32 off = 0x30 + i * 4;
      u16 hi = VI_REG16(off);
      if (hi & 0x8000) VI_REG16(off) = hi & 0x7FFF;
    }
    vi_retraces++;
    if (next_fb) { set_fb_regs(next_fb); next_fb = 0; }
  }
}

void video_init(void) {
  exc_install();
  irq_set_handler(vi_irq);
  VI_REG16(0x02) = 0;                          // disable while configuring
  VI_REG16(0x00) = (240 << 4) | 6;             // ACV=240 lines per field, EQU=6
  VI_REG32(0x04) = (71u << 24) | (105 << 16) | 429;
  VI_REG32(0x08) = (373u << 17) | (162 << 7) | 64;
  VI_REG32(0x0C) = (3u << 16) | 24;
  VI_REG32(0x10) = (2u << 16) | 25;
  VI_REG16(0x48) = (40 << 8) | 80;             // 40 words per line, stride of two lines
  VI_REG16(0x4A) = 0x0100;
  VI_REG32(0x30) = (1u << 28) | (263u << 16) | 430;
  VI_REG32(0x34) = (1u << 28) | (1u << 16) | 1;
  VI_REG32(0x38) = 0;
  VI_REG32(0x3C) = 0;
  xfb_fill(xfb[0], 0, 0, 0);
  xfb_fill(xfb[1], 0, 0, 0);
  set_fb_regs(xfb[0]);
  VI_REG16(0x02) = 1;                          // enable, interlaced NTSC
  PI_INTMR |= 0x100;                           // VI interrupts
  irq_enable();
}

void video_set_xfb(u32 *fb) { dcache_flush(fb, XFB_W * XFB_H * 2); next_fb = fb; }

void video_wait_vsync(void) {
  u32 n = vi_retraces;
  while (vi_retraces == n) { }
}

static inline u8 clamp8(int v) { return v < 0 ? 0 : v > 255 ? 255 : (u8)v; }
u32 rgb_to_yuyv(u8 r1, u8 g1, u8 b1, u8 r2, u8 g2, u8 b2) {
  int y1 = (299 * r1 + 587 * g1 + 114 * b1) / 1000;
  int y2 = (299 * r2 + 587 * g2 + 114 * b2) / 1000;
  int r = (r1 + r2) / 2, g = (g1 + g2) / 2, b = (b1 + b2) / 2;
  int cb = 128 + (-169 * r - 331 * g + 500 * b) / 1000;
  int cr = 128 + (500 * r - 419 * g - 81 * b) / 1000;
  y1 = 16 + y1 * 219 / 255; y2 = 16 + y2 * 219 / 255;
  return ((u32)clamp8(y1) << 24) | ((u32)clamp8(cb) << 16) | ((u32)clamp8(y2) << 8) | clamp8(cr);
}

void xfb_fill(u32 *fb, u8 r, u8 g, u8 b) {
  u32 c = rgb_to_yuyv(r, g, b, r, g, b);
  for (int i = 0; i < XFB_W * XFB_H / 2; i++) fb[i] = c;
}

void xfb_rect(u32 *fb, int x, int y, int w, int h, u8 r, u8 g, u8 b) {
  u32 c = rgb_to_yuyv(r, g, b, r, g, b);
  if (x < 0) { w += x; x = 0; }
  if (y < 0) { h += y; y = 0; }
  if (x + w > XFB_W) w = XFB_W - x;
  if (y + h > XFB_H) h = XFB_H - y;
  for (int j = 0; j < h; j++) {
    u32 *row = fb + (y + j) * (XFB_W / 2);
    for (int i = x / 2; i < (x + w + 1) / 2; i++) row[i] = c;
  }
}

void xfb_text(u32 *fb, int x, int y, const char *s, u8 r, u8 g, u8 b, int scale) {
  for (; *s; s++, x += 8 * scale) {
    int ch = (u8)*s;
    if (ch < 32 || ch > 126) continue;
    const u8 *gl = font8x16[ch - 32];
    for (int row = 0; row < 16; row++) {
      u8 bits = gl[row];
      for (int col = 0; col < 8; col++)
        if (bits & (0x80 >> col)) xfb_rect(fb, x + col * scale, y + row * scale, scale + (scale & 1), scale, r, g, b);
    }
  }
}
