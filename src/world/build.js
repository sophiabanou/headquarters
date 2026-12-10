import * as THREE from 'three'
import { materials } from './materials.js'
import { retroMaterial } from '../core/retroMaterial.js'
import { retroTexture } from '../core/textures.js'
import { flickerLight } from './flicker.js'
import { createSurface, lumpy, PROFILES } from './tissue.js'
import { inView } from '../core/view.js'
import { config } from '../config.js'

const WALL_THICKNESS = 0.2
const FRAME = 0.06
const LEAF = 0.05
// Seconds for a door to swing fully open or shut.
const DOOR_SWING_TIME = 1.1

// How far skinned walls run past the floor and ceiling, meters.
const SKIN_OVERLAP = 0.2

const LEAK_OPACITY = 0.6
const LEAK_LENGTH = 0.8

// Wire glass: diamond wire mesh over a translucent pane, unlit so it reads as lit from behind.
let wireTexture = null
function glassMaterial(color) {
  if (!wireTexture) {
    const size = 16
    const data = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wire = (x + y) % 8 === 0 || (x - y + 16) % 8 === 0
        data.set(wire ? [40, 40, 38, 255] : [255, 255, 255, 150], (y * size + x) * 4)
      }
    }
    wireTexture = retroTexture(new THREE.DataTexture(data, size, size), { repeat: 2 })
  }
  return new THREE.MeshBasicMaterial({ color, map: wireTexture, transparent: true, depthWrite: false })
}

// Fades from the door outwards and towards the sides, like light spilling through a gap.
let rampTexture = null
function leakMaterial(color) {
  if (!rampTexture) {
    const [nu, nv] = [16, 16]
    const data = new Uint8Array(nu * nv * 4)
    for (let v = 0; v < nv; v++) {
      for (let u = 0; u < nu; u++) {
        const side = Math.sin((Math.PI * (u + 0.5)) / nu) ** 0.8
        data.set([255, 255, 255, Math.round(255 * side * (v / (nv - 1)) ** 1.6)], (v * nu + u) * 4)
      }
    }
    rampTexture = new THREE.DataTexture(data, nu, nv)
    // Smooth on purpose: it's light, not a surface, and the dither breaks it up anyway.
    rampTexture.magFilter = THREE.LinearFilter
    rampTexture.minFilter = THREE.LinearFilter
    rampTexture.needsUpdate = true
  }
  return new THREE.MeshBasicMaterial({
    color,
    map: rampTexture,
    transparent: true,
    opacity: LEAK_OPACITY,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    // The floor's vertex wobble pokes through a decal this close at grazing angles.
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -8,
  })
}

// Small engraved brass plaque. Drawn small and sampled nearest, so it stays chunky.
function signMaterial(text) {
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 28
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#8f7a48'
  ctx.fillRect(0, 0, 96, 28)
  ctx.strokeStyle = '#4a3c20'
  ctx.lineWidth = 2
  ctx.strokeRect(2, 2, 92, 24)
  ctx.fillStyle = '#4a3c20'
  for (const x of [6, 90]) ctx.fillRect(x - 1, 13, 2, 2)
  ctx.font = 'bold 15px "Courier New", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#2a2012'
  ctx.fillText(text.toUpperCase(), 48, 15)
  // Faintly self-lit so it can be read in the dark without the flashlight.
  const map = retroTexture(new THREE.CanvasTexture(canvas))
  return retroMaterial({
    map,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.35,
    // Vertex wobble snaps the plaque and its backing plate apart, so they fight at an angle.
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  })
}

// Texture coordinates from position, so one repeat is one meter and neighbouring pieces line up.
function worldUVs(geometry, offset) {
  const pos = geometry.attributes.position
  const normal = geometry.attributes.normal
  const uv = geometry.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offset.x
    const y = pos.getY(i) + offset.y
    const z = pos.getZ(i) + offset.z
    if (Math.abs(normal.getX(i)) > 0.5) uv.setXY(i, z, y)
    else if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, x, z)
    else uv.setXY(i, x, y)
  }
  uv.needsUpdate = true
}

// About one segment per meter, so vertex wobble and affine warp have vertices to work with.
const segments = (size) => Math.max(1, Math.round(size))

