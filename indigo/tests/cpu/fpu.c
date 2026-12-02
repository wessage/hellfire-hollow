// Differential FPU test.
#include "test.h"

#define N 3000
static double rd(void) {
  u32 a = rnd(), b = rnd();
  switch (a & 7) {
    case 0: return (double)(s32)b / 1000.0;
    case 1: return (double)(s32)b * 1.5e10;
    case 2: return (double)b * 1e-300;
    case 3: return (s32)(b & 0xFFFF) - 32768;
    case 4: return (double)a / (double)(b | 1);
    case 5: return (a & 8) ? 0.0 : -0.0;
    default: return ((double)(s32)a + (double)b * 2.3283064365386963e-10) * ((a >> 4) & 1 ? 1.0 : 1e-5);
  }
}
static float rf(void) { return (float)rd(); }
static void hd(double d) { hmix(dbits_hi(d)); hmix(dbits_lo(d)); }
static volatile double vd; static volatile float vf;

int main(void) {
  hreset();
  printf("fpu start\n");
  for (int i = 0; i < N; i++) {
    double a = rd(), b = rd(), c = rd();
    hd(a + b); hd(a - b); hd(a * b); if (b != 0) hd(a / b);
    hd(a * b + c); hd(a * b - c); hd(-(a * b + c)); hd(-a); hd(a < 0 ? -a : a);
    hmix(a < b); hmix(a == b); hmix(a >= b);
    hd(a > b ? a : b);
  }
  SECTION("double");
  for (int i = 0; i < N; i++) {
    float a = rf(), b = rf(), c = rf();
    hmix(fbits(a + b)); hmix(fbits(a - b)); hmix(fbits(a * b)); if (b != 0) hmix(fbits(a / b));
    hmix(fbits(a * b + c)); hmix(fbits(-a)); hmix(a < b); hmix(fbits((float)((double)a * 3.0)));
  }
  SECTION("single");
  for (int i = 0; i < N; i++) {
    u32 r = rnd();
    s32 si = (s32)r; u32 ui = rnd() >> (r & 15);
    hd((double)si); hd((double)ui); hmix(fbits((float)si)); hmix(fbits((float)(s16)r));
    double d = rd();
    if (d > -2e9 && d < 2e9) { hmix((u32)(s32)d); hmix((u32)(s32)(float)d); }
    if (d >= 0 && d < 4e9) hmix((u32)d);
    hmix(fbits((float)d));
    float f = rf(); hd((double)f);
    vd = d; hd(vd); vf = f; hmix(fbits(vf));
  }
  SECTION("convert");
  double acc = 1.0; float facc = 1.0f;
  for (int i = 1; i < N; i++) {
    acc = acc * 1.0000001 + 1.0 / i; facc = facc * 0.999f + 1.0f / (float)i;
    if (i % 100 == 0) { hd(acc); hmix(fbits(facc)); }
  }
  SECTION("series");
  DONE();
}
