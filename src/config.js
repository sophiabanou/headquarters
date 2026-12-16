// Every look-and-feel knob lives here. Tuning means editing only this file.
export const config = {
  render: {
    // Internal height in pixels; the real value lands near this so pixels scale by a whole number.
    height: 240,
    // Master switch for the dithered, limited-color look. Off = smooth full color.
    ditherOn: true,
    // Levels per color channel. 32 is the PS1's 15-bit color.
    colorLevels: 32,
    // Bayer dither strength, 0..1.
    dither: 1,
    // Edge darkening, 0 (off) .. 1 (black corners).
    vignette: 0.5,
  },

  retro: {
    // PS1 vertex wobble.
    wobble: true,
    // Snap grid cell size in low-res pixels. 1 is PS1-accurate (barely visible), higher wobbles more.
    snapPixels: 2,
    // PS1 affine texture warp. Big triangles warp a lot, so subdivide large surfaces.
    affine: false,
  },

  // Fog and ambient mood. Pick one by name; in dev, F5 cycles them live.
  atmosphere: {
    preset: 'flesh',
    presets: {
      // Neutral gray murk.
      ash: { fog: 0x1a1c1a, density: 0.085, ambient: 0xffffff, ambientIntensity: 0.12 },
      // Damp, faintly ill green.
      sickly: { fog: 0x1a2117, density: 0.095, ambient: 0xc4dca0, ambientIntensity: 0.13 },
      // Warm brown haze, like old rust under a dying lamp.
      rust: { fog: 0x231914, density: 0.075, ambient: 0xffc49a, ambientIntensity: 0.11 },
      // Deep, close maroon: being inside something alive.
      flesh: { fog: 0x1f1416, density: 0.09, ambient: 0xffb4b0, ambientIntensity: 0.12 },
    },
  },

  // Drifting mist on top of the fog: pools in low places and rolls slowly through. An
  // atmosphere preset can override any of these under its own \`mist\`.
  mist: {
    // Thickness at and below \`floor\`, per meter of view ray.
    density: 0.3,
    // World height (m) it's thickest below, and meters over which it thins out going up.
    floor: -0.15,
    height: 0.6,
    // Size of the drifting banks (m), and the wind moving them [x, y, z] (m/s).
    bank: 3,
    wind: [0.12, 0.015, 0.07],
    // Mist that hangs in banks at any height, as a share of the floor's thickness.
    banks: 0.18,
    // How much brighter than the fog color it is, so it reads as mist, not darkness.
    lift: 2.2,
    // How far along each view ray it's gathered (m). Past this the plain fog has it covered.
    reach: 10,
  },

  brain: {
    // Heartbeats per second; tissue and vessels swell on each.
    beatRate: 0.9,
  },

  lights: {
    // Floor lamps: warm and steady, under a shade.
    lamp: {
      color: 0xffb070,
      intensity: 1.8,
      distance: 5,
      decay: 2,
    },
    // The grow lamp over Sprig's plant: warm and steady, so the plant reads from across the room.
    growLamp: {
      color: 0xffe2c0,
      intensity: 2.0,
      distance: 3.5,
      decay: 2,
    },
    // Bare bulbs. Rooms can override any of these per bulb.
    bulb: {
      color: 0xffd9a0,
      intensity: 3,
      distance: 6,
      decay: 2,
    },
    // Bulb flicker: slow waver plus random stuttering dropouts.
    flicker: {
      // Waver amount, 0..1 of intensity.
      waver: 0.06,
      // Average dropout bursts per second.
      dropouts: 0.12,
      // How far a dropout dims, 0..1.
      depth: 0.8,
    },
  },

  player: {
    eyeHeight: 1.3,
    // Collision circle radius, meters.
    radius: 0.3,
    // Colliders entirely below stepHeight or above height are ignored.
    height: 1.5,
    stepHeight: 0.2,
    // Meters per second.
    walkSpeed: 1.4,
    runSpeed: 2.6,
    // How fast speed eases toward the target. Lower feels heavier.
    acceleration: 8,
    lookSensitivity: 1,
    // Max look up/down from the horizon, degrees.
    pitchLimit: 80,
  },

  interact: {
    // Default reach from the eyes, meters. Interactables can override it.
    range: 2,
  },

  headBob: {
    on: true,
    // Vertical bob in meters at walk speed. Side sway is a fraction of this.
    amount: 0.03,
    // Meters walked per step.
    stepLength: 0.75,
  },

  audio: {
    // Master volume, 0..1.
    volume: 0.8,
    // Master multiplier while a tool is open, and how long the fade takes (seconds).
    duck: 0.1,
    duckTime: 0.6,
    drone: {
      volume: 0.35,
      // Base pitch, Hz.
      pitch: 55,
      // Lowpass cutoff, Hz. Higher is brighter and more present.
      cutoff: 160,
      // Fade in after the first click, seconds.
      fadeIn: 4,
    },
    // Radio static near interactables: full at `near` meters, silent past `far`.
    static: {
      volume: 0.06,
      near: 0.8,
      far: 5,
    },
    footsteps: {
      volume: 0.35,
    },
    // Bulb hum, positional: full volume within refDistance, silent past range (meters).
    hum: {
      volume: 0.08,
      // Mains frequency, Hz.
      pitch: 50,
      refDistance: 0.6,
      range: 5,
    },
    // Faint double thump, in time with the tissue's swell.
    heartbeat: {
      volume: 0.12,
    },
    // A far-off door or knock somewhere in the brain, every minGap..maxGap seconds.
    distant: {
      volume: 0.35,
      minGap: 70,
      maxGap: 200,
    },
    // Door creak, latch and thud, positional.
    door: {
      volume: 0.6,
      refDistance: 1,
      range: 12,
    },
  },

  flashlight: {
    on: true,
    color: 0xfff1d6,
    intensity: 10,
    distance: 14,
    decay: 2,
    // Cone half-angle, degrees.
    angle: 24,
    // Soft edge, 0 (hard) .. 1 (very soft).
    penumbra: 0.7,
    // How fast the beam catches up with the view. Lower lags more.
    follow: 12,
    // Slow idle drift of the beam.
    sway: 0.012,
    // Held slightly right of and below the eyes, camera space.
    offset: [0.18, -0.22, 0],
  },
}
