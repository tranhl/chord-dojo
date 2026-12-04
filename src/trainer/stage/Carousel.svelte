<!--
  The chord carousel on the stage: the chord to play in the middle, the next one faded to its
  right. When a chord is played in time the carousel turns. The slides are moved by hand, since
  each move is measured from where the slides are.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { CHORD_MAP, positionText } from '../../common/chords/chords.ts';
  import { chordDiagramSVG } from '../../common/chords/diagram.ts';
  import { settings } from '../../settings/settings.svelte.ts';
  import { trainer } from '../trainer.svelte.ts';

  const SLIDE_MS = 320; // carousel move

  let carousel: HTMLDivElement;
  const slides: { current: HTMLDivElement | null; next: HTMLDivElement | null } = { current: null, next: null }; // slide elements

  function nameMarkup(name: string) {
    const match = /^([A-G][♯♭]?(?:m(?!aj))?)(.*)$/.exec(name);
    if (!match || !match[2]) return name;
    return `${match[1]}<span class="q">${match[2]}</span>`;
  }

  function makeSlide(id: string | null) {
    const chord = id ? CHORD_MAP.get(id) : null;
    const slide = document.createElement('div');
    slide.className = 'slide';
    slide.dataset.id = id ?? '';
    // A barre chord says where it is played: the open chord of the same name doesn't count.
    slide.innerHTML =
      `<div class="chord-name">${chord ? nameMarkup(chord.name) : '—'}</div>` +
      (chord?.position ? `<div class="chord-position">${positionText(chord.position)}</div>` : '') +
      `<div class="chord-chart">${chord ? chordDiagramSVG(chord) : ''}</div>`;
    carousel.append(slide);
    return slide;
  }

  function place(slide: HTMLElement, pos: 'current' | 'next' | 'enter' | 'gone' | 'fade') {
    slide.dataset.pos = pos;
    slide.setAttribute('aria-hidden', String(pos !== 'current'));
  }

  function setX(slide: HTMLElement, x: number) {
    slide.style.setProperty('--x', `${x.toFixed(1)}px`);
  }

  function metrics() {
    const style = getComputedStyle(carousel);
    const num = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
    return { width: carousel.clientWidth, scale: num('--peek-scale'), gap: num('--slide-gap'), edge: num('--slide-edge') };
  }

  /**
   * Horizontal positions, in px from the middle, for a chord and the one after it. The chord is
   * centred unless that would leave less than about half of the next one in view (narrow
   * screens); then both shift left, but never into the faded edge.
   */
  function slotsFor(current: HTMLElement | null, next: HTMLElement | null) {
    const { width, scale, gap, edge } = metrics();
    const cw = current ? current.offsetWidth : 0;
    const nw = next ? next.offsetWidth * scale : 0;
    const shift = next ? Math.max(edge + cw / 2 - width / 2, Math.min(0, width / 2 - edge - cw / 2 - gap - 0.45 * nw)) : 0;
    const nextX = shift + cw / 2 + gap + nw / 2;
    return {
      current: shift,
      next: nextX,
      beyond: nextX + nw + gap, // one slot further right, where a new chord comes in from
      before: (slide: HTMLElement) => shift - cw / 2 - gap - (slide.offsetWidth * scale) / 2,
    };
  }

  function layout() {
    const slots = slotsFor(slides.current, slides.next);
    if (slides.current) setX(slides.current, slots.current);
    if (slides.next) setX(slides.next, slots.next);
    return slots;
  }

  /** Animates a slide out ('gone' = off to the left, 'fade' = where it is) and then removes it. */
  function retire(slide: HTMLElement | null, pos: 'gone' | 'fade') {
    if (!slide) return;
    place(slide, pos);
    setTimeout(() => slide.remove(), SLIDE_MS + 100);
  }

  /** Puts a chord in the middle. With `advance`, the current chord leaves to the left and the next one slides into its place. */
  function showChord(id: string | null, advance: boolean) {
    const old = slides.current;
    const key = id ?? '';
    const waiting = slides.next?.dataset.id === key ? slides.next : null;

    if (advance && old && (waiting || old.dataset.id !== key)) {
      let incoming = waiting;
      if (!incoming) {
        // No next chord on show: bring this one in, unseen, from where it would have waited.
        retire(slides.next, 'fade');
        incoming = makeSlide(id);
        incoming.classList.add('ghost');
        place(incoming, 'next');
        setX(incoming, slotsFor(old, incoming).next);
        void incoming.offsetWidth; // commit the start position so the move animates
        incoming.classList.remove('ghost');
      }
      slides.next = null;
      slides.current = incoming;
      place(incoming, 'current');
      const slots = layout();
      setX(old, slots.before(old));
      retire(old, 'gone');
    } else if (!old || old.dataset.id !== key) {
      old?.remove();
      slides.current = makeSlide(id);
      place(slides.current, 'current');
      layout();
    }
  }

  /** Shows the chord after this one (or none), faded, in the slot to the right. */
  function showNext(id: string | null) {
    if (slides.next && slides.next.dataset.id === id) return;
    retire(slides.next, 'fade');
    slides.next = null;
    if (id) {
      const slide = makeSlide(id);
      place(slide, 'enter');
      setX(slide, slotsFor(slides.current, slide).beyond);
      void slide.offsetWidth; // commit the start position so the move animates
      slides.next = slide;
      place(slide, 'next');
    }
    layout();
  }

  $effect(() => {
    const { id, advance } = trainer.shown;
    untrack(() => showChord(id, advance));
  });

  const next = $derived(trainer.upcomingId && settings.showNext ? trainer.upcomingId : null);
  $effect(() => {
    const id = next;
    untrack(() => showNext(id));
  });

  // Hiding the chart changes the slides' size.
  $effect(() => {
    void settings.showChart;
    untrack(layout);
  });

  onMount(() => {
    const observer = new ResizeObserver(() => layout());
    observer.observe(carousel);
    document.fonts?.ready.then(() => layout());
    return () => observer.disconnect();
  });
</script>

<div class="carousel" id="carousel" bind:this={carousel}></div>
