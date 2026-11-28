import { supabase } from './supabase';
import { demoAdoption, demoMessages, demoTenant, demoTree, demoUpdates } from './demo';
import type { Adoption, Message, Tenant, Tree, Update } from './types';

export type MyTree = { tree: Tree; adoption: Adoption };

const DEFAULT_SLUG = (import.meta.env.VITE_TENANT_SLUG as string | undefined) ?? 'klaraki';

/** The grove this app is branded for: matched by domain, else the default slug. */
export async function loadTenant(): Promise<Tenant> {
  if (!supabase) return demoTenant;
  const host = window.location.hostname;
  const byDomain = await supabase.from('tenants').select('*').contains('domains', [host]).maybeSingle();
  if (byDomain.data) return byDomain.data as Tenant;
  const bySlug = await supabase.from('tenants').select('*').eq('slug', DEFAULT_SLUG).maybeSingle();
  return (bySlug.data as Tenant) ?? demoTenant;
}

export function photoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http') || path.startsWith('/')) return path;
  return supabase ? supabase.storage.from('grove-photos').getPublicUrl(path).data.publicUrl : null;
}

// ───────── auth ─────────
export async function signInWithEmail(email: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
  if (error) throw error;
}

export async function signOut() {
  await supabase?.auth.signOut();
}

// ───────── family ─────────
const demoState = { unwrapped: false, updates: demoUpdates.map((u) => ({ ...u })), messages: [...demoMessages] };

export async function myTrees(): Promise<MyTree[]> {
  if (!supabase) return [{ tree: demoTree, adoption: { ...demoAdoption, unwrapped_at: demoState.unwrapped ? new Date().toISOString() : null } }];
  const { data, error } = await supabase
    .from('adoptions')
    .select('tree_id, gift_from, gift_note, unwrapped_at, created_at, trees(*)')
    .order('created_at');
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ tree: r.trees as Tree, adoption: r as Adoption }));
}

export async function claimTree(code: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('claim_tree', { claim_code: code });
  if (error) throw new Error(error.message.includes('not found') ? 'We couldn’t find that code. Check the certificate or gift email.' : error.message);
}

export async function markUnwrapped(treeId: string): Promise<void> {
  if (!supabase) { demoState.unwrapped = true; return; }
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  await supabase.from('adoptions').update({ unwrapped_at: new Date().toISOString() })
    .eq('tree_id', treeId).eq('user_id', data.user.id);
}

export async function treeUpdates(tree: Tree): Promise<Update[]> {
  if (!supabase) return demoState.updates;
  const me = (await supabase.auth.getUser()).data.user?.id;
  const { data, error } = await supabase
    .from('updates')
    .select('id, moment, title, body, photo, author, created_at, reactions(user_id)')
    .eq('tenant_id', tree.tenant_id)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []).map((u: any) => ({
    ...u,
    hearts: u.reactions?.length ?? 0,
    hearted: !!u.reactions?.some((r: any) => r.user_id === me)
  }));
}

export async function toggleHeart(update: Update): Promise<void> {
  if (!supabase) {
    const u = demoState.updates.find((x) => x.id === update.id);
    if (u) { u.hearted = !u.hearted; u.hearts += u.hearted ? 1 : -1; }
    return;
  }
  const me = (await supabase.auth.getUser()).data.user?.id;
  if (!me) return;
  if (update.hearted) await supabase.from('reactions').delete().eq('update_id', update.id).eq('user_id', me);
  else await supabase.from('reactions').insert({ update_id: update.id, user_id: me });
}

export async function treeMessages(treeId: string): Promise<Message[]> {
  if (!supabase) return demoState.messages;
  const { data, error } = await supabase.from('messages').select('id, from_grove, body, created_at')
    .eq('tree_id', treeId).order('created_at');
  if (error) throw error;
  return data as Message[];
}

export async function sendMessage(tree: Tree, body: string): Promise<void> {
  const text = body.trim();
  if (!text) return;
  if (!supabase) {
    demoState.messages.push({ id: crypto.randomUUID(), from_grove: false, body: text, created_at: new Date().toISOString() });
    return;
  }
  const me = (await supabase.auth.getUser()).data.user?.id;
  const { error } = await supabase.from('messages').insert({ tenant_id: tree.tenant_id, tree_id: tree.id, sender: me, body: text });
  if (error) throw error;
}

export function onNewMessages(treeId: string, cb: () => void): () => void {
  if (!supabase) return () => {};
  const ch = supabase.channel(`messages:${treeId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `tree_id=eq.${treeId}` }, cb)
    .subscribe();
  return () => { supabase?.removeChannel(ch); };
}

// ───────── live weather at the tree (Open-Meteo, free, no key) ─────────
export type Weather = { temp: number; label: string };
const WMO: Record<number, string> = { 0: 'Clear sky', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog',
  51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Snow', 80: 'Showers',
  81: 'Showers', 82: 'Heavy showers', 95: 'Thunderstorm' };

export async function weatherAt(lat: number, lng: number): Promise<Weather | null> {
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code`);
    const j = await r.json();
    return { temp: Math.round(j.current.temperature_2m), label: WMO[j.current.weather_code as number] ?? 'Outside' };
  } catch { return null; }
}

// ───────── producer ─────────
export async function isProducer(tenant: Tenant): Promise<boolean> {
  if (!supabase) return true;
  const me = (await supabase.auth.getUser()).data.user?.id;
  if (!me) return false;
  const { data } = await supabase.from('tenant_members').select('role').eq('tenant_id', tenant.id).eq('user_id', me).maybeSingle();
  return !!data;
}

export async function tenantTrees(tenant: Tenant): Promise<Tree[]> {
  if (!supabase) return [demoTree];
  const { data, error } = await supabase.from('trees').select('*').eq('tenant_id', tenant.id).order('number');
  if (error) throw error;
  return data as Tree[];
}

export async function postUpdate(tenant: Tenant, u: { moment: string; title: string; body: string; author: string; photo: File | null; treeIds: string[] }) {
  if (!supabase) {
    demoState.updates.unshift({ id: crypto.randomUUID(), moment: u.moment, title: u.title, body: u.body, author: u.author,
      photo: u.photo ? URL.createObjectURL(u.photo) : null, created_at: new Date().toISOString(), hearts: 0, hearted: false });
    return;
  }
  let photo: string | null = null;
  if (u.photo) {
    const path = `${tenant.id}/${Date.now()}-${u.photo.name.replace(/[^\w.-]/g, '_')}`;
    const up = await supabase.storage.from('grove-photos').upload(path, u.photo, { contentType: u.photo.type });
    if (up.error) throw up.error;
    photo = path;
  }
  const ins = await supabase.from('updates').insert({ tenant_id: tenant.id, moment: u.moment, title: u.title, body: u.body, author: u.author, photo })
    .select('id').single();
  if (ins.error) throw ins.error;
  if (u.treeIds.length) {
    const r = await supabase.from('update_trees').insert(u.treeIds.map((tree_id) => ({ update_id: ins.data.id, tree_id })));
    if (r.error) throw r.error;
  }
}

export async function saveBrand(tenant: Tenant, patch: Partial<Tenant>) {
  if (!supabase) { Object.assign(demoTenant, patch); return; }
  const { error } = await supabase.from('tenants').update(patch).eq('id', tenant.id);
  if (error) throw error;
}
