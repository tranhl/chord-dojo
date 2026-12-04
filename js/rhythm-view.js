import { CATEGORIES, CHORDS, CHORD_MAP, PITCH_NAMES } from './chords.js';
import { describeStrings } from './chroma.js';
import { chordDiagramSVG } from './diagram.js';
import { COARSE_ONSET, ONSET_THRESHOLD, OnsetDetector, STRONG_ONSET, locateOnset } from './listener.js';
import { CLICK_HZ, Metronome } from './metronome.js';
import {
  BarJudge,
  BEATS_PER_BAR,
  CUSTOM,
  MATCH_WINDOW,
  MAX_BARS,
  PATTERNS,
  PROGRESSIONS,
  currentPattern,
  currentProgression,
  gradeStrum,
  matchStrums,
  nextStrum,
  planRun,
  timingSummary,
} from './rhythm.js';

const LEAD_IN = 0.3; // seconds from Start to the first count-in click
const COUNTS = ['1', '&', '2', '&', '3', '&', '4', '&'];
const ARROWS = { D: '↓', U: '↑' };
const DIRECTIONS = { D: 'down', U: 'up' };
const ms = (seconds) => `${Math.round(Math.abs(seconds) * 1000)} ms`;

/** What went wrong in a bar, in words. */
export function barText({ result, detail }) {
  switch (result) {
    case 'clean':
      return 'Clean';
    case 'missing':
      return `${describeStrings(detail)} not sounding`;
    case 'extra':
      return `Mute ${describeStrings(detail)}`;
    case 'stray': {
      const names = detail.map((pc) => PITCH_NAMES[pc]);
      return `Stray ${names.join(', ')} ringing`;
    }
    case 'wrong':
      return detail ? `Sounded like ${CHORD_MAP.get(detail)?.name ?? 'another chord'}` : 'Not the chord';
    default:
      return 'Not heard';
  }
}

/** Which way the timing leaned: { value, label } for the results. */
export function leanText(lean) {
  if (lean === null) return { value: '–', label: 'feel' };
  const value = `${lean < 0 ? '−' : '+'}${ms(lean)}`;
  if (Math.abs(lean) < 0.01) return { value, label: 'right on the beat' };
  return { value, label: lean < 0 ? 'ahead of the beat' : 'behind the beat' };
}

/**
 * The Rhythm view: pick a progression, a strumming pattern and a tempo, then play along
 * with the metronome. Every strum is timed against its slot in the pattern, and every
 * bar's chord is checked string by string.
 *
 * Times: the run is planned in seconds from the first downbeat (`t0`, on the audio clock,
 * when the click is scheduled). The click leaves the speakers `outputLatency` later, and
 * the guitar played with it reaches the analyser `inputLatency` after that; so a strum
 * heard at analyser time T was played at plan time T − t0 − latency.
 */
export class RhythmView {
  constructor({ el, settings, saveSettings, templates, getLevel, getGateDb, ensureAudio, getMic, onChange }) {
    Object.assign(this, { el, settings, saveSettings, templates, getLevel, getGateDb, ensureAudio, getMic, onChange });
    this.run = null;
    this.result = null;
    this.metronome = null;
    this.tick = this.tick.bind(this);
  }

  get running() {
    return this.run !== null;
  }

  init() {
    const { el, settings } = this;
    const option = ({ id, label }) => {
      const node = document.createElement('option');
      node.value = id;
      node.textContent = label;
      return node;
    };
    const custom = { id: CUSTOM, label: 'Custom' };
    el.rhythmProgression.replaceChildren(...[...PROGRESSIONS, custom].map(option));
    el.rhythmPattern.replaceChildren(...[...PATTERNS, custom].map(option));
    el.rhythmProgression.value = settings.progression;
    el.rhythmPattern.value = settings.pattern;
    this.buildStrumEdit();
    el.barEdit.addEventListener('change', (event) => {
      const index = Number(event.target.closest('[data-bar]')?.dataset.bar);
      if (event.target.tagName === 'SELECT') this.editProgression((chords) => (chords[index] = event.target.value));
    });
    el.barEdit.addEventListener('click', (event) => {
      const remove = event.target.closest('.bar-remove');
      if (!remove) return;
      const index = Number(remove.closest('[data-bar]').dataset.bar);
      this.editProgression((chords) => chords.splice(index, 1));
      // Keep focus in the list, on the bar that took this one's place.
      const items = el.barEdit.querySelectorAll('select');
      items[Math.min(index, items.length - 1)]?.focus();
    });
    el.addBar.addEventListener('click', () => {
      this.editProgression((chords) => chords.push(chords.at(-1)));
      [...el.barEdit.querySelectorAll('select')].at(-1)?.focus();
    });
    this.renderSetup();
  }

