import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, apiClient, json, request } from '../../lib/api-client';
import type { User } from '../../lib/domain';

type Auth = { user: User | null; loading: boolean; signIn: (username: string, password: string) => Promise<void>; signOut: () => Promise<void>; clear: () => void };
const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const clear = () => setUser(null);
    window.addEventListener('session-ended', clear);
    apiClient<User>('/me', { signal: controller.signal }).then(setUser).catch(() => undefined).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => { controller.abort(); window.removeEventListener('session-ended', clear); };
  }, []);

  const signIn = async (username: string, password: string) => {
    await request('/sanctum/csrf-cookie');
    setUser(await apiClient<User>('/login', json('POST', { username, password })));
  };
  const signOut = async () => {
    try { await apiClient('/logout', json('POST')); }
    catch (error) { if (!(error instanceof ApiError) || ![401, 419].includes(error.status)) throw error; }
    setUser(null);
  };
  return <AuthContext.Provider value={{ user, loading, signIn, signOut, clear: () => setUser(null) }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('AuthProvider diperlukan.');
  return auth;
}
