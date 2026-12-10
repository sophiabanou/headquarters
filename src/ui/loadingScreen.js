import * as THREE from 'three'

// Fades out the loading screen from index.html once the font is in, every asset queued on
// Three's default LoadingManager has arrived, and the first frames (shader compiles) are drawn.
export function finishLoading() {
  const el = document.querySelector('.loading-screen')
  if (!el) return

  const manager = THREE.DefaultLoadingManager
  let started = false
  const assets = new Promise((resolve) => {
    manager.onStart = () => (started = true)
    manager.onLoad = resolve
    // Nothing queued by now means nothing to wait for.
    setTimeout(() => !started && resolve(), 0)
  })
  const frames = new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const font = document.fonts?.load('1rem VT323').catch(() => {}) ?? Promise.resolve()

  Promise.all([assets, frames, font]).then(() => {
    el.classList.add('done')
    el.addEventListener('transitionend', () => el.remove(), { once: true })
  })
}
