export function apiBaseUrl() {
  return import.meta.env.VITE_API_BASE_URL
}

/**
 * Mock mode is on only when the flag is exactly "true".
 * Any other value, including an empty string, uses the real API and never falls back.
 */
export function isMockDataEnabled() {
  return import.meta.env.VITE_USE_MOCK_DATA === 'true'
}
