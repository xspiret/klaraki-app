// Stripe -> database. The only place where an order becomes paid.
import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@^22';
import { secretKey, stripe, SUPABASE_URL } from '../_shared/env.ts';

const crypto = Stripe.createSubtleCryptoProvider();
const id = (x: string | { id: string } | null) => (typeof x === 'string' ? x : x?.id ?? null);

export async function handler(req: Request): Promise<Response> {
  const body = await req.text();
  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      body, req.headers.get('Stripe-Signature') ?? '', Deno.env.get('STRIPE_WEBHOOK_SIGNING_SECRET') ?? '', undefined, crypto);
  } catch { return new Response('bad signature', { status: 400 }); }

  const db = createClient(SUPABASE_URL, secretKey(), { auth: { persistSession: false } });
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object;
    const order = s.metadata?.klaraki_app_order;
    // Orders from klaraki.com arrive on the same Stripe account: they carry no app order id and are left alone.
    if (!order || s.payment_status !== 'paid') return new Response('ignored');
    const { data, error } = await db.rpc('fulfil_order', {
      p_order: order, p_session: s.id, p_payment: id(s.payment_intent), p_amount: s.amount_total, p_currency: s.currency,
      p_ship_to: s.collected_information?.shipping_details
        ? { ...s.collected_information.shipping_details, phone: s.customer_details?.phone ?? null } : null
    });
    if (error) { console.error('fulfil_order', error.message); return new Response('retry', { status: 500 }); } // Stripe tries again
    if (data !== 'ok' && data !== 'already_done') console.warn('order needs review', order, data);
  } else if (event.type === 'charge.refunded' && event.data.object.refunded) {
    const { error } = await db.rpc('refund_order', { p_payment: id(event.data.object.payment_intent) });
    if (error) return new Response('retry', { status: 500 });
  }
  return new Response('ok');
}
if (import.meta.main) Deno.serve(handler);
