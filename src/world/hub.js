import * as THREE from 'three'
import { createBuilder } from './build.js'
import { projects } from '../projects.js'

// Room modules by project id: rooms/<id>.js exports createRoom, and optionally `door`, the style
// of its door in the hub (see door() in build.js).
const roomModules = Object.fromEntries(
  Object.entries(import.meta.glob('./rooms/*.js', { eager: true })).map(([path, mod]) => [
    path.slice('./rooms/'.length, -'.js'.length),
    mod,
  ]),
)

// Layout (meters, -z is "forward" from spawn). See ROADMAP 5.2.
//
//   z  1.0  ┌──┐  corridor 1.6 wide, ceiling 2.6
//           │S │  S = spawn, facing -z
//           │  │
//   z -10 ┌─┘  └─┐  chamber 5.8 x 5.8, ceiling 3.2
//         │      │
//    door ▯      │  door slot 0: west wall, z = -13
//         │      │
//   z -16 └──────┘
//        x -3    x 3
const CORRIDOR = { halfWidth: 0.8, start: 1, end: -10, height: 2.6 }
const CHAMBER = { x0: -3, x1: 3, z0: -10, z1: -16, height: 3.2 }

// Where rooms attach, in projects.json order. A room's origin sits on the inner face of the
// chamber wall at the doorway, and the room extends along its local -z, at most 4.4 m wide.
const SLOTS = [{ wall: 'west', center: -13, position: [-3.1, 0, -13], rotation: Math.PI / 2 }]
const DOOR = { width: 1, height: 2.1 }
// Door leaves open into the room behind each wall.
const SWING = { west: 1, east: -1, south: -1 }

export const spawn = { position: [0, 0, 0.3], yaw: 0 }

export function createHub({ scene, controls, interaction, overlay }) {
  const root = new THREE.Group()
  scene.add(root)
  const build = createBuilder({ parent: root, controls, interaction })

  const placed = projects
    .map((project, i) => ({ project, slot: SLOTS[i], create: roomModules[project.id]?.createRoom, style: roomModules[project.id]?.door }))
    .filter(({ project, slot, create }) => {
      if (!create) console.warn(`[hub] no room module for "${project.id}" (src/world/rooms/${project.id}.js)`)
      else if (!slot) console.warn(`[hub] no free door slot for "${project.id}"`)
      return create && slot
    })
  const doorsOn = (wall) =>
    placed
      .filter((p) => p.slot.wall === wall)
      .map((p) => ({ center: p.slot.center, ...DOOR, door: { swing: SWING[wall], sign: p.project.name, ...p.style } }))

  // Corridor
  const c = CORRIDOR
  const cw = c.halfWidth + 0.1
  build.floor(-cw - 0.1, c.end, cw + 0.1, c.start + 0.2)
  build.ceiling(-cw - 0.1, c.end, cw + 0.1, c.start + 0.2, { y: c.height })
  build.wall([-cw, c.start + 0.1], [cw, c.start + 0.1], { height: c.height })
  // Stop short of the chamber wall so their faces don't overlap at the opening.
  build.wall([-cw, c.start + 0.1], [-cw, c.end + 0.2], { height: c.height })
  build.wall([cw, c.start + 0.1], [cw, c.end + 0.2], { height: c.height })
  build.bulb([0, c.height - 0.35, -4.5], { ceilingY: c.height, intensity: 2, flicker: { dropouts: 0.08 } })

  // Chamber
  const h = CHAMBER
  build.floor(h.x0 - 0.1, h.z1 - 0.1, h.x1 + 0.1, h.z0 + 0.1)
  build.ceiling(h.x0 - 0.1, h.z1 - 0.1, h.x1 + 0.1, h.z0 + 0.1, { y: h.height })
  build.wall([h.x0, h.z0], [h.x1, h.z0], {
    height: h.height,
    openings: [{ center: 0, width: c.halfWidth * 2, height: c.height }],
  })
  build.wall([h.x0, h.z1], [h.x1, h.z1], { height: h.height, openings: doorsOn('south') })
  build.wall([h.x0, h.z0], [h.x0, h.z1], { height: h.height, openings: doorsOn('west') })
  build.wall([h.x1, h.z0], [h.x1, h.z1], { height: h.height, openings: doorsOn('east') })
  // Dim and restless: the brainstem.
  build.bulb([0, h.height - 0.6, -13], {
    ceilingY: h.height,
    intensity: 1.6,
    distance: 5,
    flicker: { dropouts: 0.25, depth: 0.9 },
  })

  const rooms = placed.map(({ project, slot, create }) => {
    const roomRoot = new THREE.Group()
    roomRoot.position.fromArray(slot.position)
    roomRoot.rotation.y = slot.rotation
    root.add(roomRoot)
    roomRoot.updateWorldMatrix(true, false)
    return create({
      root: roomRoot,
      build: createBuilder({ parent: roomRoot, controls, interaction }),
      project,
      registerInteractable: interaction.register,
      open: (hash) => overlay.open(project, { hash }),
    })
  })

  return {
    update(dt) {
      build.update(dt)
      for (const room of rooms) room.update(dt)
    },
  }
}
