/**
 * Contact preferences are provisional. The SRS requires the field and says
 * hospital contact happens only through an authorized process.
 */
export const CONTACT_PREFERENCES = [
  {
    value: 'in_app',
    label: 'In the app only',
    description: 'Hospitals coordinate through BloodLink. Your phone number stays hidden.',
  },
  {
    value: 'phone',
    label: 'Phone after verification',
    description: 'A hospital may receive your phone only after an authorized confirmation step.',
  },
  {
    value: 'email',
    label: 'Email after verification',
    description: 'A hospital may receive your email only after an authorized confirmation step.',
  },
]

export function contactPreferenceLabel(value) {
  return CONTACT_PREFERENCES.find((item) => item.value === value)?.label || 'In the app only'
}
