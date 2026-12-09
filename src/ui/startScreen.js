import './startScreen.css'

// Shown before the first click and whenever pointer lock is lost.
export function createStartScreen(onEnter) {
  const el = document.createElement('div')
  el.className = 'start-screen'
  el.innerHTML = `
    <div class="start-title">headquarters</div>
    <div class="start-action">click to enter</div>
    <div class="start-hint">wasd walk &middot; shift faster &middot; f flashlight &middot; esc pause</div>
  `
  const action = el.querySelector('.start-action')
  el.addEventListener('click', onEnter)
  document.body.appendChild(el)

  return {
    show({ paused = false } = {}) {
      action.textContent = paused ? 'click to return' : 'click to enter'
      el.classList.toggle('paused', paused)
      el.hidden = false
    },
    hide() {
      el.hidden = true
    },
  }
}
