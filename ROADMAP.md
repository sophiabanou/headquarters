# Headquarters: Roadmap

Every step from scaffold to v1, in order. Tick boxes as you go. The why lives in [HANDOFF.md](HANDOFF.md).
Workflow: work on `development`. When a phase is done and checked in the browser, open a PR from `development` into `main`. Merging deploys, then check it live and move on.

---

## Phase 0: Foundation
- [x] 0.1 Decide hosting: `/headquarters/` (current) or root `sophiabanou.github.io`. Recommended: stay at `/headquarters/` for now; moving later is just a repo rename plus `base: '/'`.
- [x] 0.2 First commit (scaffold + HANDOFF + ROADMAP).
- [x] 0.3 Create the GitHub repo `sophiabanou/headquarters`, push `main`.
- [x] 0.3b Create the `development` branch from `main` and push it. Optional: protect `main` so it only changes through PRs.
- [x] 0.4 Repo settings → Pages → Source: "GitHub Actions". Re-run the workflow.
- [x] 0.5 Open `https://sophiabanou.github.io/headquarters/` and confirm the placeholder scene loads.
- [x] 0.6 Local dev with Sprig: add a `server.proxy` in `vite.config.js` sending `/sprig/` to Sprig's dev server (run Sprig on a fixed port, e.g. `5174`). Confirms same-origin localStorage and iframe in dev.
- [x] 0.7 Add a short `README.md` (what it is, `npm run dev`, how to run Sprig alongside).
- [x] 0.8 Optional: `chunkSizeWarningLimit` in Vite config to silence the Three.js bundle warning.

## Phase 1: Retro render pipeline (`src/core/renderer.js`, `src/shaders/`)
- [x] 1.1 Render the scene into a low-res `WebGLRenderTarget` (height 240, width from aspect ratio), `NearestFilter`, no antialias.
- [x] 1.2 Full-screen quad pass that draws the target to the canvas, scaled up with nearest sampling. Handle window resize.
- [x] 1.3 Post shader (`post.frag`): color quantization + 4x4 Bayer ordered dithering.
- [x] 1.4 ~~Film grain in the post pass.~~ Dropped for now: animated grain shimmered, static grain covered the dither, grain mixed into the dither looked off.
- [x] 1.5 Optional vignette in the post pass.
- [x] 1.6 Retro material helper: patch `MeshLambertMaterial` with `onBeforeCompile` to snap clip-space vertices to a grid (vertex wobble). One global toggle.
- [x] 1.7 Affine texture warp in the same helper, behind its own toggle, off by default.
- [x] 1.8 Texture loader helper: `NearestFilter`, no mipmaps, sRGB color space.
- [x] 1.9 Central config object (`src/config.js`): internal resolution, fog color/density, dither strength, grain, wobble on/off. Every later tuning step edits only this.
- [x] 1.10 Dev-only debug keys (e.g. F1 toggles effects, F2 shows FPS via `stats.js` or a tiny counter).
- [x] 1.11 Check: placeholder scene looks PS1-ish, steady 60fps.

## Phase 2: First person controls (`src/core/controls.js`)
- [x] 2.1 Start screen: dark overlay with "click to enter" in a retro font. Click → pointer lock.
- [x] 2.2 `PointerLockControls` for mouse look; clamp vertical look.
- [x] 2.3 WASD movement with slow walk speed, Shift for faster, frame-rate independent (delta time).
- [x] 2.4 Subtle head bob while walking (toggleable).
- [x] 2.5 Collision: list of axis-aligned boxes from world geometry; move the player capsule/circle per axis and slide along walls.
- [x] 2.6 Flashlight: `SpotLight` attached to the camera, soft edge, slight lag/sway toward look direction. Toggle with F.
- [x] 2.7 Pointer lock lost (Esc) → show pause/start screen again; click resumes.
- [x] 2.8 Check: can walk around the placeholder floor, can't walk through the cube.

## Phase 3: Interaction (`src/core/interact.js`, `src/ui/prompt.js`)
- [x] 3.1 Crosshair dot (DOM, center of screen, very small).
- [x] 3.2 Interactable registry: objects register `{ mesh, label, range, onInteract }`.
- [x] 3.3 Raycast from screen center each frame (or every few frames) against registered meshes only, within range.
- [x] 3.4 Prompt UI: `[E] Sprig` in a retro font when something is targeted.
- [x] 3.5 E key (and left click while locked) fires `onInteract`.
- [x] 3.6 Check: placeholder cube shows a prompt and logs on E.

