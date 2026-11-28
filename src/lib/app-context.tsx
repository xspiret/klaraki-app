import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isDemo } from './supabase';
import { loadTenant, myTrees, type MyTree } from './api';
import type { Tenant } from './types';

type Ctx = {
  tenant: Tenant | null;
  signedIn: boolean;
  trees: MyTree[] | null;
  current: MyTree | null;
  setCurrent: (treeId: string) => void;
  reload: () => Promise<void>;
};

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [trees, setTrees] = useState<MyTree[] | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);

  useEffect(() => {
    loadTenant().then((t) => {
      setTenant(t);
      document.documentElement.style.setProperty('--accent', t.accent_color);
      document.title = `${t.name} · My Tree`;
    });
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const signedIn = isDemo || !!session;

  const reload = useCallback(async () => {
    if (!signedIn) { setTrees(null); return; }
    const list = await myTrees();
    setTrees(list);
    setCurrentId((id) => id && list.some((t) => t.tree.id === id) ? id : list[0]?.tree.id ?? null);
  }, [signedIn]);

  useEffect(() => { reload(); }, [reload]);

  const current = trees?.find((t) => t.tree.id === currentId) ?? null;

  return (
    <AppCtx.Provider value={{ tenant, signedIn, trees, current, setCurrent: setCurrentId, reload }}>
      {children}
    </AppCtx.Provider>
  );
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
}
