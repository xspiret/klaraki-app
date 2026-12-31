import { supabase } from './supabase';
import { AppError, listAccounts, tenantTrees, treeEmails } from './api';
import type { Tenant } from './types';

const PAGE = 1000; // the API gives at most this many rows at a time
async function all(table: string, key: string, tenant?: string) {
  const out: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase!.from(table).select('*');
    if (tenant) q = q.eq('tenant_id', tenant);
    const { data, error } = await q.order(key).range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < PAGE) return out;
  }
}
/** Text for one cell. Text that Excel would run as a formula gets a leading apostrophe. */
const cell = (v: unknown) => { const s = String(v ?? ''); const x = /^[=+\-@]/.test(s) && isNaN(Number(s)) ? `'${s}` : s; return /[";\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
function save(name: string, text: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const day = () => new Date().toLocaleDateString('sv-SE');

/** Trees and emails for Excel. The same file can be pasted back under Trees > Add many from a spreadsheet. */
export async function downloadTrees(tenant: Tenant): Promise<number> {
  const [trees, emails] = await Promise.all([tenantTrees(tenant), treeEmails()]);
  const cols = ['number', 'code', 'package', 'planted_for', 'tree_name', 'buyer_email', 'recipient_email', 'gift_from', 'gift_note', 'adopted_on', 'term_ends_on', 'planted_on', 'row_label', 'lat', 'lng', 'oil_deliveries_total'];
  const mail = (id: string, buyer: boolean) => emails.find((e) => e.tree_id === id && e.is_buyer === buyer)?.email;
  const rows = trees.map((t) => { const r: Record<string, unknown> = { ...t, buyer_email: mail(t.id, true), recipient_email: mail(t.id, false) }; return cols.map((c) => cell(r[c])).join(';'); });
  save(`klaraki-trees-${day()}.csv`, `\uFEFF${cols.join(';')}\r\n${rows.join('\r\n')}\r\n`, 'text/csv');
  return trees.length;
}
/** Everything in the database except passwords, which nobody can read, and the photo files. */
export async function downloadAll(tenant: Tenant): Promise<void> {
  if (!supabase) throw new AppError('demo');
  const own = ['trees', 'updates', 'messages', 'orders', 'products', 'quick_replies'];
  const data: Record<string, unknown> = { made: new Date().toISOString(), tenant, accounts: await listAccounts(tenant) };
  for (const t of own) data[t] = await all(t, 'id', tenant.id);
  data.tree_emails = await all('tree_emails', 'tree_id'); data.adoptions = await all('adoptions', 'tree_id');
  data.update_trees = await all('update_trees', 'update_id'); data.shipping_rates = await all('shipping_rates', 'country', tenant.id);
  save(`klaraki-backup-${day()}.json`, JSON.stringify(data, null, 1), 'application/json');
}
