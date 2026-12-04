<!-- The Tuner view: the note heard, how far off it is, and which strings are in tune. -->
<script lang="ts">
  import { STRING_MIDI, STRING_NAMES } from '../common/chords/chords.ts';
  import { A4_MAX, A4_MIN } from '../settings/settings.ts';
  import { midiToHz, noteOf } from './tuner.ts';
  import { audio } from '../common/audio/audio.svelte.ts';
  import { meterPercent, mic } from '../common/audio/mic.svelte.ts';
  import { navigation } from '../app/navigation.svelte.ts';
  import { settings } from '../settings/settings.svelte.ts';
  import { STRING_LABELS, tuner } from './tuner.svelte.ts';
  import DevicePicker from '../settings/microphone/DevicePicker.svelte';
  import MicStatus from '../settings/microphone/MicStatus.svelte';
  import type { Heard, Reading } from './tuner.types.ts';

  const noteLabel = (midi: number) => {
    const note = noteOf(midiToHz(midi));
    return `${note.name}${note.octave}`;
  };
  const STRINGS = [
    { index: null, name: 'Auto', note: 'nearest', label: 'Auto: tune whichever string is played' },
    ...STRING_MIDI.map((midi, i) => ({ index: i, name: STRING_NAMES[i], note: noteLabel(midi), label: `${STRING_LABELS[i]} string, ${noteLabel(midi)}` })),
  ];
  const TICKS = Array.from({ length: 21 }, (_, i) => i * 5 - 50);

  const shown = $derived(tuner.reading !== null); // the view has been shown
  const reading = $derived<Reading>(tuner.reading ?? { heard: false, target: null, tuned: new Set() });
  // Nothing heard: show the string that is wanted, if one was chosen.
  const wanted = $derived(
    reading.heard || reading.target === null ? null : { midi: STRING_MIDI[reading.target], note: noteOf(midiToHz(STRING_MIDI[reading.target], settings.a4), settings.a4) },
  );
  const note = $derived(reading.heard ? reading.note : wanted?.note);
  const hz = $derived(reading.heard ? reading.hz : wanted ? midiToHz(wanted.midi, settings.a4) : null);

  function advice({ cents, inTune, target }: Heard) {
    if (inTune) return `✓ In tune (${STRING_LABELS[target]} string)`;
    const off = Math.abs(cents);
    const amount = off >= 100 ? `${(off / 100).toFixed(1)} semitones` : `${Math.round(off)} ¢`;
    return cents < 0
      ? `${amount} low: tighten the ${STRING_LABELS[target]} string`
      : `${amount} high: loosen the ${STRING_LABELS[target]} string`;
  }

  const readout = $derived.by(() => {
    if (reading.heard) return advice(reading);
    if (!mic.active || mic.state !== 'on') return '';
    if (!audio.running) return 'Click anywhere to start listening.';
    return reading.target === null ? 'Play one string and let it ring.' : `Play the ${STRING_LABELS[reading.target]} string.`;
  });

  const badge = $derived(mic.state === 'on' ? (audio.running ? 'Listening' : 'Paused') : mic.state === 'pending' ? 'Asking…' : 'Off');
</script>

<main class="tuner-view" id="tunerView" aria-label="Tuner" hidden={navigation.view !== 'tuner'}>
  <section class="card tuner" class:idle={!reading.heard} class:in-tune={reading.heard && reading.inTune} id="tuner" aria-label="Tuner">
    <div class="tuner-top">
      <span class="tuner-tuning">Standard tuning</span>
      <span class="badge" class:on={mic.state === 'on' && audio.running} id="tunerBadge">{badge}</span>
    </div>

    <div class="tuner-note" aria-hidden="true">
      <span class="tuner-name" class:empty={shown && !note} id="tunerName">{note ? note.name : '–'}</span><span class="tuner-octave" id="tunerOctave"
        >{note ? note.octave : ''}</span
      >
    </div>
    <p class="tuner-hz" id="tunerHz">{hz === null ? ' ' : `${hz.toFixed(1)} Hz`}</p>

    <div class="gauge" aria-hidden="true">
      <div class="gauge-zone"></div>
      <div class="gauge-ticks" id="gaugeTicks">
        {#each TICKS as cents (cents)}
          <span class="tick" class:major={cents % 25 === 0} style:left="{cents + 50}%"></span>
        {/each}
      </div>
      <div
        class="gauge-needle"
        class:pinned={reading.heard && Math.abs(reading.cents) > 50}
        id="tunerNeedle"
        style:--pos={!shown ? undefined : reading.heard ? (Math.min(50, Math.max(-50, reading.cents)) / 100 + 0.5).toFixed(4) : '0.5'}
      >
        <span></span>
      </div>
    </div>
    <div class="gauge-scale" aria-hidden="true">
      <span>♭ −50</span><span>−25</span><span>0</span><span>+25</span><span>+50 ♯</span>
    </div>

    <p class="tuner-readout" id="tunerReadout">{readout}</p>
    <MicStatus prefix="tunerMic" offNote="The tuner needs the microphone to hear your strings." class="tuner-mic" />

    <div class="strings" id="tunerStrings" role="group" aria-label="String to tune">
      {#each STRINGS as string (string.index)}
        {@const tuned = string.index !== null && reading.tuned.has(string.index)}
        <button
          type="button"
          class={string.index === null ? 'string auto' : 'string'}
          class:target={string.index !== null && reading.heard && reading.target === string.index}
          class:tuned
          aria-label={tuned ? `${string.label}, in tune` : string.label}
          aria-pressed={tuner.locked === string.index ? 'true' : 'false'}
          onclick={() => tuner.lock(string.index)}
        >
          <span class="string-name">{string.name}</span><span class="string-note">{string.note}</span>
        </button>
      {/each}
    </div>
    <p class="sr-only" id="tunerAnnounce" aria-live="polite">{tuner.announce}</p>
  </section>

  <section class="card tuner-settings" aria-label="Tuner settings">
    <div class="row">
      <span class="row-label" id="a4Label">Reference</span>
      <div class="stepper" role="group" aria-labelledby="a4Label">
        <button type="button" class="btn icon" id="a4Down" aria-label="Lower reference pitch" disabled={settings.a4 <= A4_MIN} onclick={() => tuner.setA4(settings.a4 - 1)}
          >−</button
        >
        <output id="a4Value" aria-live="polite">A4 = {settings.a4} Hz</output>
        <button type="button" class="btn icon" id="a4Up" aria-label="Raise reference pitch" disabled={settings.a4 >= A4_MAX} onclick={() => tuner.setA4(settings.a4 + 1)}
          >+</button
        >
      </div>
    </div>
    <div id="tunerMicOn" class="tuner-mic-on" hidden={mic.state !== 'on'}>
      <label class="row">
        <span class="row-label">Input</span>
        <DevicePicker id="tunerDevice" />
      </label>
      <div class="row">
        <span class="row-label">Level</span>
        <div class="meter" title="Input level. Below the line counts as silence.">
          <div class="meter-fill" class:open={tuner.level?.loud} id="tunerMeterFill" style:width={tuner.level ? `${tuner.level.percent}%` : undefined}></div>
          <div class="meter-gate" id="tunerMeterGate" style:left="{meterPercent(settings.gateDb)}%"></div>
        </div>
      </div>
    </div>
    <p class="hint">
      Play one string at a time and let it ring. The tuner picks the nearest string; choose one yourself to tune a
      string that is far off. The noise gate is in Settings (⚙, top right).
    </p>
  </section>
</main>
