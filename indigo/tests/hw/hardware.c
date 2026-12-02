// Self-checking hardware test: VI retrace interrupts, EXI RTC/SRAM, SI controllers, DSP mailbox,
// ARAM DMA and audio DMA.
#include "gc.h"

static int fails;
#define CHECK(name, cond) do { if (!(cond)) { printf("FAIL %s\n", name); fails++; } else printf("ok   %s\n", name); } while (0)

static u32 exi_ipl_read32(u32 cmd) {
  u32 csr = EXI_REG(0, 0) & 0x405;
  EXI_REG(0, 0) = csr | (2 << 7) | (3 << 4);
  EXI_REG(0, 0x10) = cmd;
  EXI_REG(0, 0x0C) = (3 << 4) | (1 << 2) | 1;
  while (EXI_REG(0, 0x0C) & 1) { }
  EXI_REG(0, 0x0C) = (3 << 4) | (0 << 2) | 1;
  while (EXI_REG(0, 0x0C) & 1) { }
  u32 v = EXI_REG(0, 0x10);
  EXI_REG(0, 0) = csr;
  return v;
}

static u8 sram[64] __attribute__((aligned(32)));
static void exi_sram_read(void) {
  u32 csr = EXI_REG(0, 0) & 0x405;
  EXI_REG(0, 0) = csr | (2 << 7) | (3 << 4);
  EXI_REG(0, 0x10) = 0x20000100;
  EXI_REG(0, 0x0C) = (3 << 4) | (1 << 2) | 1;
  while (EXI_REG(0, 0x0C) & 1) { }
  dcache_flush(sram, 64);
  EXI_REG(0, 0x04) = MEM_PHYS(sram);
  EXI_REG(0, 0x08) = 64;
  EXI_REG(0, 0x0C) = (0 << 2) | 2 | 1;   // DMA read
  while (EXI_REG(0, 0x0C) & 1) { }
  EXI_REG(0, 0) = csr;
}

static u8 aram_src[256] __attribute__((aligned(32)));
static u8 aram_dst[256] __attribute__((aligned(32)));
static void aram_dma(u32 mm, u32 ar, u32 len, int to_main) {
  DSP_REG16(0x20) = mm >> 16; DSP_REG16(0x22) = mm & 0xFFFF;
  DSP_REG16(0x24) = ar >> 16; DSP_REG16(0x26) = ar & 0xFFFF;
  DSP_REG16(0x28) = (to_main ? 0x8000 : 0) | (len >> 16); DSP_REG16(0x2A) = len & 0xFFFF;
  while (!(DSP_REG16(0x0A) & 0x20)) { }
  DSP_REG16(0x0A) = (DSP_REG16(0x0A) & ~0xA8) | 0x20;  // ack ARAM interrupt only
}

static s16 audio_buf[2][256] __attribute__((aligned(32)));

int main(void) {
  printf("hardware tests\n");
  video_init();
  u64 t0 = gettime();
  u32 r0 = vi_retraces;
  for (int i = 0; i < 6; i++) video_wait_vsync();
  u64 t1 = gettime();
  u32 frames = vi_retraces - r0;
  u32 us = (u32)((t1 - t0) * 1000000ull / TB_HZ);
  printf("6 retraces took %u us\n", us);
  CHECK("vi retrace interrupts", frames >= 6);
  CHECK("vi field rate ~60Hz", us > 6 * 15000 && us < 7 * 18000);

  u32 rtc = exi_ipl_read32(0x20000000);
  printf("rtc %u\n", rtc);
  CHECK("rtc after 2020", rtc > 20u * 365 * 86400);
  exi_sram_read();
  u16 c1 = 0, c2 = 0;
  for (int i = 0; i < 4; i++) { u16 w = (sram[12 + i * 2] << 8) | sram[13 + i * 2]; c1 += w; c2 += w ^ 0xFFFF; }
  CHECK("sram checksum", ((sram[0] << 8) | sram[1]) == c1 && ((sram[2] << 8) | sram[3]) == c2);

  pad_init();
  video_wait_vsync(); video_wait_vsync();
  pad_t pads[4];
  pad_read(pads, 4);
  printf("pad0 buttons %x stick %d,%d trig %u\n", pads[0].buttons, pads[0].stick_x, pads[0].stick_y, pads[0].trig_r);
  CHECK("pad0 connected", pads[0].connected);
  CHECK("pad0 A+START", pads[0].buttons == (PAD_A | PAD_START));
  CHECK("pad0 stick", pads[0].stick_x == 50 && pads[0].stick_y == -20);
  CHECK("pad1 missing", !pads[1].connected);

  // DSP: reset, expect the boot ROM greeting
  DSP_REG16(0x0A) = 0x8AC | 1;
  while (DSP_REG16(0x0A) & 1) { }
  u32 tries = 0;
  while (!(DSP_REG16(0x04) & 0x8000) && tries < 1000000) tries++;
  u32 mail = ((u32)DSP_REG16(0x04) << 16) | DSP_REG16(0x06);
  printf("dsp mail %08x\n", mail);
  CHECK("dsp rom greeting", mail == 0x8071FEED);

  for (int i = 0; i < 256; i++) aram_src[i] = (u8)(i * 7 + 3);
  dcache_flush(aram_src, 256);
  aram_dma(MEM_PHYS(aram_src), 0x4000, 256, 0);
  aram_dma(MEM_PHYS(aram_dst), 0x4000, 256, 1);
  CHECK("aram roundtrip", memcmp(aram_src, aram_dst, 256) == 0);

  // audio DMA: two 512-byte blocks, expect AID interrupt status
  for (int i = 0; i < 256; i++) { audio_buf[0][i] = (s16)(i * 100); audio_buf[1][i] = (s16)(-i * 100); }
  dcache_flush(audio_buf, sizeof audio_buf);
  AI_REG(0) = 0;                         // 48 kHz DMA
  DSP_REG16(0x30) = MEM_PHYS(audio_buf) >> 16; DSP_REG16(0x32) = MEM_PHYS(audio_buf) & 0xFFFF;
  DSP_REG16(0x36) = 0x8000 | (sizeof audio_buf / 32);
  u64 a0 = gettime();
  while (!(DSP_REG16(0x0A) & 0x08)) { }
  DSP_REG16(0x0A) = (DSP_REG16(0x0A) & ~0xA8) | 0x08;
  while (!(DSP_REG16(0x0A) & 0x08)) { }   // first interrupt is immediate, second after the buffer plays
  u64 a1 = gettime();
  DSP_REG16(0x36) = 0;
  u32 aus = (u32)((a1 - a0) * 1000000ull / TB_HZ);
  printf("audio block took %u us\n", aus);
  CHECK("audio dma pace", aus > 4000 && aus < 7000);  // 256 stereo frames at 48 kHz = 5.3 ms

  // draw something recognizable for the screenshot test
  xfb_fill(xfb[1], 40, 20, 90);
  xfb_rect(xfb[1], 100, 100, 200, 120, 255, 0, 0);
  xfb_rect(xfb[1], 340, 100, 200, 120, 0, 255, 0);
  xfb_rect(xfb[1], 220, 260, 200, 120, 0, 0, 255);
  xfb_text(xfb[1], 120, 410, "INDIGO HW TEST", 255, 255, 255, 2);
  video_set_xfb(xfb[1]);
  video_wait_vsync(); video_wait_vsync();
  printf("%s (%d failures)\n", fails ? "FAILED" : "all ok", fails);
  return fails;
}
