declare global {
  interface Window {
    /** Older Safari's AudioContext. */
    webkitAudioContext?: typeof AudioContext;
  }

  interface MediaTrackSettings {
    /** Seconds from the sound to the audio arriving, where the browser reports it (Media Capture spec). */
    latency?: number;
  }
}

export {};
