<!--
  The intro shown on a first visit: what the app does and how, why it needs the microphone
  (asked for only when the player says so, not as the page loads), and which tone their guitar
  has. It can be seen again from Settings.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { INTRO_STEPS, intro } from './intro.svelte.ts';
  import { mic } from '../common/audio/mic.svelte.ts';
  import { settings } from '../settings/settings.svelte.ts';
  import { tone } from '../tone/tone.svelte.ts';
  import Logo from '../common/Logo.svelte';
  import type { IntroStep } from './intro.types.ts';

  let dialog: HTMLDialogElement;
  const steps = $state<Partial<Record<IntroStep, HTMLElement>>>({}); // each step's section
  const step = $derived(INTRO_STEPS[intro.step]);
  const last = INTRO_STEPS.length - 1;

  $effect(() => {
    if (intro.open && !dialog.open) dialog.showModal();
    else if (!intro.open && dialog.open) dialog.close();
  });

  // Each step's heading takes focus, so screen readers start there.
  $effect(() => {
    if (!intro.open) return;
    const name = step;
    tick().then(() => steps[name]?.querySelector('h2')?.focus());
  });

  function onclick(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const choice = event.target.closest<HTMLElement>('[data-tone]')?.dataset.tone;
    if (choice === 'acoustic' || choice === 'clean' || choice === 'distorted') return tone.set(choice);
    const action = event.target.closest<HTMLElement>('[data-action]')?.dataset.action;
    if (action === 'next') intro.go(intro.step + 1);
    else if (action === 'back') intro.go(intro.step - 1);
    else if (action === 'mic') mic.request();
    else if (action === 'skip' || action === 'tuner' || action === 'chords') intro.close(action);
  }

  // Escape skips the rest.
  function oncancel(event: Event) {
    event.preventDefault();
    intro.close('skip');
  }

  const on = $derived(mic.state === 'on');
</script>

