/**
 * The microphone, shared by every view: asking the browser for it, what state it is in,
 * letting it go while the player is away, its level, and the noise gate.
 *
 * It is never asked for as the page loads on a first visit (the intro asks, when the player
 * says so), and on later visits only if the browser already allows it. Every frame it hears
 * goes to `mic.onFrame` (see app/frames.js).
 */
import { MicListener, ONSET_THRESHOLD } from './listener.js';
import { audioContext, ensureAudio } from './audio.svelte.js';
import { settings, updateSettings } from '../../settings/settings.svelte.js';

/** The player is elsewhere: another window has focus, or the page is hidden. */
export const playerAway = () => document.hidden || !document.hasFocus();

/** A level in dB as a meter's width, 0–100. */
export const meterPercent = (db) => Math.min(100, Math.max(0, ((db + 90) / 90) * 100));

function errorMessage(err) {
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

class Microphone {
  state = $state('off'); // 'off' (not asked for yet, or let go) | 'pending' | 'on' | 'failed'
  error = $state('');
  canRetry = $state(true);
  devices = $state.raw([]); // [{ deviceId, label }]
  deviceId = $state(null); // the input in use
  level = $state.raw(null); // the level meter in Settings: { percent, voiced }, once heard
  strums = $state(0); // strums heard, so the strum dot can flash
  calibrating = $state(false);

  listener = null; // the MicListener, once asked for
  onFrame = () => {}; // every frame heard
  onLost = () => {}; // (message) it went away: unplugged, or the browser revoked it
  #request = null; // the request in flight, if any
  #away = false; // turned off because the player went elsewhere, to turn on when they're back
  #calibration = null; // levels heard while calibrating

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
  request(deviceId = settings.micDeviceId) {
    const request = this.#enable(deviceId).finally(() => {
      if (this.#request === request) this.#request = null;
    });
    this.#request = request;
    return request;
  }

  /** For a run about to start: the microphone, once the browser's prompt (if open) is answered; or null. */
  async forRun() {
    if (this.state === 'off') this.request(); // Start is the first time the microphone is needed
    if (!this.active && this.#request) await this.#request;
    return this.active ? this : null;
  }

  /** Whether a request is waiting on the browser's permission prompt. */
  get requestPending() {
    return !this.active && this.#request !== null;
  }

  /** Waits for the request in flight, if any. */
  requestDone() {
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
    this.listener.stop();
    this.#setState('off');
  }

  /** The player is back: listen again, unless the browser would have to ask (then Start asks). */
  resume() {
    if (!this.#away || playerAway()) return;
    this.#away = false;
    if (this.state === 'off') this.startIfAllowed();
  }

  /** The guitar's tone sets how sharp a strum's attack must be to count. */
  setTone(tone) {
    if (this.listener) this.listener.onsetThreshold = ONSET_THRESHOLD[tone];
    if (this.listener?.onsets) this.listener.onsets.threshold = ONSET_THRESHOLD[tone];
  }

  /** Sounds quieter than the gate (dB) count as silence. */
  setGate(db) {
    updateSettings({ gateDb: db });
    if (this.listener) this.listener.gateDb = db;
  }

  /** Listens to the room for 2 s, and sets the gate a little above its noise. */
  async calibrate() {
    if (!this.active || this.#calibration) return;
    this.#calibration = [];
    this.calibrating = true;
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const levels = this.#calibration.sort((a, b) => a - b);
    this.#calibration = null;
    this.calibrating = false;
    if (levels.length === 0) return;
    const noise = levels[Math.floor(levels.length * 0.9)];
    this.setGate(Math.round(Math.min(-25, Math.max(-80, noise + 8))));
  }

  /** A frame, for the level meter (and calibration). */
  measure(frame) {
    this.#calibration?.push(frame.levelDb);
  }

  /** The level meter in Settings, for a frame heard outside the tuner. */
  showLevel(frame) {
    this.level = { percent: meterPercent(frame.levelDb), voiced: frame.voiced };
    if (frame.onset) this.strums++;
  }

  async #enable(deviceId) {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.#setState(
        'failed',
        'The microphone is only available when the app is opened from http://localhost or an https:// address.',
        false,
      );
      return;
    }
    ensureAudio();
    this.listener ??= new MicListener(audioContext(), {
      onFrame: (frame) => this.onFrame(frame),
      onEnded: () => this.#lost('The microphone was disconnected.'),
    });
    this.listener.gateDb = settings.gateDb;
    this.listener.onsetThreshold = ONSET_THRESHOLD[settings.tone];
    this.#setState('pending');
    try {
      await this.listener.start(deviceId || null);
    } catch (err) {
      if (deviceId && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
        settings.micDeviceId = null;
        return this.#enable(null);
      }
      this.#setState('failed', errorMessage(err));
      return;
    }
    updateSettings({ micDeviceId: this.listener.deviceId });
    this.deviceId = this.listener.deviceId;
    // The page was hidden while the browser was asking: keep it off until the page is back.
    if (document.hidden) {
      this.#away = true;
      this.listener.stop();
      this.#setState('off');
      return;
    }
    this.#setState('on');
    await this.#listDevices();
  }

  /** The microphone went away (unplugged, or the browser revoked it). */
  #lost(message) {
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

  #setState(state, error = '', canRetry = true) {
    this.state = state;
    this.error = error;
    this.canRetry = canRetry;
  }

  /** Lists the inputs in the Settings and Tuner pickers. */
  async #listDevices() {
    if (!this.active) return;
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
    this.devices = devices.map((device, i) => ({ deviceId: device.deviceId, label: device.label || `Microphone ${i + 1}` }));
    this.deviceId = this.listener.deviceId;
  }
}

export const mic = new Microphone();