  set(key, value) {
    if (this.running) return;
    const { settings } = this;
    // Picking Custom before making one starts it from what was showing.
    if (key === 'progression' && value === CUSTOM) settings.customProgression ??= [...currentProgression(settings).chords];
    if (key === 'pattern' && value === CUSTOM) settings.customPattern ??= [...currentPattern(settings).slots];
    settings[key] = value;
    this.saveSettings(settings);
    this.result = null;
    this.renderSetup();
  }

  /** Changes the progression bar by bar; a preset changed becomes the player's own. */
  editProgression(change) {
    if (this.running) return;
    const chords = [...currentProgression(this.settings).chords];
    change(chords);
    if (chords.length === 0 || chords.length > MAX_BARS) return;
    this.settings.customProgression = chords;
    this.set('progression', CUSTOM);
  }

  /** Turns a slot of the pattern to the next of rest, down and up. */
  editStrum(index) {
    if (this.running) return;
    const slots = [...currentPattern(this.settings).slots];
    slots[index] = nextStrum(slots[index]);
    this.settings.customPattern = slots;
    this.set('pattern', CUSTOM);
  }

  toggle() {
    if (this.running) this.stop('Stopped.');
    else this.start();
  }

  async start() {
    if (this.running || this.starting) return;
    if (!currentPattern(this.settings).slots.some(Boolean)) {
      this.setStatus('The strumming pattern is all rests: tap a slot to add a strum.');
      return;
    }
    const ctx = this.ensureAudio();
    this.starting = true;
    this.setStatus('Waiting for the microphone…');
    const mic = await this.getMic();
    this.starting = false;
    if (!mic) {
      this.setStatus('Rhythm mode needs the microphone to hear you play. Open Settings (⚙, top right) to try again.');
      return;
    }
    const { settings } = this;
    const pattern = currentPattern(settings);
    const progression = currentProgression(settings);
    const plan = planRun({
      progression,
      pattern,
      bpm: settings.bpm,
      repeats: settings.repeats,
    });
    const t0 = ctx.currentTime + LEAD_IN + plan.barLength; // one bar of count-in first
    const outputLatency = ctx.outputLatency || ctx.baseLatency || 0;
    const clicks = [];
    for (let beat = -BEATS_PER_BAR; beat < plan.bars.length * BEATS_PER_BAR; beat++) {
      clicks.push({ time: t0 + beat * plan.beat, accent: beat % BEATS_PER_BAR === 0 });
    }
    this.metronome ??= new Metronome(ctx);
    this.metronome.schedule(clicks, settings.volume);

    this.run = {
      ctx,
      plan,
      pattern,
      bpm: settings.bpm,
      progression,
      t0,
      outputLatency,
      latency: outputLatency + mic.inputLatency,
      onsets: new OnsetDetector(ctx.sampleRate, { maxHz: 3000, threshold: ONSET_THRESHOLD[settings.tone] }),
      judge: new BarJudge({ templates: this.templates, getLevel: this.getLevel }),
      heard: [], // strum times, in plan time
      matched: matchStrums(plan.strums, []),
      verdicts: [],
      shownBar: null,
    };
    this.result = null;
    // For end-to-end tests: when (performance.now()) the analyser should hear the first downbeat.
    this.el.rhythmStage.dataset.downbeat = String(performance.now() + (t0 + this.run.latency - ctx.currentTime) * 1000);
    this.el.rhythmStage.classList.add('running');
    this.el.rhythmStage.classList.remove('done');
    this.el.rhythmStart.classList.add('running');
    this.el.rhythmStartLabel.textContent = 'Stop';
    this.el.rhythmResults.hidden = true;
    this.el.rhythmPlay.hidden = false;
    this.el.rhythmLast.textContent = '';
    this.el.rhythmLast.className = 'rhythm-last';
    this.renderSetup(); // locks the settings while the run plays
    this.setStatus(settings.volume > 0 ? '' : 'Sound cues are muted (Chords view), so the metronome is silent.');
    this.onChange?.();
    requestAnimationFrame(this.tick);
  }

  /** Stops the run; a run stopped partway still shows how its finished bars went. */
  stop(message = '') {
    const { run } = this;
    if (!run) return;
    this.metronome?.stop();
    this.run = null;
    delete this.el.rhythmStage.dataset.downbeat;
    if (run.verdicts.length) this.showResults(run, false);
    else this.renderSetup();
    this.setStatus(message);
    this.onChange?.();
  }

