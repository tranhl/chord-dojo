<!-- What the microphone hears right now, in words under the chord: "✓ Sounds right", "Almost: mute the low E string". -->
<script>
  import { describeNotes, describeStrings } from '../../common/audio/chroma.js';
  import { CHORD_MAP } from '../../common/chords/chords.js';
  import { live } from '../live.svelte.js';
  import { mic } from '../../common/audio/mic.svelte.js';

  function message({ verdict, strings, notes }, heard) {
    const name = heard ? CHORD_MAP.get(heard.id).name : '';
    switch (verdict) {
      case 'none':
        return '';
      case 'paused':
        return 'Click anywhere to start listening';
      case 'test':
        return 'Strum to test the microphone';
      case 'listening':
        return 'Listening…';
      case 'heard':
      case 'other':
        return `Sounds like ${name}`;
      case 'buzz':
        return '≈ Buzzing: press right behind the fret';
      case 'right':
        return '✓ Sounds right';
      case 'missing':
        return `Almost: ${describeStrings(strings)} ${strings.length > 1 ? "aren't" : "isn't"} sounding`;
      case 'extra':
        return `Almost: mute ${describeStrings(strings)}`;
      case 'stray':
        return `Almost: ${describeNotes(notes)} ${new Set(notes.map((m) => m % 12)).size > 1 ? 'are' : 'is'} ringing`;
      default:
        return 'Not clear: let every string ring';
    }
  }
</script>

<div class="live {live.reading.kind}" id="live" hidden={mic.state !== 'on'}>{message(live.reading, live.heard)}</div>
