// Self-checking tests for Gekko-specific instructions (paired singles, quantization) and
// classic PowerPC corners that compilers rarely emit (string ops, CR logic, XER, FPSCR).
#include "gc.h"

static int fails;
#define CHECK(name, got, exp) do { u32 g_ = (u32)(got), e_ = (u32)(exp); if (g_ != e_) { printf("FAIL %s: got %08x expected %08x\n", name, g_, e_); fails++; } } while (0)
static u32 fb(float f) { union { float f; u32 u; } x; x.f = f; return x.u; }

#define S_(x) #x
#define S(x) S_(x)
#define OP4(d, a, b, c, xo) (((4u) << 26) | ((d) << 21) | ((a) << 16) | ((b) << 11) | ((c) << 6) | ((xo) << 1))
#define PSQ_L(d, a, off, w, i)  (((56u) << 26) | ((d) << 21) | ((a) << 16) | ((w) << 15) | ((i) << 12) | ((off) & 0xFFF))
#define PSQ_ST(s, a, off, w, i) (((60u) << 26) | ((s) << 21) | ((a) << 16) | ((w) << 15) | ((i) << 12) | ((off) & 0xFFF))
#define PSQ_LX(d, a, b, w, i)   (((4u) << 26) | ((d) << 21) | ((a) << 16) | ((b) << 11) | ((w) << 10) | ((i) << 7) | (6 << 1))
#define PSQ_STX(s, a, b, w, i)  (((4u) << 26) | ((s) << 21) | ((a) << 16) | ((b) << 11) | ((w) << 10) | ((i) << 7) | (7 << 1))
#define EMIT(x) ".long " S(x) "\n"

static inline void set_gqr(int n, u32 v) {
  switch (n) {
    case 0: __asm__ volatile("mtspr 912,%0" : : "r"(v)); break;
    case 1: __asm__ volatile("mtspr 913,%0" : : "r"(v)); break;
    case 2: __asm__ volatile("mtspr 914,%0" : : "r"(v)); break;
    case 3: __asm__ volatile("mtspr 915,%0" : : "r"(v)); break;
  }
}

// run a paired-single op: f1 = (a0,a1), f2 = (b0,b1), f3 = (c0,c1), result f4 -> out
#define PS3(name, opword) \
  static void name(const float *a, const float *b, const float *c, float *out) { \
    register const float *ra asm("r3") = a; register const float *rb asm("r4") = b; \
    register const float *rc asm("r5") = c; register float *ro asm("r6") = out; \
    __asm__ volatile(EMIT(PSQ_L(1, 3, 0, 0, 0)) EMIT(PSQ_L(2, 4, 0, 0, 0)) EMIT(PSQ_L(3, 5, 0, 0, 0)) \
                     EMIT(opword) EMIT(PSQ_ST(4, 6, 0, 0, 0)) \
                     : : "r"(ra), "r"(rb), "r"(rc), "r"(ro) : "f1", "f2", "f3", "f4", "memory"); }

PS3(ps_add_, OP4(4, 1, 2, 0, 21))
PS3(ps_sub_, OP4(4, 1, 2, 0, 20))
PS3(ps_mul_, OP4(4, 1, 0, 3, 25))
PS3(ps_div_, OP4(4, 1, 2, 0, 18))
PS3(ps_madd_, OP4(4, 1, 2, 3, 29))
PS3(ps_msub_, OP4(4, 1, 2, 3, 28))
PS3(ps_nmadd_, OP4(4, 1, 2, 3, 31))
PS3(ps_nmsub_, OP4(4, 1, 2, 3, 30))
PS3(ps_sum0_, OP4(4, 1, 2, 3, 10))
PS3(ps_sum1_, OP4(4, 1, 2, 3, 11))
PS3(ps_muls0_, OP4(4, 1, 0, 3, 12))
PS3(ps_muls1_, OP4(4, 1, 0, 3, 13))
PS3(ps_madds0_, OP4(4, 1, 2, 3, 14))
PS3(ps_madds1_, OP4(4, 1, 2, 3, 15))
PS3(ps_sel_, OP4(4, 1, 2, 3, 23))
PS3(ps_merge00_, OP4(4, 1, 2, 0, 528))
PS3(ps_merge01_, OP4(4, 1, 2, 0, 560))
PS3(ps_merge10_, OP4(4, 1, 2, 0, 592))
PS3(ps_merge11_, OP4(4, 1, 2, 0, 624))
PS3(ps_neg_, OP4(4, 0, 2, 0, 40))
PS3(ps_abs_, OP4(4, 0, 2, 0, 264))
PS3(ps_nabs_, OP4(4, 0, 2, 0, 136))
PS3(ps_mr_, OP4(4, 0, 2, 0, 72))
PS3(ps_res_, OP4(4, 0, 2, 0, 24))

