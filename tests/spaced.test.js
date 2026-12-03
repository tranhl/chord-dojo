import { test, assert, assertEqual, note } from './harness.js';
import { mulberry32 } from './synth.js';
import { ChordPicker } from '../js/picker.js';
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
} from '../js/spaced.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('spaced repetition: intervals grow with each right answer and reset on a miss', () => {
  let card = review(undefined, 'correct', 1000);
  assertEqual(card.interval, FIRST_INTERVAL, 'first success');
  card = review(card, 'correct', 1030);
  assertEqual(card.interval, SECOND_INTERVAL, 'second success');
  card = review(card, 'correct', 1150);
  assert(near(card.interval, SECOND_INTERVAL * card.ease), `third success grows by ease, got ${card.interval}`);
  assert(near(card.ease, START_EASE + 0.15), `ease rises with each success, got ${card.ease}`);
  assertEqual([card.reps, card.seen, card.correct, card.lapses], [3, 3, 3, 0]);
  assertEqual(cardStatus(card), 'solid');

  const missed = review(card, 'wrong', 1500);
  assertEqual([missed.interval, missed.reps, missed.lapses], [LAPSE_INTERVAL, 0, 1]);
  assert(missed.ease < card.ease, 'a miss lowers the ease');
  assertEqual(cardStatus(missed), 'missed');
  assertEqual(review(missed, 'correct', 1600).interval, FIRST_INTERVAL, 'relearning starts over');

  let floor = missed;
  for (let i = 0; i < 30; i++) floor = review(floor, 'wrong', 2000 + i);
  assertEqual(floor.ease, MIN_EASE, 'ease never drops below the floor');
  assertEqual(review(card, 'bogus', 9999), card, 'unknown results change nothing');
});

test('spaced repetition: slow, skipped, buzz and silence count as misses', () => {
  const base = review(undefined, 'correct', 0, 1.2);
  const misses = ['slow', 'skipped', 'buzz', 'silent', 'wrong'].map((result) => review(base, result, 10));
  assertEqual(misses.map((c) => c.reps), [0, 0, 0, 0, 0]);
  const [slow, skipped, buzz, silent] = misses;
  assert(slow.ease > skipped.ease && buzz.ease > silent.ease, 'right-but-slow or buzzing costs less than not playing it');
});

test('spaced repetition: cards keep the average change time', () => {
  let card = review(undefined, 'correct', 0, 1.0);
  card = review(card, 'slow', 10, 4.0);
  card = review(card, 'wrong', 20);
  assertEqual([card.timeSum, card.timeCount], [5, 2]);
  assertEqual(averageTime(card), 2.5);
  assertEqual(averageTime(undefined), null);
});

test('spaced repetition: overdue is time since last attempt over the interval', () => {
  assertEqual(overdue(undefined, 50), 1, 'unscored chords are due now');
  const card = review(undefined, 'correct', 100); // interval 30
  assert(near(overdue(card, 115), 0.5));
  assert(near(overdue(card, 160), 2));
});

test('focus order brings missed chords back far more often, never back to back', () => {
  const random = mulberry32(11);
  const pool = ['C', 'G', 'D', 'Em', 'Am', 'A', 'E', 'Dm'];
  let cards = {};
  let now = 0;
  const recent = [];
  const counts = Object.fromEntries(pool.map((id) => [id, 0]));
  // Warm up: everything played right a few times.
  for (let round = 0; round < 3; round++) {
    for (const id of pool) cards[id] = review(cards[id], 'correct', (now += 4));
  }
  // Then a session where C is always wrong and the rest always right, 4 s per chord.
  for (let i = 0; i < 400; i++) {
    const id = pickFocus(pool, cards, recent, now, random);
    assert(!recent.slice(-2).includes(id), `${id} came back within 2 changes at pick ${i}`);
    counts[id]++;
    recent.push(id);
    cards = { ...cards, [id]: review(cards[id], id === 'C' ? 'wrong' : 'correct', (now += 4)) };
  }
  note(`picks: ${pool.map((id) => `${id} ${counts[id]}`).join(', ')}`);
  const others = pool.filter((id) => id !== 'C').map((id) => counts[id]);
  // The 2-change gap caps C at one pick in three; the slots in between go to the others.
  assert(counts.C > 2.5 * Math.max(...others), 'the missed chord comes up far more than any other');
  assert(counts.C > 100, `the missed chord comes back about every third change (got ${counts.C}/400)`);
  assert(Math.min(...others) > 0, 'chords you have got still come up now and then');
});

test('focus order: small pools and empty pools', () => {
  const random = mulberry32(5);
  assertEqual(pickFocus([], {}, [], 0, random), null);
  assertEqual(pickFocus(['E'], {}, ['E'], 0, random), 'E');
  for (let i = 0; i < 20; i++) assertEqual(pickFocus(['G', 'C'], {}, ['G'], 0, random), 'C');
  for (let i = 0; i < 20; i++) assert(pickFocus(['G', 'C', 'D'], {}, ['D'], 0, random) !== 'D');
});

test('needs-work list puts the latest misses first', () => {
  const cards = {
    C: review(review(undefined, 'correct', 0), 'wrong', 10),
    G: review(undefined, 'correct', 0),
    D: [1, 2, 3, 4].reduce((card, t) => review(card, 'wrong', t), undefined),
  };
  assertEqual(needsWork(['C', 'G', 'D', 'Em'], cards), ['D', 'C']);
  assertEqual(cardStatus(cards.G), 'learning');
  assertEqual(cardStatus(undefined), 'new');
});

test('chord picker in focus order uses the cards and remembers what it showed', () => {
  let cards = {};
  let now = 0;
  const picker = new ChordPicker(mulberry32(2), { getCards: () => cards, now: () => now });
  picker.configure(['C', 'G', 'D', 'Em', 'Am'], 'focus');
  let previous = null;
  const seen = [];
  for (let i = 0; i < 60; i++) {
    const id = picker.next(previous);
    assert(!seen.slice(-2).includes(id), `repeat of ${id} within 2 at ${i}`);
    seen.push(id);
    cards = { ...cards, [id]: review(cards[id], id === 'G' ? 'wrong' : 'correct', (now += 4)) };
    previous = id;
  }
  const g = seen.filter((id) => id === 'G').length;
  assert(g >= 15, `G (always missed) should come up often, got ${g}/60`);
  assertEqual(picker.recent.length, 4, 'keeps a short memory');
});
