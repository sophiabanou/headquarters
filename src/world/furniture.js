import * as THREE from 'three'
import { retroMaterial } from '../core/retroMaterial.js'
import { retroTexture } from '../core/textures.js'
import { seeded } from './materials.js'
import { batch } from './anatomy.js'
import { locker } from './props.js'
import { flickerLight } from './flicker.js'
import { CEILING } from './house.js'
import { SCALE } from './scale.js'

// The house as someone has been living in it, holed up: worn furniture, supplies stocked on steel
// shelves, a workbench. Kept, not wrecked. Every piece is built at real size (SCALE) in its own
// frame, back against a wall at z = 0 and facing +z, then placed. Static pieces are merged per
// material at the end.

// Inside faces of the walls (house.js centerlines ± half their thickness).
const FACE = {
  living: { n: -9.875, s: -4.06, w: -4.375, e: 1.44 },
  bedroom: { n: -9.875, s: -4.06, w: 1.56, e: 4.375 },
  entry: { w: -1.14, e: 1.14, s: 2.375 },
  kitchen: { n: -3.94, s: 0.875, w: -4.375, e: -1.26 },
  study: { n: -3.94, s: -1.56, w: 1.26, e: 4.375 },
  bathroom: { n: -1.44, s: 0.875, w: 1.26, e: 4.375 },
}
// Clear of the skirting.
const OFF = 0.025
// Yaw that turns a piece's +z to face into the room from each wall.
const FACING = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }

export function furnishHouse(build) {
  const { m } = build
  const own = []
  const tint = (color, map = m.maps.grime, extra = {}) => {
    const material = retroMaterial({ color, map, ...extra })
    own.push(material)
    return material
  }
  // Drawn over what it lies flat against, a few millimeters off.
  const flush = (color, map = m.maps.plain) => tint(color, map, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  const textures = []
  const painted = (draw) => {
    const t = canvasTexture(draw)
    textures.push(t)
    return t
  }

  const mat = {
    olive: tint(0x5a6044),
    paint: tint(0x6e6a56),
    enamel: tint(0xb4ae9a),
    steel: tint(0x6e6e66),
    dark: tint(0x2a2a28),
    red: tint(0x7a2a20),
    cardboard: tint(0x8a6a46),
    sofa: tint(0x6e5240, m.maps.fabric),
    canvas: tint(0x6a6448, m.maps.fabric),
    wool: tint(0x4c5242, m.maps.fabric),
    mattress: tint(0x9a927e, m.maps.fabric),
    linen: tint(0xa8a090, m.maps.fabric),
    rug: tint(0x5e3228, m.maps.fabric, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    ply: tint(0xa08860, m.maps.grain),
    oak: tint(0x6a4a30, m.maps.grain),
    screen: tint(0x1e2622, m.maps.plain, { emissive: 0x080a09 }),
    glass: tint(0x3a4642, m.maps.plain),
    tin: tint(0x9a988c, m.maps.plain),
    jug: tint(0x4a6a86, m.maps.plain),
    rubber: tint(0x1a1a18, m.maps.plain),
    // Only ever lies flat on something.
    paper: flush(0xc4bca4),
    wax: tint(0xc8bc98, m.maps.plain),
    labels: [0x8a3a2a, 0x4a5e3a, 0xb8a880, 0x3a4a6a].map((c) => tint(c, m.maps.plain)),
    books: [0x5a2a24, 0x2e3a4a, 0x4a4a2a, 0x6a5a3a, 0x3a2a30, 0x7a6a50].map((c) => tint(c, m.maps.grain)),
    hole: flush(0x121212),
    dial: flush(0xb8a880),
    pegboard: tint(0x9a8060, retroTexture(painted(pegboard))),
    calendar: tint(0xd0c8b0, retroTexture(painted(calendar)), { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    shade: tint(0x4a5040, m.maps.plain, { side: THREE.DoubleSide }),
    bulb: tint(0xffd9a0, m.maps.plain, { emissive: 0xffc070, emissiveIntensity: 1 }),
  }
  const k = { mat, m, rng: seeded(41) }

  const geometries = new Map()
  // Places a piece on the floor at [x, z], turned by yaw, jittered a little if it's been moved
  // about. solid: false for things on walls or underfoot.
  function place(group, [x, z], yaw = 0, { solid = true, jitter = 0 } = {}) {
    group.position.set(x, 0, z)
    group.rotation.y = yaw + (k.rng() - 0.5) * 2 * jitter
    group.updateMatrixWorld(true)
    if (solid) build.collider(new THREE.Box3().setFromObject(group))
    group.traverse((o) => {
      if (!o.isMesh) return
      if (!geometries.has(o.material)) geometries.set(o.material, [])
      geometries.get(o.material).push(o.geometry.clone().applyMatrix4(o.matrixWorld))
      o.geometry.dispose()
    })
  }
  const along = (room, wall, at, depthOff = OFF) => {
    const f = FACE[room]
    if (wall === 'n') return [at, f.n + depthOff]
    if (wall === 's') return [at, f.s - depthOff]
    if (wall === 'w') return [f.w + depthOff, at]
    return [f.e - depthOff, at]
  }
  // A piece against a wall of a room, centered at `at` along it. off: gap to the wall; things
  // hung on it sit flush.
  const against = (room, wall, at, group, { off = OFF, ...options } = {}) => place(group, along(room, wall, at, off), FACING[wall], options)
  const HUNG = { off: 0, solid: false }

  // Living room: a sofa facing an old set between the windows, a reading chair by the lamp,
  // supplies along the back wall, books by the bedroom door.
  against('living', 'n', -1.8, tvStand(k))
  place(rug(k, 2.1, 1.5), [-1.8, -7.95], 0.04, { solid: false })
  place(crateTable(k), [-1.8, -8.35], 0, { jitter: 0.06 })
  place(sofa(k, { width: 1.9 }), [-1.8, -6.55], Math.PI, { jitter: 0.02 })
  place(armchair(k), [-3.75, -6.75], 2.44, { jitter: 0.04 })
  place(bookPile(k, 5), [-3.2, -6.0], 0.3)
  against('living', 's', -2.0, shelving(k, { width: 1.2, fill: supplies }))
  place(waterJugs(k), [-1.05, -4.33], Math.PI + 0.1)
  against('living', 'e', -7.0, bookcase(k, { width: 0.8 }))

  // Bedroom: an iron cot along the west wall, footlocker at its foot, a crate for a nightstand.
  place(cot(k), [2.07, -9.0], 0, { jitter: 0.01 })
  place(footlocker(k), [2.07, -6.95], 0, { jitter: 0.03 })
  place(nightstand(k), [2.78, -9.62], 0.15)
  against('bedroom', 'e', -8.3, locker(m, { height: SCALE.furniture.locker }))
  place(rug(k, 1.2, 1.7), [3.15, -7.6], -0.05, { solid: false })
  place(chair(k, { jacket: true }), [3.85, -5.9], -1.9)
  against('bedroom', 's', 3.05, calendarOnWall(k), HUNG)

  // Entry: a bench under coat hooks, boots, the fuse box and an extinguisher by the door.
  against('entry', 'w', 0, entryBench(k), { off: 0.005 })
  against('entry', 'e', 1.95, fuseBox(k), HUNG)
  against('entry', 'e', 0.95, extinguisher(k), HUNG)

  // Kitchen: counter, stove and fridge along the north wall, a table in the middle, a pantry shelf.
  const counterWidth = 1.7
  against('kitchen', 'n', -4.375 + OFF + counterWidth / 2, counter(k, { width: counterWidth, sink: 0.05 }))
  against('kitchen', 'n', -4.375 + OFF + 0.65, wallCabinet(k, { width: 1.2 }), HUNG)
  against('kitchen', 'n', -2.33, stove(k))
  against('kitchen', 'n', -1.66, fridge(k))
  place(kitchenTable(k), [-3.0, -1.6], 0.03)
  place(chair(k), [-3.05, -2.3], 0.08)
  place(chair(k), [-2.15, -1.35], -1.2)
  place(chair(k), [-3.3, -0.85], Math.PI - 0.35)
  against('kitchen', 'e', -0.62, shelving(k, { width: 0.9, depth: 0.35, fill: pantry }))

  // Study: the workbench under a pegboard, lit by its clamp lamp; a tool chest; boxes.
  const bench = workbench(k, { width: 1.5 })
  against('study', 'n', 3.45, bench.group, { off: 0.005 })
  addLamp(bench.lamp)
  place(stool(k), [3.45, -2.95], 0.4)
  against('study', 'w', -1.83, toolChest(k))
  place(boxStack(k), [1.62, -3.7], 0.06)

  // Bathroom: tub along the back, toilet, basin under a mirror cabinet.
  against('bathroom', 's', 3.45, tub(k))
  against('bathroom', 'n', 3.9, toilet(k))
  against('bathroom', 'n', 2.7, basin(k))
  place(bucket(k), [4.15, -0.55], 0)

  function addLamp({ group, bulb }) {
    const world = bulb.clone().applyMatrix4(group.matrixWorld)
    const light = new THREE.PointLight(0xffc080, 1.1, 3.2, 2)
    light.position.copy(world)
    build.add(light, { collide: false })
    build.tick(flickerLight(light, { waver: 0.03, dropouts: 0 }).update)
  }

  batch(build, [...geometries])

  return {
    dispose() {
      for (const material of own) material.dispose()
      for (const t of textures) t.dispose()
    },
  }
}

// --- Building blocks, in a piece's own frame ---

// Box between two corners. Texture runs one repeat per meter, unless faceUV (whole texture per face).
function box(g, a, b, material, { faceUV = false } = {}) {
  const size = a.map((v, i) => Math.abs(b[i] - v))
  const center = a.map((v, i) => (v + b[i]) / 2)
  const geometry = new THREE.BoxGeometry(...size)
  if (!faceUV) metricUVs(geometry, center)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(...center)
  g.add(mesh)
  return mesh
}

// Upright cylinder centered at [x, y, z]; rx / rz tip it over.
function cyl(g, radius, height, [x, y, z], material, { top = radius, seg = 10, rx = 0, rz = 0, ry = 0, open = false } = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, radius, height, seg, 1, open), material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, ry, rz)
  g.add(mesh)
  return mesh
}

function metricUVs(geometry, offset) {
  const pos = geometry.attributes.position
  const normal = geometry.attributes.normal
  const uv = geometry.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offset[0]
    const y = pos.getY(i) + offset[1]
    const z = pos.getZ(i) + offset[2]
    if (Math.abs(normal.getX(i)) > 0.5) uv.setXY(i, z, y)
    else if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, x, z)
    else uv.setXY(i, x, y)
  }
}

