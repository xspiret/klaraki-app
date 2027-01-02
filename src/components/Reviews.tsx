import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';

/** Google and Trustpilot both require the same neutral invitation for everyone, with nothing offered in return. */
export default function Reviews() {
  const { tenant } = useApp();
  const { t } = useI18n();
  if (!tenant?.google_review && !tenant?.trustpilot_review) return null;
  return (
    <section className="card">
      <h2>{t('Write a review', 'Γράψε μια κριτική')}</h2>
      <p>{t('Tell others how it has been for you, good or bad. Your review is public.', 'Πες στους άλλους πώς σου φάνηκε, καλό ή κακό. Η κριτική σου φαίνεται δημόσια.')}</p>
      <div className="actions">
        {tenant.google_review && <a className="btn btn-ghost btn-s" href={tenant.google_review} target="_blank" rel="noreferrer">{t('On Google', 'Στο Google')}</a>}
        {tenant.trustpilot_review && <a className="btn btn-ghost btn-s" href={tenant.trustpilot_review} target="_blank" rel="noreferrer">{t('On Trustpilot', 'Στο Trustpilot')}</a>}
      </div>
    </section>
  );
}
