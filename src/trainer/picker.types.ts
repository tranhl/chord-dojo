import type { Order } from '../settings/settings.types.ts';

/** How the next chord is picked: a challenge's order, or 'focus' (spaced repetition, in Practice). */
export type PickOrder = Order | 'focus';
