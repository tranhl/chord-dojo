<!-- The warning shown above the views when the guitar sounds more distorted than the tone setting allows for. -->
<script>
  import { navigation } from '../state/navigation.svelte.js';
  import { tone } from '../state/tone.svelte.js';

  const ALERTS = {
    'clean-distorted': {
      text: 'Your guitar sounds distorted. Distortion adds notes of its own, which the app counts as mistakes on a clean tone.',
      action: 'Switch tone to Distorted',
    },
    heavy: {
      text: "Heavy distortion: the app can't hear every mistake, and may reject chords you played right. If judging seems off, turn the gain down, or give the app your guitar's dry signal and choose a clean tone.",
      action: null,
    },
  };

  const key = $derived(navigation.view === 'tuner' || navigation.view === 'learn' ? null : tone.alert); // no chord to judge distortion by there
  const alert = $derived(key ? ALERTS[key] : null);
</script>

<div class="tone-alert" id="toneAlert" role="status" data-key={key ?? undefined} hidden={!alert}>
  <svg class="tone-alert-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 15 14H1z" /><path d="M8 6v4M8 11.6v.4" /></svg>
  <p id="toneAlertText">{alert?.text ?? ''}</p>
  <button type="button" class="btn small" id="toneAlertAction" hidden={!alert?.action} onclick={() => tone.set('distorted')}
    >{alert?.action ?? ''}</button
  >
  <button type="button" class="btn icon ghost small" id="toneAlertClose" aria-label="Dismiss" onclick={() => tone.dismiss(key)}>×</button>
</div>
