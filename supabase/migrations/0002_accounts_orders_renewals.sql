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
