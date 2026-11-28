import { useEffect, useState, type ChangeEvent } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { isProducer, postUpdate, saveBrand, tenantTrees } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import type { Tree } from '../../lib/types';
import { IconCamera, IconCheck } from '../../components/Icons';

/** Producer side: post field updates, see trees, set the brand. Neutral styling, so it works for any grove. */
export default function Producer() {
  const { tenant } = useApp();
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { if (tenant) isProducer(tenant).then(setOk); }, [tenant]);

  if (!tenant || ok === null) return null;
  if (!ok) return (
    <div className="screen pro"><div className="pad" style={{ paddingTop: 64 }}>
      <h1>Growers only</h1>
      <p>This account isn’t a member of {tenant.name}. Ask the owner to add you.</p>
      <Link to="/">Back to my tree</Link>
    </div></div>
  );

  return (
    <div className="screen pro">
      <header style={{ padding: 'calc(16px + var(--safe-t)) 18px 12px' }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: '#5b6052' }}>{tenant.name} · grower app</div>
      </header>
      <nav className="pro-tabs" aria-label="Grower">
        <NavLink to="/producer" end>Update</NavLink>
        <NavLink to="/producer/trees">Trees</NavLink>
        <NavLink to="/producer/brand">Brand</NavLink>
      </nav>
      <main className="screen-body">
        <Routes>
          <Route index element={<FieldUpdate />} />
          <Route path="trees" element={<Trees />} />
          <Route path="brand" element={<Brand />} />
        </Routes>
      </main>
    </div>
  );
}

const MOMENTS = [
  { id: 'rain', label: 'Rain', title: 'Rain in the grove', body: 'A good rain today. Perfect for the roots.' },
  { id: 'bloom', label: 'Blossom', title: 'Blossom season', body: 'Tiny white flowers everywhere today. Your tree is blooming!' },
  { id: 'prune', label: 'Pruning', title: 'A light trim', body: 'We gave your tree a light trim so it grows strong.' },
  { id: 'harvest', label: 'Harvest', title: 'Harvest day', body: 'The nets are out and the olives are coming down.' },
  { id: 'planted', label: 'Planted', title: 'Planted in the grove', body: 'Your tree is in the ground. Welcome to the grove!' },
  { id: 'grove', label: 'Other', title: 'News from the grove', body: '' }
];

