import { FormField } from '@/components/common/FormField'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { areasForCity, CITIES, locationForArea } from '@/constants/areas'
import { formatCoordinates } from '@/utils/format'

export function LocationFields({
  city,
  area,
  onChange,
  errors = {},
  showConsent = false,
  consent = false,
  consentLabel = 'Share approximate location with approved hospitals',
  consentHint = 'Turn this on only if discovery may use your area. Exact home coordinates are not shown to hospitals.',
}) {
  const areas = areasForCity(city)
  const location = locationForArea(city, area)

  function update(next) {
    const nextCity = next.city ?? city
    const nextArea = next.area ?? area
    onChange({
      city: nextCity,
      area: nextArea,
      location: locationForArea(nextCity, nextArea),
      ...next,
    })
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="City" htmlFor="city" error={errors.city} required>
          <Select
            value={city || undefined}
            onValueChange={(value) => {
              const firstArea = areasForCity(value)[0]?.name || ''
              update({ city: value, area: firstArea })
            }}
          >
            <SelectTrigger id="city" aria-invalid={Boolean(errors.city)}>
              <SelectValue placeholder="Select a city" />
            </SelectTrigger>
            <SelectContent>
              {CITIES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Approximate area" htmlFor="area" error={errors.area || errors.location} required>
          <Select value={area || undefined} onValueChange={(value) => update({ area: value })} disabled={!city}>
            <SelectTrigger id="area" aria-invalid={Boolean(errors.area || errors.location)}>
              <SelectValue placeholder="Select an area" />
            </SelectTrigger>
            <SelectContent>
              {areas.map((item) => (
                <SelectItem key={item.name} value={item.name}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>
      <p className="text-xs text-muted-foreground">
        GeoJSON Point, longitude then latitude: {location ? formatCoordinates(location) : 'Choose an area to fill coordinates.'}
      </p>
      {showConsent ? (
        <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">{consentLabel}</p>
            <p className="mt-1 text-xs text-muted-foreground">{consentHint}</p>
          </div>
          <Switch checked={consent} onCheckedChange={(checked) => onChange({ city, area, location, locationVisible: checked })} aria-label={consentLabel} />
        </div>
      ) : null}
    </div>
  )
}
