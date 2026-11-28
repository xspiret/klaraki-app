# Klaraki · My Tree

A mobile app (PWA) for people who adopt a tree, and a white-label platform for the groves that sell them.
Klaraki is tenant #1. Any olive grove, vineyard or orchard can be added as another tenant with its own name, colours, logo and species.

**Families get:** gift unwrap · my tree (season, live weather at the tree, details, map) · photo journal from the grove · certificate (PDF + Instagram story) · chat with the growers.
**Growers get (`/producer`):** post a photo update to all trees or one row in a few taps · list of trees · brand settings.

## Run it

```bash
npm install
npm run dev
```

With no Supabase keys the app runs in **demo mode** with tree #24 “Γιαγιά Μαρία” and sample updates, so you can click through everything.

## Go live (free tiers)

### 1. Supabase (database, login, photos, chat)
1. Create a project at supabase.com.
2. SQL Editor → run `supabase/migrations/0001_init.sql`, then `supabase/seed.sql`.
3. Authentication → URL configuration → add your app URL (e.g. `https://app.klaraki.com`) to *Site URL* and *Redirect URLs*.
4. Sign in once in the app with your email, then run the `tenant_members` insert at the bottom of `seed.sql` with your email. You now have `/producer`.

### 2. Cloudflare Pages (hosting)
1. Cloudflare dashboard → Workers & Pages → Create → Pages → connect this GitHub repo.
2. Build command `npm run build`, output folder `dist`.
3. Environment variables:
   - `VITE_SUPABASE_URL` = Project URL (Supabase → Settings → API)
   - `VITE_SUPABASE_ANON_KEY` = anon public key
   - `VITE_TENANT_SLUG` = `klaraki`
4. Custom domain: `app.klaraki.com` (and add it to the tenant’s `domains` in the `tenants` table).

Every push to `main` deploys automatically.

## Adding another grove (tenant)

Insert a row in `tenants` with its `slug`, `name`, `domains`, `species`, `species_label`, `location`, `accent_color` and `logo_url`.
The app picks the tenant by the domain it is opened on, so `app.othergrove.com` shows their brand.

## Still to build

- Create trees + adoptions automatically from the klaraki.com Stripe webhook (today: insert in `trees`, the family claims with the code).
- Push notifications for new journal posts.
- Real QR on the certificate (`/claim?code=…`).
- Greek / German translations of the app texts.
- Grower inbox to answer family messages (today: answer in Supabase or add `from_grove` messages).
