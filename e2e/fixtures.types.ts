/** The test fixtures' types (see fixtures.ts). */
import type { Locator } from '@playwright/test';
import type { Chord } from '../src/common/chords/chords.types.ts';
import type { Mode } from '../src/settings/settings.types.ts';
import type { FakeStrumOptions } from './fake-mic.types.ts';

/** The chord on screen, as app.chord() reads it. */
export type ShownChord = Pick<Chord, 'id' | 'name' | 'frets'>;

/** Helpers for driving the trainer by "playing" chords into it. */
export interface App {
  open(mode?: Mode): Promise<void>;
  chord(): Promise<ShownChord | null>;
  waitForChord(): Promise<ShownChord>;
  strum(frets: number[], options?: FakeStrumOptions): Promise<void>;
  live(): Locator;
  start(): Promise<void>;
}

/** What the tests get beside Playwright's own: see fixtures.ts. */
export interface TestFixtures {
  app: App;
}
