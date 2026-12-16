const SESSION_KEY = 'bloodlink.session'

export function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const session = JSON.parse(raw)
    if (!session?.token || !session?.userId) return null
    return session
  } catch {
    return null
  }
}

export function setSession(session) {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      token: session.token,
      userId: session.userId,
      role: session.role,
      user: session.user ?? null,
    }),
  )
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}
