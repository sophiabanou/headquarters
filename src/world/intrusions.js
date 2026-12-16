import * as THREE from 'three'
import { fold, GROOVE_COLOR } from './tissue.js'
import { batch, crawlingNeuron, crawlingVessels, nerveBundle, pool, sagPath, signals, strand, taperedTube } from './anatomy.js'
import { retroMaterial } from '../core/retroMaterial.js'
import { seeded } from './materials.js'
import { noise3 } from './noise.js'
import { retroTexture } from '../core/textures.js'
import { CEILING, openings, roomAt } from './house.js'
import { config } from '../config.js'

// The brain getting into the house: folds of tissue pushing through the plaster, bruised stains
// and cracks around them, vessels creeping out across the walls, a nerve running along the entry
// ceiling and through the wall into the living room, and a fold swelling out of one corner.

// Where a patch sinks behind the plaster at its edge, and how far its middle lifts out by default,
// meters.
const BEHIND = 0.03
const LIFT = 0.04
// Tighter folds than the cavern's walls, so even a small patch shows several, with deep grooves.
const PATCH_PROFILE = { scale: 0.2, out: 0.08, in: 0.07, groove: 0.14, density: 32 }
// Vessels keep this far from room edges (wall centerlines), above the skirting, below the ceiling.
const INSET = 0.14
const VESSEL_Y = [0.16, CEILING - 0.03]

// Wall faces: centerline ± half the thickness (0.06 inside walls, 0.125 outer).
// at: center on the face. normal: out of the face. r: radius. lift: how far it swells out.
// vessels: how many crawl out from under its edge. stain: the stain's radius over r; smaller
// where a bigger one would spill past a corner or over a doorway.
const PATCHES = [
  // Entry, beside spawn.
  { at: [-1.14, 1.3, 1.7], normal: [1, 0, 0], r: 0.4, vessels: 3 },
  // Where the nerve comes out over the front door, and goes through the wall into the living room.
  { at: [0.92, 2.6, 2.375], normal: [0, 0, -1], r: 0.22, stain: 1.1 },
  { at: [0.92, 2.6, -3.94], normal: [0, 0, 1], r: 0.26, vessels: 1, stain: 1.1 },
  { at: [0.92, 2.6, -4.06], normal: [0, 0, -1], r: 0.26, stain: 1.1 },
  // Living room's southwest corner: the fold.
  // Each stops short of the corner, so nothing shows through into the kitchen behind it.
  { at: [-4.375, 1.5, -4.9], normal: [1, 0, 0], r: 0.75, lift: 0.16, vessels: 4, stain: 1.1 },
  { at: [-3.7, 1.4, -4.06], normal: [0, 0, -1], r: 0.75, lift: 0.16, vessels: 3, stain: 1.1 },
  { at: [-3.85, CEILING, -5.0], normal: [0, -1, 0], r: 0.85, lift: 0.14, vessels: 3, stain: 1.1 },
  // Living room, east wall, near the music corner.
  { at: [1.44, 1.2, -8.3], normal: [-1, 0, 0], r: 0.45, vessels: 2 },
  // Kitchen, low on the wall, as if it rose from under the floor.
  { at: [-2.7, 0.35, 0.875], normal: [0, 0, -1], r: 0.55, vessels: 2 },
  // Bedroom, east wall by the bed's place.
  { at: [4.375, 1.8, -5.0], normal: [-1, 0, 0], r: 0.5, vessels: 3 },
  // Study and bathroom ceilings, like damp coming through.
  { at: [3.0, CEILING, -2.8], normal: [0, -1, 0], r: 0.6, vessels: 2 },
  { at: [3.3, CEILING, -0.1], normal: [0, -1, 0], r: 0.45, vessels: 1 },
]

