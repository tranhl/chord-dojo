import { CHORDS, CHORD_MAP, CATEGORIES, PRESETS, PITCH_NAMES, STRING_MIDI, STRING_NAMES } from './chords.js';
import { chordDiagramSVG } from './diagram.js';
import { ChordPicker } from './picker.js';
import { MicListener, ONSET_THRESHOLD } from './listener.js';
import { buildTemplates, describeNotes, describeStrings, judgeChroma, STRICTNESS, TONES, withTone } from './chroma.js';
import { DistortionMeter } from './distortion.js';
import { AttemptJudge, GRACE, STRUM_SPAN } from './attempt.js';
import { playCue } from './cues.js';
import { detectPitch } from './pitch.js';
import { Tuner, noteOf, midiToHz } from './tuner.js';
import {
  loadSettings,
  saveSettings,
  clampTime,
  clampBpm,
  TIME_STEP,
  RUN_OPTIONS,
  REPEAT_OPTIONS,
  A4_MIN,
  A4_MAX,
} from './settings.js';
import { BPM_STEP } from './rhythm.js';
import { RhythmView } from './rhythm-view.js';
import { Intro } from './intro.js';
import { review, cardStatus, needsWork, averageTime } from './spaced.js';
import {
  loadRuns,
  addRun,
  loadCards,
  saveCards,
  clearHistory,
  runSummary,
  changeTimes,
  changeTime,
  historyTotals,
  exportData,
} from './history.js';
import {
  BUZZ_SENSITIVITY,
  BUZZ_FLOOR_DB,
  BASELINE_MIN_SAMPLES,
  BASELINE_MAX_SAMPLES,
  buzzThreshold,
  median,
} from './buzz.js';

const COUNTDOWN_SECONDS = 3;
const HISTORY_SIZE = 64;
const TREND_RUNS = 30;
const RECENT_RUNS = 8;
const LIVE_HOLD_FRAMES = 10; // ≈0.4 s of quiet before the live readout clears
const CONFIDENT_MATCH = 0.7;
const LIVE_BUZZ_FRAMES = 8; // ≈0.3 s of buzz readings behind the live indicator
const SLIDE_MS = 320; // carousel move

const settings = loadSettings();
/** The strictness level, adjusted for the guitar's tone. */
const judgeLevel = () => withTone(STRICTNESS[settings.strictness], settings.tone);
/** Chords must ring free of fret buzz, except on a distorted tone, which sounds like buzz itself. */
const buzzDetectionOn = () => settings.tone !== 'distorted';
const distortion = new DistortionMeter();
const dismissedAlerts = new Set();
let runs = loadRuns();
let cards = loadCards(); // spaced-repetition state per chord
const templates = buildTemplates(CHORDS);
const picker = new ChordPicker(Math.random, { getCards: () => cards });
/** Practice mode always picks by spaced repetition; challenges shuffle or go in order. */
const pickerOrder = () => (settings.mode === 'practice' ? 'focus' : settings.order);
picker.configure(settings.pool, pickerOrder());
const attemptJudge = new AttemptJudge({
  templates,
  getLevel: () => judgeLevel(),
  getBuzzThreshold: () => (buzzDetectionOn() ? currentBuzzThreshold() : null),
});

const el = Object.fromEntries(
  [
    'stage', 'timer', 'runCount', 'lastVerdict', 'status', 'carousel', 'chordAnnounce', 'live', 'skipBtn', 'runSeg',
    'progress', 'startBtn', 'startLabel', 'modeSeg', 'timeLabel', 'timeDown', 'timeUp', 'settingsBtn',
    'settingsDialog', 'settingsClose', 'intro', 'replayIntro',
    'timeValue', 'showChart', 'showNext', 'score', 'scoreAccuracy', 'scoreCorrect',
    'scoreStreak', 'scoreBest', 'scoreTime', 'history', 'scoreEmpty', 'trouble', 'poolCount', 'presets',
    'chordGroups', 'orderRow', 'orderSeg', 'orderHint', 'countIn', 'volume', 'micBadge', 'micOff', 'micOffNote', 'micEnable',
    'micError', 'micOn', 'micDevice', 'meterFill', 'meterGate', 'strumDot', 'gate', 'gateValue', 'calibrate',
    'strictSeg', 'chromaBars', 'hearing', 'buzzOff', 'buzzControls', 'buzzFill', 'buzzMark',
    'buzzStatus', 'buzzSeg', 'relearnBuzz', 'historyActions', 'exportHistory', 'clearHistory',
    'historyEmpty', 'historyBody', 'totalRuns', 'totalTime', 'totalChords', 'recentAccuracy', 'trend', 'trendPlot',
    'trendTip', 'runList', 'chordProgressWrap', 'chordProgress', 'trainerView', 'tunerView', 'tabTrainer', 'tabTuner', 'viewBtn', 'viewName', 'viewMenu', 'viewMenuWrap',
    'tuner', 'tunerBadge', 'tunerName', 'tunerOctave', 'tunerHz', 'gaugeTicks', 'tunerNeedle', 'tunerReadout',
    'tunerMicOff', 'tunerMicOffNote', 'tunerMicEnable', 'tunerMicError', 'tunerStrings', 'tunerAnnounce', 'a4Down', 'a4Up', 'a4Value',
    'tunerMicOn', 'tunerDevice', 'tunerMeterFill', 'tunerMeterGate', 'timeField', 'stagePanel', 'micWaiting',
    'tunerMicWaiting', 'toneSeg', 'toneHint', 'toneAlert', 'toneAlertText', 'toneAlertAction',
    'toneAlertClose', 'tabRhythm', 'rhythmView', 'rhythmStage', 'rhythmWhere', 'rhythmLast', 'rhythmPlay', 'rhythmName',
    'rhythmDiagram', 'rhythmNext', 'rhythmLane', 'rhythmResults', 'rhythmStatus', 'rhythmStart', 'rhythmStartLabel',
    'rhythmProgress', 'rhythmProgression', 'rhythmPattern', 'bpmDown', 'bpmUp', 'bpmValue', 'repeatsSeg', 'barEdit', 'addBar',
    'strumEdit',
  ].map((id) => [id, document.getElementById(id)]),
);

let ctx = null;
let mic = null;
let phase = 'idle'; // 'idle' | 'starting' | 'countin' | 'playing'
let displayedId = null; // chord on screen
let nextShownId = null;
let attempt = null; // { index, chordId, shownAt } for the chord being played
let upcomingId = null; // the chord after it
let countdown = null; // { end, shown } while counting down
let timerText = '';
let liveChroma = null;
let liveNotes = null; // the latest frame's note spectrum, for checking each string
let liveOkSince = null; // when the live sound started matching the chord on screen
let liveBuzz = []; // recent buzz readings, newest last
let quietFrames = 0;
let liveKey = '';
let calibration = null;
let wakeLock = null;
let stats = emptyStats();
let chromaBars = [];
let slides = { current: null, next: null }; // carousel slide elements
let run = null; // the run in progress: what was shown and how each chord went
let view = 'trainer'; // 'trainer' | 'rhythm' | 'tuner': the view on show
let lastResult = null; // the run just finished or stopped, shown on the stage until the next one
let idleNotice = ''; // the status line renderIdle() last set
// The microphone is asked for once, as the app loads, and shared by the trainer and the tuner.
let micState = 'off'; // 'off' (not asked for yet) | 'pending' | 'on' | 'failed'
let micErrorText = '';
let micRequest = null; // the request in flight, if any
let micAway = false; // the microphone was turned off because the player went elsewhere, to turn on when they're back
const tuner = new Tuner(settings.a4);
let stringButtons = []; // Auto, then one per string

const rhythm = new RhythmView({
  el,
  settings,
  saveSettings,
  templates,
  getLevel: () => judgeLevel(),
  getGateDb: () => settings.gateDb,
  ensureAudio,
  // The microphone, once the browser's permission prompt (if still open) is answered; or null.
  getMic: async () => {
    if (micState === 'off') requestMic(); // Start is the first time the microphone is needed
    if (!mic?.active && micRequest) await micRequest;
    return mic?.active ? mic : null;
  },
});

const intro = new Intro({
  dialog: el.intro,
  requestMic: () => requestMic(),
  getTone: () => settings.tone,
  setTone: (tone) => setTone(tone),
  levelPercent: (db) => meterPercent(db),
  finish: finishIntro,
});

// ---------- Audio ----------

function ensureAudio() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx({ latencyHint: 'interactive' });
    ctx.addEventListener?.('statechange', () => {
      if (micState === 'on') setMicState('on');
    });
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}

/** Time from sound reaching the mic to it reaching the analyser. */
const inputLatency = () => mic?.inputLatency ?? 0.02;

const cue = (kind) => playCue(ctx, kind, settings.volume);

// ---------- Runs ----------

function toggle() {
  if (phase === 'idle') start();
  else stop();
}

async function start() {
  if (phase !== 'idle') return;
  if (settings.pool.length === 0) {
    setStatus('Pick at least one chord first.');
    return;
  }
  ensureAudio();
  if (micState === 'off') requestMic(); // Start is the first time the microphone is needed
  if (!mic?.active && micRequest) {
    // Still waiting for the browser's permission prompt.
    phase = 'starting';
    setStatus('Waiting for the microphone…');
    await micRequest;
    phase = 'idle';
    if (view !== 'trainer') return;
  }
  if (!mic?.active) {
    setStatus('The trainer needs the microphone to hear you play. Open Settings (⚙) to try again.');
    return;
  }

  resetScore();
  lastResult = null;
  el.stage.classList.remove('idle', 'results');
  el.stagePanel.hidden = true;
  el.lastVerdict.className = 'last-verdict';
  el.lastVerdict.textContent = '';
  run = {
    started: Date.now(),
    startTime: null,
    endTime: null,
    mode: settings.mode,
    limit: settings.timeLimit,
    order: pickerOrder(),
    hard: buzzDetectionOn(), // judged for buzz
    planned: settings.runLength,
    chords: [],
    results: [],
    times: [],
  };
  picker.configure(settings.pool, pickerOrder());
  picker.resetRecent();
  showChord(picker.next(null));
  showNext(null);

  el.startBtn.classList.add('running');
  el.startLabel.textContent = 'Stop';
  requestWakeLock();
  if (settings.countIn) {
    phase = 'countin';
    countdown = { end: ctx.currentTime + COUNTDOWN_SECONDS, shown: null };
    el.stage.classList.add('counting');
  } else {
    beginAttempt();
  }
}

