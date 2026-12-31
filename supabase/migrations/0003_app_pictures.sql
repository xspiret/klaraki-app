-- Pictures the owner can change from Admin > App pictures.
alter table public.tenants
  add column if not exists login_photo text,   -- beside the sign-in form (public)
  add column if not exists tree_photo  text;   -- shown for trees that have no photo of their own yet
