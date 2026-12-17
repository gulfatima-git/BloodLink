import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { FormField } from '@/components/common/FormField'
import { LocationFields } from '@/components/common/LocationFields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { AuthLayout } from '@/layouts/AuthLayout'
import { useAuth } from '@/context/AuthContext'
import { BLOOD_GROUPS } from '@/constants/bloodGroups'
import { CONTACT_PREFERENCES } from '@/constants/contactPreference'
import { homePathForRole } from '@/constants/roles'
import { getSession } from '@/utils/session'
import { locationForArea } from '@/constants/areas'
import { getErrorMessage, getFieldErrors } from '@/utils/errors'
import { validateDonorRegistration } from '@/utils/validators'

const INITIAL = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
  phone: '',
  bloodGroup: '',
  city: 'Karachi',
  area: 'Clifton',
  contactPreference: 'in_app',
  availability: false,
  locationVisible: false,
}

export function DonorRegisterPage() {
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
    const nextErrors = validateDonorRegistration({ ...form, location })
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setPending(true)
    try {
      await register({
        role: 'donor',
        fullName: form.fullName,
        email: form.email.trim(),
        password: form.password,
        phone: form.phone,
        bloodGroup: form.bloodGroup,
        city: form.city,
        area: form.area,
        location,
        contactPreference: form.contactPreference,
        availability: form.availability,
        locationVisible: form.locationVisible,
      })
      if (getSession()?.token) {
        toast.success('Donor account created')
        navigate(homePathForRole('donor'), { replace: true })
      } else {
        toast.success('Account created. Sign in to continue.')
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
    <AuthLayout title="Donor registration" subtitle="Create a profile with your blood group, availability, and approximate area.">
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <FormField label="Full name" htmlFor="fullName" error={errors.fullName} required>
          <Input id="fullName" value={form.fullName} aria-invalid={Boolean(errors.fullName)} onChange={(event) => setField('fullName', event.target.value)} />
        </FormField>
        <FormField label="Email" htmlFor="email" error={errors.email} required>
          <Input id="email" type="email" autoComplete="email" value={form.email} aria-invalid={Boolean(errors.email)} onChange={(event) => setField('email', event.target.value)} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Password" htmlFor="password" error={errors.password} required hint="At least 8 characters, with a letter and a number.">
            <Input id="password" type="password" autoComplete="new-password" value={form.password} aria-invalid={Boolean(errors.password)} onChange={(event) => setField('password', event.target.value)} />
          </FormField>
          <FormField label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword} required>
            <Input id="confirmPassword" type="password" autoComplete="new-password" value={form.confirmPassword} aria-invalid={Boolean(errors.confirmPassword)} onChange={(event) => setField('confirmPassword', event.target.value)} />
          </FormField>
        </div>
        <FormField label="Mobile number" htmlFor="phone" error={errors.phone} required hint="Example: 03001234567">
          <Input id="phone" value={form.phone} aria-invalid={Boolean(errors.phone)} onChange={(event) => setField('phone', event.target.value)} />
        </FormField>
        <FormField label="Blood group" htmlFor="bloodGroup" error={errors.bloodGroup} required>
          <Select value={form.bloodGroup || undefined} onValueChange={(value) => setField('bloodGroup', value)}>
            <SelectTrigger id="bloodGroup" aria-invalid={Boolean(errors.bloodGroup)}>
              <SelectValue placeholder="Select blood group" />
            </SelectTrigger>
            <SelectContent>
              {BLOOD_GROUPS.map((group) => (
                <SelectItem key={group} value={group}>{group}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Contact preference" htmlFor="contactPreference" error={errors.contactPreference} required>
          <Select value={form.contactPreference} onValueChange={(value) => setField('contactPreference', value)}>
            <SelectTrigger id="contactPreference">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONTACT_PREFERENCES.map((item) => (
                <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <LocationFields
          city={form.city}
          area={form.area}
          errors={errors}
          showConsent
          consent={form.locationVisible}
          onChange={(next) => setForm((current) => ({ ...current, ...next }))}
        />
        <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">I am available to be contacted about matching requests</p>
            <p className="mt-1 text-xs text-muted-foreground">Leave this off until you want to appear in hospital discovery.</p>
          </div>
          <Switch checked={form.availability} onCheckedChange={(checked) => setField('availability', checked)} aria-label="Available for matching requests" />
        </div>
        <Button type="submit" className="w-full" disabled={pending}>{pending ? 'Creating account…' : 'Create donor account'}</Button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        Already registered? <Link className="font-medium text-primary" to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  )
}
