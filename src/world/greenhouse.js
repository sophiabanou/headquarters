import * as THREE from 'three'
import { retroMaterial } from '../core/retroMaterial.js'
import { leafGeometry } from './vines.js'

// Things for a witch's greenhouse grown into the brain. Builders return geometries or groups in
// their own local space, base at y = 0.

// Sprig's habit tones (../sprig/src/utils/tones.js), muted to sit in the fog.
const TONES = { lilac: 0xb7a0d8, mint: 0x8fd4ac, peach: 0xf0b088, lemon: 0xe6d47a, sky: 0x8cbce0, rose: 0xe08ca2 }
export const toneColor = (name) => new THREE.Color(TONES[name] ?? TONES.lilac)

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

// Stoppered glass jar with something murky inside.
export function jar(mats, { r = 0.05, h = 0.14, fill = 0.6, liquid }) {
  const group = new THREE.Group()
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8, 1, true).translate(0, h / 2, 0), mats.glass)
  const inside = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.9, h * fill, 8).translate(0, (h * fill) / 2 + 0.004, 0), liquid)
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.5, 0.03, 6).translate(0, h + 0.01, 0), mats.cork)
  group.add(inside, glass, cork)
  return group
}

// Stub of a candle with a flame. Returns { group, flame }.
export function candle(mats, { r = 0.018, h = 0.08 }) {
  const group = new THREE.Group()
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 6).translate(0, h / 2, 0), mats.wax))
  // A drip down one side.
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.5, h * 0.6, 4).translate(r, h * 0.55, 0), mats.wax))
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.03, 4).translate(0, h + 0.02, 0), mats.flame)
  group.add(flame)
  return { group, flame }
}

// Iron cauldron on three stubby feet, with a faintly glowing brew. Returns { group, brew }.
export function cauldron(mats, { r = 0.3 } = {}) {
  const group = new THREE.Group()
  const profile = []
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI * 0.92
    profile.push(new THREE.Vector2(Math.cos(a) * r, r + Math.sin(a) * r * 0.85))
  }
  profile.push(new THREE.Vector2(r * 0.86, r * 1.78), new THREE.Vector2(r * 0.95, r * 1.8), new THREE.Vector2(r * 0.95, r * 1.74))
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 12).translate(0, 0.06, 0), mats.iron)
  group.add(body)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2
    group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.12, 4).translate(Math.cos(a) * r * 0.6, 0.06, Math.sin(a) * r * 0.6), mats.iron))
  }
  const brew = new THREE.Mesh(new THREE.CircleGeometry(r * 0.84, 12).rotateX(-Math.PI / 2).translate(0, 0.06 + r * 1.62, 0), mats.brew)
  group.add(brew)
  return { group, brew }
}

// Bunch of herbs hung upside down to dry: a tie and stalks fanning down. Hangs from y = 0.
export function herbBundle(rand) {
  const out = [new THREE.CylinderGeometry(0.012, 0.012, 0.03, 5).translate(0, -0.03, 0)]
  const stalks = 5 + Math.floor(rand() * 4)
  for (let i = 0; i < stalks; i++) {
    const len = 0.16 + rand() * 0.12
    const g = new THREE.ConeGeometry(0.02 + rand() * 0.015, len, 4).rotateX(Math.PI)
    g.translate(0, -0.04 - len / 2, 0).rotateZ((rand() - 0.5) * 0.5).rotateX((rand() - 0.5) * 0.5)
    out.push(g)
  }
  return out
}

const LEAVES = 9
const EASE = 1.5
const HEALTHY = new THREE.Color(0x4f7a3a)
const SICKLY = new THREE.Color(0x7d7a40)

// A herb in each pot, one per habit in Sprig's order; pots past the last habit stay bare.
// tops: pot soil positions (parent space). Returns { meshes, set(perHabit), update(dt), dispose() }.
export function herbPots(tops, { budMaterial }) {
  const leafMat = retroMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  const leaves = new THREE.InstancedMesh(leafGeometry(), leafMat, tops.length * LEAVES)
  const buds = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), budMaterial, tops.length)
  leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(tops.length * LEAVES * 3).fill(1), 3)
  buds.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(tops.length * 3).fill(1), 3)

  const pots = tops.map((top, i) => ({
    top,
    turn: i * 1.7,
    now: { has: 0, health: 0.5, done: 0 },
    target: { has: 0, health: 0.5, done: 0 },
    color: toneColor(),
  }))

  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  function apply(i) {
    const { top, turn, now } = pots[i]
    const count = now.has * (3 + 6 * now.health)
    for (let j = 0; j < LEAVES; j++) {
      const grow = THREE.MathUtils.clamp(count - j, 0, 1)
      dummy.position.copy(top).y += 0.01 + j * 0.006
      // Tilt from upright: the young inner leaves stand, weak ones droop.
      dummy.rotation.set(0.35 + (j % 3) * 0.25 + (1 - now.health) * 0.8, turn + j * 2.4, 0, 'YXZ')
      dummy.scale.setScalar(Math.max(1e-4, grow * (0.07 + 0.05 * now.health)))
      dummy.updateMatrix()
      leaves.setMatrixAt(i * LEAVES + j, dummy.matrix)
      leaves.setColorAt(i * LEAVES + j, color.copy(SICKLY).lerp(HEALTHY, now.health).multiplyScalar(0.85 + (j % 3) * 0.1))
    }
    dummy.position.copy(top).y += 0.06 + 0.1 * now.health
    dummy.rotation.set(0, 0, 0)
    dummy.scale.setScalar(Math.max(1e-4, now.has * now.done * 0.022))
    dummy.updateMatrix()
    buds.setMatrixAt(i, dummy.matrix)
    buds.setColorAt(i, pots[i].color)
  }
  const flush = () => {
    leaves.instanceMatrix.needsUpdate = true
    leaves.instanceColor.needsUpdate = true
    buds.instanceMatrix.needsUpdate = true
    buds.instanceColor.needsUpdate = true
    leaves.computeBoundingSphere()
    buds.computeBoundingSphere()
  }
  pots.forEach((_, i) => apply(i))
  flush()

  let placed = false
  return {
    meshes: [leaves, buds],
    set(perHabit = []) {
      pots.forEach((pot, i) => {
        const h = perHabit[i]
        pot.target = h ? { has: 1, health: h.health, done: h.done ? 1 : 0 } : { has: 0, health: 0.5, done: 0 }
        if (h) pot.color = toneColor(h.color)
        // The first data snaps, later changes grow in.
        if (!placed) pot.now = { ...pot.target }
      })
      placed = true
      pots.forEach((_, i) => apply(i))
      flush()
    },
    update(dt) {
      const k = 1 - Math.exp((-3 * dt) / EASE)
      let changed = false
      pots.forEach((pot, i) => {
        let moved = false
        for (const key of ['has', 'health', 'done']) {
          const d = pot.target[key] - pot.now[key]
          if (Math.abs(d) < 1e-3) continue
          pot.now[key] += d * k
          moved = true
        }
        if (moved) apply(i)
        changed ||= moved
      })
      if (changed) flush()
    },
    dispose() {
      leafMat.dispose()
      leaves.dispose()
      buds.dispose()
    },
  }
}
