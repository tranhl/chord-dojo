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
    /** Plays `frets` (low E to high e, -1 = muted) strummed now. Options as in tests/synth.js. */
    async strum(frets, options = {}) {
      const { strum } = await import('/tests/synth.js');
      const { ctx: context, destination: out } = audio();
      const samples = strum(frets, { sampleRate: SAMPLE_RATE, offset: 0.002, length: SAMPLE_RATE * 2, seed: 7, ...options });
      const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(samples.map((x) => x * 0.25), 0);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(out);
      source.start();
    },
  };
})();