/** Puts the chord on screen up for playing and lines up the one after it. */
function beginAttempt() {
  phase = 'playing';
  countdown = null;
  el.stage.classList.remove('counting');
  const index = run.chords.length;
  attempt = { index, chordId: displayedId, shownAt: ctx.currentTime };
  run.startTime ??= attempt.shownAt;
  attemptJudge.begin(attempt);
  upcomingId = isLastChord(index) ? null : picker.next(displayedId);
  showNext(upcomingId);
  el.skipBtn.hidden = settings.mode !== 'practice';
  renderRunCount();
  setStatus('');
  liveKey = '';
  renderLive();
}

const isLastChord = (index) => run.planned > 0 && index >= run.planned - 1;

/** Scores the chord on screen and moves straight on to the next one. */
function completeAttempt(verdict) {
  if (!verdict || !run) return;
  attempt = null;
  // Played right, but only after the time was up. Practice has no time limit.
  if (run.mode === 'challenge' && verdict.result === 'correct' && verdict.time > settings.timeLimit) {
    verdict = { ...verdict, result: 'slow' };
  }
  run.chords.push(verdict.chordId);
  run.results.push(verdict.result);
  run.times.push(verdict.time);
  run.endTime = ctx.currentTime;
  handleVerdict(verdict);
  cue(verdict.result === 'correct' ? 'success' : 'miss');

  if (run.planned > 0 && run.chords.length >= run.planned) {
    finishRun();
    return;
  }
  const next = upcomingId ?? picker.next(verdict.chordId);
  showChord(next, true);
  beginAttempt();
}

function skipChord() {
  if (phase === 'playing' && settings.mode === 'practice') completeAttempt(attemptJudge.skip());
}

/** Stops listening and resets the stage, leaving the run's bookkeeping to the caller. */
function haltRun() {
  phase = 'idle';
  attempt = null;
  countdown = null;
  upcomingId = null;
  attemptJudge.cancel();
  el.stage.classList.remove('counting');
  el.startBtn.classList.remove('running');
  el.startLabel.textContent = 'Start';
  el.skipBtn.hidden = true;
  el.progress.style.transform = 'scaleX(0)';
  el.progress.classList.remove('low');
  setTimer('');
  showNext(null);
  releaseWakeLock();
}

function stop(message = '') {
  if (run && ctx && run.startTime != null) run.endTime = ctx.currentTime;
  haltRun();
  endRun(saveRun(false), false);
  setStatus(message);
}

function finishRun() {
  haltRun();
  endRun(saveRun(true), true);
  setStatus('');
}

/** Takes the chords off the stage and shows how the run went (if any chord was scored). */
function endRun(record, complete) {
  lastResult = record && runSummary(record).scored > 0 ? makeResult(record, complete) : null;
  renderIdle();
  if (lastResult) {
    const { summary } = lastResult;
    const pace = summary.averageTime === null ? '' : `, ${formatSeconds(summary.averageTime)} average change`;
    el.chordAnnounce.textContent = `${complete ? 'Run complete' : 'Stopped'}: ${summary.correct} of ${summary.scored} right${pace}.`;
  }
}

/** Saves the run in progress to the history. Returns the stored record, or null if nothing was played. */
function saveRun(complete) {
  const current = run;
  run = null;
  renderRunCount();
  if (!current || current.chords.length === 0) return null;
  const seconds =
    current.startTime != null && current.endTime != null ? Math.max(0, current.endTime - current.startTime) : 0;
  const previousLast = runs[runs.length - 1];
  runs = addRun(runs, { ...current, seconds, complete });
  renderHistory();
  const last = runs[runs.length - 1];
  return last && last !== previousLast ? last : null;
}

function renderRunCount() {
  if (!run) {
    el.runCount.textContent = '';
    return;
  }
  const number = attempt ? attempt.index + 1 : run.chords.length;
  if (number === 0) el.runCount.textContent = run.planned ? `${run.planned} chords` : '';
  else el.runCount.textContent = run.planned ? `${number} / ${run.planned}` : `${number}`;
}

function setTimer(text) {
  if (text === timerText) return;
  timerText = text;
  el.timer.textContent = text;
}

function frame() {
  requestAnimationFrame(frame);
  if (!ctx) return;
  const now = ctx.currentTime;
  if (phase === 'countin' && countdown) {
    const left = Math.ceil(countdown.end - now);
    if (left > 0 && left !== countdown.shown) {
      countdown.shown = left;
      setStatus(`Get ready… ${left}`);
      cue('tick');
    }
    el.progress.style.transform = `scaleX(${Math.min(1, Math.max(0, 1 - (countdown.end - now) / COUNTDOWN_SECONDS))})`;
    if (now >= countdown.end) beginAttempt();
  } else if (phase === 'playing' && attempt) {
    const elapsed = now - attempt.shownAt;
    const limit = settings.timeLimit;
    if (settings.mode === 'challenge') {
      // The clock runs down; a strum made just before zero is still listened for a moment.
      const left = Math.max(0, limit - elapsed);
      setTimer(`${left.toFixed(1)} s`);
      el.progress.style.transform = `scaleX(${(left / limit).toFixed(4)})`;
      el.progress.classList.toggle('low', left < limit * 0.25);
      if (elapsed >= limit + GRACE) completeAttempt(attemptJudge.timeout());
    } else {
      setTimer(`${elapsed.toFixed(1)} s`); // practice: no limit, so the clock counts up
    }
  }
}

// ---------- Stage rendering ----------