static void check_ps(const char *name, void (*fn)(const float *, const float *, const float *, float *),
                     float a0, float a1, float b0, float b1, float c0, float c1, float e0, float e1) {
  float a[2] = { a0, a1 }, b[2] = { b0, b1 }, c[2] = { c0, c1 }, o[2] = { 0, 0 };
  fn(a, b, c, o);
  if (fb(o[0]) != fb(e0) || fb(o[1]) != fb(e1)) {
    printf("FAIL %s: got %08x %08x expected %08x %08x\n", name, fb(o[0]), fb(o[1]), fb(e0), fb(e1));
    fails++;
  }
}

static u32 ps_cmp(float a, float b) {
  float x[2] = { a, 0 }, y[2] = { b, 0 };
  register float *ra asm("r3") = x; register float *rb asm("r4") = y;
  u32 cr;
  __asm__ volatile(EMIT(PSQ_L(1, 3, 0, 0, 0)) EMIT(PSQ_L(2, 4, 0, 0, 0))
                   ".long " S(((4u << 26) | (6u << 23) | (1 << 16) | (2 << 11) | (32 << 1))) "\n"  // ps_cmpo0 cr6,f1,f2
                   "mfcr %0" : "=r"(cr) : "r"(ra), "r"(rb) : "f1", "f2", "cr6");
  return (cr >> 4) & 0xF;
}

