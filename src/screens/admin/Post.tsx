import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { postUpdate } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import { useI18n } from '../../lib/i18n';
import type { Tree } from '../../lib/types';
import { IconCamera } from '../../components/Icons';
import { useErrorText } from '../../components/Layout';

const IDEAS: { id: string; label: [string, string]; title: string; body: string }[] = [
  { id: 'planted', label: ['Planting', 'Φύτευση'], title: 'Planted in the grove', body: 'Your tree is in the ground. Welcome to the grove!' },
  { id: 'rain', label: ['Rain', 'Βροχή'], title: 'Rain in the grove', body: 'A good rain today. Perfect for the roots.' },
  { id: 'bloom', label: ['Blossom', 'Άνθη'], title: 'Blossom season', body: 'Tiny white flowers everywhere today.' },
  { id: 'prune', label: ['Pruning', 'Κλάδεμα'], title: 'A light trim', body: 'We gave the trees a light trim so they grow strong.' },
  { id: 'harvest', label: ['Harvest', 'Συγκομιδή'], title: 'Harvest day', body: 'The nets are out and the olives are coming down.' },
  { id: 'grove', label: ['Other', 'Άλλο'], title: '', body: '' }
];
export function Post({ trees }: { trees: Tree[] }) {
  const { tenant } = useApp();
  const { t } = useI18n();
  const errorText = useErrorText();
  const [idea, setIdea] = useState('grove');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [to, setTo] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(0);
  const [notify, setNotify] = useState(true);
  const [main, setMain] = useState(true);
  const [mails, setMails] = useState(0);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : ''), [photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const rows = [...new Set(trees.map((x) => x.row_label).filter(Boolean))] as string[];
  const target = to === 'all' ? trees : to.startsWith('row:') ? trees.filter((x) => x.row_label === to.slice(4)) : trees.filter((x) => x.id === to);
  async function send(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { setMails(await postUpdate(tenant!, { notify, main, moment: idea, title: title.trim(), body: body.trim(), author: 'Spyros', photo, treeIds: to === 'all' ? [] : target.map((x) => x.id) })); setSent(target.length); setPhoto(null); setTitle(''); setBody(''); }
    catch (err) { setError(errorText(err)); }
    setBusy(false);
  }
  return <>
    <h1>{t('Send a photo', 'Στείλε φωτογραφία')}</h1>
    {sent > 0 && <p className="note good" role="status">{t(`It’s now in the journal of ${sent} trees.`, `Μπήκε στο ημερολόγιο. Δέντρα: ${sent}.`)}{notify && ` ${mails === 0 ? t('Nobody has an account yet, so no email was sent.', 'Κανείς δεν έχει ακόμη λογαριασμό, οπότε δεν έφυγε email.') : t(`Emails: ${mails}.`, `Email: ${mails}.`)}`}{mails > 70 && ` ${t('They go out 70 a day.', 'Φεύγουν 70 την ημέρα.')}`}</p>}
    <form className="inline-form" onSubmit={send}>
      <label className="photo-drop">{preview ? <img src={preview} alt="" /> : <><IconCamera size={34} /><b>{t('Take or choose a photo', 'Τράβηξε ή διάλεξε φωτογραφία')}</b></>}<input className="sr" type="file" accept="image/*" onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); setSent(0); }} /></label>
      <div className="tree-pick" role="group" aria-label={t('What it shows', 'Τι δείχνει')}>{IDEAS.map((m) => <button type="button" key={m.id} className={`pick${idea === m.id ? ' on' : ''}`} aria-pressed={idea === m.id} onClick={() => { setIdea(m.id); setTitle(m.title); setBody(m.body); setSent(0); }}>{t(...m.label)}</button>)}</div>
      <label className="field">{t('Title', 'Τίτλος')}<input className="input" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field">{t('A few words', 'Λίγα λόγια')}<textarea className="input" rows={3} maxLength={1500} value={body} onChange={(e) => setBody(e.target.value)} /><span className="hint">{t('Everyone reads the same text, so English works best.', 'Όλοι διαβάζουν το ίδιο κείμενο, οπότε καλύτερα στα αγγλικά.')}</span></label>
      <label className="field">{t('Who sees it', 'Ποιοι το βλέπουν')}<select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
        <option value="all">{t('Everyone', 'Όλοι')} ({trees.length})</option>
        {rows.map((r) => <option key={r} value={`row:${r}`}>{r}</option>)}
        {trees.map((x) => <option key={x.id} value={x.id}>#{x.number} {x.tree_name ?? x.planted_for}</option>)}
      </select></label>
      {to !== 'all' && <label className="check"><input type="checkbox" checked={main} onChange={(e) => setMain(e.target.checked)} />{t('Make it the main picture on their home screen', 'Βάλ’ τη και κύρια εικόνα στην αρχική τους')}</label>}
      <label className="check"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />{t('Send them an email too', 'Στείλε τους και email')}</label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy || !target.length}>{busy ? t('Sending…', 'Στέλνεται…') : t('Send to journal', 'Στείλε στο ημερολόγιο')}</button>
    </form></>;
}
