import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = cargando
  const [profile, setProfile] = useState(undefined);

  useEffect(() => {
    if (!supabase) { setSession(null); return; }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const uid = session?.user?.id;

  const loadProfile = useCallback(async () => {
    if (!uid) { setProfile(session === undefined ? undefined : null); return; }
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile(data || null);
  }, [uid, session]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  const value = useMemo(
    () => ({
      session,
      profile,
      isAdmin: profile?.rol === 'admin' && profile?.activo === true,
      reloadProfile: loadProfile,
      signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
      signOut: () => supabase.auth.signOut(),
    }),
    [session, profile, loadProfile]
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
