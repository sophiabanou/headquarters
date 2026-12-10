import './fallback.css'
import { projects } from '../projects.js'

// Shown instead of the world when it can't run: a short note and plain links to every tool.
export function showFallback() {
  document.querySelector('.loading-screen')?.remove()
  const el = document.createElement('div')
  el.className = 'fallback'
  el.innerHTML = `
    <div class="fallback-title">headquarters</div>
    <p class="fallback-note">this place needs webgl, and it isn't available here.<br />the tools still work on their own:</p>
    <ul class="fallback-links"></ul>
  `
  const list = el.querySelector('.fallback-links')
  for (const project of projects) {
    const item = document.createElement('li')
    const link = document.createElement('a')
    link.href = project.url
    link.textContent = project.name
    item.append(link)
    if (project.description) item.append(` · ${project.description}`)
    list.append(item)
  }
  document.body.appendChild(el)
}
