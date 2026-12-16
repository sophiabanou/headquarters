import * as THREE from 'three'
import { createBuilder } from './build.js'
import { buildHouse, CEILING, spots } from './house.js'
import { dressHouse } from './intrusions.js'
import { buildOutside } from './outside.js'
import { furnishHouse } from './furniture.js'
import { projects } from '../projects.js'
import { spawn as houseSpawn } from './house.js'
import { WORLD_SCALE } from './scale.js'

export const spawn = { ...houseSpawn, position: houseSpawn.position.map((c) => c * WORLD_SCALE) }

// Place modules by project id: places/<id>.js exports createPlace, and optionally `site`, the
// name of the spot it wants (SPOTS in house.js: living-northwest, living-northeast, bedroom, study,
// kitchen). A place is whatever suits the tool: a pot in a corner, a turntable on a cabinet.
const placeModules = Object.fromEntries(
  Object.entries(import.meta.glob('./places/*.js', { eager: true })).map(([path, mod]) => [
    path.slice('./places/'.length, -'.js'.length),
    mod,
  ]),
)

export function createHub({ scene, controls, interaction, overlay, audio }) {
  const root = new THREE.Group()
  root.scale.setScalar(WORLD_SCALE)
  scene.add(root)
  root.updateMatrixWorld(true)
  const build = createBuilder({ parent: root, controls, interaction, audio })

  buildHouse(build)
  const brain = dressHouse(build)
  const outside = buildOutside(build)
  const furniture = furnishHouse(build)

  // Spots asked for by name first, then the rest in projects.json order.
  const free = spots()
  const take = (name) => {
    const i = name ? free.findIndex((s) => s.name === name) : 0
    return i === -1 ? null : free.splice(i, 1)[0]
  }
  const wanted = projects.map((project) => ({ project, module: placeModules[project.id] }))
  for (const w of wanted) {
    if (!w.module?.site) continue
    w.site = take(w.module.site)
    if (!w.site) console.warn(`[hub] "${w.project.id}" wants spot "${w.module.site}", which doesn't exist or is taken`)
  }
  for (const w of wanted) if (w.module && !w.site) w.site = take()

  const places = wanted
    .filter(({ project, module, site }) => {
      if (!module?.createPlace) console.warn(`[hub] no place module for "${project.id}" (src/world/places/${project.id}.js)`)
      else if (!site) console.warn(`[hub] no free spot for "${project.id}"`)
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
        ground: () => 0,
        ceiling: () => CEILING,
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
    // Unloads the whole world: places, house, brain, outside, colliders, sounds.
    dispose() {
      for (const place of places) place.dispose()
      brain.dispose()
      outside.dispose()
      furniture.dispose()
      build.dispose()
    },
  }
}
