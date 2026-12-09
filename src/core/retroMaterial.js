import * as THREE from 'three'
import { config } from '../config.js'

// Shared by every retro material, so toggles apply everywhere without recompiling.
const uniforms = {
  uWobble: { value: config.retro.wobble ? 1 : 0 },
  uSnapGrid: { value: new THREE.Vector2(160, 120) },
  uAffine: { value: config.retro.affine ? 1 : 0 },
  uTime: { value: 0 },
  uBeatRate: { value: config.brain.beatRate },
}

// Seconds; drives the heartbeat pulse.
export function setTime(seconds) {
  uniforms.uTime.value = seconds
}

// Heartbeat envelope, 0..1: a strong beat, then a softer one. `phase` in beats.
export function beat(phase) {
  const p = phase - Math.floor(phase)
  return Math.exp(-((p - 0.05) ** 2) / 0.003) + 0.55 * Math.exp(-((p - 0.22) ** 2) / 0.004)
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

// `pulse`: meters the surface swells along its normals on each heartbeat; 0 for still things.
export function retroMaterial({ pulse = 0, ...params } = {}) {
  const material = new THREE.MeshLambertMaterial(params)

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uPulse: { value: pulse } })
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWobble;
        uniform vec2 uSnapGrid;
        uniform float uAffine;
        uniform float uTime;
        uniform float uBeatRate;
        uniform float uPulse;
        varying float vAffineW;
        float beat(float phase) {
          float p = fract(phase);
          return exp(-pow(p - 0.05, 2.0) / 0.003) + 0.55 * exp(-pow(p - 0.22, 2.0) / 0.004);
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // The beat travels through the tissue as a slow wave.
        if (uPulse > 0.0) {
          vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
          transformed += objectNormal * uPulse * beat(uTime * uBeatRate - dot(wp, vec3(0.04, 0.02, -0.06)));
        }`,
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
  material.customProgramCacheKey = () => (pulse > 0 ? 'retro-pulse' : 'retro')

  return material
}
