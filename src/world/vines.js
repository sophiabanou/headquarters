import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Vines that grow in the shader: each vertex knows when it appears, so a whole tangle is one
// draw call and unfurls smoothly as one number rises.

// Share of the 0..1 range one point takes to unfurl.
const FRONT = 0.05

// Patches a material so its geometry unfurls. Per vertex (or per instance), aGrow.x is the growth
// and aGrow.y the bloom at which it appears; aRoot is the point it grows out of. Drive it with
// material.userData.grow.set(growth, bloom).
export function growing(material) {
  const grow = { value: new THREE.Vector2(0, 1) }
  const base = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.uniforms.uGrow = grow
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aGrow;
        attribute vec3 aRoot;
        uniform vec2 uGrow;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 grown = clamp((uGrow - aGrow) / ${FRONT.toFixed(3)}, 0.0, 1.0);
        transformed = mix(aRoot, transformed, grown.x * grown.y);`,
      )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-grow`
  material.userData.grow = grow.value
  return material
}

// A vine: points along it (parent space), the way its leaves face at each (normals), when it
// starts (birth, in growth) and how much growth it takes to reach its tip (span).
// Returns the stem geometry and the spots its leaves sit on.
function vineStem({ points, normals, birth, span, radius }, rand) {
  const curve = new THREE.CatmullRomCurve3(points)
  const length = curve.getLength()
  const segments = Math.max(3, Math.round(length / 0.05))
  const radial = 4
  const g = new THREE.TubeGeometry(curve, segments, 1, radial)
  const pos = g.attributes.position
  const grow = new Float32Array(pos.count * 2)
  const root = new Float32Array(pos.count * 3)
  const c = new THREE.Vector3()
  const p = new THREE.Vector3()
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    curve.getPointAt(t, c)
    const r = radius * (1 - 0.7 * t)
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j
      p.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c)
      pos.setXYZ(k, p.x, p.y, p.z)
      grow.set([birth + span * t, -1], k * 2)
      root.set([c.x, c.y, c.z], k * 3)
    }
  }
  g.setAttribute('aGrow', new THREE.BufferAttribute(grow, 2))
  g.setAttribute('aRoot', new THREE.BufferAttribute(root, 3))
  g.deleteAttribute('uv')

  // Leaves alternate sides, larger toward the old end.
  const spots = []
  const tangent = new THREE.Vector3()
  let side = 1
  for (let s = 0.04 + rand() * 0.04; s < length; s += 0.05 + rand() * 0.05) {
    const t = s / length
    const at = curve.getPointAt(t)
    curve.getTangentAt(t, tangent)
    const n = normals[Math.min(normals.length - 1, Math.round(t * (normals.length - 1)))]
    const out = new THREE.Vector3().crossVectors(n, tangent).normalize().multiplyScalar(side)
    side = -side
    spots.push({
      position: at.addScaledVector(out, radius * 0.8).addScaledVector(n, radius * 0.5),
      // Out to the side and a little along, lifting off whatever it crawls over so it never lies flat on it.
      dir: out.clone().multiplyScalar(0.8).addScaledVector(tangent, 0.5).addScaledVector(n, 0.5).normalize(),
      normal: n,
      size: (0.07 + rand() * 0.06 + radius) * (1.15 - 0.45 * t),
      birth: birth + span * t + 0.01,
    })
  }
  return { geometry: g, spots }
}

// Leaf of unit length: base at the origin, blade along +y, face along +z, folded at the midrib.
export function leafGeometry() {
  const g = new THREE.BufferGeometry()
  // base, left, right, tip, midrib
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.42, 0.42, -0.1, 0.42, 0.42, -0.1, 0, 1, 0, 0, 0.45, 0.05], 3))
  g.setIndex([0, 2, 4, 0, 4, 1, 4, 2, 3, 4, 3, 1])
  g.computeVertexNormals()
  return g
}

// Five-petal flower, unit radius, facing +z.
function flowerGeometry() {
  const shape = new THREE.Shape()
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const r = i % 2 ? 0.4 : 1
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  return new THREE.ShapeGeometry(shape)
}

const basis = new THREE.Matrix4()
const X = new THREE.Vector3()
const Y = new THREE.Vector3()
const Z = new THREE.Vector3()

// Orients a unit shape (blade along +y, face along +z) at a spot.
export function spotMatrix(out, { position, dir, normal, size }) {
  Y.copy(dir).normalize()
  Z.copy(normal).addScaledVector(Y, -normal.dot(Y)).normalize()
  X.crossVectors(Y, Z)
  return out.makeBasis(X, Y, Z).scale(new THREE.Vector3(size, size, size)).setPosition(position)
}

// Instances `geometry` (taken over, not copied) at each spot, unfurling with the material's grow
// uniform. aGrow per spot: [birth, bloom].
export function growingInstances(geometry, material, spots, bloomOf = () => -1) {
  const g = geometry
  g.setAttribute('aRoot', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3))
  const grow = new Float32Array(spots.length * 2)
  const mesh = new THREE.InstancedMesh(g, material, spots.length)
  const m = new THREE.Matrix4()
  spots.forEach((spot, i) => {
    mesh.setMatrixAt(i, spotMatrix(m, spot))
    grow.set([spot.birth, bloomOf(spot, i)], i * 2)
  })
  g.setAttribute('aGrow', new THREE.InstancedBufferAttribute(grow, 2))
  // Colors filled in by the caller; present from the start so the shader includes them.
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(spots.length * 3).fill(1), 3)
  mesh.computeBoundingSphere()
  return mesh
}

// A tangle of vines with leaves and flowers. vines: see vineStem. Returns meshes to add and
// set({ growth, bloom }) for both 0..1. Flowers open in rank order as bloom rises; their
// colors come from setFlowerColors.
export function createVines(vines, { stem, leaf, flower, rand, flowerEvery = 9 }) {
  const built = vines.map((v) => vineStem(v, rand))
  const stems = new THREE.Mesh(mergeGeometries(built.map((b) => b.geometry)), stem)
  for (const b of built) b.geometry.dispose()

  const spots = built.flatMap((b) => b.spots)
  const leaves = growingInstances(leafGeometry(), leaf, spots)

  // Flowers on some of the leaf spots, lifted off the surface a touch.
  const blooms = spots
    .filter(() => rand() < 1 / flowerEvery)
    .map((s) => ({ ...s, position: s.position.clone().addScaledVector(s.normal, 0.05), dir: s.dir, size: 0.022 + rand() * 0.014, rank: rand() * 0.95 }))
  const flowers = growingInstances(flowerGeometry(), flower, blooms, (s) => s.rank)

  return {
    meshes: [stems, leaves, flowers],
    leaves,
    spots,
    flowers,
    set({ growth, bloom }) {
      stem.userData.grow.set(growth, 1)
      leaf.userData.grow.set(growth, 1)
      flower.userData.grow.set(growth, bloom)
    },
  }
}
