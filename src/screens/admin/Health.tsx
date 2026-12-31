import { useEffect, useState } from 'react';
import { systemHealth, type Health as H } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import { useI18n } from '../../lib/i18n';

const MB = 1024 * 1024;
/** Free plan room: 500 MB of data, 1 GB of photos. */
export function Health() {
  const { tenant } = useApp();
  const { t } = useI18n();
  const [h, setH] = useState<H | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (tenant) systemHealth(tenant).then(setH).catch(() => setFailed(true)); }, [tenant]);
  if (!h && !failed) return null;
  const bad: string[] = [];
  if (failed) bad.push(t('The check didn’t run. Refresh the page.', 'Ο έλεγχος δεν έγινε. Κάνε ανανέωση.'));
  if (h) {
    if (!h.email_key) bad.push(t('The email key is missing, so no message or photo emails go out.', 'Λείπει το κλειδί των email, οπότε δεν φεύγουν email για μηνύματα και φωτογραφίες.'));
    if (h.email_failed) bad.push(t(`Emails refused in the last hours: ${h.email_failed}.`, `Email που δεν έφυγαν τις τελευταίες ώρες: ${h.email_failed}.`));
    if (h.news_failed) bad.push(t(`Photo emails that failed three times: ${h.news_failed}.`, `Email φωτογραφιών που απέτυχαν τρεις φορές: ${h.news_failed}.`));
    if ('last_run' in h && (!h.last_run || Date.now() - new Date(h.last_run).getTime() > 3600000)) bad.push(t('Automatic sending has stopped.', 'Η αυτόματη αποστολή έχει σταματήσει.'));
    if (h.db_bytes > 400 * MB) bad.push(t('The database is almost full.', 'Η βάση κοντεύει να γεμίσει.'));
    if ((h.photo_bytes ?? 0) > 800 * MB) bad.push(t('The photo space is almost full.', 'Ο χώρος για φωτογραφίες κοντεύει να γεμίσει.'));
  }
  return (
    <section className="card"><h2>{t('System', 'Σύστημα')}</h2>
      {bad.length === 0 ? <p className="note good">{t('Everything works.', 'Όλα δουλεύουν.')}</p>
        : <><ul className="note">{bad.map((x) => <li key={x}>{x}</li>)}</ul><p className="hint">{t('Send this to whoever looks after the app.', 'Στείλε το σε όποιον φροντίζει την εφαρμογή.')}</p></>}
      {h && <p className="hint">{t(`Photos: ${Math.round((h.photo_bytes ?? 0) / MB)} of 1000 MB. Data: ${Math.round(h.db_bytes / MB)} of 500 MB.`, `Φωτογραφίες: ${Math.round((h.photo_bytes ?? 0) / MB)} από 1000 MB. Δεδομένα: ${Math.round(h.db_bytes / MB)} από 500 MB.`)}
        {h.news_waiting > 0 && ` ${t(`Emails waiting their turn: ${h.news_waiting}.`, `Email που περιμένουν σειρά: ${h.news_waiting}.`)}`}</p>}
    </section>
  );
}
