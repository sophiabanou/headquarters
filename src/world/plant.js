import * as THREE from 'three'
import { retroMaterial } from '../core/retroMaterial.js'
import { seeded } from './materials.js'
import { isCalm } from '../core/motion.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Planter: rim radius and height, glazed ceramic on a saucer.
const POT_R = 0.17
const POT_H = 0.32
// Plant stand: height of its top, and its radius.
const STAND = { h: 0.2, r: 0.2 }
const SOIL_Y = STAND.h + 0.012 + POT_H * 0.86
// Stems at most, and how many even with nothing kept: always a full plant.
const STEMS = 12
const MIN_STEMS = 8
// Leaves on a stem, fewest and most.
const LEAVES_PER_STEM = [3, 6]
// Seconds for the plant to ease most of the way to a new state.
const EASE = 1.5
// How far stems and leaves stir in the draft, radians. Slow and small: enough to catch the eye
// in a still room.
const STIR = { stem: 0.03, leaf: 0.07 }

const HEALTHY = new THREE.Color(0x4f7a3a)
const SICKLY = new THREE.Color(0x8a8444)
const BROWN = new THREE.Color(0x6b4a2a)

// Stem of unit length: up out of the soil, kinked a little sideways by `kink`, its tip nodding
// over toward +z by `nod`.
const arch = (kink, nod) => new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(kink, 0.7 + nod * 0.5, 0.01), new THREE.Vector3(kink * 0.4, 1, nod))

