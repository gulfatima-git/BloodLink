import {
  Bell,
  Building2,
  ClipboardPlus,
  Droplet,
  HeartHandshake,
  History,
  LayoutDashboard,
  ClipboardList,
  Map,
  ScrollText,
  Users,
  ListChecks,
  UserRound,
} from 'lucide-react'

export const DONOR_NAV = [
  { to: '/donor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/donor/profile', label: 'Profile', icon: UserRound },
  { to: '/donor/requests', label: 'Blood requests', icon: Droplet, end: true },
  { to: '/donor/responses', label: 'My responses', icon: ListChecks },
  { to: '/donor/donations', label: 'Donation history', icon: History },
  { to: '/donor/notifications', label: 'Notifications', icon: Bell },
]

export const HOSPITAL_NAV = [
  { to: '/hospital/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/hospital/profile', label: 'Hospital profile', icon: Building2 },
  { to: '/hospital/requests', label: 'Blood requests', icon: ClipboardPlus, end: true },
  { to: '/hospital/requests/new', label: 'New request', icon: HeartHandshake },
  { to: '/hospital/notifications', label: 'Notifications', icon: Bell },
]

/**
 * Member 4 adds admin links here. Keep the same shape: { to, label, icon }.
 * Do not remove the dashboard entry; /admin/dashboard is the integration route.
 */
export const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Admin dashboard', icon: LayoutDashboard },
  { to: '/admin/hospitals', label: 'Hospitals', icon: Building2 },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/requests', label: 'Blood requests', icon: ClipboardList },
  { to: '/admin/map', label: 'Donor map', icon: Map },
  { to: '/admin/audit', label: 'Audit log', icon: ScrollText },
]

export function navigationForRole(role) {
  if (role === 'donor') return DONOR_NAV
  if (role === 'hospital') return HOSPITAL_NAV
  if (role === 'admin') return ADMIN_NAV
  return []
}