const pick = (rng, list) => list[Math.floor(rng() * list.length)]

// --- Small things ---

// Tin, label, tin stacked, so the label is the can's middle rather than a sleeve around it.
function can(k, g, [x, y, z], { lying = false } = {}) {
  const r = 0.037
  const h = 0.11
  const band = h * 0.62
  const cap = (h - band) / 2
  const c = new THREE.Group()
  c.position.set(x, lying ? y + r : y + h / 2, z)
  if (lying) c.rotation.set(0, k.rng() * Math.PI, Math.PI / 2)
  cyl(c, r, cap, [0, -h / 2 + cap / 2, 0], k.mat.tin)
  cyl(c, r, band, [0, 0, 0], pick(k.rng, k.mat.labels))
  cyl(c, r, cap, [0, h / 2 - cap / 2, 0], k.mat.tin)
  g.add(c)
}

function jar(k, g, [x, y, z]) {
  cyl(g, 0.045, 0.12, [x, y + 0.06, z], k.mat.glass, { seg: 8 })
  cyl(g, 0.042, 0.02, [x, y + 0.13, z], k.mat.tin, { seg: 8 })
}

function candle(k, g, [x, y, z], height = 0.08) {
  cyl(g, 0.045, 0.015, [x, y + 0.0075, z], k.mat.tin, { seg: 8 })
  cyl(g, 0.022, height, [x, y + 0.015 + height / 2, z], k.mat.wax, { seg: 6 })
}

function mug(k, g, [x, y, z]) {
  cyl(g, 0.04, 0.095, [x, y + 0.0475, z], k.mat.enamel, { seg: 8 })
  box(g, [x + 0.04, y + 0.025, z - 0.006], [x + 0.065, y + 0.075, z + 0.006], k.mat.enamel)
}

function book(k, g, [x, y, z], { w = 0.16, h = 0.24, t = 0.03, flat = false, yaw = 0 } = {}) {
  const b = new THREE.Group()
  b.position.set(x, y, z)
  b.rotation.y = yaw
  if (flat) box(b, [-w / 2, 0, -h / 2], [w / 2, t, h / 2], pick(k.rng, k.mat.books))
  else box(b, [-t / 2, 0, -w / 2], [t / 2, h, w / 2], pick(k.rng, k.mat.books))
  g.add(b)
}

function cardboardBox(k, g, [x, y, z], [w, h, d], yaw = 0) {
  const b = new THREE.Group()
  b.position.set(x, y, z)
  b.rotation.y = yaw
  box(b, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], k.mat.cardboard)
  // Packing tape along the top.
  box(b, [-0.025, h, -d / 2 - 0.001], [0.025, h + 0.002, d / 2 + 0.001], k.mat.paper)
  g.add(b)
}

// Rows of stock on one shelf, `width` x `depth`, standing at y. Kinds: cans, jars, jugs, boxes, sparse.
function stock(k, g, kind, y, width, depth, z0) {
  const { rng } = k
  if (kind === 'cans' || kind === 'sparse') {
    const n = Math.floor(width / 0.085)
    for (let i = 0; i < n; i++) {
      // A sparse shelf keeps its front row clear for the fallen can.
      for (const row of kind === 'sparse' ? [1] : [0, 1]) {
        if (rng() < (kind === 'sparse' ? 0.6 : 0.15)) continue
        const x = -width / 2 + 0.045 + i * 0.085
        can(k, g, [x, y, z0 + depth - 0.06 - row * 0.09])
      }
    }
    if (kind === 'sparse') can(k, g, [width / 4, y, z0 + depth - 0.06], { lying: true })
  } else if (kind === 'jars') {
    const n = Math.floor(width / 0.1)
    for (let i = 0; i < n; i++) if (rng() > 0.2) jar(k, g, [-width / 2 + 0.05 + i * 0.1, y, z0 + depth - 0.07])
  } else if (kind === 'jugs') {
    const n = Math.floor(width / 0.2)
    for (let i = 0; i < n; i++) {
      if (rng() < 0.2) continue
      const x = -width / 2 + 0.1 + i * 0.2
      box(g, [x - 0.08, y, z0 + depth - 0.25], [x + 0.08, y + 0.26, z0 + depth - 0.06], k.mat.jug)
      cyl(g, 0.025, 0.03, [x, y + 0.275, z0 + depth - 0.12], k.mat.dark, { seg: 6 })
    }
  } else if (kind === 'boxes') {
    let x = -width / 2
    while (x < width / 2 - 0.2) {
      const w = Math.min(0.22 + rng() * 0.15, width / 2 - x)
      cardboardBox(k, g, [x + w / 2, y, z0 + depth / 2], [w - 0.02, 0.16 + rng() * 0.14, depth - 0.04], (rng() - 0.5) * 0.15)
      x += w + 0.01
    }
  }
}

