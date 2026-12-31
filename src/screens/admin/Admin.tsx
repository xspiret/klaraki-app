import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { isProducer, tenantOrders, tenantTrees, threads, treeEmails, type TreeEmail } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import { LangSwitch, useI18n } from '../../lib/i18n';
import { isDemo } from '../../lib/supabase';
import { termOf } from '../../lib/term';
import type { Order, Thread, Tree } from '../../lib/types';
import { DemoNote, Logo } from '../../components/Layout';
import { IconBox, IconCamera, IconChat, IconChevron, IconDrop, IconTree } from '../../components/Icons';
import { Orders } from './Orders';
import { Inbox } from './Inbox';
import { Trees } from './Trees';
import { Post } from './Post';
import { Prices } from './Prices';
import { Pictures } from './Pictures';
import { Accounts } from './Accounts';
import { Backup } from './Backup';
import { Health } from './Health';
import { SiteImport } from './SiteImport';

export type Data = { orders: Order[]; trees: Tree[]; emails: TreeEmail[]; threads: Thread[] };
const open = (o: Order) => o.kind === 'oil' && ['paid', 'preparing'].includes(o.status);

/** The owner's side of the app: app.klaraki.com/admin */
export default function Admin() {
  const { tenant } = useApp();
  const { t } = useI18n();
  const [ok, setOk] = useState<boolean | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    if (!tenant) return;
    try {
      const [orders, trees, emails, th] = await Promise.all([tenantOrders(tenant), tenantTrees(tenant), treeEmails(), threads(tenant)]);
      setData({ orders: [...orders], trees: [...trees], emails, threads: th }); setFailed(false);
    } catch { setFailed(true); }
  }, [tenant]);
  useEffect(() => { if (!ok) return; const id = setInterval(load, 60000); return () => clearInterval(id); }, [ok, load]);
  useEffect(() => { if (tenant) isProducer(tenant).then((v) => { setOk(v); if (v) load(); }).catch(() => setFailed(true)); }, [tenant, load]);

  if (!tenant || (ok === null && !failed)) return null;
  if (ok === false) return (
    <main className="solo"><div className="pad" style={{ paddingTop: 64 }}>
      <h1>{t('For the grove only', 'Μόνο για τον ελαιώνα')}</h1>
      <p>{t('This account can’t manage the grove.', 'Αυτός ο λογαριασμός δεν έχει πρόσβαση στη διαχείριση.')}</p>
      <Link to="/">{t('Go to my tree', 'Πήγαινε στο δέντρο μου')}</Link>
    </div></main>
  );
  const ship = data?.orders.filter(open).length ?? 0;
  const unread = data?.threads.filter((x) => !x.last.from_grove).length ?? 0;
  const tab = (to: string, label: string, icon: ReactNode, n = 0) => (
    <NavLink to={to} end={to === '/admin'} className={({ isActive }) => `tab${isActive ? ' tab-on' : ''}`}>
      <span className="tab-icon">{icon}{n > 0 && <i className="count">{n}</i>}</span><span>{label}</span></NavLink>
  );
  return (
    <div className="shell admin">
      <nav className="nav" aria-label={t('Admin', 'Διαχείριση')}>
        <div className="nav-logo"><Logo height={44} /></div>
        {tab('/admin', t('Today', 'Σήμερα'), <IconDrop />)}
        {tab('/admin/orders', t('Orders', 'Παραγγελίες'), <IconBox />, ship)}
        {tab('/admin/messages', t('Messages', 'Μηνύματα'), <IconChat />, unread)}
        {tab('/admin/trees', t('Trees', 'Δέντρα'), <IconTree />)}
        {tab('/admin/photo', t('Photo', 'Φωτογραφία'), <IconCamera />)}
        <div className="nav-foot"><LangSwitch /></div>
      </nav>
      <main className="content narrow">
        {isDemo && <DemoNote />}
        {failed && <p className="error">{t('It didn’t load.', 'Δεν φόρτωσε.')} <button className="link" onClick={load}>{t('Try again', 'Δοκίμασε ξανά')}</button></p>}
        {data && <Routes>
          <Route index element={<Today d={data} />} />
          <Route path="orders" element={<Orders orders={data.orders} done={load} />} />
          <Route path="messages" element={<Inbox list={data.threads} done={load} />} />
          <Route path="trees" element={<Trees d={data} done={load} />} />
          <Route path="photo" element={<Post trees={data.trees} />} />
          <Route path="accounts" element={<Accounts d={data} />} />
          <Route path="import" element={<SiteImport d={data} done={load} />} />
          <Route path="backup" element={<Backup />} />
          <Route path="prices" element={<Prices />} />
          <Route path="pictures" element={<Pictures />} />
        </Routes>}
      </main>
    </div>
  );
}

