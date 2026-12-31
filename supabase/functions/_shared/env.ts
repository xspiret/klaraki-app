import Stripe from 'npm:stripe@^22';

/** Supabase now ships keys as a JSON object ({"default": "..."}); older projects have a single variable. */
function key(plural: string, single: string): string {
  const many = Deno.env.get(plural);
  return (many ? JSON.parse(many).default : undefined) ?? Deno.env.get(single) ?? '';
}
export const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
export const publicKey = () => key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
export const secretKey = () => key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');

// STRIPE_TEST_PORT points the library at a local fake during automated tests. Never set it in production.
const testPort = Deno.env.get('STRIPE_TEST_PORT');
export const stripe = new Stripe(Deno.env.get('STRIPE_API_KEY') ?? 'missing', {
  httpClient: Stripe.createFetchHttpClient(),
  ...(testPort ? { host: '127.0.0.1', port: Number(testPort), protocol: 'http' as const } : {})
});
