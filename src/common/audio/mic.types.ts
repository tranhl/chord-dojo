/** 'off': not asked for yet, or let go. */
export type MicState = 'off' | 'pending' | 'on' | 'failed';

/** An input for the pickers in Settings and the tuner. */
export interface InputDevice {
  deviceId: string;
  label: string;
}

/** The level meter in Settings: its width (0–100), and whether the sound stands out to judge. */
export interface MicLevel {
  percent: number;
  voiced: boolean;
}