// --- Living room ---

// Steel shelving, bolted together; fill(g, level, y, width, depth) stocks each shelf.
function shelving(k, { width = 1.2, depth = SCALE.furniture.shelf.depth + 0.1, height = SCALE.furniture.bookcase, levels = 5, fill }) {
  const g = new THREE.Group()
  const post = 0.03
  for (const x of [-width / 2, width / 2 - post]) {
    for (const z of [0, depth - post]) box(g, [x, 0, z], [x + post, height, z + post], k.mat.steel)
  }
  for (let i = 0; i < levels; i++) {
    const y = 0.1 + (i * (height - 0.14)) / (levels - 1)
    box(g, [-width / 2 + post, y - 0.02, 0.005], [width / 2 - post, y, depth - 0.005], k.mat.steel)
    // Front lip.
    box(g, [-width / 2 + post, y - 0.05, depth - 0.02], [width / 2 - post, y - 0.02, depth - 0.005], k.mat.steel)
    if (i < levels - 1) fill?.(k, g, i, y, width - 2 * post - 0.02, depth - 0.02)
  }
  return g
}

function supplies(k, g, level, y, width, depth) {
  stock(k, g, ['jugs', 'boxes', 'cans', 'sparse'][level], y, width, depth, 0)
}

function pantry(k, g, level, y, width, depth) {
  stock(k, g, ['boxes', 'cans', 'jars', 'sparse'][level], y, width, depth, 0)
}

// Big blue water jugs, one fallen over.
function waterJugs(k) {
  const g = new THREE.Group()
  cyl(g, 0.13, 0.42, [-0.15, 0.21, 0.15], k.mat.jug, { seg: 10 })
  cyl(g, 0.04, 0.06, [-0.15, 0.45, 0.15], k.mat.jug, { seg: 8 })
  cyl(g, 0.13, 0.42, [0.14, 0.21, 0.12], k.mat.jug, { seg: 10 })
  cyl(g, 0.04, 0.06, [0.14, 0.45, 0.12], k.mat.jug, { seg: 8 })
  cyl(g, 0.13, 0.42, [0.0, 0.13, 0.48], k.mat.jug, { seg: 10, rz: Math.PI / 2, ry: 0.4 })
  return g
}

function sofa(k, { width = 1.9, depth = 0.85, arm = 0.18 } = {}) {
  const g = new THREE.Group()
  const w = width / 2
  for (const x of [-w + 0.04, w - 0.08]) for (const z of [0.04, depth - 0.08]) box(g, [x, 0, z], [x + 0.04, 0.06, z + 0.04], k.mat.oak)
  box(g, [-w, 0.06, 0], [w, 0.3, depth], k.mat.sofa)
  box(g, [-w, 0.3, 0], [w, 0.85, 0.2], k.mat.sofa)
  box(g, [-w, 0.3, 0.2], [-w + arm, 0.62, depth], k.mat.sofa)
  box(g, [w - arm, 0.3, 0.2], [w, 0.62, depth], k.mat.sofa)
  // Two seat cushions, the left one sagging; back cushions leaning.
  const inner = w - arm
  const cw = inner - 0.005
  box(g, [-inner, 0.3, 0.2], [-0.005, 0.42, depth - 0.02], k.mat.sofa)
  box(g, [0.005, 0.3, 0.2], [inner, 0.45, depth - 0.02], k.mat.sofa)
  for (const [x0, tilt] of [[-inner, -0.16], [0.005, -0.1]]) {
    const c = box(g, [x0, 0.45, 0.2], [x0 + cw, 0.8, 0.34], k.mat.sofa)
    c.rotation.x = tilt
  }
  // A cushion in the corner and an army blanket thrown over the right arm.
  const pillow = box(g, [-inner + 0.02, 0.42, 0.24], [-inner + 0.4, 0.74, 0.36], k.mat.linen)
  pillow.rotation.set(-0.2, 0.25, 0.12)
  box(g, [w - arm - 0.02, 0.62, 0.22], [w + 0.02, 0.645, 0.72], k.mat.wool)
  box(g, [w, 0.26, 0.22], [w + 0.02, 0.62, 0.72], k.mat.wool)
  return g
}

function armchair(k) {
  const g = new THREE.Group()
  const w = 0.42
  const depth = 0.82
  for (const x of [-w + 0.04, w - 0.08]) for (const z of [0.04, depth - 0.08]) box(g, [x, 0, z], [x + 0.04, 0.08, z + 0.04], k.mat.oak)
  box(g, [-w, 0.08, 0], [w, 0.3, depth], k.mat.sofa)
  box(g, [-w, 0.3, 0], [w, 0.95, 0.2], k.mat.sofa)
  box(g, [-w, 0.3, 0.2], [-w + 0.14, 0.6, depth], k.mat.sofa)
  box(g, [w - 0.14, 0.3, 0.2], [w, 0.6, depth], k.mat.sofa)
  box(g, [-w + 0.14, 0.3, 0.2], [w - 0.14, 0.43, depth - 0.02], k.mat.sofa)
  // A book left open, face down on the arm.
  const b = box(g, [w - 0.12, 0.6, 0.45], [w - 0.02, 0.625, 0.62], k.mat.books[1])
  b.rotation.z = 0.08
  return g
}

function tvStand(k) {
  const g = new THREE.Group()
  const w = 0.5
  const d = 0.45
  for (const x of [-w + 0.02, w - 0.06]) for (const z of [0.02, d - 0.06]) box(g, [x, 0, z], [x + 0.04, 0.08, z + 0.04], k.mat.oak)
  box(g, [-w, 0.08, 0], [w, 0.5, d], k.mat.oak)
  for (const [x0, x1] of [[-w + 0.02, -0.005], [0.005, w - 0.02]]) {
    box(g, [x0, 0.11, d], [x1, 0.47, d + 0.015], k.mat.oak)
    box(g, [x0 > 0 ? x0 + 0.03 : x1 - 0.05, 0.28, d + 0.015], [x0 > 0 ? x0 + 0.05 : x1 - 0.03, 0.31, d + 0.03], k.mat.steel)
  }
  // The set: deep plastic box, dark screen, two knobs, rabbit ears.
  const y = 0.5
  box(g, [-0.18, y + 0.04, 0.03], [0.18, y + 0.36, 0.17], k.mat.dark)
  box(g, [-0.28, y, 0.17], [0.28, y + 0.44, 0.44], k.mat.dark)
  box(g, [-0.24, y + 0.06, 0.44], [0.14, y + 0.38, 0.452], k.mat.screen)
  for (const ky of [y + 0.3, y + 0.18]) cyl(g, 0.022, 0.02, [0.21, ky, 0.45], k.mat.steel, { rx: Math.PI / 2, seg: 8 })
  for (const tilt of [-0.5, 0.45]) cyl(g, 0.004, 0.45, [Math.sin(tilt) * 0.2, y + 0.44 + Math.cos(tilt) * 0.2, 0.3], k.mat.steel, { rz: -tilt, seg: 4 })
  cyl(g, 0.03, 0.02, [0, y + 0.45, 0.3], k.mat.dark, { seg: 8 })
  // Stack of tapes on the stand.
  for (let i = 0; i < 3; i++) box(g, [-0.44, y + i * 0.026, 0.18 + i * 0.006], [-0.33, y + 0.025 + i * 0.026, 0.37 + i * 0.006], k.mat.dark)
  return g
}

