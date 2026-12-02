// Tiny hardware layer for Indigo test programs and demos (not an official SDK).
#ifndef GC_H
#define GC_H
typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned int u32;
typedef unsigned long long u64;
typedef signed char s8;
typedef signed short s16;
typedef signed int s32;
typedef signed long long s64;
typedef float f32;
typedef double f64;
typedef unsigned long size_t;

#define REG32(a) (*(volatile u32 *)(a))
#define REG16(a) (*(volatile u16 *)(a))
#define REG8(a) (*(volatile u8 *)(a))

#define PI_INTSR   REG32(0xCC003000)
#define PI_INTMR   REG32(0xCC003004)
#define VI_REG16(o) REG16(0xCC002000 + (o))
#define VI_REG32(o) REG32(0xCC002000 + (o))
#define EXI_REG(ch, o) REG32(0xCC006800 + (ch) * 0x14 + (o))
#define SI_REG(o) REG32(0xCC006400 + (o))
#define DSP_REG16(o) REG16(0xCC005000 + (o))
#define AI_REG(o) REG32(0xCC006C00 + (o))
#define DI_REG(o) REG32(0xCC006000 + (o))
#define GX_FIFO_U8  REG8(0xCC008000)
#define GX_FIFO_U16 REG16(0xCC008000)
#define GX_FIFO_U32 REG32(0xCC008000)
#define GX_FIFO_F32 (*(volatile f32 *)0xCC008000)

void *memcpy(void *d, const void *s, size_t n);
void *memset(void *d, int c, size_t n);
int memcmp(const void *a, const void *b, size_t n);
size_t strlen(const char *s);
int printf(const char *fmt, ...);
int snprintf(char *buf, size_t n, const char *fmt, ...);
void puts_uart(const char *s);
void _exit(int code);

static inline u32 mfmsr(void) { u32 v; __asm__ volatile("mfmsr %0" : "=r"(v)); return v; }
static inline void mtmsr(u32 v) { __asm__ volatile("mtmsr %0; isync" : : "r"(v)); }
static inline u32 mftbl(void) { u32 v; __asm__ volatile("mftb %0" : "=r"(v)); return v; }
static inline u32 mftbu(void) { u32 v; __asm__ volatile("mftbu %0" : "=r"(v)); return v; }
static inline u64 gettime(void) {
  u32 hi, lo, hi2;
  do { hi = mftbu(); lo = mftbl(); hi2 = mftbu(); } while (hi != hi2);
  return ((u64)hi << 32) | lo;
}
#define TB_HZ 40500000u
static inline void irq_disable(void) { mtmsr(mfmsr() & ~0x8000u); }
static inline void irq_enable(void) { mtmsr(mfmsr() | 0x8000u); }
static inline void sync_all(void) { __asm__ volatile("sync; isync" ::: "memory"); }
static inline void dcache_flush(void *p, u32 len) {
  u32 a = (u32)p & ~31u, e = (u32)p + len;
  for (; a < e; a += 32) __asm__ volatile("dcbf 0,%0" : : "r"(a) : "memory");
  __asm__ volatile("sync");
}
static inline void icache_invalidate(void *p, u32 len) {
  u32 a = (u32)p & ~31u, e = (u32)p + len;
  for (; a < e; a += 32) __asm__ volatile("icbi 0,%0" : : "r"(a) : "memory");
  __asm__ volatile("sync; isync");
}
#define K0_TO_K1(p) ((void *)((u32)(p) | 0x40000000u))
#define MEM_PHYS(p) ((u32)(p) & 0x3FFFFFFFu)

// exceptions / interrupts (exc.c)
typedef void (*irq_handler_t)(u32 cause);
void exc_install(void);
void irq_set_handler(irq_handler_t h);
typedef void (*dec_handler_t)(void);
void dec_set_handler(dec_handler_t h);

// video (video.c)
#define XFB_W 640
#define XFB_H 480
extern u32 *xfb[2];
extern volatile u32 vi_retraces;
void video_init(void);
void video_set_xfb(u32 *fb);
void video_wait_vsync(void);
u32 rgb_to_yuyv(u8 r1, u8 g1, u8 b1, u8 r2, u8 g2, u8 b2);
void xfb_fill(u32 *fb, u8 r, u8 g, u8 b);
void xfb_rect(u32 *fb, int x, int y, int w, int h, u8 r, u8 g, u8 b);
void xfb_text(u32 *fb, int x, int y, const char *s, u8 r, u8 g, u8 b, int scale);

// controllers (pad.c)
typedef struct { u16 buttons; s8 stick_x, stick_y, substick_x, substick_y; u8 trig_l, trig_r; u8 connected; } pad_t;
#define PAD_LEFT 0x0001
#define PAD_RIGHT 0x0002
#define PAD_DOWN 0x0004
#define PAD_UP 0x0008
#define PAD_Z 0x0010
#define PAD_R 0x0020
#define PAD_L 0x0040
#define PAD_A 0x0100
#define PAD_B 0x0200
#define PAD_X 0x0400
#define PAD_Y 0x0800
#define PAD_START 0x1000
void pad_init(void);
void pad_read(pad_t *p, int n);
#endif
