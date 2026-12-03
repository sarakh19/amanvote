import { createContext, useContext } from 'react';
import type { AuthTokenData, AuthUser, Role } from '../types/api';
export const AuthContext = createContext<{
  user: AuthUser | null;
  login: (value: AuthTokenData) => void;
  logout: () => void;
  sessionMessage: string;
}>({ user: null, login: () => {}, logout: () => {}, sessionMessage: '' });
export function useAuth() {
  return useContext(AuthContext);
}
export function home(role: Role) {
  return role === 'SUPER_ADMIN' ? '/super-admin' : role === 'ADMIN' ? '/admin' : '/voter';
}
