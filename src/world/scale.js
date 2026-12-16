import { config } from '../config.js'

// The whole house is built at the sizes below, then scaled up by this as one piece. The player
// isn't scaled, so above 1 makes them feel smaller in it.
export const WORLD_SCALE = 1.07

// Real-world sizes in meters. Build every room and prop against these so things read right from
// eye height. Heights are from the floor unless noted; [w, d, h] is width, depth, height.
export const SCALE = {
  eye: config.player.eyeHeight,

  // Doors, halls and ceilings are bigger than real: at real size they feel cramped in first
  // person. Furniture and objects stay real.
  room: {
    ceiling: 2.8,
    door: { width: 1.2, height: 2.3 },
    window: { sill: 0.9, height: 1.3, width: 1.1 },
    skirting: 0.1,
    switch: 1.1,
    hallway: 2.4,
  },

  furniture: {
    table: 0.75,
    desk: [1.2, 0.6, 0.75],
    seat: 0.45,
    bench: 0.9,
    cabinet: [1.0, 0.4, 0.55],
    shelf: { depth: 0.3, spacing: 0.35 },
    bookcase: 1.8,
    radiator: 0.6,
    locker: 1.85,
  },

  light: {
    tableLamp: 0.45,
    floorLamp: 1.5,
    // Bare bulb's drop below the ceiling.
    cord: 0.5,
  },

  objects: {
    // Floor plant pot: diameter, height.
    pot: [0.3, 0.28],
    smallPot: [0.12, 0.11],
    jar: [0.09, 0.14],
    candle: [0.05, 0.12],
    book: [0.16, 0.24],
  },

  music: {
    turntable: [0.45, 0.35, 0.12],
    platter: 0.3,
    // A 12" record and its sleeve.
    record: 0.3,
    sleeve: 0.315,
    crate: [0.35, 0.35, 0.3],
    speaker: [0.2, 0.25, 0.35],
  },
}
