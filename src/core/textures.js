import * as THREE from 'three'

const loader = new THREE.TextureLoader()

// Crisp texels, no blur at distance, correct color.
export function retroTexture(texture, { repeat = 1 } = {}) {
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeat, repeat)
  // Loaders flag the update themselves once the image arrives.
  if (texture.image) texture.needsUpdate = true
  return texture
}

// Path is relative to public/, e.g. 'textures/concrete.png'.
export function loadTexture(path, options) {
  const texture = loader.load(import.meta.env.BASE_URL + path.replace(/^\//, ''))
  return retroTexture(texture, options)
}
