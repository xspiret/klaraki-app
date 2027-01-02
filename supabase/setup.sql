-- Klaraki app: complete database setup. Run once in a NEW Supabase project.
-- Tree adoption platform: multi-tenant schema (Supabase / Postgres)
-- Every grove (tenant) has its own brand, trees, adopters, updates and messages.
-- Row Level Security keeps each tenant's data separate and each family sees only their own trees.

create extension if not exists "pgcrypto";

-- ───────────── Tenants (one per grove / producer) ─────────────
create table public.tenants (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,                 -- e.g. 'klaraki'
  name          text not null,                        -- e.g. 'Klaraki'
  domains       text[] not null default '{}',         -- e.g. {'app.klaraki.com'}
  species       text not null default 'olive',        -- olive | vine | cherry | chestnut | almond | citrus | other
  species_label text not null default 'olive tree',   -- shown in copy: "your olive tree"
  location      text,                                 -- e.g. 'Koroni, Messinia, Greece'
  accent_color  text not null default '#3d4a1f',
  logo_url      text,
  languages     text[] not null default '{en}',
  contact_email text,
  created_at    timestamptz not null default now()
);

-- Producer staff who can manage a tenant
create table public.tenant_members (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null default 'owner' check (role in ('owner','staff')),
  primary key (tenant_id, user_id)
);

-- ───────────── Trees ─────────────
create table public.trees (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  number        int not null,
  code          text unique not null,                 -- claim / lookup code printed on the certificate
  package       text not null,                        -- e.g. 'New Roots'
  tree_name     text,                                 -- e.g. 'Γιαγιά Μαρία'
  planted_for   text,                                 -- e.g. 'Mum'
  dedication    text,                                 -- private, never public
  planted_on    date,
  row_label     text,                                 -- e.g. 'Row 3'
  lat           numeric(9,6),
  lng           numeric(9,6),
  hero_photo    text,                                 -- storage path or URL
  created_at    timestamptz not null default now(),
  unique (tenant_id, number)
);

