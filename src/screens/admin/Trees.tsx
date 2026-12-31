import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppError, importTrees, photoUrl, postUpdate, saveTree, uploadPhoto } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import { checkRows, parseTable } from '../../lib/csv';
import { useI18n } from '../../lib/i18n';
import { termOf } from '../../lib/term';
import type { Tree } from '../../lib/types';
import type { Data } from './Admin';

function useFail() {
  const { t } = useI18n();
  return (e: unknown) => {
    const m = (e as AppError)?.code === 'demo' ? 'demo' : (e as { message?: string })?.message ?? '';
    if (m === 'demo') return t('The demo can’t add trees.', 'Στη δοκιμαστική έκδοση δεν προστίθενται δέντρα.');
    if ((e as AppError)?.code === 'email_failed') return t('Saved, but the email didn’t go out.', 'Αποθηκεύτηκε, αλλά το email δεν έφυγε.');
    if (m.includes('bad_email')) return t('One of the emails isn’t right.', 'Κάποιο email δεν είναι σωστό.');
    if (m.includes('trees_code_key')) return t('Another tree already has that code.', 'Αυτόν τον κωδικό τον έχει άλλο δέντρο.');
    return `${t('It wasn’t saved. Try again.', 'Δεν αποθηκεύτηκε. Δοκίμασε ξανά.')} ${m}`;
  };
}