static void test_ps(void) {
  set_gqr(0, 0);
  check_ps("ps_add", ps_add_, 1.5f, -2.0f, 0.25f, 4.0f, 0, 0, 1.75f, 2.0f);
  check_ps("ps_sub", ps_sub_, 1.5f, -2.0f, 0.25f, 4.0f, 0, 0, 1.25f, -6.0f);
  check_ps("ps_mul", ps_mul_, 1.5f, -2.0f, 0, 0, 3.0f, 0.5f, 4.5f, -1.0f);
  check_ps("ps_div", ps_div_, 1.0f, 9.0f, 4.0f, 3.0f, 0, 0, 0.25f, 3.0f);
  check_ps("ps_madd", ps_madd_, 2.0f, 3.0f, 1.0f, -1.0f, 4.0f, 5.0f, 9.0f, 14.0f);
  check_ps("ps_msub", ps_msub_, 2.0f, 3.0f, 1.0f, -1.0f, 4.0f, 5.0f, 7.0f, 16.0f);
  check_ps("ps_nmadd", ps_nmadd_, 2.0f, 3.0f, 1.0f, -1.0f, 4.0f, 5.0f, -9.0f, -14.0f);
  check_ps("ps_nmsub", ps_nmsub_, 2.0f, 3.0f, 1.0f, -1.0f, 4.0f, 5.0f, -7.0f, -16.0f);
  check_ps("ps_sum0", ps_sum0_, 1.0f, 2.0f, 10.0f, 20.0f, 100.0f, 200.0f, 21.0f, 200.0f);
  check_ps("ps_sum1", ps_sum1_, 1.0f, 2.0f, 10.0f, 20.0f, 100.0f, 200.0f, 100.0f, 21.0f);
  check_ps("ps_muls0", ps_muls0_, 2.0f, 3.0f, 0, 0, 5.0f, 7.0f, 10.0f, 15.0f);
  check_ps("ps_muls1", ps_muls1_, 2.0f, 3.0f, 0, 0, 5.0f, 7.0f, 14.0f, 21.0f);
  check_ps("ps_madds0", ps_madds0_, 2.0f, 3.0f, 1.0f, 2.0f, 5.0f, 7.0f, 11.0f, 17.0f);
  check_ps("ps_madds1", ps_madds1_, 2.0f, 3.0f, 1.0f, 2.0f, 5.0f, 7.0f, 15.0f, 23.0f);
  check_ps("ps_sel", ps_sel_, -1.0f, 0.0f, 10.0f, 20.0f, 30.0f, 40.0f, 10.0f, 40.0f);
  check_ps("ps_merge00", ps_merge00_, 1, 2, 3, 4, 0, 0, 1, 3);
  check_ps("ps_merge01", ps_merge01_, 1, 2, 3, 4, 0, 0, 1, 4);
  check_ps("ps_merge10", ps_merge10_, 1, 2, 3, 4, 0, 0, 2, 3);
  check_ps("ps_merge11", ps_merge11_, 1, 2, 3, 4, 0, 0, 2, 4);
  check_ps("ps_neg", ps_neg_, 0, 0, 1.5f, -2.5f, 0, 0, -1.5f, 2.5f);
  check_ps("ps_abs", ps_abs_, 0, 0, -1.5f, 2.5f, 0, 0, 1.5f, 2.5f);
  check_ps("ps_nabs", ps_nabs_, 0, 0, -1.5f, 2.5f, 0, 0, -1.5f, -2.5f);
  check_ps("ps_mr", ps_mr_, 0, 0, 7.0f, 8.0f, 0, 0, 7.0f, 8.0f);
  check_ps("ps_res", ps_res_, 0, 0, 4.0f, 0.5f, 0, 0, 0.25f, 2.0f);
  CHECK("ps_cmpo0 lt", ps_cmp(1.0f, 2.0f), 8);
  CHECK("ps_cmpo0 gt", ps_cmp(3.0f, 2.0f), 4);
  CHECK("ps_cmpo0 eq", ps_cmp(2.0f, 2.0f), 2);
}

// quantized load: GQR1 = given value, load two elements from p
static void qload(u32 gqr, const void *p, float *out, int w) {
  set_gqr(1, gqr);
  register const void *ra asm("r3") = p; register float *ro asm("r4") = out;
  set_gqr(0, 0);
  if (w) __asm__ volatile(EMIT(PSQ_L(1, 3, 0, 1, 1)) EMIT(PSQ_ST(1, 4, 0, 0, 0)) : : "r"(ra), "r"(ro) : "f1", "memory");
  else __asm__ volatile(EMIT(PSQ_L(1, 3, 0, 0, 1)) EMIT(PSQ_ST(1, 4, 0, 0, 0)) : : "r"(ra), "r"(ro) : "f1", "memory");
}
static void qstore(u32 gqr, const float *in, void *p) {
  set_gqr(0, 0);
  set_gqr(2, gqr);
  register const float *ri asm("r3") = in; register void *rp asm("r4") = p;
  __asm__ volatile(EMIT(PSQ_L(1, 3, 0, 0, 0)) EMIT(PSQ_ST(1, 4, 0, 0, 2)) : : "r"(ri), "r"(rp) : "f1", "memory");
}
static void qload_x(u32 gqr, const void *base, u32 off, float *out) {
  set_gqr(0, 0); set_gqr(3, gqr);
  register const void *ra asm("r3") = base; register u32 rb asm("r5") = off; register float *ro asm("r4") = out;
  __asm__ volatile(EMIT(PSQ_LX(1, 3, 5, 0, 3)) EMIT(PSQ_ST(1, 4, 0, 0, 0)) : : "r"(ra), "r"(rb), "r"(ro) : "f1", "memory");
}