<!-- First visit: what the app does, and why it needs the microphone, before the browser asks. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog class="intro" id="intro" aria-labelledby="introTitle" bind:this={dialog} {onclick} {oncancel}>
  <div class="intro-top">
    <ol class="intro-dots" id="introDots" aria-hidden="true">
      {#each INTRO_STEPS as name, i (name)}<li class:done={intro.shown && i <= intro.step}></li>{/each}
    </ol>
    <span class="sr-only" id="introProgress">Step {intro.step + 1} of {INTRO_STEPS.length}</span>
    <button type="button" class="link" data-action="skip" id="introSkip" hidden={intro.step === last}>Skip intro</button>
  </div>

  <section class="intro-step" data-step="welcome" hidden={step !== 'welcome'} bind:this={steps.welcome}>
    <Logo class="intro-art logo" />
    <h2 tabindex="-1">Welcome to Chord Dojo</h2>
    <p class="intro-lead">
      Get faster and cleaner at changing between guitar chords. Chord Dojo listens as you play, checks every string and times every change.
    </p>
    <ul class="intro-views">
      <li><strong>Chords</strong> Play each chord as it comes up, against the clock or at your own pace.</li>
      <li><strong>Rhythm</strong> Strum chord progressions in time with a metronome.</li>
      <li><strong>Learn</strong> Barre chords, one idea at a time, with the app listening along.</li>
      <li><strong>Tuner</strong> Get in tune before you start.</li>
    </ul>
    <div class="intro-actions">
      <button type="button" class="btn primary" data-action="next">Get started</button>
    </div>
  </section>

  <section class="intro-step" data-step="how" hidden={step !== 'how'} bind:this={steps.how}>
    <h2 tabindex="-1">How it works</h2>
    <ol class="intro-how">
      <li><strong>A chord comes up</strong>, with a chart showing where your fingers go.</li>
      <li><strong>Strum it.</strong> The app hears which strings ring, and whether any of them buzz.</li>
      <li>
        <strong>Right, and the next one comes straight up.</strong> If not, it tells you what to fix: a string that isn't sounding, a stray note, a
        buzz.
      </li>
    </ol>
    <p class="hint">Your times and streaks are saved in this browser, so you can watch yourself get faster.</p>
    <div class="intro-actions">
      <button type="button" class="btn ghost" data-action="back">Back</button>
      <button type="button" class="btn primary" data-action="next">Next</button>
    </div>
  </section>

  <section class="intro-step" data-step="mic" hidden={step !== 'mic'} bind:this={steps.mic}>
    <svg class="intro-art mic-art" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="17" y="6" width="14" height="24" rx="7" />
      <path d="M11 22a13 13 0 0 0 26 0M24 35v7M17 42h14" />
    </svg>
    <h2 tabindex="-1">Let it hear you</h2>
    <p class="intro-lead">
      Chord Dojo needs your microphone to hear your guitar. The sound is analysed right here on your device: nothing is recorded, uploaded or kept.
    </p>
    <ul class="intro-tips">
      <li>Your phone's or laptop's built-in mic works well. Keep it near the guitar.</li>
      <li>Bluetooth headsets usually miss the high sounds that reveal fret buzz.</li>
    </ul>
    <div class="intro-mic" id="introMic" aria-live="polite">
      <div data-mic="off" hidden={mic.state !== 'off'}>
        <button type="button" class="btn primary" data-action="mic">Turn on the microphone</button>
        <p class="hint">Your browser will ask for permission.</p>
      </div>
      <div data-mic="pending" hidden={mic.state !== 'pending'}>
        <p><span class="intro-spinner" aria-hidden="true"></span>Waiting for your answer. Look for the prompt from your browser.</p>
      </div>
      <div data-mic="on" hidden={!on}>
        <p class="intro-ok">✓ The microphone is on.</p>
        <div class="meter" aria-hidden="true">
          <div
            class="meter-fill"
            class:open={intro.level?.voiced}
            id="introMeter"
            style:width={intro.level ? `${intro.level.percent}%` : undefined}
          ></div>
        </div>
        <p class="hint" class:intro-ok={intro.heard} id="introHeard">
          {intro.heard ? '✓ Heard you. Sounds good.' : 'Give the guitar a strum to check it hears you.'}
        </p>
      </div>
      <div data-mic="failed" hidden={mic.state !== 'failed'}>
        <p class="error" id="introMicError">{mic.error}</p>
        <button type="button" class="btn" data-action="mic" id="introMicRetry">Try again</button>
      </div>
    </div>
    <div class="intro-actions">
      <button type="button" class="btn ghost" data-action="back">Back</button>
      <button type="button" class="btn" data-action="next" id="introMicLater" hidden={on}>Not now</button>
      <button type="button" class="btn primary" data-action="next" id="introMicNext" hidden={!on}>Next</button>
    </div>
  </section>

  <section class="intro-step" data-step="guitar" hidden={step !== 'guitar'} bind:this={steps.guitar}>
    <h2 tabindex="-1">What are you playing?</h2>
    <div class="intro-choices" role="group" aria-label="Your guitar's sound">
      <button type="button" class="intro-choice" data-tone="acoustic" aria-pressed={settings.tone === 'acoustic' ? 'true' : 'false'}>
        <strong>Acoustic</strong>
        <span>Every string is checked, and chords must ring free of fret buzz.</span>
      </button>
      <button type="button" class="intro-choice" data-tone="clean" aria-pressed={settings.tone === 'clean' ? 'true' : 'false'}>
        <strong>Clean electric</strong>
        <span>The same, on an electric through a clean or lightly crunchy amp.</span>
      </button>
      <button type="button" class="intro-choice" data-tone="distorted" aria-pressed={settings.tone === 'distorted' ? 'true' : 'false'}>
        <strong>Electric with distortion</strong>
        <span
          >Distortion adds notes of its own, so the app hears fewer mistakes and can't check for buzz. Turn the gain down for the most accurate
          judging.</span
        >
      </button>
    </div>
    <p class="hint">You can change this later in Settings.</p>
    <div class="intro-actions">
      <button type="button" class="btn ghost" data-action="back">Back</button>
      <button type="button" class="btn primary" data-action="next">Next</button>
    </div>
  </section>

  <section class="intro-step" data-step="ready" hidden={step !== 'ready'} bind:this={steps.ready}>
    <h2 tabindex="-1">You're all set</h2>
    <p class="intro-lead">
      Tune up first, so the app hears the chords you mean to play. Then pick the chords you want to work on and press Start.
    </p>
    <p class="hint" id="introReadyMic" hidden={on || mic.state === 'pending'}>
      {mic.state === 'failed'
        ? `The app can't hear you yet. ${mic.error}`
        : "The microphone is still off. It'll turn on when you press Start, or from Settings (⚙, top right)."}
    </p>
    <div class="intro-actions">
      <button type="button" class="btn" data-action="tuner">Tune first</button>
      <button type="button" class="btn primary" data-action="chords">Start practising</button>
    </div>
    <p class="hint intro-again">You can see this intro again from Settings.</p>
  </section>
</dialog>