export function Trees({ d, done }: { d: Data; done: () => Promise<void> }) {
  const { t, num } = useI18n();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Tree | 'new' | null>(null);
  const [showImport, setImport] = useState(false);
  const show = params.get('show');
  const mail = (id: string, buyer: boolean) => d.emails.find((e) => e.tree_id === id && e.is_buyer === buyer)?.email ?? '';
  if (edit) return <TreeForm key={edit === 'new' ? 'new' : edit.id} tree={edit === 'new' ? null : edit} next={Math.max(0, ...d.trees.map((x) => x.number)) + 1} taken={d.trees.map((x) => x.number)}
    buyer={edit === 'new' ? '' : mail(edit.id, true)} recipient={edit === 'new' ? '' : mail(edit.id, false)} close={() => setEdit(null)} done={done} />;
  const needle = q.trim().toLowerCase();
  const list = d.trees.filter((x) => (show === 'ending' ? ['ending', 'ended'].includes(termOf(x).state) : show === 'noemail' ? !d.emails.some((e) => e.tree_id === x.id) : true)
    && (!needle || [String(x.number), x.tree_name, x.code, x.planted_for, mail(x.id, true), mail(x.id, false)].some((v) => v?.toLowerCase().includes(needle))));
  return <>
    <div className="page-head"><h1>{t('Trees', 'Δέντρα')}</h1><button className="btn btn-primary btn-s" onClick={() => setEdit('new')}>{t('Add a tree', 'Νέο δέντρο')}</button></div>
    <input className="input" type="search" aria-label={t('Search', 'Αναζήτηση')} placeholder={t('Name, number, email or code', 'Όνομα, αριθμός, email ή κωδικός')} value={q} onChange={(e) => setQ(e.target.value)} />
    {show && <p className="note">{show === 'ending' ? t('Showing adoptions that end soon or have ended.', 'Βλέπεις όσες λήγουν σύντομα ή έληξαν.') : t('Showing trees without an email.', 'Βλέπεις όσα δεν έχουν email.')} <button className="link" onClick={() => setParams({})}>{t('Show all', 'Δείξε όλα')}</button></p>}
    <div className="card list">
      {list.map((x) => { const m = termOf(x); return <button key={x.id} onClick={() => setEdit(x)}><span className="grow"><b>#{x.number} {x.tree_name ?? x.planted_for}</b><span className="muted clip">{mail(x.id, true) || mail(x.id, false) || t('no email', 'χωρίς email')}</span></span><span className="muted">{m.left === null ? '' : m.state === 'ended' ? t('ended', 'έληξε') : t(`${num(m.left)} days`, `${num(m.left)} μέρες`)}</span></button>; })}
      {list.length === 0 && <p className="muted">{d.trees.length ? t('Nothing matches.', 'Δεν βρέθηκε κάτι.') : t('No trees yet. Add one, or paste your list below.', 'Δεν υπάρχουν δέντρα. Πρόσθεσε ένα ή βάλε τη λίστα σου παρακάτω.')}</p>}
    </div>
    <button className="link" aria-expanded={showImport} onClick={() => setImport(!showImport)}>{t('Add many from a spreadsheet', 'Πρόσθεσε πολλά από Excel')}</button>
    {showImport && <Import done={done} />}
  </>;
}

function TreeForm({ tree, next, taken, buyer, recipient, close, done }: { tree: Tree | null; next: number; taken: number[]; buyer: string; recipient: string; close: () => void; done: () => Promise<void> }) {
  const { tenant, viewAs } = useApp();
  const nav = useNavigate();
  const { t } = useI18n();
  const fail = useFail();
  const today = new Date().toLocaleDateString('sv-SE');
  const [f, setF] = useState({
    number: String(tree?.number ?? next), tree_name: tree?.tree_name ?? '', package: tree?.package ?? 'New Roots', code: tree?.code ?? '', buyer, recipient,
    planted_for: tree?.planted_for ?? '', gift_from: tree?.gift_from ?? '', gift_note: tree?.gift_note ?? '',
    adopted_on: tree?.adopted_on ?? today, term_ends_on: tree?.term_ends_on ?? '2029-12-31', planted_on: tree?.planted_on ?? '',
    row_label: tree?.row_label ?? '', gps: tree?.lat && tree.lng ? `${tree.lat}, ${tree.lng}` : '',
    total: String(tree?.oil_deliveries_total ?? 0), sent: String(tree?.oil_deliveries_done ?? 0)
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [tell, setTell] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const input = (k: keyof typeof f, label: string, more: object = {}) => <label className="field">{label}<input className="input" value={f[k]} onChange={set(k)} {...more} /></label>;

  async function save(e: FormEvent) {
    e.preventDefault(); setError('');
    const g = f.gps.trim() ? f.gps.split(/[,\s]+/).filter(Boolean).map(Number) : null;
    if (g && (g.length !== 2 || g.some(isNaN) || Math.abs(g[0]) > 90 || Math.abs(g[1]) > 180)) { setError(t('GPS should look like 36.7914, 21.8980.', 'Το GPS γράφεται έτσι: 36.7914, 21.8980.')); return; }
    if (!tree && taken.includes(Number(f.number))) { setError(t('That number is taken.', 'Αυτός ο αριθμός υπάρχει ήδη.')); return; }
    if (f.term_ends_on <= f.adopted_on) { setError(t('The end must be after the start.', 'Η λήξη πρέπει να είναι μετά την έναρξη.')); return; }
    setBusy(true);
    try {
      const path = photo ? await uploadPhoto(tenant!, photo) : null;
      if (!tree) {
        await importTrees(tenant!, [{ ...f, buyer_email: f.buyer, recipient_email: f.recipient, oil_deliveries_total: f.total, lat: g ? String(g[0]) : '', lng: g ? String(g[1]) : '' }]);
        await done(); close(); return;
      }
      await saveTree(tree, {
        tree_name: f.tree_name.trim() || null, package: f.package, planted_for: f.planted_for.trim() || null, gift_from: f.gift_from.trim() || null, gift_note: f.gift_note.trim() || null,
        adopted_on: f.adopted_on, term_ends_on: f.term_ends_on, planted_on: f.planted_on || null, row_label: f.row_label.trim() || null,
        lat: g?.[0] ?? null, lng: g?.[1] ?? null, oil_deliveries_total: Number(f.total) || 0, oil_deliveries_done: Number(f.sent) || 0,
        ...(path ? { hero_photo: path } : {})
      }, f.buyer, f.recipient);
      if (path && tell) await postUpdate(tenant!, { moment: 'grove', title: 'A new photo of your tree', body: 'Here is how your tree looks today. Warm greetings from Koroni!', author: 'Spyros', photo: path, treeIds: [tree.id], notify: true });
      setPhoto(null); setMsg(path && tell ? t('Saved, and the customer was told', 'Αποθηκεύτηκε και ενημερώθηκε ο πελάτης') : t('Saved', 'Αποθηκεύτηκε')); await done();
    } catch (err) { setError(fail(err)); }
    setBusy(false);
  }
  const here = () => navigator.geolocation?.getCurrentPosition((p) => setF((x) => ({ ...x, gps: `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}` })),
    () => setError(t('Your phone didn’t give a location.', 'Το κινητό δεν έδωσε τοποθεσία.')), { enableHighAccuracy: true, timeout: 15000 });
  return <>
    <button className="link" onClick={close}>{t('Back to all trees', 'Πίσω σε όλα τα δέντρα')}</button>
    <h1>{tree ? `#${tree.number} ${tree.tree_name ?? tree.planted_for ?? ''}` : t('Add a tree', 'Νέο δέντρο')}</h1>
    {tree && <button className="btn btn-ghost btn-s" onClick={() => { viewAs(tree); nav('/'); }}>{t('See it as the customer does', 'Δες το όπως ο πελάτης')}</button>}
    <form className="inline-form" onSubmit={save} onChange={() => setMsg('')}>
      <section className="card"><h2>{t('Who it belongs to', 'Σε ποιον ανήκει')}</h2>
        {!tree && input('number', t('Tree number', 'Αριθμός δέντρου'), { required: true, inputMode: 'numeric', pattern: '[0-9]+' })}
        {input('tree_name', t('Name of the tree, if it has one', 'Όνομα δέντρου, αν έχει'), {})}
        {input('planted_for', t('Planted for, the big name on the certificate', 'Αφιερωμένο σε, το μεγάλο όνομα στο πιστοποιητικό'), { required: true })}
        {input('buyer', t('Buyer’s email', 'Email αγοραστή'), { type: 'email' })}
        {input('recipient', t('Gift recipient’s email, if you have it', 'Email αυτού που πήρε το δώρο, αν το έχεις'), { type: 'email' })}
        <p className="hint">{t('They see the tree when they sign up with this email. An email you remove loses access.', 'Βλέπουν το δέντρο όταν γραφτούν με αυτό το email. Αν σβήσεις ένα email, χάνει την πρόσβαση.')}</p>
        {tree ? <p>{t('Code', 'Κωδικός')}: <b className="select">{tree.code}</b></p> : input('code', t('Code, if they already have one', 'Κωδικός, αν έχει ήδη'), { autoCapitalize: 'characters' })}
      </section>
      <section className="card"><h2>{t('Adoption', 'Υιοθεσία')}</h2>
        <label className="field">{t('Package', 'Πακέτο')}<select className="input" value={f.package} onChange={set('package')}>{[...new Set(['New Roots', 'Whole Tree 1 year', 'Whole Tree 3 years', f.package])].map((p) => <option key={p}>{p}</option>)}</select></label>
        <div className="two">{input('adopted_on', t('Start', 'Έναρξη'), { type: 'date', required: true })}{input('term_ends_on', t('End', 'Λήξη'), { type: 'date', required: true })}</div>
        <div className="two">{input('total', t('Oil deliveries in the package', 'Αποστολές λαδιού στο πακέτο'), { type: 'number', min: 0, max: 20 })}{tree && input('sent', t('Already sent', 'Έχουν σταλεί'), { type: 'number', min: 0, max: 20 })}</div>
      </section>
      <section className="card"><h2>{t('In the grove', 'Στον ελαιώνα')}</h2>
        <div className="two">{input('planted_on', t('Planted on', 'Φυτεύτηκε στις'), { type: 'date' })}{input('row_label', t('Row or spot', 'Σειρά ή θέση'))}</div>
        {input('gps', 'GPS')}<button type="button" className="btn btn-ghost btn-s" onClick={here}>{t('Use where I’m standing', 'Βάλε το σημείο που στέκομαι')}</button>
        {tree && <label className="photo-drop">{photo || tree.hero_photo ? <img src={photo ? URL.createObjectURL(photo) : photoUrl(tree.hero_photo)!} alt="" /> : <span>{t('Add a photo of this tree', 'Βάλε φωτογραφία του δέντρου')}</span>}<input className="sr" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></label>}
        {photo && <label className="check"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} />{t('Add it to their journal and send an email', 'Βάλ’ την στο ημερολόγιό του και στείλε email')}</label>}
      </section>
      <section className="card"><h2>{t('Gift', 'Δώρο')}</h2>
        {input('gift_from', t('From', 'Από'))}
        <label className="field">{t('Dedication (printed on the certificate)', 'Αφιέρωση (γράφεται στο πιστοποιητικό)')}<textarea className="input" rows={3} value={f.gift_note} onChange={set('gift_note')} /></label>
      </section>
      {error && <p className="error" role="alert">{error}</p>}{msg && <p className="note good" role="status">{msg}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? t('Saving…', 'Αποθήκευση…') : t('Save tree', 'Αποθήκευση δέντρου')}</button>
    </form></>;
}

function Import({ done }: { done: () => Promise<void> }) {
  const { tenant } = useApp();
  const { t } = useI18n();
  const fail = useFail();
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = text.trim() ? parseTable(text) : [];
  const problems = checkRows(rows);
  async function go() { setBusy(true); try { const n = await importTrees(tenant!, rows); setText(''); setMsg(t(`${n} trees saved`, `Αποθηκεύτηκαν ${n} δέντρα`)); await done(); } catch (e) { setMsg(fail(e)); } setBusy(false); }
  return (
    <section className="card">
      <p>{t('Copy the rows from Excel and paste them here. The first row holds these column names:', 'Αντίγραψε τις γραμμές από το Excel και επικόλλησέ τες εδώ. Η πρώτη γραμμή έχει αυτά τα ονόματα στηλών:')}</p>
      <p className="select">number, code, package, planted_for, tree_name, buyer_email, recipient_email, gift_from, gift_note, adopted_on, term_ends_on, oil_deliveries_total</p>
      <p className="hint">{t('Dates like 2026-11-20. Doing it again updates the same trees.', 'Ημερομηνίες όπως 2026-11-20. Αν το ξανακάνεις, ενημερώνονται τα ίδια δέντρα.')}</p>
      <textarea className="input" rows={6} aria-label={t('Rows', 'Γραμμές')} value={text} onChange={(e) => { setText(e.target.value); setMsg(''); }} />
      {problems.slice(0, 5).map((p) => <p key={p} className="error">{p}</p>)}
      <button className="btn btn-primary" disabled={!rows.length || problems.length > 0 || busy} onClick={go}>{rows.length ? t(`Save ${rows.length} trees`, `Αποθήκευση ${rows.length} δέντρων`) : t('Save trees', 'Αποθήκευση δέντρων')}</button>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