#define LD(type, scale) (((u32)(type) << 16) | ((u32)(scale) << 24))
#define ST(type, scale) ((u32)(type) | ((u32)(scale) << 8))

static void test_quant(void) {
  float o[2];
  static u8 bytes[4] = { 10, 200, 3, 4 };
  static s8 sbytes[2] = { -10, 100 };
  static u16 halves[2] = { 1000, 65535 };
  static s16 shalves[2] = { -1000, 300 };
  qload(LD(4, 0), bytes, o, 0); CHECK("q u8 0", fb(o[0]), fb(10.0f)); CHECK("q u8 1", fb(o[1]), fb(200.0f));
  qload(LD(4, 4), bytes, o, 0); CHECK("q u8 scale", fb(o[0]), fb(0.625f)); CHECK("q u8 scale1", fb(o[1]), fb(12.5f));
  qload(LD(6, 0), sbytes, o, 0); CHECK("q s8 0", fb(o[0]), fb(-10.0f)); CHECK("q s8 1", fb(o[1]), fb(100.0f));
  qload(LD(5, 0), halves, o, 0); CHECK("q u16", fb(o[0]), fb(1000.0f)); CHECK("q u16 1", fb(o[1]), fb(65535.0f));
  qload(LD(7, 8), shalves, o, 0); CHECK("q s16 scale", fb(o[0]), fb(-3.90625f)); CHECK("q s16 1", fb(o[1]), fb(1.171875f));
  qload(LD(4, 63), bytes, o, 0); CHECK("q u8 negscale", fb(o[0]), fb(20.0f));
  qload(LD(4, 0), bytes, o, 1); CHECK("q W=1 ps0", fb(o[0]), fb(10.0f)); CHECK("q W=1 ps1", fb(o[1]), fb(1.0f));
  qload_x(LD(4, 1), bytes, 2, o); CHECK("psq_lx", fb(o[0]), fb(1.5f)); CHECK("psq_lx 1", fb(o[1]), fb(2.0f));

  float in[2];
  u8 ob[4] = { 0, 0, 0, 0 }; s16 oh[2] = { 0, 0 };
  in[0] = 300.0f; in[1] = -5.0f; qstore(ST(4, 0), in, ob); CHECK("st u8 clamp hi", ob[0], 255); CHECK("st u8 clamp lo", ob[1], 0);
  in[0] = 1.5f; in[1] = -2.25f; qstore(ST(7, 8), in, oh); CHECK("st s16 scale", (u16)oh[0], (u16)384); CHECK("st s16 scale neg", (u16)oh[1], (u16)(s16)-576);
  in[0] = -200.0f; in[1] = 99.9f; qstore(ST(6, 0), in, ob); CHECK("st s8 clamp", (u8)ob[0], (u8)(s8)-128); CHECK("st s8 trunc", ob[1], 99);
  float fo[2] = { 0, 0 }; in[0] = 3.25f; in[1] = -7.5f; qstore(ST(0, 5), in, fo); CHECK("st float noscale", fb(fo[0]), fb(3.25f)); CHECK("st float 1", fb(fo[1]), fb(-7.5f));
  set_gqr(0, 0); set_gqr(1, 0); set_gqr(2, 0); set_gqr(3, 0);
}

