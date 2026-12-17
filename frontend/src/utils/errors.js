export function apiError(status, message, errors) {
  const error = new Error(message)
  error.response = {
    status,
    data: {
      success: false,
      message,
      ...(errors ? { errors } : {}),
    },
  }
  return error
}

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const body = error?.response?.data
  if (body?.error?.message) return body.error.message
  if (body?.message) return body.message
  if (error?.code === 'ECONNABORTED') {
    return 'The request timed out. Check that the API is running.'
  }
  if (error && !error.response) {
    return 'Cannot reach the BloodLink API. Check VITE_API_BASE_URL and that the backend is running. Mock data is not used while VITE_USE_MOCK_DATA is false.'
  }
  return error?.message || fallback
}

export function getFieldErrors(error) {
  const details = error?.response?.data?.error?.details
  if (Array.isArray(details)) {
    return Object.fromEntries(details.filter((item) => item?.path).map((item) => [item.path, item.message]))
  }
  const errors = error?.response?.data?.errors
  if (!errors || typeof errors !== 'object') return {}
  return errors
}

export function statusCode(error) {
  return error?.response?.status || 0
}
