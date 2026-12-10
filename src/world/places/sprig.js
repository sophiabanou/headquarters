import * as THREE from 'three'
import { seeded } from '../materials.js'
import { createPlant } from '../plant.js'
import { watchHabits } from '../../data/sprigData.js'
import { batch, crawl, taperedTube, sagPath } from '../anatomy.js'
import { clearance, surfacePoint } from '../cavern.js'
import { retroMaterial } from '../../core/retroMaterial.js'
import { flickerLight } from '../flicker.js'
import { createVines, growing, growingInstances, leafGeometry } from '../vines.js'
import { candle, cauldron, herbBundle, herbPots, jar, potGeometry, soilGeometry, toneColor } from '../greenhouse.js'

// The living room's back corner, by the west window.
export const site = 'living-northwest'

// Seconds for the room to ease most of the way to new data.
const EASE = 2.5
// Clearance between vines and the tissue: more than its heartbeat swell (1.4 cm at most), so they
// never sink into it.
const GAP = 0.02

// A witch's greenhouse with no glass: the alcove itself, overrun. A potting bench with Sprig's
// plant under a bare bulb, shelves of pots (one per habit), jars, candles, a cauldron, herbs
// drying on a cord. Vines crawl out over the tissue as far as the habits let them: a few when
// things slip, spilling out of the alcove when they're kept. Flowers open for today's progress;
// leaves brown and drop for missed days. The plant opens Sprig; the shelves open its habits.
export function createPlace({ root, build, ground, ceiling, project, registerInteractable, open }) {
  const { m } = build
  const rand = seeded(5)
  const v = (x, y, z) => new THREE.Vector3(x, y, z)

  const own = []
  const keep = (material) => (own.push(material), material)
  const mats = {
    glass: keep(retroMaterial({ color: 0x9fb8a0, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })),
    cork: keep(retroMaterial({ color: 0x6e5236 })),
    wax: keep(retroMaterial({ color: 0xd8ccb0, emissive: 0x2a2010 })),
    flame: keep(new THREE.MeshBasicMaterial({ color: 0xffc070 })),
    iron: keep(retroMaterial({ color: 0x2e2c2a, map: m.maps.plain })),
    brew: keep(new THREE.MeshBasicMaterial({ color: 0x3f7a34 })),
    dried: keep(retroMaterial({ color: 0x6a6238 })),
    liquids: [0x55662a, 0x6a2a34, 0x3a4a6a, 0x8a6a2a].map((color) => keep(retroMaterial({ color }))),
  }
  const vineMats = {
    stem: keep(growing(retroMaterial({ color: 0x3e4c2a }))),
    leaf: keep(growing(retroMaterial({ color: 0xffffff, side: THREE.DoubleSide }))),
    // Unlit, so the blossoms glow faintly in the dark.
    flower: keep(growing(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }))),
    // Pulled forward in depth: they lie flat on the floor.
    fallen: keep(growing(retroMaterial({ color: 0x6b4a2a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))),
  }
  const budMaterial = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }))

  // Planks have no colliders of their own; solid() adds one in short pieces, so the place's turn
  // doesn't swell a long box across the walkway.
  const plank = (min, max, options = {}) => build.box(min, max, m.wood, { collide: false, ...options })
  function solid(min, max) {
    const axis = max[0] - min[0] > max[2] - min[2] ? 0 : 2
    const n = Math.ceil((max[axis] - min[axis]) / 0.3)
    for (let i = 0; i < n; i++) {
      const a = [...min]
      const b = [...max]
      a[axis] = min[axis] + ((max[axis] - min[axis]) * i) / n
      b[axis] = min[axis] + ((max[axis] - min[axis]) * (i + 1)) / n
      build.collider(new THREE.Box3(v(...a), v(...b)))
    }
  }
  // A touch wider than the corner they hold, so their faces never share a plane with a plank's.
  const legs = (x0, x1, z0, z1, top, to) => {
    for (const x of [x0, x1 - 0.05]) for (const z of [z0, z1 - 0.05]) plank([x - 0.004, Math.min(0, ground(x, z)) - 0.05, z - 0.004], [x + 0.054, top, z + 0.054], { to })
  }

  // Potting bench against the back, the plant in the middle.
  const BENCH = { x0: -0.7, x1: 0.7, z0: -1.38, z1: -0.95, top: 0.82 }
  plank([BENCH.x0, BENCH.top - 0.04, BENCH.z0], [BENCH.x1, BENCH.top, BENCH.z1])
  plank([BENCH.x0 + 0.05, 0.24, BENCH.z0 + 0.03], [BENCH.x1 - 0.05, 0.27, BENCH.z1 - 0.03])
  legs(BENCH.x0, BENCH.x1, BENCH.z0, BENCH.z1, BENCH.top - 0.04)
  solid([BENCH.x0, 0, BENCH.z0], [BENCH.x1, BENCH.top, BENCH.z1])

  const plant = createPlant(build)
  plant.group.position.set(0, BENCH.top, -1.15)
  build.add(plant.group, { collide: false })

  for (const [x, z, r, h, fill, liquid] of [
    [-0.52, -1.22, 0.05, 0.16, 0.7, 0],
    [-0.4, -1.28, 0.035, 0.1, 0.5, 1],
    [-0.6, -1.06, 0.04, 0.12, 0.8, 2],
    [0.48, -1.27, 0.055, 0.18, 0.4, 3],
  ]) {
    const j = jar(mats, { r, h, fill, liquid: mats.liquids[liquid] })
    j.position.set(x, BENCH.top, z)
    build.add(j, { collide: false })
  }
  let firstFlame = null
  for (const [x, z, h] of [
    [0.28, -1.05, 0.07],
    [0.34, -1.12, 0.11],
    [0.6, -1.1, 0.05],
  ]) {
    const c = candle(mats, { h })
    c.group.position.set(x, BENCH.top, z)
    build.add(c.group, { collide: false })
    firstFlame ??= c.flame
  }
  const candleLight = new THREE.PointLight(0xffb060, 0.7, 2.4, 2)
  candleLight.position.set(0.4, BENCH.top + 0.2, -1.05)
  build.add(candleLight, { collide: false })
  build.tick(flickerLight(candleLight, { bulb: firstFlame, waver: 0.18, dropouts: 0.3, depth: 0.35 }).update)

  build.bulb([0.1, 2.05, -0.85], { ceilingY: ceiling(0.1, -0.85) + 0.2, intensity: 2.4, distance: 4.5, flicker: { dropouts: 0.05 } })

  // Shelves down both sides, two tiers of pots each. Pots fill in Sprig's habit order.
  const habits = new THREE.Group()
  build.add(habits, { collide: false })
  const POT = { r: 0.07, h: 0.13 }
  const potGeos = []
  const tops = []
  for (const s of [
    { x0: -1.75, x1: -1.42, z0: -0.55, z1: 0.75, front: 1 },
    { x0: 1.2, x1: 1.52, z0: -0.45, z1: 0.65, front: -1 },
  ]) {
    for (const y of [0.4, 0.85]) {
      plank([s.x0, y - 0.03, s.z0], [s.x1, y, s.z1], { to: habits })
      for (let i = 0; i < 4; i++) {
        const z = s.z0 + ((i + 0.5) / 4) * (s.z1 - s.z0)
        const x = (s.x0 + s.x1) / 2 + s.front * 0.03
        potGeos.push(potGeometry(POT.r, POT.h).translate(x, y, z), soilGeometry(POT.r, POT.h).translate(x, y, z))
        tops.push(v(x, y + POT.h * 0.84 + 0.006, z))
      }
    }
    legs(s.x0, s.x1, s.z0, s.z1, 1.0, habits)
    solid([s.x0, 0, s.z0], [s.x1, 1, s.z1])
  }
  batch(
    build,
    [
      [m.pot, potGeos.filter((_, i) => i % 2 === 0)],
      [m.soil, potGeos.filter((_, i) => i % 2 === 1)],
    ],
    { to: habits },
  )
  const herbs = herbPots(tops, { budMaterial })
  for (const mesh of herbs.meshes) build.add(mesh, { collide: false })

  // Nearest point on the cavern's surface, in the place's frame.
  const unturn = root.quaternion.clone().invert()
  const snap = (p) => {
    const hit = surfacePoint(root.localToWorld(p.clone()))
    return { position: root.worldToLocal(hit.position), normal: hit.normal.applyQuaternion(unturn) }
  }
  // Cavern clearance at a local (x, z).
  const roomAt = (x, z) => {
    const p = root.localToWorld(v(x, 0, z))
    return clearance(p.x, p.z)
  }

  // Pots hanging over the furniture on three cords.
  const hanging = [
    { x: -0.42, z: -1.18, y: 1.85, r: 0.1 },
    { x: -1.58, z: 0.15, y: 1.75, r: 0.11 },
    { x: 1.36, z: -0.05, y: 1.8, r: 0.1 },
  ]
  const cords = []
  for (const p of hanging) {
    const top = ceiling(p.x, p.z) + 0.1
    const knot = v(p.x, Math.min(top - 0.1, p.y + 0.55), p.z)
    cords.push(taperedTube([knot, v(p.x, top, p.z)], 0.006, 0.006, 3))
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2
      cords.push(taperedTube([v(p.x + Math.cos(a) * p.r, p.y + 0.15, p.z + Math.sin(a) * p.r), knot], 0.005, 0.005, 3))
    }
    batch(build, [
      [m.pot, [potGeometry(p.r, 0.16).translate(p.x, p.y, p.z)]],
      [m.soil, [soilGeometry(p.r, 0.16).translate(p.x, p.y, p.z)]],
    ])
  }

  // Herbs drying on a cord strung across, above head height.
  const cordA = snap(v(-1.9, 2.4, 0.35)).position
  const cordB = snap(v(1.8, 2.4, 0.25)).position
  const cordPath = sagPath(cordA, cordB, 0.15, 12)
  cords.push(taperedTube(cordPath, 0.006, 0.006, 3))
  const bundles = []
  const along = new THREE.CatmullRomCurve3(cordPath)
  for (let i = 0; i < 7; i++) {
    const at = along.getPointAt(0.12 + (i / 6) * 0.76 + (rand() - 0.5) * 0.04)
    const turn = rand() * Math.PI
    bundles.push(...herbBundle(rand).map((g) => g.rotateY(turn).translate(at.x, at.y, at.z)))
  }
  batch(build, [
    [m.cord, cords],
    [mats.dried, bundles],
  ])

  // Cauldron by the entrance, its brew the room's green.
  const brewed = cauldron(mats)
  brewed.group.position.set(-1.32, ground(-1.32, 1.2) - 0.02, 1.2)
  build.add(brewed.group, { collide: false })
  solid([-1.62, 0, 0.9], [-1.02, 0.6, 1.5])
  const green = new THREE.PointLight(0x7fd06a, 0.9, 3.2, 2)
  green.position.copy(brewed.group.position).y += 0.85
  build.add(green, { collide: false })
  build.tick(flickerLight(green, { waver: 0.25, dropouts: 0 }).update)

  // Vines. birth: how much growth they wait for; the far reaches of the alcove come last.
  const vines = []
  const heart = v(0, 0, -1.15)
  const birthAt = (p, late = 0) => Math.min(0.62, 0.04 + 0.4 * Math.min(1, Math.hypot(p.x - heart.x, p.z - heart.z) / 2.8) + late + rand() * 0.06)
  const spanFor = (birth) => Math.min(1 - birth, 0.28 + rand() * 0.15)
  function creeper(start, dir, length, { late = 0, radius = 0.02 } = {}) {
    const points = []
    const normals = []
    const hit = snap(start)
    crawl(snap, hit.position, dir, length, 0.07, rand, (position, normal) => {
      points.push(position.clone().addScaledVector(normal, radius + GAP))
      normals.push(normal.clone())
    })
    if (points.length < 4) return
    const birth = birthAt(points[0], late)
    vines.push({ points, normals, birth, span: spanFor(birth), radius })
  }
  // Hangs from `from`, swaying down `drop` meters; leaves face `facing`.
  function tendril(from, drop, facing, { birth, radius = 0.014 }) {
    const points = []
    const sway = v(rand() - 0.5, 0, rand() - 0.5).multiplyScalar(0.12)
    for (let i = 0; i <= 6; i++) {
      const t = i / 6
      points.push(from.clone().add(v(0, -drop * t, 0)).addScaledVector(sway, Math.sin(t * Math.PI * 1.5)))
    }
    vines.push({ points, normals: [facing], birth, span: Math.min(1 - birth, 0.25 + rand() * 0.1), radius })
  }

  // Out from under the bench.
  for (let i = 0; i < 20; i++) {
    const x = BENCH.x0 + rand() * (BENCH.x1 - BENCH.x0)
    const a = Math.PI * (0.15 + rand() * 0.7)
    creeper(v(x, ground(x, -1.25), -1.25), v(Math.cos(a) * (rand() < 0.5 ? 1 : -1), 0.3, -Math.abs(Math.sin(a)) * 0.6 + 0.2), 1.6 + rand() * 1.6)
  }
  // Up the walls and over the ceiling, all around but the mouth.
  for (let i = 0; i < 40; i++) {
    const a = -Math.PI * 0.82 + (i / 39) * Math.PI * 1.64 + (rand() - 0.5) * 0.15
    const dir = v(Math.sin(a), 0, -Math.cos(a))
    const p = v(0, 0, -0.2)
    while (roomAt(p.x, p.z) > -0.1 && p.length() < 3) p.addScaledVector(dir, 0.05)
    p.y = ground(p.x, p.z) + 0.3
    // Every fifth one an old, thick trunk.
    creeper(p, v(rand() - 0.5, 1, rand() - 0.5), 2.5 + rand() * 2, { radius: i % 5 === 0 ? 0.038 : 0.018 + rand() * 0.01 })
  }
  // Spilling out of the alcove toward the ventricle, only when things go well.
  for (let i = 0; i < 16; i++) {
    const x = -1.4 + (i / 15) * 2.6
    creeper(v(x, ground(x, 0.9), 0.9), v((rand() - 0.5) * 0.6, 0, 1), 2.2 + rand() * 1.6, { late: 0.18 })
  }
  // Tendrils from the ceiling, kept above head height where people walk.
  for (let i = 0, tries = 0; i < 30 && tries < 240; tries++) {
    const x = (rand() - 0.5) * 3.4
    const z = -1.4 + rand() * 3
    const room = roomAt(x, z)
    if (room < -0.05) continue
    const top = snap(v(x, ceiling(x, z), z)).position
    const lowest = room > 0.3 ? 1.95 : 1.2
    const drop = Math.min(0.3 + rand() * 0.8, top.y - ground(x, z) - lowest)
    if (drop < 0.2) continue
    tendril(top, drop, v(-x, 0, -z).normalize(), { birth: birthAt(top, 0.15) })
    i++
  }
  // Over the rims of the hanging pots and down the shelf fronts.
  for (const p of hanging) {
    for (let k = 0; k < 7; k++) {
      const a = rand() * Math.PI * 2
      const out = v(Math.cos(a), 0, Math.sin(a))
      tendril(v(p.x, p.y + 0.16, p.z).addScaledVector(out, p.r * 1.05), 0.35 + rand() * 0.55, out, { birth: 0.06 + rand() * 0.25 })
    }
  }
  for (const top of tops) {
    if (rand() > 0.8) continue
    const out = v(top.x < 0 ? 1 : -1, 0, 0)
    tendril(top.clone().addScaledVector(out, POT.r), top.y > 0.6 ? 0.55 + rand() * 0.25 : 0.2 + rand() * 0.15, out, { birth: 0.1 + rand() * 0.3 })
  }

  const tangle = createVines(vines, { ...vineMats, rand })
  for (const mesh of tangle.meshes) build.add(mesh, { collide: false })

  // Fallen leaves on the floor, more of them the more days were missed. Bloom slot = rank.
  const litter = []
  for (let tries = 0; litter.length < 70 && tries < 400; tries++) {
    const x = (rand() - 0.5) * 3.6
    const z = -1.5 + rand() * 3
    if (roomAt(x, z) < 0.05) continue
    const a = rand() * Math.PI * 2
    litter.push({ position: v(x, ground(x, z) + 0.015, z), dir: v(Math.cos(a), 0, Math.sin(a)), normal: v(0, 1, 0), size: 0.06 + rand() * 0.04, birth: rand() * 0.6 })
  }
  const fallen = growingInstances(leafGeometry(), vineMats.fallen, litter)
  for (let i = 0; i < litter.length; i++) fallen.setColorAt(i, new THREE.Color(0xffffff).multiplyScalar(0.7 + rand() * 0.4))
  build.add(fallen, { collide: false })

  // Leaf colors: each leaf its own green; the lowest-ranked brown first as days are missed.
  const leafRank = tangle.spots.map(() => rand())
  const leafTint = tangle.spots.map(() => 0.8 + rand() * 0.35)
  const HEALTHY = new THREE.Color(0x4a7a36)
  const SICKLY = new THREE.Color(0x7a7a3e)
  const BROWN = new THREE.Color(0x6b4a2a)
  const c = new THREE.Color()
  function tintLeaves({ health, missed }) {
    for (let i = 0; i < leafRank.length; i++) {
      const brown = THREE.MathUtils.clamp((missed * 0.55 - leafRank[i]) / 0.05, 0, 1)
      c.copy(SICKLY).lerp(HEALTHY, 0.4 + 0.6 * health).lerp(BROWN, brown * 0.85).multiplyScalar(leafTint[i])
      tangle.leaves.setColorAt(i, c)
    }
    tangle.leaves.instanceColor.needsUpdate = true
  }
  // Flowers wear the habits' colors, in turn.
  function tintFlowers(perHabit) {
    const tones = perHabit?.length ? perHabit.map((h) => h.color) : ['lilac', 'rose', 'lemon']
    for (let i = 0; i < tangle.flowers.count; i++) tangle.flowers.setColorAt(i, toneColor(tones[i % tones.length]))
    tangle.flowers.instanceColor.needsUpdate = true
  }

  // growth: how far the vines reach, never bare. bloom: today's progress. missed: past days undone.
  const state = (health, today, missed) => ({ growth: 0.15 + 0.85 * health, bloom: today, missed, health })
  let now = null
  let target = state(0.5, 0, 0)
  function show(s) {
    tangle.set(s)
    vineMats.fallen.userData.grow.set(s.missed, 1)
    tintLeaves(s)
  }

  let live = null
  let previewing = false
  function use({ health, missed, today, perHabit }) {
    target = state(health, today, missed)
    plant.set(health, missed)
    herbs.set(perHabit)
    tintFlowers(perHabit)
    if (!now) show((now = { ...target }))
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
      if (Object.keys(target).some((k) => Math.abs(target[k] - now[k]) > 1e-3)) {
        const k = 1 - Math.exp((-3 * dt) / EASE)
        for (const key of Object.keys(target)) now[key] += (target[key] - now[key]) * k
        show(now)
      }
    },
    dispose() {
      stopWatching()
      for (const u of unregister) u()
      plant.dispose()
      herbs.dispose()
      for (const material of own) material.dispose()
      build.dispose()
    },
  }
}
