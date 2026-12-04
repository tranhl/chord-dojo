/** A cached FFT plan for one size: bit-reversal table, twiddles, Hann window, and scratch buffers. */
export interface FftPlan {
  reverse: Uint32Array;
  cos: Float64Array;
  sin: Float64Array;
  window: Float64Array;
  windowSum: number;
  re: Float64Array;
  im: Float64Array;
}
