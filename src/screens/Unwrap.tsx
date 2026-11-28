import { useState } from 'react';
import { markUnwrapped, photoUrl } from '../lib/api';
import { useApp } from '../lib/app-context';
import { Logo, Screen } from '../components/Layout';

export default function Unwrap() {
  const { current, tenant, reload } = useApp();
  const [open, setOpen] = useState(false);
  if (!current || !tenant) return null;
  const { tree, adoption } = current;

  async function finish() {
    await markUnwrapped(tree.id);
    await reload();
  }

  if (!open) {
    return (
      <Screen tabs={false}>
        <div className="pad" style={{ minHeight: '100%', paddingTop: 56, alignItems: 'center', textAlign: 'center', gap: 20 }}>
          <Logo height={54} />
          <h1>{adoption.gift_from ? `${adoption.gift_from.split(' ')[0]} sent you something that grows` : 'Something that grows'}</h1>
          <p className="muted" style={{ fontSize: 16 }}>A real {tenant.species_label}{tenant.location ? ` in ${tenant.location.split(',')[0]}` : ''}. It’s planted, it has a name, and it’s yours.</p>
          <GiftBox />
          <div style={{ flex: 1 }} />
          <button className="btn btn-clay btn-block" onClick={() => setOpen(true)}>Unwrap your tree</button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen tabs={false}>
      <img src={photoUrl(tree.hero_photo) ?? '/demo/scene_grove.jpg'} alt="" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} />
      <div className="pad">
        <div className="kicker">Meet your tree</div>
        <h1 style={{ fontSize: 38 }}>{tree.tree_name ?? `Tree #${tree.number}`}</h1>
        <div className="chips">
          <span className="chip">Tree #{tree.number}</span>
          <span className="chip">{tree.package}</span>
          {tree.row_label && <span className="chip">{tree.row_label}</span>}
        </div>
        {adoption.gift_note && (
          <div className="card" style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 16, color: 'var(--ink-2)' }}>“{adoption.gift_note}”</div>
        )}
        <button className="btn btn-primary btn-block" onClick={finish} style={{ marginTop: 8 }}>See my tree</button>
      </div>
    </Screen>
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
