<!-- The top bar: the app's name, the menu that switches views, the keys, and the Tuner and Settings buttons. -->
<script lang="ts">
  import { flushSync } from 'svelte';
  import { VIEWS, navigation } from './navigation.svelte.ts';
  import { BASICS } from '../learn/lessons/basics/basics.svelte.ts';
  import { FIND_IT } from '../learn/lessons/find-it/find-it.svelte.ts';
  import { TWO_SHAPES } from '../learn/lessons/two-shapes/two-shapes.svelte.ts';
  import { TWO_STRINGS } from '../learn/lessons/two-strings/two-strings.svelte.ts';
  import { mic } from '../common/audio/mic.svelte.ts';
  import Logo from '../common/Logo.svelte';
  import type { LessonId } from '../learn/learn.types.ts';
  import type { MenuView } from './navigation.types.ts';

  interface Props {
    onOpenSettings: () => void;
  }

  let { onOpenSettings }: Props = $props();

  const ITEMS = {
    trainer: { id: 'tabTrainer', name: 'Chords' },
    rhythm: { id: 'tabRhythm', name: 'Rhythm' },
    learn: { id: 'tabLearn', name: 'Learn' },
  };

  let open = $state(false);
  let wrap: HTMLElement;
  let button: HTMLButtonElement;
  const items = $state<Partial<Record<MenuView, HTMLButtonElement>>>({}); // each view's menu item

  function openMenu(focus: MenuView = navigation.menuView) {
    flushSync(() => (open = true)); // the menu shows before focus moves into it
    items[focus]?.focus();
  }

  function closeMenu(refocus = true) {
    if (!open) return;
    open = false;
    if (refocus) button.focus();
  }

  function pick(view: MenuView) {
    closeMenu();
    // From the tuner, even the menu's own view; from a lesson, Learn goes back to the path.
    if (view !== navigation.view || navigation.lesson) navigation.show(view);
  }

  function onButtonKey(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    event.stopPropagation(); // not the trainer's time keys
    openMenu(event.key === 'ArrowUp' ? VIEWS.at(-1) : navigation.menuView);
  }

  function onMenuKey(event: KeyboardEvent) {
    event.stopPropagation(); // the views' own shortcuts don't apply in the menu
    if (event.key === 'Tab') return closeMenu(); // and focus moves on from the button
    if (event.key === 'Escape') {
      event.preventDefault();
      return closeMenu();
    }
    const list = VIEWS.map((view) => items[view]);
    const at = list.findIndex((item) => item === document.activeElement);
    const moves: Partial<Record<string, number>> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 };
    const to = moves[event.key];
    if (to === undefined) return; // Enter and Space click the item
    event.preventDefault();
    list[(to + list.length) % list.length]?.focus();
  }

  const failed = $derived(mic.state === 'failed');
  const tuning = $derived(navigation.view === 'tuner');
  // In a lesson, the way back to the Learn path stands where the Chords view's keys do.
  const LESSON_NAMES: Record<LessonId, string> = {
    [BASICS]: '0 How they work',
    [TWO_STRINGS]: '1 Notes on two strings',
    [TWO_SHAPES]: '2 The two shapes',
    [FIND_IT]: '3 Find it',
  };
  const lesson = $derived(navigation.view === 'learn' && navigation.lesson ? LESSON_NAMES[navigation.lesson] : null);
</script>

<svelte:document
  onpointerdown={(event) => {
    if (!(event.target instanceof Node && wrap.contains(event.target))) closeMenu(false);
  }}
/>

<header class="topbar">
  <div class="brand">
    <Logo class="logo" />
    <span>Chord Dojo</span>
  </div>
  <nav class="view-menu" id="viewMenuWrap" aria-label="View" bind:this={wrap}>
    <button
      type="button"
      class="view-btn"
      id="viewBtn"
      aria-haspopup="menu"
      aria-expanded={open ? 'true' : 'false'}
      aria-controls="viewMenu"
      bind:this={button}
      onclick={() => (open ? closeMenu() : openMenu())}
      onkeydown={onButtonKey}
    >
      <span id="viewName">{ITEMS[navigation.menuView].name}</span>
      <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
    </button>
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div
      class="view-list"
      id="viewMenu"
      role="menu"
      aria-labelledby="viewBtn"
      hidden={!open}
      onkeydown={onMenuKey}
      onfocusout={(event) => {
        if (!(event.relatedTarget instanceof Node && wrap.contains(event.relatedTarget))) closeMenu(false);
      }}
    >
      {#each VIEWS as view (view)}
        <button
          type="button"
          role="menuitemradio"
          id={ITEMS[view].id}
          data-view={view}
          aria-checked={navigation.menuView === view ? 'true' : 'false'}
          tabindex="-1"
          bind:this={items[view]}
          onclick={() => pick(view)}
        >
          <span class="view-item-name">{ITEMS[view].name}</span>
        </button>
      {/each}
    </div>
  </nav>
  {#if lesson}
    <a class="crumb" id="lessonCrumb" href="#learn">Barre chords <span aria-hidden="true">/</span> {lesson}</a>
  {:else}
    <p class="keys">
      <kbd>Space</kbd> start / stop <span class="sep"></span> <kbd>H</kbd> chart <span class="sep"></span>
      <kbd>↑</kbd><kbd>↓</kbd> time <span class="sep"></span> <kbd>→</kbd> skip (practice)
    </p>
  {/if}
  <div class="top-actions">
    <button
      type="button"
      class="btn icon ghost tuner-btn"
      id="tunerBtn"
      aria-label="Tuner"
      aria-pressed={tuning ? 'true' : 'false'}
      title={tuning ? 'Close the tuner' : 'Tuner'}
      onclick={() => navigation.toggleTuner()}
    >
      <!-- A tuning fork. -->
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 2.5v8a4 4 0 0 0 8 0v-8" stroke-width="3" />
        <path d="M12 14.5v7.5" stroke-width="3.4" />
      </svg>
    </button>
    <button
      type="button"
      class="btn icon ghost settings-btn"
      class:alert={failed}
      id="settingsBtn"
      aria-label={failed ? 'Settings: the microphone is off' : 'Settings'}
      aria-haspopup="dialog"
      title="Settings"
      onclick={onOpenSettings}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.4" stroke-width="3.2" stroke-dasharray="3.3 3.3" />
        <circle cx="12" cy="12" r="5.9" stroke-width="3.4" />
      </svg>
    </button>
  </div>
</header>
