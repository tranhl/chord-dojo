import { describe, expect, it } from 'vitest';
import { BUILD, buildStep, handAt, placesOf } from './hand.ts';
import { notesOf, BOXES } from '../scale.ts';

describe('lesson 1, the scale under one hand', () => {
  it('finds every place a note is', () => {
    expect(placesOf(50)).toEqual([
      { string: 0, fret: 10 },
      { string: 1, fret: 5 },
      { string: 2, fret: 0 },
    ]);
  });

  it('builds box 1: its notes, up from the root and then the one below', () => {
    expect(new Set(BUILD.map((n) => n.midi))).toEqual(new Set(notesOf(BOXES[0]).map((n) => n.midi)));
    expect(BUILD).toHaveLength(17);
  });

  it('says where each note is, and crosses a string when the next would be past the pinky', () => {
    expect(buildStep(1).text).toBe('Start on G, the root: low E string, fret 3, under your middle finger.');
    expect(buildStep(2)).toEqual({ text: 'A: low E string, fret 5, under your pinky.', ghost: null });
    expect(buildStep(3)).toEqual({
      text: "B would be fret 7 on the low E string: past your pinky. It's also on the A string at fret 2, under your index finger. Cross over.",
      ghost: { string: 0, fret: 7 },
    });
    expect(buildStep(17).text).toBe('One more, below where you started: F♯ on the low E string, fret 2, under your index finger.');
    for (let step = 2; step < 17; step++) {
      const { ghost } = buildStep(step);
      if (ghost) expect(ghost.fret, `step ${step}`).toBe(7);
    }
  });

  it('finds the boxes where the hand holds the whole scale, and says what is missing elsewhere', () => {
    expect(handAt(2).text).toBe('Box 1: 17 notes, the whole scale from F♯ to A, every one under your four fingers.');
    expect(handAt(5).text).toBe('Box 2: 17 notes, the whole scale from A to C, with 2 notes a stretch away.');
    expect(handAt(9).box).toBe(4);
    const four = handAt(4);
    expect(four.box).toBeNull();
    expect(four.text).toContain('missing in between');
    expect(four.notes.every((n) => n.reach !== 'stretch')).toBe(true);
    expect(handAt(2).notes.filter((n) => n.reach === 'in').map((n) => n.midi)).toEqual(notesOf(BOXES[0]).map((n) => n.midi));
  });
});
