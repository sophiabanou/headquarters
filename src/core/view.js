import * as THREE from 'three'

// What the camera can see this frame, for things that act differently when watched.
const frustum = new THREE.Frustum()
const matrix = new THREE.Matrix4()

// Once per frame, after the camera has moved.
export function updateView(camera) {
  camera.updateMatrixWorld()
  matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  frustum.setFromProjectionMatrix(matrix)
}

// On screen (walls in between still count).
export function inView(point) {
  return frustum.containsPoint(point)
}
