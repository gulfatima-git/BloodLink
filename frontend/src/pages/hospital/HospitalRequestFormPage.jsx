import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { FormField } from '@/components/common/FormField'
import { LocationFields } from '@/components/common/LocationFields'
import { PageHeader } from '@/components/common/PageHeader'
import { QueryState } from '@/components/common/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/context/AuthContext'
import { BLOOD_GROUPS } from '@/constants/bloodGroups'
import { URGENCY_LEVELS } from '@/constants/urgency'
import { locationForArea } from '@/constants/areas'
import * as requestService from '@/services/requestService'
import { getErrorMessage, getFieldErrors } from '@/utils/errors'
import { toDateTimeLocal } from '@/utils/format'
import { validateBloodRequest } from '@/utils/validators'

function defaultExpiry() {
  const date = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
  date.setMinutes(0, 0, 0)
  return toDateTimeLocal(date.toISOString())
}

export function HospitalRequestFormPage() {
  const { requestId } = useParams()
  const editing = Boolean(requestId)
  const navigate = useNavigate()
  const { user } = useAuth()
  const approved = user?.hospital?.approvalStatus === 'approved'
  const [status, setStatus] = useState(editing ? 'loading' : 'ready')
  const [error, setError] = useState('')
  const [storedStatus, setStoredStatus] = useState('draft')
  const [form, setForm] = useState({
    bloodGroup: '',
    units: '1',
    urgency: 'urgent',
    city: user?.hospital?.city || 'Karachi',
    area: user?.hospital?.area || 'Liaquatabad',
    expiresAt: defaultExpiry(),
    notes: '',
  })
  const [errors, setErrors] = useState({})
  const [pending, setPending] = useState('')

  useEffect(() => {
    if (!editing) return undefined
    let active = true
    async function load() {
      try {
        const result = await requestService.getRequest(requestId)
        if (!active) return
        const request = result.data
        if (request.status !== 'draft' && request.status !== 'open') {
          setError('Only draft and open requests can be edited.')
          setStatus('error')
          return
        }
        setStoredStatus(request.storedStatus)
        setForm({
          bloodGroup: request.bloodGroup,
          units: String(request.units),
          urgency: request.urgency,
          city: request.city,
          area: request.area,
          expiresAt: toDateTimeLocal(request.expiresAt),
          notes: request.notes || '',
        })
        setStatus('ready')
      } catch (loadError) {
        if (!active) return
        setError(getErrorMessage(loadError))
        setStatus('error')
      }
    }
    load()
    return () => {
      active = false
    }
  }, [editing, requestId])

  async function save(publish) {
    const location = locationForArea(form.city, form.area)
    const payload = {
      ...form,
      units: Number(form.units),
      location,
      expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : '',
    }
    const nextErrors = validateBloodRequest(payload, { publishing: publish })
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    if (publish && !approved) {
      toast.error('This hospital cannot publish until an administrator approves it.')
      return
    }
    setPending(publish ? 'publish' : 'draft')
    try {
      const body = { ...payload, status: publish ? 'open' : storedStatus === 'open' ? 'open' : 'draft' }
      const result = editing
        ? await requestService.updateRequest(requestId, body)
        : await requestService.createRequest(body)
      toast.success(result.message || (publish ? 'Request published' : 'Draft saved'))
      navigate(`/hospital/requests/${result.data.id}`)
    } catch (saveError) {
      setErrors(getFieldErrors(saveError))
      toast.error(getErrorMessage(saveError))
    } finally {
      setPending('')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Hospital"
        title={editing ? 'Edit request' : 'New blood request'}
        description="Required fields are blood group, units, urgency, location, and expiry. Do not enter a real patient name."
        actions={
          <Button asChild variant="outline">
            <Link to="/hospital/requests">Back to requests</Link>
          </Button>
        }
      />
      {!approved ? (
        <p className="mb-4 rounded-lg border border-amber-700/30 bg-amber-500/10 p-3 text-sm" role="status">
          Approval is pending. You can save a draft. Publish stays disabled until the hospital is approved.
        </p>
      ) : null}
      <QueryState status={status} error={error} onRetry={() => window.location.reload()}>
        <Card>
          <CardContent className="p-5">
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                save(false)
              }}
              noValidate
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="Blood group" htmlFor="bloodGroup" error={errors.bloodGroup} required>
                  <Select value={form.bloodGroup || undefined} onValueChange={(value) => setForm({ ...form, bloodGroup: value })} disabled={storedStatus === 'open'}>
                    <SelectTrigger id="bloodGroup" aria-invalid={Boolean(errors.bloodGroup)}>
                      <SelectValue placeholder="Select group" />
                    </SelectTrigger>
                    <SelectContent>
                      {BLOOD_GROUPS.map((group) => <SelectItem key={group} value={group}>{group}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="Units" htmlFor="units" error={errors.units} required hint="Whole number from 1 to 20.">
                  <Input id="units" inputMode="numeric" value={form.units} aria-invalid={Boolean(errors.units)} onChange={(event) => setForm({ ...form, units: event.target.value })} />
                </FormField>
                <FormField label="Urgency" htmlFor="urgency" error={errors.urgency} required>
                  <Select value={form.urgency} onValueChange={(value) => setForm({ ...form, urgency: value })}>
                    <SelectTrigger id="urgency"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {URGENCY_LEVELS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
              <FormField label="Expiry" htmlFor="expiresAt" error={errors.expiresAt} required hint="Must be in the future before publishing, and within 30 days.">
                <Input id="expiresAt" type="datetime-local" value={form.expiresAt} aria-invalid={Boolean(errors.expiresAt)} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} />
              </FormField>
              <LocationFields city={form.city} area={form.area} errors={errors} onChange={(next) => setForm((current) => ({ ...current, ...next }))} />
              <FormField label="Note" htmlFor="notes" error={errors.notes} hint="Synthetic context only. No patient identifiers.">
                <Textarea id="notes" value={form.notes} maxLength={300} aria-invalid={Boolean(errors.notes)} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
              </FormField>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="outline" disabled={pending !== ''}>
                  {pending === 'draft' ? 'Saving…' : storedStatus === 'open' ? 'Save changes' : 'Save draft'}
                </Button>
                {storedStatus === 'open' ? null : (
                  <Button type="button" disabled={pending !== '' || !approved} onClick={() => save(true)}>
                    {pending === 'publish' ? 'Publishing…' : 'Publish request'}
                  </Button>
                )}
              </div>
              {storedStatus === 'open' ? (
                <p className="text-xs text-muted-foreground">Blood group stays locked after publishing. Use cancel on the detail page to close the request.</p>
              ) : null}
            </form>
          </CardContent>
        </Card>
      </QueryState>
    </div>
  )
}
