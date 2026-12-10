import * as THREE from 'three'
import { config } from '../config.js'

// Where the shader's heartbeat peaks within a beat (see beat() in retroMaterial.js).
const BEAT_HITS = [
  [0.05, 1],
  [0.22, 0.55],
]

// Every sound is synthesized: no files to load, and nothing loops audibly.
// Browsers only allow audio after a user gesture, so nothing exists until start() runs inside one.
export function createAudio(camera) {
  const a = config.audio
  let listener = null
  let ctx = null
  let ducked = false
  let volume = a.volume
  let suspended = false
  let staticGain = null
  let crackleGain = null
  let noise = null
  let reverb = null
  let lastBeat = -1
  let nextDistant = 0
  const ready = []

  function start() {
    if (listener) {
      // Safari can suspend the context again (e.g. after the tab is hidden).
      if (ctx.state !== 'running' && !suspended) ctx.resume()
      return
    }
    listener = new THREE.AudioListener()
    ctx = listener.context
    camera.add(listener)
    ctx.resume()
    listener.gain.gain.value = 0
    applyMaster(1)

    noise = { white: whiteNoise(ctx), brown: brownNoise(ctx) }
    startDrone()
    startStatic()
    reverb = createReverb()
    nextDistant = ctx.currentTime + a.distant.minGap * (0.3 + Math.random() * 0.4)
    for (const fn of ready) fn(listener)
    ready.length = 0
  }

  function applyMaster(time = a.duckTime) {
    const target = volume * (ducked ? a.duck : 1)
    listener.gain.gain.setTargetAtTime(target, ctx.currentTime, time / 3)
  }

  // Low detuned saws under a slowly breathing lowpass, plus rumble.
  function startDrone() {
    const d = a.drone
    const out = ctx.createGain()
    out.gain.value = 0
    out.gain.setTargetAtTime(d.volume, ctx.currentTime, d.fadeIn / 3)
    out.connect(listener.getInput())

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = d.cutoff
    filter.Q.value = 2
    filter.connect(out)
    lfo(0.037, d.cutoff * 0.4).connect(filter.frequency)

    for (const [type, ratio, level] of [
      ['sawtooth', 1, 0.3],
      ['sawtooth', 1.007, 0.3],
      ['sine', 0.749, 0.5],
      ['triangle', 1.498, 0.08],
    ]) {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.value = d.pitch * ratio
      const g = ctx.createGain()
      g.gain.value = level
      osc.connect(g).connect(filter)
      osc.start()
    }

    // Slow swell so it never sits perfectly still.
    const swell = ctx.createGain()
    swell.gain.value = 1
    lfo(0.061, 0.25).connect(swell.gain)
    const rumbleFilter = ctx.createBiquadFilter()
    rumbleFilter.type = 'lowpass'
    rumbleFilter.frequency.value = 220
    const rumble = loop(noise.brown)
    rumble.connect(rumbleFilter).connect(swell).connect(out)
  }

  // Radio static: band-limited noise that crackles. Level is set by update().
  function startStatic() {
    staticGain = ctx.createGain()
    staticGain.gain.value = 0
    staticGain.connect(listener.getInput())
    crackleGain = ctx.createGain()
    crackleGain.connect(staticGain)

    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 2200
    band.Q.value = 0.6
    loop(noise.white).connect(band).connect(crackleGain)
  }

  // Sine LFO with the given rate (Hz) and depth, to connect to an AudioParam.
  function lfo(rate, depth) {
    const osc = ctx.createOscillator()
    osc.frequency.value = rate
    const g = ctx.createGain()
    g.gain.value = depth
    osc.connect(g)
    osc.start()
    return g
  }

  function loop(buffer) {
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    // Random offset so two users of the same buffer don't line up.
    src.start(0, Math.random() * buffer.duration)
    return src
  }

  // Long dark tail from generated noise, for far-away sounds.
  function createReverb() {
    const seconds = 3
    const ir = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const data = ir.getChannelData(c)
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3)
    }
    const convolver = ctx.createConvolver()
    convolver.buffer = ir
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 900
    convolver.connect(tone).connect(listener.getInput())
    return convolver
  }

  // Low double thump in time with the tissue's swell. `seconds` is the same clock the shader uses.
  function heartbeat(seconds) {
    const phase = seconds * config.brain.beatRate
    const index = Math.floor(phase)
    if (index === lastBeat) return
    const first = lastBeat === -1
    lastBeat = index
    if (first) return
    const into = (phase - index) / config.brain.beatRate
    const now = ctx.currentTime
    for (const [at, strength] of BEAT_HITS) {
      const when = now + Math.max(0, at / config.brain.beatRate - into)
      const osc = ctx.createOscillator()
      osc.frequency.setValueAtTime(52, when)
      osc.frequency.exponentialRampToValueAtTime(34, when + 0.12)
      const g = envelope(when, a.heartbeat.volume * strength, 0.012, 0.13)
      osc.connect(g).connect(listener.getInput())
      osc.start(when)
      osc.stop(when + 0.5)
    }
  }

  // Now and then, something far off in the brain: a door, or a soft knock. Muffled, off to one
  // side, mostly reverb. Never close, never sudden.
  function distant() {
    const d = a.distant
    const now = ctx.currentTime
    if (now < nextDistant) return
    nextDistant = now + d.minGap + Math.random() * (d.maxGap - d.minGap)
    if (ducked) return
    const src = ctx.createBufferSource()
    src.buffer = doorBuffer(ctx, { duration: 0.6 + Math.random() * 0.8, latch: Math.random() < 0.5, shut: Math.random() < 0.7 })
    const muffle = ctx.createBiquadFilter()
    muffle.type = 'lowpass'
    muffle.frequency.value = 350 + Math.random() * 250
    const pan = ctx.createStereoPanner()
    pan.pan.value = (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.5)
    const dry = ctx.createGain()
    dry.gain.value = d.volume * 0.25
    const wet = ctx.createGain()
    wet.gain.value = d.volume
    src.connect(muffle).connect(pan)
    pan.connect(dry).connect(listener.getInput())
    pan.connect(wet).connect(reverb)
    src.start(now)
  }

  // Per frame. `nearest`: meters to the closest interactable, or Infinity. `seconds`: world clock.
  function update(nearest, seconds) {
    if (!listener) return
    heartbeat(seconds)
    distant()
    const s = a.static
    const closeness = 1 - THREE.MathUtils.smoothstep(nearest, s.near, s.far)
    const now = ctx.currentTime
    staticGain.gain.setTargetAtTime(s.volume * closeness, now, 0.15)
    // Irregular crackle: mostly steady hiss, sometimes a burst or a gap.
    const r = Math.random()
    const level = r < 0.04 ? 2.2 : r < 0.07 ? 0.15 : 0.7 + Math.random() * 0.4
    crackleGain.gain.setTargetAtTime(level, now, 0.012)
  }

  // A scuff and a dull thud. `strength` ~1 at walking speed.
  function footstep(strength = 1) {
    if (!listener || ducked) return
    const f = a.footsteps
    const now = ctx.currentTime
    const vol = f.volume * Math.min(strength, 1.4) * (0.8 + Math.random() * 0.4)

    const scuff = ctx.createBufferSource()
    scuff.buffer = noise.white
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 700 + Math.random() * 500
    const sg = envelope(now, vol * 0.6, 0.004, 0.11)
    scuff.connect(lp).connect(sg).connect(listener.getInput())
    scuff.start(now, Math.random() * (noise.white.duration - 0.3), 0.3)

    const thud = ctx.createOscillator()
    thud.frequency.setValueAtTime(90 + Math.random() * 20, now)
    thud.frequency.exponentialRampToValueAtTime(45, now + 0.08)
    const tg = envelope(now, vol, 0.003, 0.09)
    thud.connect(tg).connect(listener.getInput())
    thud.start(now)
    thud.stop(now + 0.3)
  }

  // Gain node with an attack/decay envelope starting at `now`; ramps from 0 so it never clicks.
  function envelope(now, peak, attack, decay) {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, now)
    g.gain.linearRampToValueAtTime(peak, now + attack)
    g.gain.setTargetAtTime(0, now + attack, decay / 3)
    return g
  }

  // Mains hum for a bulb, positioned at `object`. Returns { setLevel(k), dispose() }; setLevel
  // follows the light's flicker (1 = full).
  function hum(object) {
    const h = a.hum
    const sound = new THREE.PositionalAudio(listener)
    sound.setDistanceModel('linear')
    sound.setRefDistance(h.refDistance)
    sound.setMaxDistance(h.range)
    sound.setRolloffFactor(1)

    const level = ctx.createGain()
    level.gain.value = 0
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 500
    lp.connect(level)
    const detune = 1 + (Math.random() - 0.5) * 0.004
    const oscs = [
      ['sine', 1, 0.6],
      ['sawtooth', 2, 0.25],
      ['sine', 3, 0.1],
    ].map(([type, ratio, gain]) => {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.value = h.pitch * ratio * detune
      const g = ctx.createGain()
      g.gain.value = gain
      osc.connect(g).connect(lp)
      osc.start()
      return osc
    })
    sound.setNodeSource(level)
    object.add(sound)

    return {
      setLevel(k) {
        level.gain.setTargetAtTime(h.volume * k, ctx.currentTime, 0.02)
      },
      dispose() {
        for (const osc of oscs) osc.stop()
        sound.disconnect()
        sound.removeFromParent()
      },
    }
  }

  // Door sounds, positioned at `object`. play() replaces any sound still running on this door.
  function door(object) {
    const d = a.door
    const sound = new THREE.PositionalAudio(listener)
    sound.setDistanceModel('linear')
    sound.setRefDistance(d.refDistance)
    sound.setMaxDistance(d.range)
    sound.setRolloffFactor(1)
    const bus = ctx.createGain()
    bus.gain.value = d.volume
    sound.setNodeSource(bus)
    object.add(sound)
    let current = null

    return {
      // duration: seconds of swing. latch: click as it leaves the frame. shut: thud as it lands.
      play({ duration, latch, shut }) {
        const now = ctx.currentTime
        if (current) {
          current.gain.gain.setTargetAtTime(0, now, 0.01)
          current.src.stop(now + 0.05)
        }
        const src = ctx.createBufferSource()
        src.buffer = doorBuffer(ctx, { duration, latch, shut })
        const gain = ctx.createGain()
        src.connect(gain).connect(bus)
        src.start(now)
        current = { src, gain }
        src.onended = () => {
          if (current?.src === src) current = null
          gain.disconnect()
        }
      },
      dispose() {
        current?.src.stop()
        sound.disconnect()
        sound.removeFromParent()
      },
    }
  }

  return {
    start,
    update,
    footstep,
    hum,
    door,
    // Runs fn(listener) once audio exists; immediately if it already does.
    onReady(fn) {
      if (listener) fn(listener)
      else ready.push(fn)
    },
    setDucked(value) {
      ducked = value
      if (listener) applyMaster()
    },
    // Master volume, 0..1 (settings).
    setVolume(value) {
      volume = value
      if (listener) applyMaster(0.15)
    },
    // Stops all sound while the tab is hidden.
    setSuspended(value) {
      suspended = value
      if (!ctx) return
      if (value) ctx.suspend()
      else ctx.resume()
    },
  }
}