// A pothos in a glazed planter on a little wooden stand, as anyone might keep in a living room:
// tall stems standing up out of the pot all the way round, heart-shaped leaves alternating up
// each. Health (0..1) sets how many stems (never fewer than a full plant), how tall, how big and
// green the leaves. `missed` (0..1) browns leaves, oldest stems first, and lets them droop.
// `today` (0..1) grows a new leaf unfurling at the top. Gentle at both ends: never lush
// overnight, never dead. It stirs a little in a draft, still under reduced effects. Base of the
// stand at y = 0. facing: the yaw toward the room, where its flower opens; a yaw turns +z to
// (sin, cos).
export function createPlant(build, { facing = 0 } = {}) {
  const { m } = build
  const rand = seeded(7)
  const group = new THREE.Group()
  const own = []
  const keep = (material) => (own.push(material), material)
  const glaze = keep(retroMaterial({ color: 0xc8bfa8, map: m.maps.plain, side: THREE.DoubleSide }))
  const part = (geometry, material, to = group) => build.add(new THREE.Mesh(geometry, material), { to, collide: false })

  // Stand: a round top on three splayed legs, joined by a ring.
  part(new THREE.CylinderGeometry(STAND.r, STAND.r, 0.025, 14).translate(0, STAND.h - 0.0125, 0), m.wood)
  const up = new THREE.Vector3(0, 1, 0)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5
    const top = new THREE.Vector3(Math.cos(a) * STAND.r * 0.65, STAND.h - 0.025, Math.sin(a) * STAND.r * 0.65)
    const foot = new THREE.Vector3(Math.cos(a) * STAND.r * 1.05, 0, Math.sin(a) * STAND.r * 1.05)
    const leg = new THREE.CylinderGeometry(0.014, 0.01, top.distanceTo(foot), 5)
    leg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, top.clone().sub(foot).normalize()))
    leg.translate(...top.clone().add(foot).multiplyScalar(0.5).toArray())
    part(leg, m.wood)
  }
  part(new THREE.TorusGeometry(STAND.r * 0.86, 0.008, 4, 14).rotateX(Math.PI / 2).translate(0, STAND.h * 0.4, 0), m.wood)

  // Saucer, then the planter: a rounded belly, a rolled lip, open at the top.
  const lathe = (points, segments = 16) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments)
  const R = POT_R
  part(lathe([[0, 0], [R * 0.9, 0], [R * 0.96, 0.022], [R * 0.9, 0.024], [R * 0.84, 0.006], [0, 0.006]]).translate(0, STAND.h, 0), glaze)
  const H = POT_H
  part(
    lathe([[R * 0.7, 0], [R * 0.76, 0.012], [R * 0.95, H * 0.35], [R, H * 0.75], [R, H * 0.9], [R * 1.05, H * 0.93], [R * 1.05, H], [R * 0.94, H], [R * 0.92, H * 0.88]]).translate(0, STAND.h + 0.012, 0),
    glaze,
  )
  part(new THREE.CylinderGeometry(R * 0.92, R * 0.92, 0.012, 14).translate(0, SOIL_Y - 0.006, 0), m.soil)

  // Stems, oldest first, each a pivot in the soil carrying its arch and its leaves. Golden-angle
  // turns, so however many are showing, they're spread all the way round. The oldest lean out a
  // little; newer ones stand straight in the middle.
  const leafGeometry = heartLeafGeometry()
  const stems = []
  for (let i = 0; i < STEMS; i++) {
    const age = i / (STEMS - 1)
    const yaw = i * 2.4 + rand() * 0.3
    const pivot = new THREE.Group()
    const from = R * (0.4 - 0.3 * age) * (0.7 + 0.3 * rand())
    pivot.position.set(Math.sin(yaw) * from, SOIL_Y, Math.cos(yaw) * from)
    build.add(pivot, { to: group, collide: false })
    const curve = arch((rand() - 0.5) * 0.1, 0.03 + rand() * 0.12)
    part(new THREE.TubeGeometry(curve, 12, 0.012, 4), m.stem, pivot)
    const leaves = []
    const [few, most] = LEAVES_PER_STEM
    const many = few + Math.floor(rand() * (most - few + 1))
    for (let j = 0; j < many; j++) {
      // Spaced up the stem, unevenly, the last at the tip.
      const t = THREE.MathUtils.clamp(0.18 + (j / (many - 1)) * 0.82 + (j < many - 1 ? (rand() - 0.5) * 0.1 : 0), 0.12, 1)
      const holder = new THREE.Group()
      curve.getPoint(t, holder.position)
      build.add(holder, { to: pivot, collide: false })
      const material = keep(retroMaterial({ color: HEALTHY, side: THREE.DoubleSide }))
      const mesh = part(leafGeometry, material, holder)
      leaves.push({
        t,
        holder,
        mesh,
        // Alternating up the stem, each turned its own way round it.
        turn: (j % 2 ? 1 : -1) * (0.9 + rand() * 1.0) + (rand() - 0.5) * 0.6,
        // Some held higher or lower than the rest, some rolled to one side.
        pitch: (rand() - 0.5) * 0.6,
        roll: (rand() - 0.5) * 0.8,
        size: 0.6 + rand() * 0.75,
        tint: 0.85 + rand() * 0.3,
        phase: rand() * 6.3,
        tilt: 0,
      })
    }
    stems.push({
      pivot,
      leaves,
      yaw,
      curve,
      lean: 0.02 + (1 - age) * 0.08 + rand() * 0.08,
      height: 0.55 + rand() * 0.5,
      phase: rand() * 6.3,
      tilt: 0,
    })
  }

  // Today's new leaf, still rolled, unfurling at the top of the youngest stem.
  const shoot = keep(retroMaterial({ color: 0x8aae5e }))
  const spike = part(new THREE.ConeGeometry(0.012, 1, 5).translate(0, 0.5, 0), shoot)

  // One small flower, once every habit is done today: on the stem leaning most toward the room,
  // held out from it and facing sideways.
  const petals = keep(retroMaterial({ color: 0xe8508a, emissive: 0x4a1028, side: THREE.DoubleSide }))
  const eye = keep(retroMaterial({ color: 0xf2c840, emissive: 0x3a2c08 }))
  const turned = (yaw) => Math.abs(Math.atan2(Math.sin(yaw - facing), Math.cos(yaw - facing)))
  const host = stems.slice(0, MIN_STEMS).reduce((best, s) => (turned(s.yaw) < turned(best.yaw) ? s : best))
  const flower = new THREE.Group()
  host.curve.getPoint(0.7, flower.position)
  build.add(flower, { to: host.pivot, collide: false })
  // Its own little stalk, out from the stem and curving up to the bloom.
  const stalk = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0.035), new THREE.Vector3(0, 0.02, 0.05))
  part(new THREE.TubeGeometry(stalk, 6, 0.0035, 4), m.stem, flower)
  const bloom = new THREE.Group()
  bloom.position.copy(stalk.getPoint(1))
  // Undo the stem's lean, so it faces out level.
  bloom.rotation.x = -host.lean
  flower.add(bloom)
  part(flowerGeometry(), petals, bloom)
  part(new THREE.CircleGeometry(0.32, 8).translate(0, 0, 0.04), eye, bloom)

  let state = { health: 0.5, missed: 0, today: 0 }
  let target = { ...state }
  let placed = false
  let time = 0

  function apply() {
    const { health, missed, today } = state
    // Fractional count: the newest stem grows in rather than popping.
    const count = MIN_STEMS + (STEMS - MIN_STEMS) * health
    const brown = missed * STEMS * 4.5 * 0.25
    let n = 0
    let newest = stems[0]
    for (let i = 0; i < STEMS; i++) {
      const s = stems[i]
      const grow = THREE.MathUtils.clamp(count - i, 0, 1)
      s.pivot.visible = grow > 0.01
      if (grow > 0.5) newest = s
      const length = s.height * (0.5 + 0.14 * health) * Math.max(grow, 1e-3)
      s.pivot.scale.setScalar(length)
      s.tilt = s.lean + (1 - health) * 0.08
      for (const leaf of s.leaves) {
        const browned = THREE.MathUtils.clamp(brown - n++, 0, 1)
        // Out from the stem and angled down, more when weak; the top ones held higher.
        leaf.tilt = 0.75 + leaf.pitch + (1 - leaf.t) * 0.45 + (1 - health) * 0.2 + browned * 0.35
        // Leaves keep their real size as the stem's scale changes; smaller toward the tip.
        leaf.mesh.scale.setScalar((leaf.size * (0.12 + 0.03 * health) * (1.1 - 0.3 * leaf.t)) / length)
        leaf.mesh.material.color.copy(SICKLY).lerp(HEALTHY, 0.55 + 0.45 * health).lerp(BROWN, browned * 0.8).multiplyScalar(leaf.tint)
      }
    }
    spike.visible = today > 0.02
    const open = THREE.MathUtils.smoothstep(today, 0.85, 1)
    flower.visible = open > 0.01
    flower.scale.setScalar(1 / host.pivot.scale.x)
    bloom.scale.setScalar(Math.max(1e-4, 0.026 * open))
    newest.pivot.updateMatrix()
    spike.position.copy(newest.curve.getPoint(1, new THREE.Vector3()).applyMatrix4(newest.pivot.matrix))
    spike.scale.set(1, 0.03 + 0.08 * today, 1)
    stir()
  }

  // The draft: each stem sways on its own slow beat, its leaves flutter a little faster.
  function stir() {
    const k = isCalm() ? 0 : 1
    for (const s of stems) {
      const p = s.phase
      s.pivot.rotation.set(s.tilt + k * STIR.stem * (Math.sin(time * 0.5 + p) + 0.4 * Math.sin(time * 1.3 + p * 2)), s.yaw + k * STIR.stem * Math.sin(time * 0.4 + p * 3), 0, 'YXZ')
      for (const leaf of s.leaves) {
        const q = leaf.phase
        leaf.holder.rotation.set(leaf.tilt + k * STIR.leaf * Math.sin(time * 1.1 + q), leaf.turn + k * STIR.leaf * 0.7 * Math.sin(time * 0.8 + q * 2), leaf.roll, 'YXZ')
      }
    }
  }
  apply()

  return {
    group,
    soilY: SOIL_Y,
    radius: POT_R,
    // Footprint radius, for a collider.
    footprint: STAND.r * 1.05,
    // The first call snaps; later ones ease, so a change after closing Sprig is visible.
    set(health, missed = 0, today = 0) {
      const clamp = (x) => THREE.MathUtils.clamp(x, 0, 1)
      target = { health: clamp(health), missed: clamp(missed), today: clamp(today) }
      if (!placed) {
        placed = true
        state = { ...target }
        apply()
      }
    },
    update(dt) {
      time += dt
      const keys = Object.keys(target)
      if (keys.every((key) => Math.abs(target[key] - state[key]) < 1e-3)) return stir()
      const k = 1 - Math.exp((-3 * dt) / EASE)
      for (const key of keys) state[key] += (target[key] - state[key]) * k
      apply()
    },
    dispose() {
      for (const material of own) material.dispose()
    },
  }
}

// Heart-shaped leaf: base at the origin, blade along +y, face along +z, about unit length,
// folded a little at the midrib.
function heartLeafGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, 0.12)
  s.bezierCurveTo(-0.25, -0.08, -0.62, 0.1, -0.5, 0.45)
  s.bezierCurveTo(-0.4, 0.75, -0.1, 0.9, 0, 1)
  s.bezierCurveTo(0.1, 0.9, 0.4, 0.75, 0.5, 0.45)
  s.bezierCurveTo(0.62, 0.1, 0.25, -0.08, 0, 0.12)
  const g = new THREE.ShapeGeometry(s, 4).translate(0, -0.12, 0)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setZ(i, -0.18 * Math.abs(pos.getX(i)))
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

// Five rounded petals round a centre, unit radius, facing +z, cupped forward a little.
function flowerGeometry() {
  const petals = []
  for (let k = 0; k < 5; k++) {
    const g = new THREE.CircleGeometry(1, 8).scale(0.42, 0.55, 1).translate(0, 0.5, 0)
    g.rotateX(-0.25).rotateZ((k / 5) * Math.PI * 2)
    petals.push(g)
  }
  return mergeGeometries(petals)
}
