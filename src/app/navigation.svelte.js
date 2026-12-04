/**
 * Which view is on show: 'trainer' (Chords), 'rhythm' or 'learn', switched from the menu at
 * the top left, or 'tuner', opened and closed by its button at the top right; or by the
 * address (#rhythm, #learn, #tuner). In Learn, `lesson` is the lesson open
 * (#learn/barre-basics, #learn/two-strings), or null for the path that leads to them.
 */
import { basics, BASICS } from '../learn/lessons/basics/basics.svelte.js';
import { live } from '../trainer/live.svelte.js';
import { rhythm } from '../rhythm/rhythm.svelte.js';
import { trainer } from '../trainer/trainer.svelte.js';
import { tuner } from '../tuner/tuner.svelte.js';
import { twoStrings, TWO_STRINGS } from '../learn/lessons/two-strings/two-strings.svelte.js';

/** The views in the menu. */
export const VIEWS = ['trainer', 'rhythm', 'learn'];
/** The lessons there are. */
export const LESSONS = [BASICS, TWO_STRINGS];

function fromHash() {
  const [view, lesson] = location.hash.slice(1).split('/');
  if (view === 'learn') return { view, lesson: LESSONS.includes(lesson) ? lesson : null };
  return { view: ['tuner', 'rhythm'].includes(view) ? view : 'trainer', lesson: null };
}

const hashOf = (view, lesson) => (view === 'trainer' ? location.pathname + location.search : `#${view}${lesson ? `/${lesson}` : ''}`);

class Navigation {
  view = $state('trainer');
  /** The menu's view: the one on show, or with the tuner open, the one it goes back to. */
  menuView = $state('trainer');
  lesson = $state(null);
  #lessonBefore = null; // the lesson open when the tuner was

  /** Shows a view (and in Learn, a lesson or the path), stopping any run in the one left. */
  show(next, { lesson = null, updateHash = true } = {}) {
    if (next !== 'trainer' && trainer.running) trainer.stop('Stopped: switched views.');
    if (next !== 'rhythm') rhythm.stop('Stopped: switched views.');
    if (next !== 'learn' || lesson !== TWO_STRINGS) twoStrings.stop('Stopped: switched views.');
    // A lesson opened afresh starts from the top; one the tuner was opened over carries on.
    const back = this.view === 'tuner' && this.#lessonBefore === lesson;
    if (next === 'learn' && lesson === BASICS && this.lesson !== lesson && !back) basics.reset();
    this.view = next;
    this.lesson = next === 'learn' ? lesson : null;
    if (next !== 'tuner') this.menuView = next;
    if (updateHash) history.replaceState(null, '', hashOf(next, this.lesson));
    if (next === 'tuner') tuner.reset();
    else live.refresh();
  }

  /** Opens the tuner, or closes it back to the view it was opened from. */
  toggleTuner() {
    if (this.view === 'tuner') this.show(this.menuView, { lesson: this.#lessonBefore });
    else {
      this.#lessonBefore = this.lesson;
      this.show('tuner');
    }
  }

  /** Follows the address: on load, and when it changes. */
  followHash() {
    const { view, lesson } = fromHash();
    this.show(view, { lesson, updateHash: false });
  }
}

export const navigation = new Navigation();
