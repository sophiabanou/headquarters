# Headquarters: Handoff

> A first person 3D "headquarters" for all my personal tools, set inside a foggy, unsettling version of my own mind.

Status: **planning done, no code yet.** This file has everything a new session needs to start building.

---

## 1. The vision

* A small, explorable 3D space built **inside my brain**. Each personal tool (project) gets its own **room**, and opening a tool happens through something in the world (a door, a terminal, an object), not through a menu.
* It is **just for fun**. It is a toy and a launcher, not a product.
* The mood is **unsettling, not scary**. Think early Silent Hill (1 and 2): thick fog, darkness, radio static, rust, empty places that feel slightly wrong. **No jump scares, no enemies, no chase scenes, no gore.** The feeling should be "quiet and a bit off" in a way that is cozy to come back to every day.
* The rooms should **reflect real data** from the tools when possible (see section 6). For example, a plant in the Sprig room that grows or wilts with my habit streaks.

## 2. Decisions already made

| Topic | Decision |
|---|---|
| Camera | First person |
| Platform | Desktop only for now (keyboard and mouse). No mobile or touch. |
| Horror level | Atmosphere only. No jump scares. |
| Rendering | WebGL through **Three.js** (free) |
| Build | **Vite**, plain JS (no React needed for the 3D part; a tiny bit of DOM UI is fine) |
| Hosting | **GitHub Pages**, deployed by GitHub Actions on push to `main` |
| Tool integration | The HQ is a 3D shell. Each tool stays its **own separate web app** that opens from the world. Tools are not rebuilt in 3D. |
| Menu / fast travel | Not for now. Maybe later (section 9). |
| Scope | Start with a **vertical slice** (section 8) and grow one room at a time. |

## 3. Aesthetic guide

Reference: early Silent Hill. Low poly, PS1/PS2 era. Here is what makes the look, from most to least important:

