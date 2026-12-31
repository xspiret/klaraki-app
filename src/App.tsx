import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './lib/app-context';
import { useI18n } from './lib/i18n';
import Auth, { NewPassword } from './screens/Auth';
import Claim from './screens/Claim';
import Unwrap from './screens/Unwrap';
import Home from './screens/Home';
import Journal from './screens/Journal';
import Certificate from './screens/Certificate';
import Grove from './screens/Grove';
import Shop from './screens/Shop';
import Orders from './screens/Orders';
import Account from './screens/Account';
import Admin from './screens/admin/Admin';
import Splash from './components/Splash';

export default function App() {
  const { tenant, signedIn, trees, current, recovering, loadFailed, reload } = useApp();
  const { t } = useI18n();

  if (loadFailed && (!tenant || trees === null)) return (
    <div className="splash"><div className="pad" style={{ textAlign: 'center', alignItems: 'center' }}>
      <h1>{t('We can’t reach the grove', 'Δεν υπάρχει σύνδεση')}</h1>
      <p className="muted">{t('Check your connection and try again.', 'Έλεγξε τη σύνδεσή σου και δοκίμασε ξανά.')}</p>
      <button className="btn btn-primary" onClick={() => (tenant ? reload() : window.location.reload())}>{t('Try again', 'Δοκίμασε ξανά')}</button>
    </div></div>
  );
  if (!tenant) return <Splash />;
  if (recovering) return <NewPassword />;
  if (!signedIn) return <Auth />;
  if (trees === null) return <Splash />;

  const wrapped = !!current?.adoption.gift_from && !current.adoption.unwrapped_at;
  const tree = (el: React.ReactElement) => (!current ? <Claim /> : wrapped ? <Unwrap /> : el);
  return (
    <Routes>
      <Route path="/admin/*" element={<Admin />} />
      <Route path="/claim" element={<Claim />} />
      <Route path="/account" element={<Account />} />
      <Route path="/shop" element={<Shop />} />
      <Route path="/orders" element={<Orders />} />
      <Route path="/" element={tree(<Home />)} />
      <Route path="/journal" element={tree(<Journal />)} />
      <Route path="/certificate" element={tree(<Certificate />)} />
      <Route path="/grove" element={tree(<Grove />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
