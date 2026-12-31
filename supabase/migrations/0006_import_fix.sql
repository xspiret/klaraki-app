-- On Supabase, pgcrypto lives in the "extensions" schema, so import_trees could not find gen_random_bytes().
alter function public.import_trees(uuid, jsonb) set search_path = public, extensions;
