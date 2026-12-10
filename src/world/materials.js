import * as THREE from 'three'
import { retroMaterial } from '../core/retroMaterial.js'
import { retroTexture } from '../core/textures.js'

// Hand-made textures, painted in code. 64 px, one repeat per meter.
const SIZE = 64

export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Tileable value noise: the lattice wraps every `period` cells, so textures repeat seamlessly.
function noiseField(seed) {
  const rand = seeded(seed)
  const lattice = new Float32Array(256 * 256).map(() => rand())
  const at = (x, y, period) => lattice[(((y % period) + period) % period) * 256 + (((x % period) + period) % period)]
  // x, y in 0..1 across the texture; `cells` lattice cells across it.
  function noise(x, y, cells) {
    const fx = x * cells
    const fy = y * cells
    const ix = Math.floor(fx)
    const iy = Math.floor(fy)
    const ux = smooth(fx - ix)
    const uy = smooth(fy - iy)
    const a = at(ix, iy, cells)
    const b = at(ix + 1, iy, cells)
    const c = at(ix, iy + 1, cells)
    const d = at(ix + 1, iy + 1, cells)
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
  }
  // Octaves of noise, 0..1.
  function fbm(x, y, cells, octaves = 4) {
    let sum = 0
    let amp = 0.5
    let norm = 0
    for (let o = 0; o < octaves; o++) {
      sum += noise(x, y, cells << o) * amp
      norm += amp
      amp *= 0.5
    }
    return sum / norm
  }
  return { noise, fbm }
}

const smooth = (t) => t * t * (3 - 2 * t)
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const clamp01 = (v) => Math.max(0, Math.min(1, v))

// paint(u, v, x, y) → [r, g, b] 0..255, u/v in 0..1.
function texture(paint) {
  const data = new Uint8Array(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [r, g, b] = paint(x / SIZE, y / SIZE, x, y)
      data.set([r, g, b, 255].map((c) => Math.max(0, Math.min(255, Math.round(c)))), (y * SIZE + x) * 4)
    }
  }
  return retroTexture(new THREE.DataTexture(data, SIZE, SIZE))
}

function paintTextures() {
  const n = noiseField(1)
  const n2 = noiseField(2)
  const rand = seeded(3)
  const speck = () => rand()

  // Concrete: mottled gray, pits, damp blotches.
  const concrete = texture((u, v) => {
    const base = 0.55 + (n.fbm(u, v, 4) - 0.5) * 0.5
    const damp = smooth(clamp01((n2.fbm(u, v, 2) - 0.55) * 4)) * 0.25
    const pit = speck() < 0.035 ? 0.7 : 1
    const k = (base - damp) * pit
    return [190 * k, 188 * k, 178 * k]
  })

  // Floor tile: 25 cm squares, each a slightly different off-white, grime gathered at the grout.
  const tile = texture((u, v, x, y) => {
    const tx = Math.floor(x / 16)
    const ty = Math.floor(y / 16)
    const grout = x % 16 === 0 || y % 16 === 0
    const shade = 0.85 + n2.noise((tx + 0.5) / 4, (ty + 0.5) / 4, 4) * 0.2
    const grime = n.fbm(u, v, 4) * 0.35 + smooth(clamp01((n2.fbm(u, v, 2) - 0.5) * 3)) * 0.3
    const edge = Math.min(x % 16, y % 16, 15 - (x % 16), 15 - (y % 16)) < 2 ? 0.1 : 0
    const k = grout ? 0.45 : shade - grime - edge + (speck() - 0.5) * 0.05
    return mix([96, 92, 84], [212, 206, 186], clamp01(k)).map((c) => (grout ? c * 0.8 : c))
  })

  // Plaster: pale and uneven, with soft grime streaks running down (v grows up the wall).
  const plaster = texture((u, v) => {
    const base = 0.78 + (n.fbm(u, v, 8) - 0.5) * 0.16
    // Constant down each column, so it streaks and still tiles.
    const streak = (n2.noise(u, 0.37, 32) * 0.6 + n.noise(u, 0.71, 8) * 0.4) ** 2
    const run = smooth(clamp01(n.fbm(u, v, 2) * 1.6 - 0.4))
    const k = base - streak * run * 0.45
    return [200 * k, 192 * k, 168 * k]
  })

  // Wood: planks with dark seams and long grain.
  const wood = texture((u, v, x, y) => {
    const plank = Math.floor(y / 16)
    const seam = y % 16 === 0
    const grain = n.noise(u * 0.5 + plank * 0.37, v * 8, 16)
    const k = seam ? 0.35 : 0.62 + grain * 0.3 + (n2.noise((plank + 0.5) / 4, 0.5, 4) - 0.5) * 0.2
    return [150 * k, 104 * k, 68 * k]
  })

  // Rust metal: dark green-gray paint, rust eating through in blotches and runs.
  const rust = texture((u, v) => {
    const paint = [78, 86, 76].map((c) => c * (0.85 + n.fbm(u, v, 8) * 0.3))
    const eat = smooth(clamp01((n2.fbm(u, v, 4) + n.noise(u, v, 16) * 0.15 - 0.52) * 5))
    const rustColor = mix([92, 46, 24], [150, 82, 40], n.fbm(u + 0.3, v, 16))
    return mix(paint, rustColor, eat)
  })

  // Flesh: muted, damp mauve-red with darker veins. Used sparingly.
  const flesh = texture((u, v) => {
    const base = mix([92, 48, 50], [140, 86, 82], n.fbm(u, v, 4))
    const vein = 1 - smooth(clamp01(Math.abs(n2.fbm(u, v, 4, 3) - 0.5) * 18))
    const sheen = smooth(clamp01((n.noise(u, v, 8) - 0.6) * 4)) * 25
    return mix(base, [58, 22, 34], vein * 0.8).map((c) => c + sheen)
  })

  // Grey matter: mottled pinkish gray with faint capillaries. Folds come from geometry, not here.
  const capillary = (u, v, field, cells, width) => 1 - smooth(clamp01(Math.abs(field.fbm(u, v, cells, 3) - 0.5) * width))
  const tissue = texture((u, v) => {
    const base = mix([150, 114, 118], [198, 164, 164], n.fbm(u, v, 8))
    const fine = capillary(u, v, n2, 8, 60) * 0.22 + capillary(u + 0.31, v, n, 16, 50) * 0.12
    const fleck = speck() < 0.04 ? 10 : 0
    return mix(base, [128, 70, 80], fine).map((c) => c - fleck)
  })

  // Membrane: fibrous, fibers running mostly one way, darker where it's damp.
  const membrane = texture((u, v) => {
    const fiber = n.noise(u, v * 0.25 + n2.noise(u, v, 4) * 0.2, 32)
    const base = mix([112, 92, 94], [170, 146, 140], n2.fbm(u, v, 4) * 0.7 + fiber * 0.3)
    const damp = smooth(clamp01((n.fbm(u + 0.5, v, 4) - 0.55) * 5))
    return mix(base, [70, 50, 56], damp * 0.5)
  })

  // Vessel wall: dark, glossy-looking streaks along the length (u).
  const vessel = texture((u, v) => {
    const k = 0.75 + n.noise(u * 0.25, v, 16) * 0.35 + (speck() - 0.5) * 0.06
    return [255 * k * 0.9, 255 * k * 0.8, 255 * k * 0.85]
  })

  // Grayscale, for materials tinted by color.
  const gray = (paint) =>
    texture((u, v, x, y) => {
      const k = paint(u, v, x, y)
      return [k, k, k]
    })
  const grain = gray((u, v) => 205 + n.noise(u * 0.5, v * 8, 16) * 40)
  const plain = gray(() => 225 + speck() * 30)
  const soil = gray((u, v) => 150 + n.fbm(u, v, 16) * 90 + (speck() < 0.1 ? 40 : 0))
  // Woven cloth, worn in places and stained in blotches.
  const fabric = gray((u, v, x, y) => {
    const weave = (x + y) % 2 ? 12 : -12
    const stain = smooth(clamp01((n2.fbm(u + 0.2, v, 4) - 0.58) * 5)) * 70
    return 195 + weave + (n.fbm(u, v, 8) - 0.5) * 50 - stain
  })
  // Old paint or enamel: mottled, with grime gathered in patches and a few chips.
  const grime = gray((u, v) => {
    const dirt = smooth(clamp01((n2.fbm(u, v, 4) - 0.52) * 4)) * 75
    const chip = speck() < 0.02 ? -45 : 0
    return 222 + (n.fbm(u, v, 8) - 0.5) * 36 - dirt + chip
  })

  return { concrete, tile, plaster, wood, rust, flesh, tissue, membrane, vessel, grain, plain, soil, fabric, grime }
}

