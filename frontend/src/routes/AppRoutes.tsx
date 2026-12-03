import { Route, Routes, useParams } from 'react-router-dom';
import { I18nProvider } from '../i18n/I18nContext';
import { LandingPage } from '../pages/public/LandingPage.tsx';
import { NotFoundPage } from '../pages/public/NotFoundPage.tsx';
import { AuthProvider, RoleGuard } from '../context/AuthContext';
import { LoginPage, OtpPage } from '../pages/auth/AuthPages';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { ResultsPage, VoterHome, VotingPage } from '../pages/voter/VoterPages';
import {
  AdminOverview,
  AdminResultsPage,
  CandidatesAdminPage,
  ElectionsPage,
  VotersAdminPage,
} from '../pages/admin/AdminPages';
import {
  AdministratorsPage,
  OrganizationsPage,
  SuperOverview,
} from '../pages/super-admin/SuperAdminPages';

/**
 * Route map. Auth, voter, admin and super-admin routes (with role guards) are added by the
 * frontend owner under pages/{auth,voter,admin,super-admin}.
 */
export function AppRoutes() {
  return (
    <I18nProvider>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/verify-otp" element={<OtpPage />} />
          <Route element={<RoleGuard role="VOTER" />}>
            <Route element={<DashboardLayout />}>
              <Route path="/voter" element={<VoterHome />} />
              <Route path="/voter/elections/:id" element={<VotingRoute />} />
              <Route path="/voter/elections/:id/results" element={<ResultsPage />} />
            </Route>
          </Route>
          <Route element={<RoleGuard role="ADMIN" />}>
            <Route element={<DashboardLayout />}>
              <Route path="/admin" element={<AdminOverview />} />
              <Route path="/admin/elections" element={<ElectionsPage />} />
              <Route path="/admin/candidates" element={<CandidatesAdminPage />} />
              <Route path="/admin/voters" element={<VotersAdminPage />} />
              <Route path="/admin/results" element={<AdminResultsPage />} />
            </Route>
          </Route>
          <Route element={<RoleGuard role="SUPER_ADMIN" />}>
            <Route element={<DashboardLayout />}>
              <Route path="/super-admin" element={<SuperOverview />} />
              <Route path="/super-admin/organizations" element={<OrganizationsPage />} />
              <Route path="/super-admin/administrators" element={<AdministratorsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </I18nProvider>
  );
}
function VotingRoute() {
  const { id } = useParams();
  return <VotingPage key={id} />;
}
