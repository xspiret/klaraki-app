-- The app's own address, used in the links of every email.
alter table public.tenants alter column app_url set default 'https://app.klaraki.com';
update public.tenants set app_url = 'https://app.klaraki.com' where slug = 'klaraki';
