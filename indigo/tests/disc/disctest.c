// Boots from the test disc: checks the boot globals, then reads a file through the DVD interface.
#include "gc.h"

static int fails;
#define CHECK(name, cond) do { if (!(cond)) { printf("FAIL %s\n", name); fails++; } else printf("ok   %s\n", name); } while (0)

static void dvd_read(void *dst, u32 offset, u32 len) {
  DI_REG(0x00) = DI_REG(0x00) | 0x10;            // clear TCINT
  DI_REG(0x08) = 0xA8000000;
  DI_REG(0x0C) = offset >> 2;
  DI_REG(0x10) = len;
  DI_REG(0x14) = MEM_PHYS(dst);
  DI_REG(0x18) = len;
  DI_REG(0x1C) = 3;                              // DMA + start
  while (DI_REG(0x1C) & 1) { }
}

static u8 buf[512] __attribute__((aligned(32)));

int main(void) {
  printf("disc test\n");
  CHECK("boot magic", *(u32 *)0x80000020 == 0x0D15EA5E);
  CHECK("game id", memcmp((void *)0x80000000, "GIND00", 6) == 0);
  u32 fst = *(u32 *)0x80000038;
  CHECK("fst placed", fst >= 0x81000000 && fst < 0x81800000);
  // walk the FST for data/hello.txt
  u32 *e = (u32 *)fst;
  u32 count = e[2];
  const char *names = (const char *)fst + count * 12;
  u32 off = 0, len = 0;
  for (u32 i = 1; i < count; i++) {
    u32 w0 = e[i * 3], w1 = e[i * 3 + 1], w2 = e[i * 3 + 2];
    const char *n = names + (w0 & 0xFFFFFF);
    if (!(w0 >> 24) && memcmp(n, "hello.txt", 10) == 0) { off = w1; len = w2; }
  }
  CHECK("found hello.txt", len > 0);
  dvd_read(buf, off & ~31u, 512);
  buf[(off & 31) + len] = 0;
  printf("file says: %s\n", (char *)buf + (off & 31));
  CHECK("file contents", memcmp(buf + (off & 31), "Hello from the disc!", 20) == 0);
  printf("%s (%d failures)\n", fails ? "FAILED" : "all ok", fails);
  return fails;
}
