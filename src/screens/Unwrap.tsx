import { useState } from 'react';
import { markUnwrapped, photoUrl } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';
import { Logo } from '../components/Layout';

export default function Unwrap() {
  const { current, tenant, reload } = useApp();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!current || !tenant) return null;
  const { tree, adoption } = current;
  const photo = photoUrl(tree.hero_photo) ?? photoUrl(tenant.tree_photo);

  async function finish() {
    await markUnwrapped(tree.id);
    await reload();
  }

  if (!open) {
    return (
      <main className="solo">
        <div className="pad" style={{ minHeight: '100%', paddingTop: 56, alignItems: 'center', textAlign: 'center', gap: 20 }}>
          <Logo height={54} />
          <h1>{t(`${adoption.gift_from} sent you something that grows`, `Ένα δώρο που μεγαλώνει, από: ${adoption.gift_from}`)}</h1>
          <p className="muted" style={{ fontSize: 16 }}>{t('A real olive tree in Koroni, Greece, in your name.', 'Μια αληθινή ελιά στην Κορώνη, στο όνομά σου.')}</p>
          <GiftBox />
          <div style={{ flex: 1 }} />
          <button className="btn btn-clay btn-block" onClick={() => setOpen(true)}>{t('Unwrap your tree', 'Άνοιξε το δώρο σου')}</button>
        </div>
      </main>
    );
  }

  return (
    <main className="solo">
      {photo && <img src={photo} alt="" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} />}
      <div className="pad">
        
        <h1 style={{ fontSize: 38 }}>{tree.tree_name ?? tree.planted_for ?? t(`Tree #${tree.number}`, `Δέντρο #${tree.number}`)}</h1>
        <div className="chips">
          <span className="chip">{t('Tree', 'Δέντρο')} #{tree.number}</span>
          <span className="chip">{tree.package}</span>
          {tree.row_label && <span className="chip">{tree.row_label}</span>}
        </div>
        {adoption.gift_note && (
          <div className="card" style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 16, color: 'var(--ink-2)' }}>“{adoption.gift_note}”</div>
        )}
        <button className="btn btn-primary btn-block" onClick={finish} style={{ marginTop: 8 }}>{t('See my tree', 'Δες το δέντρο μου')}</button>
      </div>
    </main>
  );
}

function GiftBox() {
  return (
    <div className="gift" aria-hidden="true">
      <div style={{ position: 'absolute', left: 10, right: 10, bottom: 0, height: 140, background: '#7e9445', borderRadius: 12, boxShadow: '0 18px 30px rgba(60,50,20,.22)' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 30, height: 44, background: '#8fa651', borderRadius: 10 }} />
      <div style={{ position: 'absolute', left: 92, width: 26, top: 30, bottom: 0, background: '#c33b2f' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 44, height: 18, background: '#c33b2f' }} />
      <svg style={{ position: 'absolute', left: 55, top: -6 }} width="100" height="50" viewBox="0 0 100 50">
        <path d="M50 38 C30 10 6 14 14 30 C20 42 40 40 50 38Z M50 38 C70 10 94 14 86 30 C80 42 60 40 50 38Z" fill="#d84a3c" stroke="#8e2620" strokeWidth="2.5" />
      </svg>
    </div>
  );
}
