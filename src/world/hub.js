import * as THREE from 'three'
import { createBuilder } from './build.js'
import { cavernMesh, ceilingAt, clearance, floorAt, sites } from './cavern.js'
import { dressCavern } from './dressing.js'
import { projects } from '../projects.js'

export { spawn } from './cavern.js'

// Place modules by project id: places/<id>.js exports createPlace, and optionally `site`, the
// name of the spot it wants (see SITES in cavern.js). A place is whatever suits the tool: a
// plant in a hollow, a table out in the open. It has walls or a door only if it builds them.
const placeModules = Object.fromEntries(
  Object.entries(import.meta.glob('./places/*.js', { eager: true })).map(([path, mod]) => [
    path.slice('./places/'.length, -'.js'.length),
    mod,
  ]),
)

export function createHub({ scene, controls, interaction, overlay, audio }) {
  const root = new THREE.Group()
  scene.add(root)
  const build = createBuilder({ parent: root, controls, interaction, audio })

  const cavern = cavernMesh(build.m)
  build.add(cavern.mesh, { collide: false })
  controls.setGround(floorAt)
  controls.addBoundary(clearance)
  const dressing = dressCavern(build, cavern)

  // Sites asked for by name first, then the rest in projects.json order.
  const free = sites()
  const take = (name) => {
    const i = name ? free.findIndex((s) => s.name === name) : 0
    return i === -1 ? null : free.splice(i, 1)[0]
  }
  const wanted = projects.map((project) => ({ project, module: placeModules[project.id] }))
  for (const w of wanted) if (w.module?.site) w.site = take(w.module.site)
  for (const w of wanted) if (w.module && !w.site) w.site = take()

  const places = wanted
    .filter(({ project, module, site }) => {
      if (!module?.createPlace) console.warn(`[hub] no place module for "${project.id}" (src/world/places/${project.id}.js)`)
      else if (!site) console.warn(`[hub] no free site for "${project.id}"`)
      return module?.createPlace && site
    })
    .map(({ project, module, site }) => {
      const placeRoot = new THREE.Group()
      placeRoot.position.fromArray(site.position)
      placeRoot.rotation.y = site.yaw
      root.add(placeRoot)
      placeRoot.updateWorldMatrix(true, false)
      return module.createPlace({
        root: placeRoot,
        build: createBuilder({ parent: placeRoot, controls, interaction, audio }),
        site,
        // Local (x, z) → floor and ceiling heights relative to the place's origin.
        ground: local(placeRoot, floorAt),
        ceiling: local(placeRoot, ceilingAt),
        project,
        registerInteractable: interaction.register,
        open: (hash) => overlay.open(project, { hash }),
      })
    })

  return {
    update(dt) {
      build.update(dt)
      for (const place of places) place.update(dt)
    },
    // Unloads the whole world: places, dressing, cavern, colliders, sounds.
    dispose() {
      for (const place of places) place.dispose()
      dressing.dispose()
      build.dispose()
    },
  }
}

// Wraps a world-space height function for a place's local frame.
function local(placeRoot, fn) {
  const p = new THREE.Vector3()
  return (x, z) => {
    placeRoot.localToWorld(p.set(x, 0, z))
    return fn(p.x, p.z) - placeRoot.position.y
  }
}
