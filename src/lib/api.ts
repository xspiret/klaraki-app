import { supabase } from './supabase';
import { demoAdoption, demoMessages, demoOrders, demoProducts, demoRates, demoTenant, demoTree, demoUpdates } from './demo';
import type { Adoption, Message, Order, Product, QuickReply, Rate, Tenant, Thread, Tree, Update } from './types';

export type MyTree = { tree: Tree; adoption: Adoption };

const DEFAULT_SLUG = (import.meta.env.VITE_TENANT_SLUG as string | undefined) ?? 'klaraki';

/** The grove this app is branded for: matched by domain, else the default slug. */
export async function loadTenant(): Promise<Tenant> {
  if (!supabase) return demoTenant;
  const host = window.location.hostname;
  const byDomain = await supabase.from('tenants').select('*').contains('domains', [host]).maybeSingle();
  if (byDomain.data) return byDomain.data as Tenant;
  const bySlug = await supabase.from('tenants').select('*').eq('slug', DEFAULT_SLUG).maybeSingle();
  if (!bySlug.data) throw new Error('tenant not found');
  return bySlug.data as Tenant;
}

export function photoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:|blob:|\/)/.test(path)) return path;
  return supabase ? supabase.storage.from('grove-photos').getPublicUrl(path).data.publicUrl : null;
}

// ───────── auth ─────────
/** Error codes the screens know how to explain. */
export class AppError extends Error { constructor(public code: string) { super(code); } }

function authFail(e: { code?: string; status?: number; message: string }): never {
  if (e.status === 429 || e.code?.includes('rate_limit')) throw new AppError('too_many');
  throw new AppError(e.code ?? 'unknown');
}
const redirect = () => ({ emailRedirectTo: window.location.origin });

export async function signUp(email: string, password: string, name: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.signUp({ email, password, options: { data: { name }, ...redirect() } });
  if (error) authFail(error);
}
export async function resendCode(email: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.resend({ type: 'signup', email, options: redirect() });
  if (error) authFail(error);
}
export async function verifyCode(email: string, token: string, type: 'signup' | 'recovery') {
  if (!supabase) return;
  const { error } = await supabase.auth.verifyOtp({ email, token, type });
  if (error) authFail(error);
}
export async function signIn(email: string, password: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) authFail(error);
}
export async function requestReset(email: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
  if (error) authFail(error);
}
/** After a change, every other device is signed out. */
export async function setPassword(password: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.updateUser({ password });
  if (error) authFail(error);
  await supabase.auth.signOut({ scope: 'others' });
}
export async function changePassword(email: string, current: string, next: string) {
  if (!supabase) return;
  await signIn(email, current);
  await setPassword(next);
}
export async function signOut(everywhere = false) {
  await supabase?.auth.signOut({ scope: everywhere ? 'global' : 'local' });
}
export async function deleteAccount() {
  if (!supabase) return;
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw new AppError('unknown');
  await supabase.auth.signOut({ scope: 'local' });
}

// ───────── family ─────────
const demoState = { unwrapped: false, updates: demoUpdates.map((u) => ({ ...u })), messages: [...demoMessages] };

export async function myTrees(): Promise<MyTree[]> {
  if (!supabase) return [{ tree: { ...demoTree }, adoption: { ...demoAdoption, unwrapped_at: demoState.unwrapped ? new Date().toISOString() : null } }];
  await supabase.rpc('link_my_trees'); // trees bought with this (confirmed) email
  const me = (await supabase.auth.getSession()).data.session?.user.id;
  const { data, error } = await supabase
    .from('adoptions')
    .select('tree_id, role, gift_from, gift_note, unwrapped_at, created_at, trees(*)')
    .eq('user_id', me ?? '')
    .order('created_at');
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ tree: r.trees as Tree, adoption: r as Adoption }));
}

