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
  const common = photoUrl(tenant.tree_photo);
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
          {common && <img className="gift-photo" src={common} alt="" />}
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
