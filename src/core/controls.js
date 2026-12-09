import * as THREE from 'three'
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js'
import { config } from '../config.js'

// [right, forward]
const MOVE_KEYS = {
  KeyW: [0, 1],
  KeyS: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}
const RUN_KEYS = ['ShiftLeft', 'ShiftRight']

const forward = new THREE.Vector3()
const right = new THREE.Vector3()
const wish = new THREE.Vector3()

export function createControls(camera, domElement) {
  const p = config.player
  const look = new PointerLockControls(camera, domElement)
  const pitch = THREE.MathUtils.degToRad(p.pitchLimit)
  look.minPolarAngle = Math.PI / 2 - pitch
  look.maxPolarAngle = Math.PI / 2 + pitch
  look.pointerSpeed = p.lookSensitivity

  // Feet position; the camera sits on top of it plus head bob.
  const position = new THREE.Vector3(camera.position.x, 0, camera.position.z)
  const velocity = new THREE.Vector3()
  const colliders = []
  const pressed = new Set()
  let bobPhase = 0

  window.addEventListener('keydown', (e) => {
    if (look.isLocked && (e.code in MOVE_KEYS || RUN_KEYS.includes(e.code))) pressed.add(e.code)
  })
  window.addEventListener('keyup', (e) => pressed.delete(e.code))
  window.addEventListener('blur', () => pressed.clear())
  look.addEventListener('unlock', () => pressed.clear())

  // Accepts a Box3 or an object to box. Floors and overhead things are skipped (returns null).
  // Returns the stored box, for removeCollider.
  function addCollider(objectOrBox) {
    const box = objectOrBox.isBox3 ? objectOrBox.clone() : new THREE.Box3().setFromObject(objectOrBox)
    if (box.max.y <= p.stepHeight || box.min.y >= p.height) return null
    colliders.push(box)
    return box
  }

  function removeCollider(box) {
    const i = colliders.indexOf(box)
    if (i !== -1) colliders.splice(i, 1)
  }

  // Feet position [x, y, z]; yaw in radians, 0 faces -z.
  function teleport([x, y, z], yaw = 0) {
    position.set(x, y, z)
    velocity.set(0, 0, 0)
    camera.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0, 'YXZ'))
    camera.position.set(x, y + p.eyeHeight, z)
  }

  // One axis at a time, so blocked movement on one axis still slides along the other.
  function moveAxis(axis, delta) {
    if (delta === 0) return
    position[axis] += delta
    const r = p.radius
    for (const b of colliders) {
      if (
        position.x + r <= b.min.x ||
        position.x - r >= b.max.x ||
        position.z + r <= b.min.z ||
        position.z - r >= b.max.z
      ) {
        continue
      }
      position[axis] = delta > 0 ? b.min[axis] - r : b.max[axis] + r
      velocity[axis] = 0
    }
  }

  function update(dt) {
    let ix = 0
    let iz = 0
    for (const code of pressed) {
      const dir = MOVE_KEYS[code]
      if (dir) {
        ix += dir[0]
        iz += dir[1]
      }
    }

    camera.getWorldDirection(forward)
    forward.y = 0
    forward.normalize()
    right.set(-forward.z, 0, forward.x)

    wish.set(0, 0, 0)
    if (ix || iz) {
      const running = RUN_KEYS.some((k) => pressed.has(k))
      wish
        .addScaledVector(forward, iz)
        .addScaledVector(right, ix)
        .normalize()
        .multiplyScalar(running ? p.runSpeed : p.walkSpeed)
    }
    velocity.lerp(wish, 1 - Math.exp(-p.acceleration * dt))
    if (velocity.lengthSq() < 1e-6) velocity.set(0, 0, 0)

    moveAxis('x', velocity.x * dt)
    moveAxis('z', velocity.z * dt)

    // Phase follows distance walked, so bob rate matches speed and eases out on stop.
    const speed = Math.hypot(velocity.x, velocity.z)
    bobPhase = (bobPhase + (speed * dt * Math.PI) / config.headBob.stepLength) % (Math.PI * 2)
    const weight = config.headBob.on ? Math.min(speed / p.walkSpeed, 1.5) : 0
    const bobY = -Math.abs(Math.sin(bobPhase)) * config.headBob.amount * weight
    const bobX = Math.sin(bobPhase) * config.headBob.amount * 0.5 * weight

    camera.position.copy(position).addScaledVector(right, bobX)
    camera.position.y = p.eyeHeight + bobY
  }

  function lock() {
    // Chrome rejects re-locking for ~1s after Esc; the start screen just stays up.
    domElement.requestPointerLock()?.catch?.(() => {})
  }

  return {
    update,
    lock,
    addCollider,
    removeCollider,
    teleport,
    position,
    get isLocked() {
      return look.isLocked
    },
    onLock: (fn) => look.addEventListener('lock', fn),
    onUnlock: (fn) => look.addEventListener('unlock', fn),
  }
}
