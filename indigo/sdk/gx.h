// Minimal GX (graphics) library for Indigo demos and tests, modelled on libogc's API.
#ifndef GX_H
#define GX_H
#include "gc.h"

typedef f32 Mtx[3][4];
typedef f32 Mtx44[4][4];
typedef struct { f32 x, y, z; } guVector;
typedef struct { u8 r, g, b, a; } GXColor;

// primitives
#define GX_QUADS 0x80
#define GX_TRIANGLES 0x90
#define GX_TRIANGLESTRIP 0x98
#define GX_TRIANGLEFAN 0xA0
#define GX_LINES 0xA8
#define GX_LINESTRIP 0xB0
#define GX_POINTS 0xB8

// vertex attributes
enum { GX_VA_PNMTXIDX = 0, GX_VA_TEX0MTXIDX, GX_VA_TEX1MTXIDX, GX_VA_POS = 9, GX_VA_NRM, GX_VA_CLR0, GX_VA_CLR1, GX_VA_TEX0, GX_VA_TEX1, GX_VA_TEX2, GX_VA_TEX3 };
enum { GX_NONE = 0, GX_DIRECT, GX_INDEX8, GX_INDEX16 };
enum { GX_POS_XY = 0, GX_POS_XYZ = 1, GX_NRM_XYZ = 0, GX_CLR_RGB = 0, GX_CLR_RGBA = 1, GX_TEX_S = 0, GX_TEX_ST = 1 };
enum { GX_U8 = 0, GX_S8, GX_U16, GX_S16, GX_F32 };
enum { GX_RGB565 = 0, GX_RGB8, GX_RGBX8, GX_RGBA4, GX_RGBA6, GX_RGBA8 };

// matrices (row indices)
#define GX_PNMTX0 0
#define GX_PNMTX1 3
#define GX_TEXMTX0 30
#define GX_IDENTITY 60

// tev
enum { GX_PASSCLR, GX_REPLACE, GX_MODULATE, GX_DECAL, GX_BLEND };
enum { GX_CC_CPREV, GX_CC_APREV, GX_CC_C0, GX_CC_A0, GX_CC_C1, GX_CC_A1, GX_CC_C2, GX_CC_A2, GX_CC_TEXC, GX_CC_TEXA, GX_CC_RASC, GX_CC_RASA, GX_CC_ONE, GX_CC_HALF, GX_CC_KONST, GX_CC_ZERO };
enum { GX_CA_APREV, GX_CA_A0, GX_CA_A1, GX_CA_A2, GX_CA_TEXA, GX_CA_RASA, GX_CA_KONST, GX_CA_ZERO };
enum { GX_TEVPREV, GX_TEVREG0, GX_TEVREG1, GX_TEVREG2 };
#define GX_COLOR0A0 0
#define GX_COLOR1A1 1
#define GX_COLORNULL 0xFF
#define GX_TEXMAP_NULL 0xFF
#define GX_TEXCOORDNULL 0xFF

// compare / blend
enum { GX_NEVER, GX_LESS, GX_EQUAL, GX_LEQUAL, GX_GREATER, GX_NEQUAL, GX_GEQUAL, GX_ALWAYS };
enum { GX_BL_ZERO, GX_BL_ONE, GX_BL_SRCCLR, GX_BL_INVSRCCLR, GX_BL_SRCALPHA, GX_BL_INVSRCALPHA, GX_BL_DSTALPHA, GX_BL_INVDSTALPHA };
enum { GX_BM_NONE, GX_BM_BLEND, GX_BM_LOGIC, GX_BM_SUBTRACT };
enum { GX_CULL_NONE, GX_CULL_FRONT, GX_CULL_BACK, GX_CULL_ALL };

// texture formats
enum { GX_TF_I4 = 0, GX_TF_I8 = 1, GX_TF_IA4 = 2, GX_TF_IA8 = 3, GX_TF_RGB565 = 4, GX_TF_RGB5A3 = 5, GX_TF_RGBA8 = 6, GX_TF_CMPR = 14 };
enum { GX_CLAMP, GX_REPEAT, GX_MIRROR };
enum { GX_NEAR, GX_LINEAR };

// lighting
enum { GX_SRC_REG = 0, GX_SRC_VTX = 1 };
enum { GX_DF_NONE = 0, GX_DF_SIGN, GX_DF_CLAMP };
enum { GX_AF_SPEC = 1, GX_AF_NONE = 2, GX_AF_SPOT = 3 };

