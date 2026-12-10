import * as THREE from 'three'
import postVert from '../shaders/post.vert?raw'
import postFrag from '../shaders/post.frag?raw'
import { setSnapResolution } from './retroMaterial.js'
import { config } from '../config.js'

export function createRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: false })
  renderer.setPixelRatio(window.devicePixelRatio)
  document.body.appendChild(renderer.domElement)

  // Half float so dark, foggy gradients don't band before the post pass.
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
  })

  const postMaterial = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: target.texture },
      uScale: { value: 1 },
      uColorLevels: { value: 256 },
      uDither: { value: 0 },
      uVignette: { value: 0 },
    },
    vertexShader: postVert,
    fragmentShader: postFrag,
    depthTest: false,
    depthWrite: false,
  })
  const postScene = new THREE.Scene()
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMaterial))
  const postCamera = new THREE.OrthographicCamera()

  const bufferSize = new THREE.Vector2()

  function resize() {
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.getDrawingBufferSize(bufferSize)

    const scale = Math.max(1, Math.round(bufferSize.y / config.render.height))
    target.setSize(Math.ceil(bufferSize.x / scale), Math.ceil(bufferSize.y / scale))
    setSnapResolution(target.width, target.height)
    postMaterial.uniforms.uScale.value = scale
  }

  resize()
  window.addEventListener('resize', resize)

  function render(scene, camera) {
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(postScene, postCamera)
  }

  let effectsOn = true
  let ditherOn = config.render.ditherOn
  let strength = 1

  // Dither off also lifts the color limit, otherwise the fog bands hard. Strength eases the
  // color limit, dither and vignette together.
  function applyPost() {
    const u = postMaterial.uniforms
    const dither = effectsOn && ditherOn
    u.uColorLevels.value = dither ? Math.round(256 + (config.render.colorLevels - 256) * strength) : 256
    u.uDither.value = dither ? config.render.dither * strength : 0
    u.uVignette.value = effectsOn ? config.render.vignette * strength : 0
  }
  applyPost()

  // Off: no color limit, dither or vignette. Resolution stays low.
  function setPostEffects(on) {
    effectsOn = on
    applyPost()
  }

  function setDither(on) {
    ditherOn = on
    applyPost()
  }

  // 0..1 (settings).
  function setEffectStrength(value) {
    strength = value
    applyPost()
  }

  return {
    render,
    setPostEffects,
    setDither,
    setEffectStrength,
    get ditherOn() {
      return ditherOn
    },
    setAnimationLoop: (fn) => renderer.setAnimationLoop(fn),
    domElement: renderer.domElement,
  }
}
