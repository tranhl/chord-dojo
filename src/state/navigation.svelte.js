/**
 * Which view is on show: 'trainer' (Chords) or 'rhythm', switched from the menu at the top
 * left, or 'tuner', opened and closed by its button at the top right; or by the address
 * (#rhythm, #tuner).
 */
import { live } from './live.svelte.js';
import { rhythm } from './rhythm.svelte.js';
import { trainer } from './trainer.svelte.js';
import { tuner } from './tuner.svelte.js';

/** The views in the menu. */
export const VIEWS = ['trainer', 'rhythm'];

const fromHash = () => (location.hash === '#tuner' ? 'tuner' : location.hash === '#rhythm' ? 'rhythm' : 'trainer');

class Navigation {
  view = $state('trainer');
  /** The menu's view: the one on show, or with the tuner open, the one it goes back to. */
  menuView = $state('trainer');

  /** Shows a view, stopping any run in the one left. */
  show(next, updateHash = true) {
    if (next !== 'trainer' && trainer.running) trainer.stop('Stopped: switched views.');
    if (next !== 'rhythm') rhythm.stop('Stopped: switched views.');
    this.view = next;
    if (next !== 'tuner') this.menuView = next;
    if (updateHash) history.replaceState(null, '', next === 'trainer' ? location.pathname + location.search : `#${next}`);
    if (next === 'tuner') tuner.reset();
    else live.refresh();
  }

  /** Opens the tuner, or closes it back to the view it was opened from. */
  toggleTuner() {
    this.show(this.view === 'tuner' ? this.menuView : 'tuner');
  }

  /** Follows the address: on load, and when it changes. */
  followHash() {
    this.show(fromHash(), false);
  }
}

export const navigation = new Navigation();
