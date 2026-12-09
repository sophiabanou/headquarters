import * as THREE from 'three'
import { seeded } from '../materials.js'

const WIDTH = 4
const DEPTH = 4
const HEIGHT = 2.4

const UP = new THREE.Vector3(0, 1, 0)
const FACE = new THREE.Vector3(0, 0, 1)

// A creeping stem along points, with leaves facing `normal` (out of the wall, or up off the floor).
function vine(add, points, normal, material, leafMaterial, rand) {
  const curve = new THREE.CatmullRomCurve3(points)
  add(new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 6, 0.01, 3), material))
  const count = Math.max(2, Math.round(curve.getLength() / 0.09))
  const base = new THREE.Quaternion().setFromUnitVectors(FACE, normal)
  const spin = new THREE.Quaternion()
  for (let i = 1; i <= count; i++) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.075).translate(0, 0.0375, 0), leafMaterial)
    leaf.position.copy(curve.getPointAt(i / (count + 0.5)))
    spin.setFromAxisAngle(normal, rand() * Math.PI * 2)
    leaf.quaternion.copy(base).premultiply(spin)
    leaf.rotateX(-0.3 - rand() * 0.5)
    leaf.scale.setScalar(0.7 + rand() * 0.6)
    add(leaf)
  }
}

// Its door in the hub: old greenhouse green, lit green from within, and the plant already
// getting out, under the door and up the frame.
export const door = {
  paint: 0x3b5a44,
  glass: 0x9fd88a,
  glow: 0x7fd06a,
  decorate({ add, front, width, height, thickness, m }) {
    const rand = seeded(11)
    const f = front
    const z = f * (thickness / 2 + 0.045)
    const w = width / 2
    const h = height
    const v = (x, y, zz = z) => new THREE.Vector3(x, y, zz)
    const out = new THREE.Vector3(0, 0, f)
    const grow = (points, normal) => vine(add, points, normal, m.stem, m.leaf, rand)

    // Out from under the door, across the floor.
    grow([v(0.15, 0.01, f * 0.02), v(0.3, 0.01, f * 0.22), v(0.18, 0.01, f * 0.45), v(0.45, 0.01, f * 0.65), v(0.72, 0.01, f * 0.6)], UP)
    grow([v(-0.2, 0.01, f * 0.02), v(-0.34, 0.01, f * 0.24), v(-0.62, 0.01, f * 0.3)], UP)
    // Up the hinge side casing and along the head, under the plaque.
    grow([v(-w - 0.05, 0.01), v(-w - 0.09, 0.5), v(-w - 0.03, 1.1), v(-w - 0.1, 1.6), v(-w - 0.04, h + 0.05), v(-w + 0.25, h + 0.12), v(0.05, h + 0.06)], out)
    // From the top corner out onto the wall.
    grow([v(w + 0.05, h + 0.05), v(w + 0.3, h + 0.35), v(w + 0.55, h + 0.25), v(w + 0.8, h + 0.5)], out)
    // A short shoot at the latch side.
    grow([v(w + 0.04, 0.01), v(w + 0.2, 0.2), v(w + 0.12, 0.45), v(w + 0.25, 0.62)], out)
  },
}

// A small dark room: one bare bulb over a pedestal with a potted plant. The plant opens Sprig.
export function createRoom({ build, project, registerInteractable, open }) {
  const { m } = build
  const w = WIDTH / 2

  build.floor(-w - 0.2, -DEPTH - 0.2, w + 0.2, 0)
  build.ceiling(-w - 0.2, -DEPTH - 0.2, w + 0.2, 0, { y: HEIGHT })
  build.wall([-w - 0.1, 0], [-w - 0.1, -DEPTH - 0.1], { height: HEIGHT })
  build.wall([w + 0.1, 0], [w + 0.1, -DEPTH - 0.1], { height: HEIGHT })
  build.wall([-w - 0.1, -DEPTH - 0.1], [w + 0.1, -DEPTH - 0.1], { height: HEIGHT })

  const top = 0.85
  build.box([-0.25, 0, -2.85], [0.25, top, -2.35], m.concrete)
  build.bulb([0, HEIGHT - 0.45, -2.1], {
    ceilingY: HEIGHT,
    intensity: 2.5,
    distance: 4.5,
    flicker: { dropouts: 0.05 },
  })

  // Placeholder plant until the real one (7.5).
  const plant = new THREE.Group()
  plant.position.set(0, top, -2.6)
  build.add(plant, { collide: false })
  const part = (geometry, material, y) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.y = y
    return build.add(mesh, { to: plant, collide: false })
  }
  // Open top, so the soil sits below the rim instead of fighting the pot's lid.
  part(new THREE.CylinderGeometry(0.14, 0.1, 0.22, 8, 1, true), m.pot, 0.11)
  part(new THREE.CylinderGeometry(0.13, 0.13, 0.01, 8), m.soil, 0.185)
  part(new THREE.CylinderGeometry(0.012, 0.016, 0.32, 4), m.stem, 0.38)
  for (let i = 0; i < 6; i++) {
    const geometry = new THREE.PlaneGeometry(0.07, 0.2).translate(0, 0.1, 0)
    const leaf = part(geometry, m.leaf, 0.26 + i * 0.045)
    leaf.rotation.set(0.9 - i * 0.08, i * 2.4, 0, 'YXZ')
  }

  const unregister = registerInteractable({ mesh: plant, label: project.name, onInteract: () => open() })

  return {
    update(dt) {
      build.update(dt)
    },
    dispose() {
      unregister()
      build.dispose()
    },
  }
}
