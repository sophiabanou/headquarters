import * as THREE from 'three'
import { noise3 } from './noise.js'
import { fold, PROFILES } from './tissue.js'
import { config } from '../config.js'

// The whole space is one open cavity inside the brain, described as data and turned into a
// single folded mesh. Meters; -z is "forward" from spawn.
//
//                  ○ spawn
//                   ╲  passage, winding down
//        niche ○     ╲
//                ╭────○────╮  ○ east
//     alcove ○───│ ventricle│
//                │  ⊙ stem  │      ⊙ brainstem, • pillars
//                ╰────○────╯
//                     ○ hollow
//
// Lobes are round chambers: floor height, and ceiling height over the floor at their middle
// (they dome down toward the edges). Passages are capsules whose floor slopes from end to end.
const LOBES = [
  { name: 'spawn', at: [0, 0.2], r: 2.2, floor: 0, height: 2.9 },
  { name: 'ventricle', at: [0, -17], r: 6.5, floor: -0.6, height: 5.6 },
  { name: 'east', at: [6.6, -13.6], r: 3, floor: -0.45, height: 3.7 },
  { name: 'alcove', at: [-7.3, -19.2], r: 2.4, floor: -0.1, height: 3.2 },
  { name: 'niche', at: [-5.2, -11.4], r: 1.8, floor: -0.45, height: 2.8 },
  { name: 'hollow', at: [1.8, -24.6], r: 3.2, floor: -1.05, height: 4.4 },
]
const PASSAGES = [
  { from: [0, -1.2], to: [1.7, -5], r: 1.25, floor: [0, -0.15], height: 2.7 },
  { from: [1.7, -5], to: [0.2, -8.6], r: 1.2, floor: [-0.15, -0.35], height: 2.8 },
  { from: [0.2, -8.6], to: [-0.4, -11.5], r: 1.4, floor: [-0.35, -0.6], height: 3.3 },
]
// Columns of tissue from floor to ceiling.
const PILLARS = [
  { at: [3.7, -19.9], r: 0.55 },
  { at: [-3.1, -13.6], r: 0.45 },
  { at: [5.3, -16.4], r: 0.5 },
]
export const STEM = { at: [0.3, -17.4] }

// Where tools can live, each a different kind of place. A place module can ask for one by
// name (`export const site`); otherwise they're handed out in this order. `facing` is the
// point the place turns toward (its local +z).
const SITES = [
  { name: 'alcove', at: [-7.6, -19.4], facing: [0, -17] },
  { name: 'island', at: [6.8, -13.4], facing: [0, -17] },
  { name: 'hollow', at: [2, -25.2], facing: [0, -17] },
  { name: 'niche', at: [-5.5, -11.2], facing: [0, -17] },
]

export const spawn = { position: [0, 0, 0.6], yaw: 0 }

const CELL = 0.12
// Rounding where walls meet the floor, and where they vault over into the ceiling, meters.
const COVE = 0.6
const VAULT = 1.6

// Polynomial smooth min/max.
function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const smax = (a, b, k) => -smin(-a, -b, k)
const clamp01 = (v) => Math.min(1, Math.max(0, v))

function segment(px, pz, [ax, az], [bx, bz]) {
  const dx = bx - ax
  const dz = bz - az
  const t = clamp01(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz))
  return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t }
}

// Each primitive's inside distance at (x, z), plus its floor and ceiling height there.
function primitives(x, z) {
  const out = []
  for (const l of LOBES) {
    const d = l.r - Math.hypot(x - l.at[0], z - l.at[1])
    out.push({ d, r: l.r, floor: l.floor, height: l.height })
  }
  for (const p of PASSAGES) {
    const s = segment(x, z, p.from, p.to)
    out.push({ d: p.r - s.d, r: p.r, floor: p.floor[0] + (p.floor[1] - p.floor[0]) * s.t, height: p.height })
  }
  return out
}

// Signed distance to the walkable outline, positive inside. Also what the player collides with.
export function footprint(x, z) {
  let d = -Infinity
  for (const p of primitives(x, z)) d = smax(d, p.d, 1.2)
  for (const pl of PILLARS) d = smin(d, Math.hypot(x - pl.at[0], z - pl.at[1]) - pl.r, 0.5)
  // Uneven walls.
  return d + (noise3(x * 0.4, 7.7, z * 0.4) - 0.5) * 0.9
}

// Floor and ceiling height at (x, z): each primitive's, blended by how far inside it is.
function heights(x, z) {
  let wsum = 0
  let floor = 0
  let height = 0
  let nearest = null
  for (const p of primitives(x, z)) {
    if (!nearest || p.d > nearest.d) nearest = p
    const w = clamp01((p.d + 0.8) / 1.6) ** 2
    if (w === 0) continue
    // Domes: full height in the middle, coming down toward the edge.
    const dome = 2.4 + (p.height - 2.4) * Math.sqrt(clamp01(p.d / (p.r * 0.85)))
    wsum += w
    floor += p.floor * w
    height += dome * w
  }
  if (wsum === 0) {
    floor = nearest.floor
    height = 2.4
  } else {
    floor /= wsum
    height /= wsum
  }
  // The ventricle sinks a little toward the brainstem; everything undulates.
  const v = LOBES[1]
  const dv = Math.hypot(x - v.at[0], z - v.at[1]) / v.r
  floor -= 0.3 * clamp01(1 - dv) ** 2
  floor += (noise3(x * 0.3, 3.3, z * 0.3) - 0.5) * 0.25
  return { floor, ceiling: floor + height + (noise3(x * 0.45, 9.1, z * 0.45) - 0.5) * 0.7 }
}

