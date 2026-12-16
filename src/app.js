import * as THREE from 'three'
import { createRenderer } from './core/renderer.js'
import { createControls } from './core/controls.js'
import { createFlashlight } from './core/flashlight.js'
import { createInteraction } from './core/interact.js'
import { createAudio } from './core/audio.js'
import { setPulse, setTime, setWobble } from './core/retroMaterial.js'
import { loadSettings, saveSettings } from './core/settings.js'
import { setSteadyLights } from './world/flicker.js'
import { updateView } from './core/view.js'
import { createStartScreen } from './ui/startScreen.js'
import { createPrompt } from './ui/prompt.js'
import { createOverlay } from './ui/overlay.js'
import { createSettingsPanel } from './ui/settingsPanel.js'
import { finishLoading } from './ui/loadingScreen.js'
import { getProject } from './projects.js'
import { setCalm } from './core/motion.js'
import { createHub, spawn } from './world/hub.js'
import { createAtmosphere } from './world/atmosphere.js'
import { config } from './config.js'

const renderer = createRenderer()

const scene = new THREE.Scene()
const atmosphere = createAtmosphere(scene)

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 100)

const controls = createControls(camera, renderer.domElement)
controls.teleport(spawn.position, spawn.yaw)

const audio = createAudio(camera)
controls.onStep((strength) => audio.footstep(strength))

const flashlight = createFlashlight(scene, camera)
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyF' && !e.repeat && controls.isLocked) flashlight.toggle()
})

const overlay = createOverlay()
const interaction = createInteraction(camera, controls)
const hub = createHub({ scene, controls, interaction, overlay, audio })

// Reduced effects: no flicker, vertex wobble, head bob or heartbeat swell.
function applySettings(s) {
  controls.setSensitivity(s.sensitivity)
  audio.setVolume(s.volume)
  renderer.setEffectStrength(s.effects)
  setWobble(!s.reduced && config.retro.wobble)
  setSteadyLights(s.reduced)
  setPulse(!s.reduced)
  setCalm(s.reduced)
  controls.setHeadBob(!s.reduced)
}
const settings = loadSettings()
applySettings(settings)
const settingsPanel = createSettingsPanel(settings, (s) => {
  applySettings(s)
  saveSettings(s)
})

// Same click unlocks audio and pointer lock.
const startScreen = createStartScreen(
  () => {
    audio.start()
    controls.lock()
  },
  () => settingsPanel.show(),
)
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
overlay.onOpen(() => audio.setDucked(true))
overlay.onClose(() => {
  audio.setDucked(false)
  startScreen.show({ paused: true })
})

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
})

if (import.meta.env.DEV) {
  import('./core/debug.js').then(({ initDebug }) => initDebug(renderer, { atmosphere }))
  // Console handle for trying deep links, e.g. hq.overlay.open(hq.getProject('sprig'), { hash: '#/habits' })
  Object.assign((window.hq ??= {}), { overlay, getProject, controls, camera, scene })
}

let last = performance.now()
function frame(t) {
  // Clamped so a long stall (tab switch) doesn't teleport the player.
  const dt = Math.min((t - last) / 1000, 0.1)
  last = t
  // World is paused behind an open tool.
  if (overlay.isOpen) return
  setTime(t / 1000)
  controls.update(dt)
  interaction.update()
  updateView(camera)
  prompt.setLabel(interaction.target?.label ?? null)
  flashlight.update(dt, t / 1000)
  audio.update(interaction.nearestDistance(camera.position), t / 1000)
  hub.update(dt)
  renderer.render(scene, camera)
}
renderer.setAnimationLoop(frame)

// Nothing to draw or hear while the tab is hidden.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    renderer.setAnimationLoop(null)
    audio.setSuspended(true)
  } else {
    last = performance.now()
    renderer.setAnimationLoop(frame)
    audio.setSuspended(false)
  }
})

finishLoading()
