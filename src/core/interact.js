import * as THREE from 'three'
import { config } from '../config.js'

const CENTER = new THREE.Vector2(0, 0)
const scratch = new THREE.Vector3()

// Things the player can use, which one is under the crosshair, and E / left click to use it.
export function createInteraction(camera, controls) {
  const raycaster = new THREE.Raycaster()
  // Root mesh/group → entry. A hit on a child walks up to its registered root.
  const entries = new Map()
  let roots = []
  let maxRange = 0
  let target = null

  function refresh() {
    roots = [...entries.keys()]
    maxRange = Math.max(0, ...[...entries.values()].map((e) => e.range))
    if (target && !entries.has(target.mesh)) target = null
  }

  // Returns an unregister function.
  function register({ mesh, label, range = config.interact.range, onInteract }) {
    const entry = { mesh, label, range, onInteract }
    entries.set(mesh, entry)
    refresh()
    return () => {
      if (entries.get(mesh) !== entry) return
      entries.delete(mesh)
      refresh()
    }
  }

  function findEntry(object) {
    for (let o = object; o; o = o.parent) {
      const entry = entries.get(o)
      if (entry) return entry
    }
    return null
  }

  // Every frame; only registered meshes are tested, so it stays cheap.
  function update() {
    target = null
    if (!controls.isLocked || roots.length === 0) return

    // Controls just moved the camera; render hasn't refreshed its matrix yet.
    camera.updateMatrixWorld()
    raycaster.setFromCamera(CENTER, camera)
    raycaster.far = maxRange
    // Nearest hit only, so one interactable can't be targeted through another.
    const hit = raycaster.intersectObjects(roots, true)[0]
    const entry = hit && findEntry(hit.object)
    if (entry && hit.distance <= entry.range) target = entry
  }

  // Distance from `point` to the closest interactable's origin, or Infinity if there are none.
  function nearestDistance(point) {
    let best = Infinity
    for (const mesh of roots) best = Math.min(best, mesh.getWorldPosition(scratch).distanceTo(point))
    return best
  }

  function fire() {
    if (controls.isLocked && target) target.onInteract?.(target)
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyE' && !e.repeat) fire()
  })
  // The click that starts pointer lock lands before the lock, so it never fires anything.
  window.addEventListener('mousedown', (e) => {
    if (e.button === 0) fire()
  })

  return {
    register,
    update,
    nearestDistance,
    get target() {
      return target
    },
  }
}
