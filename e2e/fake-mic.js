// Runs in the page before the app (see page.addInitScript in fixtures.js). It stands in for
// the microphone: getUserMedia returns a stream fed from our own AudioContext, and
// window.fakeMic.strum() plays a synthesized strum (tests/synth.js) into it.
(() => {
  const SAMPLE_RATE = 48000;
  let ctx = null;
  let destination = null;
  const audio = () => {
    ctx ??= new AudioContext({ sampleRate: SAMPLE_RATE });
    destination ??= ctx.createMediaStreamDestination();
    return { ctx, destination };
  };

  navigator.mediaDevices.getUserMedia = async () => {
    const { ctx: context } = audio();
    // A new stream each time: the app stops the tracks of the one it had before.
    const stream = context.createMediaStreamDestination();
    destination = stream;
    await context.resume();
    return stream.stream;
  };

  window.fakeMic = {
    /**
     * Plays `frets` (low E to high e, -1 = muted) strummed `at` seconds from now (default 0).
     * With `until`, the strings are damped that many seconds after the strum, as fretting
     * fingers lifting for the next chord do. Other options as in tests/synth.js.
     */
    async strum(frets, { at = 0, until, ...options } = {}) {
      const called = performance.now();
      const { strum } = await import('/tests/synth.js');
      const { ctx: context, destination: out } = audio();
      const samples = strum(frets, { sampleRate: SAMPLE_RATE, offset: 0.002, length: SAMPLE_RATE * 2, seed: 7, ...options });
      const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(
        samples.map((x, i) => {
          const damped = until !== undefined && i / SAMPLE_RATE > until ? Math.exp(-(i / SAMPLE_RATE - until) * 60) : 1;
          return x * 0.25 * damped;
        }),
        0,
      );
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(out);
      // Synthesizing takes a while: start as far after the call as asked, not after that.
      source.start(context.currentTime + Math.max(0, at - (performance.now() - called) / 1000));
    },
  };
})();
