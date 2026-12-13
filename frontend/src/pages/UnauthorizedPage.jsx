import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { homePathForRole } from '@/constants/roles'

export function UnauthorizedPage() {
  const { user } = useAuth()
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <p className="text-sm font-medium text-primary">403</p>
      <h1 className="mt-2 text-3xl font-semibold">This page is for a different role</h1>
      <p className="mt-3 text-muted-foreground">
        Your account does not have permission to open that section. The backend will enforce the same boundary.
      </p>
      <div className="mt-6 flex gap-2">
        {user ? (
          <Button asChild>
            <Link to={homePathForRole(user.role)}>Go to your dashboard</Link>
          </Button>
        ) : (
          <Button asChild>
            <Link to="/login">Sign in</Link>
          </Button>
        )}
      </div>
    </main>
  )
}
