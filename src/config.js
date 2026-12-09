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
}
