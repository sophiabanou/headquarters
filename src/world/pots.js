import * as THREE from 'three'
import { retroMaterial } from '../core/retroMaterial.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Small clay pots for Sprig's habit shelves, and the succulents that grow in them. Builders
// return geometries in their own local space, base at y = 0.

// Clay pot, open at the top, with a rolled rim. r: radius at the rim.
export function potGeometry(r, h) {
  const profile = [
    [r * 0.62, 0],
    [r * 0.92, h * 0.8],
    [r * 1.08, h * 0.82],
    [r * 1.1, h],
    [r * 0.94, h],
    [r * 0.9, h * 0.86],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return new THREE.LatheGeometry(profile, 9)
}

export const soilGeometry = (r, h) => new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.012, 9).translate(0, h * 0.84, 0)

const EASE = 1.5
const SICKLY = new THREE.Color(0x8a8450)

// Succulents and cacti for the habit pots, each base at y = 0 and about 6-9 cm tall, the size of
// a small pot's plant. Each returns { geometries, color, size }, size scaling it up to sit
// proud of the rim.
const KINDS = [
  // Echeveria: a tight rosette of fat pointed leaves, dusty blue-green.
  () => {
    const out = []
    const rings = [[5, 0.026, 1.1], [7, 0.032, 0.75], [9, 0.036, 0.45]]
    rings.forEach(([n, len, tilt], r) => {
      for (let k = 0; k < n; k++) {
        const g = new THREE.ConeGeometry(len * 0.38, len, 4).scale(1, 1, 0.45).translate(0, len / 2, 0)
        g.rotateX(tilt).rotateY((k / n) * Math.PI * 2 + r * 0.5).translate(0, 0.004 + (2 - r) * 0.004, 0)
        out.push(g)
      }
    })
    return { geometries: out, color: 0x86a898, size: 1.8 }
  },
  // Barrel cactus: a ribbed squat ball.
  () => {
    const ball = new THREE.SphereGeometry(0.03, 10, 6).scale(1, 0.95, 1).translate(0, 0.026, 0)
    const pos = ball.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getZ(i), pos.getX(i))
      const k = 1 + 0.08 * Math.cos(a * 10)
      pos.setX(i, pos.getX(i) * k)
      pos.setZ(i, pos.getZ(i) * k)
    }
    ball.computeVertexNormals()
    return { geometries: [ball], color: 0x4e7a44 }
  },
  // Column cactus with an arm.
  () => {
    const body = new THREE.CylinderGeometry(0.014, 0.017, 0.08, 7).translate(0, 0.04, 0)
    const top = new THREE.SphereGeometry(0.014, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.08, 0)
    const elbow = new THREE.CylinderGeometry(0.009, 0.009, 0.02, 6).rotateZ(Math.PI / 2).translate(0.022, 0.035, 0)
    const arm = new THREE.CylinderGeometry(0.009, 0.009, 0.028, 6).translate(0.03, 0.049, 0)
    const cap = new THREE.SphereGeometry(0.009, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.03, 0.063, 0)
    return { geometries: [body, top, elbow, arm, cap], color: 0x5a8448 }
  },
  // Haworthia: an upright clump of narrow pointed leaves, dark green.
  () => {
    const out = []
    for (let k = 0; k < 11; k++) {
      const len = 0.045 + (k % 3) * 0.01
      const g = new THREE.ConeGeometry(0.008, len, 3).translate(0, len / 2, 0)
      g.rotateX(0.2 + (k % 3) * 0.18).rotateY(k * 2.4)
      out.push(g)
    }
    return { geometries: out, color: 0x3f6a40, size: 1.4 }
  },
]

// A succulent or cactus in each pot, one per habit in Sprig's order: it's there while the habit
// is done today, plumper and greener the healthier the habit. Pots past the last habit, and
// habits not done yet, show bare soil. tops: pot soil positions (parent space). Returns
// { meshes, set(perHabit), update(dt), dispose() }.
export function habitPots(tops) {
  const pots = tops.map((top, i) => {
    const { geometries, color, size = 1 } = KINDS[i % KINDS.length]()
    const geometry = mergeGeometries(geometries)
    const material = retroMaterial({ color })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.copy(top)
    mesh.rotation.y = i * 1.7
    return { mesh, material, size, base: new THREE.Color(color), now: { shown: 0, health: 0.5 }, target: { shown: 0, health: 0.5 } }
  })

  function apply(pot) {
    const { shown, health } = pot.now
    pot.mesh.visible = shown > 0.01
    pot.mesh.scale.setScalar(Math.max(1e-4, pot.size * shown * (0.75 + 0.25 * health)))
    pot.material.color.copy(SICKLY).lerp(pot.base, 0.4 + 0.6 * health)
  }
  pots.forEach(apply)

  let placed = false
  return {
    meshes: pots.map((pot) => pot.mesh),
    set(perHabit = []) {
      pots.forEach((pot, i) => {
        const h = perHabit[i]
        pot.target = { shown: h?.done ? 1 : 0, health: h ? h.health : 0.5 }
        // The first data snaps, later changes grow in.
        if (!placed) pot.now = { ...pot.target }
        apply(pot)
      })
      placed = true
    },
    update(dt) {
      const k = 1 - Math.exp((-3 * dt) / EASE)
      for (const pot of pots) {
        let moved = false
        for (const key of ['shown', 'health']) {
          const d = pot.target[key] - pot.now[key]
          if (Math.abs(d) < 1e-3) continue
          pot.now[key] += d * k
          moved = true
        }
        if (moved) apply(pot)
      }
    },
    dispose() {
      for (const pot of pots) {
        pot.mesh.geometry.dispose()
        pot.material.dispose()
      }
    },
  }
}
