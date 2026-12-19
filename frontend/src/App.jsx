import { Routes, Route } from 'react-router-dom'
import { AppShell } from '@/layouts/AppShell'
import { ProtectedRoute, GuestRoute } from '@/routes/guards'
import { HomePage } from '@/pages/HomePage'
import { LoginChooserPage } from '@/pages/auth/LoginChooserPage'
import { RoleLoginPage } from '@/pages/auth/RoleLoginPage'
import { DonorRegisterPage } from '@/pages/auth/DonorRegisterPage'
import { HospitalRegisterPage } from '@/pages/auth/HospitalRegisterPage'
import { DonorDashboardPage } from '@/pages/donor/DonorDashboardPage'
import { DonorProfilePage } from '@/pages/donor/DonorProfilePage'
import { DonorRequestsPage } from '@/pages/donor/DonorRequestsPage'
import { DonorRequestDetailPage } from '@/pages/donor/DonorRequestDetailPage'
import { DonorResponsesPage } from '@/pages/donor/DonorResponsesPage'
import { DonorDonationsPage } from '@/pages/donor/DonorDonationsPage'
import { HospitalDashboardPage } from '@/pages/hospital/HospitalDashboardPage'
import { HospitalProfilePage } from '@/pages/hospital/HospitalProfilePage'
import { HospitalRequestsPage } from '@/pages/hospital/HospitalRequestsPage'
import { HospitalRequestFormPage } from '@/pages/hospital/HospitalRequestFormPage'
import { HospitalRequestDetailPage } from '@/pages/hospital/HospitalRequestDetailPage'
import { NotificationsPage } from '@/pages/NotificationsPage'
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage'
import { AdminHospitalsPage } from '@/pages/admin/AdminHospitalsPage'
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage'
import { AdminRequestsPage } from '@/pages/admin/AdminRequestsPage'
import { AdminAuditPage } from '@/pages/admin/AdminAuditPage'
import { AdminMapPage } from '@/pages/admin/AdminMapPage'
import { UnauthorizedPage } from '@/pages/UnauthorizedPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { ROLES } from '@/constants/roles'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginChooserPage />} />
        <Route path="/login/:portal" element={<RoleLoginPage />} />
        <Route path="/register/donor" element={<DonorRegisterPage />} />
        <Route path="/register/hospital" element={<HospitalRegisterPage />} />
      </Route>
      <Route element={<ProtectedRoute roles={[ROLES.DONOR]} />}>
        <Route element={<AppShell />}>
          <Route path="/donor/dashboard" element={<DonorDashboardPage />} />
          <Route path="/donor/profile" element={<DonorProfilePage />} />
          <Route path="/donor/requests" element={<DonorRequestsPage />} />
          <Route path="/donor/requests/:requestId" element={<DonorRequestDetailPage />} />
          <Route path="/donor/responses" element={<DonorResponsesPage />} />
          <Route path="/donor/donations" element={<DonorDonationsPage />} />
          <Route path="/donor/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute roles={[ROLES.HOSPITAL]} />}>
        <Route element={<AppShell />}>
          <Route path="/hospital/dashboard" element={<HospitalDashboardPage />} />
          <Route path="/hospital/profile" element={<HospitalProfilePage />} />
          <Route path="/hospital/requests" element={<HospitalRequestsPage />} />
          <Route path="/hospital/requests/new" element={<HospitalRequestFormPage />} />
          <Route path="/hospital/requests/:requestId" element={<HospitalRequestDetailPage />} />
          <Route path="/hospital/requests/:requestId/edit" element={<HospitalRequestFormPage />} />
          <Route path="/hospital/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute roles={[ROLES.ADMIN]} />}>
        <Route element={<AppShell />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/hospitals" element={<AdminHospitalsPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/requests" element={<AdminRequestsPage />} />
          <Route path="/admin/map" element={<AdminMapPage />} />
          <Route path="/admin/audit" element={<AdminAuditPage />} />
        </Route>
      </Route>
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
