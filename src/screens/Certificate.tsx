import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { photoUrl } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';
import CertificatePage from '../components/CertificatePage';
import { Screen } from '../components/Layout';

export default function Certificate() {
  const { current, tenant } = useApp();
  const { t } = useI18n();
  const [view, setView] = useState<'cert' | 'story'>('cert');
  const story = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!current || !tenant) return null;
  const { tree } = current;
  const photo = photoUrl(tree.hero_photo) ?? photoUrl(tenant.tree_photo);
  const name = tree.tree_name ?? tree.planted_for ?? t(`Tree #${tree.number}`, `Δέντρο #${tree.number}`);

  async function shareStory() {
    if (!story.current) return;
    setBusy(true); setFailed(false);
    try {
      const png = await toPng(story.current, { pixelRatio: 4 });
      const file = new File([await (await fetch(png)).blob()], `klaraki-${tree.number}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name });
      else { const a = document.createElement('a'); a.href = png; a.download = file.name; a.click(); }
    } catch (e) { if ((e as Error).name !== 'AbortError') setFailed(true); } finally { setBusy(false); }
  }
  return (
    <Screen className={view === 'cert' ? '' : 'narrow'}>
      <h1>{t('Certificate', 'Πιστοποιητικό')}</h1>
      <div className="seg" role="group">
        <button aria-pressed={view === 'cert'} className={view === 'cert' ? 'on' : ''} onClick={() => setView('cert')}>{t('To print', 'Για εκτύπωση')}</button>
        <button aria-pressed={view === 'story'} className={view === 'story' ? 'on' : ''} onClick={() => setView('story')}>{t('For Instagram', 'Για Instagram')}</button>
      </div>
      {view === 'cert' ? (
        <CertificatePage tree={tree} />
      ) : (
        <div ref={story} className="story">
          {photo ? <img src={photo} alt="" crossOrigin="anonymous" /> : <span className="story-blank" />}
          <div><p className="story-name">{name}</p><p>{t(`My olive tree in Koroni, Greece`, 'Η ελιά μου στην Κορώνη')}</p><p className="story-url">klaraki.com</p></div>
        </div>
      )}
      {view === 'cert' && <p>{t('Family can follow this tree too, with the code', 'Το δέντρο μπορεί να το βλέπει και η οικογένεια, με τον κωδικό')} <b className="select">{tree.code}</b>. {t('Share it only with people you trust.', 'Δώσ’ τον μόνο σε δικούς σου.')}</p>}
      {failed && <p className="error">{t('The picture didn’t save. Try again.', 'Η εικόνα δεν αποθηκεύτηκε. Δοκίμασε ξανά.')}</p>}
      {view === 'cert'
        ? <button className="btn btn-primary" onClick={() => window.print()}>{t('Print or save as PDF', 'Εκτύπωση ή PDF')}</button>
        : <button className="btn btn-clay" onClick={shareStory} disabled={busy}>{busy ? t('Preparing…', 'Ετοιμάζεται…') : t('Share picture', 'Κοινοποίηση εικόνας')}</button>}
    </Screen>
  );
}
