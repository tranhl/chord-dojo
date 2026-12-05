import { magnitudeSpectrum } from './fft.ts';
import { analyseSpectrum, bandLevelDb } from './chroma.ts';
import { BuzzAnalyser } from './buzz.ts';
import type { ToneName } from './chroma.types.ts';
import type { FilterType, ListenerCallbacks, OnsetOptions } from './listener.types.ts';

const FRAME_MS = 40;

/**
 * Spots strums. Each frame compares the spectrum of the newest ~40 ms of audio with the
 * ~40 ms before it and measures how much of the newest sound is new: the rise in each
 * frequency bin, summed, as a share of the newest slice's total (spectral flux). A strum
 * brings new notes and a pick attack, so a large share rises at once, even when it is
 * softer than the chord still ringing; a ringing chord only fades. Looking at the level
 * alone misses strums over a chord that is still loud.
 */
/**
 * Flux thresholds for a strum, by the guitar's tone. Distortion squashes the dynamics, so
 * a strum over a chord still ringing brings less that is new.
 */
export const ONSET_THRESHOLD: Record<ToneName, number> = { acoustic: 0.3, clean: 0.3, distorted: 0.2 };

export class OnsetDetector {
  sampleRate: number;
  size: number;
  lo: number;
  hi: number;
  threshold: number;
  holdOff: number;
  /** When the last strum was spotted, and the last frame's flux. */
  last = -Infinity;
  lastFlux = 0;

  constructor(sampleRate: number, { threshold = ONSET_THRESHOLD.clean, holdOff = 0.15, minHz = 70, maxHz = 5000 }: OnsetOptions = {}) {
    this.sampleRate = sampleRate;
    this.size = 2 ** Math.round(Math.log2(sampleRate * 0.04));
    const binHz = sampleRate / this.size;
    this.lo = Math.ceil(minHz / binHz);
    this.hi = Math.min(this.size / 2 - 1, Math.floor(maxHz / binHz));
    this.threshold = threshold;
    this.holdOff = holdOff;
  }

  /** How much of the newest slice is new, 0–1. */
  flux(samples: Float32Array): number {
    const { size, lo, hi } = this;
    const end = samples.length;
    const newest = magnitudeSpectrum(samples.subarray(end - size, end));
    const before = magnitudeSpectrum(samples.subarray(end - 2 * size, end - size));
    let rise = 0;
    let total = 0;
    for (let k = lo; k <= hi; k++) {
      const d = newest[k] - before[k];
      if (d > 0) rise += d;
      total += newest[k];
    }
    return total > 0 ? rise / total : 0;
  }

  /**
   * In-band level of the newest slice, in dB (as bandLevelDb). A strum out of silence
   * lifts this at once, while a long frame's level only rises once the strum fills it.
   */
  newestLevelDb(samples: Float32Array): number {
    const end = samples.length;
    return bandLevelDb(magnitudeSpectrum(samples.subarray(end - this.size, end)), this.sampleRate);
  }

  /** @param samples audio ending now; @param now seconds; @param voiced whether the frame is loud enough to judge */
  detect(samples: Float32Array, now: number, voiced: boolean): boolean {
    this.lastFlux = 0;
    if (!voiced || samples.length < 2 * this.size || now - this.last <= this.holdOff) return false;
    this.lastFlux = this.flux(samples);
    if (this.lastFlux <= this.threshold) return false;
    this.last = now;
    return true;
  }
}