// The corner the fold swells out of (inside corner), and the lumps it's made of: offset out of
// the corner [along +x, up, along -z] and radii [x, y, z].
const CORNER = [-4.375, -4.06]
const LUMPS = [
  { at: [0.2, 0.45, 0.3], r: [0.32, 0.5, 0.22] },
  { at: [0.55, 0.9, 0.15], r: [0.28, 0.45, 0.2] },
  { at: [0.15, 1.3, 0.45], r: [0.3, 0.65, 0.36] },
  { at: [0.45, 2.25, 0.3], r: [0.4, 0.45, 0.3] },
  { at: [0.2, 2.3, 0.8], r: [0.3, 0.4, 0.4] },
]
// Smaller things for the side rooms, each a different kind of brain.
// Neurons sunk in a wall face, dendrites spreading across it.
const NEURONS = [
  { at: [-4.375, 1.45, -0.3], normal: [1, 0, 0], size: 0.08 },
  { at: [4.0, 1.5, -9.875], normal: [0, 0, 1], size: 0.09 },
  { at: [2.2, 1.6, -3.94], normal: [0, 0, 1], size: 0.08 },
]
// Webs of strands across a ceiling corner: the inside corner, and which way the room lies.
const WEBS = [
  { corner: [-1.26, 0.875], into: [-1, -1] },
  { corner: [1.56, -9.875], into: [1, 1] },
  { corner: [4.375, -1.44], into: [-1, 1] },
]
// Tendrils dripping from a ceiling patch: where, how many.
const TENDRILS = [
  { at: [3.0, -2.8], count: 6, spread: 0.4 },
  { at: [3.3, -0.1], count: 4, spread: 0.3 },
]
// Fluid pooled on the floor, under what it seeped from.
const POOLS = [
  { at: [-2.7, 0.45], r: 0.3 },
  { at: [3.1, -2.6], r: 0.28 },
  { at: [3.4, -0.3], r: 0.35 },
]

const NERVE = {
  entry: { x: 0.92, from: 2.375, to: -3.94 },
  living: { z: -4.45, from: 0.92, to: -3.9 },
}

const STAIN = 1.7

const v = (x, y, z) => new THREE.Vector3(x, y, z)

