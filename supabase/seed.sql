-- Klaraki: tenant #1
insert into public.tenants (slug, name, domains, species, species_label, location, accent_color, logo_url, languages, contact_email)
values ('klaraki', 'Klaraki', '{app.klaraki.com,localhost}', 'olive', 'olive tree',
        'Koroni, Messinia, Greece', '#3d4a1f', '/logo.png', '{en,el,de}', 'info@klaraki.com')
on conflict (slug) do nothing;

-- After you sign in once in the app, make yourself the grove owner:
--   insert into public.tenant_members (tenant_id, user_id, role)
--   select t.id, u.id, 'owner' from public.tenants t, auth.users u
--   where t.slug = 'klaraki' and u.email = 'YOUR_EMAIL';