// Wooden crate on its side as a table, with a candle, a mug and a book on it.
function crateTable(k) {
  const g = crate(k, { width: 0.7, height: 0.4, depth: 0.45 })
  candle(k, g, [-0.2, 0.4, 0.05], 0.06)
  mug(k, g, [0.12, 0.4, -0.08])
  book(k, g, [0.1, 0.4, 0.1], { flat: true, yaw: 0.4 })
  return g
}

// Slatted crate centered on its footprint, base at 0.
function crate(k, { width = 0.6, height = 0.4, depth = 0.4, top = true } = {}) {
  const g = new THREE.Group()
  const w = width / 2
  const d = depth / 2
  const t = 0.018
  const slats = 3
  const sh = height / slats
  // Top boards rest on the posts and the top slats.
  const under = top ? height - 0.02 : height
  for (let i = 0; i < slats; i++) {
    const y0 = i * sh + 0.008
    const y1 = Math.min((i + 1) * sh - 0.008, under)
    box(g, [-w, y0, d - t], [w, y1, d], k.mat.ply)
    box(g, [-w, y0, -d], [w, y1, -d + t], k.mat.ply)
    box(g, [-w, y0, -d + t], [-w + t, y1, d - t], k.mat.ply)
    box(g, [w - t, y0, -d + t], [w, y1, d - t], k.mat.ply)
  }
  // Corner posts hold the slats.
  for (const x of [-w + t, w - t - 0.03]) for (const z of [-d + t, d - t - 0.03]) box(g, [x, 0.012, z], [x + 0.03, under - (top ? 0 : 0.005), z + 0.03], k.mat.oak)
  box(g, [-w + t, 0, -d + t], [w - t, 0.012, d - t], k.mat.ply)
  if (top) {
    for (let i = 0; i < 3; i++) {
      const z0 = -d + (i * depth) / 3 + 0.004
      box(g, [-w, under, z0], [w, height, z0 + depth / 3 - 0.008], k.mat.ply)
    }
  }
  return g
}

function rug(k, width, depth) {
  const g = new THREE.Group()
  box(g, [-width / 2, 0, -depth / 2], [width / 2, 0.008, depth / 2], k.mat.rug)
  return g
}

function bookPile(k, n) {
  const g = new THREE.Group()
  let y = 0
  for (let i = 0; i < n; i++) {
    const t = 0.025 + k.rng() * 0.02
    book(k, g, [(k.rng() - 0.5) * 0.03, y, (k.rng() - 0.5) * 0.03], { flat: true, t, w: 0.15 + k.rng() * 0.05, h: 0.22 + k.rng() * 0.04, yaw: (k.rng() - 0.5) * 0.5 })
    y += t
  }
  return g
}

// Open wooden bookcase: books, some leaning, a few jars and a radio.
function bookcase(k, { width = 0.8, depth = SCALE.furniture.shelf.depth, height = SCALE.furniture.bookcase } = {}) {
  const g = new THREE.Group()
  const w = width / 2
  const t = 0.02
  box(g, [-w, 0, 0], [-w + t, height, depth], k.mat.oak)
  box(g, [w - t, 0, 0], [w, height, depth], k.mat.oak)
  box(g, [-w + t, 0, 0], [w - t, t, depth], k.mat.oak)
  box(g, [-w + t, height - t, 0], [w - t, height, depth], k.mat.oak)
  box(g, [-w + t, t, 0], [w - t, height - t, 0.01], k.mat.oak)
  const levels = 5
  for (let i = 0; i < levels; i++) {
    const y = t + (i * (height - 2 * t)) / levels
    if (i > 0) box(g, [-w + t, y - t, 0.01], [w - t, y, depth], k.mat.oak)
    const inner = width - 2 * t
    if (i === 2) {
      for (let j = 0; j < 4; j++) jar(k, g, [-inner / 2 + 0.08 + j * 0.12, y, depth / 2])
      radio(k, g, [inner / 2 - 0.13, y, depth / 2])
      continue
    }
    // A row of books from the left, a few leaning into the gap.
    let x = -inner / 2 + 0.005
    const end = inner / 2 - (i === 4 ? 0.3 : 0.08 + k.rng() * 0.15)
    while (x < end) {
      const bt = 0.022 + k.rng() * 0.025
      const bh = Math.min(0.2 + k.rng() * 0.1, (height - 2 * t) / levels - 0.03)
      book(k, g, [x + bt / 2, y, depth / 2], { t: bt, h: bh, w: 0.15 + k.rng() * 0.06 })
      x += bt + 0.002
    }
    if (i !== 4) {
      const lean = new THREE.Group()
      lean.position.set(x + 0.01, y, depth / 2)
      lean.rotation.z = -0.35
      book(k, lean, [0.015, 0, 0], { t: 0.03, h: 0.22 })
      g.add(lean)
    }
  }
  return g
}

function radio(k, g, [x, y, z]) {
  box(g, [x - 0.12, y, z - 0.07], [x + 0.12, y + 0.14, z + 0.07], k.mat.olive)
  box(g, [x - 0.1, y + 0.03, z + 0.07], [x + 0.02, y + 0.11, z + 0.072], k.mat.dial)
  for (const kx of [x + 0.05, x + 0.09]) cyl(g, 0.014, 0.015, [kx, y + 0.07, z + 0.078], k.mat.dark, { rx: Math.PI / 2, seg: 6 })
  cyl(g, 0.004, 0.3, [x + 0.1, y + 0.14 + 0.13, z - 0.04], k.mat.steel, { rz: -0.35, seg: 4 })
}

// --- Bedroom ---

// Iron cot, head at z = 0, foot toward +z. Blanket pulled up, sheet turned down.
function cot(k, { width = 0.9, length = 2.0 } = {}) {
  const g = new THREE.Group()
  const w = width / 2
  const p = 0.035
  const post = (x, z, h) => box(g, [x, 0, z], [x + p, h, z + p], k.mat.steel)
  post(-w, 0, 0.85)
  post(w - p, 0, 0.85)
  post(-w, length - p, 0.6)
  post(w - p, length - p, 0.6)
  for (const x of [-w, w - p]) box(g, [x, 0.3, p], [x + p, 0.335, length - p], k.mat.steel)
  for (const y of [0.3, 0.6, 0.78]) box(g, [-w + p, y, 0.005], [w - p, y + 0.03, p - 0.005], k.mat.steel)
  for (const y of [0.3, 0.52]) box(g, [-w + p, y, length - p + 0.005], [w - p, y + 0.03, length - 0.005], k.mat.steel)
  // Bars in the head and foot.
  for (let i = 1; i < 5; i++) {
    const x = -w + (i * width) / 5
    box(g, [x - 0.008, 0.33, 0.01], [x + 0.008, 0.6, p - 0.01], k.mat.steel)
  }
  box(g, [-w + p, 0.335, p], [w - p, 0.48, length - p], k.mat.mattress)
  const pillow = box(g, [-0.3, 0.48, 0.07], [0.3, 0.58, 0.42], k.mat.linen)
  pillow.rotation.y = 0.05
  const b0 = 0.68
  box(g, [-w - 0.02, 0.48, b0], [w + 0.02, 0.51, length - 0.02], k.mat.wool)
  box(g, [-w - 0.04, 0.26, b0], [-w - 0.02, 0.51, length - 0.02], k.mat.wool)
  box(g, [w + 0.02, 0.26, b0], [w + 0.04, 0.51, length - 0.02], k.mat.wool)
  box(g, [-w - 0.02, 0.51, b0], [w + 0.02, 0.53, b0 + 0.2], k.mat.linen)
  return g
}

