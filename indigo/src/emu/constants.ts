// Clock rates and shared hardware constants for the emulated GameCube.

export const CPU_HZ = 486_000_000;          // Gekko core clock
export const BUS_HZ = 162_000_000;          // Flipper bus clock
export const TB_RATIO = 12;                 // CPU cycles per time-base tick (bus / 4)
export const TB_HZ = CPU_HZ / TB_RATIO;     // 40.5 MHz

export const MEM1_SIZE = 0x0180_0000;       // 24 MB main memory
export const ARAM_SIZE = 0x0100_0000;       // 16 MB audio memory
export const LOCKED_CACHE_SIZE = 0x4000;    // 16 KB L1 data cache usable as scratchpad
// The locked cache is stored right after MEM1 inside the same buffer so that the
// fast address maps can point at it.
export const LC_OFFSET = MEM1_SIZE;
export const RAM_BUFFER_SIZE = MEM1_SIZE + 0x20000;

// Processor Interface interrupt cause bits (INTSR / INTMR)
export const INT = {
  PI_ERROR: 0x0001,
  RSW: 0x0002,
  DI: 0x0004,
  SI: 0x0008,
  EXI: 0x0010,
  AI: 0x0020,
  DSP: 0x0040,
  MI: 0x0080,
  VI: 0x0100,
  PE_TOKEN: 0x0200,
  PE_FINISH: 0x0400,
  CP: 0x0800,
  DEBUG: 0x1000,
  HSP: 0x2000,
} as const;

// CPU exception "pending" bits held in CpuState.exc
export const EXC = {
  EXTERNAL: 1,
  DECREMENTER: 2,
} as const;

// Special purpose register numbers
export const SPR = {
  XER: 1, LR: 8, CTR: 9, DSISR: 18, DAR: 19, DEC: 22, SDR1: 25, SRR0: 26, SRR1: 27,
  SPRG0: 272, SPRG1: 273, SPRG2: 274, SPRG3: 275, EAR: 282,
  TBL_R: 268, TBU_R: 269, TBL_W: 284, TBU_W: 285, PVR: 287,
  IBAT0U: 528, IBAT0L: 529, IBAT1U: 530, IBAT1L: 531, IBAT2U: 532, IBAT2L: 533, IBAT3U: 534, IBAT3L: 535,
  DBAT0U: 536, DBAT0L: 537, DBAT1U: 538, DBAT1L: 539, DBAT2U: 540, DBAT2L: 541, DBAT3U: 542, DBAT3L: 543,
  GQR0: 912, HID2: 920, WPAR: 921, DMAU: 922, DMAL: 923,
  UMMCR0: 936, UPMC1: 937, UPMC2: 938, USIA: 939, UMMCR1: 940, UPMC3: 941, UPMC4: 942,
  MMCR0: 952, PMC1: 953, PMC2: 954, SIA: 955, MMCR1: 956, PMC3: 957, PMC4: 958,
  HID0: 1008, HID1: 1009, IABR: 1010, DABR: 1013, L2CR: 1017, ICTC: 1019,
  THRM1: 1020, THRM2: 1021, THRM3: 1022,
} as const;

export const GEKKO_PVR = 0x00083214;

// MSR bits
export const MSR = {
  LE: 0x1, RI: 0x2, PM: 0x4, DR: 0x10, IR: 0x20, IP: 0x40, FE1: 0x100, BE: 0x200, SE: 0x400,
  FE0: 0x800, ME: 0x1000, FP: 0x2000, PR: 0x4000, EE: 0x8000, ILE: 0x10000, POW: 0x40000,
} as const;
