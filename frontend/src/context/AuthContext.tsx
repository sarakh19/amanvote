import { AuthContext, home, useAuth } from '../hooks/useAuth';
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import type { AuthUser, Role } from '../types/api';
import { setAuthToken } from '../services/apiClient';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  function logout() {
    setAuthToken(null);
    setUser(null);
  }
  useEffect(() => {
    window.addEventListener('amanvote:logout', logout);
    return () => window.removeEventListener('amanvote:logout', logout);
  }, []);
  return (
    <AuthContext.Provider
      value={{
        user,
        login: (value) => {
          setAuthToken(value.token);
          setUser(value.user);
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