function footlocker(k) {
  const g = new THREE.Group()
  const w = 0.4
  const d = 0.4
  box(g, [-w, 0, 0], [w, 0.36, d], k.mat.olive)
  box(g, [-w - 0.01, 0.36, -0.01], [w + 0.01, 0.43, d + 0.01], k.mat.olive)
  for (const x of [-0.25, 0.25]) box(g, [x - 0.03, 0.3, d + 0.01], [x + 0.03, 0.4, d + 0.025], k.mat.steel)
  for (const x of [-w - 0.025, w]) box(g, [x, 0.22, d / 2 - 0.07], [x + 0.025, 0.25, d / 2 + 0.07], k.mat.steel)
  // A folded shirt and a flashlight on the lid.
  box(g, [-0.3, 0.43, 0.08], [0.02, 0.47, 0.32], k.mat.canvas)
  cyl(g, 0.02, 0.18, [0.2, 0.45, 0.2], k.mat.dark, { rz: Math.PI / 2, ry: 0.6, seg: 8 })
  return g
}

function nightstand(k) {
  const g = crate(k, { width: 0.4, height: 0.45, depth: 0.35 })
  candle(k, g, [-0.08, 0.45, 0.02], 0.05)
  book(k, g, [0.08, 0.45, 0.0], { flat: true, yaw: 0.2 })
  book(k, g, [0.08, 0.48, 0.0], { flat: true, yaw: -0.15, t: 0.02 })
  return g
}

// Wooden chair, centered, seat facing +z.
function chair(k, { jacket = false } = {}) {
  const g = new THREE.Group()
  const s = 0.21
  const l = 0.035
  const seat = SCALE.furniture.seat
  for (const x of [-s, s - l]) for (const z of [-s, s - l]) box(g, [x, 0, z], [x + l, seat - 0.03, z + l], k.mat.oak)
  box(g, [-s, seat - 0.03, -s], [s, seat, s], k.mat.oak)
  for (const x of [-s, s - l]) box(g, [x, seat, -s], [x + l, 0.9, -s + l], k.mat.oak)
  for (const y of [0.62, 0.8]) box(g, [-s + l, y, -s + 0.005], [s - l, y + 0.06, -s + l - 0.005], k.mat.oak)
  if (jacket) {
    // Hung over the back.
    box(g, [-s - 0.03, 0.55, -s - 0.06], [s + 0.03, 0.9, -s - 0.02], k.mat.canvas)
    box(g, [-s - 0.03, 0.9, -s - 0.06], [s + 0.03, 0.93, -s + l + 0.03], k.mat.canvas)
    box(g, [-s - 0.03, 0.62, -s + l + 0.01], [s + 0.03, 0.9, -s + l + 0.03], k.mat.canvas)
  }
  return g
}

function calendarOnWall(k) {
  const g = new THREE.Group()
  box(g, [-0.16, 1.3, 0], [0.16, 1.76, 0.003], k.mat.calendar, { faceUV: true })
  cyl(g, 0.006, 0.02, [0, 1.73, 0.01], k.mat.steel, { rx: Math.PI / 2, seg: 4 })
  return g
}

// --- Entry ---

function entryBench(k) {
  const g = new THREE.Group()
  const w = 0.55
  const d = 0.34
  for (const x of [-w, w - 0.05]) for (const z of [0.02, d - 0.05]) box(g, [x, 0, z], [x + 0.05, 0.42, z + 0.05], k.mat.oak)
  box(g, [-w, 0.42, 0], [w, 0.46, d], k.mat.oak)
  box(g, [-w + 0.05, 0.1, 0.04], [w - 0.05, 0.12, d - 0.04], k.mat.oak)
  // Boots on the shelf, a pair by the bench.
  for (const [x, z, y] of [[-0.3, 0.17, 0.12], [-0.16, 0.18, 0.12], [0.22, d + 0.14, 0], [0.36, d + 0.16, 0]]) boot(k, g, [x, y, z])
  // Rail and hooks.
  box(g, [-w, 1.62, 0], [w, 1.72, 0.022], k.mat.oak)
  for (const x of [-0.4, -0.13, 0.13, 0.4]) cyl(g, 0.008, 0.07, [x, 1.66, 0.055], k.mat.steel, { rx: Math.PI / 2 - 0.3, seg: 5 })
  // Raincoat hung by its hood: narrow at the shoulders, flaring to the hem, sleeves at its sides.
  const coat = new THREE.Group()
  coat.position.set(-0.4, 0, 0.12)
  coat.rotation.z = 0.04
  cyl(coat, 0.25, 0.76, [0, 1.2, 0], k.mat.olive, { top: 0.16, seg: 7 }).scale.z = 0.42
  cyl(coat, 0.09, 0.14, [0, 1.62, -0.02], k.mat.olive, { top: 0.05, seg: 6 }).scale.z = 0.7
  for (const side of [-1, 1]) cyl(coat, 0.05, 0.58, [side * 0.19, 1.25, 0.01], k.mat.olive, { top: 0.055, rz: side * 0.1, seg: 6 })
  g.add(coat)
  // Gas mask by its strap: rubber face, two lenses, a filter canister.
  const mask = new THREE.Group()
  mask.position.set(0.13, 1.42, 0.08)
  mask.rotation.x = 0.25
  cyl(mask, 0.09, 0.08, [0, 0, 0.02], k.mat.rubber, { top: 0.07, rx: Math.PI / 2, seg: 8 })
  for (const x of [-0.04, 0.04]) cyl(mask, 0.025, 0.012, [x, 0.03, 0.064], k.mat.glass, { rx: Math.PI / 2, seg: 8 })
  cyl(mask, 0.04, 0.07, [0, -0.07, 0.07], k.mat.olive, { rx: Math.PI / 2 + 0.6, seg: 8 })
  box(mask, [-0.006, 0, -0.03], [0.006, 0.24, -0.02], k.mat.rubber)
  g.add(mask)
  // Rucksack: body, top flap, front pocket.
  box(g, [0.27, 1.1, 0.03], [0.55, 1.58, 0.22], k.mat.wool)
  box(g, [0.26, 1.42, 0.22], [0.56, 1.6, 0.24], k.mat.wool)
  box(g, [0.31, 1.14, 0.22], [0.51, 1.32, 0.28], k.mat.wool)
  return g
}

function boot(k, g, [x, y, z]) {
  box(g, [x - 0.045, y, z - 0.12], [x + 0.045, y + 0.08, z + 0.12], k.mat.rubber)
  box(g, [x - 0.045, y + 0.08, z - 0.12], [x + 0.045, y + 0.3, z - 0.02], k.mat.rubber)
}

function fuseBox(k) {
  const g = new THREE.Group()
  box(g, [-0.18, 1.42, 0], [0.18, 1.86, 0.1], k.mat.steel)
  box(g, [-0.16, 1.44, 0.1], [0.16, 1.84, 0.11], k.mat.steel)
  box(g, [-0.05, 1.78, 0.11], [0.05, 1.81, 0.112], k.mat.dial)
  box(g, [0.12, 1.6, 0.11], [0.14, 1.66, 0.13], k.mat.dark)
  cyl(g, 0.016, CEILING - 1.86, [0.08, (CEILING + 1.86) / 2, 0.05], k.mat.steel, { seg: 6 })
  return g
}