function nameMarkup(name) {
  const match = /^([A-G][#b]?(?:m(?!aj))?)(.*)$/.exec(name);
  if (!match || !match[2]) return name;
  return `${match[1]}<span class="q">${match[2]}</span>`;
}

function makeSlide(id) {
  const chord = id ? CHORD_MAP.get(id) : null;
  const slide = document.createElement('div');
  slide.className = 'slide';
  slide.dataset.id = id ?? '';
  slide.innerHTML =
    `<div class="chord-name">${chord ? nameMarkup(chord.name) : '—'}</div>` +
    `<div class="chord-chart">${chord ? chordDiagramSVG(chord) : ''}</div>`;
  el.carousel.append(slide);
  return slide;
}

function place(slide, pos) {
  slide.dataset.pos = pos;
  slide.setAttribute('aria-hidden', String(pos !== 'current'));
}

function setX(slide, x) {
  slide.style.setProperty('--x', `${x.toFixed(1)}px`);
}

function carouselMetrics() {
  const style = getComputedStyle(el.carousel);
  const num = (name) => parseFloat(style.getPropertyValue(name)) || 0;
  return {
    width: el.carousel.clientWidth,
    scale: num('--peek-scale'),
    gap: num('--slide-gap'),
    edge: num('--slide-edge'),
  };
}

/**
 * Horizontal positions, in px from the middle, for a chord and the one after it. The chord is
 * centred unless that would leave less than about half of the next one in view (narrow
 * screens); then both shift left, but never into the faded edge.
 */
function slotsFor(current, next) {
  const { width, scale, gap, edge } = carouselMetrics();
  const cw = current ? current.offsetWidth : 0;
  const nw = next ? next.offsetWidth * scale : 0;
  const shift = next
    ? Math.max(edge + cw / 2 - width / 2, Math.min(0, width / 2 - edge - cw / 2 - gap - 0.45 * nw))
    : 0;
  const nextX = shift + cw / 2 + gap + nw / 2;
  return {
    current: shift,
    next: nextX,
    beyond: nextX + nw + gap, // one slot further right, where a new chord comes in from
    before: (slide) => shift - cw / 2 - gap - (slide.offsetWidth * scale) / 2,
  };
}

function layoutCarousel() {
  const slots = slotsFor(slides.current, slides.next);
  if (slides.current) setX(slides.current, slots.current);
  if (slides.next) setX(slides.next, slots.next);
  return slots;
}

/** Animates a slide out ('gone' = off to the left, 'fade' = where it is) and then removes it. */
function retire(slide, pos) {
  if (!slide) return;
  place(slide, pos);
  setTimeout(() => slide.remove(), SLIDE_MS + 100);
}

/**
 * Puts a chord in the middle of the stage. With `advance` (the chord changed in time), the
 * carousel turns: the current chord leaves to the left and the next one slides into its place.
 */
function showChord(id, advance = false) {
  displayedId = id;
  const chord = id ? CHORD_MAP.get(id) : null;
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
    const slots = layoutCarousel();
    setX(old, slots.before(old));
    retire(old, 'gone');
  } else if (!old || old.dataset.id !== key) {
    old?.remove();
    slides.current = makeSlide(id);
    place(slides.current, 'current');
    layoutCarousel();
  }

  el.chordAnnounce.textContent = chord ? chord.name : '';
  const tones = new Set(chord ? chord.notes.map((midi) => midi % 12) : []);
  chromaBars.forEach((bar, pc) => bar.parentElement.classList.toggle('tone', tones.has(pc)));
  liveKey = '';
  renderLive();
}

/** Shows the chord after this one, faded, in the slot to the right. */
function showNext(id) {
  nextShownId = id;
  const want = id && settings.showNext ? id : null;
  if (slides.next && slides.next.dataset.id === want) return;
  retire(slides.next, 'fade');
  slides.next = null;
  if (want) {
    const slide = makeSlide(want);
    place(slide, 'enter');
    setX(slide, slotsFor(slides.current, slide).beyond);
    void slide.offsetWidth; // commit the start position so the move animates
    slides.next = slide;
    place(slide, 'next');
  }
  layoutCarousel();
}

function setStatus(text) {
  el.status.textContent = text;
}

/**
 * Between runs no chord is shown: the stage shows the last run's results, or what Start
 * will do. The status line says what, if anything, stops a run from starting.
 */
function renderIdle() {
  if (phase !== 'idle') return;
  showChord(null);
  el.stage.classList.add('idle');
  el.stage.classList.toggle('results', Boolean(lastResult));
  el.stagePanel.hidden = false;
  el.stagePanel.replaceChildren(lastResult ? resultsPanel(lastResult) : readyPanel());
  const notice =
    settings.pool.length === 0
      ? 'Pick at least one chord to practise.'
      : micState === 'pending'
        ? 'Allow the microphone when your browser asks, so the trainer can hear you.'
        : micState === 'failed' && lastResult
          ? 'The trainer needs the microphone to hear you play. Open Settings (⚙) to try again.'
          : '';
  if (notice) setStatus(notice);
  else if (el.status.textContent === idleNotice) setStatus('');
  idleNotice = notice;
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function readyPanel() {
  const panel = make('div', 'ready');
  if (settings.pool.length === 0) {
    panel.append(make('p', 'ready-title', 'No chords picked'), make('p', 'ready-setup', 'Choose some in the Chords card.'));
    return panel;
  }
  const { mode, timeLimit, runLength } = settings;
  const setup = [
    mode === 'practice' ? 'Practice · no time limit' : `Challenge · ${formatSeconds(timeLimit)} per chord`,
    runLength ? `${runLength} chords` : 'endless',
    mode === 'challenge' && runLength ? `up to ${formatClock((timeLimit + GRACE) * runLength)}` : null,
    buzzDetectionOn() ? null : 'no buzz check',
  ];
  const chips = make('ul', 'ready-chords');
  chips.setAttribute('aria-label', 'Chords in this run');
  for (const chord of CHORDS) if (settings.pool.includes(chord.id)) chips.append(make('li', '', chord.name));
  panel.append(
    make('p', 'ready-title', 'Ready when you are'),
    make('p', 'ready-setup', setup.filter(Boolean).join(' · ')),
    make('p', 'ready-about', MODE_HINT[mode]),
    chips,
  );
  if (micState === 'off') {
    panel.append(make('p', 'ready-mic hint', 'Start turns on the microphone: allow it when your browser asks.'));
  } else if (micState === 'failed') {
    // Nothing can be scored without the microphone: say why, and offer to ask again.
    const problem = make('div', 'ready-mic');
    problem.append(make('p', 'error', micErrorText || 'The trainer needs the microphone to hear you play.'));
    if (!el.micEnable.hidden) {
      const retry = make('button', 'btn small', 'Try again');
      retry.type = 'button';
      retry.addEventListener('click', () => requestMic());
      problem.append(retry);
    }
    panel.append(problem);
  }
  return panel;
}

function makeResult(record, complete) {
  let best = 0;
  let streak = 0;
  for (const result of record.results) {
    streak = result === 'correct' ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  const previous = runs
    .slice(0, -1)
    .reverse()
    .find((r) => r.mode === record.mode && runSummary(r).averageTime !== null);
  return { record, complete, summary: runSummary(record), best, previousTime: previous ? runSummary(previous).averageTime : null };
}

/** Per chord in a run: attempts, how they went, and the average change time. Slowest first. */
function chordResults(record) {
  const byChord = new Map();
  const times = changeTimes(record);
  record.chords.forEach((id, i) => {
    const result = record.results[i];
    if (!result) return;
    const entry = byChord.get(id) ?? { id, attempts: 0, correct: 0, slow: 0, missed: 0, timeSum: 0, timed: 0 };
    entry.attempts++;
    if (result === 'correct') entry.correct++;
    else if (result === 'slow') entry.slow++;
    else entry.missed++;
    if (times[i] !== null) {
      entry.timeSum += times[i];
      entry.timed++;
    }
    byChord.set(id, entry);
  });
  return [...byChord.values()]
    .map((entry) => ({ ...entry, average: entry.timed ? entry.timeSum / entry.timed : null }))
    .sort((a, b) => (b.average ?? Infinity) - (a.average ?? Infinity) || b.missed - a.missed);
}

function heroStat(value, label, extra) {
  const stat = make('div', 'hero-stat');
  stat.append(make('span', 'hero-value', value), make('span', 'hero-label', label));
  if (extra) stat.append(extra);
  return stat;
}

function resultsPanel({ record, complete, summary, best, previousTime }) {
  const panel = make('div', 'results');
  const head = make('p', 'results-head');
  const count = `${summary.played} chord${summary.played === 1 ? '' : 's'}`;
  head.append(make('strong', '', complete ? 'Run complete' : 'Stopped early'), ` · ${runSetup(record)} · ${count}`);

  let delta = null;
  if (summary.averageTime !== null && previousTime !== null) {
    const diff = summary.averageTime - previousTime;
    delta =
      Math.abs(diff) < 0.05
        ? make('span', 'hero-delta', 'same as last run')
        : make('span', `hero-delta ${diff < 0 ? 'good' : ''}`, `${formatSeconds(Math.abs(diff))} ${diff < 0 ? 'faster' : 'slower'} than last run`);
  }
  const hero = make('div', 'results-hero');
  hero.append(
    heroStat(percent(summary.accuracy), `${summary.correct} of ${summary.scored} right`),
    heroStat(
      summary.averageTime === null ? '–' : formatSeconds(summary.averageTime),
      summary.timedOut ? `average change · misses count as ${formatSeconds(record.limit)}` : 'average change',
      delta,
    ),
    heroStat(String(best), 'best streak'),
  );

  // Bars: each chord's average change time, against the time allowed in a challenge.
  const rows = chordResults(record);
  const slowest = Math.max(0, ...rows.map((r) => r.average ?? 0));
  const scale = record.mode === 'challenge' && record.limit ? Math.max(record.limit, slowest) : Math.max(1, slowest);
  const list = make('ol', 'chord-bars');
  for (const row of rows) {
    const item = make('li', 'cb-row');
    const name = CHORD_MAP.get(row.id).name;
    const track = make('span', 'cb-track');
    const bar = make('span', 'cb-bar');
    bar.style.width = `${row.average === null ? 0 : Math.max(2, (100 * row.average) / scale).toFixed(1)}%`;
    track.append(bar);
    const status = row.missed ? 'bad' : row.slow ? 'slow' : 'good';
    const mark = { bad: '✗', slow: '◷', good: '✓' }[status];
    const score = make('span', `cb-score ${status}`, `${mark} ${row.correct}/${row.attempts}`);
    const detail = [`${row.correct} of ${row.attempts} right`];
    if (row.slow) detail.push(`${row.slow} too slow`);
    if (row.missed) detail.push(`${row.missed} missed`);
    score.setAttribute('aria-label', detail.join(', '));
    item.append(make('span', 'cb-name', name), track, make('span', 'cb-time', row.average === null ? '–' : formatSeconds(row.average)), score);
    list.append(item);
  }
  const chords = make('div', 'results-chords');
  chords.append(
    make('h3', 'sub-head', record.mode === 'challenge' && record.limit ? `By chord · average change out of ${formatSeconds(record.limit)}` : 'By chord · average change'),
    list,
  );

  panel.append(head, hero, chords);
  return panel;
}

// ---------- Settings ----------

const MODE_HINT = {
  challenge: 'Play each chord before time runs out. Get it right and the next one comes straight away.',
  practice: 'No time limit: each chord waits until you play it. Chords you miss or skip come back sooner.',
};

function setMode(mode) {
  if (phase === 'countin' || phase === 'playing') stop('Stopped: switched mode.');
  settings.mode = mode;
  renderMode();
  picker.configure(settings.pool, pickerOrder());
  renderIdle();
  saveSettings(settings);
}

function renderMode() {
  const { mode } = settings;
  setSegmented(el.modeSeg, mode);
  el.timeField.hidden = mode === 'practice';
  el.orderRow.hidden = mode === 'practice';
  el.stage.classList.toggle('practice', mode === 'practice');
  renderOrderHint();
}

function setTimeLimit(value) {
  settings.timeLimit = clampTime(Number.isFinite(value) ? value : settings.timeLimit);
  el.timeValue.textContent = formatSeconds(settings.timeLimit);
  saveSettings(settings);
  renderIdle();
}

function setRunLength(value) {
  settings.runLength = value;
  setSegmented(el.runSeg, value);
  renderIdle();
  if (run && phase !== 'idle') {
    // Applies to the run in progress too: it may now end sooner or later.
    run.planned = value;
    renderRunCount();
    if (attempt) {
      upcomingId = isLastChord(attempt.index) ? null : (upcomingId ?? picker.next(displayedId));
      showNext(upcomingId);
    }
  }
  saveSettings(settings);
}

function setShowChart(show) {
  settings.showChart = show;
  el.showChart.checked = show;
  el.stage.classList.toggle('no-chart', !show);
  showNext(nextShownId);
  layoutCarousel();
  saveSettings(settings);
}

function setShowNext(show) {
  settings.showNext = show;
  el.showNext.checked = show;
  showNext(nextShownId);
  saveSettings(settings);
}

function setOrder(order) {
  settings.order = order;
  setSegmented(el.orderSeg, order);
  picker.configure(settings.pool, pickerOrder());
  poolChanged(true);
  saveSettings(settings);
}

function renderOrderHint() {
  if (settings.mode === 'practice') {
    const weak = needsWork(settings.pool, cards).map((id) => CHORD_MAP.get(id).name);
    const parts = [
      'Practice picks chords by spaced repetition: ones you miss or skip come back within a few changes, and ones you’ve got are rested.',
    ];
    if (weak.length) parts.push(`Needs work: ${weak.join(', ')}.`);
    el.orderHint.textContent = parts.join(' ');
  } else if (settings.order === 'random') {
    el.orderHint.textContent = 'Shuffled. Every chord comes up once per round, never twice in a row.';
  } else {
    const names = settings.pool.map((id) => CHORD_MAP.get(id).name);
    const shown = names.length > 8 ? [...names.slice(0, 8), '…'] : names;
    el.orderHint.textContent = names.length
      ? `Loops in the order you picked them: ${shown.join(' → ')}`
      : 'Loops in the order you pick the chords.';
  }
}

function setGate(db) {
  settings.gateDb = db;
  el.gate.value = db;
  el.gateValue.textContent = `${db} dB`;
  el.meterGate.style.left = el.tunerMeterGate.style.left = `${meterPercent(db)}%`;
  if (mic) mic.gateDb = db;
  saveSettings(settings);
}

function setStrictness(level) {
  settings.strictness = level;
  setSegmented(el.strictSeg, level);
  liveKey = '';
  renderLive();
  saveSettings(settings);
}

function buildSegmented(container, options, value, onChange) {
  container.replaceChildren(
    ...options.map(({ value: optionValue, label }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.value = String(optionValue);
      button.addEventListener('click', () => onChange(optionValue));
      return button;
    }),
  );
  setSegmented(container, value);
}

function setSegmented(container, value) {
  for (const button of container.children) {
    button.setAttribute('aria-pressed', String(button.dataset.value === String(value)));
  }
}

// ---------- Chord pool ----------

function buildChordPool() {
  el.presets.replaceChildren(
    ...PRESETS.map((preset) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip preset';
      button.textContent = preset.label;
      button.addEventListener('click', () => setPool(preset.chords));
      return button;
    }),
  );

  el.chordGroups.replaceChildren(
    ...CATEGORIES.map((category) => {
      const ids = CHORDS.filter((c) => c.category === category.id).map((c) => c.id);
      const group = document.createElement('div');
      group.className = 'chord-group';
      group.innerHTML = `
        <div class="group-head">
          <span class="group-title">${category.label}</span>
          <button type="button" class="link" data-group="${category.id}"></button>
        </div>
        <div class="chips" role="group" aria-label="${category.label} chords"></div>`;
      group.querySelector('.link').addEventListener('click', () => {
        const allOn = ids.every((id) => settings.pool.includes(id));
        setPool(allOn ? settings.pool.filter((id) => !ids.includes(id)) : [...settings.pool, ...ids]);
      });
      group.querySelector('.chips').append(
        ...ids.map((id) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'chip';
          chip.dataset.id = id;
          chip.textContent = CHORD_MAP.get(id).name;
          chip.addEventListener('click', () => {
            setPool(settings.pool.includes(id) ? settings.pool.filter((x) => x !== id) : [...settings.pool, id]);
          });
          return chip;
        }),
      );
      return group;
    }),
  );
}

function setPool(ids) {
  settings.pool = [...new Set(ids)].filter((id) => CHORD_MAP.has(id));
  picker.configure(settings.pool, pickerOrder());
  renderPool();
  poolChanged(false);
  saveSettings(settings);
}

function renderPool() {
  for (const chip of el.chordGroups.querySelectorAll('.chip')) {
    chip.setAttribute('aria-pressed', String(settings.pool.includes(chip.dataset.id)));
  }
  for (const link of el.chordGroups.querySelectorAll('[data-group]')) {
    const ids = CHORDS.filter((c) => c.category === link.dataset.group).map((c) => c.id);
    link.textContent = ids.every((id) => settings.pool.includes(id)) ? 'Clear' : 'All';
  }
  const n = settings.pool.length;
  el.poolCount.textContent = `${n} selected`;
  el.startBtn.disabled = n === 0 && phase === 'idle';
  renderOrderHint();
}

function poolChanged(repick) {
  if (phase === 'countin' || phase === 'playing') {
    if (settings.pool.length === 0) {
      stop('Stopped: no chords selected.');
      return;
    }
    if (phase === 'countin') {
      if (!settings.pool.includes(displayedId)) showChord(picker.next(null));
    } else if (attempt && !isLastChord(attempt.index)) {
      upcomingId = picker.next(displayedId);
      showNext(upcomingId);
    }
  } else {
    renderIdle();
  }
}

// ---------- Microphone ----------

/** Asks for the microphone (or another input). Only on load, on "Try again", and to switch input. */
function requestMic(deviceId = settings.micDeviceId) {
  const request = enableMic(deviceId).finally(() => {
    if (micRequest === request) micRequest = null;
  });
  micRequest = request;
  return request;
}

async function enableMic(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia) {
    setMicState(
      'failed',
      'The microphone is only available when the app is opened from http://localhost or an https:// address.',
      false,
    );
    return;
  }
  ensureAudio();
  if (!mic) {
    mic = new MicListener(ctx, {
      onFrame: handleMicFrame,
      onEnded: () => micLost('The microphone was disconnected.'),
    });
  }
  mic.gateDb = settings.gateDb;
  mic.onsetThreshold = ONSET_THRESHOLD[settings.tone];
  setMicState('pending');
  try {
    await mic.start(deviceId || null);
  } catch (err) {
    if (deviceId && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
      settings.micDeviceId = null;
      return enableMic(null);
    }
    setMicState('failed', micErrorMessage(err));
    return;
  }
  settings.micDeviceId = mic.deviceId;
  saveSettings(settings);
  // The page was hidden while the browser was asking: keep it off until the page is back.
  if (document.hidden) {
    micAway = true;
    mic.stop();
    setMicState('off');
    return;
  }
  liveKey = '';
  setMicState('on');
  renderBuzzMeter();
  await refreshDevices();
}