  finish() {
    const { run } = this;
    this.metronome?.stop();
    this.run = null;
    delete this.el.rhythmStage.dataset.downbeat;
    this.showResults(run, true);
    this.setStatus('');
    this.onChange?.();
  }

  /** A microphone frame (see MicListener). */
  frame(frame) {
    const { run } = this;
    if (!run) return;
    const end = frame.time + frame.span / 2; // the analyser clock, at the newest sample
    const shift = run.t0 + run.latency; // analyser time → plan time
    // Loud enough on the newest slice counts too: the frame's level lags a strum out of
    // silence by ~0.1 s, and by then its attack is too old to be spotted.
    const loud = frame.voiced || run.onsets.newestLevelDb(frame.samples) > this.getGateDb();
    if (run.onsets.detect(frame.samples, end, loud)) {
      const before =
        locateOnset(frame.samples, run.ctx.sampleRate, 0.1, { ignoreHz: CLICK_HZ }) ??
        (run.onsets.lastFlux >= STRONG_ONSET ? COARSE_ONSET : null);
      const at = before === null ? null : end - before - shift;
      if (at !== null && at > -MATCH_WINDOW && at < run.plan.length + MATCH_WINDOW) {
        run.heard.push(at);
        run.matched = matchStrums(run.plan.strums, run.heard);
      }
    }

    // Each bar's chord, from the frames recorded entirely within it.
    const from = frame.time - frame.span / 2 - shift;
    const to = end - shift;
    const bar = run.plan.bars.find((b) => from >= b.start && to <= b.end);
    if (bar) run.judge.addFrame(bar, frame);
    const { bars } = run.plan;
    while (run.verdicts.length < bars.length && from >= bars[run.verdicts.length].end) {
      run.verdicts.push(run.judge.verdict(bars[run.verdicts.length]));
      this.showLastBar(run.verdicts[run.verdicts.length - 1]);
    }
    if (from > run.plan.length + MATCH_WINDOW) this.finish();
  }

  /** The chord a frame was recorded during, if it lies within one bar of the run. */
  chordAt(frame) {
    const { run } = this;
    if (!run) return null;
    const shift = run.t0 + run.latency;
    const from = frame.time - frame.span / 2 - shift;
    const to = frame.time + frame.span / 2 - shift;
    return run.plan.bars.find((b) => from >= b.start && to <= b.end)?.chordId ?? null;
  }

  /** Animation: where the player is in the pattern, as they hear it. */
  tick() {
    const { run } = this;
    if (!run) return;
    requestAnimationFrame(this.tick);
    const { plan } = run;
    const pos = run.ctx.currentTime - run.outputLatency - run.t0;
    const barIndex = Math.min(plan.bars.length - 1, Math.floor(pos / plan.barLength));
    const shownBar = Math.max(0, barIndex);
    if (shownBar !== run.shownBar) {
      run.shownBar = shownBar;
      this.showChord(plan.bars[shownBar], plan.bars[shownBar + 1]);
    }
    const counting = pos < 0;
    const beat = Math.floor((pos - Math.floor(pos / plan.barLength) * plan.barLength) / plan.beat) + 1;
    this.el.rhythmWhere.textContent = counting
      ? `Count-in ${Math.min(BEATS_PER_BAR, beat)}`
      : pos < plan.length
        ? `Bar ${barIndex + 1} of ${plan.bars.length}`
        : 'Last bar';
    this.el.rhythmStage.classList.toggle('counting', counting);
    this.el.rhythmProgress.style.transform = `scaleX(${Math.max(0, Math.min(1, pos / plan.length))})`;

    // The lane: this bar's slots, the one being played, and how each strum so far went.
    const slotNow = counting ? -1 : Math.floor((pos - shownBar * plan.barLength) / plan.slot);
    const strums = run.matched.strums.filter((s) => s.bar === shownBar);
    [...this.el.rhythmLane.children].forEach((cell, i) => {
      const strum = strums.find((s) => s.slot === i);
      let grade = '';
      if (strum && !counting) {
        if (strum.offset !== null) grade = gradeStrum(strum.offset);
        else if (pos > strum.at + MATCH_WINDOW) grade = 'missed';
      }
      cell.className = ['slot', i % 2 ? 'off' : 'on', strum ? 'strum' : '', i === slotNow ? 'now' : '', grade].join(' ').trim();
    });
  }