export const floorAt = (x, z) => heights(x, z).floor
// Room around the player's eyes at (x, z): the cavity's own distance there, less the most a
// fold can bulge out of it. What the player collides with, so the camera never meets a wall.
export function clearance(x, z) {
  const c = { d: footprint(x, z), ...heights(x, z) }
  return field(x, c.floor + config.player.eyeHeight, z, c) - PROFILES.wall.out - 0.03
}
export const ceilingAt = (x, z) => heights(x, z).ceiling

// Above head height walls lean in and waver, so nothing is a straight extrusion of the outline.
const HEAD = 1.9

// Inside of the cavity, positive inside: the outline, cut by floor and ceiling.
function field(x, y, z, column = null) {
  const c = column ?? { d: footprint(x, z), ...heights(x, z) }
  const up = clamp01((y - c.floor - HEAD) / Math.max(0.3, c.ceiling - c.floor - HEAD))
  const waver = (Math.sin(x * 1.3 + y * 0.9) * Math.sin(z * 1.1 - y * 0.7) + Math.sin(x * 0.6 - z * 0.8 + y * 1.7) * 0.6) * 0.28
  const d = c.d - up * up * 0.5 + waver * up
  return smin(smin(d, y - c.floor, COVE), c.ceiling - y, VAULT)
}

// Bounds of everything, with a margin so the mesh closes.
function bounds() {
  const b = new THREE.Box3()
  for (const l of LOBES) {
    b.expandByPoint(new THREE.Vector3(l.at[0] - l.r, l.floor - 0.6, l.at[1] - l.r))
    b.expandByPoint(new THREE.Vector3(l.at[0] + l.r, l.floor + l.height + 0.6, l.at[1] + l.r))
  }
  return b.expandByScalar(1.2)
}

// Fold blend by surface direction (ny: normal's y): membrane-flat floors, folded walls,
// deep-folded ceilings.
function surfaceFold(x, y, z, ny) {
  const floorK = THREE.MathUtils.smoothstep(ny, 0.45, 0.8)
  const ceilK = THREE.MathUtils.smoothstep(-ny, 0.35, 0.75)
  const wall = fold(x, y, z, PROFILES.wall)
  if (floorK === 0 && ceilK === 0) return wall
  const other = fold(x, y, z, floorK > 0 ? PROFILES.floor : PROFILES.ceiling)
  const k = Math.max(floorK, ceilK)
  return { height: wall.height + (other.height - wall.height) * k, shade: wall.shade + (other.shade - wall.shade) * k }
}

// Unit normal of the cavity at p, pointing inside.
function gradient(x, y, z, out = new THREE.Vector3()) {
  const e = 0.03
  return out
    .set(field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e))
    .normalize()
}

// Nearest point on the folded surface to p, and the normal there (pointing inside). For things
// that crawl over it: vessels, dendrites.
export function surfacePoint(p) {
  const q = p.clone()
  const n = new THREE.Vector3()
  // Callers start near the surface, so two steps land on it.
  for (let i = 0; i < 2; i++) {
    gradient(q.x, q.y, q.z, n)
    q.addScaledVector(n, -field(q.x, q.y, q.z))
  }
  gradient(q.x, q.y, q.z, n)
  const f = surfaceFold(q.x, q.y, q.z, n.y)
  return { position: q.addScaledVector(n, f.height), normal: n }
}