/** The player is elsewhere: another window has focus, or the page is hidden. */
const away = () => document.hidden || !document.hasFocus();

/**
 * The player went elsewhere (another window or app, another tab, the screen locked): stop,
 * and let the microphone go, so it isn't held (or its indicator lit) while they're away.
 */
function leavePage() {
  const message = 'Stopped: the app was in the background.';
  if (phase === 'countin' || phase === 'playing') stop(message);
  rhythm.stop(message);
  pauseMic();
}

function pauseMic() {
  if (!mic?.active) return;
  micAway = true;
  mic.stop();
  liveChroma = null;
  liveNotes = null;
  liveBuzz = [];
  setMicState('off');
}

/** The player is back: listen again, unless the browser would have to ask (then Start asks). */
function resumeMic() {
  if (!micAway || away()) return;
  micAway = false;
  if (micState === 'off') startMicIfAllowed();
}

/** The microphone went away (unplugged, or the browser revoked it). */
function micLost(message) {
  // A phone may end the microphone itself when the app is switched away: that's a pause.
  if (away()) {
    pauseMic();
    return;
  }
  // Without the microphone nothing can be scored, so a run in progress stops.
  if (phase === 'countin' || phase === 'playing') stop(message);
  rhythm.stop(message);
  mic?.stop();
  liveChroma = null;
  liveNotes = null;
  liveBuzz = [];
  setMicState('failed', message);
}

/** Shows the microphone's state in the trainer and the tuner alike. */
function setMicState(state, error = '', canRetry = true) {
  micState = state;
  micErrorText = error;
  const on = state === 'on';
  // Browsers keep audio paused until the page is first clicked or a key is pressed.
  const paused = on && ctx?.state !== 'running';
  const badge = on ? (paused ? 'Paused' : 'Listening') : state === 'pending' ? 'Asking…' : 'Off';
  intro.mic(state, error);
  for (const node of [el.micBadge, el.tunerBadge]) {
    node.textContent = badge;
    node.classList.toggle('on', on && !paused);
  }
  for (const node of [el.micError, el.tunerMicError]) {
    node.textContent = error;
    node.hidden = !error;
  }
  for (const button of [el.micEnable, el.tunerMicEnable]) {
    button.hidden = !(state === 'off' || (state === 'failed' && canRetry));
    button.textContent = state === 'off' ? 'Turn on the microphone' : 'Try again';
  }
  el.settingsBtn.classList.toggle('alert', state === 'failed');
  el.micOffNote.hidden = el.tunerMicOffNote.hidden = state !== 'off';
  el.settingsBtn.setAttribute('aria-label', state === 'failed' ? 'Settings: the microphone is off' : 'Settings');
  el.micWaiting.hidden = el.tunerMicWaiting.hidden = state !== 'pending';
  el.micOff.hidden = el.tunerMicOff.hidden = on;
  el.micOn.hidden = el.tunerMicOn.hidden = !on;
  el.live.hidden = !on;
  liveKey = '';
  renderLive();
  if (view === 'tuner') {
    tuner.clear();
    renderTuner(idleTuner());
  }
  renderIdle();
}

function micErrorMessage(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone access was blocked. Allow it from the browser’s address bar, then try again.';
    case 'NotFoundError':
      return 'No microphone was found. Connect one and try again.';
    case 'NotReadableError':
      return 'The microphone is in use by another app. Close that app and try again.';
    default:
      return `Couldn’t start the microphone (${err?.message || err}).`;
  }
}

async function refreshDevices() {
  if (!mic?.active) return;
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  for (const select of [el.micDevice, el.tunerDevice]) {
    select.replaceChildren(
      ...devices.map((device, i) => {
        const option = document.createElement('option');
        option.value = device.deviceId;
        option.textContent = device.label || `Microphone ${i + 1}`;
        return option;
      }),
    );
    if (mic.deviceId) select.value = mic.deviceId;
  }
}

function handleMicFrame(frame) {
  if (calibration) calibration.push(frame.levelDb);
  if (intro.open) intro.frame(frame);
  if (view === 'tuner') {
    tunerFrame(frame);
    return;
  }
  el.meterFill.style.width = `${meterPercent(frame.levelDb)}%`;
  el.meterFill.classList.toggle('open', frame.voiced);
  if (frame.onset) {
    el.strumDot.classList.remove('flash');
    void el.strumDot.offsetWidth;
    el.strumDot.classList.add('flash');
  }
  meterDistortion(frame, view === 'rhythm' ? rhythm.chordAt(frame) : phase === 'playing' ? displayedId : null);
  if (view === 'rhythm') {
    rhythm.frame(frame);
    return;
  }

  if (phase === 'playing' && attempt) {
    const verdict = attemptJudge.addFrame(frame, inputLatency());
    if (verdict) completeAttempt(verdict);
  }

  if (frame.buzzDb != null) {
    liveBuzz.push(frame.buzzDb);
    if (liveBuzz.length > LIVE_BUZZ_FRAMES) liveBuzz.shift();
  }
  if (frame.voiced) {
    liveChroma = liveChroma ? blend(liveChroma, frame.chroma) : Float64Array.from(frame.chroma);
    liveNotes = frame.notes;
    quietFrames = 0;
  } else if (++quietFrames > LIVE_HOLD_FRAMES) {
    liveChroma = null;
    liveNotes = null;
    liveBuzz = [];
  }
  renderLive();
  renderBuzzMeter();
}

