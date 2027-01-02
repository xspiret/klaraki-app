import Reviews from '../components/Reviews';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { changePassword, deleteAccount, isProducer, newsEmails, setNewsEmails, signOut } from '../lib/api';
import { useApp } from '../lib/app-context';
import { LangSwitch, useI18n } from '../lib/i18n';
import { isDemo } from '../lib/supabase';
import { termOf } from '../lib/term';
import { Screen, useErrorText } from '../components/Layout';
import { IconChevron } from '../components/Icons';
import { PasswordField } from './Auth';

export default function Account() {
  const { user, trees, tenant, setCurrent, demoSignIn } = useApp();
  const { t, num } = useI18n();
  const errorText = useErrorText();
  const [grower, setGrower] = useState(false);
  const [open, setOpen] = useState<'' | 'pw' | 'del'>('');
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [news, setNews] = useState<boolean | null>(null);
  useEffect(() => { newsEmails().then(setNews).catch(() => {}); }, []);
  async function toggleNews(v: boolean) { setNews(v); try { await setNewsEmails(v); } catch { setNews(!v); } }
  useEffect(() => { if (tenant) isProducer(tenant).then(setGrower).catch(() => {}); }, [tenant]);
  if (!user || !tenant) return null;

  async function leave(all: boolean) { await signOut(all); if (isDemo) demoSignIn(false); }
  async function savePw(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await changePassword(user!.email, cur, next); setMsg(t('Password changed. Other devices are signed out.', 'Ο κωδικός άλλαξε. Οι άλλες συσκευές αποσυνδέθηκαν.')); setOpen(''); setCur(''); setNext(''); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  async function remove(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await deleteAccount(); if (isDemo) demoSignIn(false); } catch (err) { setError(errorText(err)); setBusy(false); }
  }

  return (
    <Screen className="narrow">
      <div className="page-head"><h1>{user.name || t('Account', 'Προφίλ')}</h1><LangSwitch /></div>
      <p className="muted">{user.email}</p>
      {msg && <p className="note good" role="status">{msg}</p>}

      <section className="card">
        <h2>{t('My trees', 'Τα δέντρα μου')}</h2>
        <div className="list">
          {trees?.map(({ tree }) => { const left = termOf(tree).left; return (
            <Link key={tree.id} to="/" onClick={() => setCurrent(tree.id)}><span className="grow"><b>{tree.tree_name ?? tree.planted_for ?? `#${tree.number}`}</b><span className="muted">#{tree.number}{left !== null ? `, ${t(`${num(left)} days left`, `${num(left)} μέρες ακόμη`)}` : ''}</span></span><IconChevron size={18} /></Link>
          ); })}
          <Link to="/claim"><span className="grow">{t('Add a tree with a code', 'Πρόσθεσε δέντρο με κωδικό')}</span><IconChevron size={18} /></Link>
        </div>
      </section>

      <section className="card">
        <div className="list">
          <Link to="/orders"><span className="grow">{t('My orders', 'Οι παραγγελίες μου')}</span><IconChevron size={18} /></Link>
          <Link to="/certificate"><span className="grow">{t('Certificate', 'Πιστοποιητικό')}</span><IconChevron size={18} /></Link>
          {tenant.contact_email && <a href={`mailto:${tenant.contact_email}`}><span className="grow">{t('Email us', 'Στείλε μας email')}</span><IconChevron size={18} /></a>}
          {grower && <Link to="/admin"><span className="grow"><b>{t('Grower tools', 'Διαχείριση ελαιώνα')}</b></span><IconChevron size={18} /></Link>}
        </div>
      </section>

      <Reviews />

      {news !== null && <section className="card"><label className="check"><input type="checkbox" checked={news} onChange={(e) => toggleNews(e.target.checked)} />{t('Email me when there is a new photo from the grove', 'Στείλε μου email όταν μπαίνει νέα φωτογραφία')}</label></section>}

      <section className="card">
        <h2>{t('Security', 'Ασφάλεια')}</h2>
        <div className="list">
          <button aria-expanded={open === 'pw'} onClick={() => { setOpen(open === 'pw' ? '' : 'pw'); setError(''); }}><span className="grow">{t('Change password', 'Αλλαγή κωδικού')}</span><IconChevron size={18} /></button>
          {open === 'pw' && <form className="inline-form" onSubmit={savePw}>
            <PasswordField label={t('Current password', 'Τωρινός κωδικός')} value={cur} onChange={setCur} />
            <PasswordField label={t('New password', 'Νέος κωδικός')} value={next} onChange={setNext} fresh />
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary" disabled={busy}>{t('Save password', 'Αποθήκευση κωδικού')}</button>
          </form>}
          <button onClick={() => leave(false)}><span className="grow">{t('Sign out', 'Αποσύνδεση')}</span></button>
          <button onClick={() => leave(true)}><span className="grow">{t('Sign out on every device', 'Αποσύνδεση από όλες τις συσκευές')}</span></button>
          <button className="danger" aria-expanded={open === 'del'} onClick={() => { setOpen(open === 'del' ? '' : 'del'); setError(''); }}><span className="grow">{t('Delete my account', 'Διαγραφή λογαριασμού')}</span></button>
          {open === 'del' && <form className="inline-form" onSubmit={remove}>
            <p>{t('This removes your account for good. Your tree stays in the grove. We keep past orders for bookkeeping. Type your email to confirm.', 'Ο λογαριασμός σου διαγράφεται οριστικά. Το δέντρο σου μένει στον ελαιώνα. Κρατάμε τις παλιές παραγγελίες για το λογιστήριο. Γράψε το email σου για επιβεβαίωση.')}</p>
            <input className="input" aria-label="Email" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-clay" disabled={busy || confirm.trim().toLowerCase() !== user.email.toLowerCase()}>{t('Delete account', 'Διαγραφή λογαριασμού')}</button>
          </form>}
        </div>
      </section>
    </Screen>
  );
}
