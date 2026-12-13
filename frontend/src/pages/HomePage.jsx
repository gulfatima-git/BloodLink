import { Link } from 'react-router-dom'
import { Droplet } from 'lucide-react'
import { Disclaimer } from '@/components/common/Disclaimer'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { homePathForRole } from '@/constants/roles'
import { useTheme } from '@/context/ThemeContext'
import { Moon, Sun } from 'lucide-react'

export function HomePage() {
  const { user } = useAuth()
  const { theme, toggleTheme } = useTheme()
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <Link to="/" className="inline-flex items-center gap-2 font-semibold">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Droplet className="h-4 w-4" aria-hidden="true" />
          </span>
          BloodLink
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle colour theme">
            {theme === 'dark' ? <Sun /> : <Moon />}
          </Button>
          {user ? (
            <Button asChild>
              <Link to={homePathForRole(user.role)}>Open dashboard</Link>
            </Button>
          ) : (
            <Button asChild>
              <Link to="/login">Sign in</Link>
            </Button>
          )}
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-10 lg:grid-cols-[1.2fr_0.8fr] lg:py-16">
        <div>
          <p className="text-sm font-medium text-primary">Donor and hospital coordination</p>
          <h1 className="mt-2 max-w-xl text-4xl font-semibold tracking-tight">Find potential donors for an urgent request, then verify them outside the app.</h1>
          <p className="mt-4 max-w-xl text-muted-foreground">
            BloodLink keeps donor availability, hospital requests, responses, and notifications in one place. Discovery uses blood group, consent, and distance. It does not decide who can donate.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <Link to="/register/donor">Register as a donor</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/register/hospital">Register a hospital</Link>
            </Button>
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-lg border bg-card p-5">
            <h2 className="font-semibold">What each role does</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>Donors manage availability, approximate location, and responses.</li>
              <li>Approved hospitals publish requests and review potential matches.</li>
              <li>Administrators approve hospitals. That dashboard is Member 4’s module.</li>
            </ul>
          </div>
          <Disclaimer />
        </div>
      </main>
    </div>
  )
}
