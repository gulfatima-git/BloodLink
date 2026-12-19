import { useCallback, useEffect, useState } from 'react'
import { getErrorMessage } from '@/utils/errors'

export function useLoad(loader, deps) {
  const [state, setState] = useState({ status: 'loading', data: null, meta: null, error: '' })

  const reload = useCallback(async () => {
    setState((current) => ({ ...current, status: 'loading', error: '' }))
    try {
      const result = await loader()
      setState({ status: 'ready', data: result?.data ?? null, meta: result?.meta ?? null, error: '' })
    } catch (error) {
      setState((current) => ({
        ...current,
        status: 'error',
        error: getErrorMessage(error),
      }))
    }
  }, deps)

  // Silent refresh for polling: keeps the current data on screen and ignores
  // transient failures instead of replacing the page with an error state.
  const refresh = useCallback(async () => {
    try {
      const result = await loader()
      setState({ status: 'ready', data: result?.data ?? null, meta: result?.meta ?? null, error: '' })
    } catch {
      // The next poll or a manual reload will try again.
    }
  }, deps)

  useEffect(() => {
    reload()
  }, [reload])

  return { ...state, reload, refresh }
}
