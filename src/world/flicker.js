import { config } from '../config.js'

const BULB_MIN = 0.4

// Reduced effects: every light burns steady.
let steady = false
export function setSteadyLights(on) {
  steady = on
}

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

// Smooth 1D value noise, 0..1.
function noise(t) {
  const i = Math.floor(t)
  const f = t - i
  const u = f * f * (3 - 2 * f)
  return hash(i) * (1 - u) + hash(i + 1) * u
}

// Drives a light (and optionally its glowing bulb mesh) with irregular flicker: a slow waver,
// plus random bursts where it stutters dim. Options override config.lights.flicker.
// seen() → false switches to the `unseen` options: a light that misbehaves only when unwatched.
export function flickerLight(light, { bulb = null, seen = null, unseen = {}, ...options } = {}) {
  const calm = { ...config.lights.flicker, ...options }
  const restless = { ...calm, ...unseen }
  const base = light.intensity
  const bulbColor = bulb?.material.color.clone()
  let t = Math.random() * 1000
  let burst = 0
  let level = 1

  function update(dt) {
    if (steady) {
      level = 1
      light.intensity = base
      if (bulb) bulb.material.color.copy(bulbColor)
      return
    }
    const watched = !seen || seen()
    const o = watched ? calm : restless
    // Caught in the act: it steadies the moment you look.
    if (seen && watched) burst = 0
    t += dt
    let k = 1 + (noise(t * 2.3) - 0.5) * 2 * o.waver

    if (burst > 0) {
      burst -= dt
      // Fast stepped noise: on/off at uneven intervals, never a rhythm.
      if (hash(Math.floor(t * 24)) > 0.45) k *= 1 - o.depth
    } else if (Math.random() < o.dropouts * dt) {
      burst = 0.06 + Math.random() * 0.5
    }

    level = k
    light.intensity = base * k
    // A cooling filament still glows, so the bulb dims but never vanishes.
    if (bulb) bulb.material.color.copy(bulbColor).multiplyScalar(Math.max(BULB_MIN, Math.min(k, 1)))
  }

  return {
    update,
    // Current brightness relative to the light's base, ~0.2..1.06.
    get level() {
      return level
    },
  }
}