/** Second-order filter (RBJ cookbook), run over `x` from rest. */
function biquad(x: Float32Array | Float64Array, sampleRate: number, type: FilterType, hz: number, q = Math.SQRT1_2): Float64Array {
  const w = (2 * Math.PI * hz) / sampleRate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const [b0, b1, b2] =
    type === 'highpass'
      ? [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
      : type === 'notch'
        ? [1, -2 * cos, 1]
        : [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

/**
 * Seconds before a frame's end to place a strum that locateOnset couldn't pin down. Only
 * for clear strums (flux at least STRONG_ONSET): a weaker onset without a clear attack is
 * more likely noise.
 */
export const COARSE_ONSET = 0.03;
export const STRONG_ONSET = 0.45;

const ATTACK_BAND = [1500, 6000]; // Hz: where a pick's attack stands out from notes still ringing
const STEP_AFTER = 0.01; // seconds averaged after each candidate start…
const STEP_BEFORE = 0.02; // …against this long before it
const MIN_STEP = 0.2; // log10 energy ratio: a clear step up (about 1.6×)
const STEP_SHARE = 0.6; // the strum starts at the first step this close to the biggest one
const NOTCH_Q = 3; // each notch, run twice: deep enough that a click out of silence isn't a step
const FLOOR = 1e-3; // 30 dB

/**
 * Pins down when a strum the detector has just found began, to within a few milliseconds
 * (frames come only every 40 ms). It looks for the step up in energy in the pick-attack
 * band: at each millisecond, the energy over the next 10 ms against the 20 ms before.
 * Averaging over a stretch keeps the beating of notes still ringing from looking like a
 * step. The strum starts at the first point with a step nearly as big as the biggest,
 * so a louder string struck later in the strum doesn't pull the time later.
 * On synthesized strums the median error is about 5 ms (see rhythm/rhythm.test.js).
 * @param samples audio ending now
 * @param search seconds back from the end to look in
 * @param ignoreHz tones to notch out first, such as a metronome's click
 * @returns seconds before the end of `samples` the strum began, or null if there's no clear step
 */
export function locateOnset(samples: Float32Array, sampleRate: number, search = 0.1, { ignoreHz = [] }: { ignoreHz?: number[] } = {}): number | null {
  const ms = Math.round(sampleRate / 1000);
  const settle = Math.round(sampleRate * 0.05); // let the filters settle before measuring
  const before = Math.round(STEP_BEFORE * 1000);
  const after = Math.round(STEP_AFTER * 1000);
  const length = Math.min(samples.length, settle + Math.round(sampleRate * search) + before * ms);
  let x = biquad(
    biquad(samples.subarray(samples.length - length), sampleRate, 'highpass', ATTACK_BAND[0]),
    sampleRate,
    'lowpass',
    ATTACK_BAND[1],
  );
  for (const hz of [...ignoreHz, ...ignoreHz]) x = biquad(x, sampleRate, 'notch', hz, NOTCH_Q);
  const count = Math.floor((length - settle) / ms);
  const offset = length - count * ms;
  const sums = new Float64Array(count + 1); // running total of energy, by millisecond
  for (let b = 0; b < count; b++) {
    let e = 0;
    for (let i = offset + b * ms; i < offset + (b + 1) * ms; i++) e += x[i] * x[i];
    sums[b + 1] = sums[b] + e;
  }
  const mean = (from: number, to: number) => (sums[to] - sums[from]) / (to - from);
  // Energy is measured from a floor 30 dB under the loudest 10 ms, so a faint sound out of
  // silence (a click leaking past the notch) isn't a bigger step than the strum itself.
  let loudest = 0;
  for (let b = 0; b + after <= count; b++) loudest = Math.max(loudest, mean(b, b + after));
  const floor = loudest * FLOOR + 1e-14;
  const steps = new Float64Array(count).fill(-Infinity);
  let biggest = -Infinity;
  for (let b = before; b < count - 2; b++) {
    steps[b] = Math.log10((mean(b, Math.min(count, b + after)) + floor) / (mean(b - before, b) + floor));
    if (steps[b] > biggest) biggest = steps[b];
  }
  if (biggest < MIN_STEP) return null;
  for (let b = before; b < count; b++) {
    if (steps[b] >= biggest * STEP_SHARE) return ((count - b) * ms) / sampleRate;
  }
  return null;
}

/**
 * Captures the microphone and, every 40 ms, analyses the most recent ~340 ms of audio
 * for the chord, and the newest ~43 ms of it for fret buzz.
 * Each frame: { time, span, levelDb, voiced, onset, chroma, notes, buzzDb, buzzTime, samples }.
 * `notes` is the peak level per semitone (see analyseSpectrum), for checking each string.
 * `samples` is the analysed audio itself; it is reused, so it is only valid during the callback.
 * `buzzDb` is null when that slice is too quiet to judge.
 */
export class MicListener {
  ctx: AudioContext;
  onFrame: ListenerCallbacks['onFrame'];
  onEnded: ListenerCallbacks['onEnded'];
  /** In-band level (dB) below which a frame isn't judged. */
  gateDb = -50;
  onsetThreshold = ONSET_THRESHOLD.clean;
  active = false;
  /** Seconds from the sound reaching the mic to the audio arriving, as the browser reports it. */
  inputLatency = 0.02;
  /** Seconds of audio each frame analyses. */
  frameSpan = 0.34;
  /** The device in use, once started. */
  deviceId: string | null = null;
  stream: MediaStream | null = null;
  source: MediaStreamAudioSourceNode | null = null;
  analyser: AnalyserNode | null = null;
  sink: GainNode | null = null;
  buffer: Float32Array<ArrayBuffer> | null = null;
  buzz: BuzzAnalyser | null = null;
  onsets: OnsetDetector | null = null;
  timer: number | undefined = undefined;

  constructor(ctx: AudioContext, { onFrame, onEnded }: ListenerCallbacks = {}) {
    this.ctx = ctx;
    this.onFrame = onFrame;
    this.onEnded = onEnded;
  }

  async start(deviceId: string | null = null): Promise<void> {
    // Voice processing would treat a guitar as noise, so turn it all off.
    const audio: MediaTrackConstraints = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (deviceId) audio.deviceId = { exact: deviceId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio });

    this.stop();
    const { ctx } = this;
    this.stream = stream;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    // ~0.34 s of audio: long enough to separate neighbouring low notes (E2's 2nd harmonic vs D♯3).
    analyser.fftSize = ctx.sampleRate > 60000 ? 32768 : 16384;
    analyser.smoothingTimeConstant = 0;
    // A silent path to the output keeps every browser pulling audio through the analyser.
    const sink = ctx.createGain();
    sink.gain.value = 0;
    source.connect(analyser);
    analyser.connect(sink);
    sink.connect(ctx.destination);
    this.source = source;
    this.analyser = analyser;
    this.sink = sink;

    this.buffer = new Float32Array(analyser.fftSize);
    this.frameSpan = analyser.fftSize / ctx.sampleRate;
    const track = stream.getAudioTracks()[0];
    const trackSettings = track?.getSettings?.() ?? {};
    this.deviceId = trackSettings.deviceId ?? null;
    const latency = trackSettings.latency;
    this.inputLatency = typeof latency === 'number' && latency > 0 && latency < 0.5 ? latency : 0.02;
    track?.addEventListener('ended', () => {
      if (this.stream === stream) this.onEnded?.();
    });

    this.buzz = new BuzzAnalyser(ctx.sampleRate);
    this.onsets = new OnsetDetector(ctx.sampleRate, { threshold: this.onsetThreshold });
    this.active = true;
    this.timer = window.setInterval(() => this.process(), FRAME_MS);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.source?.disconnect();
    this.analyser?.disconnect();
    this.sink?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = this.source = this.analyser = this.sink = null;
    this.active = false;
  }

  process(): void {
    const { ctx, analyser, buffer, onsets, buzz } = this;
    if (!analyser || !buffer || !onsets || !buzz) return;
    analyser.getFloatTimeDomainData(buffer);
    const now = ctx.currentTime;
    const mag = magnitudeSpectrum(buffer);
    const levelDb = bandLevelDb(mag, ctx.sampleRate);
    const voiced = levelDb > this.gateDb;
    const onset = onsets.detect(buffer, now, voiced);

    const heard = voiced ? analyseSpectrum(mag, ctx.sampleRate) : null;
    const chroma = heard?.chroma ?? null;
    const buzzDb = buzz.measure(buffer, this.gateDb, !voiced);
    this.onFrame?.({
      time: now - this.frameSpan / 2,
      span: this.frameSpan,
      levelDb,
      voiced: chroma !== null,
      onset,
      chroma,
      notes: heard?.notes ?? null,
      buzzDb,
      buzzTime: now - buzz.span / 2,
      samples: buffer,
    });
  }
}
