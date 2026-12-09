import * as THREE from 'three'
import { createRenderer } from './core/renderer.js'
import { retroMaterial } from './core/retroMaterial.js'
import { retroTexture } from './core/textures.js'
import { createControls } from './core/controls.js'
import { createFlashlight } from './core/flashlight.js'
import { createInteraction } from './core/interact.js'
import { createStartScreen } from './ui/startScreen.js'
import { createPrompt } from './ui/prompt.js'
import { createOverlay } from './ui/overlay.js'
import { getProject } from './projects.js'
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

const controls = createControls(camera, renderer.domElement)
controls.addCollider(box)
// Invisible walls at the floor's edge.
for (const [x0, z0, x1, z1] of [[-21, -21, 21, -20], [-21, 20, 21, 21], [-21, -20, -20, 20], [20, -20, 21, 20]]) {
  controls.addCollider(new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 3, z1)))
}

const flashlight = createFlashlight(scene, camera)
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyF' && !e.repeat && controls.isLocked) flashlight.toggle()
})

const overlay = createOverlay()
const interaction = createInteraction(camera, controls)
// Placeholder until the Sprig room (Phase 5).
const sprig = getProject('sprig')
interaction.register({ mesh: box, label: sprig.name, onInteract: () => overlay.open(sprig) })

const startScreen = createStartScreen(() => controls.lock())
const prompt = createPrompt()
controls.onLock(() => {
  startScreen.hide()
  prompt.setVisible(true)
})
controls.onUnlock(() => {
  prompt.setVisible(false)
  // Opening a tool drops the lock; the overlay replaces the pause screen.
  if (!overlay.isOpen) startScreen.show({ paused: true })
})
overlay.onClose(() => startScreen.show({ paused: true }))

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
})

if (import.meta.env.DEV) {
  import('./core/debug.js').then(({ initDebug }) => initDebug(renderer))
  // Console handle for trying deep links, e.g. hq.overlay.open(hq.getProject('sprig'), { hash: '#/habits' })
  window.hq = { overlay, getProject }
}

let last = performance.now()
renderer.setAnimationLoop((t) => {
  // Clamped so a long stall (tab switch) doesn't teleport the player.
  const dt = Math.min((t - last) / 1000, 0.1)
  last = t
  // World is paused behind an open tool.
  if (overlay.isOpen) return
  controls.update(dt)
  interaction.update()
  prompt.setLabel(interaction.target?.label ?? null)
  flashlight.update(dt, t / 1000)
  bulb.intensity = 4 + Math.sin(t * 0.02) * Math.sin(t * 0.007) * 0.6
  renderer.render(scene, camera)
})