function blend(previous, next) {
  const out = new Float64Array(12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    out[i] = 0.5 * previous[i] + 0.5 * next[i];
    sum += out[i] * out[i];
  }
  const norm = Math.sqrt(sum) || 1;
  return out.map((v) => v / norm);
}

/**
 * Best guess at what was played. Voicings that differ by one string (G / G7) score
 * almost the same, so among near-ties prefer a chord that is being practised.
 */
function heardChord(ranked) {
  const best = ranked[0];
  if (!best) return null;
  const near = ranked.filter((r) => r.score >= best.score - 0.02);
  return near.find((r) => settings.pool.includes(r.id)) ?? best;
}

const meterPercent = (db) => Math.min(100, Math.max(0, ((db + 90) / 90) * 100));

function renderLive() {
  if (!mic?.active) return;
  if (ctx?.state !== 'running') {
    setLive('idle', 'Click anywhere to start listening');
    return;
  }
  const max = liveChroma ? Math.max(...liveChroma) : 0;
  chromaBars.forEach((bar, i) => bar.style.setProperty('--h', max ? (liveChroma[i] / max).toFixed(3) : '0'));

  if (!liveChroma) {
    liveOkSince = null;
    el.hearing.textContent = '—';
    setLive('idle', phase === 'idle' ? 'Strum to test the microphone' : 'Listening…');
    return;
  }

  const level = judgeLevel();
  const result = judgeChroma(liveChroma, displayedId, templates, level, liveNotes);
  // As in judging: the first moments of a strum haven't reached every string yet.
  const now = performance.now() / 1000;
  liveOkSince = result.ok ? (liveOkSince ?? now) : null;
  const best = heardChord(result.ranked);
  const bestName = CHORD_MAP.get(best.id).name;
  el.hearing.textContent =
    best.score >= CONFIDENT_MATCH ? `${bestName} · ${Math.round(best.score * 100)}% match` : 'not sure';

  // Until the chord on screen is strummed, the analyser hears the previous one ringing on.
  if (phase === 'playing' && attempt && !attemptJudge.strummed) setLive('idle', 'Listening…');
  else if (!displayedId) setLive('idle', `Sounds like ${bestName}`);
  else if (result.ok && now - liveOkSince < STRUM_SPAN) setLive('idle', 'Listening…');
  else if (result.ok && isBuzzingNow()) setLive('warn', '≈ Buzzing: press right behind the fret');
  else if (result.ok) setLive('good', '✓ Sounds right');
  else if (result.chordOk && result.missing.length) setLive('warn', `Almost: ${describeStrings(result.missing)} ${result.missing.length > 1 ? "aren't" : "isn't"} sounding`);
  else if (result.chordOk && result.extra.length) setLive('warn', `Almost: mute ${describeStrings(result.extra)}`);
  else if (result.chordOk && result.stray.length) setLive('warn', `Almost: ${describeNotes(result.stray)} ${new Set(result.stray.map((m) => m % 12)).size > 1 ? 'are' : 'is'} ringing`);
  else if (best.score >= CONFIDENT_MATCH) setLive('bad', `Sounds like ${bestName}`);
  else setLive('bad', 'Not clear: let every string ring');
}

function setLive(kind, text) {
  const key = `${kind}|${text}`;
  if (key === liveKey) return;
  liveKey = key;
  el.live.className = `live ${kind}`;
  el.live.textContent = text;
}

// ---------- Tone (clean or distorted) ----------

const TONE_HINT = {
  clean: 'Acoustic, or electric through a clean amp.',
  distorted:
    "Overdriven electric. Distortion adds notes of its own, so the app hears fewer mistakes, and heavy distortion can make it reject chords you played right. For the most accurate judging, turn the gain down, or give the app your guitar's dry signal (DI) and choose Clean. Buzz detection is off, since distortion sounds like fret buzz.",
};

function setTone(tone) {
  settings.tone = tone;
  setSegmented(el.toneSeg, tone);
  el.toneHint.textContent = TONE_HINT[tone];
  el.toneHint.classList.toggle('warn', tone === 'distorted');
  if (mic) mic.onsetThreshold = ONSET_THRESHOLD[tone];
  if (mic?.onsets) mic.onsets.threshold = ONSET_THRESHOLD[tone];
  renderBuzzPanel();
  distortion.reset();
  saveSettings(settings);
  liveKey = '';
  renderLive();
  renderToneAlert();
  renderIdle();
}

/** Measures the distortion on frames where the chord being played is recognised. */
function meterDistortion(frame, chordId) {
  if (!chordId || !frame.voiced) return;
  const result = judgeChroma(frame.chroma, chordId, templates, judgeLevel(), frame.notes);
  if (!result.chordOk) return;
  distortion.add(frame.notes, templates.find((t) => t.id === chordId).voicing);
  renderToneAlert();
}

/**
 * Warns when the guitar sounds more distorted than the tone setting allows for: on Clean,
 * that distortion is being counted as mistakes; on Distorted, that it is heavy enough to
 * make judging unreliable.
 */
function renderToneAlert() {
  const reading = distortion.reading;
  let alert = null;
  if (settings.tone === 'clean' && (reading === 'distorted' || reading === 'heavy')) {
    alert = {
      key: 'clean-distorted',
      text: 'Your guitar sounds distorted. Distortion adds notes of its own, which the app counts as mistakes on a clean tone.',
      action: 'Switch tone to Distorted',
    };
  } else if (settings.tone === 'distorted' && reading === 'heavy') {
    alert = {
      key: 'heavy',
      text: "Heavy distortion: the app can't hear every mistake, and may reject chords you played right. If judging seems off, turn the gain down, or give the app your guitar's dry signal and choose a clean tone.",
      action: null,
    };
  }
  const show = alert && !dismissedAlerts.has(alert.key) && view !== 'tuner';
  el.toneAlert.hidden = !show;
  if (!show) return;
  el.toneAlert.dataset.key = alert.key;
  if (el.toneAlertText.textContent !== alert.text) el.toneAlertText.textContent = alert.text;
  el.toneAlertAction.hidden = !alert.action;
  el.toneAlertAction.textContent = alert.action ?? '';
}

// ---------- Buzz detection ----------

function currentBuzzThreshold() {
  return buzzThreshold(settings.buzzBaseline, settings.buzzSensitivity);
}

const liveBuzzLevel = () => (liveBuzz.length >= 3 ? median(liveBuzz) : null);

function isBuzzingNow() {
  const level = liveBuzzLevel();
  return buzzDetectionOn() && level != null && level > currentBuzzThreshold();
}

const buzzPercent = (db) => Math.min(100, Math.max(0, ((db - BUZZ_FLOOR_DB) / 80) * 100));

function renderBuzzMeter() {
  if (!buzzDetectionOn() || !mic?.active) return;
  const level = liveBuzzLevel();
  const threshold = currentBuzzThreshold();
  el.buzzFill.style.width = `${level == null ? 0 : buzzPercent(level)}%`;
  el.buzzFill.classList.toggle('open', level != null && level <= threshold);
  el.buzzFill.classList.toggle('over', level != null && level > threshold);
  el.buzzMark.style.left = `${buzzPercent(threshold)}%`;

  const learned = settings.buzzBaseline.length;
  let status;
  if (learned < BASELINE_MIN_SAMPLES) {
    status = `Learning your clean sound from correctly played chords (${learned}/${BASELINE_MIN_SAMPLES}). Until then only obvious buzz is flagged.`;
  } else if (level == null) {
    status = 'Strum to measure. The line marks where buzz starts counting.';
  } else {
    status = level > threshold ? 'Buzzing.' : 'Clean.';
  }
  if (el.buzzStatus.textContent !== status) el.buzzStatus.textContent = status;
}

function learnBuzz(verdict) {
  // Chords that were played right teach the trainer what your clean sound looks like.
  if (verdict.buzzDb == null || (verdict.result !== 'correct' && verdict.result !== 'buzz')) return;
  settings.buzzBaseline = [...settings.buzzBaseline, Math.round(verdict.buzzDb * 10) / 10].slice(-BASELINE_MAX_SAMPLES);
  saveSettings(settings);
}

function renderBuzzPanel() {
  el.buzzOff.hidden = buzzDetectionOn();
  el.buzzControls.hidden = !buzzDetectionOn();
  renderBuzzMeter();
}

function setBuzzSensitivity(level) {
  settings.buzzSensitivity = level;
  setSegmented(el.buzzSeg, level);
  liveKey = '';
  renderBuzzMeter();
  saveSettings(settings);
}

function relearnBuzz() {
  settings.buzzBaseline = [];
  saveSettings(settings);
  renderBuzzMeter();
}

async function calibrate() {
  if (!mic?.active || calibration) return;
  calibration = [];
  el.calibrate.disabled = true;
  el.calibrate.textContent = 'Listening to the room…';
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const levels = calibration.sort((a, b) => a - b);
  calibration = null;
  el.calibrate.disabled = false;
  el.calibrate.textContent = 'Calibrate (stay quiet for 2 s)';
  if (levels.length === 0) return;
  const noise = levels[Math.floor(levels.length * 0.9)];
  setGate(Math.round(Math.min(-25, Math.max(-80, noise + 8))));
}

function buildChromaBars() {
  el.chromaBars.innerHTML = PITCH_NAMES.map(
    (name) => `<div class="chroma-col"><div class="chroma-bar"><span></span></div><span class="chroma-label">${name}</span></div>`,
  ).join('');
  chromaBars = [...el.chromaBars.querySelectorAll('.chroma-bar')];
}

