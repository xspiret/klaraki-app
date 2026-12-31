import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAccounts, type Person } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import { useI18n } from '../../lib/i18n';
import type { Data } from './Admin';

export function Accounts({ d }: { d: Data }) {
  const { tenant, viewAs } = useApp();
  const { t, date } = useI18n();
  const nav = useNavigate();
  const [list, setList] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => { if (tenant) listAccounts(tenant).then(setList).catch(() => setFailed(true)); }, [tenant, d]);
  const joined = new Set(list?.map((p) => p.email.toLowerCase()));
  const invited = [...new Set(d.emails.map((e) => e.email))].filter((e) => !joined.has(e)).sort();
  const n = q.trim().toLowerCase();
  const tree = (id: string) => d.trees.find((x) => x.id === id);
  const label = (id: string) => { const x = tree(id); return x ? `#${x.number} ${x.tree_name ?? x.planted_for ?? ''}` : ''; };
  const numbers = (email: string) => d.emails.filter((e) => e.email === email).map((e) => label(e.tree_id)).join(', ');
  const hit = (...v: (string | null)[]) => !n || v.some((x) => x?.toLowerCase().includes(n));
  const people = list?.filter((p) => hit(p.email, p.name, ...p.trees.map(label))) ?? [];
  const waiting = invited.filter((e) => hit(e, numbers(e)));
  return <>
    <h1>{t('Accounts', 'Λογαριασμοί')}</h1>
    {failed && <p className="error">{t('The list didn’t load. Refresh to try again.', 'Η λίστα δεν φόρτωσε. Κάνε ανανέωση.')}</p>}
    <input className="input" type="search" aria-label={t('Search', 'Αναζήτηση')} placeholder={t('Email, name or tree', 'Email, όνομα ή δέντρο')} value={q} onChange={(e) => setQ(e.target.value)} />
    {list && <>
      <h2>{t(`Signed up: ${people.length}`, `Έχουν γραφτεί: ${people.length}`)}</h2>
      {people.map((p) => <section key={p.id} className="card">
        <div><b className="select">{p.email}</b>{p.name && <p>{p.name}</p>}</div>
        <p className="muted">{p.admin && <b>{t('Admin. ', 'Διαχειριστής. ')}</b>}{t(`Joined ${date(p.created_at)}. `, `Γράφτηκε ${date(p.created_at)}. `)}
          {!p.confirmed ? t('Email not confirmed yet.', 'Δεν έχει επιβεβαιώσει το email.') : p.last_sign_in_at ? t(`Last sign-in ${date(p.last_sign_in_at)}.`, `Τελευταία είσοδος ${date(p.last_sign_in_at)}.`) : ''}</p>
        {p.trees.length === 0 ? <p>{t('No tree yet.', 'Δεν έχει δέντρο ακόμη.')}</p>
          : <div className="actions">{p.trees.map((id) => tree(id) && <button key={id} className="btn btn-ghost btn-s" onClick={() => { viewAs(tree(id)!); nav('/'); }}>{t('See', 'Δες το')} {label(id)}</button>)}</div>}
      </section>)}
      <h2>{t(`Not signed up yet: ${waiting.length}`, `Δεν έχουν γραφτεί ακόμη: ${waiting.length}`)}</h2>
      {waiting.length > 0 && <div className="card list">{waiting.map((e) => <p key={e} className="person"><b className="select">{e}</b><span className="muted">{numbers(e)}</span></p>)}</div>}
    </>}
  </>;
}
