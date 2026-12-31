import { useEffect, useState, type FormEvent } from 'react';
import { saveProduct, shop } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import { useI18n } from '../../lib/i18n';
import type { Product } from '../../lib/types';
import { useErrorText } from '../../components/Layout';

export function Prices() {
  const { tenant } = useApp();
  const { t } = useI18n();
  const [list, setList] = useState<Product[]>([]);
  useEffect(() => { if (tenant) shop(tenant).then((s) => setList(s.products)).catch(() => {}); }, [tenant]);
  return <><h1>{t('Oil boxes and prices', 'Κουτιά λαδιού και τιμές')}</h1>
    <p>{t('The website and the app count boxes separately. Give the app only boxes the website won’t sell.', 'Το site και η εφαρμογή μετράνε τα κουτιά χωριστά. Δώσε στην εφαρμογή μόνο κουτιά που δεν θα πουλήσει το site.')}</p>
    {list.map((p) => <ProductCard key={p.id} p={p} />)}</>;
}
function ProductCard({ p }: { p: Product }) {
  const { t, lang } = useI18n();
  const errorText = useErrorText();
  const [price, setPrice] = useState((p.price_cents / 100).toString());
  const [stock, setStock] = useState(p.stock?.toString() ?? '0');
  const [active, setActive] = useState(p.active);
  const [msg, setMsg] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault();
    const cents = Math.round(Number(price.replace(',', '.')) * 100);
    if (!(cents > 0)) { setMsg(t('Write a price above zero.', 'Βάλε τιμή πάνω από το μηδέν.')); return; }
    try { await saveProduct(p, { price_cents: cents, active, ...(p.kind === 'oil' ? { stock: Math.max(0, Math.floor(Number(stock) || 0)) } : {}) }); setMsg(t('Saved', 'Αποθηκεύτηκε')); } catch (err) { setMsg(errorText(err)); }
  }
  return (
    <form className="card" onSubmit={save} onChange={() => setMsg('')}>
      <h2>{lang === 'el' ? p.name_el : p.name_en}</h2>
      <div className="two"><label className="field">{t('Price in euro', 'Τιμή σε ευρώ')}<input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        {p.kind === 'oil' && <label className="field">{t('Boxes for the app', 'Κουτιά για την εφαρμογή')}<input className="input" inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} /></label>}</div>
      <label className="check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />{t('Customers can buy it', 'Το βλέπουν οι πελάτες')}</label>
      <button className="btn btn-primary">{t('Save', 'Αποθήκευση')}</button>{msg && <p role="status">{msg}</p>}
    </form>
  );
}
