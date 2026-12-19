import { Building2, HeartHandshake, ShieldCheck } from 'lucide-react'
import { ROLES } from '@/constants/roles'

// One entry per sign-in page. `key` is the URL: /login/donor, /login/hospital, /login/admin
export const LOGIN_PORTALS = [
  {
    key: 'donor',
    role: ROLES.DONOR,
    icon: HeartHandshake,
    label: 'Donor',
    description: 'Respond to blood requests near you and manage your availability.',
    title: 'Donor sign-in',
    subtitle: 'Sign in to see requests near you and respond.',
    demoEmails: ['donor@bloodlink.demo'],
  },
  {
    key: 'hospital',
    role: ROLES.HOSPITAL,
    icon: Building2,
    label: 'Hospital staff',
    description: 'Publish blood requests and review donor responses.',
    title: 'Hospital staff sign-in',
    subtitle: 'Sign in to manage your hospital’s blood requests.',
    demoEmails: ['hospital@bloodlink.demo', 'pending@bloodlink.demo'],
  },
  {
    key: 'admin',
    role: ROLES.ADMIN,
    icon: ShieldCheck,
    label: 'Administrator',
    description: 'Approve hospitals, moderate requests and view analytics.',
    title: 'Administrator sign-in',
    subtitle: 'Restricted to BloodLink administrators.',
    demoEmails: ['admin@bloodlink.demo'],
  },
]
