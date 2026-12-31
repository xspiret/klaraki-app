// Signed-in customer -> Stripe Checkout page. The amount comes from the database, never from the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { publicKey, secretKey, stripe, SUPABASE_URL } from '../_shared/env.ts';

const APP_URL = (Deno.env.get('APP_URL') ?? 'https://app.klaraki.com').replace(/\/$/, '');
const cors = {
  'Access-Control-Allow-Origin': APP_URL,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const KNOWN = ['not_signed_in', 'not_available', 'bad_quantity', 'no_shipping', 'not_your_tree', 'sold_out'];

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const auth = req.headers.get('Authorization');
  if (!auth) return reply(401, { error: 'not_signed_in' });

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return reply(400, { error: 'bad_request' }); }

  const asUser = createClient(SUPABASE_URL, publicKey(), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  // With test keys nobody is really charged, so only the owner may order. Customers never reach a test payment page.
  if (/^(sk|rk)_test_/.test(Deno.env.get('STRIPE_API_KEY') ?? '') && !Deno.env.get('STRIPE_TEST_PORT')) {
    const { data: owner } = await asUser.rpc('is_member', { t: b.tenant });
    if (owner !== true) return reply(400, { error: 'not_available' });
  }
  const { data: o, error } = await asUser.rpc('prepare_checkout', {
    p_tenant: b.tenant, p_sku: b.sku, p_qty: b.qty ?? 1, p_country: b.country ?? null, p_tree: b.tree ?? null
  });
  if (error) {
    const code = KNOWN.find((k) => error.message === k);
    if (!code) console.error('prepare_checkout', error.message);
    return reply(code ? 400 : 401, { error: code ?? 'not_signed_in' });
  }

  try {
    const el = b.lang === 'el';
    const line = (name: string, amount: number, quantity: number) =>
      ({ quantity, price_data: { currency: o.currency, unit_amount: amount, product_data: { name } } });
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      locale: el ? 'el' : 'en',
      customer_email: o.email,
      client_reference_id: o.id,
      metadata: { klaraki_app_order: o.id },
      line_items: [
        line(el ? o.title_el : o.title_en, o.unit_cents, o.qty),
        ...(o.shipping_cents ? [line(el ? 'Μεταφορικά' : 'Shipping', o.shipping_cents, 1)] : [])
      ],
      // Only the country the shipping was priced for can be entered.
      ...(o.country ? { shipping_address_collection: { allowed_countries: [o.country] }, phone_number_collection: { enabled: true } } : {}),
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${APP_URL}/orders?paid=${o.id}`,
      cancel_url: `${APP_URL}/shop`
    }, { idempotencyKey: `order-${o.id}` });
    const admin = createClient(SUPABASE_URL, secretKey(), { auth: { persistSession: false } });
    await admin.from('orders').update({ stripe_session: session.id }).eq('id', o.id);
    return reply(200, { url: session.url });
  } catch (e) {
    console.error('stripe', e instanceof Error ? e.message : e);
    return reply(502, { error: 'payment_down' });
  }
}
if (import.meta.main) Deno.serve(handler);
