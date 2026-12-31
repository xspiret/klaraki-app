-- The owner can try a purchase while the shop is still closed to everyone else.
do $$ declare f text := pg_get_functiondef('public.prepare_checkout(uuid,text,int,text,uuid)'::regprocedure); begin
  if position('sku = p_sku and active for update' in f) = 0 then raise exception 'prepare_checkout changed'; end if;
  execute replace(f, 'sku = p_sku and active for update', 'sku = p_sku and (active or is_member(p_tenant)) for update');
end $$;

-- Order emails: paid -> owner and customer, shipped -> customer. A problem here never stops the order itself.
create function public.email_order() returns trigger language plpgsql security definer set search_path = '' as $$
declare k text; tn public.tenants; tr public.trees; el text; total text; ends text; m record;
begin
  select s.decrypted_secret into k from vault.decrypted_secrets s where s.name = 'resend_api_key';
  if k is null then return null; end if;
  select * into tn from public.tenants where id = new.tenant_id;
  select * into tr from public.trees where id = new.tree_id;
  total := '€' || trim(to_char(new.total_cents / 100.0, 'FM999990.00'));
  ends := to_char(tr.term_ends_on, 'DD/MM/YYYY');
  for m in
    select tn.contact_email as mail, 'Νέα παραγγελία #' || new.number || ': ' || total as subject, 'Νέα παραγγελία #' || new.number as head,
      new.title_el || ' × ' || new.qty || ', ' || total || ', ' || new.email || case when new.needs_review is not null then E'\nΘέλει έλεγχο: ' || new.needs_review else '' end as body,
      tn.app_url || '/admin/orders' as link, 'Δες την παραγγελία' as button
      where old.paid_at is null and new.paid_at is not null and tn.contact_email is not null
    union all
    select new.email, 'Thank you for your order / Ευχαριστούμε για την παραγγελία #' || new.number, 'Thank you / Ευχαριστούμε',
      new.title_en || ' × ' || new.qty || ', ' || total || E'\n' || new.title_el || case
        when new.kind = 'renewal' then E'\n\nYour adoption now runs until ' || coalesce(ends, '-') || '. / Η υιοθεσία σου ισχύει έως ' || coalesce(ends, '-') || '.'
        else E'\n\nWe will write to you when your parcel leaves. / Θα σου γράψουμε μόλις φύγει το δέμα σου.' end,
      tn.app_url || '/orders', 'My orders / Οι παραγγελίες μου'
      where old.paid_at is null and new.paid_at is not null and new.needs_review is null
    union all
    select new.email, 'Your olive oil is on its way / Το λάδι σου έφυγε', 'On its way / Στον δρόμο',
      coalesce(new.carrier || ' ', '') || coalesce(new.tracking, ''), tn.app_url || '/orders', 'My orders / Οι παραγγελίες μου'
      where new.status = 'shipped' and old.status in ('paid', 'preparing')
  loop
    perform net.http_post(url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', tn.email_from, 'to', m.mail, 'subject', m.subject, 'html',
        '<div style="background:#f5eddd;padding:32px 16px;font-family:Arial,sans-serif;color:#33321f"><div style="max-width:440px;margin:0 auto;background:#fffaf0;border:1px solid #e6d8bf;border-radius:16px;padding:28px">'
        || '<p style="font:bold 20px Georgia,serif;color:#3d4a1f;margin:0 0 14px">' || public.html_text(m.head) || '</p>'
        || '<p style="font-size:16px;line-height:1.5;margin:0 0 20px">' || public.html_text(m.body) || '</p>'
        || '<p style="margin:0"><a href="' || m.link || '" style="background:#3d4a1f;color:#f5eddd;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:12px;display:inline-block">' || m.button || '</a></p></div></div>'));
  end loop;
  return null;
exception when others then
  raise warning 'email_order: %', sqlerrm; return null;
end $$;
create trigger orders_email after update on public.orders for each row execute function public.email_order();
revoke execute on function public.email_order() from public, anon, authenticated;