export function dressHouse(build) {
  const { m } = build
  const rand = seeded(7)
  const geo = { tissue: [], artery: [], vein: [], nerve: [], strand: [] }
  const blocked = openings()
  const stain = stainMaterial()
  // Broken edges match what they broke out of. Drawn over the surface and the stain they sit a
  // few millimeters in front of.
  const broken = (surface) =>
    retroMaterial({ color: surface.color, map: surface.map, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })
  const rim = { wall: broken(m.wall), ceiling: broken(m.ceiling) }
  const rims = { wall: [], ceiling: [] }

  for (const p of PATCHES) {
    const frame = patchFrame(p)
    const room = roomAt(p.at[0] + p.normal[0] * 0.2, p.at[2] + p.normal[2] * 0.2)
    geo.tissue.push(keepIn(patchGeometry(p, frame), room))
    rims[p.normal[1] !== 0 ? 'ceiling' : 'wall'].push(keepIn(rimGeometry(p, frame), room))
    build.add(decal(p, frame, stain, rand), { collide: false })
    if (p.vessels) {
      const starts = Array.from({ length: p.vessels }, () => {
        const a = rand() * Math.PI * 2
        const d = p.r * (0.85 + rand() * 0.15)
        return { position: frame.center.clone().addScaledVector(frame.u, Math.cos(a) * d).addScaledVector(frame.v, Math.sin(a) * d), normal: frame.n }
      })
      const ceiling = p.normal[1] !== 0
      const options = { radius: ceiling ? 0.02 : 0.016, rand, length: 1.1 + p.r }
      for (const g of crawlingVessels(planeSnap(p, frame, blocked), starts, options)) (rand() < 0.55 ? geo.artery : geo.vein).push(g)
    }
  }

  // The fold: lumps swelling out of the corner between its patches. The ones you could walk into
  // block.
  const [cx, cz] = CORNER
  for (const { at: [dx, y, dz], r: [rx, ry, rz] } of LUMPS) {
    const at = [cx + dx, y, cz - dz]
    geo.tissue.push(keepIn(foldedLump(at, [rx, ry, rz]), roomAt(at[0], at[2])))
    if (y - ry < config.player.height) build.collider(new THREE.Box3(v(at[0] - rx, y - ry, at[2] - rz), v(at[0] + rx, y + ry, Math.min(cz, at[2] + rz))))
  }

  // The nerve, pinned to the ceiling and sagging between pins.
  const pinY = CEILING - 0.05
  // sag: meters per meter of span.
  const run = (points, sag) => points.slice(1).flatMap((b, i) => sagPath(points[i], b, sag * points[i].distanceTo(b), 6).slice(i ? 1 : 0))
  const pins = (from, to, at) => {
    const n = Math.max(1, Math.round(Math.abs(to - from) / 1.3))
    return Array.from({ length: n + 1 }, (_, i) => at(from + ((to - from) * i) / n))
  }
  const e = NERVE.entry
  const entry = run(pins(e.from, e.to, (z) => v(e.x, pinY, z)), 0.12)
  const l = NERVE.living
  const living = run(
    [v(e.x, pinY, -4.06), ...pins(l.from, l.to, (x) => v(x, pinY, l.z)), v(cx + 0.2, CEILING - 0.3, cz - 0.25)],
    0.12,
  )
  const curves = []
  for (const points of [entry, living]) {
    const bundle = nerveBundle(points, { strands: 5, spread: 0.03, radius: 0.02, rand })
    geo.nerve.push(...bundle.geometries)
    curves.push(bundle.curve)
  }

  for (const n of NEURONS) {
    const frame = patchFrame(n)
    const cell = crawlingNeuron(planeSnap(n, frame, blocked), { position: frame.center, normal: frame.n }, { rand, size: n.size })
    geo.tissue.push(cell.soma)
    geo.nerve.push(...cell.branches)
  }

  for (const { corner: [x, z], into: [sx, sz] } of WEBS) {
    // Points on the wall running along x (face at z) and the one running along z (face at x).
    const onX = () => v(x + sx * (0.12 + rand() * 0.6), CEILING - 0.05 - rand() * 0.55, z)
    const onZ = () => v(x, CEILING - 0.05 - rand() * 0.55, z + sz * (0.12 + rand() * 0.6))
    const onCeiling = () => v(x + sx * (0.2 + rand() * 0.5), CEILING - 0.01, z + sz * (0.2 + rand() * 0.5))
    for (let i = 0; i < 6; i++) geo.strand.push(strand(i % 3 ? onX() : onCeiling(), onZ(), rand))
  }

  for (const t of TENDRILS) {
    for (let i = 0; i < t.count; i++) {
      const a = rand() * Math.PI * 2
      const d = t.spread * Math.sqrt(rand())
      const top = v(t.at[0] + Math.cos(a) * d, CEILING - 0.02, t.at[1] + Math.sin(a) * d)
      const length = 0.2 + rand() * 0.35
      const points = Array.from({ length: 6 }, (_, k) => {
        const f = k / 5
        return top.clone().add(v((rand() - 0.5) * 0.05 * f, -length * f, (rand() - 0.5) * 0.05 * f))
      })
      geo.nerve.push(taperedTube(points, 0.016, 0.004, 4))
    }
  }

  for (const p of POOLS) build.add(pool([p.at[0], 0.012, p.at[1]], p.r, rand), { collide: false })

  batch(build, [
    [m.strand, geo.strand],
    [m.tissue, geo.tissue],
    [m.artery, geo.artery],
    [m.vein, geo.vein],
    [m.nerve, geo.nerve],
    [rim.wall, rims.wall],
    [rim.ceiling, rims.ceiling],
  ])

  // Now and then a signal runs along the nerve.
  const sig = signals(curves, { count: 3, rand })
  build.add(sig.group, { collide: false })
  build.tick(sig.update)

  return {
    dispose() {
      sig.dispose()
      stain.map.dispose()
      rim.wall.dispose()
      rim.ceiling.dispose()
    },
  }
}

// Unit axes on the face: u along it, v up it (or along z on the ceiling), n out of it.
function patchFrame(p) {
  const n = v(...p.normal)
  const u = p.normal[1] !== 0 ? v(1, 0, 0) : p.normal[0] !== 0 ? v(0, 0, 1) : v(1, 0, 0)
  const vAxis = p.normal[1] !== 0 ? v(0, 0, 1) : v(0, 1, 0)
  return { center: v(...p.at), u, v: vAxis, n }
}

