import './overlay.css'

// Shows a tool in a full-screen iframe on top of the paused world.
// Emits `overlay:closed` on window (detail: { id }) so data readers can refresh.
export function createOverlay() {
  const el = document.createElement('div')
  el.className = 'overlay'
  el.hidden = true
  el.innerHTML = `
    <div class="overlay-frame">
      <div class="overlay-bar">
        <span class="overlay-title"></span>
        <a class="overlay-newtab" target="_blank" rel="noopener">open in new tab</a>
        <button class="overlay-close" type="button" aria-label="Close">[x]</button>
      </div>
      <div class="overlay-body">
        <div class="overlay-loading">loading</div>
      </div>
    </div>
  `
  const title = el.querySelector('.overlay-title')
  const newTab = el.querySelector('.overlay-newtab')
  const body = el.querySelector('.overlay-body')
  const loading = el.querySelector('.overlay-loading')
  document.body.appendChild(el)

  const openListeners = []
  let iframe = null
  let current = null

  // `hash` deep links into the tool, e.g. '#/habits'.
  function open(project, { hash } = {}) {
    if (current) close()
    const url = new URL(project.url)
    if (hash) url.hash = hash
    current = project

    title.textContent = project.name
    loading.textContent = 'loading'
    newTab.href = url.href
    // A fresh iframe per open: always lands on the requested route and adds no history entries to HQ.
    iframe = document.createElement('iframe')
    iframe.className = 'overlay-iframe'
    iframe.title = project.name
    iframe.src = url.href
    iframe.addEventListener('load', onIframeLoad)
    body.appendChild(iframe)

    el.hidden = false
    document.exitPointerLock?.()
    iframe.focus()
    for (const fn of openListeners) fn(project)
  }

  function close() {
    if (!current) return
    const { id } = current
    iframe.remove()
    iframe = null
    current = null
    el.hidden = true
    el.classList.remove('loaded')
    window.focus()
    window.dispatchEvent(new CustomEvent('overlay:closed', { detail: { id } }))
  }

  // Same origin, so Esc can be caught inside the tool too. Re-attached on every full page load.
  function onIframeLoad() {
    try {
      const win = iframe.contentWindow
      // An empty page means the tool isn't being served (in dev: its server isn't running).
      if (!win.document.body?.hasChildNodes()) {
        loading.textContent = `can't reach ${current.name}`
        return
      }
      el.classList.add('loaded')
      win.focus()
      win.addEventListener('keydown', (e) => {
        // Leave Esc to the tool when it used it (cleared a field, closed a dialog).
        if (e.key !== 'Escape' || e.defaultPrevented || win.document.querySelector('dialog[open]')) return
        close()
      })
    } catch {
      el.classList.add('loaded')
      // Cross-origin tool: only the close button and Esc outside the iframe work.
    }
  }

  // Follow navigation inside the tool, so the new tab opens where you are.
  newTab.addEventListener('click', () => {
    try {
      newTab.href = iframe.contentWindow.location.href
    } catch {
      // Keep the opening URL.
    }
  })
  el.querySelector('.overlay-close').addEventListener('click', close)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && current) close()
  })

  return {
    open,
    close,
    get isOpen() {
      return current != null
    },
    onOpen: (fn) => openListeners.push(fn),
    onClose: (fn) => window.addEventListener('overlay:closed', (e) => fn(e.detail)),
  }
}
