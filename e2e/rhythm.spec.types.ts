/** The rhythm tests' types (see rhythm.spec.ts). */
import type { RunPlan } from '../src/rhythm/rhythm.types.ts';

declare global {
  interface Window {
    /** The run prepareRun() synthesized: its plan, and the fake microphone's id for each strum. */
    preparedRun: { plan: RunPlan; ids: number[] };
  }
}
