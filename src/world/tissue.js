import * as THREE from 'three'
import { noise3, fbm3 } from './noise.js'

// How a surface folds. scale: size of one fold (m). out/in: how far ridges bulge toward the
// viewer and grooves sink away (m). groove: groove width, 0..0.5. density: vertices per meter.
// spill: extra outward slump near the floor (m) within spillHeight of it, so walls settle onto
// it in a wavy cove instead of a straight crease.
export const PROFILES = {
  wall: { scale: 0.55, out: 0.15, in: 0.09, groove: 0.11, density: 15, spill: 0.22, spillHeight: 0.55 },
  ceiling: { scale: 0.7, out: 0.22, in: 0.07, groove: 0.1, density: 13 },
  floor: { scale: 1.1, out: 0, in: 0.055, groove: 0.2, density: 10 },
}

export const GROOVE_COLOR = [0.4, 0.24, 0.28]

// Height of the folds at p (parent space) along the surface normal, and a 0..1 shade
// (dark in the grooves). Continuous through space, so surfaces that meet line up.
export function fold(x, y, z, profile) {
  const f = 1 / profile.scale
  // Domain warp, so grooves meander instead of following the noise grid.
  const wx = x * f + (noise3(x * f * 0.5, y * f * 0.5, z * f * 0.5, 11) - 0.5) * 1.6
  const wy = y * f + (noise3(x * f * 0.5, y * f * 0.5, z * f * 0.5, 12) - 0.5) * 1.6
  const wz = z * f + (noise3(x * f * 0.5, y * f * 0.5, z * f * 0.5, 13) - 0.5) * 1.6
  // Grooves lie along the 0.5 isoline; distance from it rounds into a ridge.
  const n = fbm3(wx, wy, wz, 2, 3)
  const crest = Math.sqrt(Math.min(Math.abs(n - 0.5) / profile.groove, 1))
  const bump = (noise3(x * 9, y * 9, z * 9, 5) - 0.5) * 0.012
  const low = profile.spill ? Math.min(1, Math.max(0, 1 - y / profile.spillHeight)) : 0
  const spill = profile.spill ? profile.spill * low * low * (0.35 + 0.65 * crest) : 0
  return { height: -profile.in + (profile.in + profile.out) * crest + bump + spill, shade: crest }
}

// A rectangle of brain surface in parent space. origin: one corner. uAxis, vAxis: unit vectors
// along its sides (width, height meters). normal: which way it faces. taper(p) → 0..1 flattens
// it near things like door frames.
export function createSurface({ origin, uAxis, vAxis, normal, width, height, profile, taper = null }) {
  const o = new THREE.Vector3().fromArray(origin)
  const U = new THREE.Vector3().fromArray(uAxis)
  const V = new THREE.Vector3().fromArray(vAxis)
  const N = new THREE.Vector3().fromArray(normal)
  const p = new THREE.Vector3()

  // Point on the folded surface at (u, v) meters, plus the fold there.
  function at(u, v, out = new THREE.Vector3()) {
    p.copy(o).addScaledVector(U, u).addScaledVector(V, v)
    const f = fold(p.x, p.y, p.z, profile)
    const k = taper ? taper(p) : 1
    out.copy(p).addScaledVector(N, f.height * k)
    return { position: out, shade: 1 - (1 - f.shade) * k, height: f.height * k }
  }

  function geometry() {
    const nu = Math.max(2, Math.ceil(width * profile.density))
    const nv = Math.max(2, Math.ceil(height * profile.density))
    const positions = new Float32Array((nu + 1) * (nv + 1) * 3)
    const colors = new Float32Array(positions.length)
    const uvs = new Float32Array((nu + 1) * (nv + 1) * 2)
    const q = new THREE.Vector3()
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const k = j * (nu + 1) + i
        const u = (i / nu) * width
        const v = (j / nv) * height
        const { shade } = at(u, v, q)
        positions.set([q.x, q.y, q.z], k * 3)
        colors.set(GROOVE_COLOR.map((c) => c + (1 - c) * shade), k * 3)
        uvs.set([u, v], k * 2)
      }
    }
    // Wind so the front faces `normal`.
    const flip = new THREE.Vector3().crossVectors(U, V).dot(N) < 0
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
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }

  return { at, geometry, width, height, normal: N, uAxis: U, vAxis: V }
}

// Roughens any geometry into tissue: pushes vertices along their normals by noise and adds the
// fold-shaded vertex colors tissue materials expect. amount in meters.
export function lumpy(geometry, amount = 0.04, scale = 6) {
  const g = geometry
  g.computeVertexNormals()
  const pos = g.attributes.position
  const nor = g.attributes.normal
  // Vertices split for seams or flat faces share a position; they must move together.
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`
  const shared = new Map()
  for (let i = 0; i < pos.count; i++) {
    const k = key(i)
    let s = shared.get(k)
    if (!s) {
      s = { n: new THREE.Vector3(), noise: fbm3(pos.getX(i) * scale, pos.getY(i) * scale, pos.getZ(i) * scale, 2, 21) }
      shared.set(k, s)
    }
    s.n.x += nor.getX(i)
    s.n.y += nor.getY(i)
    s.n.z += nor.getZ(i)
  }
  const colors = new Float32Array(pos.count * 3)
  const keys = Array.from({ length: pos.count }, (_, i) => key(i))
  for (let i = 0; i < pos.count; i++) {
    const s = shared.get(keys[i])
    const n = s.n.lengthSq() > 0 ? s.n.clone().normalize() : s.n
    const d = (s.noise - 0.5) * 2 * amount
    pos.setXYZ(i, pos.getX(i) + n.x * d, pos.getY(i) + n.y * d, pos.getZ(i) + n.z * d)
    const shade = Math.min(1, Math.max(0, s.noise * 1.6 - 0.2))
    colors.set(GROOVE_COLOR.map((c) => c + (1 - c) * shade), i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}
