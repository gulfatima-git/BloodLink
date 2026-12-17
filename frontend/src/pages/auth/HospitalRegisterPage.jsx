import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { FormField } from '@/components/common/FormField'
import { LocationFields } from '@/components/common/LocationFields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { AuthLayout } from '@/layouts/AuthLayout'
import { useAuth } from '@/context/AuthContext'
import { homePathForRole } from '@/constants/roles'
import { getSession } from '@/utils/session'
import { locationForArea } from '@/constants/areas'
import { getErrorMessage, getFieldErrors } from '@/utils/errors'
import { validateHospitalRegistration } from '@/utils/validators'

const INITIAL = {
  fullName: '',
  hospitalName: '',
  email: '',
  password: '',
  confirmPassword: '',
  phone: '',
  licenseNumber: '',
  address: '',
  city: 'Karachi',
  area: 'Korangi',
}

export function HospitalRegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState(INITIAL)
  const [errors, setErrors] = useState({})
  const [pending, setPending] = useState(false)

  function setField(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function onSubmit(event) {
    event.preventDefault()
    const location = locationForArea(form.city, form.area)
    const nextErrors = validateHospitalRegistration({ ...form, location })
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setPending(true)
    try {
      await register({
        role: 'hospital',
        fullName: form.fullName,
        hospitalName: form.hospitalName,
        email: form.email.trim(),
        password: form.password,
        phone: form.phone,
        licenseNumber: form.licenseNumber,
        address: form.address,
        city: form.city,
        area: form.area,
        location,
      })
      if (getSession()?.token) {
        toast.success('Hospital account created. Approval is still pending.')
        navigate(homePathForRole('hospital'), { replace: true })
      } else {
        toast.success('Account created. You can sign in after an administrator approves the hospital.')
        navigate('/login', { replace: true })
      }
    } catch (error) {
      setErrors(getFieldErrors(error))
      toast.error(getErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout title="Hospital registration" subtitle="The hospital starts pending. Sign-in stays blocked until an administrator approves it.">
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <FormField label="Staff name" htmlFor="fullName" error={errors.fullName} required>
          <Input id="fullName" value={form.fullName} aria-invalid={Boolean(errors.fullName)} onChange={(event) => setField('fullName', event.target.value)} />
        </FormField>
        <FormField label="Hospital name" htmlFor="hospitalName" error={errors.hospitalName} required>
          <Input id="hospitalName" value={form.hospitalName} aria-invalid={Boolean(errors.hospitalName)} onChange={(event) => setField('hospitalName', event.target.value)} />
        </FormField>
        <FormField label="Work email" htmlFor="email" error={errors.email} required>
          <Input id="email" type="email" autoComplete="email" value={form.email} aria-invalid={Boolean(errors.email)} onChange={(event) => setField('email', event.target.value)} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Password" htmlFor="password" error={errors.password} required>
            <Input id="password" type="password" autoComplete="new-password" value={form.password} aria-invalid={Boolean(errors.password)} onChange={(event) => setField('password', event.target.value)} />
          </FormField>
          <FormField label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword} required>
            <Input id="confirmPassword" type="password" value={form.confirmPassword} aria-invalid={Boolean(errors.confirmPassword)} onChange={(event) => setField('confirmPassword', event.target.value)} />
          </FormField>
        </div>
        <FormField label="Phone" htmlFor="phone" error={errors.phone} required>
          <Input id="phone" value={form.phone} aria-invalid={Boolean(errors.phone)} onChange={(event) => setField('phone', event.target.value)} />
        </FormField>
        <FormField label="Licence or registration number" htmlFor="licenseNumber" error={errors.licenseNumber} required>
          <Input id="licenseNumber" value={form.licenseNumber} aria-invalid={Boolean(errors.licenseNumber)} onChange={(event) => setField('licenseNumber', event.target.value)} />
        </FormField>
        <FormField label="Address" htmlFor="address" error={errors.address} required>
          <Textarea id="address" value={form.address} aria-invalid={Boolean(errors.address)} onChange={(event) => setField('address', event.target.value)} />
        </FormField>
        <LocationFields city={form.city} area={form.area} errors={errors} onChange={(next) => setForm((current) => ({ ...current, ...next }))} />
        <Button type="submit" className="w-full" disabled={pending}>{pending ? 'Submitting…' : 'Create hospital account'}</Button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        Already registered? <Link className="font-medium text-primary" to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  )
}
