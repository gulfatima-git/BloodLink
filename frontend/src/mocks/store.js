import { createSeed } from '@/mocks/seed'

export const MOCK_STORAGE_KEY = 'bloodlink.mock.v1'

function sanitize(db) {
  return {
    ...db,
    users: db.users.map((user) => {
      const { password, ...safe } = user
      return safe
    }),
  }
}

export function readDb() {
  try {
    const raw = localStorage.getItem(MOCK_STORAGE_KEY)
    if (!raw) {
      const seeded = sanitize(createSeed())
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.users)) {
      return resetDb()
    }
    return parsed
  } catch {
    return resetDb()
  }
}

export function writeDb(db) {
  const safe = sanitize(db)
  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(safe))
  return safe
}

export function updateDb(mutator) {
  const current = readDb()
  const draft = structuredClone(current)
  const next = mutator(draft) || draft
  return writeDb(next)
}

export function resetDb() {
  const seeded = sanitize(createSeed())
  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(seeded))
  return seeded
}
