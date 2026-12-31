# Klaraki · My Tree

Web app (PWA, English + Greek) for people who adopted a tree. Separate from klaraki.com.

**Customers:** account with email, password and email confirmation. Days together and days left. Journal, certificate with QR, messages, oil orders, renewal, order tracking.
**Admin (`/admin`, owner only):** what needs doing today, orders and shipping, messages, trees and customers, photos, prices and stock.

`npm install && npm run dev` runs a demo with sample data. Nothing is real until the two `VITE_SUPABASE_*` keys are set.

## Go live
Never commit customer lists or secret keys: this repository is public.

1. **Supabase**: create a project (EU region). SQL Editor: paste and run `supabase/setup.sql` once (it is the two migrations plus the seed).
2. **Email**: Authentication > SMTP: add your own SMTP. The built-in one only delivers to the project team. Paste `supabase/templates/*.html` into "Confirm signup" and "Reset password".
3. **Authentication settings**: Confirm email on, minimum password 10, email OTP length 6. Site URL and Redirect URL: `https://app.klaraki.com`.
4. **Payments**, first with Stripe *test* keys:
   `supabase secrets set STRIPE_API_KEY=... APP_URL=https://app.klaraki.com`
   `supabase functions deploy create-checkout` and `supabase functions deploy stripe-webhook`
   Stripe > Webhooks > add `https://PROJECT.supabase.co/functions/v1/stripe-webhook` with events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`. Then `supabase secrets set STRIPE_WEBHOOK_SIGNING_SECRET=whsec_...`
5. **Hosting**: Cloudflare Pages, build `npm run build`, output `dist`, variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public key), `VITE_TENANT_SLUG=klaraki`. Domain `app.klaraki.com`: one new DNS record, the website is not touched.
6. **You as admin**: create your account in the app, then run the insert at the end of `seed.sql` with your email.
7. **Customers**: Admin > Trees. Keep the codes customers already have.
8. **Shop**: Admin > Oil boxes and prices. Set boxes for the app (starts at 0) and confirm the renewal price (hidden until you do).

9. **Message emails**: Supabase > Integrations > Vault: add a secret named `resend_api_key` with a Resend key (sending access only).

## Known limits
- New klaraki.com orders do not arrive by themselves: import them.
- Website and app count stock separately.
- Refunding a renewal flags the order; the end date is changed by hand.
- No shipping emails or push notifications yet.

## Tests
`npm test` checks the day counting and the import. `npm run test:backend` needs a local stack on port 54321 (Postgres, Supabase Auth, PostgREST, Mailpit on 8025, a fake Stripe on 12111) and `ANON` / `SERVICE` keys.
