import { Link } from 'react-router-dom'
import { LOGIN_PORTALS } from '@/constants/loginPortals'
import { AuthLayout } from '@/layouts/AuthLayout'

export function LoginChooserPage() {
  return (
    <AuthLayout title="Sign in to BloodLink" subtitle="Choose how you use BloodLink.">
      <nav aria-label="Sign-in options" className="space-y-3">
        {LOGIN_PORTALS.map(({ key, icon: Icon, label, description }) => (
          <Link
            key={key}
            to={`/login/${key}`}
            className="flex items-start gap-4 rounded-lg border p-4 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-medium">{label}</span>
              <span className="block text-sm text-muted-foreground">{description}</span>
            </span>
          </Link>
        ))}
      </nav>
      <p className="mt-6 text-sm text-muted-foreground">
        New here? <Link className="font-medium text-primary" to="/register/donor">Register as a donor</Link>
        {' or '}
        <Link className="font-medium text-primary" to="/register/hospital">register a hospital</Link>.
      </p>
    </AuthLayout>
  )
}