  showChord(bar, next) {
    const chord = CHORD_MAP.get(bar.chordId);
    this.el.rhythmName.textContent = chord.name;
    this.el.rhythmDiagram.innerHTML = chordDiagramSVG(chord, { labels: false });
    this.el.rhythmNext.textContent = next ? `then ${CHORD_MAP.get(next.chordId).name}` : '';
  }

  showLastBar(verdict) {
    const node = this.el.rhythmLast;
    node.className = `rhythm-last ${verdict.result === 'clean' ? 'good' : 'bad'}`;
    node.textContent = `${verdict.result === 'clean' ? '✓' : '✗'} ${CHORD_MAP.get(verdict.chordId).name}: ${barText(verdict)}`;
  }

  setStatus(text) {
    this.el.rhythmStatus.textContent = text;
  }

  /** Between runs: what Start will play. */
  renderSetup() {
    const { el, settings } = this;
    el.bpmValue.textContent = `${settings.bpm} bpm`;
    for (const button of el.repeatsSeg.children) {
      button.setAttribute('aria-pressed', String(button.dataset.value === String(settings.repeats)));
    }
    el.rhythmProgression.value = settings.progression;
    el.rhythmPattern.value = settings.pattern;
    for (const node of [el.rhythmProgression, el.rhythmPattern, el.bpmDown, el.bpmUp]) node.disabled = this.running;
    for (const button of el.repeatsSeg.children) button.disabled = this.running;
    this.renderEditors();
    if (this.running) return;

    el.rhythmStage.classList.remove('running', 'counting');
    el.rhythmStart.classList.remove('running');
    el.rhythmStartLabel.textContent = 'Start';
    if (this.result) return;
    el.rhythmStage.classList.remove('done');
    el.rhythmResults.hidden = true;
    el.rhythmPlay.hidden = false;
    const prog = currentProgression(settings);
    const pat = currentPattern(settings);
    const first = prog.chords[0];
    this.showChord({ chordId: first }, prog.chords[1] ? { chordId: prog.chords[1] } : null);
    el.rhythmWhere.textContent = `${prog.label}, ${settings.repeats}× through`;
    el.rhythmLast.textContent = '';
    el.rhythmLast.className = 'rhythm-last';
    el.rhythmProgress.style.transform = 'scaleX(0)';
    this.renderLane(pat);
  }

  /** The pattern editor: a button a slot, each showing its count and its strum. */
  buildStrumEdit() {
    const buttons = COUNTS.map((count, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `strum-slot ${i % 2 ? 'off' : 'on'}`;
      button.dataset.slot = String(i);
      button.innerHTML = `<span class="arrow"></span><span class="count">${count}</span>`;
      button.addEventListener('click', () => this.editStrum(i));
      return button;
    });
    this.el.strumEdit.replaceChildren(...buttons);
  }

  /** The editors show the progression and pattern Start will play. */
  renderEditors() {
    const { el, settings } = this;
    const { slots } = currentPattern(settings);
    [...el.strumEdit.children].forEach((button, i) => {
      const dir = slots[i];
      button.querySelector('.arrow').textContent = ARROWS[dir] ?? '·';
      button.classList.toggle('strum', Boolean(dir));
      button.disabled = this.running;
      const count = COUNTS[i] === '&' ? 'and' : COUNTS[i];
      button.setAttribute('aria-label', `${count}: ${DIRECTIONS[dir] ?? 'rest'}`);
    });

    const { chords } = currentProgression(settings);
    const items = el.barEdit.children;
    // Rebuild only when the number of bars changes, so a select keeps focus while it is used.
    if (items.length !== chords.length) {
      el.barEdit.replaceChildren(...chords.map((_, i) => this.barItem(i)));
    }
    chords.forEach((id, i) => {
      const select = items[i].querySelector('select');
      select.value = id;
      select.disabled = this.running;
      const remove = items[i].querySelector('.bar-remove');
      remove.hidden = chords.length === 1;
      remove.disabled = this.running;
    });
    el.addBar.disabled = this.running || chords.length >= MAX_BARS;
  }