-- Which user follows which tree (buyer, gift recipient, family members)
create table public.adoptions (
  tree_id     uuid not null references public.trees(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null default 'owner' check (role in ('owner','family')),
  gift_from   text,                                   -- 'Maria K.'
  gift_note   text,                                   -- message shown when the gift is unwrapped
  unwrapped_at timestamptz,
  created_at  timestamptz not null default now(),
  primary key (tree_id, user_id)
);

-- ───────────── Journal updates from the grove ─────────────
create table public.updates (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  moment     text not null default 'grove',           -- rain | bloom | prune | harvest | planted | grove
  title      text not null,
  body       text,
  photo      text,
  author     text,                                    -- 'Giorgos'
  created_at timestamptz not null default now()
);

-- An update goes to all trees of the tenant (no rows) or to specific trees (rows here)
create table public.update_trees (
  update_id uuid not null references public.updates(id) on delete cascade,
  tree_id   uuid not null references public.trees(id) on delete cascade,
  primary key (update_id, tree_id)
);

create table public.reactions (
  update_id  uuid not null references public.updates(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (update_id, user_id)
);

-- ───────────── Messages between a family and the grove ─────────────
create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  tree_id    uuid not null references public.trees(id) on delete cascade,
  sender     uuid references auth.users(id) on delete set null,
  from_grove boolean not null default false,
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index on public.trees (tenant_id);
create index on public.updates (tenant_id, created_at desc);
create index on public.messages (tree_id, created_at);

-- ───────────── Helper functions ─────────────
create or replace function public.is_member(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tenant_members where tenant_id = t and user_id = auth.uid());
$$;

create or replace function public.follows_tree(tr uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from adoptions where tree_id = tr and user_id = auth.uid());
$$;

-- Claim a tree with the code from the certificate / gift email
create or replace function public.claim_tree(claim_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into tid from trees where code = upper(trim(claim_code));
  if tid is null then raise exception 'code not found'; end if;
  insert into adoptions (tree_id, user_id, role)
    values (tid, auth.uid(), case when exists (select 1 from adoptions where tree_id = tid) then 'family' else 'owner' end)
    on conflict do nothing;
  return tid;
end $$;

-- ───────────── Row Level Security ─────────────
alter table public.tenants        enable row level security;
alter table public.tenant_members enable row level security;
alter table public.trees          enable row level security;
alter table public.adoptions      enable row level security;
alter table public.updates        enable row level security;
alter table public.update_trees   enable row level security;
alter table public.reactions      enable row level security;
alter table public.messages       enable row level security;

-- Tenant branding is public (the app needs it before login)
create policy tenants_read   on public.tenants for select using (true);
create policy tenants_update on public.tenants for update using (is_member(id));

create policy members_read on public.tenant_members for select using (user_id = auth.uid() or is_member(tenant_id));

create policy trees_read  on public.trees for select using (follows_tree(id) or is_member(tenant_id));
create policy trees_write on public.trees for all    using (is_member(tenant_id)) with check (is_member(tenant_id));

create policy adoptions_read   on public.adoptions for select using (user_id = auth.uid() or exists (select 1 from trees t where t.id = tree_id and is_member(t.tenant_id)));
create policy adoptions_update on public.adoptions for update using (user_id = auth.uid());

create policy updates_read on public.updates for select using (
  is_member(tenant_id)
  or exists (select 1 from update_trees ut where ut.update_id = id and follows_tree(ut.tree_id))
  or (not exists (select 1 from update_trees ut where ut.update_id = id)
      and exists (select 1 from trees t join adoptions a on a.tree_id = t.id where t.tenant_id = updates.tenant_id and a.user_id = auth.uid()))
);
create policy updates_write on public.updates for all using (is_member(tenant_id)) with check (is_member(tenant_id));

create policy update_trees_read  on public.update_trees for select using (follows_tree(tree_id) or exists (select 1 from trees t where t.id = tree_id and is_member(t.tenant_id)));
create policy update_trees_write on public.update_trees for all using (exists (select 1 from trees t where t.id = tree_id and is_member(t.tenant_id)));

create policy reactions_read   on public.reactions for select using (true);
create policy reactions_insert on public.reactions for insert with check (user_id = auth.uid());
create policy reactions_delete on public.reactions for delete using (user_id = auth.uid());

create policy messages_read on public.messages for select using (follows_tree(tree_id) or is_member(tenant_id));
create policy messages_family_insert on public.messages for insert with check (
  follows_tree(tree_id) and sender = auth.uid() and from_grove = false);
create policy messages_grove_insert on public.messages for insert with check (
  is_member(tenant_id) and from_grove = true);

-- ───────────── Storage bucket for grove photos ─────────────
insert into storage.buckets (id, name, public) values ('grove-photos', 'grove-photos', true)
  on conflict (id) do nothing;
create policy grove_photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'grove-photos' and is_member(((storage.foldername(name))[1])::uuid));

-- Realtime for the chat
alter publication supabase_realtime add table public.messages;
-- v2: verified accounts, adoption term, oil shop, renewals, orders. Also tightens v1 policies.

-- ───────────── Trees: term, gift text, oil deliveries ─────────────
alter table public.trees
  add column adopted_on           date not null default current_date,
  add column term_ends_on         date,
  add column gift_from            text,
  add column gift_note            text,
  add column oil_deliveries_total int not null default 0 check (oil_deliveries_total >= 0),
  add column oil_deliveries_done  int not null default 0 check (oil_deliveries_done >= 0);

-- Emails that get a tree automatically once the person has proved they own the address.
create table public.tree_emails (
  tree_id    uuid not null references public.trees(id) on delete cascade,
  email      text not null check (email = lower(trim(email))),
  is_buyer   boolean not null default true,
  primary key (tree_id, email)
);
create index on public.tree_emails (email);

-- ───────────── Shop ─────────────
create table public.products (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants(id) on delete cascade,
  sku          text not null,
  kind         text not null check (kind in ('oil','renewal')),
  name_en      text not null,
  name_el      text not null,
  about_en     text not null default '',
  about_el     text not null default '',
  price_cents  int not null check (price_cents > 0),
  years        int not null default 0 check (years between 0 and 10),   -- renewal: years added
  stock        int check (stock >= 0),                                  -- null = unlimited
  max_qty      int not null default 1 check (max_qty between 1 and 20),
  adopter_discount_pct  int not null default 0 check (adopter_discount_pct between 0 and 90),
  adopter_discount_from date,                                           -- discount applies from this day
  active       boolean not null default false,
  sort         int not null default 0,
  unique (tenant_id, sku)
);

create table public.shipping_rates (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  country   text not null check (country ~ '^[A-Z]{2}$'),
  cents     int not null check (cents >= 0),        -- per box
  primary key (tenant_id, country)
);

create table public.orders (
  id             uuid primary key default gen_random_uuid(),
  number         bigint generated always as identity (start with 1001),
  tenant_id      uuid not null references public.tenants(id) on delete restrict,
  user_id        uuid references auth.users(id) on delete set null,
  email          text not null,
  product_id     uuid not null references public.products(id) on delete restrict,
  kind           text not null,
  title_en       text not null,
  title_el       text not null,
  tree_id        uuid references public.trees(id) on delete set null,
  qty            int not null,
  unit_cents     int not null,
  shipping_cents int not null default 0,
  total_cents    int not null,
  currency       text not null default 'eur',
  country        text,
  ship_to        jsonb,
  status         text not null default 'pending'
                 check (status in ('pending','expired','paid','preparing','shipped','delivered','refunded')),
  carrier        text,
  tracking       text,
  needs_review   text,                               -- set when a payment needs a human look
  stripe_session text unique,
  stripe_payment text,
  created_at     timestamptz not null default now(),
  paid_at        timestamptz
);
create index on public.orders (user_id, created_at desc);
create index on public.orders (tenant_id, created_at desc);
create index on public.orders (product_id) where status = 'pending';
create index on public.orders (stripe_payment);

create table public.claim_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  at      timestamptz not null default now()
);
create index on public.claim_attempts (user_id, at);

alter table public.tree_emails    enable row level security;
alter table public.products       enable row level security;
alter table public.shipping_rates enable row level security;
alter table public.orders         enable row level security;
alter table public.claim_attempts enable row level security;   -- no policies: functions only

create policy tree_emails_grower on public.tree_emails for select using (
  exists (select 1 from trees t where t.id = tree_id and is_member(t.tenant_id)));
create policy products_read  on public.products for select to authenticated using (active or is_member(tenant_id));
create policy products_write on public.products for update to authenticated using (is_member(tenant_id)) with check (is_member(tenant_id));
create policy rates_read     on public.shipping_rates for select to authenticated using (true);
create policy orders_read    on public.orders for select to authenticated using (user_id = auth.uid() or is_member(tenant_id));
-- Orders are written only by the functions below, never directly by a browser.
revoke insert, update, delete on public.orders, public.tree_emails, public.shipping_rates from anon, authenticated;
revoke insert, delete on public.products from anon, authenticated;
revoke all on public.claim_attempts from anon, authenticated;

-- ───────────── Tighten v1 ─────────────
-- v1 let a user rewrite any column of their adoption row, including tree_id (= access to someone else's tree).
revoke insert, update, delete on public.adoptions from anon, authenticated;
grant update (unwrapped_at) on public.adoptions to authenticated;
drop policy adoptions_update on public.adoptions;
create policy adoptions_update on public.adoptions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Messages must carry the tenant of their tree; growers can only sign as themselves.
drop policy messages_family_insert on public.messages;
drop policy messages_grove_insert on public.messages;
create policy messages_family_insert on public.messages for insert to authenticated with check (
  follows_tree(tree_id) and sender = auth.uid() and from_grove = false
  and tenant_id = (select t.tenant_id from trees t where t.id = tree_id));
create policy messages_grove_insert on public.messages for insert to authenticated with check (
  is_member(tenant_id) and sender = auth.uid() and from_grove = true
  and tenant_id = (select t.tenant_id from trees t where t.id = tree_id));

drop policy update_trees_write on public.update_trees;
create policy update_trees_write on public.update_trees for all to authenticated
  using (exists (select 1 from trees t where t.id = tree_id and is_member(t.tenant_id)))
  with check (exists (select 1 from trees t join updates u on u.tenant_id = t.tenant_id
                      where t.id = tree_id and u.id = update_id and is_member(t.tenant_id)));

-- Hearts were readable and insertable without seeing the post itself.
drop policy reactions_read on public.reactions;
drop policy reactions_insert on public.reactions;
create policy reactions_read on public.reactions for select to authenticated
  using (exists (select 1 from updates u where u.id = update_id));
create policy reactions_insert on public.reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from updates u where u.id = update_id));

