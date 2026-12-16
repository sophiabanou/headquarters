import * as THREE from 'three'
import { config } from '../config.js'

// Shared by every retro material, so toggles apply everywhere without recompiling.
const uniforms = {
  uWobble: { value: config.retro.wobble ? 1 : 0 },
  uSnapGrid: { value: new THREE.Vector2(160, 120) },
  uAffine: { value: config.retro.affine ? 1 : 0 },
  uTime: { value: 0 },
  uBeatRate: { value: config.brain.beatRate },
  // Scales every heartbeat swell; 0 holds the tissue still.
  uPulseScale: { value: 1 },
  // density, floor, height, banks
  uMist: { value: new THREE.Vector4() },
  uMistWind: { value: new THREE.Vector3() },
  // 1 / bank size, lift, reach
  uMistShape: { value: new THREE.Vector3() },
}

// Samples per view ray. Few is fine: the jitter and the dither hide the steps.
const MIST_STEPS = 8

// See config.mist.
export function setMist({ density, floor, height, banks, wind, bank, lift, reach }) {
  uniforms.uMist.value.set(density, floor, height, banks)
  uniforms.uMistWind.value.fromArray(wind)
  uniforms.uMistShape.value.set(1 / bank, lift, reach)
}

const mistPars = `
  uniform vec4 uMist;
  uniform vec3 uMistWind;
  uniform vec3 uMistShape;
  varying vec3 vMistWorld;
  float mistHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float mistNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(mistHash(i), mistHash(i + vec3(1, 0, 0)), f.x), mix(mistHash(i + vec3(0, 1, 0)), mistHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(mistHash(i + vec3(0, 0, 1)), mistHash(i + vec3(1, 0, 1)), f.x), mix(mistHash(i + vec3(0, 1, 1)), mistHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  // Mist per meter at p: thick near the floor, in drifting banks.
  float mistAt(vec3 p) {
    vec3 q = (p - uMistWind * uTime) * uMistShape.x;
    float n = mistNoise(q) * 0.65 + mistNoise(q * 2.3 + 7.1) * 0.35;
    float banks = smoothstep(0.35, 0.75, n);
    float low = exp(-max(p.y - uMist.y, 0.0) / uMist.z);
    return uMist.x * (low * (0.35 + 0.65 * banks) + uMist.w * banks);
  }`

// Plain exp2 fog plus the mist gathered between the camera and this fragment.
const mistFog = `
  #ifdef USE_FOG
    vec3 mistRay = vMistWorld - cameraPosition;
    float mistDist = length(mistRay);
    float mistStep = min(mistDist, uMistShape.z) / ${MIST_STEPS}.0;
    vec3 mistDir = mistRay / max(mistDist, 1e-4);
    // Per-pixel offset, so the samples don't show as rings.
    float mistJitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float mistTau = 0.0;
    for (int i = 0; i < ${MIST_STEPS}; i++) mistTau += mistAt(cameraPosition + mistDir * (float(i) + mistJitter) * mistStep);
    mistTau *= mistStep;
    #ifdef FOG_EXP2
      float fogTau = uFogScale * fogDensity * fogDensity * vFogDepth * vFogDepth;
    #else
      float fogTau = -uFogScale * log(1.0 - smoothstep(fogNear, fogFar, vFogDepth) + 1e-4);
    #endif
    vec3 fogTint = mix(fogColor, fogColor * uMistShape.y, mistTau / (fogTau + mistTau + 1e-4));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTint, 1.0 - exp(-fogTau - mistTau));
  #endif`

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

export function setPulse(on) {
  uniforms.uPulseScale.value = on ? 1 : 0
}

export function setAffine(on) {
  uniforms.uAffine.value = on ? 1 : 0
}

export function setSnapResolution(width, height) {
  // NDC spans 2 units, so half the cell count maps one cell per unit step.
  uniforms.uSnapGrid.value.set(width / config.retro.snapPixels / 2, height / config.retro.snapPixels / 2)
}

// `pulse`: meters the surface swells along its normals on each heartbeat; 0 for still things.
// `fogScale`: multiplies the fog's density for this material, for things meant to sit deeper in
// the murk than their distance says.
export function retroMaterial({ pulse = 0, fogScale = 1, ...params } = {}) {
  const material = new THREE.MeshLambertMaterial(params)

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uPulse: { value: pulse }, uFogScale: { value: fogScale * fogScale } })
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
        uniform float uPulseScale;
        varying float vAffineW;
        ${mistPars}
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
          transformed += objectNormal * uPulse * uPulseScale * beat(uTime * uBeatRate - dot(wp, vec3(0.04, 0.02, -0.06)));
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
        vec4 mistWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mistWorld = instanceMatrix * mistWorld;
        #endif
        vMistWorld = (modelMatrix * mistWorld).xyz;
        #ifdef USE_MAP
          vMapUv *= vAffineW;
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uFogScale;
        varying float vAffineW;
        ${mistPars}`,
      )
      .replace('#include <fog_fragment>', mistFog)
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
