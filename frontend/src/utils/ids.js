export function createId() {
  const time = Math.floor(Date.now() / 1000)
    .toString(16)
    .padStart(8, '0')
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  const rest = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${time}${rest}`.slice(0, 24)
}
