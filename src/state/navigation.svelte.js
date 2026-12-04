/**
 * Which view is on show: 'trainer' (Chords), 'rhythm' or 'tuner', switched from the menu at
 * the top left or by the address (#rhythm, #tuner).
 */
import { live } from './live.svelte.js';
import { rhythm } from './rhythm.svelte.js';
import { trainer } from './trainer.svelte.js';
import { tuner } from './tuner.svelte.js';

export const VIEWS = ['trainer', 'rhythm', 'tuner'];

const fromHash = () => (location.hash === '#tuner' ? 'tuner' : location.hash === '#rhythm' ? 'rhythm' : 'trainer');

class Navigation {
  view = $state('trainer');

  /** Shows a view, stopping any run in the one left. */
  show(next, updateHash = true) {
    if (next !== 'trainer' && trainer.running) trainer.stop('Stopped: switched views.');
    if (next !== 'rhythm') rhythm.stop('Stopped: switched views.');
    this.view = next;
    if (updateHash) history.replaceState(null, '', next === 'trainer' ? location.pathname + location.search : `#${next}`);
    if (next === 'tuner') tuner.reset();
    else live.refresh();
  }

  /** Follows the address: on load, and when it changes. */
  followHash() {
    this.show(fromHash(), false);
  }
}

export const navigation = new Navigation();
