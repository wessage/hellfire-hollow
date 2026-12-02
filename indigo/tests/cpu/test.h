#ifndef TEST_H
#define TEST_H
#ifdef HOST
#include <stdio.h>
#include <stdint.h>
#include <string.h>
typedef uint8_t u8; typedef uint16_t u16; typedef uint32_t u32; typedef uint64_t u64;
typedef int8_t s8; typedef int16_t s16; typedef int32_t s32; typedef int64_t s64;
#define DONE() do { printf("\nEXIT 0\n"); return 0; } while (0)
#else
#include "../../sdk/gc.h"
#define DONE() return 0
#endif
static u32 hash_state;
static inline void hmix(u32 v) { hash_state = (hash_state ^ v) * 16777619u; hash_state ^= hash_state >> 15; }
static inline void hreset(void) { hash_state = 2166136261u; }
static u32 rng_state = 0x12345678;
static inline u32 rnd(void) { rng_state ^= rng_state << 13; rng_state ^= rng_state >> 17; rng_state ^= rng_state << 5; return rng_state; }
static inline u32 fbits(float f) { union { float f; u32 u; } x; x.f = f; if (f != f) return 0x7FC00000u; return x.u; }
static inline u32 dbits_hi(double d) { union { double d; u64 u; } x; x.d = d; if (d != d) return 0x7FF80000u; return (u32)(x.u >> 32); }
static inline u32 dbits_lo(double d) { union { double d; u64 u; } x; x.d = d; if (d != d) return 0; return (u32)x.u; }
#define SECTION(name) do { printf("%s %08x\n", name, hash_state); hreset(); } while (0)
#endif
