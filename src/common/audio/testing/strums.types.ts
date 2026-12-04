import type { StrumOptions } from './synth.types.ts';

/** One of the playing conditions every detection test runs under. */
export interface Variant {
  label: string;
  opts: StrumOptions;
}
