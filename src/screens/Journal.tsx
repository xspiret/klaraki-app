import { useEffect, useState } from 'react';
import { photoUrl, toggleHeart, treeUpdates } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { Update } from '../lib/types';
import { Screen } from '../components/Layout';
import { IconHeart } from '../components/Icons';

const TAGS: Record<string, string> = { rain: 'Weather', bloom: 'Blossom', prune: 'Care', harvest: 'Harvest', planted: 'Milestone', grove: 'Grove life' };

export default function Journal() {
  const { current, tenant } = useApp();
  const [items, setItems] = useState<Update[] | null>(null);
  const tree = current?.tree;

  useEffect(() => { if (tree) treeUpdates(tree).then(setItems).catch(() => setItems([])); }, [tree]);
  if (!tree || !tenant) return null;

  async function heart(u: Update) {
    setItems((list) => list?.map((x) => x.id === u.id ? { ...x, hearted: !x.hearted, hearts: x.hearts + (x.hearted ? -1 : 1) } : x) ?? null);
    await toggleHeart(u);
  }

  return (
    <Screen>
      <div className="pad" style={{ paddingTop: 28 }}>
        <div className="kicker">{tree.tree_name ?? `Tree #${tree.number}`}</div>
        <h1>Her journal</h1>
        {items === null && <p className="muted">Loading…</p>}
        {items?.length === 0 && <div className="card"><p className="muted">The first photos from the grove will appear here. We’ll let you know when they arrive.</p></div>}
        {items?.map((u) => (
          <article key={u.id} className="card post">
            {u.photo && <img src={photoUrl(u.photo)!} alt={u.title} loading="lazy" />}
            <div className="post-body">
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="post-tag">{TAGS[u.moment] ?? 'Update'}</span>
                <span className="muted" style={{ fontSize: 12 }}>{new Date(u.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
              </div>
              <h2>{u.title}</h2>
              {u.body && <p style={{ fontSize: 14, color: 'var(--ink-2)' }}>{u.body}</p>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
                <span className="muted" style={{ fontSize: 13 }}>{u.author ? `${u.author}, from the grove` : tenant.name}</span>
                <button className={`heart${u.hearted ? ' on' : ''}`} onClick={() => heart(u)} aria-pressed={u.hearted} aria-label="Send love to the grove">
                  <IconHeart />{u.hearts}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </Screen>
  );
}
