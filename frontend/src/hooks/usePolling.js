import { useEffect, useRef } from 'react'

/**
 * Controlled polling that works on Vercel Functions (no persistent socket).
 * Runs `task` every `intervalMs` while the tab is visible, pauses while hidden,
 * and runs once immediately when the tab becomes visible or regains focus.
 */
export function usePolling(task, intervalMs, enabled = true) {
  const taskRef = useRef(task)
  useEffect(() => {
    taskRef.current = task
  }, [task])

  useEffect(() => {
    if (!enabled) return undefined
    let timer = null
    let running = false

    async function tick() {
      if (running || document.visibilityState !== 'visible') return
      running = true
      try {
        await taskRef.current()
      } finally {
        running = false
      }
    }

    function start() {
      window.clearInterval(timer)
      timer = window.setInterval(tick, intervalMs)
    }

    function onVisible() {
      if (document.visibilityState === 'visible') {
        tick()
        start()
      } else {
        window.clearInterval(timer)
      }
    }

    start()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', tick)
    }
  }, [intervalMs, enabled])
}