function FieldUpdate() {
  const { tenant } = useApp();
  const [trees, setTrees] = useState<Tree[]>([]);
  const [moment, setMoment] = useState(MOMENTS[0]);
  const [title, setTitle] = useState(MOMENTS[0].title);
  const [body, setBody] = useState(MOMENTS[0].body);
  const [author, setAuthor] = useState(() => localStorage.getItem('grower-name') ?? '');
  const [photo, setPhoto] = useState<File | null>(null);
  const [row, setRow] = useState('all');
  const [state, setState] = useState<'edit' | 'sending' | 'sent'>('edit');
  const [error, setError] = useState('');

  useEffect(() => { if (tenant) tenantTrees(tenant).then(setTrees).catch(() => {}); }, [tenant]);
  if (!tenant) return null;

  const rows = Array.from(new Set(trees.map((t) => t.row_label).filter(Boolean))) as string[];
  const target = row === 'all' ? trees : trees.filter((t) => t.row_label === row);

  function pick(m: typeof MOMENTS[number]) { setMoment(m); setTitle(m.title); setBody(m.body); }
  function onPhoto(e: ChangeEvent<HTMLInputElement>) { setPhoto(e.target.files?.[0] ?? null); }

  async function send() {
    setState('sending'); setError('');
    try {
      try { localStorage.setItem('grower-name', author); } catch { /* private mode */ }
      await postUpdate(tenant!, { moment: moment.id, title, body, author, photo, treeIds: row === 'all' ? [] : target.map((t) => t.id) });
      setState('sent');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not send.'); setState('edit'); }
  }

  if (state === 'sent') return (
    <div className="pad" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 60 }}>
      <div style={{ width: 84, height: 84, borderRadius: 42, background: '#e2e8d4', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3a4a1c' }}><IconCheck size={40} /></div>
      <h1 style={{ fontSize: 24 }}>Sent to {target.length} {target.length === 1 ? 'family' : 'families'}</h1>
      <p style={{ color: '#5b6052' }}>“{title}” is now in their tree journal.</p>
      <button className="pill" onClick={() => { setState('edit'); setPhoto(null); }}>Post another</button>
    </div>
  );

  return (
    <div className="pad">
      <label className="photo-drop">
        {photo ? <img src={URL.createObjectURL(photo)} alt="Selected photo" /> : <><IconCamera size={34} /><span style={{ fontWeight: 600 }}>Take or choose a photo</span></>}
        <input type="file" accept="image/*" capture="environment" onChange={onPhoto} className="sr" />
      </label>

      <div className="field">What’s happening?
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {MOMENTS.map((m) => <button key={m.id} type="button" className={`pill${m.id === moment.id ? ' on' : ''}`} onClick={() => pick(m)}>{m.label}</button>)}
        </div>
      </div>
      <label className="field">Title<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field">Message to families<textarea className="input" rows={3} value={body} onChange={(e) => setBody(e.target.value)} /></label>
      <label className="field">Your name<input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Giorgos" /></label>
      <label className="field">Send to
        <select className="input" value={row} onChange={(e) => setRow(e.target.value)}>
          <option value="all">All trees ({trees.length})</option>
          {rows.map((r) => <option key={r} value={r}>{r} ({trees.filter((t) => t.row_label === r).length})</option>)}
        </select>
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary btn-block" style={{ borderRadius: 16 }} disabled={!title || state === 'sending'} onClick={send}>
        {state === 'sending' ? 'Sending…' : `Send to ${target.length} ${target.length === 1 ? 'family' : 'families'}`}
      </button>
    </div>
  );
}

function Trees() {
  const { tenant } = useApp();
  const [trees, setTrees] = useState<Tree[] | null>(null);
  useEffect(() => { if (tenant) tenantTrees(tenant).then(setTrees).catch(() => setTrees([])); }, [tenant]);
  return (
    <div className="pad">
      <h1 style={{ fontSize: 24 }}>Trees ({trees?.length ?? '…'})</h1>
      <div className="card">
        {trees?.map((t) => (
          <div key={t.id} className="table-row">
            <span><b>#{t.number}</b> {t.tree_name ?? ''}</span>
            <span style={{ color: '#5b6052' }}>{t.row_label ?? t.package}</span>
          </div>
        ))}
        {trees?.length === 0 && <p style={{ color: '#5b6052' }}>No trees yet. Trees are created when an order is paid, or added in the admin.</p>}
      </div>
    </div>
  );
}

const SPECIES = [
  { id: 'olive', label: 'Olive', word: 'olive tree' }, { id: 'vine', label: 'Vine', word: 'grapevine' },
  { id: 'cherry', label: 'Cherry', word: 'cherry tree' }, { id: 'chestnut', label: 'Chestnut', word: 'chestnut tree' },
  { id: 'almond', label: 'Almond', word: 'almond tree' }, { id: 'citrus', label: 'Citrus', word: 'lemon tree' }
];
const COLORS = ['#3d4a1f', '#55692a', '#a24a2a', '#7a2944', '#245b78', '#2e3328'];

function Brand() {
  const { tenant } = useApp();
  const [species, setSpecies] = useState(tenant?.species ?? 'olive');
  const [color, setColor] = useState(tenant?.accent_color ?? COLORS[0]);
  const [name, setName] = useState(tenant?.name ?? '');
  const [saved, setSaved] = useState(false);
  if (!tenant) return null;
  const word = SPECIES.find((s) => s.id === species)?.word ?? 'tree';

  async function save() {
    await saveBrand(tenant!, { species, species_label: word, accent_color: color, name });
    document.documentElement.style.setProperty('--accent', color);
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="pad">
      <div style={{ borderRadius: 20, background: color, color: '#fff', padding: 18 }}>
        <div style={{ fontSize: 11, letterSpacing: 3, fontWeight: 700, opacity: 0.9 }}>{name.toUpperCase()}</div>
        <div style={{ fontFamily: 'var(--serif)', fontWeight: 800, fontSize: 24, marginTop: 4 }}>Adopt your own {word}</div>
        <div style={{ fontSize: 13, opacity: 0.9, marginTop: 6 }}>Preview of what your families see</div>
      </div>
      <label className="field">Grove name<input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="field">What do you grow?
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {SPECIES.map((s) => <button key={s.id} type="button" className={`pill${s.id === species ? ' on' : ''}`} onClick={() => setSpecies(s.id)}>{s.label}</button>)}
        </div>
      </div>
      <div className="field">Brand colour
        <div style={{ display: 'flex', gap: 10 }}>
          {COLORS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} className={`swatch${c === color ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}
        </div>
      </div>
      <button className="btn btn-primary btn-block" style={{ borderRadius: 16 }} onClick={save}>{saved ? 'Saved' : 'Save brand'}</button>
    </div>
  );
}
