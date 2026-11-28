import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { photoUrl, treeUpdates, weatherAt, type Weather } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { Update } from '../lib/types';
import { Logo, Screen, timeAgo } from '../components/Layout';
import { IconChevron, IconPin, IconShare } from '../components/Icons';

/** Olive year: Dec–Feb roots/rest, Mar–May blossom, Jun–Sep olives, Oct–Nov harvest. */
const SEASONS = [
  { label: 'Roots', months: [11, 0, 1], line: 'Above ground she looks the same. Underneath, her roots are spreading deeper every day.' },
  { label: 'Blossom', months: [2, 3, 4], line: 'Spring in the grove: tiny white flowers are opening on the branches.' },
  { label: 'Olives', months: [5, 6, 7, 8], line: 'Long, hot days. Small green olives are growing and filling with oil.' },
  { label: 'Harvest', months: [9, 10], line: 'Harvest time: the nets are out and the olives are turning dark and shiny.' }
];

export default function Home() {
  const { current, tenant, trees, setCurrent } = useApp();
  const [weather, setWeather] = useState<Weather | null>(null);
  const [latest, setLatest] = useState<Update | null>(null);

  const tree = current?.tree;
  useEffect(() => {
    if (!tree) return;
    if (tree.lat && tree.lng) weatherAt(tree.lat, tree.lng).then(setWeather);
    treeUpdates(tree).then((u) => setLatest(u[0] ?? null)).catch(() => {});
  }, [tree]);

  if (!current || !tree || !tenant) return null;

  const season = SEASONS.findIndex((s) => s.months.includes(new Date().getMonth()));
  const days = Math.max(1, Math.round((Date.now() - new Date(current.adoption.created_at).getTime()) / 86400000));
  const name = tree.tree_name ?? `Tree #${tree.number}`;
  const place = tenant.location?.split(',')[0] ?? '';

  async function share() {
    const data = { title: name, text: `I have a ${tenant!.species_label} in ${place}! Meet ${name}.`, url: window.location.origin };
    if (navigator.share) await navigator.share(data).catch(() => {});
    else await navigator.clipboard?.writeText(`${data.text} ${data.url}`);
  }

  return (
    <Screen>
      <div className="topbar">
        <Logo height={40} />
        {trees && trees.length > 1 && (
          <label><span className="sr">Choose tree</span>
            <select className="input" style={{ height: 40, fontSize: 14 }} value={tree.id} onChange={(e) => setCurrent(e.target.value)}>
              {trees.map((t) => <option key={t.tree.id} value={t.tree.id}>{t.tree.tree_name ?? `#${t.tree.number}`}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="hero">
        <img src={photoUrl(tree.hero_photo) ?? '/demo/scene_planting.jpg'} alt={`${name} in the grove`} />
        <div className="hero-caption">
          <div className="kicker">Tree #{tree.number}{place ? ` · ${place}` : ''}</div>
          <h1>{name}</h1>
        </div>
      </div>

      <div className="pad">
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2>Her year</h2>
            <span className="muted" style={{ fontSize: 13 }}>{SEASONS[season].label}</span>
          </div>
          <div className="year">{SEASONS.map((s, i) => <div key={s.label} className={`year-bar${i <= season ? ' on' : ''}`} />)}</div>
          <div className="year">{SEASONS.map((s, i) => <span key={s.label} className={`year-label${i === season ? ' on' : ''}`}>{s.label}</span>)}</div>
          <p style={{ fontSize: 14, color: 'var(--ink-2)' }}>{SEASONS[season].line}</p>
        </section>

        <div className="stats">
          <div className="stat stat-green">
            <div style={{ fontSize: 12, opacity: 0.9 }}>In the grove now</div>
            <div className="stat-big">{weather ? `${weather.temp}°` : '–'}</div>
            <div style={{ fontSize: 13 }}>{weather?.label ?? 'Loading weather'}</div>
          </div>
          <div className="stat card">
            <div className="muted" style={{ fontSize: 12 }}>Together for</div>
            <div className="stat-big" style={{ color: 'var(--accent)' }}>{days}</div>
            <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>{days === 1 ? 'day' : 'days'}</div>
          </div>
        </div>

        {latest && (
          <Link to="/journal" className="card linkcard">
            {latest.photo && <img src={photoUrl(latest.photo)!} alt="" />}
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--clay)' }}>NEW FROM THE GROVE</span>
              <span style={{ fontWeight: 600 }}>{latest.title}</span>
              <span className="muted" style={{ fontSize: 13 }}>{latest.author ?? tenant.name} · {timeAgo(latest.created_at)}</span>
            </span>
            <IconChevron size={20} />
          </Link>
        )}

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 style={{ marginBottom: 6 }}>Details</h2>
          <Detail k="Variety" v={tenant.species === 'olive' ? 'Koroneiki olive' : tenant.species_label} />
          <Detail k="Package" v={tree.package} />
          {tree.planted_for && <Detail k="Planted for" v={tree.planted_for} />}
          {tree.planted_on && <Detail k="Planted on" v={new Date(tree.planted_on).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} />}
          {tree.row_label && <Detail k="Spot in the grove" v={tree.row_label} />}
        </section>

        <div className="row">
          {tree.lat && tree.lng && (
            <a className="btn btn-ghost" href={`https://www.google.com/maps/search/?api=1&query=${tree.lat},${tree.lng}`} target="_blank" rel="noreferrer">
              <IconPin size={18} />Find her
            </a>
          )}
          <button className="btn btn-clay" onClick={share}><IconShare size={18} />Share</button>
        </div>
      </div>
    </Screen>
  );
}

function Detail({ k, v }: { k: string; v: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--line)', fontSize: 14 }}>
      <span className="muted">{k}</span><span style={{ fontWeight: 600, textAlign: 'right' }}>{v}</span>
    </div>
  );
}
