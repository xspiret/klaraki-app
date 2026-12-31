import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { checkout, shop } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';
import { isDemo } from '../lib/supabase';
import type { Product, Rate } from '../lib/types';
import { Screen, useErrorText } from '../components/Layout';

export default function Shop() {
  const { tenant, trees, current, reload, viewing } = useApp();
  const { t, lang, money, date } = useI18n();
  const errorText = useErrorText();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [data, setData] = useState<{ products: Product[]; rates: Rate[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [qty, setQty] = useState(1);
  const [country, setCountry] = useState(() => { try { return localStorage.getItem('country') ?? ''; } catch { return ''; } });
  const [treeId, setTreeId] = useState(current?.tree.id ?? '');

  useEffect(() => { if (tenant) shop(tenant).then(setData).catch(() => setFailed(true)); }, [tenant]);
  useEffect(() => { if (data && params.get('renew')) document.getElementById('renew')?.scrollIntoView({ block: 'start' }); }, [data, params]);

  const names = useMemo(() => new Intl.DisplayNames([lang === 'el' ? 'el' : 'en'], { type: 'region' }), [lang]);
  const countries = useMemo(() => (data?.rates ?? []).map((r) => ({ ...r, name: names.of(r.country) ?? r.country })).sort((a, b) => a.name.localeCompare(b.name, lang)), [data, names, lang]);

  if (!tenant) return null;
  // The database sends closed products to the owner only, so the owner can try them first.
  const open = (p: Product) => p.active || (!isDemo && !viewing);
  const oils = data?.products.filter((p) => p.kind === 'oil' && open(p)) ?? [];
  const renewals = data?.products.filter((p) => p.kind === 'renewal' && open(p)) ?? [];
  const onlyYou = (p: Product) => !p.active && <p className="note">{t('Only you see this. It’s closed to customers.', 'Το βλέπεις μόνο εσύ. Για τους πελάτες είναι κλειστό.')}</p>;
  const mine = (trees ?? []).filter((x) => x.tree.term_ends_on);
  const tree = mine.find((x) => x.tree.id === treeId)?.tree ?? mine[0]?.tree;
  const rate = data?.rates.find((r) => r.country === country);

  async function buy(p: Product) {
    setBusy(p.id); setError(null);
    try {
      const r = await checkout(tenant!, p.kind === 'oil' ? { product: p, qty, country, lang } : { product: p, qty: 1, tree, lang });
      if (r.url) { window.location.assign(r.url); return; }
      await reload(); nav(`/orders?paid=${r.demoOrder}`);
    } catch (e) { setError({ id: p.id, text: errorText(e) }); setBusy(''); }
  }

  return (
    <Screen className="narrow">
      <div className="page-head"><h1>{t('Olive oil and renewals', 'Λάδι και ανανέωση')}</h1><Link to="/orders">{t('My orders', 'Οι παραγγελίες μου')}</Link></div>
      {failed && <p className="error">{t('The shop didn’t load. Refresh to try again.', 'Το κατάστημα δεν φόρτωσε. Κάνε ανανέωση.')}</p>}
      {!data && !failed && <p className="muted">{t('Loading…', 'Φόρτωση…')}</p>}

      {data && oils.length === 0 && <section className="card"><h2>{t('Our olive oil', 'Το λάδι μας')}</h2><p>{t('Coming soon. You’ll be able to order it here.', 'Έρχεται σύντομα. Θα μπορείς να το παραγγέλνεις από εδώ.')}</p></section>}

      {oils.map((p) => {
        const unit = Math.round(p.price_cents * (100 - p.discount) / 100);
        const ship = rate ? rate.cents * qty : null;
        const out = p.stock !== null && p.stock < 1;
        const max = Math.min(p.max_qty, p.stock ?? p.max_qty);
        return (
          <section key={p.id} className="card product">
            <Tins />
            <div className="product-body">
              {onlyYou(p)}
              <div><h2>{lang === 'el' ? p.name_el : p.name_en}</h2><p className="muted">{lang === 'el' ? p.about_el : p.about_en}</p></div>
              <p className="price">{money(unit)}{p.discount > 0 && <><s>{money(p.price_cents)}</s><span>{t(`Your adopter price, ${p.discount}% off`, `Τιμή για εσένα, −${p.discount}%`)}</span></>}</p>
              {out ? <p className="note">{t('This harvest is sold out here. The next one is in November.', 'Η φετινή σοδειά εξαντλήθηκε εδώ. Η επόμενη έρχεται τον Νοέμβριο.')}</p> : <>
                <div className="two">
                  <label className="field">{t('Boxes', 'Κουτιά')}
                    <select className="input" value={Math.min(qty, max)} onChange={(e) => setQty(Number(e.target.value))}>{Array.from({ length: max }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
                  </label>
                  <label className="field">{t('Ship to', 'Αποστολή σε')}
                    <select className="input" value={country} onChange={(e) => { setCountry(e.target.value); try { localStorage.setItem('country', e.target.value); } catch { /* blocked */ } }}>
                      <option value="">{t('Choose country', 'Διάλεξε χώρα')}</option>
                      {countries.map((c) => <option key={c.country} value={c.country}>{c.name}</option>)}
                    </select>
                  </label>
                </div>
                {ship !== null && <dl className="facts">
                  <div><dt>{t('Shipping', 'Μεταφορικά')}</dt><dd>{ship ? money(ship) : t('Free', 'Δωρεάν')}</dd></div>
                  <div className="total"><dt>{t('Total, VAT included', 'Σύνολο με ΦΠΑ')}</dt><dd>{money(unit * qty + ship)}</dd></div>
                </dl>}
                {error?.id === p.id && <p className="error" role="alert">{error.text}</p>}
                <button className="btn btn-primary btn-block" disabled={!rate || !!busy} onClick={() => buy(p)}>{busy === p.id ? t('Opening payment…', 'Άνοιγμα πληρωμής…') : t('Go to payment', 'Συνέχεια στην πληρωμή')}</button>
              </>}
            </div>
          </section>
        );
      })}

      {data && <section id="renew" className="card">
        <h2>{t('Renew your adoption', 'Ανανέωση υιοθεσίας')}</h2>
        {!tree && <p className="muted">{t('Add your tree first, then you can renew it here.', 'Πρόσθεσε πρώτα το δέντρο σου και μετά το ανανεώνεις εδώ.')}</p>}
        {tree && renewals.length === 0 && <p className="muted">{t(`Your adoption runs until ${date(tree.term_ends_on!)}. Renewals open here soon.`, `Η υιοθεσία σου ισχύει έως ${date(tree.term_ends_on!)}. Οι ανανεώσεις ανοίγουν εδώ σύντομα.`)}</p>}
        {tree && renewals.map((p) => {
          const base = new Date(Math.max(Date.now(), new Date(tree.term_ends_on!).getTime()));
          base.setFullYear(base.getFullYear() + p.years);
          return (
            <div key={p.id} className="renew">
              {onlyYou(p)}
              <div><b>{lang === 'el' ? p.name_el : p.name_en}</b><p className="muted">{lang === 'el' ? p.about_el : p.about_en}</p></div>
              {mine.length > 1 && <label className="field">{t('Which tree', 'Ποιο δέντρο')}
                <select className="input" value={tree.id} onChange={(e) => setTreeId(e.target.value)}>{mine.map((x) => <option key={x.tree.id} value={x.tree.id}>{x.tree.tree_name ?? x.tree.planted_for ?? `#${x.tree.number}`}</option>)}</select></label>}
              <dl className="facts">
                <div><dt>{t('Now until', 'Τώρα έως')}</dt><dd>{date(tree.term_ends_on!)}</dd></div>
                <div><dt>{t('After renewal', 'Μετά την ανανέωση')}</dt><dd>{date(base.toISOString())}</dd></div>
              </dl>
              {error?.id === p.id && <p className="error" role="alert">{error.text}</p>}
              <button className="btn btn-clay btn-block" disabled={!!busy} onClick={() => buy(p)}>{busy === p.id ? t('Opening payment…', 'Άνοιγμα πληρωμής…') : t(`Renew for ${money(p.price_cents)}`, `Ανανέωση με ${money(p.price_cents)}`)}</button>
              <p className="hint">{t('One payment. It never renews by itself.', 'Μία πληρωμή. Δεν ανανεώνεται ποτέ αυτόματα.')}</p>
            </div>
          );
        })}
      </section>}
    </Screen>
  );
}

function Tins() {
  const tin = (x: number, y: number) => (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="16" width="62" height="136" rx="7" fill="#3d4a1f" /><ellipse cx="31" cy="16" rx="31" ry="6.500" fill="#55652e" /><rect x="22" y="2" width="18" height="13" rx="3" fill="#b9a67c" />
      <rect x="0" y="52" width="62" height="66" fill="#fffaf0" /><path d="M31 106V70M31 92c-9 0-13-5-13-11 8 0 13 4 13 11zM31 84c8 0 12-5 12-10-7 0-12 3-12 10z" stroke="#7e9445" strokeWidth="2.500" fill="#dfe5c8" strokeLinejoin="round" />
    </g>
  );
  return <div className="tins" aria-hidden="true"><svg viewBox="0 0 240 190">{tin(24, 22)}{tin(154, 22)}{tin(89, 32)}</svg></div>;
}
