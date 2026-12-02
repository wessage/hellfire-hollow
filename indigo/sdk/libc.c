// Minimal C runtime for Indigo test programs: memory helpers, printf over the EXI UART.
#include "gc.h"
#include <stdarg.h>

void *memcpy(void *d, const void *s, size_t n) {
  u8 *dd = d; const u8 *ss = s;
  while (n--) *dd++ = *ss++;
  return d;
}
void *memmove(void *d, const void *s, size_t n) {
  u8 *dd = d; const u8 *ss = s;
  if (dd < ss) while (n--) *dd++ = *ss++;
  else { dd += n; ss += n; while (n--) *--dd = *--ss; }
  return d;
}
void *memset(void *d, int c, size_t n) {
  u8 *dd = d;
  while (n--) *dd++ = (u8)c;
  return d;
}
int memcmp(const void *a, const void *b, size_t n) {
  const u8 *x = a, *y = b;
  for (; n; n--, x++, y++) if (*x != *y) return *x - *y;
  return 0;
}
size_t strlen(const char *s) { size_t n = 0; while (s[n]) n++; return n; }

// ---------------------------------------------------------------- EXI UART (IPL chip, channel 0 device 1)
static void exi_imm(u32 data, int len, int write) {
  EXI_REG(0, 0x10) = data;
  EXI_REG(0, 0x0C) = ((len - 1) << 4) | ((write ? 1 : 0) << 2) | 1;
  while (EXI_REG(0, 0x0C) & 1) { }
}

static void uart_write(const char *s, int n) {
  u32 csr = EXI_REG(0, 0x00) & 0x405;
  EXI_REG(0, 0x00) = csr | (2 << 7) | (3 << 4);   // select device 1, 8 MHz
  exi_imm(0xA0010000, 4, 1);
  while (n > 0) {
    int k = n > 4 ? 4 : n;
    u32 v = 0;
    for (int i = 0; i < k; i++) v |= (u32)(u8)s[i] << (24 - 8 * i);
    exi_imm(v, k, 1);
    s += k; n -= k;
  }
  EXI_REG(0, 0x00) = csr;
}

void puts_uart(const char *s) { uart_write(s, (int)strlen(s)); }

// ---------------------------------------------------------------- printf
typedef struct { char *buf; size_t cap; size_t len; } out_t;
static void put(out_t *o, char c) { if (o->len + 1 < o->cap) o->buf[o->len] = c; o->len++; }

static void fmt_num(out_t *o, u32 v, int base, int upper, int width, int zero, int neg) {
  char tmp[16]; int n = 0;
  const char *digits = upper ? "0123456789ABCDEF" : "0123456789abcdef";
  do { tmp[n++] = digits[v % base]; v /= base; } while (v);
  if (neg) { if (zero) { put(o, '-'); width--; } else tmp[n++] = '-'; }
  while (width > n) { put(o, zero ? '0' : ' '); width--; }
  while (n) put(o, tmp[--n]);
}

static void vformat(out_t *o, const char *f, va_list ap) {
  for (; *f; f++) {
    if (*f != '%') { put(o, *f); continue; }
    f++;
    int zero = 0, width = 0;
    if (*f == '0') { zero = 1; f++; }
    while (*f >= '0' && *f <= '9') width = width * 10 + (*f++ - '0');
    if (*f == 'l') f++;
    switch (*f) {
      case 'd': { s32 v = va_arg(ap, s32); fmt_num(o, v < 0 ? (u32)-v : (u32)v, 10, 0, width, zero, v < 0); break; }
      case 'u': fmt_num(o, va_arg(ap, u32), 10, 0, width, zero, 0); break;
      case 'x': fmt_num(o, va_arg(ap, u32), 16, 0, width, zero, 0); break;
      case 'X': fmt_num(o, va_arg(ap, u32), 16, 1, width, zero, 0); break;
      case 'c': put(o, (char)va_arg(ap, int)); break;
      case 's': { const char *s = va_arg(ap, const char *); if (!s) s = "(null)"; int n = (int)strlen(s); while (width-- > n) put(o, ' '); while (*s) put(o, *s++); break; }
      case '%': put(o, '%'); break;
      default: put(o, '?');
    }
  }
}

int snprintf(char *buf, size_t n, const char *fmt, ...) {
  out_t o = { buf, n, 0 };
  va_list ap; va_start(ap, fmt); vformat(&o, fmt, ap); va_end(ap);
  if (n) buf[o.len < n ? o.len : n - 1] = 0;
  return (int)o.len;
}

int printf(const char *fmt, ...) {
  char buf[512];
  out_t o = { buf, sizeof buf, 0 };
  va_list ap; va_start(ap, fmt); vformat(&o, fmt, ap); va_end(ap);
  int n = o.len < sizeof buf ? (int)o.len : (int)sizeof buf - 1;
  uart_write(buf, n);
  return n;
}

void _exit(int code) {
  printf("\nEXIT %d\n", code);
  for (;;) { }
}

// ---------------------------------------------------------------- compiler helpers for 64-bit math
u64 __udivdi3(u64 n, u64 d) {
  if (d == 0) return 0;
  u64 q = 0, r = 0;
  for (int i = 63; i >= 0; i--) {
    r = (r << 1) | ((n >> i) & 1);
    if (r >= d) { r -= d; q |= (u64)1 << i; }
  }
  return q;
}
u64 __umoddi3(u64 n, u64 d) { return n - __udivdi3(n, d) * d; }
s64 __divdi3(s64 n, s64 d) {
  int neg = (n < 0) ^ (d < 0);
  u64 q = __udivdi3(n < 0 ? -(u64)n : (u64)n, d < 0 ? -(u64)d : (u64)d);
  return neg ? -(s64)q : (s64)q;
}
s64 __moddi3(s64 n, s64 d) { return n - __divdi3(n, d) * d; }
