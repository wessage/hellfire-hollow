// DSP interface: mailboxes, control register, ARAM DMA and the audio DMA that feeds the AI.
// The DSP itself is high-level emulated: we answer the boot protocol and the common
// task mail handshakes so that games and libraries do not hang waiting for it.
import type { System } from '../system';
import type { SchedEvent } from '../scheduler';
import { INT, ARAM_SIZE, CPU_HZ } from '../constants';
import { AxMixer } from './ax';

const DSP_INIT = 0xDCD10000, DSP_RESUME = 0xDCD10001, DSP_YIELD = 0xDCD10002, DSP_DONE = 0xDCD10003;

type UcodeState = 'rom' | 'init' | 'task';

export class DspInterface {
  readonly aram = new Uint8Array(ARAM_SIZE);
  // CPU -> DSP mailbox
  private toDspHi = 0;
  private toDspLo = 0;
  // DSP -> CPU mailbox queue
  private mails: { v: number; irq: boolean }[] = [];
  control = 0;
  arSize = 0;
  arMode = 1;
  arRefresh = 0;
  arMM = 0;
  arAR = 0;
  arCnt = 0;
  // audio DMA
  aiStart = 0;
  aiCtrl = 0;
  aiCur = 0;
  aiLeft = 0;
  private arEv: SchedEvent;
  private aidEv: SchedEvent;
  private mailEv: SchedEvent;
  private blockEv: SchedEvent;

  // HLE ucode state
  ucode: UcodeState = 'rom';
  private bootSeq = 0;
  private bootInfo: Record<number, number> = {};
  private nextParam = 0;
  private cmdListSize = -1;
  private uploadSteps = -1;
  private cardUnlock = false;
  readonly ax: AxMixer;

  constructor(private sys: System) {
    this.arEv = sys.sched.event('aram-dma', () => { this.control |= 0x20; this.update(); });
    this.aidEv = sys.sched.event('aid-start', () => { this.control |= 0x08; this.update(); });
    this.mailEv = sys.sched.event('dsp-mail', () => this.deliverMail());
    this.blockEv = sys.sched.event('ai-block', () => this.audioBlock());
    this.ax = new AxMixer(sys);
  }

  reset(): void {
    this.toDspHi = 0; this.toDspLo = 0; this.mails = [];
    this.control = 0; this.arSize = 0; this.arMode = 1; this.arRefresh = 0;
    this.arMM = 0; this.arAR = 0; this.arCnt = 0;
    this.aiStart = 0; this.aiCtrl = 0; this.aiCur = 0; this.aiLeft = 0;
    this.ucode = 'rom'; this.bootSeq = 0; this.bootInfo = {}; this.cmdListSize = -1; this.uploadSteps = -1;
    this.aram.fill(0);
    this.sys.sched.remove(this.arEv); this.sys.sched.remove(this.aidEv); this.sys.sched.remove(this.mailEv);
    this.sys.sched.schedule(this.blockEv, this.blockCycles());
    this.update();
  }

  // ------------------------------------------------------------- interrupts

  update(): void {
    const c = this.control;
    const active = ((c & 0x08) && (c & 0x10)) || ((c & 0x20) && (c & 0x40)) || ((c & 0x80) && (c & 0x100));
    this.sys.pi.setInterrupt(INT.DSP, !!active);
  }

  // ------------------------------------------------------------- mail

  /** Queue a mail from the DSP to the CPU, optionally raising the DSP interrupt. */
  pushMail(v: number, irq = false, delay = 400): void {
    this.mails.push({ v: v >>> 0, irq });
    if (!this.sys.sched.isLive(this.mailEv)) this.sys.sched.schedule(this.mailEv, delay);
  }

  private visibleMails = 0;
  private deliverMail(): void {
    if (this.visibleMails < this.mails.length) {
      const m = this.mails[this.visibleMails++];
      if (m.irq) { this.control |= 0x80; this.update(); }
    }
    if (this.visibleMails < this.mails.length) this.sys.sched.schedule(this.mailEv, 200);
  }

  private mailFromDsp(): number { return this.visibleMails > 0 ? this.mails[0].v : 0; }

  private popMail(): void {
    if (this.visibleMails > 0) {
      this.mails.shift();
      this.visibleMails--;
      if (this.visibleMails === 0 && this.mails.length && !this.sys.sched.isLive(this.mailEv)) this.sys.sched.schedule(this.mailEv, 200);
    }
  }

  private clearMail(): void { this.mails = []; this.visibleMails = 0; this.sys.sched.remove(this.mailEv); }

  /** A complete CPU -> DSP mail arrived. */
  private onMail(mail: number): void {
    mail >>>= 0;
    switch (this.ucode) {
      case 'rom': this.romMail(mail); break;
      case 'init': break;
      case 'task': this.taskMail(mail); break;
    }
  }

