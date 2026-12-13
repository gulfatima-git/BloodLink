/**
 * Demo-only digest so mock mode can check a password without storing the raw value.
 * This is not bcrypt and must not be treated as production security.
 * Member 1 owns password hashing.
 */
export function mockDigest(password) {
  let hash = 2166136261
  const value = `bloodlink.demo.v1:${password}`
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `demo.${(hash >>> 0).toString(16).padStart(8, '0')}`
}

export function passwordMatches(password, digest) {
  return mockDigest(password) === digest
}
