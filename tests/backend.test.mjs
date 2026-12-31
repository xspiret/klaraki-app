// End-to-end checks against a real Postgres + Supabase Auth + PostgREST, with a fake Stripe. See README > Tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
const URL = 'http://127.0.0.1:54321', MAIL = 'http://127.0.0.1:8025', FAKE = 'http://127.0.0.1:12111';
const { ANON, SERVICE } = process.env;
const opt = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SERVICE, opt);
const run = Date.now().toString(36);
const pw = 'three olive trees ' + run;
const codeFor = async (email) => {
  for (let i = 0; i < 20; i++) {
    const l = await (await fetch(`${MAIL}/api/v1/search?query=to:${encodeURIComponent(email)}`)).json();
    if (l.messages?.length) { const m = await (await fetch(`${MAIL}/api/v1/message/${l.messages[0].ID}`)).json(); return m.HTML.match(/>(\d{6})</)[1]; }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('no mail for ' + email);
};
async function person(n, confirm = true) {
  const email = `${n}.${run}@example.com`, c = createClient(URL, ANON, opt);
  const { error } = await c.auth.signUp({ email, password: pw }); assert.ifError(error);
  if (confirm) { const v = await c.auth.verifyOtp({ email, token: await codeFor(email), type: 'signup' }); assert.ifError(v.error); }
  return { c, email, id: (await c.auth.getUser()).data.user?.id };
}
const signIn = async (email) => { const c = createClient(URL, ANON, opt); assert.ifError((await c.auth.signInWithPassword({ email, password: pw })).error); return { c, email }; };
const buy = async (p, body) => { const r = await p.c.functions.invoke('create-checkout', { body: { tenant: T, qty: 1, ...body } }); return r.error ? { error: (await r.error.context.json()).error } : r.data; };
const lastSession = async () => (await (await fetch(FAKE + '/_sessions')).json()).at(-1);
const hook = async (obj, type = 'checkout.session.completed', secret = 'whsec_localtest') => {
  const body = JSON.stringify({ id: 'evt', object: 'event', type, data: { object: obj } });
  const sig = Stripe.webhooks.generateTestHeaderString({ payload: body, secret });
  return fetch(URL + '/functions/v1/stripe-webhook', { method: 'POST', body, headers: { 'Stripe-Signature': sig } });
};
const paidSession = (s, o, over = {}) => ({ id: s.id, payment_status: 'paid', payment_intent: 'pi_' + s.id + run, amount_total: o.total_cents, currency: 'eur', metadata: { klaraki_app_order: o.id },
  customer_details: { phone: '+300' }, collected_information: { shipping_details: { name: 'A', address: { line1: 'x', country: 'GR' } } }, ...over });
let T, owner, ana, ben, eve, n = Math.floor(Date.now() / 1000) % 1e8;
const tree = async (t) => (await admin.from('trees').select('*').eq('number', t).single()).data;
const stock = async (v) => { const r = await admin.from('products').update({ stock: v }).eq('sku', 'oil-1500'); assert.ifError(r.error); };
const getStock = async () => (await admin.from('products').select('stock').eq('sku', 'oil-1500').single()).data.stock;

test.before(async () => {
  T = (await admin.from('tenants').select('id').eq('slug', 'klaraki').single()).data.id;
  owner = await person('owner'); await admin.from('tenant_members').insert({ tenant_id: T, user_id: owner.id });
  ana = await person('ana'); ben = await person('ben'); eve = await person('eve');
  // start clean: earlier runs leave unpaid orders holding boxes
  await admin.from('orders').update({ status: 'expired' }).eq('status', 'pending');
  await admin.from('products').update({ adopter_discount_from: '2027-10-01', adopter_discount_until: null, active: true }).eq('sku', 'oil-1500');
  await admin.from('products').update({ active: true, stock: null }).eq('sku', 'renew-1y');
  const { data, error } = await owner.c.rpc('import_trees', { p_tenant: T, p_rows: [
    { number: n, package: 'Whole Tree 3 years', tree_name: 'Ana tree', buyer_email: ana.email.toUpperCase(), recipient_email: `late.${run}@example.com`, gift_from: 'Ana', gift_note: 'For you', adopted_on: '2026-11-20', term_ends_on: '2029-12-31' },
    { number: n + 1, package: 'New Roots', tree_name: 'Eve tree', buyer_email: eve.email, term_ends_on: '2029-12-31' }] });
  assert.ifError(error); assert.equal(data, 2);
  for (const p of [ana, eve]) assert.equal((await p.c.rpc('link_my_trees')).data, 1);
});

test('no session before the email is confirmed; short passwords refused', async () => {
  const p = await person('slow', false);
  assert.equal((await p.c.auth.signInWithPassword({ email: p.email, password: pw })).error.code, 'email_not_confirmed');
  assert.equal((await p.c.auth.signUp({ email: `x.${run}@example.com`, password: 'short' })).error.code, 'weak_password');
});
test('signing up with a taken email does not reveal it or change the password', async () => {
  const c = createClient(URL, ANON, opt);
  assert.ifError((await c.auth.signUp({ email: ana.email, password: 'attacker password' })).error);
  assert.ok((await c.auth.signInWithPassword({ email: ana.email, password: 'attacker password' })).error);
});
test('each person sees only their own tree', async () => {
  assert.deepEqual((await ana.c.from('trees').select('number')).data, [{ number: n }]);
  assert.deepEqual((await ben.c.from('trees').select('number')).data, []);
  const anon = createClient(URL, ANON, opt);
  for (const t of ['trees', 'orders', 'adoptions', 'tree_emails', 'messages']) assert.ok(!(await anon.from(t).select('*')).data?.length, t);
});
test('v1 hole closed: an adoption cannot be pointed at another tree', async () => {
  const target = (await tree(n + 1)).id;
  assert.ok((await ana.c.from('adoptions').update({ tree_id: target }).eq('user_id', ana.id)).error);
  assert.ok((await ana.c.from('adoptions').insert({ tree_id: target, user_id: ana.id })).error);
  assert.ifError((await ana.c.from('adoptions').update({ unwrapped_at: new Date().toISOString() }).eq('user_id', ana.id)).error);
});
test('gift recipient gets the gift text, by email', async () => {
  const p = await person('late'); assert.equal((await p.c.rpc('link_my_trees')).data, 1);
  const a = (await p.c.from('adoptions').select('role, gift_note')).data[0]; assert.deepEqual(a, { role: 'family', gift_note: 'For you' });
});
test('code works, and guessing is stopped after 8 tries', async () => {
  const p = await person('guess'); const code = (await tree(n)).code;
  for (let i = 0; i < 8; i++) assert.equal((await p.c.rpc('claim_tree', { claim_code: 'NOPE' + i })).data, 'not_found');
  assert.equal((await p.c.rpc('claim_tree', { claim_code: code })).data, 'too_many');
  assert.equal((await ben.c.rpc('claim_tree', { claim_code: ' ' + code.toLowerCase() })).data, 'ok');
});
test('customers cannot use grower or payment functions, or write orders', async () => {
  assert.ok((await eve.c.rpc('import_trees', { p_tenant: T, p_rows: [] })).error);
  assert.ok((await eve.c.rpc('fulfil_order', { p_order: T, p_session: 'x', p_payment: 'x', p_amount: 1, p_currency: 'eur', p_ship_to: null })).error);
  assert.ok((await eve.c.rpc('refund_order', { p_payment: 'x' })).error);
  assert.ok((await eve.c.from('orders').insert({ tenant_id: T, email: 'a' })).error);
  await eve.c.from('products').update({ price_cents: 1 }).eq('sku', 'oil-1500');
  assert.equal((await admin.from('products').select('price_cents').eq('sku', 'oil-1500').single()).data.price_cents, 6900);
  await eve.c.from('trees').update({ term_ends_on: '2099-01-01' }).eq('number', n + 1);
  assert.equal((await tree(n + 1)).term_ends_on, '2029-12-31');
});
test('oil: server price and shipping, paid once, stock falls once', async () => {
  await stock(4);
  const r = await buy(ana, { sku: 'oil-1500', qty: 2, country: 'US', price: 1 }); assert.ok(r.url, JSON.stringify(r));
  const s = await lastSession(), o = (await admin.from('orders').select('*').eq('stripe_session', s.id).single()).data;
  assert.equal(o.total_cents, 6900 * 2 + 3000 * 2); assert.equal(s['line_items[0][price_data][unit_amount]'], '6900'); assert.equal(s['shipping_address_collection[allowed_countries][0]'], 'US');
  assert.equal((await hook(paidSession(s, o), undefined, 'whsec_wrong')).status, 400);
  assert.equal((await admin.from('orders').select('status').eq('id', o.id).single()).data.status, 'pending');
  await Promise.all([hook(paidSession(s, o)), hook(paidSession(s, o)), hook(paidSession(s, o))]);
  assert.equal(await getStock(), 2);
  assert.equal((await ana.c.from('orders').select('status').eq('id', o.id).single()).data.status, 'paid');
  assert.equal((await eve.c.from('orders').select('id').eq('id', o.id)).data.length, 0);
  assert.ok((await eve.c.rpc('set_order_status', { p_order: o.id, p_status: 'delivered', p_carrier: '', p_tracking: '' })).error);
  assert.ifError((await owner.c.rpc('set_order_status', { p_order: o.id, p_status: 'shipped', p_carrier: 'FedEx', p_tracking: '123' })).error);
  await hook({ id: 'ch', payment_intent: 'pi_' + s.id + run, refunded: true }, 'charge.refunded');
  assert.equal((await ana.c.from('orders').select('status').eq('id', o.id).single()).data.status, 'refunded');
});
test('last box: only one of two people gets it; bad input refused', async () => {
  await stock(1);
  const r = await Promise.all([buy(ana, { sku: 'oil-1500', country: 'GR' }), buy(eve, { sku: 'oil-1500', country: 'GR' })]);
  assert.equal(r.filter((x) => x.url).length, 1); assert.equal(r.find((x) => x.error).error, 'sold_out');
  await stock(9);
  assert.equal((await buy(eve, { sku: 'oil-1500', country: 'JP' })).error, 'no_shipping');
  assert.equal((await buy(eve, { sku: 'oil-1500', country: 'GR', qty: -3 })).error, 'bad_quantity');
  assert.equal((await buy(eve, { sku: 'oil-1500', country: 'GR', qty: 99 })).error, 'bad_quantity');
});
test('renewal adds one year once, only to a tree you follow', async () => {
  const mine = await tree(n), other = await tree(n + 1);
  assert.equal((await buy(ana, { sku: 'renew-1y', tree: other.id })).error, 'not_your_tree');
  const r = await buy(ana, { sku: 'renew-1y', tree: mine.id }); assert.ok(r.url, JSON.stringify(r));
  const s = await lastSession(), o = (await admin.from('orders').select('*').eq('stripe_session', s.id).single()).data;
  await hook(paidSession(s, o)); await hook(paidSession(s, o));
  assert.equal((await tree(n)).term_ends_on, '2030-12-31');
  await owner.c.rpc('import_trees', { p_tenant: T, p_rows: [{ number: n, package: 'Whole Tree 3 years', buyer_email: ana.email, term_ends_on: '2029-12-31' }] });
  assert.equal((await tree(n)).term_ends_on, '2030-12-31', 're-import must not undo a renewal');
});
test('wrong amount is held for review; website orders are ignored', async () => {
  await buy(eve, { sku: 'renew-1y', tree: (await tree(n + 1)).id });
  const s = await lastSession(), o = (await admin.from('orders').select('*').eq('stripe_session', s.id).single()).data;
  await hook(paidSession(s, o, { amount_total: 1 }));
  assert.ok((await admin.from('orders').select('needs_review').eq('id', o.id).single()).data.needs_review); assert.equal((await tree(n + 1)).term_ends_on, '2029-12-31');
  assert.equal(await (await hook({ id: 'cs_site', payment_status: 'paid', metadata: {} })).text(), 'ignored');
});
test('adopter price: Whole Tree buyer and named recipient, from and until the set dates', async () => {
  const id = (await admin.from('products').select('id').eq('sku', 'oil-1500').single()).data.id;
  const d = async (p) => (await p.c.rpc('adopter_discount', { p_product: id })).data;
  assert.equal(await d(ana), 0);
  await admin.from('products').update({ adopter_discount_from: '2026-01-01' }).eq('id', id);
  assert.deepEqual([await d(ana), await d(eve), await d(ben)], [10, 0, 0], 'buyer yes, New Roots no, someone with only the code no');
  const named = await signIn(`late.${run}@example.com`); assert.equal(await d(named), 10);
  await admin.from('products').update({ adopter_discount_until: '2026-11-19' }).eq('id', id); assert.equal(await d(ana), 0, 'adopted after the last day');
  await admin.from('products').update({ adopter_discount_until: '2026-11-20' }).eq('id', id); assert.equal(await d(ana), 10);
  await admin.from('products').update({ adopter_discount_until: null }).eq('id', id);
  await buy(ana, { sku: 'oil-1500', country: 'GR' }); assert.equal((await lastSession())['line_items[0][price_data][unit_amount]'], '6210');
  await admin.from('products').update({ adopter_discount_from: '2027-10-01' }).eq('id', id);
});
test('accounts list: growers see everyone, customers and visitors see nothing', async () => {
  assert.ok((await ana.c.rpc('list_accounts', { p_tenant: T })).error);
  assert.ok((await createClient(URL, ANON, opt).rpc('list_accounts', { p_tenant: T })).error);
  const { data, error } = await owner.c.rpc('list_accounts', { p_tenant: T }); assert.ifError(error);
  const a = data.find((x) => x.email === ana.email); assert.deepEqual([a.trees, a.admin, a.confirmed], [[(await tree(n)).id], false, true]);
  assert.equal(data.find((x) => x.email === owner.email).admin, true);
});
test('system check: growers only, and it notices trouble', async () => {
  assert.ok((await ana.c.rpc('system_health', { p_tenant: T })).error);
  const { data, error } = await owner.c.rpc('system_health', { p_tenant: T }); assert.ifError(error);
  assert.equal(data.email_key, true); assert.equal(typeof data.news_waiting, 'number'); assert.ok(data.db_bytes > 0);
});
test('a closed shop hides prices and refuses orders', async () => {
  await admin.from('products').update({ active: false }).eq('sku', 'oil-1500');
  assert.deepEqual((await ana.c.from('products').select('price_cents').eq('sku', 'oil-1500')).data, []);
  assert.equal((await buy(ana, { sku: 'oil-1500', country: 'GR' })).error, 'not_available');
  await admin.from('products').update({ active: true }).eq('sku', 'oil-1500');
});
test('closed shop: the owner can still try it; order emails go out once, to the right people', async () => {
  const box = async () => (await admin.from('test_outbox').select('body').order('id')).data.map((x) => x.body).filter((x) => !Array.isArray(x));
  await admin.from('orders').update({ status: 'expired' }).eq('status', 'pending');
  await admin.from('products').update({ active: false }).eq('sku', 'oil-1500'); await stock(1); await admin.from('test_outbox').delete().gt('id', 0);
  assert.equal((await buy(ana, { sku: 'oil-1500', country: 'GR' })).error, 'not_available');
  assert.ok((await buy(owner, { sku: 'oil-1500', country: 'GR' })).url);
  const o = (await admin.from('orders').select('*').eq('user_id', owner.id).eq('status', 'pending').single()).data;
  assert.equal((await box()).length, 0, 'nothing before payment');
  const pay = { id: 'cs_own_' + run, payment_status: 'paid', payment_intent: 'pi_own_' + run, amount_total: o.total_cents, currency: 'eur', metadata: { klaraki_app_order: o.id } };
  await hook(pay); await hook(pay);
  assert.deepEqual((await box()).map((x) => x.to), ['info@klaraki.com', owner.email]);
  assert.ifError((await owner.c.rpc('set_order_status', { p_order: o.id, p_status: 'shipped', p_carrier: 'FedEx', p_tracking: '77<b>' })).error);
  const last = (await box()).at(-1); assert.equal((await box()).length, 3); assert.equal(last.to, owner.email); assert.ok(last.html.includes('FedEx 77&lt;b&gt;'));
  await admin.from('products').update({ active: true }).eq('sku', 'oil-1500');
});
test('fixing a wrong email moves access to the right person', async () => {
  const id = (await tree(n + 1)).id;
  assert.ok((await ana.c.rpc('set_tree_emails', { p_tree: id, p_buyer: ana.email, p_recipient: '' })).error);
  assert.ok((await ana.c.from('trees').select('id').eq('id', id)).data.length === 0);
  assert.ifError((await owner.c.rpc('set_tree_emails', { p_tree: id, p_buyer: ben.email, p_recipient: '' })).error);
  assert.equal((await eve.c.from('trees').select('id').eq('id', id)).data.length, 0);
  await ben.c.rpc('link_my_trees'); assert.equal((await ben.c.from('trees').select('id').eq('id', id)).data.length, 1);
  assert.ifError((await owner.c.from('trees').update({ planted_on: '2027-01-15' }).eq('id', id)).error); assert.equal((await tree(n + 1)).planted_on, '2027-01-15');
});
test('messages stay between the family and the grove', async () => {
  const t = await tree(n);
  assert.ifError((await ana.c.from('messages').insert({ tenant_id: T, tree_id: t.id, sender: ana.id, body: 'hi' })).error);
  assert.ok((await ana.c.from('messages').insert({ tenant_id: T, tree_id: t.id, sender: ana.id, from_grove: true, body: 'fake' })).error);
  assert.ok((await eve.c.from('messages').insert({ tenant_id: T, tree_id: t.id, sender: eve.id, body: 'x' })).error);
  assert.equal((await eve.c.from('messages').select('*')).data.length, 0);
  assert.ifError((await owner.c.from('messages').insert({ tenant_id: T, tree_id: t.id, sender: owner.id, from_grove: true, body: 'hello' })).error);
});
test('message emails: grove is told, customer is told, no floods, text is escaped', async () => {
  const sent = async () => (await admin.from('test_outbox').select('*').order('id')).data;
  await admin.from('test_outbox').delete().gt('id', 0);
  const p = await person('writer'); const number = n + 5;
  await owner.c.rpc('import_trees', { p_tenant: T, p_rows: [{ number, package: 'New Roots', tree_name: 'W', buyer_email: p.email, term_ends_on: '2029-12-31' }] });
  await p.c.rpc('link_my_trees'); const id = (await tree(number)).id;
  const say = (who, body, from_grove = false) => who.c.from('messages').insert({ tenant_id: T, tree_id: id, sender: who.id, from_grove, body });
  assert.ifError((await say(p, 'Hi <img src=x onerror=1>')).error); assert.ifError((await say(p, 'and one more')).error);
  let m = await sent(); assert.equal(m.length, 1); assert.equal(m[0].body.to, 'info@klaraki.com'); assert.ok(m[0].body.html.includes('&lt;img')); assert.ok(!m[0].body.html.includes('<img'));
  assert.ifError((await say(owner, 'Welcome', true)).error);
  m = await sent(); assert.equal(m.length, 2); assert.equal(m[1].body.to, p.email); assert.ok(!JSON.stringify(m[1].body).includes(owner.email));
  for (let i = 0; i < 28; i++) await say(p, 'x' + i);
  assert.ok((await say(p, 'too much')).error);
  assert.equal((await p.c.from('quick_replies').select('*')).data.length, 0); assert.ok((await p.c.from('quick_replies').insert({ tenant_id: T, title: 'a', body: 'b' })).error);
  assert.ok((await owner.c.from('quick_replies').select('*')).data.length >= 5);
});
test('photo emails: right people, once each, opt-out, daily cap, growers only', async () => {
  const box = async () => (await admin.from('test_outbox').select('*').order('id')).data.filter((m) => Array.isArray(m.body));
  await admin.from('test_outbox').delete().gt('id', 0); await admin.from('news_queue').delete().gt('id', 0);
  const a = await person('foto'), b = await person('gift'), c = await person('mute'); const N = n + 7;
  await owner.c.rpc('import_trees', { p_tenant: T, p_rows: [
    { number: N, package: 'New Roots', planted_for: 'A', buyer_email: a.email, recipient_email: b.email, term_ends_on: '2029-12-31' },
    { number: N + 1, package: 'New Roots', planted_for: 'C', buyer_email: c.email, term_ends_on: '2029-12-31' }] });
  for (const p of [a, b, c]) assert.equal((await p.c.rpc('link_my_trees')).data, 1);
  assert.ifError((await c.c.from('email_prefs').upsert({ user_id: c.id, news: false })).error);
  const post = async (trees) => { const u = (await owner.c.from('updates').insert({ tenant_id: T, title: 'T<b>', body: 'hi' }).select('id').single()).data; if (trees) assert.ifError((await owner.c.from('update_trees').insert(trees.map((tree_id) => ({ update_id: u.id, tree_id })))).error); return u.id; };
  const one = await post([(await tree(N)).id]);
  assert.ok((await a.c.rpc('announce_update', { p_update: one })).error); assert.ok((await a.c.rpc('send_news')).error); assert.ok(!(await a.c.from('news_queue').select('*')).data?.length);
  assert.equal((await owner.c.rpc('announce_update', { p_update: one, p_photo_url: 'https://x.test/p.jpg' })).data, 2);
  assert.equal((await owner.c.rpc('announce_update', { p_update: one })).data, 0, 'never twice');
  let m = (await box()).flatMap((x) => x.body); assert.deepEqual(m.map((x) => x.to).sort(), [a.email, b.email].sort()); assert.ok(m[0].html.includes('https://x.test/p.jpg') && m[0].html.includes('T&lt;b&gt;'));
  const muted = await post([(await tree(N + 1)).id]); assert.equal((await owner.c.rpc('announce_update', { p_update: muted })).data, 0);
  assert.equal((await a.c.from('updates').select('id').eq('id', muted)).data.length, 0);
  const all = await post(null); for (const p of [a, b, c]) assert.equal((await p.c.from('updates').select('id').eq('id', all)).data.length, 1, 'a post for everyone');
  assert.equal((await b.c.from('updates').select('id').eq('id', one)).data.length, 1); assert.equal((await c.c.from('updates').select('id').eq('id', one)).data.length, 0);
  // fill the day: the next one waits in the queue
  const fill = []; for (let i = 0; i < 34; i++) fill.push(await post([(await tree(N)).id]));
  await admin.from('news_queue').insert(fill.flatMap((u) => [a, b].map((p) => ({ update_id: u, user_id: p.id, sent_at: new Date().toISOString() }))));
  const late = await post([(await tree(N)).id]); const before = (await box()).length;
  assert.equal((await owner.c.rpc('announce_update', { p_update: late })).data, 2); assert.equal((await box()).length, before);
  assert.equal((await admin.from('news_queue').select('id').is('sent_at', null)).data.length, 2);
});
test('password reset by code; deleting the account keeps the order', async () => {
  const c = createClient(URL, ANON, opt); await fetch(MAIL + '/api/v1/messages', { method: 'DELETE' });
  assert.ifError((await c.auth.resetPasswordForEmail(ana.email)).error);
  assert.ifError((await c.auth.verifyOtp({ email: ana.email, token: await codeFor(ana.email), type: 'recovery' })).error);
  assert.ifError((await c.auth.updateUser({ password: 'a brand new sentence' })).error);
  assert.ok((await c.auth.signInWithPassword({ email: ana.email, password: pw })).error);
  assert.ifError((await ana.c.rpc('delete_my_account')).error);
  assert.ok((await admin.from('orders').select('user_id').eq('email', ana.email)).data.every((o) => o.user_id === null));
});
