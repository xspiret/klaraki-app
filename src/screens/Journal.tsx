import { useEffect, useState } from 'react';
import { photoUrl, toggleHeart, treeUpdates } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';
import type { Update } from '../lib/types';
import { Screen } from '../components/Layout';
import { IconHeart } from '../components/Icons';

export default function Journal() {
  const { current, tenant, viewing } = useApp();
  const { t, date } = useI18n();
  const [items, setItems] = useState<Update[] | null>(null);
  const [failed, setFailed] = useState(false);
  const tree = current?.tree;
  useEffect(() => { if (tree) treeUpdates(tree).then((u) => setItems(u.map((x) => ({ ...x })))).catch(() => setFailed(true)); }, [tree]);
  if (!tree || !tenant) return null;

  async function heart(u: Update) {
    if (viewing) return;
    setItems((list) => list?.map((x) => x.id === u.id ? { ...x, hearted: !x.hearted, hearts: x.hearts + (x.hearted ? -1 : 1) } : x) ?? null);
    await toggleHeart(u);
  }
  return (
    <Screen className="narrow">
      <h1>{t('Journal', 'Ημερολόγιο')}</h1>
      {failed && <p className="error">{t('The journal didn’t load. Refresh to try again.', 'Το ημερολόγιο δεν φόρτωσε. Κάνε ανανέωση.')}</p>}
      {items === null && !failed && <p className="muted">{t('Loading…', 'Φόρτωση…')}</p>}
      {items?.length === 0 && <div className="card"><p>{t('The first photos arrive when your tree is planted.', 'Οι πρώτες φωτογραφίες έρχονται όταν φυτευτεί το δέντρο σου.')}</p></div>}
      {items?.map((u) => (
        <article key={u.id} className="card post">
          {u.photo && <img src={photoUrl(u.photo)!} alt="" loading="lazy" />}
          <div className="post-body">
            <div className="between"><h2>{u.title}</h2><span className="muted">{date(u.created_at, true)}</span></div>
            {u.body && <p>{u.body}</p>}
            <div className="between"><span className="muted">{u.author ?? tenant.name}</span>
              <button className={`heart${u.hearted ? ' on' : ''}`} onClick={() => heart(u)} aria-pressed={u.hearted} aria-label={t('Send love to the grove', 'Στείλε αγάπη στον ελαιώνα')}><IconHeart />{u.hearts}</button>
            </div>
          </div>
        </article>
      ))}
    </Screen>
  );
}
