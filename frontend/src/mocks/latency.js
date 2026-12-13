export function delay(ms = 280) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export function ok(data, meta = null, message = null) {
  return { data, meta, message }
}
