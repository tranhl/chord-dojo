/**
 * Runs in the page before the app (passed to page.addInitScript in fixtures.ts). It stands in
 * for the microphone: getUserMedia returns a stream fed from our own AudioContext, and
 * window.fakeMic.strum() plays a synthesized strum (src/common/audio/testing/synth.ts) into it.
 *
 * Playwright sends the page this function's source, so it must not use anything from outside
 * it: no imports and no module-level values (types aside). It loads the synth by URL instead,
 * and its API's type (window.fakeMic) is in fake-mic.types.ts.
 */
export function installFakeMic() {
  const SAMPLE_RATE = 48000;
  let ctx: AudioContext | null = null;
  let destination: MediaStreamAudioDestinationNode | null = null;
  const audio = () => {
    ctx ??= new AudioContext({ sampleRate: SAMPLE_RATE });
    destination ??= ctx.createMediaStreamDestination();
    return { ctx, destination };
  };

  let requests = 0;
  let given: MediaStream | null = null; // the last stream handed to the app
  navigator.mediaDevices.getUserMedia = async () => {
    requests++;
    const { ctx: context } = audio();
    // A new stream each time: the app stops the tracks of the one it had before.
    const stream = context.createMediaStreamDestination();
    destination = stream;
    given = stream.stream;
    await context.resume();
    return stream.stream;
  };

  // As if the player had allowed the microphone before, so the app turns it on as it loads.
  // A test can set window.fakeMicPermission = 'prompt' (in an init script) to see it wait.
  // The app reads only the answer's state.
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = async (descriptor) =>
    descriptor?.name === 'microphone' ? ({ state: window.fakeMicPermission ?? 'granted' } as PermissionStatus) : query(descriptor);

  const prepared: AudioBuffer[] = [];

  window.fakeMic = {
    /** How many times the app has asked for the microphone. */
    get requests() {
      return requests;
    },
    /** Whether the app holds the microphone (hasn't stopped the stream it was given). */
    get live() {
      return given?.getAudioTracks().some((track) => track.readyState === 'live') ?? false;
    },
    /**
     * Synthesizes `frets` (low E to high e, -1 = muted) strummed, ready to play(), and
     * returns its id. With `until`, the strings are damped that many seconds after the
     * strum, as fretting fingers lifting for the next chord do. Other options as in
     * src/common/audio/testing/synth.ts. Synthesizing takes a while (longer on a slow
     * machine), so a test that needs strums on time prepares them first.
     */
    async prepare(frets, { until, ...options } = {}) {
      const { strum } = await import('/src/common/audio/testing/synth.ts');
      const { ctx: context } = audio();
      const samples = strum(frets, { sampleRate: SAMPLE_RATE, offset: 0.002, length: SAMPLE_RATE * 2, seed: 7, ...options });
      const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(
        samples.map((x, i) => {
          const damped = until !== undefined && i / SAMPLE_RATE > until ? Math.exp(-(i / SAMPLE_RATE - until) * 60) : 1;
          return x * 0.25 * damped;
        }),
        0,
      );
      prepared.push(buffer);
      return prepared.length - 1;
    },

    /** Plays a prepared strum `at` seconds from now. */
    play(id, at = 0) {
      const { ctx: context, destination: out } = audio();
      const source = context.createBufferSource();
      source.buffer = prepared[id];
      source.connect(out);
      source.start(context.currentTime + Math.max(0, at));
    },

    /** Prepares and plays a strum, `at` seconds after the call (default 0). */
    async strum(frets, { at = 0, ...options } = {}) {
      const called = performance.now();
      const id = await this.prepare(frets, options);
      this.play(id, at - (performance.now() - called) / 1000);
    },
  };
}
