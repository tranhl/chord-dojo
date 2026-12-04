<!--
  The low E and A strings, open to the 12th fret, as the player looks down at the neck: the A
  string above the low E, the dots inlaid at frets 3, 5, 7, 9 and 12 underneath. `marks` puts
  a note on it ({ string, fret, name, kind: 'wrong' | 'right' | 'answer' }); `asked` lights
  the string a note is asked for on. With `map`, every note is named in its place, those in
  `solid` filled.
-->
<script lang="ts">
  import { DOTS, STRINGS, TARGETS, TOP_FRET } from './two-strings.ts';
  import type { Mark, StringId } from './two-strings.types.ts';

  interface Props {
    marks?: Mark[];
    asked?: StringId | null;
    map?: boolean;
    /** The ids of the notes that are solid. */
    solid?: Set<string>;
  }

  let { marks = [], asked = null, map = false, solid = new Set() }: Props = $props();

  const FRETS = Array.from({ length: TOP_FRET + 1 }, (_, n) => n);
  const ROWS: StringId[] = ['A', 'E'];
  const noteAt = (string: StringId, fret: number) => TARGETS.find((t) => t.string === string && t.fret === fret % 12);
  const markAt = (string: StringId, fret: number) => marks.find((m) => m.string === string && m.fret === fret);

  const KIND = { wrong: 'played', right: 'found', answer: 'is' };
  const label = $derived(
    `The low E and A strings, frets 0 to ${TOP_FRET}.` +
      marks.map((m) => ` ${m.name} ${KIND[m.kind]} at fret ${m.fret} on the ${STRINGS[m.string].label} string.`).join(''),
  );
</script>

<div class="fretboard" class:map role="img" aria-label={label}>
  <span></span>
  {#each FRETS as fret (fret)}<span class="fb-fret-no">{fret}</span>{/each}
  {#each ROWS as string (string)}
    <span class="fb-string-name" class:asked={asked === string}>{string}</span>
    {#each FRETS as fret (fret)}
      {@const mark = markAt(string, fret)}
      {@const note = map ? noteAt(string, fret) : null}
      <span class="fb-cell" class:nut={fret === 0} class:asked={asked === string}>
        {#if mark}
          <span class="fb-mark {mark.kind}">{mark.name}</span>
        {:else if note}
          <span class="fb-mark map" class:solid={solid.has(note.id)}>{note.name}</span>
        {/if}
      </span>
    {/each}
  {/each}
  <span></span>
  {#each FRETS as fret (fret)}<span class="fb-dot">{DOTS.includes(fret) ? (fret === TOP_FRET ? '••' : '•') : ''}</span>{/each}
</div>