-- ───────────── Linking people to trees ─────────────
-- Called after sign-in. Only a CONFIRMED email address opens the trees bought with it.
create or replace function public.link_my_trees() returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mail text; n int;
begin
  select lower(email) into mail from auth.users where id = me and email_confirmed_at is not null;
  if mail is null then return 0; end if;
  insert into adoptions (tree_id, user_id, role, gift_from, gift_note, created_at)
    select e.tree_id, me, case when e.is_buyer then 'owner' else 'family' end,
           case when e.is_buyer then null else t.gift_from end,
           case when e.is_buyer then null else t.gift_note end, t.adopted_on
    from tree_emails e join trees t on t.id = e.tree_id where e.email = mail
    on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Gift code. Returns a status (not an exception) so failed tries are recorded and limited.
drop function public.claim_tree(text);
create function public.claim_tree(claim_code text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t trees; tries int;
begin
  if not exists (select 1 from auth.users where id = me and email_confirmed_at is not null) then return 'not_signed_in'; end if;
  perform pg_advisory_xact_lock(hashtext('claim' || me::text));
  select count(*) into tries from claim_attempts where user_id = me and at > now() - interval '1 hour';
  if tries >= 8 then return 'too_many'; end if;
  select * into t from trees where code = upper(trim(claim_code));
  if t.id is null then
    insert into claim_attempts (user_id) values (me);
    return 'not_found';
  end if;
  insert into adoptions (tree_id, user_id, role, gift_from, gift_note, created_at)
    values (t.id, me, 'family', t.gift_from, t.gift_note, t.adopted_on) on conflict do nothing;
  return 'ok';
end $$;

-- ───────────── Checkout ─────────────
-- Price, discount, shipping and stock are decided here. The browser only says what it wants.
create function public.prepare_checkout(p_tenant uuid, p_sku text, p_qty int default 1, p_country text default null, p_tree uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mail text; p products; unit int; ship int := 0; held int; o orders;
begin
  select lower(email) into mail from auth.users where id = me and email_confirmed_at is not null;
  if mail is null then raise exception 'not_signed_in'; end if;
  -- lock the product so two people can't take the last box together
  select * into p from products where tenant_id = p_tenant and sku = p_sku and active for update;
  if p.id is null then raise exception 'not_available'; end if;
  if p_qty is null or p_qty < 1 or p_qty > p.max_qty then raise exception 'bad_quantity'; end if;

  unit := p.price_cents;
  if p.kind = 'oil' then
    select cents into ship from shipping_rates where tenant_id = p_tenant and country = upper(p_country);
    if ship is null then raise exception 'no_shipping'; end if;
    ship := ship * p_qty;
    if public.adopter_discount(p.id) > 0 then unit := round(unit * (100 - public.adopter_discount(p.id)) / 100.0); end if;
    p_tree := null;
  else
    if p_tree is null or not follows_tree(p_tree)
       or not exists (select 1 from trees where id = p_tree and tenant_id = p_tenant and term_ends_on is not null) then
      raise exception 'not_your_tree';
    end if;
    p_country := null;
  end if;

  update orders set status = 'expired' where user_id = me and product_id = p.id and status = 'pending';
  if p.stock is not null then
    select coalesce(sum(qty), 0) into held from orders
      where product_id = p.id and status = 'pending' and created_at > now() - interval '35 minutes';
    if p.stock - held < p_qty then raise exception 'sold_out'; end if;
  end if;

  insert into orders (tenant_id, user_id, email, product_id, kind, title_en, title_el, tree_id, qty, unit_cents, shipping_cents, total_cents, country)
    values (p_tenant, me, mail, p.id, p.kind, p.name_en, p.name_el, p_tree, p_qty, unit, ship, unit * p_qty + ship, upper(p_country))
    returning * into o;
  return to_jsonb(o);
end $$;

-- 10% adopter price: Whole Tree owners, while their term lasts, from the date set on the product.
create function public.adopter_discount(p_product uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select p.adopter_discount_pct from products p
    where p.id = p_product and p.kind = 'oil' and (p.adopter_discount_from is null or p.adopter_discount_from <= current_date)
      and exists (select 1 from adoptions a join trees t on t.id = a.tree_id
                  where a.user_id = auth.uid() and a.role = 'owner' and t.tenant_id = p.tenant_id
                    and t.package ilike 'Whole Tree%' and t.term_ends_on >= current_date)), 0);
$$;

-- Called only by the Stripe webhook (service role). Safe to run twice for the same payment.
create function public.fulfil_order(p_order uuid, p_session text, p_payment text, p_amount int, p_currency text, p_ship_to jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare o orders; p products; note text;
begin
  select * into o from orders where id = p_order for update;
  if o.id is null then return 'unknown_order'; end if;
  if o.paid_at is not null then return 'already_done'; end if;
  if p_amount is distinct from o.total_cents or lower(p_currency) is distinct from o.currency then
    note := format('Paid %s %s, expected %s %s', p_amount, p_currency, o.total_cents, o.currency);
  end if;
  select * into p from products where id = o.product_id for update;
  if note is null then
    if p.stock is not null then
      if p.stock < o.qty then note := 'Paid after the stock ran out'; end if;
      update products set stock = greatest(0, stock - o.qty) where id = p.id;
    end if;
    if o.kind = 'renewal' then
      update trees set term_ends_on = (greatest(term_ends_on, current_date) + make_interval(years => p.years))::date where id = o.tree_id;
      if not found then note := 'Tree not found for this renewal'; end if;
    end if;
  end if;
  update orders set status = case when o.kind = 'renewal' and note is null then 'delivered' else 'paid' end, paid_at = now(),
    stripe_session = coalesce(p_session, stripe_session), stripe_payment = p_payment, ship_to = p_ship_to, needs_review = note where id = o.id;
  return coalesce(note, 'ok');
end $$;

-- Full refund: marks the order and flags it. Stock and term are left for the grower to decide.
create function public.refund_order(p_payment text) returns void
language sql security definer set search_path = public as $$
  update orders set status = 'refunded',
    needs_review = case when kind = 'renewal' then 'Refunded: check the tree''s end date' else needs_review end
  where stripe_payment = p_payment and paid_at is not null and status <> 'refunded';
$$;

-- ───────────── Grower tools ─────────────
create function public.set_order_status(p_order uuid, p_status text, p_carrier text, p_tracking text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('paid','preparing','shipped','delivered') then raise exception 'bad_status'; end if;
  update orders set status = p_status, carrier = nullif(trim(p_carrier), ''), tracking = nullif(trim(p_tracking), ''), needs_review = null
    where id = p_order and is_member(tenant_id) and paid_at is not null and status <> 'refunded';
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- Import existing customers. One bad row stops the whole import, so nothing is half done. Re-running updates.
create function public.import_trees(p_tenant uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare r jsonb; tid uuid; n int := 0; mail text;
begin
  if not is_member(p_tenant) then raise exception 'not_allowed'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into trees (tenant_id, number, code, package, tree_name, planted_for, adopted_on, term_ends_on, planted_on, row_label, lat, lng, gift_from, gift_note, oil_deliveries_total)
    values (p_tenant, (r->>'number')::int,
      coalesce(upper(nullif(trim(r->>'code'), '')), 'KLR-' || (r->>'number') || '-' || upper(encode(gen_random_bytes(5), 'hex'))),
      coalesce(nullif(r->>'package', ''), 'New Roots'), nullif(r->>'tree_name', ''), nullif(r->>'planted_for', ''),
      coalesce(nullif(r->>'adopted_on', '')::date, current_date), nullif(r->>'term_ends_on', '')::date, nullif(r->>'planted_on', '')::date,
      nullif(r->>'row_label', ''), nullif(r->>'lat', '')::numeric, nullif(r->>'lng', '')::numeric,
      nullif(r->>'gift_from', ''), nullif(r->>'gift_note', ''), coalesce(nullif(r->>'oil_deliveries_total', '')::int, 0))
    on conflict (tenant_id, number) do update set
      package = excluded.package, tree_name = coalesce(excluded.tree_name, trees.tree_name), planted_for = coalesce(excluded.planted_for, trees.planted_for),
      -- never shorten a term that a renewal has already extended
      term_ends_on = greatest(trees.term_ends_on, excluded.term_ends_on),
      planted_on = coalesce(excluded.planted_on, trees.planted_on), row_label = coalesce(excluded.row_label, trees.row_label),
      lat = coalesce(excluded.lat, trees.lat), lng = coalesce(excluded.lng, trees.lng),
      gift_from = coalesce(excluded.gift_from, trees.gift_from), gift_note = coalesce(excluded.gift_note, trees.gift_note)
    returning id into tid;
    foreach mail in array array[r->>'buyer_email', r->>'recipient_email'] loop
      mail := lower(trim(coalesce(mail, '')));
      if mail like '%_@_%' then
        insert into tree_emails (tree_id, email, is_buyer) values (tid, mail, mail = lower(trim(coalesce(r->>'buyer_email', '')))) on conflict do nothing;
      end if;
    end loop;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Correct the emails of a tree. Whoever is taken off also loses access, so a typo never leaves a stranger inside.
create function public.set_tree_emails(p_tree uuid, p_buyer text, p_recipient text) returns void
language plpgsql security definer set search_path = public as $$
declare b text := lower(trim(coalesce(p_buyer, ''))); r text := lower(trim(coalesce(p_recipient, '')));
begin
  if not exists (select 1 from trees where id = p_tree and is_member(tenant_id)) then raise exception 'not_allowed'; end if;
  if (b <> '' and b not like '%_@_%') or (r <> '' and r not like '%_@_%') then raise exception 'bad_email'; end if;
  delete from adoptions a using tree_emails e, auth.users u
    where e.tree_id = p_tree and a.tree_id = p_tree and u.id = a.user_id and lower(u.email) = e.email and e.email not in (b, r);
  delete from tree_emails where tree_id = p_tree;
  if b <> '' then insert into tree_emails values (p_tree, b, true); end if;
  if r <> '' and r <> b then insert into tree_emails values (p_tree, r, false); end if;
end $$;

-- ───────────── Account ─────────────
-- Order rows stay (bookkeeping), without the link to the person's account.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Functions are callable by everyone by default in Postgres: close that, then open only what is needed.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_member(uuid), public.follows_tree(uuid) to anon, authenticated;
grant execute on function public.link_my_trees(), public.claim_tree(text), public.prepare_checkout(uuid, text, int, text, uuid),
  public.adopter_discount(uuid), public.set_order_status(uuid, text, text, text), public.import_trees(uuid, jsonb), public.set_tree_emails(uuid, text, text), public.delete_my_account() to authenticated;
grant execute on function public.fulfil_order(uuid, text, text, int, text, jsonb), public.refund_order(text) to service_role;

-- ───────────── Table access ─────────────
-- New Supabase projects give the API no access to new tables. Open exactly what the app uses; row policies still apply.
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant select on public.tenants to anon, authenticated;
grant select on public.tenant_members, public.trees, public.adoptions, public.updates, public.update_trees, public.reactions,
  public.messages, public.tree_emails, public.products, public.shipping_rates, public.orders to authenticated;
grant update on public.tenants, public.trees, public.products to authenticated;
grant update (unwrapped_at) on public.adoptions to authenticated;
grant insert on public.updates, public.update_trees, public.reactions, public.messages to authenticated;
grant delete on public.reactions to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
-- Pictures the owner can change from Admin > App pictures.
alter table public.tenants
  add column if not exists login_photo text,   -- beside the sign-in form (public)
  add column if not exists tree_photo  text;   -- shown for trees that have no photo of their own yet
-- Klaraki: tenant #1
insert into public.tenants (slug, name, domains, species, species_label, location, accent_color, logo_url, languages, contact_email)
values ('klaraki', 'Klaraki', '{app.klaraki.com,localhost}', 'olive', 'olive tree',
        'Koroni, Messinia, Greece', '#3d4a1f', '/logo.png', '{en,el}', 'info@klaraki.com')
on conflict (slug) do nothing;

-- Oil: same price as Little Branch on klaraki.com. Stock starts at 0 on purpose: the website sells from the same
-- boxes, so decide how many belong to the app and set it in Admin.
insert into public.products (tenant_id, sku, kind, name_en, name_el, about_en, about_el, price_cents, years, stock, max_qty, adopter_discount_pct, adopter_discount_from, active, sort)
select id, 'oil-1500', 'oil', 'Extra virgin olive oil, 1.5 L', 'Εξαιρετικό παρθένο ελαιόλαδο, 1,5 L',
  '3 tins of 500 ml from our family grove in Koroni.', '3 δοχεία των 500 ml από τον οικογενειακό μας ελαιώνα στην Κορώνη.',
  6900, 0, 0, 3, 10, '2027-10-01', true, 1 from public.tenants where slug = 'klaraki'
on conflict do nothing;
-- Renewal: EUR 29 per year is a draft price. Hidden until the owner confirms it.
insert into public.products (tenant_id, sku, kind, name_en, name_el, about_en, about_el, price_cents, years, active, sort)
select id, 'renew-1y', 'renewal', 'Keep my tree for one more year', 'Κρατάω το δέντρο μου έναν χρόνο ακόμη',
  'Your plaque stays, and you keep getting its yearly photo and news.', 'Η πινακίδα σου μένει και συνεχίζεις να παίρνεις την ετήσια φωτογραφία και τα νέα του.',
  2900, 1, false, 2 from public.tenants where slug = 'klaraki'
on conflict do nothing;

-- Free shipping in the EU, EUR 30 per box to US, UK, Canada, Australia.
insert into public.shipping_rates (tenant_id, country, cents)
select t.id, c, case when c in ('US','GB','CA','AU') then 3000 else 0 end
from public.tenants t, unnest(string_to_array('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE US GB CA AU', ' ')) c
where t.slug = 'klaraki' on conflict do nothing;

-- After you create your own account in the app, make yourself the grove owner:
--   insert into public.tenant_members (tenant_id, user_id, role)
--   select t.id, u.id, 'owner' from public.tenants t, auth.users u
--   where t.slug = 'klaraki' and u.email = 'YOUR_EMAIL';
-- Emails for messages (through Resend) and the grower's saved replies.
-- The Resend key lives in Supabase Vault under the name 'resend_api_key'. Without it nothing is sent and messages still work.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end $$;

alter table public.tenants
  add column if not exists app_url    text not null default 'https://klaraki-app.pages.dev',
  add column if not exists email_from text not null default 'Klaraki <info@klaraki.com>';

create table public.quick_replies (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  title      text not null check (length(title) between 1 and 60),
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.quick_replies enable row level security;
create policy quick_replies_grower on public.quick_replies for all to authenticated
  using (is_member(tenant_id)) with check (is_member(tenant_id));
revoke all on public.quick_replies from anon, authenticated;
grant select, insert, update, delete on public.quick_replies to authenticated;
grant all on public.quick_replies to service_role;

-- A person can write at most 30 messages an hour.
create function public.limit_messages() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.from_grove and (select count(*) from public.messages m
      where m.sender = new.sender and not m.from_grove and m.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many';
  end if;
  return new;
end $$;
create trigger messages_limit before insert on public.messages for each row execute function public.limit_messages();

create function public.html_text(t text) returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(replace(t, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), chr(10), '<br>');
$$;

-- Runs after a message is saved. Sending is handed to the background, and any problem here never stops the message.
create function public.email_message() returns trigger language plpgsql security definer set search_path = '' as $$
declare k text; tn public.tenants; tr public.trees; name text; mail text; prev public.messages;
        subject text; head text; note text; link text; button text; html text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where vault.decrypted_secrets.name = 'resend_api_key';
  if k is null then return null; end if;
  select * into tn from public.tenants where id = new.tenant_id;
  select * into tr from public.trees where id = new.tree_id;
  name := coalesce(tr.tree_name, tr.planted_for, '') || ' #' || tr.number;

  -- Several messages in a row from the same side: one email is enough.
  select * into prev from public.messages m where m.tree_id = new.tree_id and m.id <> new.id order by m.created_at desc limit 1;
  if prev.from_grove = new.from_grove and prev.created_at > now() - interval '15 minutes' then return null; end if;

  if new.from_grove then
    subject := 'A message from the grove / Μήνυμα από τον ελαιώνα';
    head := 'The grove answered you / Ο ελαιώνας σου απάντησε';
    note := 'Please answer in the app, so we see it next to your tree. / Απάντησε από την εφαρμογή, για να το δούμε δίπλα στο δέντρο σου.';
    link := tn.app_url || '/grove'; button := 'Open messages / Άνοιξε τα μηνύματα';
  else
    subject := 'Νέο μήνυμα: ' || name;
    head := 'Νέο μήνυμα για το δέντρο ' || name;
    note := 'Απάντησε από την εφαρμογή. Αν απαντήσεις σε αυτό το email, ο πελάτης δεν θα το δει.';
    link := tn.app_url || '/admin/messages'; button := 'Απάντησε';
  end if;
  html := '<div style="background:#f5eddd;padding:32px 16px;font-family:Arial,sans-serif;color:#33321f"><div style="max-width:440px;margin:0 auto;background:#fffaf0;border:1px solid #e6d8bf;border-radius:16px;padding:28px">'
    || '<p style="font:bold 20px Georgia,serif;color:#3d4a1f;margin:0 0 14px">' || public.html_text(head) || '</p>'
    || '<p style="font-size:16px;line-height:1.5;margin:0 0 20px">' || public.html_text(left(new.body, 1000)) || '</p>'
    || '<p style="margin:0 0 20px"><a href="' || link || '" style="background:#3d4a1f;color:#f5eddd;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:12px;display:inline-block">' || button || '</a></p>'
    || '<p style="font-size:13px;line-height:1.5;color:#655f45;margin:0">' || note || '</p></div></div>';

  for mail in
    select tn.contact_email where not new.from_grove and tn.contact_email is not null
    union
    -- the people of this tree who wrote; if nobody did, whoever adopted it
    select u.email from public.adoptions a join auth.users u on u.id = a.user_id
      where new.from_grove and a.tree_id = new.tree_id and a.user_id is distinct from new.sender and u.email_confirmed_at is not null
        and (exists (select 1 from public.messages m where m.tree_id = new.tree_id and m.sender = a.user_id and not m.from_grove)
             or (a.role = 'owner' and not exists (select 1 from public.messages m where m.tree_id = new.tree_id and not m.from_grove)))
  loop
    perform net.http_post(url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', tn.email_from, 'to', mail, 'subject', subject, 'html', html));
  end loop;
  return null;
exception when others then
  raise warning 'email_message: %', sqlerrm;
  return null;
end $$;
create trigger messages_email after insert on public.messages for each row execute function public.email_message();
revoke execute on function public.limit_messages(), public.email_message(), public.html_text(text) from public, anon, authenticated;

insert into public.quick_replies (tenant_id, title, body)
select id, r.title, r.body from public.tenants, (values
  ('Φύτευση', 'Hello! We plant the young trees in early 2027, between January and March, depending on the weather. Within 14 days of planting we send you a photo and the exact spot of your tree. You will see them here in the app too.'),
  ('Αποστολή λαδιού', 'Hello! The oil ships in January and February 2027. As soon as your parcel leaves, we send you the tracking number.'),
  ('Από πού είναι το λάδι', 'Hello! The oil comes from the established trees of our family''s groves in Koroni, harvested this autumn. It does not come from your young tree, which still needs a few years.'),
  ('Επίσκεψη', 'Hello! We would love to welcome you to Koroni. Tell us roughly when you plan to travel and how many you are, and we will see what we can arrange.'),
  ('Ευχαριστώ', 'Thank you so much for your kind words. It means a lot to our family. Warm greetings from Koroni!')
) r(title, body) where slug = 'klaraki';
-- Email when a new photo or post is published. Sent in groups, so sign-up codes always have room in the daily limit.
create table public.email_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  news    boolean not null default true
);
create table public.news_queue (
  id         bigint generated always as identity primary key,
  update_id  uuid not null references public.updates(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  photo_url  text,
  sent_at    timestamptz,
  request_id bigint,
  tries      int not null default 0,
  unique (update_id, user_id)
);
create index on public.news_queue (id) where sent_at is null;
alter table public.email_prefs enable row level security;
alter table public.news_queue  enable row level security;   -- functions only
create policy email_prefs_own on public.email_prefs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.email_prefs, public.news_queue from anon, authenticated;
grant select, insert, update on public.email_prefs to authenticated;
grant delete on public.updates to authenticated;   -- growers only, by the existing policy
grant all on public.email_prefs, public.news_queue to service_role;

-- At most 70 news emails in 24 hours (Resend's free plan allows 100 in total).
create function public.send_news() returns int language plpgsql security definer set search_path = '' as $$
declare k text; room int; n int := 0; r record; batch jsonb := '[]'; ids bigint[] := '{}'; req bigint;
begin
  perform pg_advisory_xact_lock(hashtext('send_news'));
  -- a group Resend refused goes back in the queue, up to 3 times
  update public.news_queue q set sent_at = null, request_id = null from net._http_response h
    where h.id = q.request_id and q.sent_at > now() - interval '3 hours' and q.tries < 3 and coalesce(h.status_code, 500) >= 400;
  select decrypted_secret into k from vault.decrypted_secrets where vault.decrypted_secrets.name = 'resend_api_key';
  if k is null then return 0; end if;
  select 70 - count(*) into room from public.news_queue where sent_at > now() - interval '24 hours';
  if room <= 0 then return 0; end if;
  for r in
    select q.id, u.email, up.title, up.body, q.photo_url, tn.email_from, tn.app_url
    from public.news_queue q join auth.users u on u.id = q.user_id join public.updates up on up.id = q.update_id join public.tenants tn on tn.id = up.tenant_id
    where q.sent_at is null and q.tries < 3 and not exists (select 1 from public.email_prefs p where p.user_id = q.user_id and not p.news)
    order by q.id limit room
  loop
    ids := ids || r.id; n := n + 1;
    batch := batch || jsonb_build_array(jsonb_build_object('from', r.email_from, 'to', r.email,
      'subject', 'New photo from the grove / Νέα από τον ελαιώνα: ' || left(r.title, 80),
      'html', '<div style="background:#f5eddd;padding:32px 16px;font-family:Arial,sans-serif;color:#33321f"><div style="max-width:480px;margin:0 auto;background:#fffaf0;border:1px solid #e6d8bf;border-radius:16px;overflow:hidden">'
        || case when r.photo_url is not null then '<img src="' || public.html_text(r.photo_url) || '" alt="" width="480" style="display:block;width:100%;height:auto">' else '' end
        || '<div style="padding:26px"><p style="font:bold 22px Georgia,serif;color:#3d4a1f;margin:0 0 12px">' || public.html_text(r.title) || '</p>'
        || case when coalesce(r.body, '') <> '' then '<p style="font-size:16px;line-height:1.5;margin:0 0 20px">' || public.html_text(left(r.body, 1500)) || '</p>' else '' end
        || '<p style="margin:0 0 22px"><a href="' || r.app_url || '/journal" style="background:#3d4a1f;color:#f5eddd;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:12px;display:inline-block">See it in the app / Δες το στην εφαρμογή</a></p>'
        || '<p style="font-size:13px;line-height:1.5;color:#655f45;margin:0">Don''t want these emails? Turn them off under <a href="' || r.app_url || '/account" style="color:#3d4a1f">Account</a>. / Δεν τα θέλεις; Κλείσ'' τα από το <a href="' || r.app_url || '/account" style="color:#3d4a1f">Προφίλ</a>.</p></div></div></div>'));
  end loop;
  if n = 0 then return 0; end if;
  req := net.http_post(url := 'https://api.resend.com/emails/batch',
    headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'), body := batch);
  update public.news_queue set sent_at = now(), request_id = req, tries = tries + 1 where id = any(ids);
  return n;
end $$;

-- Called by the grower right after posting. Returns how many people will get the email.
create function public.announce_update(p_update uuid, p_photo_url text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare up public.updates; n int;
begin
  select * into up from public.updates where id = p_update;
  if up.id is null or not public.is_member(up.tenant_id) then raise exception 'not_allowed'; end if;
  insert into public.news_queue (update_id, user_id, photo_url)
    select distinct up.id, a.user_id, case when p_photo_url like 'https://%' then p_photo_url end
    from public.adoptions a join public.trees t on t.id = a.tree_id join auth.users u on u.id = a.user_id
    where t.tenant_id = up.tenant_id and u.email_confirmed_at is not null
      and not exists (select 1 from public.email_prefs p where p.user_id = a.user_id and not p.news)
      and (not exists (select 1 from public.update_trees x where x.update_id = up.id)
           or exists (select 1 from public.update_trees x where x.update_id = up.id and x.tree_id = a.tree_id))
    on conflict do nothing;
  get diagnostics n = row_count;
  begin perform public.send_news(); exception when others then raise warning 'send_news: %', sqlerrm; end;
  return n;
end $$;
revoke execute on function public.send_news(), public.announce_update(uuid, text) from public, anon, authenticated;
grant execute on function public.announce_update(uuid, text) to authenticated;

-- Every 10 minutes: send what is still waiting.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('klaraki-news', '*/10 * * * *', 'select public.send_news()');
  end if;
end $$;

-- Fix: posting to chosen trees failed, because this rule and the one on updates asked each other in a circle.
create function public.can_target(p_update uuid, p_tree uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trees t join public.updates u on u.tenant_id = t.tenant_id
                 where t.id = p_tree and u.id = p_update and public.is_member(t.tenant_id));
$$;
revoke execute on function public.can_target(uuid, uuid) from public, anon;
grant execute on function public.can_target(uuid, uuid) to authenticated;
drop policy update_trees_write on public.update_trees;
create policy update_trees_write on public.update_trees for all to authenticated
  using (public.can_target(update_id, tree_id)) with check (public.can_target(update_id, tree_id));

-- Fix: a post for one tree was visible to every family. The old rule could not see other families' rows,
-- so it took "for that tree only" to mean "for everyone". This check looks at all rows.
create function public.can_see_update(p_update uuid, p_tenant uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_member(p_tenant)
    or exists (select 1 from public.update_trees x join public.adoptions a on a.tree_id = x.tree_id where x.update_id = p_update and a.user_id = auth.uid())
    or (not exists (select 1 from public.update_trees x where x.update_id = p_update)
        and exists (select 1 from public.adoptions a join public.trees t on t.id = a.tree_id where a.user_id = auth.uid() and t.tenant_id = p_tenant));
$$;
revoke execute on function public.can_see_update(uuid, uuid) from public, anon;
grant execute on function public.can_see_update(uuid, uuid) to authenticated;
drop policy updates_read on public.updates;
create policy updates_read on public.updates for select to authenticated using (public.can_see_update(id, tenant_id));

-- On Supabase, pgcrypto lives in the "extensions" schema, so import_trees could not find gen_random_bytes().
alter function public.import_trees(uuid, jsonb) set search_path = public, extensions;

-- Prices stay hidden until the owner opens the shop from Admin > Prices.
update public.products set active = false where kind = 'oil';

-- Adopter price: Whole Tree buyers and the people their gifts name, while the term lasts.
-- adopter_discount_until: only trees adopted up to that day. Empty = everyone.
alter table public.products add column adopter_discount_until date;
create or replace function public.adopter_discount(p_product uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select p.adopter_discount_pct from products p
    where p.id = p_product and p.kind = 'oil' and (p.adopter_discount_from is null or p.adopter_discount_from <= current_date)
      and exists (select 1 from adoptions a join trees t on t.id = a.tree_id
                  join auth.users u on u.id = a.user_id
                  where a.user_id = auth.uid() and t.tenant_id = p.tenant_id
                    and exists (select 1 from tree_emails e where e.tree_id = t.id and e.email = lower(u.email))
                    and (p.adopter_discount_until is null or t.adopted_on <= p.adopter_discount_until)
                    and t.package ilike 'Whole Tree%' and t.term_ends_on >= current_date)), 0);
$$;

-- Everyone who has an account, for the owner only. People without a tree are listed only when the project has one grove.
create function public.list_accounts(p_tenant uuid)
returns table (id uuid, email text, name text, created_at timestamptz, confirmed boolean, last_sign_in_at timestamptz, admin boolean, trees jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(p_tenant) then raise exception 'not_allowed'; end if;
  return query
    select u.id, u.email::text, u.raw_user_meta_data ->> 'name', u.created_at, u.email_confirmed_at is not null, u.last_sign_in_at,
      exists (select 1 from public.tenant_members m where m.user_id = u.id and m.tenant_id = p_tenant),
      coalesce((select jsonb_agg(a.tree_id order by t.number) from public.adoptions a join public.trees t on t.id = a.tree_id
                where a.user_id = u.id and t.tenant_id = p_tenant), '[]'::jsonb)
    from auth.users u
    where exists (select 1 from public.adoptions a join public.trees t on t.id = a.tree_id where a.user_id = u.id and t.tenant_id = p_tenant)
       or exists (select 1 from public.tenant_members m where m.user_id = u.id and m.tenant_id = p_tenant)
       or (not exists (select 1 from public.adoptions a where a.user_id = u.id) and (select count(*) from public.tenants) = 1)
    order by u.created_at desc;
end $$;
revoke execute on function public.list_accounts(uuid) from public, anon;
grant execute on function public.list_accounts(uuid) to authenticated;

-- The app's own address, used in the links of every email.
alter table public.tenants alter column app_url set default 'https://app.klaraki.com';
update public.tenants set app_url = 'https://app.klaraki.com' where slug = 'klaraki';

-- One place for the owner to see whether everything works, so nobody has to open Supabase or Resend.
create function public.system_health(p_tenant uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; n bigint; t timestamptz;
begin
  if not public.is_member(p_tenant) then raise exception 'not_allowed'; end if;
  r := jsonb_build_object(
    'email_key', exists (select 1 from vault.decrypted_secrets s where s.name = 'resend_api_key' and s.decrypted_secret <> ''),
    -- answers are kept for a few hours only
    'email_failed', (select count(*) from net._http_response h where coalesce(h.status_code, 500) >= 400),
    'news_waiting', (select count(*) from public.news_queue q where q.sent_at is null and q.tries < 3),
    'news_failed', (select count(*) from public.news_queue q where q.sent_at is null and q.tries >= 3),
    'db_bytes', pg_database_size(current_database()));
  begin
    execute $q$ select max(d.start_time) from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'klaraki-news' and d.status = 'succeeded' $q$ into t;
    r := r || jsonb_build_object('last_run', t);
  exception when others then null; end;
  begin
    execute $q$ select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o $q$ into n;
    r := r || jsonb_build_object('photo_bytes', n);
  exception when others then null; end;
  return r;
end $$;
revoke execute on function public.system_health(uuid) from public, anon;
grant execute on function public.system_health(uuid) to authenticated;

-- The owner can try a purchase while the shop is still closed to everyone else.
do $$ declare f text := pg_get_functiondef('public.prepare_checkout(uuid,text,int,text,uuid)'::regprocedure); begin
  if position('sku = p_sku and active for update' in f) = 0 then raise exception 'prepare_checkout changed'; end if;
  execute replace(f, 'sku = p_sku and active for update', 'sku = p_sku and (active or is_member(p_tenant)) for update');
end $$;

-- Order emails: paid -> owner and customer, shipped -> customer. A problem here never stops the order itself.
create function public.email_order() returns trigger language plpgsql security definer set search_path = '' as $$
declare k text; tn public.tenants; tr public.trees; el text; total text; ends text; m record;
begin
  select s.decrypted_secret into k from vault.decrypted_secrets s where s.name = 'resend_api_key';
  if k is null then return null; end if;
  select * into tn from public.tenants where id = new.tenant_id;
  select * into tr from public.trees where id = new.tree_id;
  total := '€' || trim(to_char(new.total_cents / 100.0, 'FM999990.00'));
  ends := to_char(tr.term_ends_on, 'DD/MM/YYYY');
  for m in
    select tn.contact_email as mail, 'Νέα παραγγελία #' || new.number || ': ' || total as subject, 'Νέα παραγγελία #' || new.number as head,
      new.title_el || ' × ' || new.qty || ', ' || total || ', ' || new.email || case when new.needs_review is not null then E'\nΘέλει έλεγχο: ' || new.needs_review else '' end as body,
      tn.app_url || '/admin/orders' as link, 'Δες την παραγγελία' as button
      where old.paid_at is null and new.paid_at is not null and tn.contact_email is not null
    union all
    select new.email, 'Thank you for your order / Ευχαριστούμε για την παραγγελία #' || new.number, 'Thank you / Ευχαριστούμε',
      new.title_en || ' × ' || new.qty || ', ' || total || E'\n' || new.title_el || case
        when new.kind = 'renewal' then E'\n\nYour adoption now runs until ' || coalesce(ends, '-') || '. / Η υιοθεσία σου ισχύει έως ' || coalesce(ends, '-') || '.'
        else E'\n\nWe will write to you when your parcel leaves. / Θα σου γράψουμε μόλις φύγει το δέμα σου.' end,
      tn.app_url || '/orders', 'My orders / Οι παραγγελίες μου'
      where old.paid_at is null and new.paid_at is not null and new.needs_review is null
    union all
    select new.email, 'Your olive oil is on its way / Το λάδι σου έφυγε', 'On its way / Στον δρόμο',
      coalesce(new.carrier || ' ', '') || coalesce(new.tracking, ''), tn.app_url || '/orders', 'My orders / Οι παραγγελίες μου'
      where new.status = 'shipped' and old.status in ('paid', 'preparing')
  loop
    perform net.http_post(url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', tn.email_from, 'to', m.mail, 'subject', m.subject, 'html',
        '<div style="background:#f5eddd;padding:32px 16px;font-family:Arial,sans-serif;color:#33321f"><div style="max-width:440px;margin:0 auto;background:#fffaf0;border:1px solid #e6d8bf;border-radius:16px;padding:28px">'
        || '<p style="font:bold 20px Georgia,serif;color:#3d4a1f;margin:0 0 14px">' || public.html_text(m.head) || '</p>'
        || '<p style="font-size:16px;line-height:1.5;margin:0 0 20px">' || public.html_text(m.body) || '</p>'
        || '<p style="margin:0"><a href="' || m.link || '" style="background:#3d4a1f;color:#f5eddd;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:12px;display:inline-block">' || m.button || '</a></p></div></div>'));
  end loop;
  return null;
exception when others then
  raise warning 'email_order: %', sqlerrm; return null;
end $$;
create trigger orders_email after update on public.orders for each row execute function public.email_order();
revoke execute on function public.email_order() from public, anon, authenticated;

-- Public review pages, shown to every customer in the same way. Empty hides the button.
alter table public.tenants add column google_review text, add column trustpilot_review text;
update public.tenants set google_review = 'https://g.page/r/Cf9E5AlgI6IIEBM/review', trustpilot_review = 'https://www.trustpilot.com/evaluate/klaraki.com' where slug = 'klaraki';
