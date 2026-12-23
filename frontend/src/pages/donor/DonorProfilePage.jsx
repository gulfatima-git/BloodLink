import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { FormField } from '@/components/common/FormField'
import { LocationFields } from '@/components/common/LocationFields'
import { PageHeader } from '@/components/common/PageHeader'
import { QueryState } from '@/components/common/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useAuth } from '@/context/AuthContext'
import { BLOOD_GROUPS } from '@/constants/bloodGroups'
import { CONTACT_PREFERENCES, contactPreferenceLabel } from '@/constants/contactPreference'
import { locationForArea } from '@/constants/areas'
import * as donorService from '@/services/donorService'
import { getErrorMessage, getFieldErrors } from '@/utils/errors'
import { isMockDataEnabled } from '@/utils/env'
import { formatDateTime } from '@/utils/format'
import { validateDonorProfile } from '@/utils/validators'

export function DonorProfilePage() {
  const { setUser } = useAuth()
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)
  const [savedForm, setSavedForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [pending, setPending] = useState(false)

  async function load() {
    setStatus('loading')
    try {
      const result = await donorService.getMyProfile()
      const profile = result.data
      const nextForm = {
        email: profile.email,
        fullName: profile.fullName,
        phone: profile.phone,
        bloodGroup: profile.donor.bloodGroup,
        city: profile.donor.city,
        area: profile.donor.area,
        contactPreference: profile.donor.contactPreference,
        availability: profile.donor.availability,
        locationVisible: profile.donor.locationVisible,
        consentUpdatedAt: profile.donor.consentUpdatedAt,
      }
      setForm(nextForm)
      setSavedForm(nextForm)
      setStatus('ready')
    } catch (loadError) {
      setError(getErrorMessage(loadError))
      setStatus('error')
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function onSubmit(event) {
    event.preventDefault()
    const location = locationForArea(form.city, form.area)
    const nameOnly = !isMockDataEnabled() && savedForm &&
      Object.keys(form).every((key) => key === 'fullName' || form[key] === savedForm[key])
    const name = form.fullName.trim()
    const nextErrors = nameOnly
      ? (name.length < 3 || name.length > 120 ? { fullName: 'Enter a name of 3 to 120 characters.' } : {})
      : validateDonorProfile({ ...form, location })
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setPending(true)
    try {
      const result = await donorService.updateMyProfile(nameOnly ? { fullName: name } : {
        fullName: form.fullName,
        phone: form.phone,
        bloodGroup: form.bloodGroup,
        city: form.city,
        area: form.area,
        location,
        contactPreference: form.contactPreference,
        availability: form.availability,
        locationVisible: form.locationVisible,
      })
      if (result.data?.role) setUser(result.data)
      else setUser((current) => current && { ...current, ...result.data })
      const updatedForm = {
        ...form,
        fullName: result.data.fullName,
        consentUpdatedAt: result.data.donor.consentUpdatedAt,
      }
      setForm(updatedForm)
      setSavedForm(updatedForm)
      toast.success('Profile saved')
    } catch (saveError) {
      setErrors(getFieldErrors(saveError))
      toast.error(getErrorMessage(saveError))
    } finally {
      setPending(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Donor"
        title="Profile"
        description="Your phone number stays on your account. Hospitals see a short name, area, and distance only when you consent."
      />
      <QueryState status={status} error={error} onRetry={load}>
        {form ? (
          <Card>
            <CardContent className="p-5">
              <form className="space-y-4" onSubmit={onSubmit} noValidate>
                <FormField label="Email" htmlFor="email" hint="Email is the login id and cannot be changed here.">
                  <Input id="email" value={form.email} disabled />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Full name" htmlFor="fullName" error={errors.fullName} required>
                    <Input id="fullName" value={form.fullName} aria-invalid={Boolean(errors.fullName)} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
                  </FormField>
                  <FormField label="Mobile number" htmlFor="phone" error={errors.phone} required>
                    <Input id="phone" value={form.phone} aria-invalid={Boolean(errors.phone)} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Blood group" htmlFor="bloodGroup" error={errors.bloodGroup} required>
                    <Select value={form.bloodGroup} onValueChange={(value) => setForm({ ...form, bloodGroup: value })}>
                      <SelectTrigger id="bloodGroup"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {BLOOD_GROUPS.map((group) => (
                          <SelectItem key={group} value={group}>{group}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField label="Contact preference" htmlFor="contactPreference" error={errors.contactPreference} hint={contactPreferenceLabel(form.contactPreference)} required>
                    <Select value={form.contactPreference} onValueChange={(value) => setForm({ ...form, contactPreference: value })}>
                      <SelectTrigger id="contactPreference"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {CONTACT_PREFERENCES.map((item) => (
                          <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
                <LocationFields
                  city={form.city}
                  area={form.area}
                  errors={errors}
                  showConsent
                  consent={form.locationVisible}
                  onChange={(next) => setForm((current) => ({ ...current, ...next }))}
                />
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium">Available for discovery</p>
                    <p className="text-xs text-muted-foreground">Consent last updated {formatDateTime(form.consentUpdatedAt)}</p>
                  </div>
                  <Switch checked={form.availability} onCheckedChange={(checked) => setForm({ ...form, availability: checked })} aria-label="Available for discovery" />
                </div>
                <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save profile'}</Button>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </QueryState>
    </div>
  )
}