function Today({ d }: { d: Data }) {
  const { t, money } = useI18n();
  const review = d.orders.filter((o) => o.needs_review).length;
  const ship = d.orders.filter(open).length;
  const unread = d.threads.filter((x) => !x.last.from_grove).length;
  const noEmail = d.trees.filter((x) => !d.emails.some((e) => e.tree_id === x.id)).length;
  const ending = d.trees.filter((x) => ['ending', 'ended'].includes(termOf(x).state)).length;
  const month = new Date().toISOString().slice(0, 7);
  const sales = d.orders.filter((o) => o.status !== 'refunded' && o.paid_at?.startsWith(month)).reduce((a, o) => a + o.total_cents, 0);
  const todo = [
    review && { to: '/admin/orders', n: review, text: t('orders need a check', 'παραγγελίες θέλουν έλεγχο') },
    ship && { to: '/admin/orders', n: ship, text: t('orders to ship', 'παραγγελίες για αποστολή') },
    unread && { to: '/admin/messages', n: unread, text: t('messages to answer', 'μηνύματα χωρίς απάντηση') },
    ending && { to: '/admin/trees?show=ending', n: ending, text: t('adoptions ending within 90 days or ended', 'υιοθεσίες λήγουν σε 90 μέρες ή έληξαν') },
    noEmail && { to: '/admin/trees?show=noemail', n: noEmail, text: t('trees without an email', 'δέντρα χωρίς email') }
  ].filter(Boolean) as { to: string; n: number; text: string }[];
  return <>
    <div className="page-head"><h1>{t('Today', 'Σήμερα')}</h1><Link to="/account">{t('My account', 'Ο λογαριασμός μου')}</Link></div>
    <section className="card">
      <h2>{todo.length ? t('Waiting for you', 'Σε περιμένουν') : t('All done', 'Όλα έτοιμα')}</h2>
      {todo.length === 0 && <p>{t('Nothing needs you right now.', 'Δεν υπάρχει κάτι να κάνεις τώρα.')}</p>}
      <div className="list">{todo.map((x) => <Link key={x.text} to={x.to}><b className="todo-n">{x.n}</b><span className="grow">{x.text}</span><IconChevron size={18} /></Link>)}</div>
    </section>
    <section className="card"><h2>{t('Customers', 'Πελάτες')}</h2><div className="list">
      <Link to="/admin/accounts"><span className="grow"><b>{t('All accounts', 'Όλοι οι λογαριασμοί')}</b></span><IconChevron size={18} /></Link>
      <Link to="/admin/import"><span className="grow"><b>{t('Bring new customers from klaraki.com', 'Πέρασε νέους πελάτες από το klaraki.com')}</b></span><IconChevron size={18} /></Link>
    </div></section>
    <section className="card"><h2>{t('The grove', 'Ο ελαιώνας')}</h2>
      <dl className="facts">
        <div><dt>{t('Trees', 'Δέντρα')}</dt><dd>{d.trees.length}</dd></div>
        <div><dt>{t('Planted', 'Φυτεμένα')}</dt><dd>{d.trees.filter((x) => x.planted_on).length}</dd></div>
        <div><dt>{t('App sales this month', 'Πωλήσεις εφαρμογής αυτόν τον μήνα')}</dt><dd style={{ whiteSpace: "nowrap" }}>{money(sales)}</dd></div>
      </dl>
      <p className="hint">{t('Sales on klaraki.com are not counted here.', 'Οι πωλήσεις του klaraki.com δεν μετράνε εδώ.')}</p>
      <Link className="btn btn-ghost" to="/admin/prices">{t('Oil boxes and prices', 'Κουτιά λαδιού και τιμές')}</Link>
      <Link className="btn btn-ghost" to="/admin/pictures">{t('App pictures', 'Εικόνες εφαρμογής')}</Link>
      <Link className="btn btn-ghost" to="/admin/backup">{t('Backup', 'Αντίγραφο ασφαλείας')}</Link>
    </section>
    <Health />
  </>;
}
