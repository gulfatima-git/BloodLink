import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoadingBlock } from '@/components/common/StateViews'
import { useAuth } from '@/context/AuthContext'
import { homePathForRole } from '@/constants/roles'

export function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="p-8">
        <LoadingBlock label="Checking your session" />
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (roles && !roles.includes(user.role)) return <Navigate to="/unauthorized" replace />
  return <Outlet />
}

export function GuestRoute() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="p-8">
        <LoadingBlock label="Checking your session" />
      </div>
    )
  }
  if (user) return <Navigate to={homePathForRole(user.role)} replace />
  return <Outlet />
}