// ---------- Score ----------

function emptyStats() {
  return { total: 0, correct: 0, streak: 0, best: 0, timeSum: 0, timed: 0, perChord: new Map(), history: [] };
}

function handleVerdict(verdict) {
  stats.total++;
  const entry = stats.perChord.get(verdict.chordId) ?? { attempts: 0, correct: 0 };
  entry.attempts++;
  if (verdict.result === 'correct') {
    stats.correct++;
    stats.streak++;
    stats.best = Math.max(stats.best, stats.streak);
    entry.correct++;
  } else {
    stats.streak = 0;
  }
  // In a challenge, a chord whose time ran out counts as taking the whole limit.
  const time = run ? changeTime(run, verdict.result, verdict.time) : verdict.time;
  if (time !== null) {
    stats.timeSum += time;
    stats.timed++;
  }
  stats.perChord.set(verdict.chordId, entry);
  learnBuzz(verdict);
  // Every scored chord, in either mode, feeds the spaced-repetition card practice mode picks from.
  const card = review(cards[verdict.chordId], verdict.result, Date.now() / 1000, verdict.time);
  cards = { ...cards, [verdict.chordId]: card };
  saveCards(cards);
  if (settings.mode === 'practice') renderOrderHint();
  stats.history.push(verdict);
  if (stats.history.length > HISTORY_SIZE) stats.history.shift();

  el.lastVerdict.className = `last-verdict ${verdict.result}`;
  el.lastVerdict.textContent = verdictText(verdict);
  renderScore();
}

function verdictText(verdict) {
  const name = CHORD_MAP.get(verdict.chordId).name;
  if (verdict.result === 'correct') return `✓ ${name} · ${formatSeconds(verdict.time)}`;
  if (verdict.result === 'slow') return `${name}: ${formatSeconds(verdict.time)}, too slow`;
  if (verdict.result === 'silent') return `${name}: nothing heard`;
  if (verdict.result === 'skipped') return `${name}: skipped`;
  if (verdict.result === 'buzz') return `≈ ${name}: buzzing`;
  if (verdict.missing?.length) return `✗ ${name}: ${describeStrings(verdict.missing)} missing`;
  if (verdict.extra?.length) return `✗ ${name}: ${describeStrings(verdict.extra)} should be muted`;
  if (verdict.stray?.length) return `✗ ${name}: ${describeNotes(verdict.stray)}`;
  const best = heardChord(verdict.ranked);
  const heard = best && best.score >= CONFIDENT_MATCH ? CHORD_MAP.get(best.id).name : 'unclear';
  return `✗ ${name} (heard ${heard})`;
}

function renderScore() {
  el.scoreAccuracy.textContent = stats.total ? `${Math.round((100 * stats.correct) / stats.total)}%` : '–';
  el.scoreCorrect.textContent = `${stats.correct}/${stats.total}`;
  el.scoreStreak.textContent = stats.streak;
  el.scoreBest.textContent = stats.best;
  el.scoreTime.textContent = stats.timed ? formatSeconds(stats.timeSum / stats.timed) : '–';
  el.scoreEmpty.hidden = stats.total > 0;

  el.history.replaceChildren(
    ...stats.history.map((v) => {
      const item = document.createElement('li');
      item.className = v.result;
      item.textContent = CHORD_MAP.get(v.chordId).name;
      item.title = verdictText(v);
      return item;
    }),
  );

  const trouble = [...stats.perChord.entries()]
    .filter(([, e]) => e.attempts >= 2 && e.correct < e.attempts)
    .sort(([, a], [, b]) => a.correct / a.attempts - b.correct / b.attempts || b.attempts - a.attempts)
    .slice(0, 5);
  el.trouble.innerHTML = trouble.length
    ? `<span>Needs work</span>${trouble
        .map(([id, e]) => `<span class="trouble-item"><strong>${CHORD_MAP.get(id).name}</strong>${e.correct}/${e.attempts}</span>`)
        .join('')}`
    : '';
}

function resetScore() {
  stats = emptyStats();
  el.lastVerdict.className = 'last-verdict';
  el.lastVerdict.textContent = '';
  renderScore();
}

// ---------- History ----------

const RESULT_LABEL = {
  correct: 'right',
  slow: 'too slow',
  wrong: 'wrong',
  buzz: 'buzzing',
  silent: 'nothing heard',
  skipped: 'skipped',
};
const STATUS_LABEL = { missed: 'Needs work', learning: 'Learning', solid: 'Solid', new: 'Not scored yet' };
const ORDER_LABEL = { random: 'Shuffle', sequential: 'In order', focus: 'Focus' };

const formatSeconds = (seconds) => `${seconds.toFixed(1)} s`;

/** How a run was set up, e.g. "Challenge · 3.0 s" or "Practice · 2.5 s target". */
function runSetup(record) {
  if (record.limit === null) return `${record.bpm} BPM × ${record.beats}`; // from the metronome version
  return record.mode === 'practice' ? 'Practice' : `Challenge · ${formatSeconds(record.limit)}`;
}

