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
