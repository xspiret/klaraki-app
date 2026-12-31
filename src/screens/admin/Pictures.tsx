import { useState } from 'react';
import { Link } from 'react-router-dom';
import { photoUrl, savePicture } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import { useI18n } from '../../lib/i18n';
import { IconCamera } from '../../components/Icons';
import { useErrorText } from '../../components/Layout';

type Slot = 'login_photo' | 'tree_photo';
export function Pictures() {
  const { t } = useI18n();
  return <>
    <h1>{t('App pictures', 'Εικόνες εφαρμογής')}</h1>
    <Picture slot="login_photo" title={t('Sign-in page', 'Σελίδα σύνδεσης')} about={t('Beside the form, on computers. Upright photos fit best.', 'Δίπλα στη φόρμα, σε υπολογιστή. Ταιριάζουν καλύτερα οι όρθιες φωτογραφίες.')} />
    <Picture slot="tree_photo" title={t('Trees without a photo', 'Δέντρα χωρίς φωτογραφία')} about={t('Everyone sees this until their own tree has a photo.', 'Τη βλέπουν όλοι μέχρι να βάλεις φωτογραφία στο δικό τους δέντρο.')} />
    <p>{t('For one tree’s own photo, open it in', 'Για τη φωτογραφία ενός δέντρου, άνοιξέ το στα')} <Link to="/admin/trees">{t('Trees', 'Δέντρα')}</Link>.</p>
  </>;
}
function Picture({ slot, title, about }: { slot: Slot; title: string; about: string }) {
  const { tenant, patchTenant } = useApp();
  const { t } = useI18n();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const src = photoUrl(tenant?.[slot]);
  async function pick(file?: File) {
    if (!file || !tenant) return;
    setBusy(true); setMsg(''); setError('');
    try { patchTenant({ [slot]: await savePicture(tenant, slot, file) }); setMsg(t('Saved. Customers see it now.', 'Αποθηκεύτηκε. Τη βλέπουν ήδη οι πελάτες.')); }
    catch (e) { setError(errorText(e)); }
    setBusy(false);
  }
  return (
    <section className="card">
      <h2>{title}</h2><p className="muted">{about}</p>
      <label className="photo-drop">
        {src ? <img src={src} alt="" /> : <><IconCamera size={34} /><b>{t('Choose a photo', 'Διάλεξε φωτογραφία')}</b></>}
        <input className="sr" type="file" accept="image/*" aria-label={title} disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {busy ? <p role="status">{t('Uploading…', 'Ανεβαίνει…')}</p> : src && <p className="hint">{t('Tap the photo to change it.', 'Πάτα τη φωτογραφία για να την αλλάξεις.')}</p>}
      {msg && <p className="note good" role="status">{msg}</p>}{error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
