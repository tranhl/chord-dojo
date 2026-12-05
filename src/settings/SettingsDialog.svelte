<!--
  The Settings dialog (⚙, top right): the microphone and how it listens (noise gate,
  strictness, tone, how quickly readings follow the sound, buzz detection), what it hears, the
  sound cues' volume, and the intro again.
-->
<script lang="ts">
  import { STRICTNESS, TONES } from '../common/audio/chroma.ts';
  import { RESPONSE } from '../common/audio/response.ts';
  import { chordLabel, chordOf } from '../common/chords/chords.ts';
  import { audio, cue, ensureAudio } from '../common/audio/audio.svelte.ts';
  import { dialogs } from '../app/dialogs.svelte.ts';
  import { intro } from '../intro/intro.svelte.ts';
  import { CONFIDENT_MATCH, live } from '../trainer/live.svelte.ts';
  import { meterPercent, mic } from '../common/audio/mic.svelte.ts';
  import { settings, updateSettings } from './settings.svelte.ts';
  import { tone } from '../tone/tone.svelte.ts';
  import Segmented from '../common/Segmented.svelte';
  import BuzzPanel from './microphone/BuzzPanel.svelte';
  import ChromaBars from './microphone/ChromaBars.svelte';
  import DevicePicker from './microphone/DevicePicker.svelte';
  import MicStatus from './microphone/MicStatus.svelte';
  import StrumDot from './microphone/StrumDot.svelte';
  import type { StrictnessName } from '../common/audio/chroma.types.ts';
  import type { ResponseName } from '../common/audio/response.types.ts';

  const TONE_HINT = {
    clean: 'Acoustic, or electric through a clean amp.',
    distorted:
      "Overdriven electric. Distortion adds notes of its own, so the app hears fewer mistakes, and heavy distortion can make it reject chords you played right. For the most accurate judging, turn the gain down, or give the app your guitar's dry signal (DI) and choose Clean. Buzz detection is off, since distortion sounds like fret buzz.",
  };
  const RESPONSE_HINT = {
    fast: 'Readings change the moment the sound does, so they can flicker as a chord rings.',
    balanced: 'A new reading shows once it has lasted a fifth of a second: steadier, and hardly slower.',
    steady: 'Readings wait for the sound to settle: the steadiest, a little slower to change.',
  };
  const options = <K extends string>(levels: Record<K, { label: string }>) =>
    Object.keys(levels)
      .filter((value): value is K => value in levels)
      .map((value) => ({ value, label: levels[value].label }));

  let dialog: HTMLDialogElement;

  $effect(() => {
    if (dialogs.settings && !dialog.open) dialog.showModal();
    else if (!dialogs.settings && dialog.open) dialog.close();
  });

  const close = () => (dialogs.settings = false);

  function setStrictness(strictness: StrictnessName) {
    updateSettings({ strictness });
    live.refresh();
  }

  const setResponse = (response: ResponseName) => updateSettings({ response });

  // A click on the backdrop (outside the dialog's box) closes it.
  function onclick(event: MouseEvent) {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) close();
  }

  const on = $derived(mic.state === 'on');
  const badge = $derived(on ? (audio.running ? 'Listening' : 'Paused') : mic.state === 'pending' ? 'Asking…' : 'Off');
  const hearing = $derived(
    !live.heard ? '—' : live.heard.score >= CONFIDENT_MATCH ? `${chordLabel(chordOf(live.heard.id))} · ${Math.round(live.heard.score * 100)}% match` : 'not sure',
  );
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog class="modal" id="settingsDialog" aria-labelledby="settingsHeading" bind:this={dialog} onclose={close} {onclick}>
  <div class="modal-head">
    <h2 id="settingsHeading">Settings</h2>
    <button type="button" class="btn icon ghost" id="settingsClose" aria-label="Close settings" onclick={close}>×</button>
  </div>
  <div class="modal-body">
    <section class="modal-section" aria-labelledby="micHeading">
      <div class="card-head">
        <h3 class="sub-head" id="micHeading">Microphone</h3>
        <span class="badge" class:on={on && audio.running} id="micBadge">{badge}</span>
      </div>

      <MicStatus prefix="mic" offNote="The microphone is off. It turns on when you press Start, or with the button below." class="mic-off">
        <p class="hint">
          The trainer listens to check each chord and time each change, and the tuner listens too. Audio is analysed
          in this browser tab and never leaves your device.
        </p>
      </MicStatus>

      <div id="micOn" class="mic-on" hidden={!on}>
        <label class="row">
          <span class="row-label">Input</span>
          <DevicePicker id="micDevice" />
        </label>

        <div class="meter-wrap">
          <div class="meter" title="Input level (guitar range)">
            <div
              class="meter-fill"
              class:open={mic.level?.voiced}
              id="meterFill"
              style:width={mic.level ? `${mic.level.percent}%` : undefined}
            ></div>
            <div class="meter-gate" id="meterGate" style:left="{meterPercent(settings.gateDb)}%"></div>
          </div>
          <StrumDot />
        </div>

        <div class="row">
          <label class="row-label" for="gate">Noise gate</label>
          <input type="range" id="gate" min="-80" max="-20" step="1" value={settings.gateDb} oninput={(e) => mic.setGate(Number(e.currentTarget.value))} />
          <output id="gateValue" for="gate">{settings.gateDb} dB</output>
        </div>
        <button type="button" class="btn small" id="calibrate" disabled={mic.calibrating} onclick={() => mic.calibrate()}
          >{mic.calibrating ? 'Listening to the room…' : 'Calibrate (stay quiet for 2 seconds)'}</button
        >

        <div class="row">
          <span class="row-label" id="strictLabel">Strictness</span>
          <Segmented id="strictSeg" aria-labelledby="strictLabel" options={options(STRICTNESS)} value={settings.strictness} onpick={setStrictness} />
        </div>

        <div class="row">
          <span class="row-label" id="responseLabel">Response</span>
          <Segmented id="responseSeg" aria-labelledby="responseLabel" options={options(RESPONSE)} value={settings.response} onpick={setResponse} />
        </div>
        <p class="hint" id="responseHint">{RESPONSE_HINT[settings.response]} For the live feedback on the Chords view; scoring and the tuner don't change.</p>

        <div class="row">
          <span class="row-label" id="toneLabel">Tone</span>
          <Segmented id="toneSeg" aria-labelledby="toneLabel" options={options(TONES)} value={settings.tone} onpick={(t) => tone.set(t)} />
        </div>
        <p class="hint tone-hint" class:warn={settings.tone === 'distorted'} id="toneHint">{TONE_HINT[settings.tone]}</p>

        <BuzzPanel />

        <ChromaBars />
        <p class="hearing">Hearing <strong id="hearing">{hearing}</strong></p>
        <p class="hint">
          Highlighted notes belong to the chord on screen. The sound cues are pitched above the notes the mic listens
          for, so they're safe to play through speakers.
        </p>
      </div>
    </section>
    <section class="modal-section" aria-labelledby="soundHeading">
      <h3 class="sub-head" id="soundHeading">Sound cues</h3>
      <div class="row">
        <label class="row-label" for="volume">Volume</label>
        <input
          type="range"
          id="volume"
          min="0"
          max="1"
          step="0.05"
          value={settings.volume}
          oninput={(e) => updateSettings({ volume: Number(e.currentTarget.value) })}
          onchange={() => {
            ensureAudio();
            cue('success'); // let the new level be heard
          }}
        />
      </div>
      <p class="hint">The countdown ticks, the sounds for a chord right or missed, and the Rhythm metronome.</p>
    </section>
    <section class="modal-section">
      <button
        type="button"
        class="link"
        id="replayIntro"
        onclick={() => {
          close();
          intro.show();
        }}>Show the intro again</button
      >
    </section>
  </div>
</dialog>
