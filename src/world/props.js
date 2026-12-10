import * as THREE from 'three'
import { retroMaterial } from '../core/retroMaterial.js'

// Institutional leftovers the brain has half swallowed. Each returns a group in its own local
// space; the caller places it and adds it through the builder.

// Cast-iron radiator: x along the wall, its back at z = 0, facing +z, on short legs.
export function radiator(m, { length = 0.9, height = 0.6 } = {}) {
  const group = new THREE.Group()
  const fins = Math.round(length / 0.06)
  const add = (geometry, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, m.rust)
    mesh.position.set(x, y, z)
    group.add(mesh)
  }
  for (let i = 0; i < fins; i++) {
    add(new THREE.BoxGeometry(0.045, height, 0.11, 1, 3, 1), -length / 2 + (i + 0.5) * (length / fins), 0.12 + height / 2, 0.075)
  }
  add(new THREE.CylinderGeometry(0.02, 0.02, length, 6).rotateZ(Math.PI / 2), 0, 0.15, 0.075)
  add(new THREE.CylinderGeometry(0.02, 0.02, length, 6).rotateZ(Math.PI / 2), 0, 0.09 + height, 0.075)
  for (const x of [-length / 2 + 0.05, length / 2 - 0.05]) add(new THREE.BoxGeometry(0.04, 0.12, 0.06), x, 0.06, 0.075)
  // Feed pipe into the wall.
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6).rotateX(Math.PI / 2), length / 2 - 0.05, 0.15, -0.02)
  return group
}

// Tall steel locker with vents and a handle. Back at z = 0, door facing +z, base at y = 0.
export function locker(m, { width = 0.5, depth = 0.48, height = 1.85 } = {}) {
  const group = new THREE.Group()
  const add = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    group.add(mesh)
  }
  add(new THREE.BoxGeometry(width, height, depth, 1, 4, 1), m.rust, 0, height / 2, depth / 2)
  // Door, slightly ajar, with vents and a handle.
  const door = new THREE.Group()
  door.position.set(-width / 2 + 0.02, 0, depth + 0.01)
  door.rotation.y = -0.12
  group.add(door)
  const panel = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, height - 0.08, 0.02, 1, 4, 1), m.rust)
  panel.position.set((width - 0.04) / 2, height / 2, 0)
  door.add(panel)
  for (let i = 0; i < 4; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(width * 0.5, 0.015, 0.014), m.trim)
    vent.position.set((width - 0.04) / 2, height - 0.25 - i * 0.05, 0.017)
    door.add(vent)
  }
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.03), m.metal)
  handle.position.set(width - 0.1, height * 0.55, 0.02)
  door.add(handle)
  return group
}

// Shared by every lamp; glows a little, as if the bulb shows through it.
let fabric = null

// Floor lamp: weighted base, thin pole, a fabric shade lit from inside. Base at y = 0. Returns the
// group and where its bulb sits, for the light.
export function floorLamp(m, { height = 1.5 } = {}) {
  const group = new THREE.Group()
  const add = (geometry, material, y) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.y = y
    group.add(mesh)
  }
  add(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 10), m.metal, 0.015)
  add(new THREE.CylinderGeometry(0.012, 0.012, height - 0.2, 5), m.metal, (height - 0.2) / 2 + 0.03)
  fabric ??= retroMaterial({ color: 0x8a5a3a, emissive: 0x8a5a3a, emissiveIntensity: 0.55, side: THREE.DoubleSide })
  add(new THREE.CylinderGeometry(0.15, 0.22, 0.26, 10, 1, true), fabric, height - 0.1)
  return { group, bulb: new THREE.Vector3(0, height - 0.12, 0) }
}
