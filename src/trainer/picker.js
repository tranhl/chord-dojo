import { pickFocus } from './history/spaced.js';

/**
 * Chooses the next chord from the practice pool.
 *  - shuffle:    a shuffle bag, so every chord comes up once per cycle and never twice in a row
 *  - sequential: the pool's own order (the order the chords were selected in)
 *  - focus:      spaced repetition: chords you miss come back sooner (see history/spaced.js)
 */
const RECENT_SIZE = 4;

export class ChordPicker {
  /**
   * @param getCards () => spaced-repetition cards by chord id, for focus order
   * @param now      () => seconds, for focus order
   */
  constructor(random = Math.random, { getCards = () => ({}), now = () => Date.now() / 1000 } = {}) {
    this.random = random;
    this.getCards = getCards;
    this.now = now;
    this.pool = [];
    this.order = 'random';
    this.bag = [];
    this.recent = [];
  }

  configure(pool, order) {
    this.pool = [...pool];
    this.order = order;
    this.bag = [];
  }

  /** Forget which chords were shown last, e.g. at the start of a run. */
  resetRecent() {
    this.recent = [];
  }

  /** @param {string|null} previous the chord that will be on screen just before this one */
  next(previous = null) {
    const { pool } = this;
    if (previous && this.recent[this.recent.length - 1] !== previous) {
      this.recent = [...this.recent, previous].slice(-RECENT_SIZE);
    }
    if (pool.length === 0) return null;
    if (this.order === 'sequential') return pool[(pool.indexOf(previous) + 1) % pool.length];
    if (this.order === 'focus') return pickFocus(pool, this.getCards(), this.recent, this.now(), this.random);
    if (pool.length === 1) return pool[0];

    if (this.bag.length === 0 || (this.bag.length === 1 && this.bag[0] === previous)) {
      this.bag = shuffle([...pool], this.random);
    }
    const top = this.bag.length - 1;
    if (this.bag[top] === previous) {
      const swap = Math.floor(this.random() * top);
      [this.bag[top], this.bag[swap]] = [this.bag[swap], this.bag[top]];
    }
    return this.bag.pop();
  }
}

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
