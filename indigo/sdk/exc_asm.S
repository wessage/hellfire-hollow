# Exception entry for Indigo test programs: vectors jump (in real mode) to a common
# handler that turns translation back on, saves volatile state and calls exc_dispatch(vector).
    .text
    .globl __exc_template, __exc_template_end
__exc_template:
    mtsprg 0, 3
    mtsprg 1, 4
    mfctr 3
    mtsprg 2, 3
    li    3, 0                  # patched with the vector number
    lis   4, __exc_common@ha
    addi  4, 4, __exc_common@l
    clrlwi 4, 4, 2              # physical address
    mtctr 4
    bctr
__exc_template_end:

    .globl __exc_common
__exc_common:
    # real mode: stash SRR0/SRR1/vector at physical 0x2F00, then rfi into translated mode
    li    4, 0x2F00
    stw   3, 8(4)
    mfsrr0 3
    stw   3, 0(4)
    mfsrr1 3
    stw   3, 4(4)
    lis   3, __exc_common2@ha
    addi  3, 3, __exc_common2@l
    mtsrr0 3
    mfmsr 3
    ori   3, 3, 0x2030          # FP | IR | DR, interrupts stay disabled
    mtsrr1 3
    rfi

__exc_common2:
    stwu  1, -256(1)
    stw   0, 8(1)
    mfsprg 0, 0
    stw   0, 12(1)              # r3
    mfsprg 0, 1
    stw   0, 16(1)              # r4
    stw   5, 20(1)
    stw   6, 24(1)
    stw   7, 28(1)
    stw   8, 32(1)
    stw   9, 36(1)
    stw   10, 40(1)
    stw   11, 44(1)
    stw   12, 48(1)
    mfcr  0
    stw   0, 52(1)
    mfxer 0
    stw   0, 56(1)
    mflr  0
    stw   0, 60(1)
    mfsprg 0, 2
    stw   0, 64(1)              # ctr
    lis   3, 0x8000
    lwz   0, 0x2F00(3)
    stw   0, 68(1)              # srr0
    lwz   0, 0x2F04(3)
    stw   0, 72(1)              # srr1
    lwz   3, 0x2F08(3)          # vector (argument)
    stfd  0, 80(1)
    stfd  1, 88(1)
    stfd  2, 96(1)
    stfd  3, 104(1)
    stfd  4, 112(1)
    stfd  5, 120(1)
    stfd  6, 128(1)
    stfd  7, 136(1)
    stfd  8, 144(1)
    stfd  9, 152(1)
    stfd  10, 160(1)
    stfd  11, 168(1)
    stfd  12, 176(1)
    stfd  13, 184(1)
    mffs  0
    stfd  0, 192(1)
    bl    exc_dispatch
    lfd   0, 192(1)
    mtfsf 0xff, 0
    lfd   0, 80(1)
    lfd   1, 88(1)
    lfd   2, 96(1)
    lfd   3, 104(1)
    lfd   4, 112(1)
    lfd   5, 120(1)
    lfd   6, 128(1)
    lfd   7, 136(1)
    lfd   8, 144(1)
    lfd   9, 152(1)
    lfd   10, 160(1)
    lfd   11, 168(1)
    lfd   12, 176(1)
    lfd   13, 184(1)
    lwz   0, 52(1)
    mtcr  0
    lwz   0, 56(1)
    mtxer 0
    lwz   0, 60(1)
    mtlr  0
    lwz   0, 64(1)
    mtctr 0
    lwz   0, 68(1)
    mtsrr0 0
    lwz   0, 72(1)
    mtsrr1 0
    lwz   0, 8(1)
    lwz   3, 12(1)
    lwz   4, 16(1)
    lwz   5, 20(1)
    lwz   6, 24(1)
    lwz   7, 28(1)
    lwz   8, 32(1)
    lwz   9, 36(1)
    lwz   10, 40(1)
    lwz   11, 44(1)
    lwz   12, 48(1)
    addi  1, 1, 256
    rfi
