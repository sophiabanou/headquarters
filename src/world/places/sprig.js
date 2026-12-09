import * as THREE from 'three'
import { seeded } from '../materials.js'
import { createPlant } from '../plant.js'
import { watchHabits } from '../../data/sprigData.js'
import { batch, blob, taperedTube } from '../anatomy.js'
import { lumpy } from '../tissue.js'

// The raised hollow on the west side, open to the ventricle.
export const site = 'alcove'

// A potted plant on a mound of tissue under one bare bulb, its roots reaching into the floor,
// a faint green light around it. Open, no door. The plant opens Sprig.
export function createPlace({ build, ground, ceiling, project, registerInteractable, open }) {
  const { m } = build
  const rand = seeded(5)

  // The pot stands on a mound; the box is only its collider.
  const top = 0.85
  build.box([-0.25, 0, -0.25], [0.25, top, 0.25], m.concrete).visible = false
  const mound = lumpy(new THREE.CylinderGeometry(0.2, 0.42, top + 0.25, 14, 8).translate(0, (top - 0.25) / 2, 0), 0.035, 5)
  // Flatten the crown so the pot sits level.
  const mp = mound.attributes.position
  for (let i = 0; i < mp.count; i++) if (mp.getY(i) > top - 0.02) mp.setY(i, top)
  mound.computeVertexNormals()

  // Roots from the pot, down the mound and out over the uneven floor.
  const roots = []
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.5
    const reach = 0.9 + rand() * 0.7
    const at = (r, y) => {
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      return [x, y ?? ground(x, z) - 0.005, z]
    }
    roots.push(taperedTube([at(0.1, top + 0.02), at(0.2, top - 0.02), at(0.27, top * 0.6), at(0.38, top * 0.25), at(0.5), at(0.5 + reach * 0.4), at(0.5 + reach)], 0.014, 0.003, 4))
  }
  // A few low lumps around the base, as if the floor rose to hold it.
  const lumps = []
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2
    const r = 0.5 + rand() * 0.3
    lumps.push(blob([Math.cos(a) * r, ground(Math.cos(a) * r, Math.sin(a) * r) - 0.02, Math.sin(a) * r], [0.18, 0.08, 0.18], 0.3))
  }
  batch(build, [
    [m.tissue, [mound, ...lumps]],
    [m.root, roots],
  ])

  const bulbY = 2.15
  build.bulb([0.15, bulbY, 0.35], { ceilingY: ceiling(0.15, 0.35) + 0.2, intensity: 2.5, distance: 4.5, flicker: { dropouts: 0.05 } })
  // Sprig's own color, faintly, low around the plant.
  const green = new THREE.PointLight(0x7fd06a, 0.9, 3.5, 2)
  green.position.set(0, 0.25, 1.1)
  build.add(green, { collide: false })

  // Grows and wilts with Sprig's habit data.
  const plant = createPlant(build)
  plant.group.position.set(0, top, 0)
  build.add(plant.group, { collide: false })
  let live = [0.5, 0]
  let previewing = false
  const stopWatching = watchHabits(({ stats, health }) => {
    live = [health, stats?.missed ?? 0]
    if (!previewing) plant.set(...live)
  })
  if (import.meta.env.DEV) {
    // Console: hq.plant(0.2, 0.6) previews health and missed; hq.plant() goes back to live data.
    ;(window.hq ??= {}).plant = (health, missed = 0) => {
      previewing = health != null
      plant.set(...(previewing ? [health, missed] : live))
    }
  }

  const unregister = registerInteractable({ mesh: plant.group, label: project.name, onInteract: () => open() })

  return {
    update(dt) {
      build.update(dt)
      plant.update(dt)
    },
    dispose() {
      stopWatching()
      unregister()
      plant.dispose()
      build.dispose()
    },
  }
}
