// Dev only: main.js imports this behind import.meta.env.DEV, so it never ships.
import { config } from '../config.js'
import { setWobble, setAffine } from './retroMaterial.js'

export function initDebug(renderer, { atmosphere }) {
  let effectsOn = true
  const fps = createFpsCounter()

  window.addEventListener('keydown', (e) => {
    if (e.key === 'F1') {
      e.preventDefault()
      effectsOn = !effectsOn
      renderer.setPostEffects(effectsOn)
      setWobble(effectsOn && config.retro.wobble)
      setAffine(effectsOn && config.retro.affine)
      console.log(`[debug] effects ${effectsOn ? 'on' : 'off'}`)
    } else if (e.key === 'F3') {
      e.preventDefault()
      renderer.setDither(!renderer.ditherOn)
      console.log(`[debug] dither ${renderer.ditherOn ? 'on' : 'off'}`)
    } else if (e.key === 'F4') {
      e.preventDefault()
      config.headBob.on = !config.headBob.on
      console.log(`[debug] head bob ${config.headBob.on ? 'on' : 'off'}`)
    } else if (e.key === 'F5') {
      e.preventDefault()
      console.log(`[debug] atmosphere: ${atmosphere.cycle()}`)
    } else if (e.key === 'F2') {
      e.preventDefault()
      fps.toggle()
    }
  })
}

function createFpsCounter() {
  const el = document.createElement('div')
  el.style.cssText =
    'position:fixed;top:4px;left:4px;padding:2px 6px;font:12px monospace;color:#9f9;background:#000a;z-index:10;display:none'
  document.body.appendChild(el)

  let frames = 0
  let last = performance.now()
  let running = false

  // Counts its own rAF ticks; the render loop runs on rAF too, so the rate matches.
  function tick(now) {
    if (!running) return
    frames++
    if (now - last >= 500) {
      el.textContent = `${Math.round((frames * 1000) / (now - last))} fps`
      frames = 0
      last = now
    }
    requestAnimationFrame(tick)
  }

  return {
    toggle() {
      running = !running
      el.style.display = running ? 'block' : 'none'
      if (running) {
        frames = 0
        last = performance.now()
        requestAnimationFrame(tick)
      }
    },
  }
}
