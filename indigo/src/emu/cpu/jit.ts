// Block recompiler (PowerPC -> JavaScript). Filled in later; the interpreter is used until then.
import type { System } from '../system';

export function setupJit(sys: System, enabled: boolean): void {
  if (!enabled) { sys.runBlocks = null; sys.codeInvalidator = null; return; }
  sys.runBlocks = null;
}
