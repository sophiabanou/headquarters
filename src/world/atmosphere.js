import * as THREE from 'three'
import { config } from '../config.js'
import { setMist } from '../core/retroMaterial.js'

// Fog, background and ambient light from a named preset in config.atmosphere.
export function createAtmosphere(scene) {
  const fog = new THREE.FogExp2(0, 0)
  const ambient = new THREE.AmbientLight()
  scene.fog = fog
  scene.background = new THREE.Color()
  scene.add(ambient)
  let name = null

  function apply(next) {
    const p = config.atmosphere.presets[next]
    if (!p) return
    name = next
    fog.color.set(p.fog)
    fog.density = p.density
    scene.background.set(p.fog)
    ambient.color.set(p.ambient)
    ambient.intensity = p.ambientIntensity
    setMist({ ...config.mist, ...p.mist })
    // The page behind the canvas shows at the edges while resizing.
    document.body.style.background = `#${fog.color.getHexString()}`
  }
  apply(config.atmosphere.preset)

  return {
    apply,
    // Dev: steps to the next preset and returns its name.
    cycle() {
      const names = Object.keys(config.atmosphere.presets)
      apply(names[(names.indexOf(name) + 1) % names.length])
      return name
    },
  }
}
