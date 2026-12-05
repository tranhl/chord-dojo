import { describe, expect, it } from 'vitest';
import { BOX_NUMBERS, boxIn, degreeOf, fingerFor, G_MAJOR, judge, KEYS, midiAt, noteName, notesOf, OPEN, scaleNames, spanOf, stepUp, upAndDown } from './scale.ts';

const key = (name: string) => KEYS.find((k) => k.name === name) ?? G_MAJOR;

describe('the major scale', () => {
  it('spells each key with one of each letter', () => {
    expect(scaleNames(G_MAJOR).join(' ')).toBe('G A B C D E F♯ G');
    expect(scaleNames(key('F')).join(' ')).toBe('F G A B♭ C D E F');
    expect(scaleNames(key('D♭')).join(' ')).toBe('D♭ E♭ F G♭ A♭ B♭ C D♭');
    for (const k of KEYS) expect(new Set(scaleNames(k).slice(0, 7).map((n) => n[0])).size).toBe(7);
  });

  it('names a note outside the key as the app names notes', () => {
    expect(noteName(61, G_MAJOR)).toBe('C♯');
    expect(degreeOf(61, G_MAJOR)).toBe(0);
    expect(degreeOf(55, G_MAJOR)).toBe(1);
  });

  it('steps up to the next note of the scale', () => {
    expect(stepUp(55, G_MAJOR)).toBe(57); // G to A
    expect(stepUp(59, G_MAJOR)).toBe(60); // B to C
    expect(stepUp(61, G_MAJOR)).toBe(62); // C♯, outside, to D
  });
});

describe('the five boxes', () => {
  it('each run up the scale, 16 or 17 notes in a row with none left out, in every key', () => {
    for (const k of KEYS) {
      for (const number of BOX_NUMBERS) {
        const notes = notesOf(boxIn(number, k));
        expect(notes.length).toBe(number === 4 ? 16 : 17);
        for (const note of notes) expect(degreeOf(note.midi, k), `${k.name} box ${number}`).toBeGreaterThan(0);
        for (let i = 1; i < notes.length; i++) expect(notes[i].midi, `${k.name} box ${number}, note ${i + 1}`).toBe(stepUp(notes[i - 1].midi, k));
      }
    }
  });

  it('sit under one hand: one finger per fret, at most a fret outside it', () => {
    for (const number of BOX_NUMBERS) {
      const box = boxIn(number, G_MAJOR);
      for (const fret of box.frets.flat()) expect(fret - box.index).toBeGreaterThanOrEqual(-1);
      for (const fret of box.frets.flat()) expect(fret - box.index).toBeLessThanOrEqual(4);
    }
    expect(fingerFor(boxIn(1, G_MAJOR), 3)).toBe('middle');
    expect(fingerFor(boxIn(2, G_MAJOR), 4)).toBe('reach');
  });

  it('start between frets 1 and 12 in every key', () => {
    for (const k of KEYS) for (const number of BOX_NUMBERS) expect(spanOf(boxIn(number, k)).lo).toBeGreaterThanOrEqual(1);
    for (const k of KEYS) for (const number of BOX_NUMBERS) expect(spanOf(boxIn(number, k)).lo).toBeLessThanOrEqual(12);
  });

  it('cover every note of G major from fret 2 to fret 15, between them', () => {
    const covered = new Set(BOX_NUMBERS.flatMap((n) => notesOf(boxIn(n, G_MAJOR)).map((p) => `${p.string}:${p.fret}`)));
    for (let string = 0; string < 6; string++) {
      for (let fret = 2; fret <= 15; fret++) {
        if (degreeOf(midiAt({ string, fret }), G_MAJOR)) expect(covered.has(`${string}:${fret}`), `string ${string} fret ${fret}`).toBe(true);
      }
    }
  });

  it('box 1 of G starts on F♯ on the low E string and ends on A on the high e', () => {
    const notes = notesOf(boxIn(1, G_MAJOR));
    expect(notes[0]).toEqual({ string: 0, fret: 2, midi: OPEN[0] + 2 });
    expect(noteName(notes.at(-1)?.midi ?? 0, G_MAJOR)).toBe('A');
    expect(upAndDown(notes)).toHaveLength(33);
  });
});

describe('judge', () => {
  it('says what a wrong note was, and which way to go', () => {
    expect(judge(55, 55, G_MAJOR)).toEqual({ kind: 'right' });
    expect(judge(54, 55, G_MAJOR, 54)).toEqual({ kind: 'again' });
    expect(judge(61, 62, G_MAJOR)).toEqual({ kind: 'wrong', message: "That's C♯: not in G major. One fret low; you want D." });
    expect(judge(64, 62, G_MAJOR)).toEqual({ kind: 'wrong', message: "That's E. Two frets high; you want D." });
    expect(judge(67, 55, G_MAJOR)).toEqual({ kind: 'wrong', message: "That's G, but an octave too high." });
    expect(judge(45, 55, G_MAJOR)).toEqual({ kind: 'wrong', message: "That's A. You want G." });
  });
});
