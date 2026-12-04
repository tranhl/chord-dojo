/** The chord pool's presets: chords to practise, picked with one click. The first is a new player's pool. */
import { CHORDS } from '../../common/chords/chords.ts';

export const PRESETS = [
  { id: 'beginner', label: 'Beginner 8', chords: ['C', 'G', 'D', 'Em', 'Am', 'A', 'E', 'Dm'] },
  { id: 'caged', label: 'CAGED', chords: ['C', 'A', 'G', 'E', 'D'] },
  { id: 'pop', label: 'G · C · D · Em', chords: ['G', 'C', 'D', 'Em'] },
  { id: 'blues', label: '7ths', chords: CHORDS.filter((c) => c.category === 'dom7').map((c) => c.id) },
  { id: 'all', label: 'All', chords: CHORDS.map((c) => c.id) },
];
