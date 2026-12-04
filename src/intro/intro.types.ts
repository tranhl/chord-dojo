/** A step of the intro (see INTRO_STEPS). */
export type IntroStep = 'welcome' | 'how' | 'mic' | 'guitar' | 'ready';

/** How the intro closed: skipped, or on to the tuner or the Chords view. */
export type IntroFinish = 'skip' | 'tuner' | 'chords';