static void test_misc(void) {
  // lswi / stswi
  static u8 src[12] = { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 };
  static u8 dst[12];
  register u8 *rs asm("r9") = src; register u8 *rd asm("r10") = dst;
  u32 a, b, c;
  __asm__ volatile("lswi 5,9,11\n mr %0,5\n mr %1,6\n mr %2,7\n stswi 5,10,11" : "=r"(a), "=r"(b), "=r"(c) : "r"(rs), "r"(rd) : "r5", "r6", "r7", "memory");
  CHECK("lswi w0", a, 0x01020304); CHECK("lswi w1", b, 0x05060708); CHECK("lswi w2", c, 0x090A0B00);
  CHECK("stswi", dst[10], 11); CHECK("stswi end", dst[11], 0);

  // lmw / stmw
  static u32 words[4] = { 0x11111111, 0x22222222, 0x33333333, 0x44444444 };
  static u32 wout[4];
  register u32 *rw asm("r9") = words; register u32 *rwo asm("r10") = wout;
  u32 x0, x3;
  __asm__ volatile("lmw 28,0(9)\n mr %0,28\n mr %1,31\n stmw 28,0(10)" : "=r"(x0), "=r"(x3) : "r"(rw), "r"(rwo) : "r28", "r29", "r30", "r31", "memory");
  CHECK("lmw", x0, 0x11111111); CHECK("lmw last", x3, 0x44444444); CHECK("stmw", wout[2], 0x33333333);

  // XER: addc/adde carry chain, addo overflow, srawi carry
  u32 xer, r;
  __asm__ volatile("li 5,0\n mtxer 5\n li 5,-1\n li 6,1\n addc %0,5,6\n mfxer %1" : "=r"(r), "=r"(xer) : : "r5", "r6");
  CHECK("addc result", r, 0); CHECK("addc CA", xer & 0x20000000, 0x20000000);
  __asm__ volatile("li 5,0\n mtxer 5\n lis 5,0x7fff\n ori 5,5,0xffff\n li 6,1\n addo %0,5,6\n mfxer %1" : "=r"(r), "=r"(xer) : : "r5", "r6");
  CHECK("addo result", r, 0x80000000); CHECK("addo OV|SO", xer & 0xC0000000, 0xC0000000);
  __asm__ volatile("li 5,0\n mtxer 5\n li 5,-5\n srawi %0,5,1\n mfxer %1" : "=r"(r), "=r"(xer) : : "r5");
  CHECK("srawi", r, (u32)-3); CHECK("srawi CA", xer & 0x20000000, 0x20000000);
  __asm__ volatile("li 5,0\n mtxer 5\n li 5,-4\n srawi %0,5,1\n mfxer %1" : "=r"(r), "=r"(xer) : : "r5");
  CHECK("srawi exact", r, (u32)-2); CHECK("srawi no CA", xer & 0x20000000, 0);
  __asm__ volatile("lis 5,0x8000\n li 6,-1\n divwo %0,5,6\n mfxer %1\n li 5,0\n mtxer 5" : "=r"(r), "=r"(xer) : : "r5", "r6");
  CHECK("divwo overflow OV", xer & 0x40000000, 0x40000000);
  // mcrxr
  u32 cr;
  __asm__ volatile("lis 5,0xE000\n mtxer 5\n .long 0x7D800400\n mfcr %0\n mfxer %1" : "=r"(cr), "=r"(xer) : : "r5", "cr3");
  CHECK("mcrxr cr3", (cr >> 16) & 0xF, 0xE); CHECK("mcrxr clears", xer & 0xE0000000, 0);

  // CR logic
  __asm__ volatile("lis 5,0x1234\n ori 5,5,0x5678\n mtcrf 0xff,5\n crand 0,3,7\n cror 1,0,2\n crxor 2,1,1\n creqv 3,2,2\n mfcr %0" : "=r"(cr) : : "r5", "cr0", "cr1", "cr2", "cr3", "cr4", "cr5", "cr6", "cr7");
  CHECK("cr logic", cr >> 28, 0x1);
  __asm__ volatile("lis 5,0xABCD\n ori 5,5,0x1234\n mtcrf 0x81,5\n mcrf 2,0\n mfcr %0" : "=r"(cr) : : "r5", "cr0", "cr2", "cr7");
  CHECK("mtcrf/mcrf", cr & 0xF0F0000F, 0xA0A00004);

  // rlwnm / rlwimi / cntlzw
  __asm__ volatile("lis 5,0x8000\n ori 5,5,1\n li 6,4\n rlwnm %0,5,6,0,31" : "=r"(r) : : "r5", "r6");
  CHECK("rlwnm", r, 0x00000018);
  __asm__ volatile("li %0,-1\n li 5,0\n rlwimi %0,5,0,8,15" : "=r"(r) : : "r5");
  CHECK("rlwimi", r, 0xFF00FFFF);
  __asm__ volatile("li 5,0\n cntlzw %0,5" : "=r"(r) : : "r5");
  CHECK("cntlzw 0", r, 32);
  __asm__ volatile("lis 5,0x8000\n rlwinm %0,5,1,31,0" : "=r"(r) : : "r5");
  CHECK("rlwinm wrap mask", r, 0x00000001);
  // shifts by >= 32
  __asm__ volatile("li 5,-1\n li 6,40\n slw %0,5,6" : "=r"(r) : : "r5", "r6");
  CHECK("slw 40", r, 0);
  __asm__ volatile("li 5,-8\n li 6,33\n sraw %0,5,6" : "=r"(r) : : "r5", "r6");
  CHECK("sraw 33", r, 0xFFFFFFFF);
  // mulhw / mulhwu edge
  __asm__ volatile("lis 5,0x8000\n lis 6,0x8000\n mulhw %0,5,6" : "=r"(r) : : "r5", "r6");
  CHECK("mulhw min*min", r, 0x40000000);
  __asm__ volatile("li 5,-1\n li 6,-1\n mulhwu %0,5,6" : "=r"(r) : : "r5", "r6");
  CHECK("mulhwu max*max", r, 0xFFFFFFFE);
  // divw by zero / divwu
  __asm__ volatile("li 5,-7\n li 6,0\n divw %0,5,6" : "=r"(r) : : "r5", "r6");
  CHECK("divw -7/0", r, 0xFFFFFFFF);
  __asm__ volatile("li 5,7\n li 6,0\n divwu %0,5,6" : "=r"(r) : : "r5", "r6");
  CHECK("divwu 7/0", r, 0);
}

