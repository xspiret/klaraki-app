import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isDemo } from './supabase';
import { loadTenant, myTrees, type MyTree } from './api';
import type { Tenant, Tree } from './types';

type Ctx = {
  tenant: Tenant | null;
  signedIn: boolean;
  user: { email: string; name: string } | null;
  /** true while the person is setting a new password after a reset */
  recovering: boolean;
  setRecovering: (v: boolean) => void;
  demoSignIn: (v: boolean) => void;
  loadFailed: boolean;
  trees: MyTree[] | null;
  current: MyTree | null;
  setCurrent: (treeId: string) => void;
  reload: () => Promise<void>;
  patchTenant: (p: Partial<Tenant>) => void;
  /** The owner looking at a customer's tree the way the customer sees it. Read only. */
  viewing: Tree | null;
  viewAs: (tree: Tree | null) => void;
};

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [trees, setTrees] = useState<MyTree[] | null>(null);
  const [ready, setReady] = useState(isDemo);
  const [demoIn, demoSignIn] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [viewing, viewAs] = useState<Tree | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);

  useEffect(() => {
    loadTenant().then((t) => {
      setTenant(t);
      document.documentElement.style.setProperty('--accent', t.accent_color);
      document.title = `${t.name} · My Tree`;
    }).catch(() => setLoadFailed(true));
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const signedIn = isDemo ? demoIn : !!session;
  const uid = session?.user.id;

  const reload = useCallback(async () => {
    if (!signedIn) { setTrees(null); return; }
    let list: MyTree[];
    try { list = await myTrees(); setLoadFailed(false); } catch { setLoadFailed(true); return; }
    setTrees(list);
    setCurrentId((id) => id && list.some((t) => t.tree.id === id) ? id : list[0]?.tree.id ?? null);
  }, [signedIn, uid]);

  useEffect(() => { reload(); }, [reload]);

  useEffect(() => { viewAs(null); }, [uid]);
  const seen: MyTree | null = viewing && { tree: viewing, adoption: { tree_id: viewing.id, role: 'owner', gift_from: null, gift_note: null, unwrapped_at: null, created_at: viewing.adopted_on } };
  const current = seen ?? trees?.find((t) => t.tree.id === currentId) ?? null;

  const user = isDemo ? { email: 'you@example.com', name: 'Demo' }
    : session ? { email: session.user.email ?? '', name: (session.user.user_metadata?.name as string) ?? '' } : null;

  return (
    <AppCtx.Provider value={{ tenant: ready ? tenant : null, signedIn, user, recovering, setRecovering, demoSignIn, loadFailed, viewing, viewAs, trees: seen ? [seen] : trees, current, setCurrent: setCurrentId, reload, patchTenant: (p) => setTenant((t) => (t ? { ...t, ...p } : t)) }}>
      {children}
    </AppCtx.Provider>
  );
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
}
