import { Route, Routes } from 'react-router-dom';
import { LandingPage } from '../pages/public/LandingPage.tsx';
import { NotFoundPage } from '../pages/public/NotFoundPage.tsx';

/**
 * Route map. Auth, voter, admin and super-admin routes (with role guards) are added by the
 * frontend owner under pages/{auth,voter,admin,super-admin}.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