1. **Low internal resolution.** Render the scene to a small render target (start around 320x240 or 400x300, keeping the aspect ratio) and scale it up to the screen with `NearestFilter`. Turn off antialiasing. This does most of the work.
2. **Heavy fog.** Use `THREE.FogExp2` with a dark gray or sickly green color that matches the clear color. It hides the draw distance and sets the mood. Silent Hill's fog is its signature.
3. **Film grain and noise.** Add a little animated noise in the final pass.
4. **Fewer colors with ordered dithering** (Bayer matrix) in the final pass. Muted, desaturated colors: rust, dirty beige, gray green, deep red used sparingly.
5. **Vertex snapping** (the PS1 wobble). Snap clip space vertex positions to a low resolution grid in the vertex shader. Keep it subtle and make it a single toggle.
6. **Affine texture mapping** (the PS1 texture warp). Optional, keep it subtle, and keep it behind a toggle.
7. **Textures** at 64x64 to 128x128, `NearestFilter`, no mipmaps (or nearest mipmaps).
8. **Lighting**: mostly dark. A **flashlight** (SpotLight attached to the camera) fits Silent Hill well. Add a few flickering practical lights (bare bulbs). Prefer vertex lighting or `MeshLambertMaterial` to fit the era.
9. **Audio is half the atmosphere.** Add a low ambient drone, quiet radio static that grows louder near "interesting" things (a nod to Silent Hill's radio), distant mechanical hums and footsteps. Use the Web Audio API or Three's `PositionalAudio`. Audio can only start after the first click, which works out naturally because pointer lock also needs a click.

Ideas for the "brain" setting: corridors that feel like folds of tissue mixed with institutional architecture (hospital, school, apartment hallways), fleshy or rusty walls in places, wires like nerves, a central hub (the "brainstem") with corridors to each room.

## 4. Controls and interaction

* Click to start, which enters **pointer lock**. Use `PointerLockControls` or a small custom controller.
* **WASD** to walk, mouse to look, maybe **Shift** to walk faster. Slow movement suits the mood.
* **E** (or click) to interact. Raycast from the center of the screen. When an interactable object is in range, show a small text prompt in a retro font (for example `[E] Sprig`).
* Simple collision. Box colliders or a tiny physics helper are enough. No physics engine is needed for the slice.
* **Esc** leaves pointer lock (the browser does this) and closes any open tool overlay.

## 5. Architecture

### Project manifest

Every tool is an entry in `src/projects.json` (or a JS module), so adding a project is data, not code:

```json
[
  {
    "id": "sprig",
    "name": "Sprig",
    "description": "Habit and task tracker",
    "url": "/sprig/",
    "room": "greenhouse"
  }
]
```

### Opening a tool

The suggested default is a **fullscreen iframe overlay** on top of the paused 3D scene:

* Interacting with the room's object exits pointer lock, pauses the render loop (or slows it down), and shows the tool in an iframe with a retro styled frame and a close button.
* Closing it (button or Esc) hides the iframe and returns to the world. Clicking resumes pointer lock.
* Since every app lives on the same `username.github.io` origin, iframing works without CORS problems.
* Also offer "open in new tab" from the overlay.
* Sprig uses hash routes (`#/habits`, `#/tasks`, `#/work`, `#/settings`), so objects can deep link. For example, a calendar on the wall could open `/sprig/#/habits`.

### Suggested file layout

```
headquarters/
  index.html
  vite.config.js          base: '/headquarters/'
  .github/workflows/deploy.yml
  public/                 textures, models (.glb), audio
  src/
    main.js               bootstrap, render loop
    projects.json
    core/
      renderer.js         low res render target and final post pass
      controls.js         pointer lock, movement, collision
      interact.js         raycast, prompts, interact events
      audio.js
    shaders/
      retro.vert / retro.frag   vertex snap, affine, fog
      post.frag                 dither, grain, color quantize
    world/
      hub.js
      rooms/
        sprig.js
    ui/
      overlay.js          iframe tool viewer
      prompt.js
    data/
      sprigData.js        read only access to Sprig's localStorage
```

## 6. Sprig integration (live data in the world)

Sprig lives in a sibling folder: `../sprig` (repo `github.com/sophiabanou/sprig`). Stack: React 19, Vite, Zustand, GSAP. It is deployed to GitHub Pages at base `/sprig/` by its own `.github/workflows/deploy.yml`.

Sprig and Headquarters will both be served from `https://sophiabanou.github.io/`, which is the **same origin**, so Headquarters can read Sprig's `localStorage` directly.

Sprig stores data with Zustand's `persist` middleware. Each key holds JSON shaped like `{ "state": { ... }, "version": N }`.

| Key | Contents |
|---|---|
| `todo-habits` (version 1) | `state.habits`: an array of habits `{ id, name, frequency: 'daily' or 'weekly', target, icon, color, ... }`. `state.log`: `{ [habitId]: { [periodKey]: count } }`. The `periodKey` is a date key for the day, or for the Monday that starts the week for weekly habits. |
| `todo-tasks` (version 3) | `state.tasks`: an array of tasks (with `projectId`, `hoursSpent` and more) |

Sprig also has `useProjectStore`, `useWishStore`, `useSettingsStore` and `useThemeStore`. Check `../sprig/src/store/*.js` for their keys and exact shapes before using them.

Rules:

* **Read only.** Headquarters must never write to Sprig's keys.
* Parse defensively. If a key is missing, broken or has an unknown version, fall back to a neutral default (the plant just sits there).
* Re-read the data when the tool overlay closes, because the user may have just logged something.

Idea for the Sprig room: a greenhouse, or a single plant under a bare bulb in a dark room. The plant's health or size comes from today's and this week's completion rate. Withered leaves stand for habits that were missed. Keep the effect gentle and never punishing.

## 7. Deploy

* `vite.config.js`: `base: '/headquarters/'`. Use `import.meta.env.BASE_URL` for asset paths.
* Copy the pattern from `../sprig/.github/workflows/deploy.yml` (build with Vite, upload `dist`, deploy with `actions/deploy-pages`).
* In the repo settings, set Pages source to "GitHub Actions".
* Optional later: if Headquarters should be the **homepage**, it could live in a `sophiabanou.github.io` repo at base `/` instead. The tradeoff is that this repo name is special on GitHub. Decide this before deploying for real.

## 8. First milestone: vertical slice

Done means:

1. A Vite and Three.js project that deploys to GitHub Pages and loads.
2. The retro pipeline: low res render target with nearest upscale, fog, dither and grain pass, and a vertex snap toggle.
3. First person controls with pointer lock, WASD, basic collision and a flashlight.
4. **One small hub space** (a corridor and a door, gray box geometry with placeholder textures is fine).
5. **One interactable** that opens Sprig in the iframe overlay and returns to the world on close.
6. An ambient drone audio loop that starts after the first click.
7. Stretch goal: the Sprig plant reads `todo-habits` and changes with the data.

Good placeholder assets are CC0 packs from Kenney and Quaternius, and anything made in Blender exported as `.glb`. Keep models low poly with small textures.

Target performance is a steady 60fps on a normal laptop. With a low internal resolution this should be easy, so do not over engineer.

## 9. Later ideas (not now)

* A fast travel "thought" menu or radial menu.
* More rooms as more tools get built. Each room should feel different but share the same rules (fog, palette, sound).
* Room states that react to time of day, or to how long since I last visited.
* Notes or "memories" scattered around as easter eggs.
* A settings panel: retro effect strength, mouse sensitivity, volume, and a "reduced effects" option that turns off grain and wobble.
* Mobile and touch support.

## 10. Non goals

* No jump scares, enemies, combat or gore.
* No rebuilding tools inside 3D.
* No backend. Everything is static and runs on GitHub Pages.
* No mobile support for now.

## 11. Open questions for the next session

* Should Headquarters be the root homepage (`sophiabanou.github.io`) or live at `/headquarters/`?
* Iframe overlay or plain navigation for opening tools? The overlay is suggested, but try it and see how it feels.
* The hub layout: one central chamber with corridors, or a long, winding corridor?
* The exact fog and color palette. Prototype two or three and choose by eye.
