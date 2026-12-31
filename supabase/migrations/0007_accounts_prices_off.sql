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