// Gray-box builder bound to one parent group (the hub or a room). Every solid it makes also
// gets a collision box. Coordinates are in the parent's space; the parent must be placed first.
// skin: true makes floors, ceilings and walls brain tissue. Their boxes stay as invisible colliders.
export function createBuilder({ parent, controls, interaction, audio, skin = false }) {
  const m = materials()
  const geometries = []
  const colliders = []
  const updaters = []
  const unregisters = []
  const ownMaterials = []
  const ownTextures = []
  const sounds = []
  const surfaces = []

  // Adds a mesh or group to `to` (default: the parent), optionally as a collider.
  function add(mesh, { to = parent, collide = true } = {}) {
    to.add(mesh)
    if (mesh.geometry) geometries.push(mesh.geometry)
    if (collide) {
      mesh.updateWorldMatrix(true, false)
      const box = controls.addCollider(mesh)
      if (box) colliders.push(box)
    }
    return mesh
  }

  // Axis-aligned box from min to max corner, [x, y, z].
  function box(min, max, material, options) {
    const size = new THREE.Vector3().fromArray(max).sub(new THREE.Vector3().fromArray(min))
    const center = new THREE.Vector3().fromArray(min).addScaledVector(size, 0.5)
    const geometry = new THREE.BoxGeometry(size.x, size.y, size.z, segments(size.x), segments(size.y), segments(size.z))
    worldUVs(geometry, center)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.copy(center)
    return add(mesh, options)
  }

  // Adds a tissue surface (see tissue.js) as a mesh and returns the surface, for growing things on.
  function surface(options, material) {
    const s = createSurface(options)
    add(new THREE.Mesh(s.geometry(), material), { collide: false })
    surfaces.push(s)
    return s
  }

  // Returns the tissue surface when skinned, so vessels can grow on it.
  function floor(x0, z0, x1, z1, { y = 0, material = m.floor } = {}) {
    if (!skin) return box([x0, y - 0.1, z0], [x1, y, z1], material, { collide: false })
    return surface(
      { origin: [x0, y, z1], uAxis: [1, 0, 0], vAxis: [0, 0, -1], normal: [0, 1, 0], width: x1 - x0, height: z1 - z0, profile: PROFILES.floor },
      m.membrane,
    )
  }

  function ceiling(x0, z0, x1, z1, { y, material = m.ceiling }) {
    if (!skin) return box([x0, y, z0], [x1, y + 0.1, z1], material, { collide: false })
    return surface(
      { origin: [x0, y, z0], uAxis: [1, 0, 0], vAxis: [0, 0, 1], normal: [0, -1, 0], width: x1 - x0, height: z1 - z0, profile: PROFILES.ceiling },
      m.tissueCeiling,
    )
  }

  // Fleshy rim around a doorless opening, hiding the cut edge of the tissue. Wall-local: s runs
  // along the wall, the rim sits on its centerline.
  function rim(along, line, o0, o1, top, radius) {
    const at = (s, y) => (along === 'x' ? new THREE.Vector3(s, y, line) : new THREE.Vector3(line, y, s))
    const r = radius * 1.5
    const curve = new THREE.CurvePath()
    const path = [at(o0, -0.05), at(o0, top - r), at(o0 + r * 0.3, top - r * 0.3), at(o0 + r, top), at(o1 - r, top), at(o1 - r * 0.3, top - r * 0.3), at(o1, top - r), at(o1, -0.05)]
    for (let i = 0; i < path.length - 1; i++) curve.add(new THREE.LineCurve3(path[i], path[i + 1]))
    const geometry = lumpy(new THREE.TubeGeometry(curve, 60, radius, 7), radius * 0.45, 7)
    add(new THREE.Mesh(geometry, m.tissue), { collide: false })
  }

  // Straight wall along x or z between two centerline points [x, z]. Ends reach past a and b by
  // `extend` (half the thickness by default, so corners close), or [past a, past b]. Openings: { center, width, height, sill, door, window } where
  // center is a coordinate along the wall and height is the top of the gap; `sill` leaves wall
  // below it. `door` adds a frame and leaf (see door()), `window` a frame and glass (see
  // windowFrame()). sides: which faces get
  // tissue when skinned, 1 = +x/+z, -1 = -x/-z; leave out faces nobody sees.
  function wall(a, b, { height, thickness = WALL_THICKNESS, extend = thickness / 2, openings = [], material = m.wall, sides = [1, -1] }) {
    const along = a[0] !== b[0] ? 'x' : 'z'
    const i = along === 'x' ? 0 : 1
    const line = along === 'x' ? a[1] : a[0]
    const [ea, eb] = Array.isArray(extend) ? extend : [extend, extend]
    const start = a[i] <= b[i] ? a[i] - ea : b[i] - eb
    const end = a[i] <= b[i] ? b[i] + eb : a[i] + ea
    const t = thickness / 2

    // Folds flatten toward openings, so door casings sit flush and cut edges stay thin.
    const taper = (p) => {
      const s = along === 'x' ? p.x : p.z
      let d = Infinity
      for (const o of openings) {
        const ds = Math.max(o.center - o.width / 2 - s, s - o.center - o.width / 2, 0)
        const dy = Math.max(p.y - o.height, 0)
        d = Math.min(d, Math.hypot(ds, dy))
      }
      return THREE.MathUtils.smoothstep(d, 0.12, 0.45)
    }

    const created = []
    const piece = (s, e, y0, y1) => {
      if (e - s <= 0.001 || y1 - y0 <= 0.001) return
      const solid =
        along === 'x' ? box([s, y0, line - t], [e, y1, line + t], material) : box([line - t, y0, s], [line + t, y1, e], material)
      if (!skin) return
      solid.visible = false
      // Full-height pieces run on past the floor and ceiling, so ridges spill over the joints
      // instead of meeting them in a straight crease.
      const below = y0 === 0 ? SKIN_OVERLAP : 0
      const above = y1 === height ? SKIN_OVERLAP : 0
      for (const side of sides) {
        const n = along === 'x' ? [0, 0, side] : [side, 0, 0]
        const origin = along === 'x' ? [s, y0 - below, line + side * t] : [line + side * t, y0 - below, s]
        const uAxis = along === 'x' ? [1, 0, 0] : [0, 0, 1]
        created.push(
          surface(
            { origin, uAxis, vAxis: [0, 1, 0], normal: n, width: e - s, height: y1 - y0 + below + above, profile: PROFILES.wall, taper: openings.length ? taper : null },
            m.tissue,
          ),
        )
      }
    }

    let cursor = start
    for (const o of [...openings].sort((p, q) => p.center - q.center)) {
      const o0 = o.center - o.width / 2
      const o1 = o.center + o.width / 2
      piece(cursor, o0, 0, height)
      piece(o0, o1, 0, o.sill ?? 0)
      piece(o0, o1, o.height, height)
      if (o.window) windowFrame({ along, line, center: o.center, width: o.width, sill: o.sill, top: o.height, thickness, ...o.window })
      else if (o.door) door({ along, line, center: o.center, width: o.width, height: o.height, thickness, ...o.door })
      else if (skin) rim(along, line, o0, o1, o.height, t * 1.3)
      cursor = o1
    }
    piece(cursor, end, 0, height)
    return created
  }

  // Box3 in parent space as a collider, for shapes whose own bounds are too generous.
  function collider(box3) {
    const box = controls.addCollider(box3.clone().applyMatrix4(parent.matrixWorld))
    if (box) colliders.push(box)
    return box
  }

  // Box from two corners inside a local group (door parts). Corners can be in any order.
  function piece(to, a, b, material, collide = false) {
    const size = a.map((v, i) => Math.abs(b[i] - v))
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
    mesh.position.set(...a.map((v, i) => (v + b[i]) / 2))
    return add(mesh, { to, collide })
  }

  // Places a group in a wall's local frame: x along the wall, z out of it, origin on the
  // centerline at floor height.
  function wallFrame(along, line, center) {
    const group = new THREE.Group()
    if (along === 'x') group.position.set(center, 0, line)
    else {
      group.position.set(line, 0, center)
      group.rotation.y = -Math.PI / 2
    }
    parent.add(group)
    return group
  }

  // Casing on both faces around an opening, sides standing on y0, across the top.
  function casing(group, w, y0, top, t) {
    for (const s of [1, -1]) {
      const z0 = s * t
      const z1 = s * (t + 0.03)
      piece(group, [-w - 0.1, y0, z0], [-w, top + 0.1, z1], m.trim)
      piece(group, [w, y0, z0], [w + 0.1, top + 0.1, z1], m.trim)
      piece(group, [-w, top, z0], [w, top + 0.1, z1], m.trim)
    }
  }

  // Thin parts laid on a surface. Pulled forward in depth, since vertex wobble moves them by more
  // than the few millimeters they stand proud.
  function onTop(params) {
    const material = retroMaterial({ ...params, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    ownMaterials.push(material)
    return material
  }

  // Four-pane sash window: frame, cross bars, a sill board on both faces and faint glass.
  function windowFrame({ along, line, center, width, sill, top, thickness = WALL_THICKNESS, glass = 0x5a6466 }) {
    const group = wallFrame(along, line, center)
    const t = thickness / 2
    const w = width / 2
    // Frame pieces butt rather than overlap, so no two faces share a plane.
    const z = [-t + 0.04, t - 0.04]
    const [y0, y1, mid] = [sill + FRAME, top - FRAME, (sill + top) / 2]
    piece(group, [-w, y0, z[0]], [-w + FRAME, y1, z[1]], m.trim)
    piece(group, [w - FRAME, y0, z[0]], [w, y1, z[1]], m.trim)
    piece(group, [-w, y1, z[0]], [w, top, z[1]], m.trim)
    piece(group, [-w, sill, z[0]], [w, y0, z[1]], m.trim)
    piece(group, [-0.02, y0, -0.025], [0.02, y1, 0.025], m.trim)
    for (const [a, b] of [[-w + FRAME, -0.02], [0.02, w - FRAME]]) piece(group, [a, mid - 0.02, -0.025], [b, mid + 0.02, 0.025], m.trim)
    // The sill board stands in for the casing's bottom. It sits proud of the wall under it, so
    // their tops don't share a plane.
    piece(group, [-w - 0.12, sill - 0.01, -t - 0.06], [w + 0.12, sill + 0.02, t + 0.06], m.wood)
    casing(group, w, sill, top, t)

    // Barely there: a faint cold sheen over what's outside.
    const pane = new THREE.MeshBasicMaterial({ color: glass, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width - FRAME * 2, top - sill - FRAME * 2), pane)
    mesh.position.set(0, (sill + top) / 2, 0)
    add(mesh, { to: group, collide: false })
    return group
  }

  // Panelled door with a wire-glass window, closed until E opens it.
  // swing: which side the leaf opens into (1 is +z for walls along x, -x for walls along z); the
  // other side is the front, where the casing, plaque and light under the door go.
  // Style, usually from the room behind it: paint, glass and glow colors, sign text, and
  // decorate(ctx) to add the room's own touches in the door's local frame.
  // leaf: false leaves just the frame, an open doorway. locked: it never opens. glazed: false
  // puts a third panel where the window would be.
  function door({
    along,
    line,
    center,
    width,
    height,
    thickness = WALL_THICKNESS,
    swing = 1,
    angle = 100,
    paint = 0x5c4030,
    glass = 0x56605a,
    glow = null,
    sign = null,
    decorate = null,
    leaf: hasLeaf = true,
    glazed = true,
    locked = false,
  }) {
    const group = wallFrame(along, line, center)
    const front = -swing
    const t = thickness / 2
    const w = width / 2


    // Jambs and head inside the opening, casing around it on both faces.
    piece(group, [-w, 0, -t - 0.02], [-w + FRAME, height - FRAME, t + 0.02], m.trim, true)
    piece(group, [w - FRAME, 0, -t - 0.02], [w, height - FRAME, t + 0.02], m.trim, true)
    piece(group, [-w, height - FRAME, -t - 0.02], [w, height, t + 0.02], m.trim)
    casing(group, w, 0, height, t)
    if (!hasLeaf) return

    const paintMat = retroMaterial({ color: paint, map: m.maps.grain })
    ownMaterials.push(paintMat)
    const panelMat = onTop({ color: new THREE.Color(paint).multiplyScalar(0.7), map: m.maps.grain })
    const fittingMat = onTop({ color: m.metal.color, map: m.maps.plain })

    // Leaf, built from its hinge edge: x 0..lw, y 0..lh.
    const lw = width - FRAME * 2 - 0.02
    const lh = height - FRAME - 0.02
    const hinge = new THREE.Group()
    hinge.position.set(-w + FRAME, 0, 0)
    group.add(hinge)
    const leaf = add(new THREE.Group(), { to: hinge, collide: false })
    const lt = LEAF / 2
    const [wx0, wx1, wy0, wy1] = [0.2, lw - 0.2, lh * 0.6, lh * 0.86]
    const y0 = 0.01
    if (glazed) {
      piece(leaf, [0, y0, -lt], [lw, wy0, lt], paintMat)
      piece(leaf, [0, wy1, -lt], [lw, lh, lt], paintMat)
      piece(leaf, [0, wy0, -lt], [wx0, wy1, lt], paintMat)
      piece(leaf, [wx1, wy0, -lt], [lw, wy1, lt], paintMat)
      piece(leaf, [wx0, wy0, -0.004], [wx1, wy1, 0.004], glassMaterial(glass))
    } else piece(leaf, [0, y0, -lt], [lw, lh, lt], paintMat)

    for (const s of [1, -1]) {
      const z = (d) => s * (lt + d)
      if (glazed) {
        // Window bead
        piece(leaf, [wx0 - 0.025, wy0 - 0.025, s * lt], [wx1 + 0.025, wy0, z(0.01)], panelMat)
        piece(leaf, [wx0 - 0.025, wy1, s * lt], [wx1 + 0.025, wy1 + 0.025, z(0.01)], panelMat)
        piece(leaf, [wx0 - 0.025, wy0, s * lt], [wx0, wy1, z(0.01)], panelMat)
        piece(leaf, [wx1, wy0, s * lt], [wx1 + 0.025, wy1, z(0.01)], panelMat)
      } else piece(leaf, [0.12, wy0, s * lt], [lw - 0.12, wy1, z(0.012)], panelMat)
      // Raised panels
      piece(leaf, [0.12, 0.3, s * lt], [lw - 0.12, wy0 * 0.52, z(0.012)], panelMat)
      piece(leaf, [0.12, wy0 * 0.58, s * lt], [lw - 0.12, wy0 - 0.12, z(0.012)], panelMat)
      // Kick plate
      piece(leaf, [0.03, y0 + 0.02, s * lt], [lw - 0.03, 0.22, z(0.005)], fittingMat)
      // Lever handle: rose, neck, bar pointing at the hinge
      piece(leaf, [lw - 0.11, 0.92, s * lt], [lw - 0.06, 1.08, z(0.012)], fittingMat)
      piece(leaf, [lw - 0.095, 0.99, z(0.012)], [lw - 0.075, 1.01, z(0.04)], fittingMat)
      piece(leaf, [lw - 0.22, 0.99, z(0.04)], [lw - 0.075, 1.015, z(0.055)], fittingMat)
    }
    // Hinge knuckles on the hinge edge
    for (const y of [0.22, lh - 0.36]) piece(leaf, [-0.012, y, -lt - 0.015], [0.012, y + 0.14, lt + 0.015], m.trim)

    if (sign) {
      const y = height + 0.32
      piece(group, [-0.3, y - 0.1, front * t], [0.3, y + 0.1, front * (t + 0.012)], m.trim)
      const plaqueMat = signMaterial(sign)
      ownMaterials.push(plaqueMat)
      ownTextures.push(plaqueMat.map)
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.16), plaqueMat)
      plaque.position.set(0, y, front * (t + 0.015))
      if (front < 0) plaque.rotation.y = Math.PI
      add(plaque, { to: group, collide: false })
    }

    // Light leaking under the door onto the front floor. Fades as the door opens.
    let leak = null
    if (glow != null) {
      // Starts at the leaf, so it spills out of the gap rather than floating in front of the wall.
      leak = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.3, LEAK_LENGTH), leakMaterial(glow))
      leak.rotation.set(-Math.PI / 2, front < 0 ? Math.PI : 0, 0, 'YXZ')
      leak.position.set(0, 0.01, front * (LEAF / 2 + LEAK_LENGTH / 2))
      add(leak, { to: group, collide: false })
    }

    decorate?.({
      front,
      width,
      height,
      thickness,
      m,
      add: (mesh) => add(mesh, { to: group, collide: false }),
    })

    const openAngle = -swing * THREE.MathUtils.degToRad(angle)
    let progress = 0
    let target = 0
    let collider = null

    // Only at rest: while it swings the leaf doesn't block.
    function setCollider() {
      if (collider) {
        controls.removeCollider(collider)
        colliders.splice(colliders.indexOf(collider), 1)
        collider = null
      }
      if (progress !== 0 && progress !== 1) return
      leaf.updateWorldMatrix(true, true)
      collider = controls.addCollider(leaf)
      if (collider) colliders.push(collider)
    }
    setCollider()

    // Won't swing through the player.
    const local = new THREE.Vector3()
    function blocked() {
      group.worldToLocal(local.copy(controls.position))
      const swingSide = local.z * swing > -config.player.radius
      return swingSide && local.distanceTo(hinge.position) < lw + config.player.radius + 0.05
    }

    // Handle height, so the sound comes from where the hand is.
    const soundAnchor = new THREE.Object3D()
    soundAnchor.position.set(0, 1, 0)
    group.add(soundAnchor)
    let sound = null
    audio?.onReady(() => {
      if (!group.parent) return
      sound = audio.door(soundAnchor)
      sounds.push(sound)
    })

    const entry = { mesh: leaf, label: 'Open', onInteract: toggle }
    function toggle() {
      if (blocked()) return
      target = target ? 0 : 1
      entry.label = target ? 'Close' : 'Open'
      setCollider()
      // Reversing mid-swing only travels the remaining part.
      const remaining = target ? 1 - progress : progress
      sound?.play({ duration: DOOR_SWING_TIME * remaining, latch: progress === 0, shut: target === 0 })
    }
    if (interaction && !locked) unregisters.push(interaction.register(entry))

    updaters.push((dt) => {
      if (progress === target) return
      progress = target ? Math.min(1, progress + dt / DOOR_SWING_TIME) : Math.max(0, progress - dt / DOOR_SWING_TIME)
      const eased = THREE.MathUtils.smootherstep(progress, 0, 1)
      hinge.rotation.y = openAngle * eased
      if (leak) leak.material.opacity = LEAK_OPACITY * (1 - eased)
      if (progress === target) setCollider()
    })
  }

  // Bare bulb on a cord hanging from the ceiling, with flicker. Options override config.lights.bulb
  // and (under `flicker`) config.lights.flicker. shy: stutters only while it's off screen.
  function bulb([x, y, z], { ceilingY, flicker = {}, shy = false, ...options } = {}) {
    const o = { ...config.lights.bulb, ...options }
    // Thicker than real so it doesn't drop below a pixel at the low internal resolution.
    if (ceilingY > y) box([x - 0.02, y + 0.04, z - 0.02], [x + 0.02, ceilingY, z + 0.02], m.cord, { collide: false })

    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: o.color }))
    glass.position.set(x, y, z)
    add(glass, { collide: false })

    const light = new THREE.PointLight(o.color, o.intensity, o.distance, o.decay)
    light.position.set(x, y - 0.05, z)
    parent.add(light)

    const where = new THREE.Vector3()
    const seen = shy ? () => inView(light.getWorldPosition(where)) : null
    const flick = flickerLight(light, { bulb: glass, seen, unseen: { dropouts: 1.4, depth: 0.95 }, ...flicker })
    updaters.push(flick.update)

    let hum = null
    audio?.onReady(() => {
      if (!light.parent) return
      hum = audio.hum(light)
      sounds.push(hum)
    })
    updaters.push(() => hum?.setLevel(flick.level))
    return light
  }

  function update(dt) {
    for (const fn of updaters) fn(dt)
  }

  function dispose() {
    for (const unregister of unregisters) unregister()
    for (const sound of sounds) sound.dispose()
    for (const box of colliders) controls.removeCollider(box)
    for (const geometry of geometries) geometry.dispose()
    for (const material of ownMaterials) material.dispose()
    for (const texture of ownTextures) texture.dispose()
    parent.traverse((o) => {
      if (o.isMesh && o.material.isMeshBasicMaterial) o.material.dispose()
    })
    parent.removeFromParent()
  }

  return {
    m,
    add,
    box,
    floor,
    ceiling,
    wall,
    door,
    windowFrame,
    bulb,
    collider,
    // Every tissue surface made so far.
    surfaces,
    // Runs fn(dt) each frame with the rest of this builder's animation.
    tick: (fn) => updaters.push(fn),
    update,
    dispose,
  }
}
