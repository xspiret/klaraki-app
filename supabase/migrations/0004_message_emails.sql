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
