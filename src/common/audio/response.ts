/**
 * How quickly the Chords view's live feedback follows the sound. A strum's readings waver as
 * it rings (a string fades sooner than the rest, a near-tie between two chords tips one way,
 * then the other), so showing each one at once flickers. Holding a new reading until it
 * lasts trades a moment's delay for steadier feedback. Fast is how the app always worked.
 * Judging a chord played doesn't depend on it, and the tuner smooths its own way.
 */
import type { Response, ResponseName } from './response.types.ts';

export const RESPONSE: Record<ResponseName, Response> = {
  fast: { label: 'Fast', hold: 0 },
  balanced: { label: 'Balanced', hold: 0.2 },
  steady: { label: 'Steady', hold: 0.4 },
};
