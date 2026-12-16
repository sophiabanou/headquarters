import * as THREE from 'three'
import { SCALE } from './scale.js'
import { floorLamp } from './props.js'
import { flickerLight } from './flicker.js'
import { config } from '../config.js'

// The house: a small apartment the brain has partly taken over. Meters; -z is "forward" from
// spawn. Walls run on the grid lines below; rooms are the cells between them.
//
//   x  -4.5          -1.2     1.2  1.5            4.5
//  z -10  ┌───w────────────w─────────┬──────w──────────┐
//         │                          │                 │
//         │ ●                      ● │               ● │
//         │                          │                 │
//      -7 w       living room        │     bedroom     w
//         │                          │                 │
//         │            ✶             ┤ door     ✶      │
//         │                          │                 │
//      -4 ├──────────────┬   ▫   ┬───┴─────────────────┤
//         │              │       │                     │
//         │              │       ┤ door      study   ● w
//         │   kitchen    ▫       │                     │
//         w              │   ✶   ├─────────────────────┤ -1.5
//         │              │ entry ┤ door    bathroom    w
//         │ ●      ✶     │       │                     │
//       1 └──────────────┤       ├─────────────────────┘
//                        │ ○  ✶  │
//     2.5                └───═───┘
//
// w windows, ▫ open doorways, ┤ doors that open, ═ front door (shut for good), ○ spawn facing
// north, ● spots for tools, ✶ bare bulbs.

export const CEILING = SCALE.room.ceiling

const OUTER = 0.25
const INNER = 0.12

// Floor areas, between wall centerlines.
export const ROOMS = [
  { name: 'living', x: [-4.5, 1.5], z: [-10, -4], floor: 'wood' },
  { name: 'bedroom', x: [1.5, 4.5], z: [-10, -4], floor: 'wood' },
  { name: 'entry', x: [-1.2, 1.2], z: [-4, 2.5], floor: 'wood' },
  { name: 'kitchen', x: [-4.5, -1.2], z: [-4, 1], floor: 'tile' },
  { name: 'study', x: [1.2, 4.5], z: [-4, -1.5], floor: 'wood' },
  { name: 'bathroom', x: [1.2, 4.5], z: [-1.5, 1], floor: 'tile' },
]

// Straight walls between two centerline points [x, z]. Doors: `open` is a bare frame, `door` opens
// with E, `locked` never opens. Only the front door has glass. `swing` is the side a leaf opens
// into (see build.door). Windows sit at `at` along the wall; `small` is a high, narrow bathroom
// window.
export const WALLS = [
  { a: [-4.5, -10], b: [4.5, -10], outer: true, windows: [{ at: -3 }, { at: -0.6 }, { at: 3 }] },
  { a: [-4.5, -10], b: [-4.5, 1], outer: true, windows: [{ at: -7 }, { at: -1.5 }] },
  { a: [4.5, -10], b: [4.5, 1], outer: true, windows: [{ at: -7 }, { at: -2.75 }, { at: -0.25, small: true }] },
  { a: [-4.5, 1], b: [-1.2, 1], outer: true },
  { a: [1.2, 1], b: [4.5, 1], outer: true },
  { a: [-1.2, 2.5], b: [1.2, 2.5], outer: true, doors: [{ at: 0, kind: 'locked', swing: 1, front: true }] },
  { a: [-4.5, -4], b: [4.5, -4], doors: [{ at: 0, kind: 'open' }] },
  { a: [1.5, -10], b: [1.5, -4], doors: [{ at: -5.4, kind: 'door', swing: -1 }] },
  // The entry's sides run unbroken to the front door, so the hall's walls stay flush.
  { a: [-1.2, -4], b: [-1.2, 2.5], doors: [{ at: -2, kind: 'open' }] },
  {
    a: [1.2, -4],
    b: [1.2, 2.5],
    doors: [
      { at: -2.75, kind: 'door', swing: -1 },
      { at: -0.25, kind: 'door', swing: -1 },
    ],
  },
  { a: [1.2, -1.5], b: [4.5, -1.5] },
]

// Floor lamps, steady where the bulbs flicker.
export const LAMPS = [
  { at: [-4.0, -5.9] },
  { at: [1.95, -9.4] },
]

