import * as THREE from 'three'
import { retroMaterial } from '../core/retroMaterial.js'

// Odd pieces for the house: a locker, lamps, plant care. Each returns a group in its own local
// space; the caller places it and adds it through the builder.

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

// Shared by every grow lamp: the lit face under the head.
let growFace = null

// Gooseneck grow lamp: a weighted base, a thin pole and a neck arching over to a small round
// head that shines down, `reach` along +z from the pole. Base at y = 0. Returns the group, the
// materials it made for the caller to dispose, and where its light sits.
export function growLamp(m, { height = 1.35, reach = 0.5 } = {}) {
  const group = new THREE.Group()
  const dark = retroMaterial({ color: 0x2e2e2c, map: m.maps.plain })
  growFace ??= new THREE.MeshBasicMaterial({ color: 0xffe8c8 })
  const add = (geometry, material) => group.add(new THREE.Mesh(geometry, material))
  add(new THREE.CylinderGeometry(0.1, 0.11, 0.025, 12).translate(0, 0.0125, 0), dark)
  add(new THREE.CylinderGeometry(0.011, 0.011, height, 5).translate(0, height / 2 + 0.02, 0), dark)
  const neck = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, height, 0),
    new THREE.Vector3(0, height + 0.15, reach * 0.12),
    new THREE.Vector3(0, height + 0.2, reach * 0.5),
    new THREE.Vector3(0, height + 0.1, reach * 0.88),
    new THREE.Vector3(0, height, reach),
  ])
  add(new THREE.TubeGeometry(neck, 14, 0.009, 4), dark)
  // Head: a dome shade with the lit face set into its underside.
  const headY = height - 0.03
  add(new THREE.SphereGeometry(0.095, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(0, headY, reach), dark)
  add(new THREE.CircleGeometry(0.085, 12).rotateX(Math.PI / 2).translate(0, headY + 0.004, reach), growFace)
  return { group, materials: [dark], light: new THREE.Vector3(0, headY - 0.06, reach) }
}

// Small indoor watering can: a round body, a long thin spout out along +z, a loop handle over
// the back. Base at y = 0. Returns { group, materials }.
export function wateringCan() {
  const paint = retroMaterial({ color: 0x6f8a7c })
  const group = new THREE.Group()
  const add = (geometry) => group.add(new THREE.Mesh(geometry, paint))
  add(new THREE.CylinderGeometry(0.036, 0.04, 0.075, 10).translate(0, 0.0375, 0))
  add(new THREE.CylinderGeometry(0.03, 0.036, 0.008, 10).translate(0, 0.079, 0))
  const spout = new THREE.CylinderGeometry(0.005, 0.007, 0.12, 5).translate(0, 0.06, 0)
  spout.rotateX(0.95).translate(0, 0.015, 0.025)
  add(spout)
  add(new THREE.CylinderGeometry(0.01, 0.006, 0.014, 6).rotateX(0.95).translate(0, 0.085, 0.124))
  add(new THREE.TorusGeometry(0.03, 0.004, 4, 10, Math.PI).rotateY(Math.PI / 2).translate(0, 0.075, -0.012))
  return { group, materials: [paint] }
}

// Plant mister: a slim bottle with a trigger sprayer, nozzle toward +z. Base at y = 0.
// Returns { group, materials }.
export function plantMister() {
  const bottle = retroMaterial({ color: 0xd8d2c2 })
  const head = retroMaterial({ color: 0x3e4440 })
  const group = new THREE.Group()
  const add = (geometry, material) => group.add(new THREE.Mesh(geometry, material))
  add(new THREE.CylinderGeometry(0.022, 0.024, 0.1, 8).translate(0, 0.05, 0), bottle)
  add(new THREE.CylinderGeometry(0.01, 0.018, 0.018, 8).translate(0, 0.109, 0), bottle)
  add(new THREE.BoxGeometry(0.02, 0.022, 0.05).translate(0, 0.13, 0.01), head)
  add(new THREE.BoxGeometry(0.008, 0.03, 0.008).rotateX(-0.3).translate(0, 0.108, 0.026), head)
  return { group, materials: [bottle, head] }
}
