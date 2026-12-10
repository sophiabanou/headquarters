import './ui/fonts.css'
import { showFallback } from './ui/fallback.js'

// Three.js needs WebGL 2. Without it (or if the world fails to start), the tools are still a
// link away.
function hasWebGL2() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

if (hasWebGL2()) {
  import('./app.js').catch((error) => {
    console.error(error)
    showFallback()
  })
} else {
  showFallback()
}
