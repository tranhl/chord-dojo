import { STRING_MIDI, STRING_NAMES } from './chords.ts';
import type { Chord } from './chords.types.ts';
import type { DiagramOptions } from './diagram.types.ts';

const LEFT = 20;
const RIGHT = 100;
const TOP = 30;
const FRET_HEIGHT = 24;
const FRETS_SHOWN = 4;
const STRING_GAP = (RIGHT - LEFT) / 5;
const WIDTH = 120;

const stringX = (string: number) => LEFT + string * STRING_GAP;

function isRoot(chord: Chord, string: number): boolean {
  const fret = chord.frets[string];
  return fret >= 0 && (STRING_MIDI[string] + fret) % 12 === chord.rootPc;
}

/**
 * Returns SVG markup for a chord box. Root notes carry the `root` class so the
 * stylesheet can highlight them. Under the strings go their names, or `labels` in their place
 * (those of the `marked` strings marked); `ghosts` are hollow dots where a finger was.
 */
export function chordDiagramSVG(chord: Chord, { fingers = true, labels = true, marked = [], ghosts = [] }: DiagramOptions = {}): string {
  const fretted = chord.frets.filter((f) => f > 0);
  const highest = Math.max(0, ...fretted);
  const base = highest > FRETS_SHOWN ? Math.min(...fretted) : 1;
  const bottom = TOP + FRETS_SHOWN * FRET_HEIGHT;
  const height = labels ? bottom + 18 : bottom + 6;
  const fretY = (fret: number) => TOP + (fret - base + 0.5) * FRET_HEIGHT;
  const parts: string[] = [];

  for (let i = 0; i <= FRETS_SHOWN; i++) {
    const y = TOP + i * FRET_HEIGHT;
    const nut = i === 0 && base === 1;
    parts.push(
      `<line class="${nut ? 'cd-nut' : 'cd-fret'}" x1="${LEFT - (nut ? 1 : 0)}" y1="${y}" x2="${RIGHT + (nut ? 1 : 0)}" y2="${y}"/>`,
    );
  }
  // The top fret's number, left of a barre that starts on the low E (two digits from fret 10).
  if (base > 1) {
    parts.push(`<text class="cd-base" x="${LEFT - 10}" y="${fretY(base)}">${base}</text>`);
  }
  for (let s = 0; s < 6; s++) {
    parts.push(`<line class="cd-string" x1="${stringX(s)}" y1="${TOP}" x2="${stringX(s)}" y2="${bottom}"/>`);
  }

  chord.frets.forEach((fret, s) => {
    const x = stringX(s);
    const y = TOP - 11;
    if (fret < 0) {
      parts.push(`<path class="cd-mute" d="M${x - 4} ${y - 4}L${x + 4} ${y + 4}M${x + 4} ${y - 4}L${x - 4} ${y + 4}"/>`);
    } else if (fret === 0) {
      parts.push(`<circle class="cd-open${isRoot(chord, s) ? ' root' : ''}" cx="${x}" cy="${y}" r="4.5"/>`);
    }
  });

  for (const { string, fret } of ghosts) {
    parts.push(`<circle class="cd-ghost" cx="${stringX(string)}" cy="${fretY(fret)}" r="6.5"/>`);
  }

  const underBarre = new Set<number>();
  if (chord.barre) {
    const { fret, from, to, finger } = chord.barre;
    for (let s = from; s <= to; s++) if (chord.frets[s] === fret) underBarre.add(s);
    const y = fretY(fret);
    const x1 = stringX(from) - 7.5;
    const x2 = stringX(to) + 7.5;
    parts.push(`<rect class="cd-barre" x="${x1}" y="${y - 7.5}" width="${x2 - x1}" height="15" rx="7.5"/>`);
    if (fingers) parts.push(`<text class="cd-finger" x="${(x1 + x2) / 2}" y="${y}">${finger}</text>`);
  }

  chord.frets.forEach((fret, s) => {
    if (fret <= 0 || underBarre.has(s)) return;
    const x = stringX(s);
    const y = fretY(fret);
    parts.push(`<circle class="cd-dot${isRoot(chord, s) ? ' root' : ''}" cx="${x}" cy="${y}" r="7.5"/>`);
    if (fingers && chord.fingers[s]) parts.push(`<text class="cd-finger" x="${x}" y="${y}">${chord.fingers[s]}</text>`);
  });

  if (labels) {
    (labels === true ? STRING_NAMES : labels).forEach((name, s) => {
      const classes = ['cd-label', labels !== true && isRoot(chord, s) ? 'root' : '', marked.includes(s) ? 'marked' : ''].filter(Boolean).join(' ');
      parts.push(`<text class="${classes}" x="${stringX(s)}" y="${bottom + 13}">${name}</text>`);
    });
  }

  const label = `${chord.name} chord: ${chord.frets.map((f) => (f < 0 ? 'x' : f)).join(' ')}`;
  return `<svg class="chord-diagram" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${label}">${parts.join('')}</svg>`;
}