static void test_fpu(void) {
  // fctiw with rounding modes, mffs/mtfsf
  static double vals[4] = { 2.5, -2.5, 3.7, -3.7 };
  static const u32 exp[4][4] = {
    { 2, (u32)-2, 4, (u32)-4 },   // nearest even
    { 2, (u32)-2, 3, (u32)-3 },   // toward zero
    { 3, (u32)-2, 4, (u32)-3 },   // toward +inf
    { 2, (u32)-3, 3, (u32)-4 },   // toward -inf
  };
  static u32 outv[2];
  for (int rn = 0; rn < 4; rn++) {
    for (int i = 0; i < 4; i++) {
      register double *pv asm("r9") = &vals[i]; register u32 *po asm("r10") = outv;
      register u32 mode asm("r11") = rn;
      __asm__ volatile("mtfsb0 30\n mtfsb0 31\n"
                       "andi. 11,11,3\n"
                       "cmpwi 11,1\n bne 1f\n mtfsb1 31\n 1:\n"
                       "cmpwi 11,2\n bne 2f\n mtfsb1 30\n 2:\n"
                       "cmpwi 11,3\n bne 3f\n mtfsb1 30\n mtfsb1 31\n 3:\n"
                       "lfd 1,0(9)\n fctiw 2,1\n stfiwx 2,0,10\n mtfsb0 30\n mtfsb0 31"
                       : : "r"(pv), "r"(po), "r"(mode) : "f1", "f2", "cr0", "memory");
      if (outv[0] != exp[rn][i]) { printf("FAIL fctiw rn=%d v=%d: got %08x expected %08x\n", rn, i, outv[0], exp[rn][i]); fails++; }
    }
  }
  register double *pv asm("r9") = &vals[2]; register u32 *po asm("r10") = outv;
  __asm__ volatile("lfd 1,0(9)\n fctiwz 2,1\n stfiwx 2,0,10" : : "r"(pv), "r"(po) : "f1", "f2", "memory");
  CHECK("fctiwz", outv[0], 3);
  // fsel
  static double sel_in[3] = { -1.0, 5.0, 9.0 };
  static double sel_out;
  register double *ps asm("r9") = sel_in; register double *pso asm("r10") = &sel_out;
  __asm__ volatile("lfd 1,0(9)\n lfd 2,8(9)\n lfd 3,16(9)\n fsel 4,1,2,3\n stfd 4,0(10)" : : "r"(ps), "r"(pso) : "f1", "f2", "f3", "f4", "memory");
  CHECK("fsel neg", (u32)sel_out, 9);
  // single precision result fills both paired-single slots (fadds then psq_st)
  static float pair[2];
  static float one = 1.0f, two = 2.0f;
  register float *p1 asm("r9") = &one; register float *p2 asm("r10") = &two; register float *pp asm("r11") = pair;
  set_gqr(0, 0);
  __asm__ volatile("lfs 1,0(9)\n lfs 2,0(10)\n fadds 3,1,2\n" EMIT(PSQ_ST(3, 11, 0, 0, 0)) : : "r"(p1), "r"(p2), "r"(pp) : "f1", "f2", "f3", "memory");
  CHECK("fadds ps0", fb(pair[0]), fb(3.0f)); CHECK("fadds ps1", fb(pair[1]), fb(3.0f));
  // fmr keeps ps1
  __asm__ volatile("lfs 1,0(9)\n lfs 2,0(10)\n" EMIT(OP4(3, 1, 1, 0, 528)) "fmr 3,2\n" EMIT(PSQ_ST(3, 11, 0, 0, 0)) : : "r"(p1), "r"(p2), "r"(pp) : "f1", "f2", "f3", "memory");
  CHECK("fmr ps0", fb(pair[0]), fb(2.0f)); CHECK("fmr keeps ps1", fb(pair[1]), fb(1.0f));
  // frsp rounding
  static double dd = 1.00000007; // rounds up to the next single
  static float fr;
  register double *pd asm("r9") = &dd; register float *pf asm("r10") = &fr;
  __asm__ volatile("lfd 1,0(9)\n frsp 2,1\n stfs 2,0(10)" : : "r"(pd), "r"(pf) : "f1", "f2", "memory");
  CHECK("frsp", fb(fr), 0x3F800001);
  // fcmpu sets FPCC and CR
  static double c1 = 1.0, c2 = 2.0;
  u32 cr;
  register double *q1 asm("r9") = &c1; register double *q2 asm("r10") = &c2;
  __asm__ volatile("lfd 1,0(9)\n lfd 2,0(10)\n fcmpu 7,1,2\n mfcr %0" : "=r"(cr) : "r"(q1), "r"(q2) : "f1", "f2", "cr7");
  CHECK("fcmpu lt", cr & 0xF, 8);
}

