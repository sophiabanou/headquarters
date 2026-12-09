import * as THREE from 'three'
import { createRenderer } from './core/renderer.js'
import { createControls } from './core/controls.js'
import { createFlashlight } from './core/flashlight.js'
import { createInteraction } from './core/interact.js'
import { createStartScreen } from './ui/startScreen.js'
import { createPrompt } from './ui/prompt.js'
import { createOverlay } from './ui/overlay.js'
import { getProject } from './projects.js'
import { createHub, spawn } from './world/hub.js'
import { config } from './config.js'

const renderer = createRenderer()

const scene = new THREE.Scene()
scene.background = new THREE.Color(config.fog.color)
scene.fog = new THREE.FogExp2(config.fog.color, config.fog.density)
scene.add(new THREE.AmbientLight(0xffffff, config.lights.ambient))

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 100)

const controls = createControls(camera, renderer.domElement)
controls.teleport(spawn.position, spawn.yaw)

const flashlight = createFlashlight(scene, camera)
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyF' && !e.repeat && controls.isLocked) flashlight.toggle()
})

const overlay = createOverlay()
const interaction = createInteraction(camera, controls)
const hub = createHub({ scene, controls, interaction, overlay })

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
  hub.update(dt)
  renderer.render(scene, camera)
})
