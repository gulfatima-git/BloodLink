import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthLayout } from '@/layouts/AuthLayout'
import { useAuth } from '@/context/AuthContext'
import { homePathForRole } from '@/constants/roles'
import { getDemoAccounts } from '@/services/authService'
import { getErrorMessage, getFieldErrors } from '@/utils/errors'
import { validateLogin } from '@/utils/validators'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const demos = getDemoAccounts().filter((account) => account.email !== 'suspended@bloodlink.demo')
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  function setField(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function onSubmit(event) {
    event.preventDefault()
    const nextErrors = validateLogin(form)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setPending(true)
    try {
      const user = await login({ email: form.email.trim(), password: form.password })
      toast.success(`Signed in as ${user.fullName || user.email}`)
      navigate(homePathForRole(user.role), { replace: true })
    } catch (error) {
      setErrors(getFieldErrors(error))
      toast.error(getErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout title="Sign in" subtitle="Use your donor, hospital, or administrator account.">
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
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
      <p className="mt-4 text-sm text-muted-foreground">
        New here? <Link className="font-medium text-primary" to="/register/donor">Register as a donor</Link>
        {' or '}
        <Link className="font-medium text-primary" to="/register/hospital">register a hospital</Link>.
      </p>
      {demos.length ? (
        <div className="mt-6 rounded-lg border p-3">
          <p className="text-sm font-medium">Demo accounts</p>
          <p className="mt-1 text-xs text-muted-foreground">These fill the form. They exist only in mock mode.</p>
          <div className="mt-3 flex flex-col gap-2">
            {demos.map((account) => (
              <Button
                key={account.email}
                type="button"
                variant="outline"
                className="justify-start"
                onClick={() => setForm({ email: account.email, password: account.password })}
              >
                {account.label}: {account.email}
              </Button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Suspended check: suspended@bloodlink.demo / Suspend@123
          </p>
        </div>
      ) : null}
    </AuthLayout>
  )
}
