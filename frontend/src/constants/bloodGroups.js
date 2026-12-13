export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

export function isBloodGroup(value) {
  return BLOOD_GROUPS.includes(value)
}
