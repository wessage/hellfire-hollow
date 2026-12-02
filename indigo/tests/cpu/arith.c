// Differential CPU test: the same program runs natively and on the emulator; outputs must match.
#include "test.h"

#define N 4000

__attribute__((noinline)) static u32 rotl(u32 a, int n) { return (a << n) | (a >> (32 - n)); }
__attribute__((noinline)) static int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
__attribute__((noinline)) static u32 sw(u32 v) {
  switch (v % 11) {
    case 0: return v * 3; case 1: return v ^ 0x5555; case 2: return v + 77; case 3: return ~v;
    case 4: return v >> 3; case 5: return v << 2; case 6: return v - 1000; case 7: return v * v;
    case 8: return v / 7; case 9: return v | 0xF0F0; default: return v & 0x0FF0;
  }
}
typedef u32 (*fn_t)(u32);
static u32 f1(u32 x) { return x * 5 + 1; }
static u32 f2(u32 x) { return x ^ (x >> 7); }
static u32 f3(u32 x) { return (x << 9) | (x >> 23); }
static fn_t fns[3] = { f1, f2, f3 };

static u8 b8[256]; static u16 b16[256]; static u32 b32[256];

int main(void) {
  hreset();
  printf("arith start\n");
  for (int i = 0; i < N; i++) {
    u32 a = rnd(), b = rnd();
    s32 sa = (s32)a, sb = (s32)b;
    hmix(a + b); hmix(a - b); hmix(b - a); hmix(a * b);
    hmix((u32)(((u64)a * b) >> 32)); hmix((u32)(((s64)sa * sb) >> 32));
    hmix(a & b); hmix(a | b); hmix(a ^ b); hmix(a & ~b); hmix(~(a | b)); hmix(~(a ^ b)); hmix(a | ~b); hmix(~(a & b));
    hmix(-a);
  }
  SECTION("alu");
  for (int i = 0; i < N; i++) {
    u32 a = rnd(), b = rnd();
    s32 sa = (s32)a, sb = (s32)b;
    if (i % 5 == 0) b &= 0xFF;
    if (b == 0) b = 3;
    hmix(a / b); hmix(a % b);
    if (!(sa == (s32)0x80000000 && sb == -1)) { hmix((u32)(sa / sb)); hmix((u32)(sa % sb)); }
    s32 sm = (s32)(b & 0xFFFF) - 0x8000; if (sm == 0) sm = 1;
    hmix((u32)(sa / sm)); hmix((u32)(sa % sm));
  }
  SECTION("div");
  for (int i = 0; i < N; i++) {
    u32 a = rnd(), n = rnd() & 31;
    s32 sa = (s32)a;
    hmix(a << n); hmix(a >> n); hmix((u32)(sa >> n));
    if (n) hmix(rotl(a, n));
    hmix((a >> 5) & 0x3FF); hmix((a & 0xFFFF0000) | ((a >> 16) & 0xFF));
    hmix((u32)(s32)(s8)a); hmix((u32)(s32)(s16)a); hmix(a & 0xFF); hmix(a & 0xFFFF);
    if (a) hmix(__builtin_clz(a));
    hmix(__builtin_bswap32(a));
    u32 m = 0xFFu << (n & 15);
    hmix((a & ~m) | (rnd() & m));
  }
  SECTION("shift");
  for (int i = 0; i < N; i++) {
    u32 a = rnd(), b = rnd();
    s32 sa = (s32)a, sb = (s32)b;
    if (i & 3) b = a + (b & 7) - 3;
    hmix(a < b); hmix(a <= b); hmix(a > b); hmix(sa < sb); hmix(sa >= sb); hmix(a == b); hmix(sa < 0); hmix(sa < 100);
    hmix(sa > sb ? a : b); hmix(a < b ? a : b);
    hmix(sw(a)); hmix(fns[a % 3](b));
  }
  hmix(fib(20));
  SECTION("branch");
  for (int i = 0; i < N; i++) {
    u64 a = ((u64)rnd() << 32) | rnd(), b = ((u64)rnd() << 32) | rnd();
    s64 sa = (s64)a, sb = (s64)b;
    u64 r1 = a + b, r2 = a - b, r3 = a * b, r4 = a << (b & 63), r5 = a >> (b & 63), r6 = (u64)(sa >> (b & 63));
    hmix((u32)r1); hmix((u32)(r1 >> 32)); hmix((u32)r2); hmix((u32)(r2 >> 32)); hmix((u32)r3); hmix((u32)(r3 >> 32));
    hmix((u32)r4); hmix((u32)(r4 >> 32)); hmix((u32)r5); hmix((u32)(r5 >> 32)); hmix((u32)r6); hmix((u32)(r6 >> 32));
    hmix(a < b); hmix(sa < sb); hmix(a == b);
    u64 q = b >> 40; if (!q) q = 7;
    hmix((u32)(a / q)); hmix((u32)(a % q));
  }
  SECTION("int64");
  for (int i = 0; i < 256; i++) { b8[i] = (u8)rnd(); b16[i] = (u16)rnd(); b32[i] = rnd(); }
  for (int i = 0; i < N; i++) {
    u32 j = rnd() & 255, k = rnd() & 255;
    hmix(b8[j]); hmix((u32)(s32)(s8)b8[k]); hmix(b16[j]); hmix((u32)(s32)(s16)b16[k]); hmix(b32[j]);
    b8[k] = (u8)(b8[j] + 1); b16[k] = (u16)(b16[j] * 3); b32[k] = b32[j] ^ 0xDEADBEEF;
    u8 tmp[16];
    memcpy(tmp, b8 + (j & 63), 13);
    u8 *q = tmp + (k & 7);
    hmix(q[0] | (q[1] << 8) | (q[2] << 16) | ((u32)q[3] << 24));
  }
  SECTION("mem");
  DONE();
}
