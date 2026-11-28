import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { photoUrl } from '../lib/api';
import { useApp } from '../lib/app-context';
import { Screen } from '../components/Layout';

export default function Certificate() {
  const { current, tenant } = useApp();
  const [view, setView] = useState<'cert' | 'story'>('cert');
  const storyRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  if (!current || !tenant) return null;
  const { tree } = current;
  const name = tree.tree_name ?? `Tree #${tree.number}`;
  const place = tenant.location ?? '';
  const country = place.split(',').pop()?.trim().toUpperCase() ?? '';

  async function shareStory() {
    if (!storyRef.current) return;
    setBusy(true);
    try {
      const png = await toPng(storyRef.current, { pixelRatio: 4 });
      const file = new File([await (await fetch(png)).blob()], `${name}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name });
      else { const a = document.createElement('a'); a.href = png; a.download = file.name; a.click(); }
    } finally { setBusy(false); }
  }

  return (
    <Screen>
      <div className="pad" style={{ paddingTop: 28 }}>
        <h1>Her certificate</h1>
        <div className="seg" role="group" aria-label="View">
          <button className={view === 'cert' ? 'on' : ''} onClick={() => setView('cert')} aria-pressed={view === 'cert'}>Certificate</button>
          <button className={view === 'story' ? 'on' : ''} onClick={() => setView('story')} aria-pressed={view === 'story'}>Instagram story</button>
        </div>

        {view === 'cert' ? (
          <div className="cert">
            <div className="cert-inner">
              <div className="kicker" style={{ fontSize: 10, letterSpacing: 4 }}>{tenant.name} grove</div>
              <div style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', color: 'var(--muted)' }}>Certificate of Adoption</div>
              <img src="/demo/grandma.png" alt="" style={{ width: 110 }} />
              <div style={{ fontFamily: 'var(--serif)', fontWeight: 800, fontSize: 30, color: 'var(--accent)', lineHeight: 1.05 }}>{name}</div>
              <p style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                {tenant.species === 'olive' ? 'Koroneiki olive tree' : tenant.species_label} #{tree.number}
                {tree.planted_for ? <>, planted with love for <b>{tree.planted_for}</b></> : null}
                {place ? ` in our grove in ${place}.` : '.'}
              </p>
              <div className="cert-meta">
                <div><b>{tree.planted_on ? new Date(tree.planted_on).toLocaleDateString('el-GR') : 'Soon'}</b>Planted</div>
                <div><b>{tree.lat ? `${Number(tree.lat).toFixed(4)} N` : '–'}</b>{tree.lng ? `${Number(tree.lng).toFixed(4)} E` : ''}</div>
                <div><b>{tree.row_label ?? '–'}</b>Grove spot</div>
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>Code {tree.code}</div>
            </div>
          </div>
        ) : (
          <div ref={storyRef} className="story">
            <img src={photoUrl(tree.hero_photo) ?? '/demo/scene_dawn.jpg'} alt="" crossOrigin="anonymous" />
            <div style={{ padding: '18px 20px 22px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 10, letterSpacing: 3, fontWeight: 600, color: '#fbe7a1' }}>I HAVE A TREE IN {country || 'THE GROVE'}</div>
              <div style={{ fontFamily: 'var(--serif)', fontWeight: 800, fontSize: 28, lineHeight: 1.05 }}>{name}</div>
              <div style={{ fontSize: 12, color: '#eef0dc' }}>{tenant.species_label} #{tree.number}{place ? ` · ${place.split(',').slice(0, 2).join(',')}` : ''}</div>
              <div style={{ marginTop: 10, fontSize: 11, color: '#fbe7a1' }}>{window.location.hostname}</div>
            </div>
          </div>
        )}

        <div className="row">
          {view === 'cert'
            ? <button className="btn btn-ghost" onClick={() => window.print()}>Download PDF</button>
            : <button className="btn btn-clay" onClick={shareStory} disabled={busy}>{busy ? 'Preparing…' : 'Share story'}</button>}
        </div>
      </div>
    </Screen>
  );
}