function extinguisher(k) {
  const g = new THREE.Group()
  box(g, [-0.06, 0.95, 0], [0.06, 1.0, 0.02], k.mat.steel)
  cyl(g, 0.07, 0.45, [0, 0.72, 0.09], k.mat.red, { seg: 10 })
  cyl(g, 0.07, 0.04, [0, 0.965, 0.09], k.mat.red, { top: 0.03, seg: 10 })
  box(g, [-0.015, 0.985, 0.07], [0.015, 1.04, 0.13], k.mat.steel)
  cyl(g, 0.012, 0.3, [0.07, 0.85, 0.15], k.mat.rubber, { rz: 0.15, seg: 5 })
  box(g, [-0.055, 0.66, 0.155], [0.055, 0.8, 0.162], k.mat.paper)
  return g
}

// --- Kitchen ---

// Base cabinets under a worktop; sink: offset of the basin from the center, or null.
function counter(k, { width, depth = 0.6, height = 0.9, sink = null }) {
  const g = new THREE.Group()
  const w = width / 2
  const top = height - 0.03
  box(g, [-w, 0, 0], [w, 0.1, depth - 0.07], k.mat.dark)
  box(g, [-w, 0.1, 0], [w, top, depth - 0.02], k.mat.paint)
  const doors = Math.round(width / 0.45)
  const dw = width / doors
  for (let i = 0; i < doors; i++) {
    const x0 = -w + i * dw + 0.006
    const x1 = -w + (i + 1) * dw - 0.006
    box(g, [x0, 0.13, depth - 0.02], [x1, top - 0.04, depth], k.mat.paint)
    const hx = i % 2 ? x0 + 0.04 : x1 - 0.06
    box(g, [hx, top - 0.12, depth], [hx + 0.02, top - 0.06, depth + 0.02], k.mat.steel)
  }
  if (sink === null) {
    box(g, [-w - 0.01, top, 0], [w + 0.01, height, depth + 0.02], k.mat.oak)
  } else {
    const s0 = sink - 0.28
    const s1 = sink + 0.28
    box(g, [-w - 0.01, top, 0], [s0, height, depth + 0.02], k.mat.oak)
    box(g, [s1, top, 0], [w + 0.01, height, depth + 0.02], k.mat.oak)
    box(g, [s0, top, 0], [s1, height + 0.01, depth + 0.02], k.mat.steel)
    box(g, [s0 + 0.04, height + 0.01, 0.1], [s1 - 0.04, height + 0.012, depth - 0.04], k.mat.hole)
    cyl(g, 0.017, 0.28, [sink, height + 0.15, 0.05], k.mat.steel, { seg: 6 })
    cyl(g, 0.008, 0.17, [sink, height + 0.28, 0.13], k.mat.steel, { rx: Math.PI / 2, seg: 6 })
    for (const x of [sink - 0.08, sink + 0.08]) cyl(g, 0.018, 0.03, [x, height + 0.03, 0.05], k.mat.steel, { seg: 6 })
  }
  // On the worktop: a kettle, a cutting board, a few cans.
  cyl(g, 0.08, 0.16, [-w + 0.2, height + 0.08, 0.3], k.mat.steel, { top: 0.06, seg: 10 })
  cyl(g, 0.01, 0.1, [-w + 0.3, height + 0.12, 0.3], k.mat.steel, { rz: 0.9, seg: 4 })
  box(g, [w - 0.5, height, 0.15], [w - 0.15, height + 0.02, 0.4], k.mat.ply).rotation.y = 0.1
  can(k, g, [w - 0.1, height, 0.12])
  can(k, g, [w - 0.1, height, 0.21])
  return g
}

// Hollow wall cabinet; the left door hangs open.
function wallCabinet(k, { width = 1.2, depth = 0.33, y0 = 1.45, y1 = 2.15 } = {}) {
  const g = new THREE.Group()
  const w = width / 2
  const t = 0.018
  box(g, [-w, y0, 0], [-w + t, y1, depth], k.mat.paint)
  box(g, [w - t, y0, 0], [w, y1, depth], k.mat.paint)
  box(g, [-w + t, y0, 0], [w - t, y0 + t, depth], k.mat.paint)
  box(g, [-w + t, y1 - t, 0], [w - t, y1, depth], k.mat.paint)
  box(g, [-w + t, y0 + t, 0], [w - t, y1 - t, 0.01], k.mat.dark)
  const mid = (y0 + y1) / 2
  box(g, [-w + t, mid - t / 2, 0.01], [w - t, mid + t / 2, depth], k.mat.paint)
  for (let i = 0; i < 4; i++) jar(k, g, [-w + 0.1 + i * 0.11, y0 + t, depth / 2])
  for (let i = 0; i < 3; i++) can(k, g, [-w + 0.12 + i * 0.09, mid + t / 2, depth / 2])
  const doorW = w - 0.004
  const open = new THREE.Group()
  open.position.set(-w, 0, depth)
  open.rotation.y = -1.1
  box(open, [0, y0 + 0.005, 0], [doorW, y1 - 0.005, 0.018], k.mat.paint)
  box(open, [doorW - 0.05, y0 + 0.05, 0.018], [doorW - 0.03, y0 + 0.12, 0.035], k.mat.steel)
  g.add(open)
  box(g, [0.004, y0 + 0.005, depth], [w, y1 - 0.005, depth + 0.018], k.mat.paint)
  box(g, [0.03, y0 + 0.05, depth + 0.018], [0.05, y0 + 0.12, depth + 0.035], k.mat.steel)
  return g
}

function stove(k) {
  const g = new THREE.Group()
  const w = 0.3
  const d = 0.6
  const h = 0.88
  box(g, [-w, 0.03, 0], [w, h, d], k.mat.enamel)
  for (const x of [-w + 0.03, w - 0.06]) for (const z of [0.03, d - 0.06]) box(g, [x, 0, z], [x + 0.03, 0.03, z + 0.03], k.mat.dark)
  for (const x of [-0.14, 0.14]) for (const z of [0.18, 0.42]) cyl(g, 0.08, 0.012, [x, h + 0.006, z], k.mat.dark, { seg: 10 })
  box(g, [-w, h, 0], [w, h + 0.12, 0.06], k.mat.enamel)
  for (let i = 0; i < 4; i++) cyl(g, 0.018, 0.02, [-0.2 + i * 0.13, h + 0.06, 0.07], k.mat.dark, { rx: Math.PI / 2, seg: 6 })
  box(g, [-w + 0.03, 0.14, d], [w - 0.03, 0.66, d + 0.02], k.mat.enamel)
  box(g, [-0.17, 0.3, d + 0.02], [0.17, 0.52, d + 0.022], k.mat.hole)
  cyl(g, 0.012, 0.5, [0, 0.7, d + 0.05], k.mat.steel, { rz: Math.PI / 2, seg: 6 })
  // A dented pot left on a burner.
  cyl(g, 0.1, 0.13, [0.14, h + 0.012 + 0.065, 0.42], k.mat.steel, { seg: 10 })
  cyl(g, 0.012, 0.16, [0.3, h + 0.11, 0.42], k.mat.dark, { rz: Math.PI / 2, seg: 5 })
  return g
}

function fridge(k) {
  const g = new THREE.Group()
  const w = 0.32
  const d = 0.62
  box(g, [-w, 0.04, 0], [w, 1.62, d], k.mat.enamel)
  box(g, [-w + 0.02, 1.62, 0.02], [w - 0.02, 1.66, d - 0.02], k.mat.enamel)
  box(g, [-w + 0.03, 0, 0.04], [w - 0.03, 0.04, d - 0.04], k.mat.dark)
  box(g, [-w + 0.01, 1.22, d], [w - 0.01, 1.6, d + 0.03], k.mat.enamel)
  box(g, [-w + 0.01, 0.06, d], [w - 0.01, 1.2, d + 0.03], k.mat.enamel)
  for (const [y0, y1] of [[1.3, 1.5], [0.8, 1.1]]) box(g, [w - 0.07, y0, d + 0.03], [w - 0.04, y1, d + 0.06], k.mat.steel)
  // A note held on by a magnet, and a radio on top.
  box(g, [-0.18, 0.95, d + 0.03], [-0.04, 1.13, d + 0.032], k.mat.paper)
  cyl(g, 0.012, 0.01, [-0.11, 1.11, d + 0.036], k.mat.labels[0], { rx: Math.PI / 2, seg: 6 })
  return g
}

