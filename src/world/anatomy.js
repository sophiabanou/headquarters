import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lumpy } from './tissue.js'

// Brain anatomy built from code: vessels, nerves, the brainstem, neurons, strands, pools.
// Builders return geometries in parent space; batch() merges them into one mesh per material.

const v3 = (a) => (a.isVector3 ? a : new THREE.Vector3().fromArray(a))

// Tube through points whose radius goes from r0 to r1.
export function taperedTube(points, r0, r1 = r0, radial = 5) {
  const curve = new THREE.CatmullRomCurve3(points.map(v3))
  const segments = Math.max(4, Math.round(curve.getLength() / 0.05))
  const g = new THREE.TubeGeometry(curve, segments, 1, radial)
  const pos = g.attributes.position
  const c = new THREE.Vector3()
  const p = new THREE.Vector3()
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, c)
    const r = r0 + (r1 - r0) * (i / segments)
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j
      p.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c)
      pos.setXYZ(k, p.x, p.y, p.z)
    }
  }
  return g
}

// Walks over a surface from `start`, heading roughly along `dir`, turning a little each step.
// snap(p) → { position, normal }: nearest point on the surface. Calls visit(point, normal, dir)
// each step; stops after `length` meters, or where the surface jumps (an edge or a gap).
export function crawl(snap, start, dir, length, step, rand, visit) {
  const p = start.clone()
  const d = dir.clone()
  const turn = new THREE.Quaternion()
  let last = null
  for (let s = 0; s < length; s += step) {
    const hit = snap(p)
    if (last && hit.position.distanceTo(last) > step * 3) return
    last = hit.position.clone()
    d.addScaledVector(hit.normal, -d.dot(hit.normal)).normalize()
    d.applyQuaternion(turn.setFromAxisAngle(hit.normal, (rand() - 0.5) * 0.55))
    if (visit(hit.position, hit.normal, d, s) === false) return
    p.copy(hit.position).addScaledVector(d, step)
  }
}

const randomTangent = (normal, rand) => {
  const t = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5)
  return t.addScaledVector(normal, -t.dot(normal)).normalize()
}

// Branching vessels crawling over any surface from each start ({ position, normal }).
export function crawlingVessels(snap, starts, { radius, rand, length = 2.2, depth = 3 }) {
  const out = []
  const branch = (from, dir, r, len, level) => {
    const points = []
    crawl(snap, from, dir, len, 0.08, rand, (position, normal, d, s) => {
      points.push(position.clone().addScaledVector(normal, r * 0.55))
      if (level < depth && s > 0.15 && rand() < 0.07) {
        const side = new THREE.Vector3().crossVectors(normal, d).multiplyScalar(rand() < 0.5 ? 1 : -1)
        branch(position, d.clone().lerp(side, 0.6 + rand() * 0.3).normalize(), r * 0.62, len * 0.55, level + 1)
      }
    })
    if (points.length >= 3) out.push(taperedTube(points, r, r * 0.4, r > 0.015 ? 5 : 3))
  }
  for (const start of starts) {
    branch(start.position, randomTangent(start.normal, rand), radius * (0.6 + rand() * 0.6), length * (0.6 + rand() * 0.8), 0)
  }
  return out
}

// A neuron in the surface: cell body half sunk at `start`, dendrites crawling out across the
// folds, one longer axon. Returns { soma, branches }.
export function crawlingNeuron(snap, start, { rand, size = 0.07 }) {
  const center = start.position.clone().addScaledVector(start.normal, size * 0.3)
  const facing = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), start.normal)
  const body = new THREE.SphereGeometry(1, 12, 9).scale(size, size, size * 0.6).applyQuaternion(facing)
  const soma = lumpy(body.translate(center.x, center.y, center.z), size * 0.2, 12)
  const branches = []
  const grow = (from, dir, r, len, level) => {
    const points = []
    crawl(snap, from, dir, len, 0.04, rand, (position, normal, d, s) => {
      points.push(position.clone().addScaledVector(normal, r * 0.6))
      if (level < 3 && s > 0.06 && rand() < 0.12) {
        const side = new THREE.Vector3().crossVectors(normal, d).multiplyScalar(rand() < 0.5 ? 1 : -1)
        grow(position, d.clone().lerp(side, 0.5).normalize(), r * 0.65, len * 0.6, level + 1)
      }
    })
    if (points.length >= 3) branches.push(taperedTube(points, r, r * 0.3, 3))
  }
  const dendrites = 6 + Math.floor(rand() * 3)
  for (let k = 0; k < dendrites; k++) {
    const dir = randomTangent(start.normal, rand)
    grow(start.position.clone().addScaledVector(dir, size * 0.8), dir, size * 0.16, 0.3 + rand() * 0.35, 0)
  }
  const axon = randomTangent(start.normal, rand)
  grow(start.position.clone().addScaledVector(axon, size), axon, size * 0.2, 1.4 + rand() * 1.2, 3)
  return { soma, branches }
}

