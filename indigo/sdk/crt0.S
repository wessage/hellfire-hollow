# Minimal startup code for Indigo test programs and demos.
    .section .init, "ax"
    .globl _start
_start:
    lis   1, __stack_top@ha
    addi  1, 1, __stack_top@l
    li    0, 0
    stwu  0, -64(1)
    # enable the FPU (MSR[FP])
    mfmsr 3
    ori   3, 3, 0x2000
    mtmsr 3
    isync
    # enable paired singles and quantized loads (HID2[LSQE|PSE])
    mfspr 3, 920
    oris  3, 3, 0xA000
    mtspr 920, 3
    # clear .bss
    lis   3, __bss_start@ha
    addi  3, 3, __bss_start@l
    lis   4, __bss_end@ha
    addi  4, 4, __bss_end@l
    li    5, 0
1:  cmplw 3, 4
    bge   2f
    stw   5, 0(3)
    addi  3, 3, 4
    b     1b
2:  bl    main
    bl    _exit
3:  b     3b
