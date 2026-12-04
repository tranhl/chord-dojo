import { assert, expect, test } from 'vitest';
import { mulberry32 } from '../../common/audio/testing/synth.ts';
import { ChordPicker } from '../picker.ts';
import {
  review,
  overdue,
  pickFocus,
  cardStatus,
  needsWork,
  FIRST_INTERVAL,
  SECOND_INTERVAL,
  LAPSE_INTERVAL,
  START_EASE,
  MIN_EASE,
  averageTime,
} from './spaced.ts';
import type { Cards } from './spaced.types.ts';

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;

test('spaced repetition: intervals grow with each right answer and reset on a miss', () => {
  let card = review(undefined, 'correct', 1000);
  expect(card.interval, 'first success').toEqual(FIRST_INTERVAL);
  card = review(card, 'correct', 1030);
  expect(card.interval, 'second success').toEqual(SECOND_INTERVAL);
  card = review(card, 'correct', 1150);
  expect(near(card.interval, SECOND_INTERVAL * card.ease), `third success grows by ease, got ${card.interval}`).toBeTruthy();
  expect(near(card.ease, START_EASE + 0.15), `ease rises with each success, got ${card.ease}`).toBeTruthy();
  expect([card.reps, card.seen, card.correct, card.lapses]).toEqual([3, 3, 3, 0]);
  expect(cardStatus(card)).toEqual('solid');

  const missed = review(card, 'wrong', 1500);
  expect([missed.interval, missed.reps, missed.lapses]).toEqual([LAPSE_INTERVAL, 0, 1]);
  expect(missed.ease < card.ease, 'a miss lowers the ease').toBeTruthy();
  expect(cardStatus(missed)).toEqual('missed');
  expect(review(missed, 'correct', 1600).interval, 'relearning starts over').toEqual(FIRST_INTERVAL);

  let floor = missed;
  for (let i = 0; i < 30; i++) floor = review(floor, 'wrong', 2000 + i);
  expect(floor.ease, 'ease never drops below the floor').toEqual(MIN_EASE);
  expect(review(card, 'bogus', 9999), 'unknown results change nothing').toEqual(card);
});

test('spaced repetition: slow, skipped, buzz and silence count as misses', () => {
  const base = review(undefined, 'correct', 0, 1.2);
  const misses = ['slow', 'skipped', 'buzz', 'silent', 'wrong'].map((result) => review(base, result, 10));
  expect(misses.map((c) => c.reps)).toEqual([0, 0, 0, 0, 0]);
  const [slow, skipped, buzz, silent] = misses;
  expect(slow.ease > skipped.ease && buzz.ease > silent.ease, 'right-but-slow or buzzing costs less than not playing it').toBeTruthy();
});

test('spaced repetition: cards keep the average change time', () => {
  let card = review(undefined, 'correct', 0, 1.0);
  card = review(card, 'slow', 10, 4.0);
  card = review(card, 'wrong', 20);
  expect([card.timeSum, card.timeCount]).toEqual([5, 2]);
  expect(averageTime(card)).toEqual(2.5);
  expect(averageTime(undefined)).toEqual(null);
});

test('spaced repetition: overdue is time since last attempt over the interval', () => {
  expect(overdue(undefined, 50), 'unscored chords are due now').toEqual(1);
  const card = review(undefined, 'correct', 100); // interval 30
  expect(near(overdue(card, 115), 0.5)).toBeTruthy();
  expect(near(overdue(card, 160), 2)).toBeTruthy();
});

test('focus order brings missed chords back far more often, never back to back', () => {
  const random = mulberry32(11);
  const pool = ['C', 'G', 'D', 'Em', 'Am', 'A', 'E', 'Dm'];
  let cards: Cards = {};
  let now = 0;
  const recent: string[] = [];
  const counts = Object.fromEntries(pool.map((id) => [id, 0]));
  // Warm up: everything played right a few times.
  for (let round = 0; round < 3; round++) {
    for (const id of pool) cards[id] = review(cards[id], 'correct', (now += 4));
  }
  // Then a session where C is always wrong and the rest always right, 4 s per chord.
  for (let i = 0; i < 400; i++) {
    const id = pickFocus(pool, cards, recent, now, random);
    assert(id, `nothing picked at pick ${i}`);
    expect(!recent.slice(-2).includes(id), `${id} came back within 2 changes at pick ${i}`).toBeTruthy();
    counts[id]++;
    recent.push(id);
    cards = { ...cards, [id]: review(cards[id], id === 'C' ? 'wrong' : 'correct', (now += 4)) };
  }
  console.info(`picks: ${pool.map((id) => `${id} ${counts[id]}`).join(', ')}`);
  const others = pool.filter((id) => id !== 'C').map((id) => counts[id]);
  // The 2-change gap caps C at one pick in three; the slots in between go to the others.
  expect(counts.C > 2.5 * Math.max(...others), 'the missed chord comes up far more than any other').toBeTruthy();
  expect(counts.C > 100, `the missed chord comes back about every third change (got ${counts.C}/400)`).toBeTruthy();
  expect(Math.min(...others) > 0, 'chords you have got still come up now and then').toBeTruthy();
});

test('focus order: small pools and empty pools', () => {
  const random = mulberry32(5);
  expect(pickFocus([], {}, [], 0, random)).toEqual(null);
  expect(pickFocus(['E'], {}, ['E'], 0, random)).toEqual('E');
  for (let i = 0; i < 20; i++) expect(pickFocus(['G', 'C'], {}, ['G'], 0, random)).toEqual('C');
  for (let i = 0; i < 20; i++) expect(pickFocus(['G', 'C', 'D'], {}, ['D'], 0, random) !== 'D').toBeTruthy();
});

test('needs-work list puts the latest misses first', () => {
  const cards = {
    C: review(review(undefined, 'correct', 0), 'wrong', 10),
    G: review(undefined, 'correct', 0),
    D: [2, 3, 4].reduce((card, t) => review(card, 'wrong', t), review(undefined, 'wrong', 1)),
  };
  expect(needsWork(['C', 'G', 'D', 'Em'], cards)).toEqual(['D', 'C']);
  expect(cardStatus(cards.G)).toEqual('learning');
  expect(cardStatus(undefined)).toEqual('new');
});

test('chord picker in focus order uses the cards and remembers what it showed', () => {
  let cards: Cards = {};
  let now = 0;
  const picker = new ChordPicker(mulberry32(2), { getCards: () => cards, now: () => now });
  picker.configure(['C', 'G', 'D', 'Em', 'Am'], 'focus');
  let previous = null;
  const seen = [];
  for (let i = 0; i < 60; i++) {
    const id = picker.next(previous);
    assert(id, `nothing picked at ${i}`);
    expect(!seen.slice(-2).includes(id), `repeat of ${id} within 2 at ${i}`).toBeTruthy();
    seen.push(id);
    cards = { ...cards, [id]: review(cards[id], id === 'G' ? 'wrong' : 'correct', (now += 4)) };
    previous = id;
  }
  const g = seen.filter((id) => id === 'G').length;
  expect(g >= 15, `G (always missed) should come up often, got ${g}/60`).toBeTruthy();
  expect(picker.recent.length, 'keeps a short memory').toEqual(4);
});
