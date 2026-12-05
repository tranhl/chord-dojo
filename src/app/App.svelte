<!--
  The page: the top bar, the views, Settings and the intro; and what happens page-wide
  (keyboard shortcuts, starting the audio, letting the microphone go while the player is away).
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { TIME_STEP } from '../settings/settings.ts';
  import { audio, resumeAudio } from '../common/audio/audio.svelte.ts';
  import { dialogs } from './dialogs.svelte.ts';
  import { routeFrame } from './frames.ts';
  import { intro, welcome } from '../intro/intro.svelte.ts';
  import { live } from '../trainer/live.svelte.ts';
  import { mic } from '../common/audio/mic.svelte.ts';
  import { navigation } from './navigation.svelte.ts';
  import { rhythm } from '../rhythm/rhythm.svelte.ts';
  import { setShowChart, setTimeLimit } from '../trainer/setup/run-setup.ts';
  import { settings } from '../settings/settings.svelte.ts';
  import { trainer } from '../trainer/trainer.svelte.ts';
  import { tuner } from '../tuner/tuner.svelte.ts';
  import { findIt, FIND_IT } from '../learn/lessons/find-it/find-it.svelte.ts';
  import { twoStrings, TWO_STRINGS } from '../learn/lessons/two-strings/two-strings.svelte.ts';
  import IntroDialog from '../intro/IntroDialog.svelte';
  import ToneAlert from '../tone/ToneAlert.svelte';
  import TopBar from './TopBar.svelte';
  import LearnView from '../learn/LearnView.svelte';
  import RhythmView from '../rhythm/RhythmView.svelte';
  import SettingsDialog from '../settings/SettingsDialog.svelte';
  import TrainerView from '../trainer/TrainerView.svelte';
  import TunerView from '../tuner/TunerView.svelte';

  // Whatever shows the microphone's state follows it (and whether the audio has started).
  $effect(() => {
    void mic.state;
    void audio.running;
    untrack(() => {
      if (!mic.active) live.clear();
      live.refresh();
      if (navigation.view === 'tuner') tuner.reset();
      trainer.refreshNotice();
      intro.micChanged();
    });
  });

  // The stylesheets lay out the page per view.
  $effect(() => {
    document.body.dataset.view = navigation.view;
  });

  // The chord on screen, and the run's phase, change what the live readout says.
  $effect(() => {
    void trainer.chordId;
    void trainer.attempt;
    untrack(() => live.refresh());
  });

  /**
   * The player went elsewhere (another window or app, another tab, the screen locked): stop,
   * and let the microphone go, so it isn't held (or its indicator lit) while they're away.
   */
  function leavePage() {
    const message = 'Stopped: the app was in the background.';
    if (trainer.running) trainer.stop(message);
    rhythm.stop(message);
    twoStrings.stop(message);
    findIt.stop(message);
    mic.pause();
  }

  /** Space starts and stops a run; in the Chords view H shows the chart, ↑/↓ change the time and → skips; in Find it H gives a hint. */
  function onkeydown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (intro.open) return; // the intro's own buttons only
    const target = event.target;
    const tag = target instanceof Element ? target.tagName : undefined;
    const input = target instanceof HTMLInputElement ? target : null;
    const isRange = input?.type === 'range';
    const typing = tag === 'SELECT' || tag === 'TEXTAREA' || (input !== null && !['range', 'checkbox'].includes(input.type));
    if (typing) return;
    const activates = tag === 'BUTTON' || input?.type === 'checkbox'; // Space clicks these itself

    if (navigation.view === 'rhythm' && event.code === 'Space' && !dialogs.settings) {
      if (activates) return;
      event.preventDefault();
      rhythm.toggle();
      return;
    }
    if (navigation.view === 'learn' && navigation.lesson === TWO_STRINGS && event.code === 'Space' && !dialogs.settings) {
      if (activates) return;
      event.preventDefault();
      twoStrings.toggle();
      return;
    }
    if (navigation.view === 'learn' && navigation.lesson === FIND_IT && !dialogs.settings) {
      if (event.code === 'Space' && !activates) {
        event.preventDefault();
        findIt.toggle();
      } else if (event.key === 'h' || event.key === 'H') findIt.hint();
      return;
    }
    if (navigation.view !== 'trainer' || dialogs.settings) return; // the shortcuts below belong to the trainer

    if (event.code === 'Space') {
      if (activates) return;
      event.preventDefault();
      trainer.toggle();
    } else if (event.key === 'h' || event.key === 'H') {
      setShowChart(!settings.showChart);
    } else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !isRange && settings.mode === 'challenge') {
      event.preventDefault();
      const step = event.shiftKey ? 2 * TIME_STEP : TIME_STEP;
      setTimeLimit(settings.timeLimit + (event.key === 'ArrowUp' ? step : -step));
    } else if (event.key === 'ArrowRight' && !isRange) {
      event.preventDefault();
      trainer.skip();
    }
  }

  // After a mouse click, drop focus from buttons and switches so Space keeps meaning start/stop.
  function onpointerup(event: PointerEvent) {
    if (!(event.target instanceof Element && event.target.closest('button, label.switch'))) return;
    setTimeout(() => {
      const active = document.activeElement;
      if (document.getElementById('viewMenu')?.contains(active)) return; // the open view menu keeps focus
      if (active instanceof HTMLButtonElement || (active instanceof HTMLInputElement && active.type === 'checkbox')) active.blur();
    }, 0);
  }

  onMount(() => {
    mic.onFrame = routeFrame;
    // Without the microphone nothing can be scored, so a run in progress stops.
    mic.onLost = (message) => {
      if (trainer.running) trainer.stop(message);
      rhythm.stop(message);
      twoStrings.stop(message);
      findIt.stop(message);
    };
    intro.onFinish = (how) => {
      if (how === 'tuner') navigation.show('tuner');
      else if (how === 'chords') navigation.show('trainer');
    };
    navigation.followHash();

    // The countdown, and the clock for the chord being played.
    let frame = requestAnimationFrame(function loop() {
      frame = requestAnimationFrame(loop);
      trainer.tick();
      twoStrings.tick();
      findIt.tick();
    });
    welcome();
    return () => cancelAnimationFrame(frame);
  });
</script>

<!-- Browsers keep audio paused until the page is first clicked or a key is pressed: start it then. -->
<svelte:document
  onpointerdowncapture={resumeAudio}
  onkeydowncapture={resumeAudio}
  ontouchstartcapture={resumeAudio}
  {onkeydown}
  {onpointerup}
  onvisibilitychange={() => (document.hidden ? leavePage() : mic.resume())}
/>
<!-- Another tab, another app or the screen locked hides the page; another window only takes focus. -->
<svelte:window onblur={leavePage} onfocus={() => mic.resume()} onhashchange={() => navigation.followHash()} />

<TopBar onOpenSettings={() => (dialogs.settings = true)} />
<ToneAlert />
<TrainerView />
<RhythmView />
<LearnView />
<TunerView />
<SettingsDialog />
<IntroDialog />
