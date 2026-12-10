import * as THREE from 'three'
import { fold, GROOVE_COLOR } from './tissue.js'
import { noise3 } from './noise.js'
import { retroMaterial } from '../core/retroMaterial.js'

// What's outside the windows: no ground, no sky, only cortex pressing in from every side and
// fading into the fog. Four walls of it around the apartment, bulging nearer and further.

// Folds a bit bigger than the patches inside, with wide grooves, so several wind across a window.
const PROFILE = { scale: 0.5, out: 0.3, in: 0.2, groove: 0.2, density: 9 }
// How far the cortex bulges toward or away from the house, meters, and the size of the bulges.
const BULGE = 1.1
const BULGE_SCALE = 4.5
// How much denser the fog is out there than inside, so it fades within a few meters.
const FOG = 2.2
// From well below the floor to well above the ceiling, so looking down or up finds only more.
const Y = [-3, 6]

// Each wall: a point on its base plane, the way it faces (toward the house), and its extent along
// the other horizontal axis. About two meters out from the outer walls (x ±4.625, z -10.125..2.625).
const WALLS = [
  { normal: [1, 0, 0], at: -6.6, span: [-12.5, 4.5] },
  { normal: [-1, 0, 0], at: 6.6, span: [-12.5, 4.5] },
  { normal: [0, 0, 1], at: -12.1, span: [-7, 7] },
  { normal: [0, 0, -1], at: 4.6, span: [-7, 7] },
]

export function buildOutside(build) {
  // Nothing outside gives light. The rooms' bulbs cast no shadows, so their light reaches it
  // through the walls, as if spilling out of the windows, flicker and all.
  const material = retroMaterial({ map: build.m.tissue.map, vertexColors: true, pulse: 0.04, fogScale: FOG })
  for (const w of WALLS) build.add(new THREE.Mesh(wallGeometry(w), material), { collide: false })
  return { dispose: () => material.dispose() }
}

function wallGeometry({ normal, at, span }) {
  const N = new THREE.Vector3(...normal)
  const alongX = normal[0] === 0
  const width = span[1] - span[0]
  const height = Y[1] - Y[0]
  const nu = Math.ceil(width * PROFILE.density)
  const nv = Math.ceil(height * PROFILE.density)
  const positions = []
  const colors = []
  const uvs = []
  const p = new THREE.Vector3()
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const s = span[0] + (i / nu) * width
      const y = Y[0] + (j / nv) * height
      p.set(alongX ? s : at, y, alongX ? at : s)
      const f = fold(p.x, p.y, p.z, PROFILE)
      const bulge = (noise3(p.x / BULGE_SCALE, p.y / BULGE_SCALE, p.z / BULGE_SCALE, 61) - 0.5) * 2 * BULGE
      // Positive bulge leans toward the house, but never closer than about a meter.
      p.addScaledVector(N, Math.min(bulge, 0.9) + f.height)
      positions.push(p.x, p.y, p.z)
      colors.push(...GROOVE_COLOR.map((c) => c + (1 - c) * f.shade))
      uvs.push(s, y)
    }
  }
  // Wound so the side facing the house is the front.
  const flip = (alongX ? N.z : -N.x) < 0
  const index = []
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i
      const b = a + 1
      const c = a + nu + 1
      const d = c + 1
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
