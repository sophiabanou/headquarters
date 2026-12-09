import './prompt.css'

// Center crosshair dot and the "[E] label" prompt under it, only while pointer lock is on.
export function createPrompt() {
  const el = document.createElement('div')
  el.className = 'hud'
  el.hidden = true
  el.innerHTML = `
    <div class="hud-crosshair"></div>
    <div class="hud-prompt" hidden>[E] <span class="hud-label"></span></div>
  `
  const prompt = el.querySelector('.hud-prompt')
  const label = el.querySelector('.hud-label')
  document.body.appendChild(el)
  let current = null

  return {
    setVisible(visible) {
      el.hidden = !visible
    },
    // null hides the prompt. Safe to call every frame.
    setLabel(text) {
      if (text === current) return
      current = text
      prompt.hidden = text == null
      if (text != null) label.textContent = text
    },
  }
}
