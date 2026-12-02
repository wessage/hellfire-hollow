// Text rendering with the GX pipeline: an IA8 font atlas built at startup from the 8x16 font.
#ifndef GXTEXT_H
#define GXTEXT_H
#include "gx.h"
void text_init(void);
// begin 2D drawing (orthographic 640x480, blending on, z off) — call before text/rects
void draw2d_begin(void);
void draw2d_end(void);
void text_draw(f32 x, f32 y, f32 scale, u32 rgba, const char *s);
f32 text_width(const char *s, f32 scale);
void rect_draw(f32 x, f32 y, f32 w, f32 h, u32 rgba_top, u32 rgba_bottom);
#endif