export async function claimTree(code: string): Promise<void> {
  if (!supabase) return;
  const { data, error } = await supabase.rpc('claim_tree', { claim_code: code });
  if (error) throw new AppError('unknown');
  if (data !== 'ok') throw new AppError(data === 'too_many' ? 'too_many' : 'code_not_found');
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
    .select('id, moment, title, body, photo, author, created_at, reactions(user_id), update_trees(tree_id)')
    .eq('tenant_id', tree.tenant_id)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  // Someone who can see more than one tree (or the owner, who sees all) must not find another tree's post here.
  const here = (data ?? []).filter((u: any) => !u.update_trees?.length || u.update_trees.some((x: any) => x.tree_id === tree.id));
  return here.map((u: any) => ({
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
export type Weather = { temp: number; code: number };
export async function weatherAt(lat: number, lng: number): Promise<Weather | null> {
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code`);
    const j = await r.json();
    return { temp: Math.round(j.current.temperature_2m), code: j.current.weather_code };
  } catch { return null; }
}

// ───────── shop ─────────
const demoShop = { orders: demoOrders.map((o) => ({ ...o })), products: demoProducts.map((p) => ({ ...p })) };

export async function shop(tenant: Tenant): Promise<{ products: Product[]; rates: Rate[] }> {
  if (!supabase) return { products: demoShop.products.map((p) => ({ ...p })), rates: demoRates };
  const [p, r] = await Promise.all([
    supabase.from('products').select('*').eq('tenant_id', tenant.id).order('sort'),
    supabase.from('shipping_rates').select('country, cents').eq('tenant_id', tenant.id)
  ]);
  if (p.error) throw p.error;
  if (r.error) throw r.error;
  const products = await Promise.all((p.data as Product[]).map(async (x) => ({
    ...x, discount: x.adopter_discount_pct ? ((await supabase!.rpc('adopter_discount', { p_product: x.id })).data as number ?? 0) : 0
  })));
  return { products, rates: r.data as Rate[] };
}

/** Returns the Stripe page to open. In demo mode the order is simply marked paid and its id returned. */
export async function checkout(tenant: Tenant, w: { product: Product; qty: number; country?: string; tree?: Tree; lang: string }): Promise<{ url?: string; demoOrder?: string }> {
  if (!supabase) {
    const { product: p, qty } = w;
    const ship = p.kind === 'oil' ? (demoRates.find((r) => r.country === w.country)?.cents ?? 0) * qty : 0;
    const now = new Date().toISOString();
    const o: Order = { id: crypto.randomUUID(), number: 1001 + demoShop.orders.length, kind: p.kind, title_en: p.name_en, title_el: p.name_el, tree_id: w.tree?.id ?? null,
      qty, unit_cents: p.price_cents, shipping_cents: ship, total_cents: p.price_cents * qty + ship, country: w.country ?? null, ship_to: null,
      status: p.kind === 'renewal' ? 'delivered' : 'paid', carrier: null, tracking: null, needs_review: null, email: 'you@example.com', created_at: now, paid_at: now };
    demoShop.orders.unshift(o);
    const stock = demoShop.products.find((x) => x.id === p.id);
    if (stock?.stock != null) stock.stock -= qty;
    if (p.kind === 'renewal' && demoTree.term_ends_on) {
      const [y, rest] = [Number(demoTree.term_ends_on.slice(0, 4)), demoTree.term_ends_on.slice(4)];
      demoTree.term_ends_on = `${y + p.years}${rest}`;
    }
    return { demoOrder: o.id };
  }
  const { data, error } = await supabase.functions.invoke('create-checkout', {
    body: { tenant: tenant.id, sku: w.product.sku, qty: w.qty, country: w.country, tree: w.tree?.id, lang: w.lang }
  });
  if (error) {
    let code = 'payment_down';
    try { code = (await (error as { context?: Response }).context?.json())?.error ?? code; } catch { /* no body */ }
    throw new AppError(code);
  }
  return { url: data.url };
}

const ORDER_COLS = 'id, number, kind, title_en, title_el, tree_id, qty, unit_cents, shipping_cents, total_cents, country, ship_to, status, carrier, tracking, needs_review, email, created_at, paid_at';
export async function myOrders(): Promise<Order[]> {
  if (!supabase) return demoShop.orders;
  const me = (await supabase.auth.getSession()).data.session?.user.id;
  const { data, error } = await supabase.from('orders').select(ORDER_COLS).eq('user_id', me ?? '').not('paid_at', 'is', null).order('created_at', { ascending: false });
  if (error) throw error;
  return data as unknown as Order[];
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

/** Publishes a post. With main, the photo also becomes the main picture of the chosen trees. With notify, returns how many people will get an email. */
export async function postUpdate(tenant: Tenant, u: { moment: string; title: string; body: string; author: string; photo: File | string | null; treeIds: string[]; notify?: boolean; main?: boolean }): Promise<number> {
  if (!supabase) {
    demoState.updates.unshift({ id: crypto.randomUUID(), moment: u.moment, title: u.title, body: u.body, author: u.author,
      photo: u.photo instanceof File ? URL.createObjectURL(u.photo) : u.photo, created_at: new Date().toISOString(), hearts: 0, hearted: false });
    if (u.main && u.treeIds.includes(demoTree.id)) demoTree.hero_photo = demoState.updates[0].photo;
    return u.notify ? 1 : 0;
  }
  const photo = u.photo instanceof File ? await uploadPhoto(tenant, u.photo) : u.photo;
  const ins = await supabase.from('updates').insert({ tenant_id: tenant.id, moment: u.moment, title: u.title, body: u.body, author: u.author, photo })
    .select('id').single();
  if (ins.error) throw ins.error;
  if (u.treeIds.length) {
    const r = await supabase.from('update_trees').insert(u.treeIds.map((tree_id) => ({ update_id: ins.data.id, tree_id })));
    // without its trees the post would be visible to everyone, so take it back
    if (r.error) { await supabase.from('updates').delete().eq('id', ins.data.id); throw r.error; }
    if (u.main && photo) {
      const m = await supabase.from('trees').update({ hero_photo: photo }).in('id', u.treeIds);
      if (m.error) throw new AppError('main_failed');
    }
  }
  if (!u.notify) return 0;
  const a = await supabase.rpc('announce_update', { p_update: ins.data.id, p_photo_url: photoUrl(photo) });
  if (a.error) throw new AppError('email_failed');
  return a.data as number;
}
export async function newsEmails(): Promise<boolean> {
  if (!supabase) return true;
  const { data } = await supabase.from('email_prefs').select('news').maybeSingle();
  return data?.news ?? true;
}
export async function setNewsEmails(news: boolean) {
  if (!supabase) return;
  const me = (await supabase.auth.getSession()).data.session?.user.id;
  const { error } = await supabase.from('email_prefs').upsert({ user_id: me, news });
  if (error) throw error;
}


export async function tenantOrders(tenant: Tenant): Promise<Order[]> {
  if (!supabase) return demoShop.orders;
  const { data, error } = await supabase.from('orders').select(ORDER_COLS).eq('tenant_id', tenant.id).not('paid_at', 'is', null).order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return data as unknown as Order[];
}
export async function setOrderStatus(o: Order, status: string, carrier: string, tracking: string) {
  if (!supabase) { Object.assign(demoShop.orders.find((x) => x.id === o.id)!, { status, carrier, tracking }); return; }
  const { error } = await supabase.rpc('set_order_status', { p_order: o.id, p_status: status, p_carrier: carrier, p_tracking: tracking });
  if (error) throw error;
}
export async function saveProduct(p: Product, patch: Partial<Product>) {
  if (!supabase) { Object.assign(demoShop.products.find((x) => x.id === p.id)!, patch); return; }
  const { error } = await supabase.from('products').update(patch).eq('id', p.id);
  if (error) throw error;
}
export async function importTrees(tenant: Tenant, rows: Record<string, string>[]): Promise<number> {
  if (!supabase) throw new AppError('demo');
  const { data, error } = await supabase.rpc('import_trees', { p_tenant: tenant.id, p_rows: rows });
  if (error) throw error;
  return data as number;
}
export type Person = { id: string; email: string; name: string | null; created_at: string; confirmed: boolean; last_sign_in_at: string | null; admin: boolean; trees: string[] };
export async function listAccounts(tenant: Tenant): Promise<Person[]> {
  if (!supabase) return [{ id: 'p1', email: 'maria@example.com', name: 'Maria', created_at: new Date().toISOString(), confirmed: true, last_sign_in_at: new Date().toISOString(), admin: false, trees: [demoTree.id] }];
  const { data, error } = await supabase.rpc('list_accounts', { p_tenant: tenant.id });
  if (error) throw error;
  return data as Person[];
}
export type Health = { email_key: boolean; email_failed: number; news_waiting: number; news_failed: number; db_bytes: number; last_run?: string | null; photo_bytes?: number };
export async function systemHealth(tenant: Tenant): Promise<Health> {
  if (!supabase) return { email_key: true, email_failed: 0, news_waiting: 0, news_failed: 0, db_bytes: 2e7, photo_bytes: 5e6 };
  const { data, error } = await supabase.rpc('system_health', { p_tenant: tenant.id });
  if (error) throw error;
  return data as Health;
}
export async function threads(tenant: Tenant): Promise<Thread[]> {
  if (!supabase) return [{ tree: demoTree, last: demoState.messages[demoState.messages.length - 1] }];
  const { data, error } = await supabase.from('messages').select('id, from_grove, body, created_at, trees(*)').eq('tenant_id', tenant.id)
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  const seen = new Map<string, Thread>();
  for (const m of data as any[]) if (!seen.has(m.trees.id)) seen.set(m.trees.id, { tree: m.trees, last: m });
  return [...seen.values()];
}
export async function replyFromGrove(tree: Tree, body: string) {
  const text = body.trim();
  if (!text) return;
  if (!supabase) { demoState.messages.push({ id: crypto.randomUUID(), from_grove: true, body: text, created_at: new Date().toISOString() }); return; }
  const me = (await supabase.auth.getUser()).data.user?.id;
  const { error } = await supabase.from('messages').insert({ tenant_id: tree.tenant_id, tree_id: tree.id, sender: me, from_grove: true, body: text });
  if (error) throw error;
}

/** Shrinks phone photos (often 5 MB) before upload. This also drops the location stored inside them. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('photo'))), 'image/jpeg', 0.85));
}
export async function uploadPhoto(tenant: Tenant, file: File): Promise<string> {
  if (!supabase) return URL.createObjectURL(file);
  const path = `${tenant.id}/${crypto.randomUUID()}.jpg`;
  const up = await supabase.storage.from('grove-photos').upload(path, await shrink(file), { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  return path;
}
export type TreeEmail = { tree_id: string; email: string; is_buyer: boolean };
export async function treeEmails(): Promise<TreeEmail[]> {
  if (!supabase) return [{ tree_id: demoTree.id, email: 'maria@example.com', is_buyer: true }];
  const { data, error } = await supabase.from('tree_emails').select('tree_id, email, is_buyer');
  if (error) throw error;
  return data as TreeEmail[];
}
export async function saveTree(tree: Tree, patch: Partial<Tree>, buyer: string, recipient: string) {
  if (!supabase) { Object.assign(demoTree, patch); return; }
  const a = await supabase.from('trees').update(patch).eq('id', tree.id);
  if (a.error) throw a.error;
  const b = await supabase.rpc('set_tree_emails', { p_tree: tree.id, p_buyer: buyer, p_recipient: recipient });
  if (b.error) throw b.error;
}

export async function savePicture(tenant: Tenant, slot: 'login_photo' | 'tree_photo', file: File) {
  const path = await uploadPhoto(tenant, file);
  if (supabase) {
    const { data, error } = await supabase.from('tenants').update({ [slot]: path }).eq('id', tenant.id).select('id');
    if (error || !data?.length) throw error ?? new Error('not saved');
  }
  return path;
}

const demoReplies: QuickReply[] = [{ id: 'q1', title: 'Φύτευση', body: 'Hello! We plant the young trees in early 2027, between January and March, depending on the weather.' }];
export async function quickReplies(tenant: Tenant): Promise<QuickReply[]> {
  if (!supabase) return [...demoReplies];
  const { data, error } = await supabase.from('quick_replies').select('id, title, body').eq('tenant_id', tenant.id).order('created_at').order('title');
  if (error) throw error;
  return data;
}
export async function saveReply(tenant: Tenant, r: { id?: string; title: string; body: string }) {
  if (!supabase) {
    const old = demoReplies.find((x) => x.id === r.id);
    if (old) Object.assign(old, r); else demoReplies.push({ ...r, id: crypto.randomUUID() });
    return;
  }
  const q = supabase.from('quick_replies');
  const { error } = r.id ? await q.update({ title: r.title, body: r.body }).eq('id', r.id) : await q.insert({ tenant_id: tenant.id, title: r.title, body: r.body });
  if (error) throw error;
}
export async function deleteReply(id: string) {
  if (!supabase) { demoReplies.splice(demoReplies.findIndex((x) => x.id === id), 1); return; }
  const { error } = await supabase.from('quick_replies').delete().eq('id', id);
  if (error) throw error;
}