export const BULBS = [
  { at: [-1.5, -7] },
  { at: [3, -6.8] },
  { at: [0, -1.5] },
  { at: [0, 1.6] },
  { at: [-2.7, -0.6] },
]

// Where tools can live. A place module asks for one by name; otherwise they're handed out in this
// order. Each faces the middle of its room (its local +z).
export const SPOTS = [
  { name: 'living-northwest', at: [-3.9, -9.4], room: 'living' },
  { name: 'living-northeast', at: [0.9, -9.4], room: 'living' },
  { name: 'bedroom', at: [3.9, -9.4], room: 'bedroom' },
  { name: 'study', at: [3.9, -2.1], room: 'study' },
  { name: 'kitchen', at: [-3.9, 0.4], room: 'kitchen' },
]

export const spawn = { position: [0, 0, 1.4], yaw: 0 }

// The way in, and the one door that never opens: oxblood paint, warm light through its glass and
// under it, as if someone left a light on outside.
const FRONT_DOOR = { paint: 0x5a1a18, glass: 0xc89a5a, glow: 0xd89a50 }

const SKIRTING_DEPTH = 0.02
// Door casing width, so skirting stops where it starts.
const CASING = 0.1
const SMALL_WINDOW = { sill: 1.5, height: 0.5, width: 0.6 }

const BOUNDS = {
  x: [Math.min(...ROOMS.map((r) => r.x[0])), Math.max(...ROOMS.map((r) => r.x[1]))],
  z: [Math.min(...ROOMS.map((r) => r.z[0])), Math.max(...ROOMS.map((r) => r.z[1]))],
}

// Floors, ceiling, walls with their doors and windows, skirting and bulbs.
export function buildHouse(build) {
  const { m } = build
  const floors = { wood: m.wood, tile: m.floor }
  // Out to the outer walls' outside faces where a room meets the edge.
  const edge = (v, [lo, hi]) => (v === lo ? v - OUTER / 2 : v === hi ? v + OUTER / 2 : v)
  for (const r of ROOMS) {
    build.floor(edge(r.x[0], BOUNDS.x), edge(r.z[0], BOUNDS.z), edge(r.x[1], BOUNDS.x), edge(r.z[1], BOUNDS.z), { material: floors[r.floor] })
  }
  const pad = OUTER / 2
  build.ceiling(BOUNDS.x[0] - pad, BOUNDS.z[0] - pad, BOUNDS.x[1] + pad, BOUNDS.z[1] + pad, { y: CEILING })

  const { door } = SCALE.room
  for (const w of WALLS) {
    const thickness = thicknessOf(w)
    const doors = (w.doors ?? []).map((d) => ({
      center: d.at,
      width: door.width,
      height: door.height,
      door: d.kind === 'open' ? { leaf: false } : { swing: d.swing, locked: d.kind === 'locked', glazed: !!d.front, ...(d.front && FRONT_DOOR) },
    }))
    const windows = (w.windows ?? []).map((o) => {
      const size = o.small ? SMALL_WINDOW : SCALE.room.window
      return { center: o.at, width: size.width, sill: size.sill, height: size.sill + size.height, window: {} }
    })
    build.wall(w.a, w.b, { height: CEILING, thickness, extend: [reach(w, w.a), reach(w, w.b)], openings: [...doors, ...windows] })
  }
  skirting(build)

  for (const b of BULBS) {
    const [x, z] = b.at
    build.bulb([x, CEILING - SCALE.light.cord, z], { ceilingY: CEILING })
  }

  const o = config.lights.lamp
  for (const { at: [x, z] } of LAMPS) {
    const lamp = floorLamp(m, { height: SCALE.light.floorLamp })
    lamp.group.position.set(x, 0, z)
    build.add(lamp.group)
    const light = new THREE.PointLight(o.color, o.intensity, o.distance, o.decay)
    light.position.copy(lamp.bulb).add(lamp.group.position)
    build.add(light, { collide: false })
    // Only the faintest waver: these are the steady lights.
    build.tick(flickerLight(light, { waver: 0.025, dropouts: 0 }).update)
  }
}

const thicknessOf = (w) => (w.outer ? OUTER : INNER)