function kitchenTable(k) {
  const g = new THREE.Group()
  const w = 0.6
  const d = 0.375
  const h = SCALE.furniture.table
  for (const x of [-w + 0.04, w - 0.09]) for (const z of [-d + 0.04, d - 0.09]) box(g, [x, 0, z], [x + 0.05, h - 0.04, z + 0.05], k.mat.oak)
  box(g, [-w + 0.09, h - 0.12, -d + 0.05], [w - 0.09, h - 0.04, -d + 0.07], k.mat.oak)
  box(g, [-w + 0.09, h - 0.12, d - 0.07], [w - 0.09, h - 0.04, d - 0.05], k.mat.oak)
  box(g, [-w, h - 0.04, -d], [w, h, d], k.mat.oak)
  // A map weighed down by a mug and a lantern, a few cans, a hand radio.
  const map = box(g, [-0.42, h, -0.25], [0.08, h + 0.003, 0.15], k.mat.paper)
  map.rotation.y = -0.08
  mug(k, g, [0.02, h, 0.1])
  lantern(k, g, [-0.4, h, 0.2])
  can(k, g, [0.3, h, -0.2])
  can(k, g, [0.38, h, -0.14], { lying: true })
  radio(k, g, [0.32, h, 0.18])
  return g
}

function lantern(k, g, [x, y, z]) {
  cyl(g, 0.07, 0.04, [x, y + 0.02, z], k.mat.olive, { seg: 8 })
  cyl(g, 0.05, 0.12, [x, y + 0.1, z], k.mat.glass, { seg: 8 })
  cyl(g, 0.06, 0.03, [x, y + 0.175, z], k.mat.olive, { top: 0.03, seg: 8 })
  cyl(g, 0.004, 0.12, [x, y + 0.23, z], k.mat.steel, { rz: Math.PI / 2, seg: 4 })
}

// --- Study ---

// Heavy bench with a pegboard of tools above it, a vise, and a clamp lamp. Returns the group and
// the lamp, for its light.
function workbench(k, { width = 1.5, depth = 0.7 } = {}) {
  const g = new THREE.Group()
  const w = width / 2
  const h = SCALE.furniture.bench
  const l = 0.08
  for (const x of [-w, w - l]) for (const z of [0, depth - l]) box(g, [x, 0, z], [x + l, h - 0.05, z + l], k.mat.oak)
  box(g, [-w, h - 0.05, 0], [w, h, depth], k.mat.ply)
  box(g, [-w + l, 0.15, 0.02], [w - l, 0.18, depth - 0.02], k.mat.ply)
  box(g, [-w + l, h - 0.15, depth - 0.05], [w - l, h - 0.05, depth - 0.02], k.mat.oak)
  // Under the bench: jerry cans and a crate of parts.
  jerrycan(k, g, [-w + 0.25, 0.18, 0.35])
  jerrycan(k, g, [-w + 0.47, 0.18, 0.37])
  const parts = crate(k, { width: 0.4, height: 0.22, depth: 0.35, top: false })
  parts.position.set(w - 0.35, 0.18, 0.32)
  g.add(parts)

  // Pegboard and what hangs on it.
  const pb = [-w + 0.35, w - 0.1]
  box(g, [pb[0], 1.0, 0], [pb[1], 1.75, 0.012], k.mat.pegboard)
  const z = 0.012
  // Hammer, wrenches, saw, screwdrivers, a coil of wire.
  box(g, [pb[0] + 0.08, 1.3, z], [pb[0] + 0.105, 1.6, z + 0.025], k.mat.oak)
  box(g, [pb[0] + 0.05, 1.6, z], [pb[0] + 0.14, 1.64, z + 0.03], k.mat.steel)
  for (let i = 0; i < 4; i++) box(g, [pb[0] + 0.22 + i * 0.05, 1.35 + i * 0.03, z], [pb[0] + 0.24 + i * 0.05, 1.6, z + 0.012], k.mat.steel)
  box(g, [pb[0] + 0.48, 1.2, z], [pb[0] + 0.78, 1.32, z + 0.012], k.mat.steel)
  box(g, [pb[0] + 0.78, 1.2, z], [pb[0] + 0.9, 1.34, z + 0.03], k.mat.oak)
  for (let i = 0; i < 3; i++) {
    cyl(g, 0.014, 0.09, [pb[0] + 0.52 + i * 0.06, 1.55, z + 0.02], k.mat.red, { seg: 6 })
    cyl(g, 0.004, 0.1, [pb[0] + 0.52 + i * 0.06, 1.46, z + 0.02], k.mat.steel, { seg: 4 })
  }
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 5, 12), k.mat.labels[0])
  coil.position.set(pb[1] - 0.14, 1.5, z + 0.02)
  g.add(coil)

  // Vise on the front right corner.
  const vx = w - 0.2
  box(g, [vx - 0.07, h, depth - 0.2], [vx + 0.07, h + 0.1, depth - 0.05], k.mat.olive)
  box(g, [vx - 0.08, h + 0.05, depth - 0.05], [vx + 0.08, h + 0.12, depth - 0.01], k.mat.olive)
  cyl(g, 0.01, 0.22, [vx, h + 0.07, depth + 0.02], k.mat.steel, { rz: Math.PI / 2, seg: 5 })
  // On the bench: a radio set opened up, a mug, a notebook, an open toolbox.
  radio(k, g, [-0.15, h, 0.18])
  box(g, [-0.35, h, 0.3], [-0.05, h + 0.004, 0.52], k.mat.paper).rotation.y = 0.15
  mug(k, g, [0.15, h, 0.45])
  box(g, [0.15, h, 0.1], [0.45, h + 0.12, 0.27], k.mat.red)
  box(g, [0.15, h + 0.12, 0.08], [0.45, h + 0.135, 0.1], k.mat.red)

  // Clamp lamp on the back left corner, its shade tipped down over the bench.
  const lamp = new THREE.Group()
  lamp.position.set(-w + 0.18, h, 0.08)
  box(lamp, [-0.03, -0.04, -0.03], [0.03, 0.02, 0.03], k.mat.dark)
  cyl(lamp, 0.008, 0.42, [0, 0.23, 0], k.mat.dark, { seg: 5 })
  cyl(lamp, 0.008, 0.36, [0.09, 0.56, 0.11], k.mat.dark, { rx: 0.9, rz: -0.4, seg: 5 })
  cyl(lamp, 0.09, 0.14, [0.17, 0.6, 0.24], k.mat.shade, { top: 0.035, rx: 0.5, open: true, seg: 10 })
  cyl(lamp, 0.03, 0.03, [0.17, 0.58, 0.25], k.mat.bulb, { seg: 6 })
  g.add(lamp)
  return { group: g, lamp: { group: lamp, bulb: new THREE.Vector3(0.17, 0.52, 0.28) } }
}

