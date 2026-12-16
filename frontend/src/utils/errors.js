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
  // Contract format: { success:false, error:{ code, message } }
  if (error?.response?.data?.error?.message) return error.response.data.error.message
  if (error?.response?.data?.message) return error.response.data.message
  if (error?.code === 'ECONNABORTED') {
    return 'The request timed out. Check that the API is running.'
  }
  if (error && !error.response) {
    return 'Cannot reach the BloodLink API. Check VITE_API_BASE_URL and that the backend is running. Mock data is not used while VITE_USE_MOCK_DATA is false.'
  }
  return error?.message || fallback
}

export function getFieldErrors(error) {
  const errors = error?.response?.data?.errors
  if (!errors || typeof errors !== 'object') return {}
  return errors
}

export function statusCode(error) {
  return error?.response?.status || 0
}
