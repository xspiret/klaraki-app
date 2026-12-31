import { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import qrcode from 'qrcode-generator';
import { photoUrl } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';
import { Screen } from '../components/Layout';

export default function Certificate() {
  const { current, tenant } = useApp();
  const { t, date } = useI18n();
  const [view, setView] = useState<'cert' | 'story'>('cert');
  const story = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const code = current?.tree.code;
  const qr = useMemo(() => {
    if (!code) return '';
    const base = window.location.origin.startsWith('http') ? window.location.origin : 'https://app.klaraki.com';
    const q = qrcode(0, 'M'); q.addData(`${base}/claim?code=${encodeURIComponent(code)}`); q.make();
    return q.createDataURL(6, 0);
  }, [code]);
  if (!current || !tenant) return null;
  const { tree } = current;
  const photo = photoUrl(tree.hero_photo) ?? photoUrl(tenant.tree_photo);
  const name = tree.tree_name ?? t(`Tree #${tree.number}`, `Δέντρο #${tree.number}`);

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
    <Screen className="narrow">
      <h1>{t('Certificate', 'Πιστοποιητικό')}</h1>
      <div className="seg" role="group">
        <button aria-pressed={view === 'cert'} className={view === 'cert' ? 'on' : ''} onClick={() => setView('cert')}>{t('To print', 'Για εκτύπωση')}</button>
        <button aria-pressed={view === 'story'} className={view === 'story' ? 'on' : ''} onClick={() => setView('story')}>{t('For Instagram', 'Για Instagram')}</button>
      </div>
      {view === 'cert' ? (
        <div className="cert"><div className="cert-in">
          {tenant.logo_url && <img src={tenant.logo_url} alt={tenant.name} className="cert-logo" />}
          <p className="cert-kind">{t('Certificate of Adoption', 'Πιστοποιητικό Υιοθεσίας')}</p>
          <p className="cert-name">{name}</p>
          <p>{t(`Koroneiki olive tree #${tree.number}`, `Κορωνέικη ελιά #${tree.number}`)}{tree.planted_for && <>, {t('for', 'για')} <b>{tree.planted_for}</b></>}<br />{t(tenant.location ?? '', 'Κορώνη, Μεσσηνία')}</p>
          <div className="cert-meta">
            <div><span>{t('Planting', 'Φύτευση')}</span><b>{tree.planted_on ? date(tree.planted_on) : t('Early 2027', 'Αρχές 2027')}</b></div>
            {tree.lat && tree.lng && <div><span>GPS</span><b>{Number(tree.lat).toFixed(5)}, {Number(tree.lng).toFixed(5)}</b></div>}
          </div>
          <div className="cert-qr"><img src={qr} alt="" /><p>{t('Scan to follow this tree', 'Σκάναρε για να δεις το δέντρο')}<br /><b className="select">{tree.code}</b></p></div>
          <p className="cert-sign">{t('Spyros & family', 'Σπύρος και οικογένεια')}</p>
        </div></div>
      ) : (
        <div ref={story} className="story">
          {photo ? <img src={photo} alt="" crossOrigin="anonymous" /> : <span className="story-blank" />}
          <div><p className="story-name">{name}</p><p>{t(`My olive tree in Koroni, Greece`, 'Η ελιά μου στην Κορώνη')}</p><p className="story-url">klaraki.com</p></div>
        </div>
      )}
      {view === 'cert' && <p className="hint">{t('Anyone with this code can follow the tree. Share it only with family.', 'Όποιος έχει τον κωδικό βλέπει το δέντρο. Δώσ’ τον μόνο σε δικούς σου.')}</p>}
      {failed && <p className="error">{t('The picture didn’t save. Try again.', 'Η εικόνα δεν αποθηκεύτηκε. Δοκίμασε ξανά.')}</p>}
      {view === 'cert'
        ? <button className="btn btn-primary" onClick={() => window.print()}>{t('Print or save as PDF', 'Εκτύπωση ή PDF')}</button>
        : <button className="btn btn-clay" onClick={shareStory} disabled={busy}>{busy ? t('Preparing…', 'Ετοιμάζεται…') : t('Share picture', 'Κοινοποίηση εικόνας')}</button>}
    </Screen>
  );
}
