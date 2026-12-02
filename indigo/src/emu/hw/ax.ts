// High-level emulation of the AX audio microcode (voice mixing on the DSP).
// For now this only walks the command list so the CPU side keeps running;
// mixing is filled in later.
import type { System } from '../system';

export class AxMixer {
  lists = 0;
  constructor(private sys: System) { }
  reset(): void { this.lists = 0; }
  runCommandList(addr: number, sizeWords: number): void {
    this.lists++;
  }
}
