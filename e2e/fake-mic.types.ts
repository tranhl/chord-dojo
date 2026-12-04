/** The fake microphone's types (see fake-mic.ts). */
import type { StrumOptions } from '../src/common/audio/testing/synth.types.ts';

/** A strum to synthesize: as strum() in src/common/audio/testing/synth.ts, and `until`. */
export interface PrepareOptions extends StrumOptions {
  /** Seconds after the strum that the strings are damped, as fretting fingers lifting for the next chord do. */
  until?: number;
}

/** A strum to synthesize and play. */
export interface FakeStrumOptions extends PrepareOptions {
  /** Seconds after the call that it plays (default 0). */
  at?: number;
}

/** What a test can do with the fake microphone, as window.fakeMic. */
export interface FakeMic {
  /** How many times the app has asked for the microphone. */
  readonly requests: number;
  /** Whether the app holds the microphone (hasn't stopped the stream it was given). */
  readonly live: boolean;
  /** Synthesizes a strum, ready to play(), and returns its id. */
  prepare(frets: number[], options?: PrepareOptions): Promise<number>;
  /** Plays a prepared strum `at` seconds from now. */
  play(id: number, at?: number): void;
  /** Prepares and plays a strum. */
  strum(frets: number[], options?: FakeStrumOptions): Promise<void>;
}

declare global {
  interface Window {
    fakeMic: FakeMic;
    /** What the microphone's permission reads as: 'granted' unless a test sets it (in an init script). */
    fakeMicPermission?: PermissionState;
  }
}
