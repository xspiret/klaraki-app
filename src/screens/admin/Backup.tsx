import { useState } from 'react';
import { downloadAll, downloadTrees } from '../../lib/backup';
import { useApp } from '../../lib/app-context';
import { useI18n } from '../../lib/i18n';
import { useErrorText } from '../../components/Layout';

const KEY = 'last-backup';
const last = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export function Backup() {
  const { tenant } = useApp();
  const { t, date } = useI18n();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [when, setWhen] = useState(last);
  async function run(full: boolean) {
    setBusy(true); setMsg('');
    try {
      if (full) { await downloadAll(tenant!); const now = new Date().toISOString(); try { localStorage.setItem(KEY, now); } catch { /* blocked */ } setWhen(now); } else await downloadTrees(tenant!);
      setMsg(t('Downloaded. Look in your Downloads folder.', 'Κατέβηκε. Είναι στον φάκελο Λήψεις.'));
    } catch (e) { setMsg(errorText(e)); }
    setBusy(false);
  }
  return <>
    <h1>{t('Backup', 'Αντίγραφο ασφαλείας')}</h1>
    <section className="card"><h2>{t('Everything', 'Όλα τα στοιχεία')}</h2>
      <p>{t('Trees, accounts, messages and orders in one file. Do it once a week. Passwords and photos are not included.', 'Δέντρα, λογαριασμοί, μηνύματα και παραγγελίες σε ένα αρχείο. Κάν’ το μία φορά την εβδομάδα. Κωδικοί και φωτογραφίες δεν περιλαμβάνονται.')}</p>
      {when && <p className="muted">{t(`Last one from this device: ${date(when)}`, `Τελευταίο από αυτή τη συσκευή: ${date(when)}`)}</p>}
      <button className="btn btn-primary" disabled={busy} onClick={() => run(true)}>{t('Download backup', 'Κατέβασε αντίγραφο')}</button>
    </section>
    <section className="card"><h2>{t('Tree list for Excel', 'Λίστα δέντρων για Excel')}</h2>
      <button className="btn btn-ghost" disabled={busy} onClick={() => run(false)}>{t('Download list', 'Κατέβασε λίστα')}</button>
    </section>
    {msg && <p className="note" role="status">{msg}</p>}
    <p className="hint">{t('These files hold your customers’ details. Keep them somewhere only you can open.', 'Τα αρχεία έχουν στοιχεία πελατών. Κράτα τα κάπου που ανοίγεις μόνο εσύ.')}</p>
  </>;
}
