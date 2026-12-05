/**
 * A readout that doesn't flicker: a new value takes the place of the one shown only once it
 * has lasted `hold` seconds, so one that comes and goes between frames is never shown.
 * A value `same` takes for the one shown replaces it at once, bringing its latest details.
 */
export class Steady<T> {
  #same: (a: T, b: T) => boolean;
  #shown: { value: T } | null = null;
  #next: { value: T; since: number } | null = null;

  constructor(same: (a: T, b: T) => boolean) {
    this.#same = same;
  }

  /** Shows `value` now, without waiting. */
  show(value: T): T {
    this.#shown = { value };
    this.#next = null;
    return value;
  }

  /** What to show, given `value` heard at `now` (seconds). */
  update(value: T, now: number, hold: number): T {
    const shown = this.#shown;
    if (!shown || hold <= 0 || this.#same(value, shown.value)) return this.show(value);
    if (!this.#next || !this.#same(value, this.#next.value)) this.#next = { value, since: now };
    return now - this.#next.since >= hold ? this.show(value) : shown.value;
  }
}