function formatClock(seconds) {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function formatTotal(seconds) {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function formatWhen(ms) {
  const date = new Date(ms);
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return `Today ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday ${time}`;
  return `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${time}`;
}

const percent = (value) => (value === null ? '–' : `${Math.round(value * 100)}%`);

function renderHistory() {
  const hasRuns = runs.length > 0;
  el.historyEmpty.hidden = hasRuns;
  el.historyBody.hidden = !hasRuns;
  el.historyActions.hidden = !hasRuns && Object.keys(cards).length === 0;
  if (!hasRuns) return;

  const totals = historyTotals(runs);
  el.totalRuns.textContent = totals.runs;
  el.totalTime.textContent = formatTotal(totals.seconds);
  el.totalChords.textContent = totals.chords;
  el.recentAccuracy.textContent = percent(totals.recentAccuracy);

  renderTrend();
  renderRunList();
  renderChordProgress();
}

/** Column chart of the average change time in recent runs; hover or focus a column for details. */
function renderTrend() {
  const timed = runs.filter((r) => runSummary(r).averageTime !== null).slice(-TREND_RUNS);
  el.trend.hidden = timed.length < 2;
  el.trendTip.hidden = true;
  if (timed.length < 2) return;

  const slowest = Math.max(...timed.map((r) => runSummary(r).averageTime));
  const top = Math.max(2, Math.ceil(slowest)); // whole seconds, at least 2
  const plot = document.createElement('div');
  plot.className = 'trend-chart';
  plot.innerHTML = `
    <div class="trend-axis" aria-hidden="true"><span>${top} s</span><span>${top / 2} s</span><span>0 s</span></div>
    <div class="trend-area">
      <div class="trend-grid" aria-hidden="true"><span></span><span></span><span></span></div>
      <div class="trend-cols"></div>
    </div>`;
  const cols = plot.querySelector('.trend-cols');
  timed.forEach((record, i) => {
    const summary = runSummary(record);
    const value = summary.averageTime;
    const col = document.createElement('button');
    col.type = 'button';
    col.className = 'trend-col';
    col.style.setProperty('--v', (value / top).toFixed(3));
    const detail = `per change · ${summary.correct}/${summary.scored} right · ${formatWhen(record.started)} · ${runSetup(record)}`;
    col.setAttribute('aria-label', `${formatSeconds(value)} ${detail}`);
    const bar = document.createElement('span');
    bar.className = 'trend-bar';
    col.append(bar);
    if (i === timed.length - 1) {
      // Label only the latest run; the axis and the tooltip carry the rest.
      const label = document.createElement('span');
      label.className = 'trend-label';
      label.textContent = formatSeconds(value);
      col.append(label);
    }
    const show = () => showTrendTip(col, value / top, formatSeconds(value), detail);
    col.addEventListener('pointerenter', show);
    col.addEventListener('focus', show);
    col.addEventListener('pointerleave', hideTrendTip);
    col.addEventListener('blur', hideTrendTip);
    cols.append(col);
  });
  el.trendPlot.replaceChildren(plot);
}

/** Shows a run's details just above its column. */
function showTrendTip(col, height, value, detail) {
  const tip = el.trendTip;
  const strong = document.createElement('strong');
  strong.textContent = value;
  tip.replaceChildren(strong, document.createTextNode(` ${detail}`));
  tip.hidden = false;
  const figure = el.trend.getBoundingClientRect();
  const rect = col.getBoundingClientRect();
  const half = tip.offsetWidth / 2;
  const centre = rect.left + rect.width / 2 - figure.left;
  tip.style.left = `${Math.min(figure.width - half, Math.max(half, centre))}px`;
  tip.style.top = `${rect.top - figure.top + (1 - height) * rect.height - 6}px`;
}

function hideTrendTip() {
  el.trendTip.hidden = true;
}

function renderRunList() {
  el.runList.replaceChildren(
    ...runs
      .slice(-RECENT_RUNS)
      .reverse()
      .map((record) => {
        const summary = runSummary(record);
        const item = document.createElement('li');
        item.className = 'run-item';

        const main = document.createElement('div');
        main.className = 'run-main';
        const when = document.createElement('span');
        when.className = 'run-when';
        when.textContent = formatWhen(record.started);
        const meta = document.createElement('span');
        meta.className = 'run-meta';
        const bits = [`${summary.played} chord${summary.played === 1 ? '' : 's'}`, runSetup(record)];
        if (record.mode !== 'practice') bits.push(ORDER_LABEL[record.order] ?? record.order);
        if (summary.averageTime !== null) bits.push(`${formatSeconds(summary.averageTime)} per change`);
        if (!record.hard) bits.push('no buzz check');
        if (!record.complete && record.planned) bits.push('stopped early');
        meta.textContent = bits.join(' · ');
        main.append(when, meta);

        const strip = document.createElement('ol');
        strip.className = 'run-strip';
        strip.setAttribute('aria-hidden', 'true');
        record.chords.forEach((id, i) => {
          const tick = document.createElement('li');
          const result = record.results[i];
          tick.className = result ?? 'unscored';
          const time = record.times[i] === null ? '' : `, ${formatSeconds(record.times[i])}`;
          tick.title = `${CHORD_MAP.get(id).name}: ${result ? RESULT_LABEL[result] : 'not scored'}${time}`;
          strip.append(tick);
        });

        const score = document.createElement('span');
        score.className = 'run-score';
        score.textContent = summary.scored ? percent(summary.accuracy) : formatClock(record.seconds);
        score.title = summary.scored ? `${summary.correct} of ${summary.scored} right` : 'Not scored';

        item.append(main, strip, score);
        return item;
      }),
  );
}

/** Every chord that has been scored or is being practised, weakest first. */
function renderChordProgress() {
  const rank = { missed: 0, learning: 1, new: 2, solid: 3 };
  const ids = CHORDS.map((c) => c.id).filter((id) => cards[id] || settings.pool.includes(id));
  el.chordProgressWrap.hidden = Object.keys(cards).length === 0;
  ids.sort((a, b) => rank[cardStatus(cards[a])] - rank[cardStatus(cards[b])] || (cards[a]?.ease ?? 9) - (cards[b]?.ease ?? 9));
  el.chordProgress.replaceChildren(
    ...ids.map((id) => {
      const card = cards[id];
      const status = cardStatus(card);
      const item = document.createElement('li');
      item.className = `progress-chip ${status}`;
      const key = document.createElement('span');
      key.className = `key ${status}`;
      const name = document.createElement('strong');
      name.textContent = CHORD_MAP.get(id).name;
      const value = document.createElement('span');
      const time = averageTime(card);
      value.textContent = time === null ? '–' : formatSeconds(time);
      item.append(key, name, value);
      item.title = card?.seen
        ? `${STATUS_LABEL[status]}: ${card.correct} of ${card.seen} right overall, ${card.reps} in a row now` +
          (time === null ? '' : `; ${formatSeconds(time)} per change on average`)
        : STATUS_LABEL[status];
      return item;
    }),
  );
}

function exportHistory() {
  const data = exportData(settings, runs, cards);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `chord-dojo-history-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function confirmClearHistory() {
  const ok = window.confirm(
    'Delete all saved runs and chord progress from this browser? Your settings are kept. This can’t be undone.',
  );
  if (!ok) return;
  clearHistory();
  runs = [];
  cards = {};
  renderHistory();
  renderOrderHint();
}

// ---------- Tuner ----------

const STRING_LABELS = ['low E', 'A', 'D', 'G', 'B', 'high E'];
const noteLabel = (midi) => {
  const note = noteOf(midiToHz(midi));
  return `${note.name}${note.octave}`;
};
const VIEWS = ['trainer', 'rhythm', 'tuner'];
const viewFromHash = () => (location.hash === '#tuner' ? 'tuner' : location.hash === '#rhythm' ? 'rhythm' : 'trainer');
const idleTuner = () => ({ heard: false, target: tuner.locked, tuned: tuner.tuned });

const TABS = { trainer: 'tabTrainer', rhythm: 'tabRhythm', tuner: 'tabTuner' };
const VIEW_NAMES = { trainer: 'Chords', rhythm: 'Rhythm', tuner: 'Tuner' };

function setView(next, updateHash = true) {
  if (next !== 'trainer' && (phase === 'countin' || phase === 'playing')) stop('Stopped: switched views.');
  if (next !== 'rhythm') rhythm.stop('Stopped: switched views.');
  view = next;
  document.body.dataset.view = view;
  el.trainerView.hidden = view !== 'trainer';
  el.rhythmView.hidden = view !== 'rhythm';
  el.tunerView.hidden = view !== 'tuner';
  for (const [name, id] of Object.entries(TABS)) el[id].setAttribute('aria-checked', String(name === view));
  el.viewName.textContent = VIEW_NAMES[view];
  if (updateHash) history.replaceState(null, '', view === 'trainer' ? location.pathname + location.search : `#${view}`);
  renderToneAlert();
  if (view === 'tuner') {
    tuner.clear();
    renderTuner(idleTuner());
  } else {
    liveKey = '';
    renderLive();
  }
}

// ---------- View menu ----------

const viewItems = () => VIEWS.map((name) => el[TABS[name]]);
const viewMenuOpen = () => !el.viewMenu.hidden;

function openViewMenu(focus = view) {
  el.viewMenu.hidden = false;
  el.viewBtn.setAttribute('aria-expanded', 'true');
  el[TABS[focus]].focus();
}

function closeViewMenu(refocus = true) {
  if (!viewMenuOpen()) return;
  el.viewMenu.hidden = true;
  el.viewBtn.setAttribute('aria-expanded', 'false');
  if (refocus) el.viewBtn.focus();
}

function pickView(name) {
  closeViewMenu();
  if (name !== view) setView(name);
}

function handleViewButtonKey(event) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  event.stopPropagation(); // not the trainer's time keys
  openViewMenu(event.key === 'ArrowUp' ? VIEWS.at(-1) : view);
}

function handleViewMenuKey(event) {
  event.stopPropagation(); // the views' own shortcuts don't apply in the menu
  if (event.key === 'Tab') return closeViewMenu(); // and focus moves on from the button
  if (event.key === 'Escape') {
    event.preventDefault();
    return closeViewMenu();
  }
  const items = viewItems();
  const at = items.indexOf(document.activeElement);
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
  if (to === undefined) return; // Enter and Space click the item
  event.preventDefault();
  items[(to + items.length) % items.length].focus();
}

function buildTuner() {
  const ticks = [];
  for (let cents = -50; cents <= 50; cents += 5) {
    const tick = document.createElement('span');
    tick.className = cents % 25 === 0 ? 'tick major' : 'tick';
    tick.style.left = `${cents + 50}%`;
    ticks.push(tick);
  }
  el.gaugeTicks.replaceChildren(...ticks);

  const make = (index, name, note, label) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = index === null ? 'string auto' : 'string';
    const nameEl = document.createElement('span');
    nameEl.className = 'string-name';
    nameEl.textContent = name;
    const noteEl = document.createElement('span');
    noteEl.className = 'string-note';
    noteEl.textContent = note;
    button.append(nameEl, noteEl);
    button.dataset.label = label;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => lockString(index));
    return button;
  };
  stringButtons = [
    make(null, 'Auto', 'nearest', 'Auto: tune whichever string is played'),
    ...STRING_MIDI.map((midi, i) => make(i, STRING_NAMES[i], noteLabel(midi), `${STRING_LABELS[i]} string, ${noteLabel(midi)}`)),
  ];
  el.tunerStrings.replaceChildren(...stringButtons);
  renderStrings(idleTuner());
}

function lockString(index) {
  tuner.lock(index === tuner.locked ? null : index);
  renderTuner(idleTuner());
}

function setA4(value) {
  const a4 = Math.min(A4_MAX, Math.max(A4_MIN, Math.round(value)));
  settings.a4 = a4;
  saveSettings(settings);
  if (tuner.a4 !== a4) tuner.setA4(a4);
  el.a4Value.textContent = `A4 = ${a4} Hz`;
  el.a4Down.disabled = a4 <= A4_MIN;
  el.a4Up.disabled = a4 >= A4_MAX;
  if (view === 'tuner') renderTuner(idleTuner());
}

function tunerFrame(frame) {
  const loud = frame.levelDb > settings.gateDb;
  el.tunerMeterFill.style.width = `${meterPercent(frame.levelDb)}%`;
  el.tunerMeterFill.classList.toggle('open', loud);
  const pitch = loud ? detectPitch(frame.samples, ctx.sampleRate) : null;
  renderTuner(tuner.update(pitch?.hz ?? null, frame.time));
}

function renderTuner(state) {
  const { heard, target } = state;
  el.tuner.classList.toggle('idle', !heard);
  el.tuner.classList.toggle('in-tune', Boolean(heard && state.inTune));
  if (heard) {
    el.tunerName.textContent = state.note.name;
    el.tunerName.classList.remove('empty');
    el.tunerOctave.textContent = state.note.octave;
    el.tunerHz.textContent = `${state.hz.toFixed(1)} Hz`;
    el.tunerNeedle.style.setProperty('--pos', (Math.min(50, Math.max(-50, state.cents)) / 100 + 0.5).toFixed(4));
    el.tunerNeedle.classList.toggle('pinned', Math.abs(state.cents) > 50);
    el.tunerReadout.textContent = tunerAdvice(state);
  } else {
    // Nothing heard: show the string that is wanted, if one was chosen.
    const note = target === null ? null : noteOf(midiToHz(STRING_MIDI[target], tuner.a4), tuner.a4);
    el.tunerName.textContent = note ? note.name : '–';
    el.tunerName.classList.toggle('empty', !note);
    el.tunerOctave.textContent = note ? note.octave : '';
    el.tunerHz.textContent = note ? `${midiToHz(STRING_MIDI[target], tuner.a4).toFixed(1)} Hz` : '\u00a0';
    el.tunerNeedle.style.setProperty('--pos', '0.5');
    el.tunerNeedle.classList.remove('pinned');
    el.tunerReadout.textContent = !mic?.active
      ? ''
      : ctx?.state !== 'running'
        ? 'Click anywhere to start listening.'
        : target === null
        ? 'Play one string and let it ring.'
        : `Play the ${STRING_LABELS[target]} string.`;
  }
  renderStrings(state);
}

function tunerAdvice({ cents, inTune, target }) {
  if (inTune) return `✓ In tune (${STRING_LABELS[target]} string)`;
  const off = Math.abs(cents);
  const amount = off >= 100 ? `${(off / 100).toFixed(1)} semitones` : `${Math.round(off)} ¢`;
  return cents < 0
    ? `${amount} low: tighten the ${STRING_LABELS[target]} string`
    : `${amount} high: loosen the ${STRING_LABELS[target]} string`;
}

