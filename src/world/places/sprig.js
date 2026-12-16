import * as THREE from 'three'
import { createPlant } from '../plant.js'
import { growLamp, plantMister, wateringCan } from '../props.js'
import { flickerLight } from '../flicker.js'
import { config } from '../../config.js'
import { watchHabits } from '../../data/sprigData.js'
import { batch } from '../anatomy.js'
import { habitPots, potGeometry, soilGeometry } from '../pots.js'
import { SCALE } from '../scale.js'

// The living room's back corner, by the west window.
export const site = 'living-northwest'

// Inside corner of the living room's north and west walls, in the house's frame.
const CORNER = [-4.375, -9.875]

// Sprig's corner: a pothos in a glazed planter on a plant stand, under a grow lamp, and two small
// shelves of pots on the wall, one per habit. The pothos grows with the habits (see plant.js). The plant opens Sprig; the shelves open its habits.
export function createPlace({ root, build, project, registerInteractable, open }) {
  const { m } = build
  const v = (x, y, z) => new THREE.Vector3(x, y, z)

  // Spots face into the room diagonally; this corner is built square to the walls instead, so
  // its boxes are exact colliders. x runs east from the west wall, z south from the north wall.
  const corner = new THREE.Group()
  corner.position.copy(root.worldToLocal(root.parent.localToWorld(v(CORNER[0], 0, CORNER[1]))))
  corner.quaternion.copy(root.getWorldQuaternion(new THREE.Quaternion()).invert())
  root.add(corner)
  corner.updateMatrixWorld(true)
  const at = { to: corner }

  const own = []
  const keep = (material) => (own.push(material), material)

  // The plant on its stand, out from the corner far enough that its leaves clear the walls.
  const POT = { x: 0.45, z: 0.45 }
  // Faces into the room, where its flower opens.
  const plant = createPlant(build, { facing: Math.atan2(1, 1) })
  plant.group.position.set(POT.x, 0, POT.z)
  build.add(plant.group, { ...at, collide: false })
  // Collides as a box round the stand and planter, not the leaves.
  const f = plant.footprint
  const block = new THREE.Mesh(new THREE.BoxGeometry(f * 2, plant.soilY, f * 2), m.wood)
  block.visible = false
  block.position.set(POT.x, plant.soilY / 2, POT.z)
  build.add(block, at)

  // A grow lamp tucked into the corner behind it, its neck arched over the leaves. Steady, with
  // only the faintest waver, so the plant is the warmest thing in the room.
  const LAMP_FOOT = v(0.14, 0, 0.14)
  const lamp = growLamp(m, { height: 1.8, reach: Math.hypot(POT.x - LAMP_FOOT.x, POT.z - LAMP_FOOT.z) })
  for (const material of lamp.materials) keep(material)
  lamp.group.position.copy(LAMP_FOOT)
  lamp.group.rotation.y = Math.atan2(POT.x - LAMP_FOOT.x, POT.z - LAMP_FOOT.z)
  build.add(lamp.group, { ...at, collide: false })
  const g = config.lights.growLamp
  const light = new THREE.PointLight(g.color, g.intensity, g.distance, g.decay)
  light.position.copy(lamp.light)
  lamp.group.add(light)
  build.tick(flickerLight(light, { waver: 0.02, dropouts: 0 }).update)

  // Two shelves on the west wall, four pots each, filled in Sprig's habit order. A watering can
  // and a mister at the end.
  const habits = new THREE.Group()
  build.add(habits, { ...at, collide: false })
  const SHELF_Z = [0.7, 1.75]
  const SHELF_DEPTH = 0.2
  const smallPot = { r: SCALE.objects.smallPot[0] / 2 / 1.1, h: SCALE.objects.smallPot[1] }
  const potGeos = []
  const soilGeos = []
  const tops = []
  for (const [k, y] of [0.95, 1.3].entries()) {
    build.box([0.002, y - 0.025, SHELF_Z[0]], [SHELF_DEPTH, y, SHELF_Z[1]], m.wood, { to: habits })
    for (const z of [SHELF_Z[0] + 0.05, SHELF_Z[1] - 0.07]) {
      build.box([0.002, y - 0.16, z], [0.02, y - 0.025, z + 0.02], m.metal, { to: habits, collide: false })
      build.box([0.02, y - 0.045, z], [SHELF_DEPTH - 0.03, y - 0.025, z + 0.02], m.metal, { to: habits, collide: false })
    }
    for (let i = 0; i < 4; i++) {
      const z = SHELF_Z[0] + 0.1 + i * 0.195
      potGeos.push(potGeometry(smallPot.r, smallPot.h).translate(0.1, y, z))
      soilGeos.push(soilGeometry(smallPot.r, smallPot.h).translate(0.1, y, z))
      tops.push(v(0.1, y + smallPot.h * 0.84 + 0.006, z))
    }
    const tool = k === 0 ? wateringCan() : plantMister()
    for (const material of tool.materials) keep(material)
    tool.group.position.set(0.1, y, SHELF_Z[1] - 0.07)
    // Spout and nozzle along the shelf, toward the pots.
    tool.group.rotation.y = Math.PI
    build.add(tool.group, { to: habits, collide: false })
  }
  batch(
    build,
    [
      [m.pot, potGeos],
      [m.soil, soilGeos],
    ],
    { to: habits },
  )
  const herbs = habitPots(tops)
  for (const mesh of herbs.meshes) build.add(mesh, { to: habits, collide: false })

  let live = null
  let previewing = false
  function use({ health, missed, today, perHabit }) {
    plant.set(health, missed, today)
    herbs.set(perHabit)
  }
  const stopWatching = watchHabits(({ stats, health }) => {
    live = { health, missed: stats?.missed ?? 0, today: stats?.today ?? 0, perHabit: stats?.perHabit ?? [] }
    if (!previewing) use(live)
  })
  if (import.meta.env.DEV) {
    // Console: hq.plant(0.9, 0.1, 0.6) previews health, missed and today, with made-up habits in
    // every pot (today's share of them done); hq.plant() goes back to live data.
    const tones = ['lilac', 'mint', 'peach', 'lemon', 'sky', 'rose']
    ;(window.hq ??= {}).plant = (health, missed = 0, today = 0) => {
      previewing = health != null
      const perHabit = tops.map((_, i) => ({ id: `preview-${i}`, color: tones[i % tones.length], health, done: (i + 0.5) / tops.length <= today }))
      use(previewing ? { health, missed, today, perHabit } : live)
    }
  }

  const unregister = [
    registerInteractable({ mesh: plant.group, label: project.name, onInteract: () => open() }),
    registerInteractable({ mesh: habits, label: 'Habits', onInteract: () => open('#/habits') }),
  ]

  return {
    update(dt) {
      build.update(dt)
      plant.update(dt)
      herbs.update(dt)
    },
    dispose() {
      stopWatching()
      for (const u of unregister) u()
      plant.dispose()
      lamp.group.traverse((o) => o.geometry?.dispose())
      herbs.dispose()
      for (const material of own) material.dispose()
      build.dispose()
    },
  }
}
