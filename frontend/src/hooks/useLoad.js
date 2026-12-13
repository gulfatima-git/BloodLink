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

  useEffect(() => {
    reload()
  }, [reload])

  return { ...state, reload }
}
