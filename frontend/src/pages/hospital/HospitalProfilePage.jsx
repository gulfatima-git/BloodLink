import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { FormField } from '@/components/common/FormField'
import { LocationFields } from '@/components/common/LocationFields'
import { PageHeader } from '@/components/common/PageHeader'
import { ApprovalBadge } from '@/components/common/StatusBadge'
import { QueryState } from '@/components/common/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/context/AuthContext'
import { locationForArea } from '@/constants/areas'
import * as hospitalService from '@/services/hospitalService'
import { getErrorMessage, getFieldErrors } from '@/utils/errors'
import { validateHospitalProfile } from '@/utils/validators'

export function HospitalProfilePage() {
  const { setUser } = useAuth()
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [pending, setPending] = useState(false)

  async function load() {
    setStatus('loading')
    try {
      const result = await hospitalService.getMyHospital()
      const profile = result.data
      setForm({
        email: profile.email,
        fullName: profile.fullName,
        hospitalName: profile.hospital.name,
        phone: profile.phone,
        address: profile.hospital.address,
        city: profile.hospital.city,
        area: profile.hospital.area,
        licenseNumber: profile.hospital.licenseNumber,
        approvalStatus: profile.hospital.approvalStatus,
      })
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
    const nextErrors = validateHospitalProfile({ ...form, location })
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setPending(true)
    try {
      const result = await hospitalService.updateMyHospital({
        fullName: form.fullName,
        hospitalName: form.hospitalName,
        phone: form.phone,
        address: form.address,
        city: form.city,
        area: form.area,
        location,
        licenseNumber: form.licenseNumber,
      })
      setUser(result.data)
      toast.success('Hospital profile saved')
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
        eyebrow="Hospital"
        title="Hospital profile"
        description="Approval status is read-only. An administrator changes it on the backend."
      />
      <QueryState status={status} error={error} onRetry={load}>
        {form ? (
          <Card>
            <CardContent className="space-y-4 p-5">
              <ApprovalBadge status={form.approvalStatus} />
              <form className="space-y-4" onSubmit={onSubmit} noValidate>
                <FormField label="Login email" htmlFor="email" hint="Email stays fixed after registration.">
                  <Input id="email" value={form.email} disabled />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Staff contact" htmlFor="fullName" error={errors.fullName} required>
                    <Input id="fullName" value={form.fullName} aria-invalid={Boolean(errors.fullName)} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
                  </FormField>
                  <FormField label="Hospital name" htmlFor="hospitalName" error={errors.hospitalName} required>
                    <Input id="hospitalName" value={form.hospitalName} aria-invalid={Boolean(errors.hospitalName)} onChange={(event) => setForm({ ...form, hospitalName: event.target.value })} />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Phone" htmlFor="phone" error={errors.phone} required>
                    <Input id="phone" value={form.phone} aria-invalid={Boolean(errors.phone)} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                  </FormField>
                  <FormField label="Licence number" htmlFor="licenseNumber" error={errors.licenseNumber} required>
                    <Input id="licenseNumber" value={form.licenseNumber} aria-invalid={Boolean(errors.licenseNumber)} onChange={(event) => setForm({ ...form, licenseNumber: event.target.value })} />
                  </FormField>
                </div>
                <FormField label="Address" htmlFor="address" error={errors.address} required>
                  <Textarea id="address" value={form.address} aria-invalid={Boolean(errors.address)} onChange={(event) => setForm({ ...form, address: event.target.value })} />
                </FormField>
                <LocationFields city={form.city} area={form.area} errors={errors} onChange={(next) => setForm((current) => ({ ...current, ...next }))} />
                <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save profile'}</Button>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </QueryState>
    </div>
  )
}