// How far a wall runs past its end point p. Into the middle of another wall (a T): to just short
// of that wall's far face, so neither its end nor its faces share a plane with it. Elsewhere (a
// corner): half its own thickness, so the corner closes.
function reach(w, p) {
  for (const o of WALLS) {
    if (o === w) continue
    const along = o.a[0] !== o.b[0] ? 0 : 1
    const across = 1 - along
    if (p[across] !== o.a[across]) continue
    const [lo, hi] = [Math.min(o.a[along], o.b[along]), Math.max(o.a[along], o.b[along])]
    if (p[along] > lo && p[along] < hi) return thicknessOf(o) / 2 - 0.01
  }
  return thicknessOf(w) / 2
}

const axisOf = (w) => (w.a[0] !== w.b[0] ? 0 : 1)

// Walls running along `axis` on `line` that cover part of [lo, hi].
const wallsOn = (axis, line, [lo, hi]) =>
  WALLS.filter((w) => axisOf(w) === axis && w.a[1 - axis] === line && Math.min(w.a[axis], w.b[axis]) < hi && Math.max(w.a[axis], w.b[axis]) > lo)

// Around each room along its inside faces, broken at doors. Runs along x reach into the corners;
// runs along z stop against them, so no two runs overlap.
function skirting(build) {
  const h = SCALE.room.skirting
  const { door } = SCALE.room
  for (const r of ROOMS) {
    const span = [r.x, r.z]
    // face[a][end]: the inside face of the wall on the room's low or high side along axis a.
    const face = [0, 1].map((a) => span[a].map((line, end) => line + (end ? -1 : 1) * (thicknessOf(wallsOn(1 - a, line, span[1 - a])[0]) / 2)))
    for (const along of [0, 1]) {
      const across = 1 - along
      const inset = along === 1 ? SKIRTING_DEPTH : 0
      const [lo, hi] = [face[along][0] + inset, face[along][1] - inset]
      for (const end of [0, 1]) {
        const walls = wallsOn(along, span[across][end], span[along])
        const f = face[across][end]
        const [d0, d1] = [f, f + (end ? -1 : 1) * SKIRTING_DEPTH].sort((p, q) => p - q)
        const gaps = walls
          .flatMap((w) => (w.doors ?? []).map((d) => [d.at - door.width / 2 - CASING, d.at + door.width / 2 + CASING]))
          .sort((p, q) => p[0] - q[0])
        let cursor = lo
        for (const [g0, g1] of [...gaps, [hi, hi]]) {
          const stop = Math.min(g0, hi)
          if (stop > cursor) {
            const [a, b] = along === 0 ? [[cursor, 0, d0], [stop, h, d1]] : [[d0, 0, cursor], [d1, h, stop]]
            build.box(a, b, build.m.trim, { collide: false })
          }
          cursor = Math.max(cursor, g1)
        }
      }
    }
  }
}

// Spots with their facing resolved: { name, position, yaw, ceiling }.
export function spots() {
  return SPOTS.map((s) => {
    const [x, z] = s.at
    const room = ROOMS.find((r) => r.name === s.room)
    const [fx, fz] = [(room.x[0] + room.x[1]) / 2, (room.z[0] + room.z[1]) / 2]
    return { name: s.name, position: [x, 0, z], yaw: Math.atan2(fx - x, fz - z), ceiling: CEILING }
  })
}

// Every door and window as a rectangle on its wall, casing included: { axis, line, along, y }.
// axis is the index (0 x, 1 z) the wall runs along, line its centerline on the other axis.
export function openings() {
  const pad = CASING + 0.02
  return WALLS.flatMap((w) => {
    const axis = w.a[0] !== w.b[0] ? 0 : 1
    const line = w.a[1 - axis]
    const doors = (w.doors ?? []).map((d) => ({ at: d.at, width: SCALE.room.door.width, y: [0, SCALE.room.door.height] }))
    const windows = (w.windows ?? []).map((o) => {
      const size = o.small ? SMALL_WINDOW : SCALE.room.window
      return { at: o.at, width: size.width, y: [size.sill, size.sill + size.height] }
    })
    return [...doors, ...windows].map((o) => ({
      axis,
      line,
      along: [o.at - o.width / 2 - pad, o.at + o.width / 2 + pad],
      y: [Math.max(0, o.y[0] - pad), o.y[1] + pad],
    }))
  })
}

// The room a point (x, z) is in, if any.
export const roomAt = (x, z) => ROOMS.find((r) => x >= r.x[0] && x <= r.x[1] && z >= r.z[0] && z <= r.z[1])
