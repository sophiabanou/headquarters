// Read-only view of Sprig's habit data (same origin, so its localStorage is ours to read).
// Never writes to Sprig's keys. Anything missing or unexpected falls back to neutral.

const HABITS_KEY = 'todo-habits'
const HABITS_VERSION = 1
// History window for the plant, in days before today.
const HISTORY_DAYS = 7
// Re-reads this often anyway, so the plant notices midnight.
const POLL_MS = 5 * 60 * 1000

// Zustand persist JSON `{ state, version }` → state, or null if missing, broken or another version.
export function readPersisted(key, expectedVersion) {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!isObject(parsed) || parsed.version !== expectedVersion || !isObject(parsed.state)) return null
    return parsed.state
  } catch {
    return null
  }
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Copied from Sprig: toDateKey and startOfWeek from ../sprig/src/utils/dates.js, getPeriodKey
// from ../sprig/src/store/useHabitStore.js. Keep them in step with the originals.
function toDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function startOfWeek(date = new Date()) {
  const daysSinceMonday = (date.getDay() + 6) % 7
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday)
}

function getPeriodKey(frequency = 'daily', date = new Date()) {
  return frequency === 'weekly' ? toDateKey(startOfWeek(date)) : toDateKey(date)
}

// Habits with the fields we rely on; malformed entries are skipped, not fatal.
function cleanHabits(state) {
  if (!Array.isArray(state.habits)) return []
  return state.habits.filter(
    (h) =>
      isObject(h) &&
      typeof h.id === 'string' &&
      (h.frequency === 'daily' || h.frequency === 'weekly') &&
      Number.isFinite(h.target) &&
      h.target > 0,
  )
}

function countFor(log, habit, date) {
  const count = log[habit.id]?.[getPeriodKey(habit.frequency, date)]
  return Number.isFinite(count) ? Math.max(0, count) : 0
}

// Done / total over the habits that existed by the end of `date`. null if none applied.
function completion(habits, log, date) {
  const endOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()
  let done = 0
  let total = 0
  for (const h of habits) {
    if (Number.isFinite(h.createdAt) && h.createdAt >= endOfDay) continue
    done += Math.min(countFor(log, h, date), h.target)
    total += h.target
  }
  return total > 0 ? done / total : null
}

const mean = (values) => {
  const known = values.filter((v) => v != null)
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null
}

// One habit on its own: health 0..1 (as gentle as plantHealth), and whether this period's
// target is met.
function habitHealth(habit, log, now) {
  const share = (date) => Math.min(countFor(log, habit, date), habit.target) / habit.target
  const done = share(now) >= 1
  if (habit.frequency === 'weekly') {
    const pace = ((now.getDay() + 6) % 7 + 1) / 7
    return { health: 0.35 + 0.65 * Math.min(1, share(now) / pace), done }
  }
  const days = []
  for (let i = HISTORY_DAYS; i >= 1; i--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const endOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()
    if (!Number.isFinite(habit.createdAt) || habit.createdAt < endOfDay) days.push(share(date))
  }
  const past = mean(days)
  const today = Math.max(share(now), past ?? 0.5)
  return { health: past == null ? today : past * 0.75 + today * 0.25, done }
}

// Everything the room needs, from Sprig's state. Fields are null when there's nothing to measure.
// today/week: completion so far. history: daily completion for the HISTORY_DAYS before today,
// oldest first. missed: share of those past daily targets left undone. perHabit: each habit's
// { id, color, health, done }, in Sprig's order.
export function habitStats(state, now = new Date()) {
  const habits = cleanHabits(state)
  const log = isObject(state.log) ? state.log : {}
  const daily = habits.filter((h) => h.frequency === 'daily')
  const weekly = habits.filter((h) => h.frequency === 'weekly')

  const history = []
  for (let i = HISTORY_DAYS; i >= 1; i--) {
    history.push(completion(daily, log, new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)))
  }
  const past = mean(history)

  return {
    habitCount: habits.length,
    today: completion(daily, log, now),
    week: completion(weekly, log, now),
    history,
    missed: past == null ? null : 1 - past,
    perHabit: habits.map((h) => ({ id: h.id, color: typeof h.color === 'string' ? h.color : null, ...habitHealth(h, log, now) })),
  }
}

// 0..1, 0.5 when there is no data. Gentle on purpose: an untouched morning or a fresh week
// never pulls it down, only the days already gone can.
export function plantHealth(stats, now = new Date()) {
  if (!stats || stats.habitCount === 0) return 0.5
  const past = mean(stats.history)
  // Today only lifts: it starts at zero every morning. With no history yet, from neutral.
  const today = stats.today == null ? null : Math.max(stats.today, past ?? 0.5)
  // Weekly habits against the pace expected by today (Monday is 1/7 of the week).
  const pace = ((now.getDay() + 6) % 7 + 1) / 7
  const week = stats.week == null ? null : Math.min(1, stats.week / pace)

  let sum = 0
  let weight = 0
  for (const [value, w] of [
    [past, 0.6],
    [today, 0.2],
    [week, 0.2],
  ]) {
    if (value == null) continue
    sum += value * w
    weight += w
  }
  return weight ? sum / weight : 0.5
}

// Calls fn({ stats, health }) now, after a tool closes, when Sprig writes in another tab, and every
// few minutes. Returns a stop function.
export function watchHabits(fn) {
  const refresh = () => {
    const state = readPersisted(HABITS_KEY, HABITS_VERSION)
    const now = new Date()
    const stats = state ? habitStats(state, now) : null
    fn({ stats, health: plantHealth(stats, now) })
  }
  const onStorage = (e) => {
    // key is null when storage is cleared.
    if (e.key === HABITS_KEY || e.key === null) refresh()
  }
  window.addEventListener('overlay:closed', refresh)
  window.addEventListener('storage', onStorage)
  const timer = setInterval(refresh, POLL_MS)
  refresh()
  return () => {
    window.removeEventListener('overlay:closed', refresh)
    window.removeEventListener('storage', onStorage)
    clearInterval(timer)
  }
}
