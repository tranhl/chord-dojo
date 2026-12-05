/**
 * Development only, to find what makes the sound cues break up and the audio die. Logs to the
 * console when the audio context changes state, errors, stalls, or misses the speakers' deadline
 * (an underrun; only Chrome counts those), and records what the page hands the speakers.
 * In the console: `helioUnderruns()` lists the underruns, `helioRecording()` downloads the
 * recording. If the recording is clean where the speakers broke up, the fault is after the page.
 */
import type { LastCue, PlaybackStats, Underrun } from './diagnostics.types.ts';

const LOOK_MS = 500;
const CLOCK_MS = 2000;

type Helpers = { helioUnderruns?: () => void; helioRecording?: () => void };

export function watchAudio(ctx: AudioContext, lastCue: () => LastCue | null): void {
  const log = (message: string) => console.info(`[audio] ${new Date().toLocaleTimeString()} ${message}`);
  const warn = (message: string) => console.warn(`[audio] ${new Date().toLocaleTimeString()} ${message}`);

  ctx.addEventListener('statechange', () => log(`Context ${ctx.state} at ${ctx.currentTime.toFixed(2)} s.`));
  ctx.addEventListener('error', (event) => warn(`Context error: ${(event as ErrorEvent).message ?? event.type}.`));
  navigator.mediaDevices?.addEventListener?.('devicechange', () => log('Audio devices changed.'));

  // The audio clock should keep pace with the wall clock while the context runs.
  let clock = { audio: ctx.currentTime, wall: performance.now(), running: false };
  setInterval(() => {
    const now = { audio: ctx.currentTime, wall: performance.now(), running: ctx.state === 'running' };
    const pace = (now.audio - clock.audio) / ((now.wall - clock.wall) / 1000);
    if (clock.running && now.running && !document.hidden && pace < 0.9) {
      warn(`The audio clock is stalling: ${Math.round(pace * 100)}% of real time.`);
    }
    clock = now;
  }, CLOCK_MS);

  try {
    record(ctx, log);
  } catch (err) {
    warn(`Can't record what the page plays: ${err}.`);
  }
  watchUnderruns(ctx, lastCue, log, warn);
}

/** Records everything connected to the speakers, from now until the page is reloaded. */
function record(ctx: AudioContext, log: (message: string) => void): void {
  const tap = ctx.createMediaStreamDestination();
  const connect = AudioNode.prototype.connect as (this: AudioNode, ...args: unknown[]) => unknown;
  AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
    const result = connect.apply(this, args);
    if (args[0] === ctx.destination) connect.call(this, tap);
    return result;
  } as typeof AudioNode.prototype.connect;

  // Silence keeps flowing to the recorder between sounds, so the recording keeps real time.
  const silence = ctx.createConstantSource();
  silence.offset.value = 0;
  connect.call(silence, tap);
  silence.start();

  const chunks: Blob[] = [];
  // Opus in WebM where the browser has it (Chrome, Firefox); Safari records its own way.
  const opus = 'audio/webm;codecs=opus';
  const recorder = new MediaRecorder(tap.stream, {
    ...(MediaRecorder.isTypeSupported(opus) && { mimeType: opus }),
    audioBitsPerSecond: 256000,
  });
  recorder.addEventListener('dataavailable', (event) => chunks.push(event.data));
  recorder.start(1000);
  const started = new Date();
  log('Recording what the page plays. helioRecording() downloads it.');

  (window as Window & Helpers).helioRecording = () => {
    recorder.requestData();
    setTimeout(() => {
      const link = document.createElement('a');
      const type = recorder.mimeType;
      link.href = URL.createObjectURL(new Blob(chunks, { type }));
      link.download = `helio-output-${started.toTimeString().slice(0, 8).replaceAll(':', '')}.${type.includes('mp4') ? 'm4a' : 'webm'}`;
      link.click();
      log(`Downloaded ${link.download}, from ${started.toLocaleTimeString()}.`);
    }, 300);
  };
}

function watchUnderruns(
  ctx: AudioContext,
  lastCue: () => LastCue | null,
  log: (message: string) => void,
  warn: (message: string) => void,
): void {
  const stats = () => (ctx as AudioContext & { playbackStats?: PlaybackStats }).playbackStats;
  if (!stats()) {
    log("This browser doesn't count underruns. Chrome does.");
    return;
  }
  const underruns: Underrun[] = [];
  let seen = { events: stats()!.underrunEvents, seconds: stats()!.underrunDuration };
  let announced = false;
  setInterval(() => {
    const now = stats()!;
    // The latencies are only known once the audio runs.
    if (!announced && ctx.state === 'running') {
      announced = true;
      log(
        `Logging underruns. Buffer ${Math.round(ctx.baseLatency * ctx.sampleRate)} frames ` +
          `(${(ctx.baseLatency * 1000).toFixed(1)} ms), output latency ${Math.round(ctx.outputLatency * 1000)} ms, ` +
          `${ctx.sampleRate} Hz. helioUnderruns() lists them.`,
      );
    }
    const count = now.underrunEvents - seen.events;
    if (count <= 0) return;
    const gapMs = (now.underrunDuration - seen.seconds) * 1000;
    seen = { events: now.underrunEvents, seconds: now.underrunDuration };
    const cue = lastCue();
    const since = cue ? ctx.currentTime - cue.at : Infinity;
    const underrun: Underrun = {
      at: new Date().toLocaleTimeString(),
      count,
      gapMs: Math.round(gapMs * 10) / 10,
      lastCue: since < 5 ? `${cue!.kind}, ${Math.round(since * 1000)} ms before` : 'none in the last 5 s',
      hidden: document.hidden,
    };
    underruns.push(underrun);
    warn(
      `Underrun x${count}, ${underrun.gapMs} ms of silence. Last cue: ${underrun.lastCue}. ` +
        `${now.underrunEvents} in ${(now.totalDuration / 60).toFixed(1)} min of audio.`,
    );
  }, LOOK_MS);

  (window as Window & Helpers).helioUnderruns = () => {
    const now = stats()!;
    console.table(underruns);
    log(
      `${now.underrunEvents} underruns, ${Math.round(now.underrunDuration * 1000)} ms of silence, in ` +
        `${(now.totalDuration / 60).toFixed(1)} min. Latency ${Math.round(now.averageLatency * 1000)} ms average, ` +
        `${Math.round(now.maximumLatency * 1000)} ms at most.`,
    );
  };
}
