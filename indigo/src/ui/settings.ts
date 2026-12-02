// Persisted preferences (per browser). Storage can be unavailable; everything has a default.
import { DEFAULT_KEYS, Control } from './input';

export interface Settings {
  skipIntro: boolean;
  volume: number;
  menuSounds: boolean;
  stereo: boolean;
  swapChannels: boolean;
  smooth: boolean;
  scanlines: number;
  aspect: 'auto' | '4:3' | '16:9' | 'stretch';
  limitSpeed: boolean;
  showFps: boolean;
  cpu: 'auto' | 'jit' | 'interpreter';
  keys: Record<string, Control>;
  touch: 'auto' | 'on' | 'off';
  language: number;
  progressive: boolean;
}

export const DEFAULTS: Settings = {
  skipIntro: false,
  volume: 0.8,
  menuSounds: true,
  stereo: true,
  swapChannels: false,
  smooth: true,
  scanlines: 0,
  aspect: 'auto',
  limitSpeed: true,
  showFps: false,
  cpu: 'auto',
  keys: { ...DEFAULT_KEYS },
  touch: 'auto',
  language: 0,
  progressive: false,
};

const KEY = 'indigo.settings.v1';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw);
      return { ...DEFAULTS, ...o, keys: { ...DEFAULTS.keys, ...(o.keys ?? {}) } };
    }
  } catch { /* storage unavailable */ }
  return { ...DEFAULTS, keys: { ...DEFAULTS.keys } };
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}