  private romMail(mail: number): void {
    if (this.nextParam === 0) {
      if (((mail & 0xFFFF0000) >>> 0) === 0x80F30000) this.nextParam = mail;
      else this.pushMail(0xFEEE0000 | (mail & 0xFFFF));
      return;
    }
    this.bootInfo[this.nextParam] = mail;
    const p = this.nextParam;
    this.nextParam = 0;
    if (p === 0x80F3D001) this.bootTask(this.bootInfo[0x80F3A001] ?? 0, (this.bootInfo[0x80F3A002] ?? 0) & 0xFFFF);
  }

  private bootTask(iramAddr: number, iramLen: number): void {
    this.ucode = 'task';
    this.cmdListSize = -1;
    this.uploadSteps = -1;
    this.cardUnlock = false;
    this.ax.reset();
    this.sys.log(`DSP: task booted (iram ${(iramAddr >>> 0).toString(16)}, ${iramLen} bytes)`);
    this.pushMail(DSP_INIT, true, 2000);
  }

  private taskMail(mail: number): void {
    if (this.uploadSteps >= 0) {
      // new ucode description: 10 words, the 4th is the IRAM address, the 5th its length
      this.uploadSteps++;
      if (this.uploadSteps === 4) this.bootInfo[0x80F3A001] = mail;
      if (this.uploadSteps === 5) this.bootInfo[0x80F3A002] = mail;
      if (this.uploadSteps >= 10) { this.uploadSteps = -1; this.bootTask(this.bootInfo[0x80F3A001] ?? 0, (this.bootInfo[0x80F3A002] ?? 0) & 0xFFFF); }
      return;
    }
    if (this.cardUnlock) {
      this.cardUnlock = false;
      this.pushMail(DSP_DONE, true, 5000);
      this.ucode = 'rom';
      return;
    }
    if (this.cmdListSize >= 0) {
      const size = this.cmdListSize;
      this.cmdListSize = -1;
      this.ax.runCommandList(mail, size);
      this.pushMail(DSP_YIELD, true, 3000);
      return;
    }
    if (((mail & 0xFFFF0000) >>> 0) === 0xBABE0000) { this.cmdListSize = mail & 0xFFFF; return; }
    switch (mail) {
      case 0xCDD10000: this.pushMail(DSP_RESUME, true); break;     // resume
      case 0xCDD10001: this.uploadSteps = 0; break;                // new ucode follows
      case 0xCDD10002: this.ucode = 'rom'; this.clearMail(); this.pushMail(0x8071FEED); break; // reset to ROM
      case 0xCDD10003: break;                                      // continue
      case 0xFF000000: this.cardUnlock = true; break;              // CARD unlock request
      default: break;
    }
  }

  // ------------------------------------------------------------- ARAM

  private aramDma(): void {
    const len = this.arCnt & 0x7FFFFFFF;
    const toMain = (this.arCnt & 0x80000000) !== 0;
    const mm = this.arMM & 0x01FFFFE0;
    const ar = this.arAR & 0x03FFFFE0;
    const mem = this.sys.mem;
    for (let o = 0; o < len; o += 32) {
      const a = (ar + o) & (ARAM_SIZE - 1);
      const m = mm + o;
      if (m + 32 > mem.u8.length) break;
      if (toMain) mem.u8.set(this.aram.subarray(a, a + 32), m);
      else this.aram.set(mem.u8.subarray(m, m + 32), a);
    }
    if (toMain && mem.onCodeWrite) mem.onCodeWrite(mm, len);
    this.arCnt = 0;
    this.sys.sched.schedule(this.arEv, 100 + (len >>> 3));
  }

  // ------------------------------------------------------------- audio DMA

  /** cycles for one 32-byte block (8 stereo samples) at the DMA sample rate */
  private blockCycles(): number {
    const rate = this.sys.ai.dmaRate();
    return Math.round(CPU_HZ * 8 / rate);
  }

  private audioBlock(): void {
    const mem = this.sys.mem;
    if (this.aiCtrl & 0x8000) {
      const a = this.aiCur & 0x01FFFFE0;
      this.sys.audioOut(mem.u8, a, 8, this.sys.ai.dmaRate());
      this.aiLeft--;
      this.aiCur += 32;
      if (this.aiLeft <= 0) {
        this.aiCur = this.aiStart;
        this.aiLeft = this.aiCtrl & 0x7FFF;
        this.control |= 0x08; // AID interrupt
        this.update();
      }
    } else {
      this.sys.audioOut(null, 0, 8, this.sys.ai.dmaRate());
    }
    this.sys.sched.schedule(this.blockEv, this.blockCycles());
  }

  // ------------------------------------------------------------- registers

