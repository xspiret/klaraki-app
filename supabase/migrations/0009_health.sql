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
