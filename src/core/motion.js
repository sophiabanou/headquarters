// Reduced effects for things that move on their own (a plant stirring in a draft): they hold
// still while it's on. Set from the settings.
let calm = false

export function setCalm(on) {
  calm = on
}

export const isCalm = () => calm
