import * as THREE from 'three'
import { retroMaterial } from '../core/retroMaterial.js'
import { retroTexture } from '../core/textures.js'

// Generated placeholder textures until the real ones (8.2). 16 px, one repeat per meter.
const SIZE = 16

export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// paint(x, y, rand) → brightness 0..255
function texture(seed, paint) {
  const rand = seeded(seed)
  const data = new Uint8Array(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const v = Math.max(0, Math.min(255, paint(x, y, rand)))
      data.set([v, v, v, 255], (y * SIZE + x) * 4)
    }
  }
  return retroTexture(new THREE.DataTexture(data, SIZE, SIZE))
}

let cache = null

// Shared by every room, so never disposed with one.
export function materials() {
  if (cache) return cache

  const tile = texture(1, (x, y, r) => (x % 8 === 0 || y % 8 === 0 ? 150 : 215 + r() * 30))
  const plaster = texture(2, (x, y, r) => (r() < 0.06 ? 175 : 205 + r() * 40))
  const concrete = texture(3, (x, y, r) => 185 + r() * 55)
  const wood = texture(4, (x, y, r) => 180 + ((x * 7) % 5) * 9 + r() * 18)
  const plain = texture(5, (x, y, r) => 225 + r() * 30)

  cache = {
    floor: retroMaterial({ color: 0x5b5f56, map: tile }),
    wall: retroMaterial({ color: 0x77746a, map: plaster }),
    ceiling: retroMaterial({ color: 0x4c4c46, map: concrete }),
    trim: retroMaterial({ color: 0x3b3a35, map: plain }),
    wood: retroMaterial({ color: 0x5c4030, map: wood }),
    concrete: retroMaterial({ color: 0x6a665c, map: concrete }),
    // Double sided: the pot is open at the top and its inside shows.
    pot: retroMaterial({ color: 0x8a4c34, map: plain, side: THREE.DoubleSide }),
    soil: retroMaterial({ color: 0x2a1f18, map: concrete }),
    leaf: retroMaterial({ color: 0x55703c, side: THREE.DoubleSide }),
    stem: retroMaterial({ color: 0x4a5a30 }),
    cord: retroMaterial({ color: 0x151515 }),
    metal: retroMaterial({ color: 0x7a6a48, map: plain }),
  }
  return cache
}
