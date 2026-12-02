// A minimal apploader: reads the disc header, the main program and the file system table.
typedef unsigned int u32;
typedef void (*report_t)(const char *, ...);
static u32 hdr[0x440 / 4] __attribute__((aligned(32)));
static u32 dol[0x100 / 4] __attribute__((aligned(32)));
static int state, section;
static void ap_init(report_t r) { (void)r; state = 0; section = 0; }
static int ap_main(void **dst, u32 *size, u32 *offset) {
  if (state == 0) { *dst = hdr; *size = sizeof hdr; *offset = 0; state = 1; return 1; }
  if (state == 1) { *dst = dol; *size = sizeof dol; *offset = hdr[0x420 / 4]; state = 2; return 1; }
  while (state == 2 && section < 18) {
    int i = section++;
    u32 off = dol[i], addr = dol[18 + i], sz = dol[36 + i];
    if (!sz) continue;
    *dst = (void *)addr; *size = sz; *offset = hdr[0x420 / 4] + off;
    return 1;
  }
  if (state == 2) {
    u32 fst_size = hdr[0x428 / 4], fst_max = hdr[0x42C / 4];
    u32 fst_addr = (0x81800000 - fst_max) & ~31u;
    *(volatile u32 *)0x80000038 = fst_addr;
    *(volatile u32 *)0x8000003C = fst_max;
    *(volatile u32 *)0x80000034 = fst_addr;
    *dst = (void *)fst_addr; *size = (fst_size + 31) & ~31u; *offset = hdr[0x424 / 4];
    state = 3;
    return 1;
  }
  return 0;
}
static void *ap_close(void) { return (void *)dol[0xE0 / 4]; }
__attribute__((section(".init"))) void apploader_entry(void **init, void **main, void **close) {
  *init = (void *)ap_init; *main = (void *)ap_main; *close = (void *)ap_close;
}
