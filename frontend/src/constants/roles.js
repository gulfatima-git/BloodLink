export const ROLES = {
  DONOR: 'donor',
  HOSPITAL: 'hospital',
  ADMIN: 'admin',
}

const ROLE_ALIASES = {
  donor: ROLES.DONOR,
  hospital: ROLES.HOSPITAL,
  'hospital-staff': ROLES.HOSPITAL,
  hospital_staff: ROLES.HOSPITAL,
  admin: ROLES.ADMIN,
  administrator: ROLES.ADMIN,
}

export function normalizeRole(role) {
  if (!role) return ''
  return ROLE_ALIASES[String(role).toLowerCase()] || ''
}

export function homePathForRole(role) {
  const normalized = normalizeRole(role)
  if (normalized === ROLES.DONOR) return '/donor/dashboard'
  if (normalized === ROLES.HOSPITAL) return '/hospital/dashboard'
  if (normalized === ROLES.ADMIN) return '/admin/dashboard'
  return '/login'
}

export function roleLabel(role) {
  const normalized = normalizeRole(role)
  if (normalized === ROLES.DONOR) return 'Donor'
  if (normalized === ROLES.HOSPITAL) return 'Hospital'
  if (normalized === ROLES.ADMIN) return 'Administrator'
  return 'User'
}
