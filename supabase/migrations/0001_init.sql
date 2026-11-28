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