function jerrycan(k, g, [x, y, z]) {
  box(g, [x - 0.08, y, z - 0.15], [x + 0.08, y + 0.33, z + 0.15], k.mat.olive)
  box(g, [x - 0.02, y + 0.33, z - 0.12], [x + 0.02, y + 0.37, z + 0.06], k.mat.olive)
  cyl(g, 0.022, 0.04, [x, y + 0.35, z + 0.11], k.mat.olive, { seg: 6 })
}

function stool(k) {
  const g = new THREE.Group()
  for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) {
    cyl(g, 0.016, 0.62, [x * 0.85, 0.31, z * 0.85], k.mat.steel, { rx: z * 0.4, rz: -x * 0.4, seg: 5 })
  }
  cyl(g, 0.17, 0.04, [0, 0.64, 0], k.mat.oak, { seg: 10 })
  return g
}

// Rolling tool chest, its drawers' handles worn bright.
function toolChest(k) {
  const g = new THREE.Group()
  const w = 0.25
  const d = 0.45
  for (const x of [-w + 0.05, w - 0.05]) for (const z of [0.07, d - 0.07]) cyl(g, 0.035, 0.03, [x, 0.035, z], k.mat.dark, { rz: Math.PI / 2, seg: 8 })
  box(g, [-w, 0.07, 0], [w, 1.0, d], k.mat.red)
  const ys = [0.1, 0.3, 0.46, 0.6, 0.72, 0.84, 0.97]
  for (let i = 0; i < ys.length - 1; i++) {
    box(g, [-w + 0.015, ys[i] + 0.006, d], [w - 0.015, ys[i + 1] - 0.006, d + 0.015], k.mat.red)
    box(g, [-0.08, ys[i + 1] - 0.04, d + 0.015], [0.08, ys[i + 1] - 0.025, d + 0.03], k.mat.steel)
  }
  // Hand drill on top.
  box(g, [-0.12, 1.06, 0.12], [0.1, 1.12, 0.2], k.mat.olive)
  box(g, [-0.02, 1.0, 0.13], [0.03, 1.06, 0.19], k.mat.olive)
  return g
}

function boxStack(k) {
  const g = new THREE.Group()
  cardboardBox(k, g, [0, 0, 0], [0.5, 0.32, 0.4], 0)
  cardboardBox(k, g, [0.02, 0.32, -0.02], [0.42, 0.28, 0.36], 0.12)
  cardboardBox(k, g, [-0.04, 0.6, 0.02], [0.3, 0.2, 0.28], -0.2)
  return g
}

// --- Bathroom ---

function tub(k, { length = 1.7, depth = 0.75, height = 0.55 } = {}) {
  const g = new THREE.Group()
  const L = length / 2
  const t = 0.07
  const y0 = 0.12
  box(g, [-L, y0, 0], [L, height, t], k.mat.enamel)
  box(g, [-L, y0, depth - t], [L, height, depth], k.mat.enamel)
  box(g, [-L, y0, t], [-L + t, height, depth - t], k.mat.enamel)
  box(g, [L - t, y0, t], [L, height, depth - t], k.mat.enamel)
  box(g, [-L + t, y0, t], [L - t, y0 + 0.06, depth - t], k.mat.enamel)
  for (const x of [-L + 0.12, L - 0.12]) for (const z of [0.12, depth - 0.12]) cyl(g, 0.04, y0, [x, y0 / 2, z], k.mat.olive, { top: 0.03, seg: 6 })
  cyl(g, 0.025, 0.004, [L - 0.18, y0 + 0.062, depth / 2], k.mat.hole, { seg: 8 })
  // Taps on the end wall; a towel over the rim.
  cyl(g, 0.018, 0.18, [L - 0.04, height + 0.15, 0.04], k.mat.steel, { seg: 6 })
  cyl(g, 0.008, 0.14, [L - 0.04, height + 0.24, 0.1], k.mat.steel, { rx: Math.PI / 2, seg: 6 })
  box(g, [-0.5, height, depth - t - 0.01], [-0.1, height + 0.015, depth + 0.012], k.mat.linen)
  box(g, [-0.5, 0.25, depth], [-0.1, height, depth + 0.012], k.mat.linen)
  return g
}

function toilet(k) {
  const g = new THREE.Group()
  box(g, [-0.2, 0.42, 0.02], [0.2, 0.78, 0.2], k.mat.enamel)
  box(g, [-0.21, 0.78, 0.01], [0.21, 0.81, 0.21], k.mat.enamel)
  box(g, [0.13, 0.72, 0.2], [0.17, 0.74, 0.24], k.mat.steel)
  cyl(g, 0.13, 0.3, [0, 0.15, 0.42], k.mat.enamel, { top: 0.11, seg: 10 })
  cyl(g, 0.19, 0.1, [0, 0.35, 0.44], k.mat.enamel, { top: 0.2, seg: 12 })
  cyl(g, 0.2, 0.025, [0, 0.4125, 0.44], k.mat.oak, { seg: 12 })
  cyl(g, 0.012, 0.3, [-0.12, 0.25, 0.04], k.mat.steel, { seg: 5 })
  return g
}

function basin(k) {
  const g = new THREE.Group()
  cyl(g, 0.08, 0.75, [0, 0.375, 0.2], k.mat.enamel, { top: 0.07, seg: 8 })
  box(g, [-0.27, 0.75, 0.02], [0.27, 0.86, 0.46], k.mat.enamel)
  box(g, [-0.21, 0.86, 0.1], [0.21, 0.862, 0.4], k.mat.hole)
  cyl(g, 0.016, 0.14, [0, 0.93, 0.05], k.mat.steel, { seg: 6 })
  cyl(g, 0.007, 0.09, [0, 0.99, 0.09], k.mat.steel, { rx: Math.PI / 2, seg: 6 })
  mug(k, g, [-0.2, 0.86, 0.06])
  // Mirror cabinet: the glass is too dull to show anything.
  box(g, [-0.24, 1.18, 0], [0.24, 1.68, 0.12], k.mat.enamel)
  box(g, [-0.21, 1.21, 0.12], [0.21, 1.65, 0.128], k.mat.glass)
  return g
}

function bucket(k) {
  const g = new THREE.Group()
  cyl(g, 0.12, 0.28, [0, 0.14, 0], k.mat.steel, { top: 0.15, seg: 10 })
  cyl(g, 0.135, 0.004, [0, 0.282, 0], k.mat.hole, { seg: 10 })
  return g
}

// --- Painted textures ---

function canvasTexture(draw) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  draw(canvas.getContext('2d'))
  return new THREE.CanvasTexture(canvas)
}

// Holes on a grid, about 6 cm apart (one repeat per meter).
function pegboard(ctx) {
  ctx.fillStyle = '#d8d0c0'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#3a3026'
  for (let y = 2; y < 64; y += 4) for (let x = 2; x < 64; x += 4) ctx.fillRect(x, y, 1, 1)
}

// A month, most days crossed off; a faded picture above.
function calendar(ctx) {
  ctx.fillStyle = '#ece4cc'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#8a9a8a'
  ctx.fillRect(4, 3, 56, 24)
  ctx.fillStyle = '#6a7a62'
  ctx.fillRect(4, 18, 56, 9)
  ctx.fillStyle = '#5a5448'
  ctx.fillRect(4, 29, 56, 2)
  let day = 0
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 7; col++) {
      const x = 5 + col * 8
      const y = 33 + row * 6
      ctx.fillStyle = '#a49c88'
      ctx.fillRect(x, y, 6, 5)
      if (day++ < 26) {
        ctx.fillStyle = '#8a2a22'
        for (let i = 0; i < 5; i++) {
          ctx.fillRect(x + i, y + i, 1, 1)
          ctx.fillRect(x + 4 - i, y + i, 1, 1)
        }
      }
    }
  }
}
