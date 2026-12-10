import * as THREE from 'three'
import { seeded } from './materials.js'
import {
  batch,
  blob,
  brainstem,
  crawlingNeuron,
  crawlingVessels,
  nerveBundle,
  pool,
  pulseLight,
  sagPath,
  signals,
  strand,
  taperedTube,
} from './anatomy.js'
import { LOBES, PASSAGES, STEM, ceilingAt, floorAt, footprint, surfacePoint } from './cavern.js'
import { locker, radiator } from './props.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const lobe = (name) => LOBES.find((l) => l.name === name)

// Everything living on and in the cavity: vessels, neurons, the brainstem and its nerves,
// hanging folds, strands, pools, lights, and the few things the brain has swallowed.
export function dressCavern(build, cavern) {
  const { m } = build
  const rand = seeded(42)
  const geo = { artery: [], vein: [], nerve: [], tissue: [], strand: [] }

  // Starting spots picked from the mesh's own vertices, by which way they face.
  const { positions, normals } = cavern
  const spots = { floor: [], wall: [], ceiling: [] }
  for (let i = 0; i < positions.length / 3; i++) {
    const ny = normals[i * 3 + 1]
    spots[ny > 0.6 ? 'floor' : ny < -0.45 ? 'ceiling' : 'wall'].push(i)
  }
  // Each vertex stands for about one grid cell of surface (0.01 m²); `perM2` → a count.
  const pick = (kind, perM2) =>
    spots[kind]
      .filter(() => rand() < perM2 * 0.01)
      .map((i) => surfacePoint(v(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])))

  // Vessels everywhere, densest overhead; neurons in the walls and ceiling.
  for (const [kind, perM2, radius] of [
    ['ceiling', 0.2, 0.03],
    ['wall', 0.15, 0.022],
    ['floor', 0.035, 0.016],
  ]) {
    for (const g of crawlingVessels(surfacePoint, pick(kind, perM2), { radius, rand })) (rand() < 0.6 ? geo.artery : geo.vein).push(g)
  }
  for (const start of [...pick('wall', 0.05), ...pick('ceiling', 0.05)]) {
    const n = crawlingNeuron(surfacePoint, start, { rand, size: 0.05 + rand() * 0.04 })
    geo.nerve.push(n.soma, ...n.branches)
  }

  // The brainstem, rising from the ventricle floor into the dome.
  const [sx, sz] = STEM.at
  const bottom = floorAt(sx, sz)
  const top = ceilingAt(sx, sz)
  const column = brainstem({ x: sx, z: sz, bottom: bottom - 0.1, top: top + 0.15, rand, scale: 1.7 })
  geo.nerve.push(...column.fibers)
  geo.tissue.push(column.core, ...column.collar)
  geo.artery.push(...column.arteries)
  build.collider(new THREE.Box3(v(sx - 0.62, bottom, sz - 0.62), v(sx + 0.62, top, sz + 0.62)))
  const crown = v(sx, bottom + (top - bottom) * 0.62, sz)

  // Two nerve bundles hanging along the passage from spawn, then down into the brainstem.
  const route = [[0, 1.2], ...PASSAGES.map((p) => p.from), PASSAGES.at(-1).to]
  const curves = []
  for (const offset of [-0.38, 0.36]) {
    const points = []
    for (let i = 0; i < route.length - 1; i++) {
      const [ax, az] = route[i]
      const [bx, bz] = route[i + 1]
      const len = Math.hypot(bx - ax, bz - az)
      // Perpendicular, so the two bundles run side by side.
      const px = (-(bz - az) / len) * offset
      const pz = ((bx - ax) / len) * offset
      const steps = Math.max(1, Math.round(len / 1.3))
      for (let s = 0; s < steps; s++) {
        const t = s / steps
        const x = ax + (bx - ax) * t + px
        const z = az + (bz - az) * t + pz
        points.push(v(x, ceilingAt(x, z) - (points.length % 2 ? 0.45 : 0.15), z))
      }
    }
    points.push(v(sx + offset, crown.y + 0.6, sz + 1.8), crown.clone().add(v(offset * 0.4, 0, 0.3)))
    const bundle = nerveBundle(points, { strands: 7, spread: 0.035, radius: 0.024, rand })
    geo.nerve.push(...bundle.geometries)
    curves.push(bundle.curve)
  }

  // Nerves fanning out from the brainstem to every lobe, and up into the dome.
  const fanTo = [...['east', 'alcove', 'niche', 'hollow'].map((n) => lobe(n).at), [-3.5, -19.5], [3, -14], [-1.5, -12.5], [2.5, -22]]
  for (const [x, z] of fanTo) {
    const end = v(x, ceilingAt(x, z) - 0.05, z)
    const bundle = nerveBundle(sagPath(crown, end, 0.5 + rand() * 0.5, 10), { strands: 5, spread: 0.026, radius: 0.018, rand })
    geo.nerve.push(...bundle.geometries)
    curves.push(bundle.curve)
  }

  // Folds of tissue hanging from the dome, kept above head height.
  const ventricle = lobe('ventricle')
  for (let i = 0, tries = 0; i < 7 && tries < 60; tries++) {
    const a = rand() * Math.PI * 2
    const r = 1.5 + rand() * (ventricle.r - 2.2)
    const x = ventricle.at[0] + Math.cos(a) * r
    const z = ventricle.at[1] + Math.sin(a) * r
    const ceil = ceilingAt(x, z)
    const room = ceil - floorAt(x, z)
    if (room < 3.6 || Math.hypot(x - sx, z - sz) < 1.4) continue
    const length = Math.min(room - 2.6, 0.7 + rand() * 1.1)
    geo.tissue.push(blob([x, ceil - length / 2 + 0.1, z], [0.16 + rand() * 0.14, length / 2 + 0.1, 0.16 + rand() * 0.14], 0.35))
    i++
  }

  // Web strands high up, ceiling to wall.
  const high = spots.ceiling.filter(() => rand() < 0.004)
  for (const i of high.slice(0, 45)) {
    const a = v(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])
    if (a.y - floorAt(a.x, a.z) < 2.4) continue
    const ang = rand() * Math.PI * 2
    const b = surfacePoint(a.clone().add(v(Math.cos(ang) * 1.6, -0.9, Math.sin(ang) * 1.6))).position
    if (b.y - floorAt(b.x, b.z) < 1.9 || a.distanceTo(b) > 3) continue
    geo.strand.push(strand(surfacePoint(a).position, b, rand))
  }

  // Swallowed things, pressed into the wall of a lobe on the side away from the ventricle.
  const intoWall = (name, turn = 0) => {
    const l = lobe(name)
    const dir = v(l.at[0] - ventricle.at[0], 0, l.at[1] - ventricle.at[1]).normalize().applyAxisAngle(v(0, 1, 0), turn)
    const p = v(l.at[0], 0, l.at[1])
    while (footprint(p.x, p.z) > 0.05) p.addScaledVector(dir, 0.05)
    p.y = floorAt(p.x, p.z)
    return { p, yaw: Math.atan2(-dir.x, -dir.z), dir }
  }
  {
    const { p, yaw, dir } = intoWall('niche', 0.5)
    const rad = radiator(m)
    rad.position.copy(p).addScaledVector(dir, 0.05)
    rad.rotation.y = yaw
    build.add(rad)
    const side = v(Math.cos(yaw), 0, -Math.sin(yaw))
    geo.tissue.push(
      blob(p.clone().addScaledVector(side, 0.4).add(v(0, 0.72, 0)), [0.24, 0.2, 0.24]),
      blob(p.clone().addScaledVector(side, 0.5).add(v(0, 0.3, 0)), [0.14, 0.3, 0.14]),
      blob(p.clone().addScaledVector(side, -0.4).add(v(0, 0.05, 0)), [0.2, 0.1, 0.2]),
    )
  }
  {
    const { p, yaw, dir } = intoWall('east', -0.3)
    const lk = new THREE.Group()
    lk.position.copy(p).addScaledVector(dir, 0.1)
    lk.rotation.y = yaw
    const lean = locker(m)
    lean.rotation.z = 0.06
    lk.add(lean)
    build.add(lk)
    const inward = dir.clone().negate()
    geo.tissue.push(
      blob(p.clone().addScaledVector(inward, 0.2).add(v(0, 0.08, 0)), [0.38, 0.16, 0.38]),
      blob(p.clone().addScaledVector(inward, 0.05).add(v(0, 1.86, 0)), [0.3, 0.16, 0.3]),
    )
    geo.vein.push(
      taperedTube(
        [p.clone().add(v(0, 2.3, 0)), p.clone().addScaledVector(inward, 0.3).add(v(0, 1.8, 0)), p.clone().addScaledVector(inward, 0.55).add(v(0, 1.1, 0)), p.clone().addScaledVector(inward, 0.5).add(v(0, 0.2, 0))],
        0.022,
        0.012,
      ),
    )
  }

  batch(build, [
    [m.artery, geo.artery],
    [m.vein, geo.vein],
    [m.nerve, geo.nerve],
    [m.tissue, geo.tissue],
    [m.strand, geo.strand],
  ])

  // Fluid pooled in low places. Raised to the highest floor under them so they never sink in.
  for (const [x, z, r] of [
    [sx - 1.0, sz - 0.9, 0.55],
    [1.4, -25.3, 0.7],
    [1.2, -6.3, 0.3],
    [7.2, -14.6, 0.35],
    [-2.2, -20.6, 0.45],
  ]) {
    let y = -Infinity
    for (let a = 0; a < 6; a++) y = Math.max(y, floorAt(x + Math.cos(a) * r * 0.8, z + Math.sin(a) * r * 0.8))
    build.add(pool([x, Math.max(y, floorAt(x, z)) + 0.012, z], r, rand), { collide: false })
  }

  // Bulbs on long cords from the ceiling. The first, in the passage, only stutters unwatched.
  for (const [x, z, height, options] of [
    [1.0, -3.4, 2.25, { intensity: 2, shy: true, flicker: { dropouts: 0 } }],
    [-2.8, -16.2, 2.9, { intensity: 3.2, distance: 9 }],
    [2.7, -21.4, 2.6, { intensity: 2.4, distance: 8, flicker: { dropouts: 0.2, depth: 0.9 } }],
    [3.4, -12.6, 3.1, { intensity: 2.2, distance: 8 }],
    [-3.6, -21.8, 2.4, { intensity: 1.8, distance: 6 }],
    [6.6, -13.4, 2.3, { intensity: 1.4, distance: 4.5 }],
    [1.8, -25, 2.4, { intensity: 1.3, distance: 5, flicker: { dropouts: 0.35, depth: 0.95 } }],
    [-5.2, -11.4, 2.0, { intensity: 1.1, distance: 3.5 }],
  ]) {
    const floor = floorAt(x, z)
    build.bulb([x, floor + height, z], { ceilingY: ceilingAt(x, z) + 0.2, ...options })
  }

  // Signals running along the nerves.
  const sig = signals(curves, { count: 14, rand })
  build.add(sig.group, { collide: false })
  build.tick(sig.update)

  // A cold glow in the brainstem's crown, swelling with each heartbeat.
  const glow = new THREE.PointLight(0x9fb4ff, 3, 10, 1.6)
  glow.position.copy(crown)
  build.add(glow, { collide: false })
  build.tick(pulseLight(glow))

  return { dispose: () => sig.dispose() }
}
