/**
 * Brings new orders over from the klaraki.com admin without changing that site.
 * BOOKMARK runs on klaraki.com/admin/trees: it reads the orders already loaded on the page and copies them.
 * It leaves out addresses and phones. The app then keeps only trees it doesn't have.
 */
function grab() {
  const say = (html: string) => {
    document.getElementById('kl-box')?.remove();
    const d = document.createElement('div'); d.id = 'kl-box';
    d.style.cssText = 'position:fixed;top:20px;right:20px;z-index:2147483647;background:#fffaf0;color:#2f2e1c;border:3px solid #3d4a1f;border-radius:16px;padding:20px;max-width:340px;font:18px/1.4 sans-serif;box-shadow:0 8px 40px rgba(0,0,0,.3)';
    d.innerHTML = html; document.body.append(d); return d;
  };
  if (!/(^|\.)klaraki\.com$/.test(location.hostname) || !location.pathname.startsWith('/admin')) { say('Άνοιξε πρώτα το klaraki.com/admin/trees και ξαναπάτα το.'); return; }
  const tab = [...document.querySelectorAll('button')].find((b) => /^Orders/.test(b.innerText.trim()));
  tab?.click();
  let tries = 0;
  const look = () => {
    type Any = Record<string, any>;
    let found: Any[] | null = null;
    for (const row of document.querySelectorAll('table tr')) {
      const key = Object.keys(row).find((k) => k.startsWith('__reactFiber'));
      let f: any = key && (row as any)[key];
      for (let i = 0; f && i < 60 && !found; i++, f = f.return) {
        let h = f.memoizedState;
        for (let n = 0; h && typeof h === 'object' && n < 60 && !found; n++, h = h.next) {
          const v = h.memoizedState;
          if (Array.isArray(v) && v[0] && typeof v[0] === 'object' && 'buyer_email' in v[0] && 'tree_code' in v[0]) found = v;
        }
      }
      if (found) break;
    }
    if (!found) { if (++tries < 20) setTimeout(look, 500); else say('Δεν βρήκα παραγγελίες σε αυτή τη σελίδα. Μπες στο admin, άνοιξε το Orders και ξαναπάτα το.'); return; }
    const s = (x: unknown) => String(x ?? '').trim();
    const rows = found.filter((o) => s(o.tree_code) && o.status === 'paid').map((o) => ({
      number: s(o.tree_no), code: s(o.tree_code),
      package: o.package === 'whole_tree_3' ? 'Whole Tree 3 years' : o.package === 'new_roots' ? 'New Roots' : 'Whole Tree 1 year',
      planted_for: s(o.cert_name) || (o.is_gift ? s(o.recipient_name) : s(o.buyer_first_name)), tree_name: s(o.tree_name_field),
      buyer_email: s(o.buyer_email).toLowerCase(), recipient_email: s(o.recipient_email).toLowerCase(),
      gift_from: o.is_gift ? `${s(o.buyer_first_name)} ${s(o.buyer_last_name)}`.trim() : '', gift_note: s(o.dedication),
      adopted_on: s(o.created_at).slice(0, 10), oil_deliveries_total: o.package === 'whole_tree_3' ? '3' : o.package === 'new_roots' ? '0' : '1'
    }));
    const d = say(`<b>${rows.length} δέντρα από το site</b><br><button style="margin-top:14px;font:600 18px sans-serif;padding:14px 20px;border:0;border-radius:12px;background:#3d4a1f;color:#fffaf0;cursor:pointer">Αντιγραφή</button>`);
    d.querySelector('button')!.onclick = () => navigator.clipboard.writeText(JSON.stringify({ klaraki: 1, rows }))
      .then(() => { d.innerHTML = '<b>Αντιγράφηκε.</b><br>Γύρνα στην εφαρμογή και πάτα «Επικόλληση».'; }, () => { d.innerHTML = 'Δεν αντιγράφηκε. Ξαναπάτα το.'; });
  };
  setTimeout(look, tab ? 800 : 0);
}
export const BOOKMARK = `javascript:(${encodeURIComponent(grab.toString())})()`;

export function readCopied(text: string): Record<string, string>[] | null {
  try { const j = JSON.parse(text); return j?.klaraki === 1 && Array.isArray(j.rows) ? j.rows : null; } catch { return null; }
}
