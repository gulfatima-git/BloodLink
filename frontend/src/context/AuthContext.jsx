import { createContext, useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as authService from '@/services/authService'
import { getSession } from '@/utils/session'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  async function refreshUser() {
    const session = getSession()
    if (!session?.token) {
      setUser(null)
      return null
    }
    const result = await authService.getMe()
    setUser(result.data)
    return result.data
  }

  useEffect(() => {
    let active = true
    async function restore() {
      try {
        if (!getSession()?.token) {
          if (active) setUser(null)
          return
        }
        const result = await authService.getMe()
        if (active) setUser(result.data)
      } catch {
        if (active) setUser(null)
      } finally {
        if (active) setLoading(false)
      }
    }
    restore()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    function onUnauthorized() {
      setUser(null)
      if (!window.location.pathname.startsWith('/login')) {
        navigate('/login', { replace: true })
      }
    }
    window.addEventListener('bloodlink:unauthorized', onUnauthorized)
    return () => window.removeEventListener('bloodlink:unauthorized', onUnauthorized)
  }, [navigate])

  async function login(payload) {
    const result = await authService.login(payload)
    setUser(result.data.user)
    return result.data.user
  }

  async function register(payload) {
    const result = await authService.register(payload)
    if (!getSession()?.token) return null
    setUser(result.data.user)
    return result.data.user
  }

  async function logout() {
    try {
      await authService.logout()
    } finally {
      setUser(null)
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser, setUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
