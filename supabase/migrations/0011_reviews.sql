-- Public review pages, shown to every customer in the same way. Empty hides the button.
alter table public.tenants add column google_review text, add column trustpilot_review text;
update public.tenants set google_review = 'https://g.page/r/Cf9E5AlgI6IIEBM/review', trustpilot_review = 'https://www.trustpilot.com/evaluate/klaraki.com' where slug = 'klaraki';