## Phase 4: Tool overlay (`src/ui/overlay.js`)
- [x] 4.1 Read `src/projects.json`; resolve each `url` against the site origin.
- [x] 4.2 Overlay: full-screen iframe inside a retro frame (title bar with tool name, close button, "open in new tab" link).
- [x] 4.3 Opening: exit pointer lock, pause or slow the render loop, mute/duck audio, show the iframe.
- [x] 4.4 Closing: button or Esc (also listen for Esc when focus is inside the iframe if possible; otherwise the close button is the way). Hide iframe, show "click to return", resume on click.
- [x] 4.5 Deep links: an interactable can pass a hash route (e.g. `/sprig/#/habits`).
- [x] 4.6 Emit an `overlay:closed` event so data readers (Phase 7) can refresh.
- [ ] 4.7 Decide: keep the overlay, or switch to plain navigation. Try it for a few days first.
- [ ] 4.8 Check: in dev (with proxy) and live, Sprig opens, works, and closes back into the world.

## Phase 5: Hub and first room, gray box (`src/world/`)
- [x] 5.1 Decide hub layout: central "brainstem" chamber with corridors, or one winding corridor. Recommended for the slice: a short corridor ending in a small chamber with one door.
  Decided: short corridor from spawn into a small chamber with one door (to Sprig). The chamber grows more doors later and becomes the brainstem.
- [x] 5.2 Sketch the layout on paper/grid (units in meters, ceiling ~2.6 m, narrow corridors).
  Grid sketch lives at the top of `src/world/hub.js`.
- [x] 5.3 World builder helpers: `wall()`, `floor()`, `door()` that create meshes **and** collision boxes together.
- [x] 5.4 Build `hub.js` with gray-box geometry and placeholder textures.
- [x] 5.5 Room module contract: `createRoom({ scene, registerInteractable, project }) → { update(dt), dispose() }`. Rooms are placed from `projects.json` `room` field.
  Built as `createRoom({ root, build, project, registerInteractable, open }) → { update(dt), dispose() }` in `src/world/rooms/<id>.js`, looked up by project id. Rooms fill the hub's door slots in `projects.json` order.
  Later replaced by the open cavern (Phase 8): rooms became places, see "adding a place" below.
- [x] 5.6 Build `rooms/sprig.js`: small dark room, one bare bulb, a pedestal/table with a pot (placeholder plant).
- [x] 5.7 The plant (or a terminal next to it) is the interactable that opens Sprig.
- [x] 5.8 Flickering practical lights: a reusable `flickerLight()` with irregular noise, not a sine.
- [x] 5.9 Spawn point and facing direction.
- [ ] 5.10 Check: walk from spawn through the corridor into the Sprig room and open Sprig.

## Phase 6: Audio (`src/core/audio.js`)
- [x] 6.1 Create the `AudioContext` / `AudioListener` on the first click (same click as pointer lock).
- [x] 6.2 Ambient drone loop (CC0 file in `public/audio/`, or synthesized with oscillators + filtered noise).
- [x] 6.3 Radio static that gets louder near interactables (distance → gain).
- [x] 6.4 Footsteps tied to walking speed and head bob.
- [x] 6.5 Positional hum from the bulbs (`PositionalAudio`).
- [x] 6.6 Master volume in config; duck everything when the overlay is open.
- [ ] 6.7 Check: sound starts on click, nothing plays before, no clicks/pops on loop.

## Phase 7: Live Sprig data (`src/data/sprigData.js`)
- [x] 7.1 Generic safe reader: `readPersisted(key, expectedVersion)` → `state` or `null` (try/catch, shape checks, never writes).
- [x] 7.2 Copy Sprig's date logic exactly: `toDateKey`, `startOfWeek` (Monday), `getPeriodKey` (from `../sprig/src/utils/dates.js` and `../sprig/src/store/useHabitStore.js`). Add a comment pointing at the originals.
- [x] 7.3 Compute: today's daily completion (sum of min(count, target) / sum of targets), this week's weekly completion, and a short history (last 7 days) for streak feel. Skip archived habits if Sprig has that flag.
- [x] 7.4 Map to a `plantHealth` value 0..1 with smoothing; no data → neutral 0.5.
- [x] 7.5 Plant visuals: height/leaf count/leaf color from health; a few drooping or browned leaves for missed habits. Gentle, never dead.
- [x] 7.6 Refresh on load, on `overlay:closed`, and on the `storage` event.
- [ ] 7.7 Check: log a habit in Sprig (through the overlay), close it, plant changes. Empty/garbled localStorage doesn't crash.

