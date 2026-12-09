import * as THREE from 'three'
import { retroMaterial } from '../core/retroMaterial.js'
import { seeded } from './materials.js'

const LEAVES = 10
const SOIL_Y = 0.19
// Seconds for the plant to ease most of the way to a new health.
const EASE = 1.5

const HEALTHY = new THREE.Color(0x4f7a3a)
const SICKLY = new THREE.Color(0x7d7a40)
const BROWN = new THREE.Color(0x6b4a2a)

// A potted plant whose height, leaf count, color and droop follow health (0..1). `missed` (0..1)
// browns up to three of the lowest leaves. Gentle at both ends: never lush overnight, never dead.
export function createPlant(build) {
  const { m } = build
  const rand = seeded(7)
  const group = new THREE.Group()
  const part = (geometry, material, y = 0, to = group) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.y = y
    return build.add(mesh, { to, collide: false })
  }

  // Open top, so the soil sits below the rim instead of fighting the pot's lid.
  part(new THREE.CylinderGeometry(0.14, 0.1, 0.22, 8, 1, true), m.pot, 0.11)
  part(new THREE.CylinderGeometry(0.13, 0.13, 0.01, 8), m.soil, 0.185)
  // Unit height from its base, scaled to the current length.
  const stem = part(new THREE.CylinderGeometry(0.012, 0.016, 1, 4).translate(0, 0.5, 0), m.stem, SOIL_Y)

  const leafGeometry = new THREE.PlaneGeometry(0.07, 0.2).translate(0, 0.1, 0)
  const materials = []
  const leaves = []
  for (let i = 0; i < LEAVES; i++) {
    // Pivot on the stem: yaw around it, the mesh tilts out from it.
    const pivot = new THREE.Group()
    pivot.rotation.y = i * 2.4 + rand() * 0.4
    build.add(pivot, { to: group, collide: false })
    const material = retroMaterial({ color: HEALTHY, side: THREE.DoubleSide })
    materials.push(material)
    const mesh = part(leafGeometry, material, 0, pivot)
    leaves.push({
      pivot,
      mesh,
      material,
      // Up the stem, bottom first, a little uneven.
      along: 0.25 + (0.7 * i) / (LEAVES - 1) + (rand() - 0.5) * 0.06,
      tilt: 0.95 - i * 0.06 + (rand() - 0.5) * 0.15,
      size: 0.85 + rand() * 0.3,
    })
  }

  let health = 0.5
  let missed = 0
  let target = { health, missed }
  let placed = false

  function apply() {
    const length = 0.2 + 0.22 * health
    stem.scale.y = length
    // Fractional leaf count: the newest leaf grows in rather than popping.
    const count = 4 + 6 * health
    const brown = missed * 3
    for (let i = 0; i < LEAVES; i++) {
      const leaf = leaves[i]
      const grow = THREE.MathUtils.clamp(count - i, 0, 1)
      const browned = THREE.MathUtils.clamp(brown - i, 0, 1)
      leaf.pivot.position.y = SOIL_Y + length * leaf.along
      leaf.mesh.visible = grow > 0.01
      leaf.mesh.scale.setScalar(leaf.size * (0.7 + 0.35 * health) * grow)
      // Radians past the leaf's own tilt; more when weak or browned. ~π/2 is horizontal.
      leaf.mesh.rotation.x = Math.min(2.1, leaf.tilt + (1 - health) * 0.8 + browned * 0.5)
      leaf.material.color.copy(SICKLY).lerp(HEALTHY, health).lerp(BROWN, browned * 0.8)
    }
  }
  apply()

  return {
    group,
    // The first call snaps; later ones ease, so a change after closing Sprig is visible.
    set(nextHealth, nextMissed = 0) {
      target = { health: THREE.MathUtils.clamp(nextHealth, 0, 1), missed: THREE.MathUtils.clamp(nextMissed, 0, 1) }
      if (!placed) {
        placed = true
        ;({ health, missed } = target)
        apply()
      }
    },
    update(dt) {
      if (Math.abs(target.health - health) < 1e-3 && Math.abs(target.missed - missed) < 1e-3) return
      const k = 1 - Math.exp((-3 * dt) / EASE)
      health += (target.health - health) * k
      missed += (target.missed - missed) * k
      apply()
    },
    dispose() {
      for (const material of materials) material.dispose()
    },
  }
}
