import { useEffect, useRef, useState } from 'react';
import { importTrees } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import { checkRows } from '../../lib/csv';
import { useI18n } from '../../lib/i18n';
import { BOOKMARK, readCopied } from '../../lib/site-import';
import type { Data } from './Admin';

type Row = Record<string, string>;
export function SiteImport({ d, done }: { d: Data; done: () => Promise<void> }) {
  const { tenant } = useApp();
  const { t } = useI18n();
  const mark = useRef<HTMLAnchorElement>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ends, setEnds] = useState('2029-12-31');
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  // React blocks javascript: links in JSX, and this one is only for dragging to the bookmarks bar.
  useEffect(() => { mark.current?.setAttribute('href', BOOKMARK); }, []);
  const have = new Set(d.trees.flatMap((x) => [String(x.number), x.code]));
  const fresh: Row[] = rows?.filter((r) => !have.has(r.number) && !have.has(r.code)).map((r) => ({ ...r, term_ends_on: ends })) ?? [];
  const problems = checkRows(fresh);

  function read(text: string) {
    const r = readCopied(text); setRows(r); setBad(!r);
    setMsg(r ? '' : t('This isn’t the copied list. Do step 2 again.', 'Δεν είναι η λίστα από το site. Κάνε ξανά το βήμα 2.'));
  }
  async function paste() {
    try { read(await navigator.clipboard.readText()); } catch { setBad(true); setMsg(t('The browser didn’t allow it. Click in the box below and press Ctrl+V.', 'Ο browser δεν το επέτρεψε. Κλίκαρε στο κουτί από κάτω και πάτα Ctrl+V.')); }
  }
  async function go() {
    setBusy(true);
    try { const n = await importTrees(tenant!, fresh); await done(); setRows(null); setBad(false); setMsg(t(`Done. ${n} new trees.`, `Έγινε. Νέα δέντρα: ${n}.`)); }
    catch (e) { setBad(true); setMsg(`${t('It wasn’t saved. Try again.', 'Δεν αποθηκεύτηκε. Δοκίμασε ξανά.')} ${(e as Error).message ?? ''}`); }
    setBusy(false);
  }
  return <>
    <h1>{t('New customers from klaraki.com', 'Νέοι πελάτες από το klaraki.com')}</h1>
    <p>{t('From a computer. No email goes to anyone.', 'Γίνεται από υπολογιστή. Δεν φεύγει email σε κανέναν.')}</p>
    <section className="card"><h2>{t('1. Once only', '1. Μόνο την πρώτη φορά')}</h2>
      <p>{t('Drag this button to your bookmarks bar (Ctrl+Shift+B shows the bar).', 'Σύρε αυτό το κουμπί στη μπάρα σελιδοδεικτών (με Ctrl+Shift+B εμφανίζεται η μπάρα).')}</p>
      <a ref={mark} className="btn btn-clay" onClick={(e) => { e.preventDefault(); setMsg(t('Drag it, don’t click it.', 'Σύρε το στη μπάρα, μην το πατήσεις εδώ.')); }}>{t('Klaraki to app', 'Klaraki στην εφαρμογή')}</a>
    </section>
    <section className="card"><h2>{t('2. Copy from the site', '2. Αντιγραφή από το site')}</h2>
      <p>{t('Open the site admin, click the bookmark, then click “Αντιγραφή”.', 'Άνοιξε το admin του site, πάτα τον σελιδοδείκτη και μετά «Αντιγραφή».')}</p>
      <a className="btn btn-ghost" href="https://klaraki.com/admin/trees" target="_blank" rel="noreferrer">{t('Open the site admin', 'Άνοιξε το admin του site')}</a>
    </section>
    <section className="card"><h2>{t('3. Paste here', '3. Επικόλληση εδώ')}</h2>
      <button className="btn btn-primary" onClick={paste}>{t('Paste', 'Επικόλληση')}</button>
      {bad && <textarea className="input" rows={2} aria-label={t('Paste here', 'Επικόλλησε εδώ')} value="" onChange={(e) => read(e.target.value)} />}
      {msg && <p role="status">{msg}</p>}
      {rows && <>
        <p><b>{t(`${fresh.length} new, ${rows.length - fresh.length} already here`, `Νέα: ${fresh.length}. Υπάρχουν ήδη: ${rows.length - fresh.length}.`)}</b></p>
        {fresh.length > 0 && <>
          <div className="list">{fresh.map((r) => <p key={r.number}>#{r.number} {r.planted_for}<span className="muted"> {r.package}, {r.recipient_email || r.buyer_email}</span></p>)}</div>
          <label className="field">{t('Adoption ends on', 'Λήξη υιοθεσίας')}<input className="input" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} /></label>
          {problems.slice(0, 5).map((p) => <p key={p} className="error">{p}</p>)}
          <button className="btn btn-primary" disabled={busy || !ends || problems.length > 0} onClick={go}>{busy ? t('Saving…', 'Αποθήκευση…') : t(`Add ${fresh.length} trees`, `Πέρασέ τα (${fresh.length})`)}</button>
        </>}
      </>}
    </section>
  </>;
}
