import * as THREE from 'three'
import { config } from '../config.js'

const want = new THREE.Vector3()
const offset = new THREE.Vector3()

// Lives in the scene, not on the camera, so the beam can trail behind the view.
export function createFlashlight(scene, camera) {
  const c = config.flashlight
  const light = new THREE.SpotLight(
    c.color,
    c.intensity,
    c.distance,
    THREE.MathUtils.degToRad(c.angle),
    c.penumbra,
    c.decay,
  )
  light.visible = c.on
  scene.add(light, light.target)

  const dir = new THREE.Vector3()
  camera.getWorldDirection(dir)

  function update(dt, time) {
    camera.getWorldDirection(want)
    want.x += Math.sin(time * 0.6) * c.sway
    want.y += Math.sin(time * 0.43 + 1.7) * c.sway
    dir.lerp(want, 1 - Math.exp(-c.follow * dt)).normalize()

    offset.fromArray(c.offset).applyQuaternion(camera.quaternion)
    light.position.copy(camera.position).add(offset)
    light.target.position.copy(light.position).add(dir)
  }

  return {
    update,
    toggle() {
      light.visible = !light.visible
    },
  }
}
