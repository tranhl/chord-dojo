/**
 * The microphone, shared by every view: asking the browser for it, what state it is in,
 * letting it go while the player is away, its level, and the noise gate.
 *
 * It is never asked for as the page loads on a first visit (the intro asks, when the player
 * says so), and on later visits only if the browser already allows it. Every frame it hears
 * goes to `mic.onFrame` (see app/frames.ts).
 */
import { MicListener, ONSET_THRESHOLD } from './listener.ts';
import { ensureAudio } from './audio.svelte.ts';
import { settings, updateSettings } from '../../settings/settings.svelte.ts';
import type { ToneName } from './chroma.types.ts';
import type { Frame } from './listener.types.ts';
import type { InputDevice, MicLevel, MicState } from './mic.types.ts';

/** The player is elsewhere: another window has focus, or the page is hidden. */
export const playerAway = () => document.hidden || !document.hasFocus();

/** A level in dB as a meter's width, 0–100. */
export const meterPercent = (db: number) => Math.min(100, Math.max(0, ((db + 90) / 90) * 100));

/** A thrown error's name and message, whatever was thrown (getUserMedia throws DOMExceptions). */
function errorParts(err: unknown): { name?: string; message?: string } {
  return typeof err === 'object' && err !== null ? (err as { name?: string; message?: string }) : {};
}

function errorMessage(err: unknown): string {
  const { name, message } = errorParts(err);
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone access was blocked. Allow it from the browser’s address bar, then try again.';
    case 'NotFoundError':
      return 'No microphone was found. Connect one and try again.';
    case 'NotReadableError':
      return 'The microphone is in use by another app. Close that app and try again.';
    default:
      return `Couldn’t start the microphone (${message || String(err)}).`;
  }
}

class Microphone {
  state = $state<MicState>('off');
  error = $state('');
  canRetry = $state(true);
  devices = $state.raw<InputDevice[]>([]);
  deviceId = $state<string | null>(null); // the input in use
  level = $state.raw<MicLevel | null>(null); // the level meter (Settings, the intro), once heard
  strums = $state(0); // strums heard, so the strum dot can flash
  calibrating = $state(false);

  listener: MicListener | null = null; // once asked for
  onFrame: (frame: Frame) => void = () => {}; // every frame heard
  onLost: (message: string) => void = () => {}; // it went away: unplugged, or the browser revoked it
  #request: Promise<void> | null = null; // the request in flight, if any
  #away = false; // turned off because the player went elsewhere, to turn on when they're back
  #calibration: number[] | null = null; // levels heard while calibrating

  constructor() {
    navigator.mediaDevices?.addEventListener?.('devicechange', () => this.#listDevices());
  }

  get active() {
    return Boolean(this.listener?.active);
  }

  /** Time from sound reaching the mic to it reaching the analyser. */
  get inputLatency() {
    return this.listener?.inputLatency ?? 0.02;
  }

  /** Asks for the microphone (or another input). */
  request(deviceId: string | null = settings.micDeviceId): Promise<void> {
    const request = this.#enable(deviceId).finally(() => {
      if (this.#request === request) this.#request = null;
    });
    this.#request = request;
    return request;
  }

