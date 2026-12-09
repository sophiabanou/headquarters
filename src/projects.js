import data from './projects.json'

// Tools live beside HQ on the same origin (/sprig/, not /headquarters/sprig/).
export const projects = data.map((p) => ({
  ...p,
  url: new URL(p.url, window.location.origin).href,
}))

export function getProject(id) {
  const project = projects.find((p) => p.id === id)
  if (!project) throw new Error(`Unknown project: ${id}`)
  return project
}
