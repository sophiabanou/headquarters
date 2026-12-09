import * as THREE from 'three'
import { createRenderer } from './core/renderer.js'
import { retroMaterial } from './core/retroMaterial.js'
import { retroTexture } from './core/textures.js'
import { config } from './config.js'

// Placeholder scene: confirms Vite + Three.js build and deploy work.
const renderer = createRenderer()

const scene = new THREE.Scene()
scene.background = new THREE.Color(config.fog.color)
scene.fog = new THREE.FogExp2(config.fog.color, config.fog.density)

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 100)
camera.position.set(0, 1.6, 4)

scene.add(new THREE.AmbientLight(0xffffff, 0.3))
const bulb = new THREE.PointLight(0xffd9a0, 4, 10)
bulb.position.set(0, 3, 0)
scene.add(bulb)

// Placeholder 2x2 checker until real textures arrive (Phase 8).
function checker(repeat) {
  const data = new Uint8Array([255, 255, 255, 255, 170, 170, 170, 255, 170, 170, 170, 255, 255, 255, 255, 255])
  return retroTexture(new THREE.DataTexture(data, 2, 2), { repeat })
}

// Subdivided so the affine warp stays readable.
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40, 20, 20),
  retroMaterial({ color: 0x4a463c, map: checker(20) }),
)
floor.rotation.x = -Math.PI / 2
scene.add(floor)

const box = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  retroMaterial({ color: 0x7a3b2e, map: checker(2) }),
)
box.position.y = 0.5
scene.add(box)

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
})

if (import.meta.env.DEV) {
  import('./core/debug.js').then(({ initDebug }) => initDebug(renderer))
}

renderer.setAnimationLoop((t) => {
  box.rotation.y = t * 0.0003
  bulb.intensity = 4 + Math.sin(t * 0.02) * Math.sin(t * 0.007) * 0.6
  renderer.render(scene, camera)
})
