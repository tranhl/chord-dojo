/**
 * The intro shown on a first visit: what the app does and how, why it needs the
 * microphone (asked for only when the player says so, not as the page loads), and which
 * tone their guitar has. It can be seen again from Settings.
 *
 * Steps are the dialog's [data-step] sections; buttons say what they do with data-action:
 * next, back, skip, mic (turn the microphone on), tuner or chords (finish, and open that
 * view). The app tells the intro how the microphone is doing (mic()) and passes it frames
 * while it is open (frame()), so the player can see it hears them.
 */
export class Intro {
  /**
   * @param dialog     the intro <dialog>
   * @param requestMic turns the microphone on (asking the browser)
   * @param getTone    the guitar's tone setting
   * @param setTone    changes it
   * @param levelPercent  a frame's level as a meter width, 0–100
   * @param finish     called with 'skip' | 'tuner' | 'chords' when the intro closes
   */
  constructor({ dialog, requestMic, getTone, setTone, levelPercent, finish }) {
    this.dialog = dialog;
    this.requestMic = requestMic;
    this.getTone = getTone;
    this.setTone = setTone;
    this.levelPercent = levelPercent;
    this.finish = finish;
    this.steps = [...dialog.querySelectorAll('[data-step]')];
    this.index = 0;
    this.micState = 'off';
    this.micError = '';
    this.heard = false;
    this.voicedRun = 0; // frames of guitar in a row
    const q = (selector) => dialog.querySelector(selector);
    this.el = {
      dots: [...q('#introDots').children],
      progress: q('#introProgress'),
      skip: q('#introSkip'),
      mic: q('#introMic'),
      meter: q('#introMeter'),
      heard: q('#introHeard'),
      micError: q('#introMicError'),
      micLater: q('#introMicLater'),
      micNext: q('#introMicNext'),
      readyMic: q('#introReadyMic'),
      choices: [...dialog.querySelectorAll('[data-tone]')],
    };

    dialog.addEventListener('click', (event) => {
      const tone = event.target.closest('[data-tone]')?.dataset.tone;
      if (tone) {
        this.setTone(tone);
        this.renderTone();
        return;
      }
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action === 'next') this.go(this.index + 1);
      else if (action === 'back') this.go(this.index - 1);
      else if (action === 'mic') this.requestMic();
      else if (action) this.close(action);
    });
    // Escape skips the rest.
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.close('skip');
    });
  }

  get open() {
    return this.dialog.open;
  }

  show() {
    this.index = 0;
    this.heard = false;
    this.render();
    this.dialog.showModal();
    this.focusHeading();
  }

  close(how) {
    this.dialog.close();
    this.finish(how);
  }

  go(index) {
    this.index = Math.min(this.steps.length - 1, Math.max(0, index));
    this.render();
    this.focusHeading();
  }

  get step() {
    return this.steps[this.index].dataset.step;
  }

  /** The microphone's state, as the app shows it: 'off' | 'pending' | 'on' | 'failed'. */
  mic(state, error = '') {
    this.micState = state;
    this.micError = error;
    if (state !== 'on') this.heard = false;
    this.renderMic();
  }

  /** A frame from the microphone: moves the meter, and notices the first strum. */
  frame(frame) {
    if (!this.open || this.step !== 'mic') return;
    this.el.meter.style.width = `${this.levelPercent(frame.levelDb)}%`;
    this.el.meter.classList.toggle('open', frame.voiced);
    // A strum, or a few frames of guitar in a row (a strum the onset detector missed).
    this.voicedRun = frame.voiced ? this.voicedRun + 1 : 0;
    if (!this.heard && (frame.onset || this.voicedRun >= 4)) {
      this.heard = true;
      this.renderMic();
    }
  }

  focusHeading() {
    this.steps[this.index].querySelector('h2')?.focus();
  }

  render() {
    this.steps.forEach((step, i) => (step.hidden = i !== this.index));
    this.el.dots.forEach((dot, i) => dot.classList.toggle('done', i <= this.index));
    this.el.progress.textContent = `Step ${this.index + 1} of ${this.steps.length}`;
    this.el.skip.hidden = this.index === this.steps.length - 1;
    this.renderMic();
    this.renderTone();
  }

  renderMic() {
    const state = this.micState;
    for (const part of this.el.mic.querySelectorAll('[data-mic]')) part.hidden = part.dataset.mic !== state;
    this.el.micError.textContent = this.micError;
    const on = state === 'on';
    this.el.micLater.hidden = on;
    this.el.micNext.hidden = !on;
    this.el.heard.textContent = this.heard ? '✓ Heard you. Sounds good.' : 'Give the guitar a strum to check it hears you.';
    this.el.heard.classList.toggle('intro-ok', this.heard);
    this.el.readyMic.hidden = on || state === 'pending';
    this.el.readyMic.textContent =
      state === 'failed'
        ? `The app can't hear you yet. ${this.micError}`
        : "The microphone is still off. It'll turn on when you press Start, or from Settings (⚙, top right).";
  }

  renderTone() {
    const tone = this.getTone();
    for (const choice of this.el.choices) choice.setAttribute('aria-pressed', String(choice.dataset.tone === tone));
  }
}
