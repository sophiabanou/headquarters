import * as THREE from 'three'
import { config } from '../config.js'

// Shared by every retro material, so toggles apply everywhere without recompiling.
const uniforms = {
  uWobble: { value: config.retro.wobble ? 1 : 0 },
  uSnapGrid: { value: new THREE.Vector2(160, 120) },
  uAffine: { value: config.retro.affine ? 1 : 0 },
}

export function setWobble(on) {
  uniforms.uWobble.value = on ? 1 : 0
}

export function setAffine(on) {
  uniforms.uAffine.value = on ? 1 : 0
}

export function setSnapResolution(width, height) {
  // NDC spans 2 units, so half the cell count maps one cell per unit step.
  uniforms.uSnapGrid.value.set(width / config.retro.snapPixels / 2, height / config.retro.snapPixels / 2)
}

export function retroMaterial(params) {
  const material = new THREE.MeshLambertMaterial(params)

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWobble;
        uniform vec2 uSnapGrid;
        uniform float uAffine;
        varying float vAffineW;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        // PS1 wobble: snap screen-space position to a coarse grid.
        if (uWobble > 0.5 && gl_Position.w > 0.0) {
          vec2 ndc = gl_Position.xy / gl_Position.w;
          gl_Position.xy = round(ndc * uSnapGrid) / uSnapGrid * gl_Position.w;
        }
        // Affine: pre-multiply by w; the fragment divides it back out, cancelling perspective correction.
        vAffineW = uAffine > 0.5 ? gl_Position.w : 1.0;
        #ifdef USE_MAP
          vMapUv *= vAffineW;
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vAffineW;`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec2 retroMapUv = vMapUv / vAffineW;
        #endif
        ${THREE.ShaderChunk.map_fragment.replace('vMapUv', 'retroMapUv')}`,
      )
  }
  // Keeps patched and plain Lambert programs from sharing a cache entry.
  material.customProgramCacheKey = () => 'retro'

  return material
}