let cache = null
const onSurface = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }

// Shared by every room, so never disposed with one.
export function materials() {
  if (cache) return cache
  const t = paintTextures()

  cache = {
    // Grayscale maps for things tinted per use (door paint, trim).
    maps: { grain: t.grain, plain: t.plain, fabric: t.fabric, grime: t.grime },
    floor: retroMaterial({ color: 0x8a8c80, map: t.tile }),
    wall: retroMaterial({ color: 0x9a978a, map: t.plaster }),
    ceiling: retroMaterial({ color: 0x6a6a62, map: t.concrete }),
    trim: retroMaterial({ color: 0x3b3a35, map: t.plain }),
    wood: retroMaterial({ map: t.wood }),
    concrete: retroMaterial({ color: 0x9a968a, map: t.concrete }),
    rust: retroMaterial({ map: t.rust }),
    flesh: retroMaterial({ map: t.flesh }),
    // Brain. Vertex colors darken the folds; pulse is the heartbeat swell in meters.
    tissue: retroMaterial({ map: t.tissue, vertexColors: true, pulse: 0.01 }),
    tissueCeiling: retroMaterial({ color: 0xb8a8a8, map: t.tissue, vertexColors: true, pulse: 0.014 }),
    membrane: retroMaterial({ map: t.membrane, vertexColors: true, pulse: 0.003 }),
    // Vessels lie half sunk in what they crawl over; drawn over it where they thin out.
    artery: retroMaterial({ color: 0x7a2c34, map: t.vessel, pulse: 0.012, ...onSurface }),
    vein: retroMaterial({ color: 0x4a3452, map: t.vessel, pulse: 0.006, ...onSurface }),
    nerve: retroMaterial({ color: 0xc4a4a0, map: t.vessel, pulse: 0.004, ...onSurface }),
    strand: retroMaterial({ color: 0x9a8c88 }),
    root: retroMaterial({ color: 0xa89478, map: t.vessel }),
    // Double sided: the pot is open at the top and its inside shows.
    pot: retroMaterial({ color: 0x8a4c34, map: t.plain, side: THREE.DoubleSide }),
    soil: retroMaterial({ color: 0x2a1f18, map: t.soil }),
    leaf: retroMaterial({ color: 0x55703c, side: THREE.DoubleSide }),
    stem: retroMaterial({ color: 0x4a5a30 }),
    cord: retroMaterial({ color: 0x151515 }),
    metal: retroMaterial({ color: 0x7a6a48, map: t.plain }),
  }
  return cache
}