  /** For a run about to start: the microphone, once the browser's prompt (if open) is answered; or null. */
  async forRun(): Promise<this | null> {
    if (this.state === 'off') this.request(); // Start is the first time the microphone is needed
    if (!this.active && this.#request) await this.#request;
    return this.active ? this : null;
  }

  /** Whether a request is waiting on the browser's permission prompt. */
  get requestPending() {
    return !this.active && this.#request !== null;
  }

  /** Waits for the request in flight, if any. */
  requestDone(): Promise<void> {
    return this.#request ?? Promise.resolve();
  }

  /**
   * On later visits the microphone comes on by itself if the browser already allows it.
   * If the browser would ask, it waits for Start (or the button in Settings or the tuner), so
   * no permission prompt pops up as the page loads.
   */
  async startIfAllowed() {
    if (playerAway()) {
      this.#away = true; // loaded behind another window: wait for the player
      return;
    }
    try {
      const permission = await navigator.permissions?.query({ name: 'microphone' });
      if (permission?.state === 'prompt') return;
    } catch {
      // This browser can't say (Firefox): ask, as before.
    }
    this.request();
  }

  /** Lets the microphone go while the player is away, so it isn't held (or its indicator lit). */
  pause() {
    if (!this.active) return;
    this.#away = true;
    this.listener?.stop();
    this.#setState('off');
  }

  /** The player is back: listen again, unless the browser would have to ask (then Start asks). */
  resume() {
    if (!this.#away || playerAway()) return;
    this.#away = false;
    if (this.state === 'off') this.startIfAllowed();
  }

  /** The guitar's tone sets how sharp a strum's attack must be to count. */
  setTone(tone: ToneName): void {
    if (this.listener) this.listener.onsetThreshold = ONSET_THRESHOLD[tone];
    if (this.listener?.onsets) this.listener.onsets.threshold = ONSET_THRESHOLD[tone];
  }

  /** Sounds quieter than the gate (dB) count as silence. */
  setGate(db: number): void {
    updateSettings({ gateDb: db });
    if (this.listener) this.listener.gateDb = db;
  }

  /** Listens to the room for 2 s, and sets the gate a little above its noise. */
  async calibrate() {
    if (!this.active || this.#calibration) return;
    const calibration: number[] = [];
    this.#calibration = calibration;
    this.calibrating = true;
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const levels = calibration.sort((a, b) => a - b);
    this.#calibration = null;
    this.calibrating = false;
    if (levels.length === 0) return;
    const noise = levels[Math.floor(levels.length * 0.9)];
    this.setGate(Math.round(Math.min(-25, Math.max(-80, noise + 8))));
  }

  /** A frame, for the level meter (and calibration). */
  measure(frame: Frame): void {
    this.#calibration?.push(frame.levelDb);
  }

  /** The level meter in Settings and the intro, for a frame heard outside the tuner (or with the intro open). */
  showLevel(frame: Frame): void {
    this.level = { percent: meterPercent(frame.levelDb), voiced: frame.voiced };
    if (frame.onset) this.strums++;
  }

  async #enable(deviceId: string | null): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.#setState(
        'failed',
        'The microphone is only available when the app is opened from http://localhost or an https:// address.',
        false,
      );
      return;
    }
    const ctx = ensureAudio();
    const listener = (this.listener ??= new MicListener(ctx, {
      onFrame: (frame) => this.onFrame(frame),
      onEnded: () => this.#lost('The microphone was disconnected.'),
    }));
    listener.gateDb = settings.gateDb;
    listener.onsetThreshold = ONSET_THRESHOLD[settings.tone];
    this.#setState('pending');
    try {
      await listener.start(deviceId || null);
    } catch (err) {
      const { name } = errorParts(err);
      if (deviceId && (name === 'OverconstrainedError' || name === 'NotFoundError')) {
        settings.micDeviceId = null;
        return this.#enable(null);
      }
      this.#setState('failed', errorMessage(err));
      return;
    }
    updateSettings({ micDeviceId: listener.deviceId });
    this.deviceId = listener.deviceId;
    // The page was hidden while the browser was asking: keep it off until the page is back.
    if (document.hidden) {
      this.#away = true;
      listener.stop();
      this.#setState('off');
      return;
    }
    this.#setState('on');
    await this.#listDevices();
  }

  /** The microphone went away (unplugged, or the browser revoked it). */
  #lost(message: string): void {
    // A phone may end the microphone itself when the app is switched away: that's a pause.
    if (playerAway()) {
      this.pause();
      return;
    }
    // Without the microphone nothing can be scored, so a run in progress stops.
    this.onLost(message);
    this.listener?.stop();
    this.#setState('failed', message);
  }

  #setState(state: MicState, error = '', canRetry = true): void {
    this.state = state;
    this.error = error;
    this.canRetry = canRetry;
  }

  /** Lists the inputs in the Settings and Tuner pickers. */
  async #listDevices() {
    if (!this.active) return;
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
    this.devices = devices.map((device, i) => ({ deviceId: device.deviceId, label: device.label || `Microphone ${i + 1}` }));
    this.deviceId = this.listener?.deviceId ?? null;
  }
}

export const mic = new Microphone();
