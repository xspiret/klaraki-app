import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { myOrders } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';
import type { Order, OrderStatus } from '../lib/types';
import { Screen } from '../components/Layout';

export function useStatusText() {
  const { t } = useI18n();
  return (s: OrderStatus, kind?: string) => ({
    pending: t('Waiting for payment', 'Αναμονή πληρωμής'), expired: t('Not paid', 'Δεν πληρώθηκε'), paid: t('Paid', 'Πληρώθηκε'),
    preparing: t('Being packed', 'Ετοιμάζεται'), shipped: t('On its way', 'Στον δρόμο'),
    delivered: kind === 'renewal' ? t('Done', 'Ολοκληρώθηκε') : t('Delivered', 'Παραδόθηκε'), refunded: t('Refunded', 'Επιστροφή χρημάτων')
  })[s];
}
const STEPS: OrderStatus[] = ['paid', 'preparing', 'shipped', 'delivered'];

export default function Orders() {
  const { t, lang, money, date } = useI18n();
  const { reload } = useApp();
  const status = useStatusText();
  const [params] = useSearchParams();
  const paid = params.get('paid');
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const found = !!orders?.some((o) => o.id === paid);

  // Back from Stripe: the confirmation reaches us a few seconds after the customer does.
  useEffect(() => {
    let live = true, tries = 0, timer = 0;
    const load = async () => {
      try {
        const list = await myOrders();
        if (!live) return;
        setOrders([...list]); setFailed(false);
        if (paid && !list.some((o) => o.id === paid)) { if (++tries < 15) timer = window.setTimeout(load, 2000); else setSlow(true); }
        else if (paid) reload();
      } catch { if (live) setFailed(true); }
    };
    load();
    return () => { live = false; clearTimeout(timer); };
  }, [paid, reload]);

  return (
    <Screen className="narrow">
      <div className="page-head"><h1>{t('My orders', 'Οι παραγγελίες μου')}</h1><Link to="/shop">{t('Order oil', 'Παράγγειλε λάδι')}</Link></div>
      <div aria-live="polite">
        {paid && found && <p className="note good">{t('Thank you. Your payment went through.', 'Ευχαριστούμε. Η πληρωμή σου ολοκληρώθηκε.')}</p>}
        {paid && orders && !found && <p className="note">{slow
          ? t('Your bank is still confirming. The order will show up here. If it doesn’t within an hour, write to us.', 'Η τράπεζα το επιβεβαιώνει ακόμη. Η παραγγελία θα εμφανιστεί εδώ. Αν δεν φανεί σε μία ώρα, γράψε μας.')
          : t('Confirming your payment…', 'Επιβεβαιώνουμε την πληρωμή…')}</p>}
      </div>
      {failed && <p className="error">{t('Your orders didn’t load. Refresh to try again.', 'Οι παραγγελίες δεν φόρτωσαν. Κάνε ανανέωση.')}</p>}
      {orders?.length === 0 && !paid && <p className="muted">{t('Orders you place in the app show up here.', 'Εδώ θα βλέπεις ό,τι παραγγέλνεις από την εφαρμογή.')}</p>}
      {orders?.map((o) => {
        const step = STEPS.indexOf(o.status);
        return (
          <article key={o.id} className="card">
            <div className="between"><h2>{lang === 'el' ? o.title_el : o.title_en}{o.qty > 1 ? ` × ${o.qty}` : ''}</h2><b>{money(o.total_cents)}</b></div>
            <p className="muted">#{o.number}, {date(o.created_at)}</p>
            {o.kind === 'oil' && step >= 0
              ? <ol className="steps">{STEPS.map((s, i) => <li key={s} className={i <= step ? 'on' : ''} aria-current={i === step ? 'step' : undefined}>{status(s)}</li>)}</ol>
              : <p><b>{status(o.status, o.kind)}</b></p>}
            {o.tracking && <p>{o.carrier ?? t('Courier', 'Courier')}: <b className="select">{o.tracking}</b></p>}
          </article>
        );
      })}
    </Screen>
  );
}