static volatile int sc_hits;
static void test_exceptions(void) {
  // system call vector: install "addi r31,r31,1 ; rfi" at 0x80000C00 (r31 used as counter)
  u32 *vec = (u32 *)0x80000C00;
  vec[0] = 0x3BFF0001; // addi r31,r31,1
  vec[1] = 0x4C000064; // rfi
  dcache_flush(vec, 8); icache_invalidate(vec, 8);
  u32 cnt;
  __asm__ volatile("li 31,0\n sc\n sc\n mr %0,31" : "=r"(cnt) : : "r31", "r0", "r3", "memory");
  CHECK("sc twice", cnt, 2);
  // time base moves forward
  u64 t0 = gettime();
  for (volatile int i = 0; i < 10000; i++) { }
  u64 t1 = gettime();
  CHECK("timebase increases", t1 > t0, 1);
  // decrementer counts down
  u32 d0, d1;
  __asm__ volatile("lis 5,0x10\n mtdec 5\n mfdec %0" : "=r"(d0) : : "r5");
  for (volatile int i = 0; i < 1000; i++) { }
  __asm__ volatile("mfdec %0" : "=r"(d1));
  CHECK("dec decreases", d1 < d0, 1);
}

int main(void) {
  printf("gekko tests\n");
  test_ps();
  test_quant();
  test_misc();
  test_fpu();
  test_exceptions();
  printf("%s (%d failures)\n", fails ? "FAILED" : "all ok", fails);
  return fails;
}