  r16(off: number): number {
    switch (off) {
      case 0x00: return this.toDspHi & 0x7FFF; // consumed immediately by the HLE DSP
      case 0x02: return this.toDspLo;
      case 0x04: return this.visibleMails > 0 ? ((this.mailFromDsp() >>> 16) | 0x8000) & 0xFFFF : 0;
      case 0x06: { const v = this.mailFromDsp() & 0xFFFF; this.popMail(); return v; }
      case 0x0A: return this.control & ~0x200; // DMA state bit: idle
      case 0x12: return this.arSize;
      case 0x16: return this.arMode;
      case 0x1A: return this.arRefresh;
      case 0x20: return this.arMM >>> 16;
      case 0x22: return this.arMM & 0xFFFF;
      case 0x24: return this.arAR >>> 16;
      case 0x26: return this.arAR & 0xFFFF;
      case 0x28: return this.arCnt >>> 16;
      case 0x2A: return this.arCnt & 0xFFFF;
      case 0x30: return this.aiStart >>> 16;
      case 0x32: return this.aiStart & 0xFFFF;
      case 0x36: return this.aiCtrl;
      case 0x3A: return this.aiLeft > 0 ? this.aiLeft - 1 : 0;
    }
    return 0;
  }

  w16(off: number, v: number): void {
    v &= 0xFFFF;
    switch (off) {
      case 0x00: this.toDspHi = v; break;
      case 0x02: this.toDspLo = v; this.onMail(((this.toDspHi << 16) | v) >>> 0); this.toDspHi &= 0x7FFF; break;
      case 0x04: case 0x06: break;
      case 0x0A: this.writeControl(v); break;
      case 0x12: this.arSize = v; break;
      case 0x16: this.arMode = v; break;
      case 0x1A: this.arRefresh = v; break;
      case 0x20: this.arMM = ((v << 16) | (this.arMM & 0xFFFF)) >>> 0; break;
      case 0x22: this.arMM = ((this.arMM & 0xFFFF0000) | (v & 0xFFE0)) >>> 0; break;
      case 0x24: this.arAR = ((v << 16) | (this.arAR & 0xFFFF)) >>> 0; break;
      case 0x26: this.arAR = ((this.arAR & 0xFFFF0000) | (v & 0xFFE0)) >>> 0; break;
      case 0x28: this.arCnt = ((v << 16) | (this.arCnt & 0xFFFF)) >>> 0; break;
      case 0x2A: this.arCnt = ((this.arCnt & 0xFFFF0000) | (v & 0xFFE0)) >>> 0; this.aramDma(); break;
      case 0x30: this.aiStart = ((v << 16) | (this.aiStart & 0xFFFF)) >>> 0; break;
      case 0x32: this.aiStart = ((this.aiStart & 0xFFFF0000) | (v & 0xFFE0)) >>> 0; break;
      case 0x36: {
        const wasOn = (this.aiCtrl & 0x8000) !== 0;
        this.aiCtrl = v;
        if (!wasOn && (v & 0x8000)) {
          this.aiCur = this.aiStart;
          this.aiLeft = v & 0x7FFF;
          this.sys.sched.schedule(this.aidEv, 200);
        }
        break;
      }
    }
  }

  private writeControl(v: number): void {
    let c = this.control;
    // write-1-to-clear interrupt status bits
    if (v & 0x08) c &= ~0x08;
    if (v & 0x20) c &= ~0x20;
    if (v & 0x80) c &= ~0x80;
    // masks and plain control bits
    const plain = 0x0001 | 0x0002 | 0x0004 | 0x0010 | 0x0040 | 0x0100 | 0x0800;
    c = (c & ~plain) | (v & plain);
    if (v & 1) {
      // reset: back to the boot ROM, which greets the CPU with 0x8071FEED
      this.aiCtrl = 0;
      c &= ~1;
      this.ucode = 'rom';
      this.nextParam = 0;
      this.clearMail();
      this.pushMail(0x8071FEED, false, 100);
    }
    if (!(v & 0x800) && (this.control & 0x800)) {
      // DSPInit cleared: the IPL's init code runs and answers with one mail
      this.ucode = 'init';
      this.clearMail();
      this.pushMail(0x80544348, false, 100);
    }
    this.control = c;
    this.update();
  }

  save(): any {
    return {
      toDspHi: this.toDspHi, toDspLo: this.toDspLo, mails: this.mails, visibleMails: this.visibleMails, control: this.control,
      arSize: this.arSize, arMode: this.arMode, arRefresh: this.arRefresh, arMM: this.arMM, arAR: this.arAR, arCnt: this.arCnt,
      aiStart: this.aiStart, aiCtrl: this.aiCtrl, aiCur: this.aiCur, aiLeft: this.aiLeft, ucode: this.ucode,
      aram: this.aram,
    };
  }
  load(o: any): void {
    const { aram, ...rest } = o;
    Object.assign(this, rest);
    this.aram.set(aram);
    this.update();
  }
}
