# Headquarters

A first person 3D launcher for my personal tools, set in a foggy, unsettling version of my mind. Vite + Three.js, plain JS, deployed to GitHub Pages at `/headquarters/`.

- Vision and decisions: [HANDOFF.md](HANDOFF.md)
- Step by step plan: [ROADMAP.md](ROADMAP.md). Only work on roadmap steps when I ask. Tick a step off when it's done.

## Rules

- **Never commit yourself.** No `git commit`, no `git push`, ever. I commit.
- **Never open, merge or comment on PRs.** I do all PR work myself.
- Work happens on the `development` branch. At the end of each roadmap phase I open a PR from `development` into `main`. Merging to `main` deploys.
- Keep code comments short and to the point. Only comment what the code can't say.
- At the end of every session, propose a commit message in Conventional Commits format (e.g. `feat(renderer): add low-res render target`).
- Never write to Sprig's localStorage keys (`todo-*`). Read only.
- Atmosphere only: no jump scares, enemies or gore.

## Commands

- `npm run dev`: dev server
- `npm run build`: production build into `dist/`
