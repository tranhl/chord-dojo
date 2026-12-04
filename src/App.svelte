<!--
  The page: the top bar, the views, Settings and the intro; and what happens page-wide
  (keyboard shortcuts, starting the audio, letting the microphone go while the player is away).
-->
<script>
  import { onMount, untrack } from 'svelte';
  import { TIME_STEP } from './lib/settings.js';
  import { audio, resumeAudio } from './state/audio.svelte.js';
  import { dialogs } from './state/dialogs.svelte.js';
  import { routeFrame } from './state/frames.js';
  import { intro, welcome } from './state/intro.svelte.js';
  import { live } from './state/live.svelte.js';
  import { mic } from './state/mic.svelte.js';
  import { navigation } from './state/navigation.svelte.js';
  import { rhythm } from './state/rhythm.svelte.js';
  import { setShowChart, setTimeLimit } from './state/run-setup.js';
  import { settings } from './state/settings.svelte.js';
  import { trainer } from './state/trainer.svelte.js';
  import { tuner } from './state/tuner.svelte.js';
  import { twoStrings, TWO_STRINGS } from './state/two-strings.svelte.js';
  import IntroDialog from './components/IntroDialog.svelte';
  import ToneAlert from './components/ToneAlert.svelte';
  import TopBar from './components/TopBar.svelte';
  import LearnView from './components/learn/LearnView.svelte';
  import RhythmView from './components/rhythm/RhythmView.svelte';
  import SettingsDialog from './components/settings/SettingsDialog.svelte';
  import TrainerView from './components/trainer/TrainerView.svelte';
  import TunerView from './components/tuner/TunerView.svelte';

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
    mic.pause();
  }

  /** Space starts and stops a run; in the Chords view H shows the chart, ↑/↓ change the time and → skips. */
  function onkeydown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (intro.open) return; // the intro's own buttons only
    const target = event.target;
    const tag = target.tagName;
    const isRange = tag === 'INPUT' && target.type === 'range';
    const typing = tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && !['range', 'checkbox'].includes(target.type));
    if (typing) return;
    const activates = tag === 'BUTTON' || (tag === 'INPUT' && target.type === 'checkbox'); // Space clicks these itself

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
  function onpointerup(event) {
    if (!event.target.closest?.('button, label.switch')) return;
    setTimeout(() => {
      const active = document.activeElement;
      if (document.getElementById('viewMenu').contains(active)) return; // the open view menu keeps focus
      if (active?.tagName === 'BUTTON' || (active?.tagName === 'INPUT' && active.type === 'checkbox')) active.blur();
    }, 0);
  }

  onMount(() => {
    mic.onFrame = routeFrame;
    // Without the microphone nothing can be scored, so a run in progress stops.
    mic.onLost = (message) => {
      if (trainer.running) trainer.stop(message);
      rhythm.stop(message);
      twoStrings.stop(message);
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
