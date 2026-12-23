import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LOGIN_PORTALS } from '@/constants/loginPortals'
import { homePathForRole, normalizeRole } from '@/constants/roles'
import { useAuth } from '@/context/AuthContext'
import { AuthLayout } from '@/layouts/AuthLayout'
import * as authService from '@/services/authService'
import { clearSession } from '@/utils/session'
import { getErrorMessage, getFieldErrors } from '@/utils/errors'
import { validateLogin } from '@/utils/validators'

/** One sign-in page per role. URL: /login/donor, /login/hospital or /login/admin. */
export function RoleLoginPage() {
  const { portal: portalKey } = useParams()
  const portal = LOGIN_PORTALS.find((p) => p.key === portalKey)
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  if (!portal) return <Navigate to="/login" replace />

  const demos = authService.getDemoAccounts().filter((a) => portal.demoEmails.includes(a.email))

  function setField(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
    setFormError('')
  }

  async function onSubmit(event) {
    event.preventDefault()
    const nextErrors = validateLogin(form)
    setErrors(nextErrors)
    setFormError('')
    if (Object.keys(nextErrors).length) return
    setPending(true)
    try {
      // Call the service directly so the role can be checked before the app treats the user as signed in.
      const result = await authService.login({ email: form.email.trim(), password: form.password })
      const user = result.data.user
      if (normalizeRole(user.role) !== portal.role) {
        const actual = LOGIN_PORTALS.find((p) => p.role === normalizeRole(user.role))
        try {
          await authService.logout()
        } catch {
          // The session is cleared below either way.
        }
        clearSession()
        setFormError(`This is not a ${portal.label.toLowerCase()} account.${actual ? ` Use the ${actual.label.toLowerCase()} sign-in instead.` : ''}`)
        return
      }
      setUser(user)
      toast.success(`Signed in as ${user.fullName || user.email}`)
      navigate(homePathForRole(user.role), { replace: true })
    } catch (error) {
      setErrors(getFieldErrors(error))
      setFormError(getErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout title={portal.title} subtitle={portal.subtitle}>
      <Link to="/login" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Choose a different sign-in
      </Link>
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {formError ? (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>
        ) : null}
        <FormField label="Email" htmlFor="email" error={errors.email} required>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            value={form.email}
            aria-invalid={Boolean(errors.email)}
            onChange={(event) => setField('email', event.target.value)}
          />
        </FormField>
        <FormField label="Password" htmlFor="password" error={errors.password} required>
          <div className="flex gap-2">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={form.password}
              aria-invalid={Boolean(errors.password)}
              onChange={(event) => setField('password', event.target.value)}
            />
            <Button type="button" variant="outline" onClick={() => setShowPassword((current) => !current)}>
              {showPassword ? 'Hide' : 'Show'}
            </Button>
          </div>
        </FormField>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      {portal.key === 'donor' ? (
        <p className="mt-4 text-sm text-muted-foreground">
          New donor? <Link className="font-medium text-primary" to="/register/donor">Create an account</Link>.
        </p>
      ) : null}
      {portal.key === 'hospital' ? (
        <p className="mt-4 text-sm text-muted-foreground">
          New hospital? <Link className="font-medium text-primary" to="/register/hospital">Register your hospital</Link>. An administrator must approve it before you can publish requests.
        </p>
      ) : null}
      {portal.key === 'admin' ? (
        <p className="mt-4 text-sm text-muted-foreground">Administrator accounts are created by the system, so there is no registration here.</p>
      ) : null}

      {demos.length ? (
        <div className="mt-6 rounded-lg border p-3">
          <p className="text-sm font-medium">Demo account{demos.length > 1 ? 's' : ''}</p>
          <p className="mt-1 text-xs text-muted-foreground">These fill the form. They exist only in mock mode.</p>
          <div className="mt-3 flex flex-col gap-2">
            {demos.map((account) => (
              <Button key={account.email} type="button" variant="outline" className="justify-start" onClick={() => setForm({ email: account.email, password: account.password })}>
                {account.label}: {account.email}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </AuthLayout>
  )
}