void gx_init(void);
void gx_set_viewport(f32 x, f32 y, f32 w, f32 h, f32 n, f32 f);
void gx_set_scissor(u32 x, u32 y, u32 w, u32 h);
void gx_load_projection(const Mtx44 m, int ortho);
void gx_load_pos_mtx(const Mtx m, u32 idx);
void gx_load_nrm_mtx(const Mtx m, u32 idx);
void gx_load_tex_mtx(const Mtx m, u32 idx);
void gx_set_current_mtx(u32 idx);
void gx_clear_vtx_desc(void);
void gx_set_vtx_desc(u32 attr, u32 type);
void gx_set_vtx_attr_fmt(u32 vtxfmt, u32 attr, u32 cnt, u32 type, u32 frac);
void gx_set_array(u32 attr, const void *base, u32 stride);
void gx_set_num_chans(u32 n);
void gx_set_chan_ctrl(u32 chan, int enable, u32 ambsrc, u32 matsrc, u32 litmask, u32 diff, u32 attn);
void gx_set_chan_amb(u32 chan, GXColor c);
void gx_set_chan_mat(u32 chan, GXColor c);
void gx_load_light(u32 id, guVector pos, guVector dir, GXColor color, f32 a0, f32 a1, f32 a2, f32 k0, f32 k1, f32 k2);
void gx_set_num_tex_gens(u32 n);
void gx_set_tex_coord_gen(u32 n, u32 src_row, u32 mtx);
void gx_set_num_tev_stages(u32 n);
void gx_set_tev_order(u32 stage, u32 coord, u32 map, u32 color);
void gx_set_tev_op(u32 stage, u32 mode);
void gx_set_tev_color_in(u32 stage, u32 a, u32 b, u32 c, u32 d);
void gx_set_tev_alpha_in(u32 stage, u32 a, u32 b, u32 c, u32 d);
void gx_set_tev_color_op(u32 stage, u32 sub, u32 bias, u32 scale, int clamp, u32 dest);
void gx_set_tev_alpha_op(u32 stage, u32 sub, u32 bias, u32 scale, int clamp, u32 dest);
void gx_set_tev_color(u32 reg, GXColor c);
void gx_set_tev_kcolor(u32 reg, GXColor c);
void gx_set_tev_ksel(u32 stage, u32 kcsel, u32 kasel);
void gx_set_z_mode(int enable, u32 func, int update);
void gx_set_blend_mode(u32 type, u32 src, u32 dst);
void gx_set_alpha_compare(u32 comp0, u8 ref0, u32 op, u32 comp1, u8 ref1);
void gx_set_cull_mode(u32 mode);
void gx_set_fog(u32 type, f32 startz, f32 endz, f32 nearz, f32 farz, GXColor color);
void gx_set_copy_clear(GXColor c, u32 z);
void gx_copy_disp(void *xfb, int clear);
void gx_init_tex(u32 map, const void *data, u32 w, u32 h, u32 fmt, u32 wrap_s, u32 wrap_t, u32 filter);
void gx_set_tex_scale(u32 coord, u32 w, u32 h);
void gx_draw_done(void);
void gx_flush(void);
u32 gx_pe_token(void);

// LLVM 18's PowerPC backend drops repeated volatile *float* stores to one address,
// so floats are written to the FIFO as their 32-bit patterns.
static inline void gx_wf(f32 v) { union { f32 f; u32 u; } x; x.f = v; GX_FIFO_U32 = x.u; }

// immediate mode vertex submission
static inline void gx_begin(u32 prim, u32 fmt, u16 n) { GX_FIFO_U8 = (u8)(prim | (fmt & 7)); GX_FIFO_U16 = n; }
static inline void gx_pos3f(f32 x, f32 y, f32 z) { gx_wf(x); gx_wf(y); gx_wf(z); }
static inline void gx_pos2f(f32 x, f32 y) { gx_wf(x); gx_wf(y); }
static inline void gx_pos3s16(s16 x, s16 y, s16 z) { GX_FIFO_U16 = (u16)x; GX_FIFO_U16 = (u16)y; GX_FIFO_U16 = (u16)z; }
static inline void gx_nrm3f(f32 x, f32 y, f32 z) { gx_wf(x); gx_wf(y); gx_wf(z); }
static inline void gx_clr4u8(u8 r, u8 g, u8 b, u8 a) { GX_FIFO_U32 = ((u32)r << 24) | ((u32)g << 16) | ((u32)b << 8) | a; }
static inline void gx_clr1u32(u32 c) { GX_FIFO_U32 = c; }
static inline void gx_tex2f(f32 s, f32 t) { gx_wf(s); gx_wf(t); }
static inline void gx_idx8(u8 i) { GX_FIFO_U8 = i; }
static inline void gx_end(void) { }

// small matrix helpers (gu)
void gu_perspective(Mtx44 m, f32 fovy, f32 aspect, f32 n, f32 f);
void gu_ortho(Mtx44 m, f32 t, f32 b, f32 l, f32 r, f32 n, f32 f);
void gu_identity(Mtx m);
void gu_translate(Mtx m, f32 x, f32 y, f32 z);
void gu_rotate(Mtx m, char axis, f32 deg);
void gu_scale(Mtx m, f32 x, f32 y, f32 z);
void gu_concat(const Mtx a, const Mtx b, Mtx out);
void gu_lookat(Mtx m, guVector eye, guVector up, guVector at);
f32 gu_sin(f32 deg);
f32 gu_cos(f32 deg);
f32 gu_sqrt(f32 v);
#endif
