/**
 * Which view is on show: 'trainer' (Chords), 'rhythm' or 'learn', switched from the menu at
 * the top left, or 'tuner', opened and closed by its button at the top right; or by the
 * address (#rhythm, #learn, #tuner). In Learn, `lesson` is the lesson open
 * (#learn/barre-basics, #learn/two-strings, …), or null for the path that leads to them.
 */
import { basics, BASICS } from '../learn/lessons/basics/basics.svelte.ts';
import { findIt, FIND_IT } from '../learn/lessons/find-it/find-it.svelte.ts';
import { live } from '../trainer/live.svelte.ts';
import { rhythm } from '../rhythm/rhythm.svelte.ts';
import { trainer } from '../trainer/trainer.svelte.ts';
import { tuner } from '../tuner/tuner.svelte.ts';
import { twoShapes, TWO_SHAPES } from '../learn/lessons/two-shapes/two-shapes.svelte.ts';
import { twoStrings, TWO_STRINGS } from '../learn/lessons/two-strings/two-strings.svelte.ts';
import type { LessonId } from '../learn/learn.types.ts';
import type { MenuView, ShowOptions, View } from './navigation.types.ts';

/** The views in the menu. */
export const VIEWS: readonly MenuView[] = ['trainer', 'rhythm', 'learn'];
/** The lessons there are. */
export const LESSONS: readonly LessonId[] = [BASICS, TWO_STRINGS, TWO_SHAPES, FIND_IT];

const isLesson = (id: string | undefined): id is LessonId => LESSONS.some((lesson) => lesson === id);

function fromHash(): { view: View; lesson: LessonId | null } {
  const [view, lesson] = location.hash.slice(1).split('/');
  if (view === 'learn') return { view, lesson: isLesson(lesson) ? lesson : null };
  return { view: view === 'tuner' || view === 'rhythm' ? view : 'trainer', lesson: null };
}

const hashOf = (view: View, lesson: LessonId | null) => (view === 'trainer' ? location.pathname + location.search : `#${view}${lesson ? `/${lesson}` : ''}`);

class Navigation {
  view = $state<View>('trainer');
  /** The menu's view: the one on show, or with the tuner open, the one it goes back to. */
  menuView = $state<MenuView>('trainer');
  lesson = $state<LessonId | null>(null);
  #lessonBefore: LessonId | null = null; // the lesson open when the tuner was

  /** Shows a view (and in Learn, a lesson or the path), stopping any run in the one left. */
  show(next: View, { lesson = null, updateHash = true }: ShowOptions = {}) {
    if (next !== 'trainer' && trainer.running) trainer.stop('Stopped: switched views.');
    if (next !== 'rhythm') rhythm.stop('Stopped: switched views.');
    if (next !== 'learn' || lesson !== TWO_STRINGS) twoStrings.stop('Stopped: switched views.');
    if (next !== 'learn' || lesson !== FIND_IT) findIt.stop('Stopped: switched views.');
    // A lesson opened afresh starts from the top; one the tuner was opened over carries on.
    const back = this.view === 'tuner' && this.#lessonBefore === lesson;
    if (next === 'learn' && this.lesson !== lesson && !back) {
      if (lesson === BASICS) basics.reset();
      else if (lesson === TWO_SHAPES) twoShapes.reset();
    }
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
