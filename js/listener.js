import { magnitudeSpectrum } from './fft.js';
import { analyseSpectrum, bandLevelDb } from './chroma.js';
import { BuzzAnalyser } from './buzz.js';

const FRAME_MS = 40;

/**
 * Spots strums. Each frame compares the spectrum of the newest ~40 ms of audio with the
 * ~40 ms before it and measures how much of the newest sound is new: the rise in each
 * frequency bin, summed, as a share of the newest slice's total (spectral flux). A strum
 * brings new notes and a pick attack, so a large share rises at once, even when it is
 * softer than the chord still ringing; a ringing chord only fades. Looking at the level
 * alone misses strums over a chord that is still loud.
 */
export class OnsetDetector {
  constructor(sampleRate, { threshold = 0.3, holdOff = 0.15, minHz = 70, maxHz = 5000 } = {}) {
    this.sampleRate = sampleRate;
    this.size = 2 ** Math.round(Math.log2(sampleRate * 0.04));
    const binHz = sampleRate / this.size;
    this.lo = Math.ceil(minHz / binHz);
    this.hi = Math.min(this.size / 2 - 1, Math.floor(maxHz / binHz));
    this.threshold = threshold;
    this.holdOff = holdOff;
    this.last = -Infinity;
  }

  /** How much of the newest slice is new, 0–1. */
  flux(samples) {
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

  /** @param samples audio ending now; @param now seconds; @param voiced whether the frame is loud enough to judge */
  detect(samples, now, voiced) {
    if (!voiced || samples.length < 2 * this.size || now - this.last <= this.holdOff) return false;
    if (this.flux(samples) <= this.threshold) return false;
    this.last = now;
    return true;
  }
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
  constructor(ctx, { onFrame, onEnded } = {}) {
    this.ctx = ctx;
    this.onFrame = onFrame;
    this.onEnded = onEnded;
    this.gateDb = -50;
    this.active = false;
    this.inputLatency = 0.02;
    this.frameSpan = 0.34;
    this.deviceId = null;
  }

  async start(deviceId = null) {
    // Voice processing would treat a guitar as noise, so turn it all off.
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (deviceId) audio.deviceId = { exact: deviceId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio });

    this.stop();
    const { ctx } = this;
    this.stream = stream;
    this.source = ctx.createMediaStreamSource(stream);
    this.analyser = ctx.createAnalyser();
    // ~0.34 s of audio: long enough to separate neighbouring low notes (E2's 2nd harmonic vs D♯3).
    this.analyser.fftSize = ctx.sampleRate > 60000 ? 32768 : 16384;
    this.analyser.smoothingTimeConstant = 0;
    // A silent path to the output keeps every browser pulling audio through the analyser.
    this.sink = ctx.createGain();
    this.sink.gain.value = 0;
    this.source.connect(this.analyser);
    this.analyser.connect(this.sink);
    this.sink.connect(ctx.destination);

    this.buffer = new Float32Array(this.analyser.fftSize);
    this.frameSpan = this.analyser.fftSize / ctx.sampleRate;
    const track = stream.getAudioTracks()[0];
    const trackSettings = track?.getSettings?.() ?? {};
    this.deviceId = trackSettings.deviceId ?? null;
    const latency = trackSettings.latency;
    this.inputLatency = typeof latency === 'number' && latency > 0 && latency < 0.5 ? latency : 0.02;
    track?.addEventListener('ended', () => {
      if (this.stream === stream) this.onEnded?.();
    });

    this.buzz = new BuzzAnalyser(ctx.sampleRate);
    this.onsets = new OnsetDetector(ctx.sampleRate);
    this.active = true;
    this.timer = setInterval(() => this.process(), FRAME_MS);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.source?.disconnect();
    this.analyser?.disconnect();
    this.sink?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = this.source = this.analyser = this.sink = null;
    this.active = false;
  }

  process() {
    if (!this.analyser) return;
    const { ctx, buffer } = this;
    this.analyser.getFloatTimeDomainData(buffer);
    const now = ctx.currentTime;
    const mag = magnitudeSpectrum(buffer);
    const levelDb = bandLevelDb(mag, ctx.sampleRate);
    const voiced = levelDb > this.gateDb;
    const onset = this.onsets.detect(buffer, now, voiced);

    const heard = voiced ? analyseSpectrum(mag, ctx.sampleRate) : null;
    const chroma = heard?.chroma ?? null;
    const buzzDb = this.buzz.measure(buffer, this.gateDb, !voiced);
    this.onFrame?.({
      time: now - this.frameSpan / 2,
      span: this.frameSpan,
      levelDb,
      voiced: chroma !== null,
      onset,
      chroma,
      notes: heard?.notes ?? null,
      buzzDb,
      buzzTime: now - this.buzz.span / 2,
      samples: buffer,
    });
  }
}
