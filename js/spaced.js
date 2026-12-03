/**
 * Spaced repetition for chords, after SM-2 (the SuperMemo / Anki scheduler), with intervals
 * in seconds so it works within one run as well as across days.
 *
 * Each chord has a card: { ease, interval, reps, last, seen, correct, lapses }.
 *  - Played right: the interval grows. It is 30 s, then 2 min, then the last interval × ease.
 *    Ease starts at 2.5 and creeps up with each success.
 *  - Missed (wrong, too slow, skipped, buzzing in hard mode, or nothing heard): the interval
 *    drops back to 10 s and the ease falls. A chord you keep missing then comes back often and grows slowly
 *    once you get it.
 *
 * Focus order picks chords by how overdue they are relative to their interval, so missed
 * chords return within a few changes and chords you have nailed are rested.
 */

export const FIRST_INTERVAL = 30;
export const SECOND_INTERVAL = 120;
export const LAPSE_INTERVAL = 10;
export const MAX_INTERVAL = 60 * 24 * 3600;
export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_EASE = 3;

const EASE_CHANGE = { correct: 0.05, slow: -0.1, buzz: -0.1, wrong: -0.2, silent: -0.2, skipped: -0.2 };

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

export function newCard() {
  return { ease: START_EASE, interval: 0, reps: 0, last: 0, seen: 0, correct: 0, lapses: 0, timeSum: 0, timeCount: 0 };
}

/**
 * Returns the card after one scored attempt.
 * @param result  'correct' | 'slow' | 'buzz' | 'wrong' | 'silent' | 'skipped'
 * @param now     seconds (wall clock)
 * @param seconds how long the change took, when the chord was played (correct or slow)
 */
export function review(card, result, now, seconds = null) {
  const base = card ?? newCard();
  if (!(result in EASE_CHANGE)) return base;
  const next = {
    ...base,
    seen: base.seen + 1,
    last: now,
    ease: clamp(base.ease + EASE_CHANGE[result], MIN_EASE, MAX_EASE),
  };
  if (Number.isFinite(seconds)) {
    next.timeSum = base.timeSum + seconds;
    next.timeCount = base.timeCount + 1;
  }
  if (result === 'correct') {
    next.correct = base.correct + 1;
    next.reps = base.reps + 1;
    const grown = next.reps === 1 ? FIRST_INTERVAL : next.reps === 2 ? SECOND_INTERVAL : base.interval * next.ease;
    next.interval = Math.min(MAX_INTERVAL, grown);
  } else {
    next.reps = 0;
    next.lapses = base.lapses + 1;
    next.interval = LAPSE_INTERVAL;
  }
  return next;
}

/** How overdue a chord is: 1 = due now, 2 = twice its interval ago. Unscored chords count as due. */
export function overdue(card, now) {
  if (!card || card.seen === 0 || !(card.interval > 0)) return 1;
  return Math.max(0, now - card.last) / card.interval;
}

/** Selection weight: strongly favours overdue chords but never rules a chord out entirely. */
export function focusWeight(card, now) {
  return clamp(overdue(card, now), 0.05, 3) ** 2;
}

/**
 * Picks the next chord for focus practice.
 * @param recent chords shown most recently, oldest first; the last one or two are skipped
 *               so a missed chord comes back after a short gap rather than immediately
 */
export function pickFocus(pool, cards, recent, now, random = Math.random) {
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0];
  const gap = pool.length >= 5 ? 2 : 1;
  const avoid = new Set(recent.slice(-gap));
  const candidates = pool.filter((id) => !avoid.has(id));
  const choices = candidates.length ? candidates : pool;
  const weights = choices.map((id) => focusWeight(cards[id], now));
  let r = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < choices.length; i++) {
    r -= weights[i];
    if (r < 0) return choices[i];
  }
  return choices[choices.length - 1];
}

/** Average change time in seconds, or null if never timed. */
export function averageTime(card) {
  return card && card.timeCount > 0 ? card.timeSum / card.timeCount : null;
}

/** 'new' (never scored), 'missed' (last attempt missed), 'learning' (right 1–2 times running), 'solid' (3+). */
export function cardStatus(card) {
  if (!card || card.seen === 0) return 'new';
  if (card.reps === 0) return 'missed';
  return card.reps >= 3 ? 'solid' : 'learning';
}

/** Chords in the pool that most need work, weakest first. */
export function needsWork(pool, cards, limit = 3) {
  return pool
    .filter((id) => cardStatus(cards[id]) === 'missed' || (cards[id] && cards[id].ease < START_EASE - 0.25))
    .sort((a, b) => {
      const ca = cards[a];
      const cb = cards[b];
      return (ca.reps === 0 ? 0 : 1) - (cb.reps === 0 ? 0 : 1) || ca.ease - cb.ease || cb.lapses - ca.lapses;
    })
    .slice(0, limit);
}
