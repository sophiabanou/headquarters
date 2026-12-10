import './settingsPanel.css'
import { RANGES } from '../core/settings.js'

const SLIDERS = [
  { key: 'sensitivity', label: 'mouse sensitivity', step: 0.05 },
  { key: 'volume', label: 'volume', step: 0.05 },
  { key: 'effects', label: 'effect strength', step: 0.05 },
]

// Settings over the pause screen. Changes apply live through onChange(settings).
export function createSettingsPanel(settings, onChange) {
  const el = document.createElement('div')
  el.className = 'settings'
  el.hidden = true
  el.innerHTML = `
    <div class="settings-box">
      <div class="settings-title">settings</div>
      ${SLIDERS.map(
        ({ key, label, step }) => `
          <label class="settings-row">
            <span>${label}</span>
            <input type="range" name="${key}" min="${RANGES[key][0]}" max="${RANGES[key][1]}" step="${step}" />
          </label>`,
      ).join('')}
      <label class="settings-row settings-check">
        <span>reduced effects</span>
        <input type="checkbox" name="reduced" />
      </label>
      <div class="settings-hint">no flicker, wobble, head bob or heartbeat</div>
      <button type="button" class="settings-done">done</button>
    </div>
  `
  const inputs = Object.fromEntries([...el.querySelectorAll('input')].map((i) => [i.name, i]))
  for (const { key } of SLIDERS) inputs[key].value = settings[key]
  inputs.reduced.checked = settings.reduced

  el.addEventListener('input', (e) => {
    const { name } = e.target
    if (!(name in settings)) return
    settings[name] = name === 'reduced' ? e.target.checked : Number(e.target.value)
    onChange(settings)
  })
  // Clicks here must not reach the pause screen, which would enter the world.
  el.addEventListener('click', (e) => {
    e.stopPropagation()
    if (e.target === el || e.target.classList.contains('settings-done')) hide()
  })
  const onKey = (e) => {
    if (e.key === 'Escape') hide()
  }
  document.body.appendChild(el)

  function hide() {
    el.hidden = true
    window.removeEventListener('keydown', onKey)
  }

  return {
    show() {
      el.hidden = false
      window.addEventListener('keydown', onKey)
    },
    hide,
  }
}
