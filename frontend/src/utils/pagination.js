export function paginate(items, params = {}) {
  const limit = Math.min(50, Math.max(1, Number(params.limit) || 6))
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const requested = Math.max(1, Number(params.page) || 1)
  const page = Math.min(requested, totalPages)
  const start = (page - 1) * limit
  return {
    data: items.slice(start, start + limit),
    meta: { page, limit, total, totalPages },
  }
}