  /** One bar of the progression editor: its chord, and a button to take it out. */
  barItem(index) {
    const item = document.createElement('li');
    item.dataset.bar = String(index);
    const select = document.createElement('select');
    select.setAttribute('aria-label', `Bar ${index + 1}`);
    for (const category of CATEGORIES) {
      const group = document.createElement('optgroup');
      group.label = category.label;
      for (const chord of CHORDS.filter((c) => c.category === category.id)) {
        const option = document.createElement('option');
        option.value = chord.id;
        option.textContent = chord.name;
        group.append(option);
      }
      select.append(group);
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'bar-remove';
    remove.setAttribute('aria-label', `Remove bar ${index + 1}`);
    remove.textContent = '×';
    item.append(select, remove);
    return item;
  }

  /** The lane's cells: the count, and the strum's direction. */
  renderLane(pat) {
    const cells = COUNTS.map((count, i) => {
      const cell = document.createElement('li');
      cell.className = ['slot', i % 2 ? 'off' : 'on', pat.slots[i] ? 'strum' : ''].join(' ').trim();
      const arrow = document.createElement('span');
      arrow.className = 'arrow';
      arrow.textContent = ARROWS[pat.slots[i]] ?? '·';
      const label = document.createElement('span');
      label.className = 'count';
      label.textContent = count;
      cell.append(arrow, label);
      cell.setAttribute('aria-label', `${count === '&' ? 'and' : count}: ${pat.slots[i] === 'D' ? 'down' : pat.slots[i] === 'U' ? 'up' : 'rest'}`);
      return cell;
    });
    this.el.rhythmLane.replaceChildren(...cells);
  }

  showResults(run, complete) {
    const { el } = this;
    const bars = run.plan.bars.slice(0, run.verdicts.length);
    const planned = run.plan.strums.filter((s) => s.bar < bars.length);
    const matched = matchStrums(planned, run.heard.filter((t) => t < (bars.at(-1)?.end ?? 0) + MATCH_WINDOW));
    const summary = timingSummary(matched);
    const clean = run.verdicts.filter((v) => v.result === 'clean').length;
    this.result = { summary, verdicts: run.verdicts, complete };

    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const hero = (value, label, extra) => {
      const stat = make('div', 'hero-stat');
      stat.append(make('span', 'hero-value', value), make('span', 'hero-label', label));
      if (extra) stat.append(make('span', 'hero-delta', extra));
      return stat;
    };

    const head = make('p', 'results-head');
    head.append(
      make('strong', '', complete ? 'Run complete' : 'Run stopped'),
      ` · ${run.progression.label} · ${run.pattern.label} · ${run.bpm} bpm`,
    );
    const lean = leanText(summary.lean);
    const heroes = make('div', 'results-hero');
    heroes.append(
      hero(summary.onBeat === null ? '–' : `${Math.round(summary.onBeat * 100)}%`, 'strums on the beat', `${summary.heard} of ${summary.planned} heard`),
      hero(`${clean}/${bars.length}`, 'clean bars'),
      hero(lean.value, lean.label, summary.spread === null ? '' : `steady to ±${ms(summary.spread)}`),
    );

    const list = make('ol', 'bar-results');
    run.verdicts.forEach((verdict, i) => {
      const row = make('li', verdict.result === 'clean' ? 'clean' : 'issue');
      row.append(make('span', 'bar-num', String(i + 1)), make('span', 'bar-chord', CHORD_MAP.get(verdict.chordId).name));
      const dots = make('span', 'bar-strums');
      for (const strum of matched.strums.filter((s) => s.bar === i)) {
        const grade = gradeStrum(strum.offset);
        const dot = make('span', `dot ${grade}`);
        dot.title = strum.offset === null ? 'missed' : `${grade}: ${ms(strum.offset)} ${strum.offset < 0 ? 'early' : 'late'}`;
        dots.append(dot);
      }
      row.append(dots, make('span', 'bar-verdict', barText(verdict)));
      list.append(row);
    });

    const notes = [];
    if (summary.missed) notes.push(`${summary.missed} strum${summary.missed > 1 ? 's' : ''} missed`);
    if (summary.extra) notes.push(`${summary.extra} extra`);
    const legend = make('p', 'hint rhythm-legend');
    legend.innerHTML =
      '<span class="dot tight"></span>within 30 ms <span class="dot close"></span>within 60 ms ' +
      '<span class="dot late"></span>early or late <span class="dot missed"></span>missed';
    el.rhythmResults.replaceChildren(head, heroes, list, legend);
    if (notes.length) el.rhythmResults.insertBefore(make('p', 'hint', `${notes.join(', ')}.`), list);
    el.rhythmResults.hidden = false;
    el.rhythmPlay.hidden = true;
    el.rhythmWhere.textContent = '';
    el.rhythmLast.textContent = '';
    el.rhythmStage.classList.remove('running', 'counting');
    el.rhythmStage.classList.add('done');
    this.renderSetup();
    el.rhythmStartLabel.textContent = 'Again';
  }
}
