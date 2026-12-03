import { ar } from '../i18n/ar';
import { AuthContext, home, useAuth } from '../hooks/useAuth';
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import type { AuthUser, Role } from '../types/api';
import { setAuthToken } from '../services/apiClient';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionMessage, setSessionMessage] = useState('');
  function logout() {
    setAuthToken(null);
    setUser(null);
    setSessionMessage('');
  }
  useEffect(() => {
    function expired(event: Event) {
      logout();
      setSessionMessage(
        (event as CustomEvent).detail === 'ORGANIZATION_SUSPENDED'
          ? ar.theOrganizationHasBeenSuspendedContactThe
          : ar.yourSessionHasExpiredLogInAgain,
      );
    }
    window.addEventListener('amanvote:logout', expired);
    return () => window.removeEventListener('amanvote:logout', expired);
  }, []);
  return (
    <AuthContext.Provider
      value={{
        user,
        sessionMessage,
        login: (value) => {
          setAuthToken(value.token);
          setUser(value.user);
          setSessionMessage('');
        },
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export function RoleGuard({ role }: { role: Role }) {
  const { user } = useAuth();
  return !user ? (
    <Navigate to="/login" replace />
  ) : user.role !== role ? (
    <Navigate to={home(user.role)} replace />
  ) : (
    <Outlet />
  );
}
