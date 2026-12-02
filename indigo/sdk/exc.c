// Interrupt plumbing for Indigo test programs.
#include "gc.h"

extern u32 __exc_template[], __exc_template_end[];
static irq_handler_t irq_handler;
static dec_handler_t dec_handler;

void exc_dispatch(u32 vector) {
  if (vector == 0x500) {
    u32 cause = PI_INTSR & PI_INTMR;
    if (irq_handler) irq_handler(cause);
  } else if (vector == 0x900) {
    if (dec_handler) dec_handler();
    else __asm__ volatile("lis 3,0x7fff\n mtdec 3" ::: "r3");
  }
}

static void install(u32 vector) {
  u32 *dst = (u32 *)(0x80000000 | vector);
  u32 n = (u32)(__exc_template_end - __exc_template);
  for (u32 i = 0; i < n; i++) dst[i] = __exc_template[i];
  dst[4] = (dst[4] & 0xFFFF0000) | vector; // li r3, vector
  dcache_flush(dst, n * 4);
  icache_invalidate(dst, n * 4);
}

void exc_install(void) {
  install(0x500);
  install(0x900);
}

void irq_set_handler(irq_handler_t h) { irq_handler = h; }
void dec_set_handler(dec_handler_t h) { dec_handler = h; }
