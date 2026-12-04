/** A slot's count (see counts): what's counted, whether it's on a beat, and how a screen reader says it ('2 and'). */
export interface SlotCount {
  count: string;
  beat: boolean;
  spoken: string;
}

/** A figure for the results, and what it means. */
export interface StatText {
  value: string;
  label: string;
}