// Several fibers twisted along a path. Returns { geometries, curve }; the curve carries signals.
// twist: turns per meter.
export function nerveBundle(points, { strands = 4, spread = 0.05, radius = 0.025, twist = 0.5, rand }) {
  const curve = new THREE.CatmullRomCurve3(points.map(v3))
  const samples = Math.max(8, Math.round(curve.getLength() / 0.12))
  const frames = curve.computeFrenetFrames(samples, false)
  const length = curve.getLength()
  const geometries = []
  for (let k = 0; k < strands; k++) {
    const phase = (k / strands) * Math.PI * 2 + rand()
    const off = spread * (0.6 + rand() * 0.6)
    const pts = []
    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      const a = phase + t * length * twist * Math.PI * 2
      pts.push(
        curve
          .getPointAt(t)
          .addScaledVector(frames.normals[i], Math.cos(a) * off)
          .addScaledVector(frames.binormals[i], Math.sin(a) * off),
      )
    }
    const r = radius * (0.7 + rand() * 0.5)
    geometries.push(taperedTube(pts, r, r, 5))
  }
  return { geometries, curve }
}

// Hanging, sagging path from a to b; sag in meters at the middle.
export function sagPath(a, b, sag, count = 8) {
  const A = v3(a)
  const B = v3(b)
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count
    return A.clone().lerp(B, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0))
  })
}

// Thin web strand between two points, sagging a little.
export function strand(a, b, rand) {
  return taperedTube(sagPath(a, b, 0.04 + rand() * 0.12, 10), 0.011, 0.008, 3)
}

let fluidMaterial = null
// Glossy pool of fluid on the floor, catching the flashlight. Returns a mesh.
export function pool(at, radius, rand) {
  fluidMaterial ??= new THREE.MeshPhongMaterial({
    color: 0x2e2226,
    specular: 0xa89a98,
    shininess: 90,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  })
  const shape = new THREE.Shape()
  const n = 22
  const seed = rand() * 10
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    const r = radius * (0.75 + 0.25 * Math.sin(a * 3 + seed) + 0.12 * Math.sin(a * 7 + seed * 2))
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), fluidMaterial)
  mesh.position.copy(v3(at))
  return mesh
}

// Soft points of light travelling along curves, now and then. Returns { group, update(dt) }.
export function signals(curves, { count = 6, speed = 1.4, color = 0xc8dcff, rand }) {
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  const geometry = new THREE.SphereGeometry(0.03, 6, 4)
  const lengths = curves.map((c) => c.getLength())
  const items = Array.from({ length: count }, () => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.visible = false
    group.add(mesh)
    return { mesh, curve: 0, t: 0, wait: rand() * 6 }
  })
  return {
    group,
    update(dt) {
      for (const s of items) {
        if (s.wait > 0) {
          s.wait -= dt
          if (s.wait <= 0) {
            s.curve = Math.floor(rand() * curves.length)
            s.t = 0
            s.mesh.visible = true
          }
          continue
        }
        s.t += (dt * speed) / lengths[s.curve]
        if (s.t >= 1) {
          s.mesh.visible = false
          s.wait = 2 + rand() * 7
          continue
        }
        curves[s.curve].getPointAt(s.t, s.mesh.position)
        s.mesh.scale.setScalar(0.4 + Math.sin(s.t * Math.PI) * 0.8)
      }
    },
    dispose() {
      material.dispose()
      geometry.dispose()
    },
  }
}

// Merges geometries per material into single meshes and adds them through the builder.
// entries: [[material, geometries], ...]
export function batch(build, entries, options = {}) {
  for (const [material, list] of entries) {
    if (!list.length) continue
    // mergeGeometries needs matching attributes and indexing; group by both.
    const groups = new Map()
    for (const g of list) {
      const key = `${!!g.index}|${Object.keys(g.attributes).sort().join(',')}`
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(g)
    }
    for (const group of groups.values()) {
      const merged = mergeGeometries(group)
      for (const g of group) g.dispose()
      build.add(new THREE.Mesh(merged, material), { collide: false, ...options })
    }
  }
}
