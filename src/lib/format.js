/** Numbers and times, as the page shows them. */

export const formatSeconds = (seconds) => `${seconds.toFixed(1)} s`;

/** m:ss */
export function formatClock(seconds) {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** A total practice time: 45s, 12m, 2h 5m. */
export function formatTotal(seconds) {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** When something happened: "Today 14:05", "Yesterday 09:30" or "3 Dec 18:12". */
export function formatWhen(ms) {
  const date = new Date(ms);
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return `Today ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday ${time}`;
  return `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${time}`;
}

export const percent = (value) => (value === null ? '–' : `${Math.round(value * 100)}%`);

/** How a run was set up, e.g. "Challenge · 3.0 s" or "Practice". */
export function runSetup(record) {
  if (record.limit === null) return `${record.bpm} BPM × ${record.beats}`; // from the metronome version
  return record.mode === 'practice' ? 'Practice' : `Challenge · ${formatSeconds(record.limit)}`;
}