## Phase 8: Atmosphere and art pass
- [x] 8.1 Prototype 2–3 fog/palette presets (e.g. gray fog, sickly green, rust dusk) in `config.js`; pick by eye.
  Four presets (ash, sickly, rust, flesh); picked flesh. Drifting floor mist added on top (`config.mist`).
- [x] 8.2 Real low-res textures (64–128 px): concrete, tile, rust metal, flesh-ish wall, wood. CC0 sources or hand-made.
  Hand-made in code (`src/world/materials.js`), 64 px, plus brain tissue, membrane and vessel.
- [x] 8.3 "Brain" details: wire/nerve cables along ceilings, fleshy wall patches, institutional props (lockers, gurney, radiator). Low poly `.glb` from Kenney/Quaternius or Blender.
  Went further: every surface is folded cortex (`tissue.js`), with vessels, nerves into a brainstem, neurons, strands, fluid and a heartbeat (`anatomy.js`, `hubDressing.js`). Props built in code (`props.js`): a radiator and a locker, half swallowed.
- [x] 8.4 Retro font for prompts and UI (self-hosted in `public/`).
- [x] 8.5 Loading screen while assets load (`LoadingManager`), matching the mood.
- [x] 8.6 Small unsettling-but-calm touches: a light that flickers when you look away, a distant door sound. No jump scares.
- [ ] 8.7 Check: walk the whole space with sound on; it feels quiet and a bit off, not scary.

## Phase 9: Polish and robustness
- [x] 9.1 WebGL unavailable → friendly message with links to the tools.
  `main.js` checks for WebGL 2, then loads `app.js`; no WebGL or a failed start shows `ui/fallback.js`.
- [x] 9.2 Pause rendering when the tab is hidden (`visibilitychange`).
  Audio is suspended too.
- [x] 9.3 Settings panel (DOM, from pause screen): mouse sensitivity, volume, effect strength, "reduced effects" (no grain, no wobble, no flicker), saved under HQ's own key (`hq-settings`).
  Reduced effects also stops head bob and the heartbeat swell. No grain exists (1.4).
- [x] 9.4 Respect `prefers-reduced-motion` as the default for reduced effects.
- [x] 9.5 Dispose geometries/materials/textures when rooms unload (future-proofing).
- [ ] 9.6 Performance check on a normal laptop: 60fps, bundle size, asset sizes. Compress textures/audio.
- [ ] 9.7 Cross-browser check: Chrome, Firefox, Safari (pointer lock and audio unlock differ).
- [x] 9.8 Favicon and page title.
  Pixel-art brain (`public/favicon.svg`), flesh theme color.

## Phase 10: v1 release
- [ ] 10.1 Final run of every "Check" step on the live site.
- [ ] 10.2 Update README with controls and how to add a room.
- [ ] 10.3 Merge the last phase PR, then tag `v1.0.0` on `main`.
- [ ] 10.4 Optional: link Headquarters from Sprig (or make it the homepage, per step 0.1).

**v1 is done when:** the live site loads, you walk from spawn to the Sprig room, the plant reflects real habit data, Sprig opens and closes in the overlay, sound plays, and it runs at 60fps.

---

## After v1: adding a place (repeat per tool)
- [ ] Add an entry to `src/projects.json`.
- [ ] Create `src/world/places/<id>.js` exporting `createPlace({ root, build, site, ground, ceiling, project, registerInteractable, open }) → { update(dt), dispose() }`. Optionally `export const site = '<name>'` to pick a spot from `SITES` in `src/world/cavern.js` (alcove, island, hollow, niche); add a site or a lobe there if none fits.
- [ ] A place is whatever suits the tool (an object in a hollow, a table in the open). Walls or a door only if the place builds them (`build.wall`, `build.door`).
- [ ] Add a data reader in `src/data/` if the tool has same-origin data (read only, defensive).
- [ ] Give the room one distinct idea, same shared rules (fog, palette, sound).

## Backlog (not planned yet)
- Fast travel "thought" / radial menu.
- Time-of-day room states; rooms that change with time since last visit.
- Notes and "memories" as easter eggs.
- Mobile and touch support.
