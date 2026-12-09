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

  fog: {
    color: 0x1a1c1a,
    density: 0.15,
  },

  lights: {
    ambient: 0.12,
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
    eyeHeight: 1.6,
    // Collision circle radius, meters.
    radius: 0.3,
    // Colliders entirely below stepHeight or above height are ignored.
    height: 1.8,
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
