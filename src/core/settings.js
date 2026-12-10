import { config } from '../config.js'

// Player settings, kept under HQ's own key. Never touches any tool's storage.
const KEY = 'hq-settings'

// [min, max] for each number; anything stored outside falls back to the default.
export const RANGES = {
  sensitivity: [0.3, 2.5],
  volume: [0, 1],
  effects: [0, 1],
}

function defaults() {
  return {
    sensitivity: 1,
    volume: config.audio.volume,
    effects: 1,
    // Until it's set by hand, follows the system's reduced motion preference.
    reduced: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  }
}

export function loadSettings() {
  const settings = defaults()
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY))
    if (stored && typeof stored === 'object') {
      for (const [key, [min, max]] of Object.entries(RANGES)) {
        const v = stored[key]
        if (Number.isFinite(v) && v >= min && v <= max) settings[key] = v
      }
      if (typeof stored.reduced === 'boolean') settings.reduced = stored.reduced
    }
  } catch {
    // Broken or blocked storage: defaults.
  }
  return settings
}

export function saveSettings(settings) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // Private mode or full storage: settings just won't persist.
  }
}
