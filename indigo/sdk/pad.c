// Controller polling through the Serial Interface.
#include "gc.h"

void pad_init(void) {
  for (int ch = 0; ch < 4; ch++) SI_REG(ch * 12) = 0x00400300;  // poll command, analog mode 3
  SI_REG(0x38) = 0x80000000;                                   // WR: send output buffers
  SI_REG(0x30) = (7u << 16) | (1u << 8) | 0xF0;                // poll all channels
}

void pad_read(pad_t *p, int n) {
  for (int ch = 0; ch < n; ch++) {
    u32 hi = SI_REG(ch * 12 + 4), lo = SI_REG(ch * 12 + 8);
    p[ch].connected = !(hi & 0x80000000);
    p[ch].buttons = (hi >> 16) & 0x1F7F;
    p[ch].stick_x = (s8)(((hi >> 8) & 0xFF) - 128);
    p[ch].stick_y = (s8)((hi & 0xFF) - 128);
    p[ch].substick_x = (s8)(((lo >> 24) & 0xFF) - 128);
    p[ch].substick_y = (s8)(((lo >> 16) & 0xFF) - 128);
    p[ch].trig_l = (lo >> 8) & 0xFF;
    p[ch].trig_r = lo & 0xFF;
  }
}
