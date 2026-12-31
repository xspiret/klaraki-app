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