// Naive surface nets: one vertex per cell the surface passes through, at the average of its
// edge crossings; a quad for every grid edge the surface crosses.
function surfaceNets() {
  const b = bounds()
  const nx = Math.ceil((b.max.x - b.min.x) / CELL) + 1
  const ny = Math.ceil((b.max.y - b.min.y) / CELL) + 1
  const nz = Math.ceil((b.max.z - b.min.z) / CELL) + 1
  const [ox, oy, oz] = [b.min.x, b.min.y, b.min.z]

  // Outline and heights depend only on (x, z): one column each.
  const columns = new Array(nx * nz)
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const x = ox + i * CELL
      const z = oz + k * CELL
      columns[k * nx + i] = { d: footprint(x, z), ...heights(x, z) }
    }
  }
  const idx = (i, j, k) => (k * ny + j) * nx + i
  const values = new Float32Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const column = columns[k * nx + i]
      for (let j = 0; j < ny; j++) values[idx(i, j, k)] = field(0, oy + j * CELL, 0, column)
    }
  }

  const cidx = (i, j, k) => (k * (ny - 1) + j) * (nx - 1) + i
  const cellVertex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1)
  const positions = []
  const v = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let inside = 0
        for (let c = 0; c < 8; c++) {
          v[c] = values[idx(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]
          if (v[c] > 0) inside++
        }
        if (inside === 0 || inside === 8) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let n = 0
        // The 12 cell edges: corner pairs differing in exactly one bit.
        for (let a = 0; a < 8; a++) {
          for (const bit of [1, 2, 4]) {
            if (a & bit) continue
            const bb = a | bit
            if (v[a] > 0 === v[bb] > 0) continue
            const t = v[a] / (v[a] - v[bb])
            sx += (a & 1) + (bit === 1 ? t : 0)
            sy += ((a >> 1) & 1) + (bit === 2 ? t : 0)
            sz += ((a >> 2) & 1) + (bit === 4 ? t : 0)
            n++
          }
        }
        cellVertex[cidx(i, j, k)] = positions.length / 3
        positions.push(ox + (i + sx / n) * CELL, oy + (j + sy / n) * CELL, oz + (k + sz / n) * CELL)
      }
    }
  }

  const index = []
  const A = new THREE.Vector3()
  const B = new THREE.Vector3()
  const C = new THREE.Vector3()
  // Four cells around a crossing edge along `axis`; `inward` is the sign the face normal must
  // have on that axis to face the inside.
  const quad = (cells, axis, inward) => {
    const ids = cells.map((c) => cellVertex[c])
    if (ids.some((id) => id < 0)) return
    A.fromArray(positions, ids[0] * 3)
    B.fromArray(positions, ids[1] * 3).sub(A)
    C.fromArray(positions, ids[2] * 3).sub(A)
    const facing = B.cross(C).getComponent(axis)
    const [a, b, c, d] = facing * inward >= 0 ? ids : [ids[0], ids[3], ids[2], ids[1]]
    index.push(a, b, c, a, c, d)
  }
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const here = values[idx(i, j, k)] > 0
        // Inside at this point means the inside lies toward -axis.
        const inward = here ? -1 : 1
        if (here !== values[idx(i + 1, j, k)] > 0) quad([cidx(i, j - 1, k - 1), cidx(i, j, k - 1), cidx(i, j, k), cidx(i, j - 1, k)], 0, inward)
        if (here !== values[idx(i, j + 1, k)] > 0) quad([cidx(i - 1, j, k - 1), cidx(i, j, k - 1), cidx(i, j, k), cidx(i - 1, j, k)], 1, inward)
        if (here !== values[idx(i, j, k + 1)] > 0) quad([cidx(i - 1, j - 1, k), cidx(i, j - 1, k), cidx(i, j, k), cidx(i - 1, j, k)], 2, inward)
      }
    }
  }
  return { positions: new Float32Array(positions), index }
}

const GROOVE_COLOR = [0.4, 0.24, 0.28]
// Tints by facing, blended smoothly: one material for everything, so nothing seams or cracks
// apart on a heartbeat.
const FLOOR_TINT = [0.66, 0.6, 0.6]
const CEILING_TINT = [0.82, 0.76, 0.76]

// The cavity as one folded mesh. Also returns the unfolded vertices and normals, for picking
// spots on the surface.
export function cavernMesh(m) {
  const { positions, index } = surfaceNets()
  const base = new THREE.BufferGeometry()
  base.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  base.setIndex(index)
  base.computeVertexNormals()
  const normals = base.attributes.normal

  const count = positions.length / 3
  const folded = new Float32Array(positions.length)
  const colors = new Float32Array(positions.length)
  const uvs = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]
    const [nx, ny, nz] = [normals.getX(i), normals.getY(i), normals.getZ(i)]
    const f = surfaceFold(x, y, z, ny)
    folded.set([x + nx * f.height, y + ny * f.height, z + nz * f.height], i * 3)
    const floorK = THREE.MathUtils.smoothstep(ny, 0.3, 0.8)
    const ceilK = THREE.MathUtils.smoothstep(-ny, 0.2, 0.7)
    colors.set(
      GROOVE_COLOR.map((c, j) => (c + (1 - c) * f.shade) * (1 + (FLOOR_TINT[j] - 1) * floorK + (CEILING_TINT[j] - 1) * ceilK)),
      i * 3,
    )
    // Planar UVs along the dominant axis, one texture repeat per meter.
    if (Math.abs(ny) > 0.6) uvs.set([x, z], i * 2)
    else if (Math.abs(nx) > Math.abs(nz)) uvs.set([z, y], i * 2)
    else uvs.set([x, y], i * 2)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(folded, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  base.dispose()

  const mesh = new THREE.Mesh(geometry, m.tissue)
  return { mesh, positions, normals: normals.array }
}

// Sites with their floor height and facing resolved: { name, position, yaw, ceiling }.
export function sites() {
  return SITES.map((s) => {
    const [x, z] = s.at
    const { floor, ceiling } = heights(x, z)
    return { name: s.name, position: [x, floor, z], yaw: Math.atan2(s.facing[0] - x, s.facing[1] - z), ceiling }
  })
}

export { LOBES, PASSAGES, PILLARS }