const NOISE_SECONDS = 4

// One door swing, rendered offline: latch click, hinge creak, and a thud if it shuts.
function doorBuffer(ctx, { duration, latch, shut }) {
  const sr = ctx.sampleRate
  const tail = shut ? 0.4 : 0.1
  const buffer = ctx.createBuffer(1, Math.ceil(sr * (duration + tail)), sr)
  const out = buffer.getChannelData(0)
  const write = (t, n, fn) => {
    const i0 = Math.floor(t * sr)
    for (let k = 0; k < n && i0 + k < out.length; k++) out[i0 + k] += fn(k / sr)
  }

  // Latch: two small metallic ticks.
  const click = (t, amp) =>
    write(t, sr * 0.03, (s) => amp * Math.exp(-s / 0.004) * ((Math.random() * 2 - 1) * 0.6 + Math.sin(2 * Math.PI * 2300 * s)))

  // Creak: a few short hinge squeals while the door moves fastest. Each is stick-slip, a train of
  // tiny bright "rings"; the pulse rate is the pitch. Kept high: low pulse rates sound rude.
  const start = latch ? 0.06 : 0
  const span = duration - start
  const creak = new Float32Array(out.length)
  const ring = 2200 + Math.random() * 900
  const squeals = span > 0.35 ? 2 + Math.floor(Math.random() * 2) : 1
  for (let q = 0; q < squeals; q++) {
    // Spread across the middle of the swing, where it moves fastest.
    const len = Math.min(span * 0.8, 0.12 + Math.random() * 0.22)
    const t0 = start + span * (0.15 + (0.7 * (q + Math.random() * 0.6)) / squeals) - len / 2
    const f0 = 380 + Math.random() * 320
    const glide = (Math.random() - 0.4) * 0.35
    const amp = (0.5 + Math.random() * 0.5) * 0.12
    for (let t = Math.max(start, t0); t < Math.min(duration, t0 + len); ) {
      const u = (t - t0) / len
      const env = Math.min(1, u / 0.15) * Math.min(1, (1 - u) / 0.25)
      const rate = f0 * (1 + glide * u) * (1 + 0.03 * Math.sin(t * 2 * Math.PI * 7))
      const a = amp * env * (0.85 + Math.random() * 0.3)
      const i0 = Math.floor(t * sr)
      for (let k = 0; k < sr * 0.003 && i0 + k < creak.length; k++) {
        const s = k / sr
        creak[i0 + k] += a * Math.exp(-s / 0.0006) * (Math.sin(2 * Math.PI * ring * s) + 0.5 * Math.sin(2 * Math.PI * ring * 0.55 * s))
      }
      t += 1 / rate
    }
  }
  // Highpass (one pole, ~300 Hz) so the squeal has no low body.
  const hp = Math.exp((-2 * Math.PI * 300) / sr)
  let px = 0
  let py = 0
  for (let i = 0; i < creak.length; i++) {
    py = hp * (py + creak[i] - px)
    px = creak[i]
    out[i] += py
  }

  if (latch) {
    click(0, 0.5)
    click(0.045, 0.3)
  }
  if (shut) {
    // Short wooden knock: a damped body tone and a brief burst of noise, then the latch catching.
    let lp = 0
    write(duration, sr * 0.2, (s) => {
      lp += 0.3 * ((Math.random() * 2 - 1) - lp)
      const body = Math.exp(-s / 0.035) * (Math.sin(2 * Math.PI * 95 * s) + 0.5 * Math.sin(2 * Math.PI * 210 * s))
      return 0.7 * body + 0.6 * Math.exp(-s / 0.012) * lp
    })
    click(duration + 0.02, 0.35)
  }

  let peak = 0
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]))
  if (peak > 1) for (let i = 0; i < out.length; i++) out[i] /= peak
  return buffer
}

function whiteNoise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

// Integrated noise, tilted so the last sample meets the first: loops without a pop.
function brownNoise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let v = 0
  for (let i = 0; i < data.length; i++) {
    v = (v + (Math.random() * 2 - 1) * 0.02) * 0.998
    data[i] = v
  }
  const drift = data[data.length - 1] - data[0]
  let peak = 0
  for (let i = 0; i < data.length; i++) {
    data[i] -= (drift * i) / (data.length - 1)
    peak = Math.max(peak, Math.abs(data[i]))
  }
  for (let i = 0; i < data.length; i++) data[i] /= peak
  return buffer
}