function renderStrings(state) {
  stringButtons.forEach((button, i) => {
    const index = i === 0 ? null : i - 1;
    button.setAttribute('aria-pressed', String(tuner.locked === index));
    if (index === null) return;
    const tuned = state.tuned.has(index);
    button.classList.toggle('target', Boolean(state.heard) && state.target === index);
    if (button.classList.contains('tuned') !== tuned) {
      button.classList.toggle('tuned', tuned);
      button.setAttribute('aria-label', `${button.dataset.label}${tuned ? ', in tune' : ''}`);
      if (tuned) {
        el.tunerAnnounce.textContent =
          state.tuned.size === STRING_MIDI.length ? 'All six strings in tune.' : `${STRING_LABELS[index]} string in tune.`;
      }
    }
  });
}

// ---------- Misc ----------

async function requestWakeLock() {
  try {
    wakeLock = await navigator.wakeLock?.request('screen');
  } catch {
    wakeLock = null; // not supported or denied; the screen may dim during long sessions
  }
}

function releaseWakeLock() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

function handleKeydown(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (intro.open) return; // the intro's own buttons only
  const target = event.target;
  const tag = target.tagName;
  const isRange = tag === 'INPUT' && target.type === 'range';
  const typing = tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && !['range', 'checkbox'].includes(target.type));
  if (typing) return;

  if (view === 'rhythm' && event.code === 'Space' && !el.settingsDialog.open) {
    if (tag === 'BUTTON' || (tag === 'INPUT' && target.type === 'checkbox')) return; // native activation
    event.preventDefault();
    rhythm.toggle();
    return;
  }
  if (view !== 'trainer' || el.settingsDialog.open) return; // the shortcuts below belong to the trainer

  if (event.code === 'Space') {
    if (tag === 'BUTTON' || (tag === 'INPUT' && target.type === 'checkbox')) return; // native activation
    event.preventDefault();
    toggle();
  } else if (event.key === 'h' || event.key === 'H') {
    setShowChart(!settings.showChart);
  } else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !isRange && settings.mode === 'challenge') {
    event.preventDefault();
    const step = event.shiftKey ? 2 * TIME_STEP : TIME_STEP;
    setTimeLimit(settings.timeLimit + (event.key === 'ArrowUp' ? step : -step));
  } else if (event.key === 'ArrowRight' && !isRange) {
    event.preventDefault();
    skipChord();
  }
}

function bindEvents() {
  el.startBtn.addEventListener('click', toggle);
  el.exportHistory.addEventListener('click', exportHistory);
  el.clearHistory.addEventListener('click', confirmClearHistory);
  el.skipBtn.addEventListener('click', skipChord);
  el.timeDown.addEventListener('click', () => setTimeLimit(settings.timeLimit - TIME_STEP));
  el.timeUp.addEventListener('click', () => setTimeLimit(settings.timeLimit + TIME_STEP));
  el.showChart.addEventListener('change', () => setShowChart(el.showChart.checked));
  el.showNext.addEventListener('change', () => setShowNext(el.showNext.checked));
  el.countIn.addEventListener('change', () => {
    settings.countIn = el.countIn.checked;
    saveSettings(settings);
  });
  el.volume.addEventListener('input', () => {
    settings.volume = Number(el.volume.value);
    saveSettings(settings);
  });
  el.volume.addEventListener('change', () => {
    ensureAudio();
    cue('success'); // let the new level be heard
  });

  el.viewBtn.addEventListener('click', () => (viewMenuOpen() ? closeViewMenu() : openViewMenu()));
  el.viewBtn.addEventListener('keydown', handleViewButtonKey);
  el.viewMenu.addEventListener('keydown', handleViewMenuKey);
  for (const item of viewItems()) item.addEventListener('click', () => pickView(item.dataset.view));
  document.addEventListener('pointerdown', (event) => {
    if (!el.viewMenuWrap.contains(event.target)) closeViewMenu(false);
  });
  el.viewMenu.addEventListener('focusout', (event) => {
    if (!el.viewMenuWrap.contains(event.relatedTarget)) closeViewMenu(false);
  });
  el.rhythmStart.addEventListener('click', () => rhythm.toggle());
  el.rhythmProgression.addEventListener('change', () => rhythm.set('progression', el.rhythmProgression.value));
  el.rhythmPattern.addEventListener('change', () => rhythm.set('pattern', el.rhythmPattern.value));
  el.bpmDown.addEventListener('click', () => rhythm.set('bpm', clampBpm(settings.bpm - BPM_STEP)));
  el.bpmUp.addEventListener('click', () => rhythm.set('bpm', clampBpm(settings.bpm + BPM_STEP)));
  window.addEventListener('hashchange', () => setView(viewFromHash(), false));
  el.a4Down.addEventListener('click', () => setA4(settings.a4 - 1));
  el.a4Up.addEventListener('click', () => setA4(settings.a4 + 1));
  el.tunerMicEnable.addEventListener('click', () => requestMic());
  el.tunerDevice.addEventListener('change', () => requestMic(el.tunerDevice.value));

  el.micEnable.addEventListener('click', () => requestMic());
  el.settingsBtn.addEventListener('click', () => el.settingsDialog.showModal());
  el.settingsClose.addEventListener('click', () => el.settingsDialog.close());
  el.replayIntro.addEventListener('click', () => {
    el.settingsDialog.close();
    intro.show();
  });
  // A click on the backdrop (outside the dialog's box) closes it.
  el.settingsDialog.addEventListener('click', (event) => {
    if (event.target !== el.settingsDialog) return;
    const box = el.settingsDialog.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) el.settingsDialog.close();
  });
  el.micDevice.addEventListener('change', () => requestMic(el.micDevice.value));
  // Audio stays paused until the first click or key press; start it then.
  for (const type of ['pointerdown', 'keydown', 'touchstart']) {
    document.addEventListener(type, () => ctx && ctx.state !== 'running' && ctx.resume().catch(() => {}), { capture: true });
  }
  el.gate.addEventListener('input', () => setGate(Number(el.gate.value)));
  el.calibrate.addEventListener('click', calibrate);
  el.relearnBuzz.addEventListener('click', relearnBuzz);
  el.toneAlertAction.addEventListener('click', () => setTone('distorted'));
  el.toneAlertClose.addEventListener('click', () => {
    dismissedAlerts.add(el.toneAlert.dataset.key);
    renderToneAlert();
  });

  document.addEventListener('keydown', handleKeydown);
  // After a mouse click, drop focus from buttons and switches so Space keeps meaning start/stop.
  document.addEventListener('pointerup', (event) => {
    if (!event.target.closest?.('button, label.switch')) return;
    setTimeout(() => {
      const active = document.activeElement;
      if (el.viewMenu.contains(active)) return; // the open view menu keeps focus
      if (active?.tagName === 'BUTTON' || (active?.tagName === 'INPUT' && active.type === 'checkbox')) active.blur();
    }, 0);
  });
  // Another tab, another app or the screen locked hides the page; another window only takes focus.
  document.addEventListener('visibilitychange', () => (document.hidden ? leavePage() : resumeMic()));
  window.addEventListener('blur', leavePage);
  window.addEventListener('focus', resumeMic);
  navigator.mediaDevices?.addEventListener?.('devicechange', () => refreshDevices());
}

function init() {
  buildChordPool();
  buildChromaBars();
  buildSegmented(
    el.modeSeg,
    [
      { value: 'challenge', label: 'Challenge' },
      { value: 'practice', label: 'Practice' },
    ],
    settings.mode,
    setMode,
  );
  buildSegmented(
    el.runSeg,
    RUN_OPTIONS.map((n) => ({ value: n, label: n ? String(n) : '∞' })),
    settings.runLength,
    setRunLength,
  );
  el.runSeg.querySelector('[data-value="0"]')?.setAttribute('aria-label', 'Endless');
  buildSegmented(
    el.orderSeg,
    [
      { value: 'random', label: 'Shuffle' },
      { value: 'sequential', label: 'In order' },
    ],
    settings.order,
    setOrder,
  );
  buildSegmented(
    el.strictSeg,
    Object.entries(STRICTNESS).map(([value, { label }]) => ({ value, label })),
    settings.strictness,
    setStrictness,
  );
  buildSegmented(
    el.buzzSeg,
    Object.entries(BUZZ_SENSITIVITY).map(([value, { label }]) => ({ value, label })),
    settings.buzzSensitivity,
    setBuzzSensitivity,
  );

  setTimeLimit(settings.timeLimit);
  renderMode();
  setShowChart(settings.showChart);
  setShowNext(settings.showNext);
  el.countIn.checked = settings.countIn;
  el.volume.value = settings.volume;
  setGate(settings.gateDb);
  buildSegmented(
    el.toneSeg,
    Object.entries(TONES).map(([value, { label }]) => ({ value, label })),
    settings.tone,
    setTone,
  );
  setTone(settings.tone);
  renderBuzzPanel();
  renderPool();
  renderScore();
  renderHistory();
  buildTuner();
  setA4(settings.a4);
  buildSegmented(
    el.repeatsSeg,
    REPEAT_OPTIONS.map((n) => ({ value: n, label: `${n}×` })),
    settings.repeats,
    (n) => rhythm.set('repeats', n),
  );
  rhythm.init();
  bindEvents();
  setView(viewFromHash(), false);
  setMicState('off');
  new ResizeObserver(() => layoutCarousel()).observe(el.carousel);
  document.fonts?.ready.then(() => layoutCarousel());
  requestAnimationFrame(frame);
  if (!settings.introDone) intro.show(); // it asks for the microphone when the player is ready
  else if (away()) micAway = true; // loaded behind another window: wait for the player
  else startMicIfAllowed();
}

/**
 * On later visits the microphone comes on by itself if the browser already allows it.
 * If the browser would ask, it waits for Start (or the button in Settings or the tuner), so
 * no permission prompt pops up as the page loads.
 */
async function startMicIfAllowed() {
  try {
    const permission = await navigator.permissions?.query({ name: 'microphone' });
    if (permission?.state === 'prompt') return;
  } catch {
    // This browser can't say (Firefox): ask, as before.
  }
  requestMic();
}

function finishIntro(how) {
  settings.introDone = true;
  saveSettings(settings);
  if (how === 'tuner') setView('tuner');
  else if (how === 'chords') setView('trainer');
}

init();
