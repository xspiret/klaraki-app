import { useState } from 'react';
import { setOrderStatus } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import type { Order } from '../../lib/types';
import { useErrorText } from '../../components/Layout';
import { useStatusText } from '../Orders';

export function Orders({ orders, done }: { orders: Order[]; done: () => Promise<void> }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const list = orders.filter((o) => all || o.needs_review || (o.kind === 'oil' && ['paid', 'preparing', 'shipped'].includes(o.status)));
  return <>
    <h1>{t('Orders', 'Παραγγελίες')}</h1>
    <div className="seg" role="group"><button aria-pressed={!all} className={all ? '' : 'on'} onClick={() => setAll(false)}>{t('Open', 'Ανοιχτές')}</button><button aria-pressed={all} className={all ? 'on' : ''} onClick={() => setAll(true)}>{t('All', 'Όλες')}</button></div>
    {list.length === 0 && <p className="muted">{t('No orders here. Orders from klaraki.com don’t show in the app.', 'Καμία παραγγελία. Όσες γίνονται στο klaraki.com δεν φαίνονται εδώ.')}</p>}
    {list.map((o) => <OrderCard key={o.id + o.status} o={o} done={done} />)}
  </>;
}

/** One button moves the order to its next step. */
function OrderCard({ o, done }: { o: Order; done: () => Promise<void> }) {
  const { t, lang, money, date } = useI18n();
  const status = useStatusText();
  const errorText = useErrorText();
  const [carrier, setCarrier] = useState(o.carrier ?? 'FedEx');
  const [tracking, setTracking] = useState(o.tracking ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const a = o.ship_to?.address;
  const address = [o.ship_to?.name, a?.line1, a?.line2, [a?.postal_code, a?.city].filter(Boolean).join(' '), a?.state, a?.country, o.ship_to?.phone].filter(Boolean).join('\n');
  async function go(s: string) { setBusy(true); setError(''); try { await setOrderStatus(o, s, carrier, tracking); await done(); } catch (e) { setError(errorText(e)); } setBusy(false); }
  return (
    <article className="card">
      <div className="between"><h2>{lang === 'el' ? o.title_el : o.title_en} × {o.qty}</h2><b>{money(o.total_cents)}</b></div>
      <p className="muted">#{o.number}, {date(o.created_at)}, <span className="select">{o.email}</span></p>
      {o.needs_review && <div className="note"><b>{t('Check this order:', 'Έλεγξε την παραγγελία:')}</b> {o.needs_review} {o.status !== 'refunded' && <button className="link" disabled={busy} onClick={() => go(o.status)}>{t('I checked it', 'Το έλεγξα')}</button>}</div>}
      {address && <div className="address"><p className="select pre">{address}</p><button className="btn btn-ghost btn-s" onClick={() => navigator.clipboard.writeText(address).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => {})}>{copied ? t('Copied', 'Αντιγράφηκε') : t('Copy address', 'Αντιγραφή διεύθυνσης')}</button></div>}
      <p><b>{status(o.status, o.kind)}</b>{o.status === 'shipped' && o.tracking ? `, ${o.carrier} ${o.tracking}` : ''}</p>
      {o.kind === 'oil' && ['paid', 'preparing'].includes(o.status) && <>
        <div className="two"><label className="field">Courier<input className="input" value={carrier} onChange={(e) => setCarrier(e.target.value)} /></label>
          <label className="field">{t('Tracking number', 'Αριθμός αποστολής')}<input className="input" value={tracking} onChange={(e) => setTracking(e.target.value)} /></label></div>
        <div className="actions">
          <button className="btn btn-primary" disabled={busy || !tracking.trim()} onClick={() => go('shipped')}>{t('I shipped it', 'Το έστειλα')}</button>
          {o.status === 'paid' && <button className="btn btn-ghost" disabled={busy} onClick={() => go('preparing')}>{t('I’m packing it', 'Το ετοιμάζω')}</button>}
        </div></>}
      {o.kind === 'oil' && o.status === 'shipped' && <div className="actions"><button className="btn btn-primary" disabled={busy} onClick={() => go('delivered')}>{t('It was delivered', 'Παραδόθηκε')}</button><button className="btn btn-ghost" disabled={busy} onClick={() => go('preparing')}>{t('Undo shipping', 'Αναίρεση αποστολής')}</button></div>}
      {error && <p className="error" role="alert">{error}</p>}
    </article>
  );
}