// Squashes anything past the room's wall centerlines back onto them. What's squashed lies inside
// the wall, so the shape looks the same from this room and nothing shows through to the next.
function keepIn(geometry, room) {
  const pos = geometry.attributes.position
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, Math.min(room.x[1], Math.max(room.x[0], pos.getX(i))))
    pos.setZ(i, Math.min(room.z[1], Math.max(room.z[0], pos.getZ(i))))
  }
  geometry.computeVertexNormals()
  return geometry
}

// The patch's ragged outline: its radius at an angle on the face.
function edgeAt(p, angle) {
  const seed = p.at[0] * 3.1 + p.at[2] * 1.7
  return p.r * (0.62 + 0.38 * noise3(Math.cos(angle) * 1.4 + seed, Math.sin(angle) * 1.4, seed, 31))
}

// How much of the patch is through the plaster at (a, b) on the face: 1 in the middle, 0 past
// its ragged edge.
function coverage(p, a, b) {
  return 1 - THREE.MathUtils.smoothstep(Math.hypot(a, b) / edgeAt(p, Math.atan2(b, a)), 0.45, 1)
}

// Broken plaster around the hole: a jagged lip, curled out where the tissue broke through and
// thinning to nothing at its outer edge. Starts under the tissue, so no seam shows.
function rimGeometry(p, frame) {
  const sides = 40
  const rings = 3
  const positions = []
  const uvs = []
  const q = v(0, 0, 0)
  for (let i = 0; i <= sides; i++) {
    const angle = (i / sides) * Math.PI * 2
    const edge = edgeAt(p, angle)
    // Jagged: points jut out by uneven amounts. The last point repeats the first, closing the ring.
    const k = i % sides
    const outer = edge * (0.92 + 0.3 * noise3(k * 1.9, p.at[1] * 5, p.at[0] * 5, 47) ** 2)
    for (let j = 0; j <= rings; j++) {
      const t = j / rings
      const d = edge * 0.68 + (outer - edge * 0.68) * t
      const a = Math.cos(angle) * d
      const b = Math.sin(angle) * d
      q.copy(frame.center).addScaledVector(frame.u, a).addScaledVector(frame.v, b).addScaledVector(frame.n, 0.006 + 0.012 * (1 - t) ** 2)
      positions.push(q.x, q.y, q.z)
      uvs.push(a, b)
    }
  }
  const flip = new THREE.Vector3().crossVectors(frame.u, frame.v).dot(frame.n) < 0
  const index = []
  for (let i = 0; i < sides; i++) {
    for (let j = 0; j < rings; j++) {
      const a = i * (rings + 1) + j
      const b = a + 1
      const c = a + rings + 1
      const d = c + 1
      if (flip) index.push(a, c, b, b, c, d)
      else index.push(a, b, c, b, d, c)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// A lump of tissue with the patches' folds, so it reads as the same stuff. radii [x, y, z].
function foldedLump(at, [rx, ry, rz]) {
  const g = new THREE.SphereGeometry(1, 28, 20)
  const pos = g.attributes.position
  const colors = []
  const p = v(0, 0, 0)
  const n = v(0, 0, 0)
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i)
    p.set(at[0] + n.x * rx, at[1] + n.y * ry, at[2] + n.z * rz)
    const f = fold(p.x, p.y, p.z, PATCH_PROFILE)
    n.set(n.x / rx, n.y / ry, n.z / rz).normalize()
    p.addScaledVector(n, f.height)
    pos.setXYZ(i, p.x, p.y, p.z)
    colors.push(...GROOVE_COLOR.map((c) => c + (1 - c) * f.shade))
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

// Folded tissue: behind the plaster at the edge, its ridges bulging out through it in the middle.
function patchGeometry(p, frame) {
  const profile = PATCH_PROFILE
  const lift = p.lift ?? LIFT
  const size = p.r * 1.1
  const steps = Math.max(4, Math.ceil(size * 2 * profile.density))
  const positions = []
  const colors = []
  const uvs = []
  const masks = []
  const q = v(0, 0, 0)
  for (let j = 0; j <= steps; j++) {
    for (let i = 0; i <= steps; i++) {
      const a = -size + (i / steps) * size * 2
      const b = -size + (j / steps) * size * 2
      const k = coverage(p, a, b)
      q.copy(frame.center).addScaledVector(frame.u, a).addScaledVector(frame.v, b)
      const f = fold(q.x, q.y, q.z, profile)
      q.addScaledVector(frame.n, -BEHIND + k * (BEHIND + lift + f.height))
      positions.push(q.x, q.y, q.z)
      // Darker toward the torn edge.
      const shade = f.shade * (0.45 + 0.55 * k)
      colors.push(...GROOVE_COLOR.map((c) => c + (1 - c) * shade))
      uvs.push(a, b)
      masks.push(k)
    }
  }
  const flip = new THREE.Vector3().crossVectors(frame.u, frame.v).dot(frame.n) < 0
  const index = []
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < steps; i++) {
      const a = j * (steps + 1) + i
      const b = a + 1
      const c = a + steps + 1
      const d = c + 1
      // Cells entirely behind the plaster are never seen.
      if (!(masks[a] || masks[b] || masks[c] || masks[d])) continue
      if (flip) index.push(a, c, b, b, c, d)
      else index.push(a, b, c, b, d, c)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// Nearest point on the patch's face, kept inside its room and off doors and windows. Off-limits
// points snap far away, which ends a crawling vessel there.
function planeSnap(p, frame, blocked) {
  const [fx, fz] = [p.at[0] + p.normal[0] * 0.2, p.at[2] + p.normal[2] * 0.2]
  const room = roomAt(fx, fz)
  const lo = [room.x[0] + INSET, VESSEL_Y[0], room.z[0] + INSET]
  const hi = [room.x[1] - INSET, VESSEL_Y[1], room.z[1] - INSET]
  const away = { position: v(0, -100, 0), normal: frame.n }
  const out = v(0, 0, 0)
  return (point) => {
    out.copy(point).addScaledVector(frame.n, -point.clone().sub(frame.center).dot(frame.n))
    const c = out.toArray()
    for (let i = 0; i < 3; i++) c[i] = Math.min(hi[i], Math.max(lo[i], c[i]))
    // Clamping must not pull a ceiling point down or a wall point off its face.
    for (let i = 0; i < 3; i++) if (frame.n.getComponent(i) !== 0) c[i] = p.at[i]
    for (const o of blocked) {
      const along = c[o.axis * 2]
      const line = c[2 - o.axis * 2]
      if (Math.abs(line - o.line) < 0.2 && along > o.along[0] && along < o.along[1] && c[1] > o.y[0] && c[1] < o.y[1]) return away
    }
    return { position: v(...c), normal: frame.n }
  }
}

// Bruised stain with cracks, laid on the face around the patch. Round, so turning it never
// pushes it further out.
function decal(p, frame, material, rand) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(p.r * (p.stain ?? STAIN), 20), material)
  mesh.quaternion.setFromUnitVectors(v(0, 0, 1), frame.n)
  mesh.rotateZ(rand() * Math.PI * 2)
  mesh.position.copy(frame.center).addScaledVector(frame.n, 0.004)
  return mesh
}

function stainMaterial() {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const half = size / 2
  const glow = ctx.createRadialGradient(half, half, 0, half, half, half)
  glow.addColorStop(0, 'rgba(40, 14, 16, 0.85)')
  glow.addColorStop(0.35, 'rgba(58, 26, 24, 0.5)')
  glow.addColorStop(1, 'rgba(60, 40, 30, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, size, size)
  // Hairline cracks wandering out from the middle, fading as they go.
  const rand = seeded(19)
  for (let k = 0; k < 9; k++) {
    let a = (k / 9) * Math.PI * 2 + rand()
    let [x, y] = [half, half]
    const length = half * (0.6 + rand() * 0.35)
    for (let s = 0; s < length; s++) {
      ctx.fillStyle = `rgba(70, 24, 20, ${0.7 * (1 - s / length)})`
      a += (rand() - 0.5) * 0.9
      x += Math.cos(a)
      y += Math.sin(a)
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
  }
  const map = retroTexture(new THREE.CanvasTexture(canvas))
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    // Vertex wobble would let the wall poke through a decal this close.
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  })
}
